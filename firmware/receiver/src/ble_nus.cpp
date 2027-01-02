#include "ble_nus.h"
#include "serial_protocol.h"

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <esp_arduino_version.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <string.h>

#define SERVICE_UUID           "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_RX "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_TX "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

namespace {
constexpr size_t BLE_RX_QUEUE_DEPTH = 16;
constexpr size_t BLE_TX_QUEUE_DEPTH = 32;
constexpr size_t BLE_TX_MAX_LINE    = 256;
constexpr uint32_t BLE_NOTIFY_INTERVAL_MS = 4;
constexpr uint32_t BLE_READVERTISE_DELAY_MS = 500;

struct BleTxItem {
    char data[BLE_TX_MAX_LINE];
    uint16_t len;
};

BLEServer *pServer = nullptr;
BLECharacteristic *pTxCharacteristic = nullptr;
volatile bool deviceConnected = false;
bool oldDeviceConnected = false;
uint32_t reAdvertiseAtMs = 0;

QueueHandle_t bleRxQueue = nullptr;
QueueHandle_t bleTxQueue = nullptr;

// Persistent bounded RX line accumulator across GATT onWrite chunks (BLE task only)
char bleAccumBuf[CMD_LINE_MAX_LEN];
size_t bleAccumLen = 0;
bool bleOverflowing = false;

// Active outgoing notification state (loop() task only)
BleTxItem activeTxItem;
uint16_t activeTxOffset = 0;
bool hasActiveTxItem = false;
uint32_t lastBleNotifyMs = 0;

class MyServerCallbacks : public BLEServerCallbacks {
    void onConnect(BLEServer *server) override {
        (void)server;
        bleAccumLen = 0;
        bleOverflowing = false;
        deviceConnected = true;
        BLEDevice::stopAdvertising();
    }

    void onDisconnect(BLEServer *server) override {
        (void)server;
        deviceConnected = false;
        bleAccumLen = 0;
        bleOverflowing = false;
    }
};

class MyRxCallbacks : public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *pCharacteristic) override {
        if (pCharacteristic == nullptr || bleRxQueue == nullptr) {
            return;
        }

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
        String rxValue = pCharacteristic->getValue();
        const char *raw = rxValue.c_str();
        size_t rxLen = rxValue.length();
#else
        std::string rxValue = pCharacteristic->getValue();
        const char *raw = rxValue.data();
        size_t rxLen = rxValue.length();
#endif

        for (size_t i = 0; i < rxLen; i++) {
            char c = raw[i];
            if (c == '\r') {
                continue;
            }
            if (c == '\n') {
                if (bleOverflowing) {
                    bleOverflowing = false;
                    bleAccumLen = 0;
                } else if (bleAccumLen > 0) {
                    bleAccumBuf[bleAccumLen] = '\0';
                    CmdLineItem cmdItem;
                    memcpy(cmdItem.line, bleAccumBuf, bleAccumLen + 1);
                    xQueueSend(bleRxQueue, &cmdItem, 0);
                    bleAccumLen = 0;
                }
            } else {
                if (bleOverflowing) {
                    continue;
                }
                if (bleAccumLen < CMD_LINE_MAX_LEN - 1) {
                    bleAccumBuf[bleAccumLen++] = c;
                } else {
                    // Exceeded 127 chars without '\n': discard remainder until next '\n'
                    bleOverflowing = true;
                    bleAccumLen = 0;
                }
            }
        }
    }
};
} // namespace

void initBLE() {
    if (bleRxQueue == nullptr) {
        bleRxQueue = xQueueCreate(BLE_RX_QUEUE_DEPTH, sizeof(CmdLineItem));
    }
    if (bleTxQueue == nullptr) {
        bleTxQueue = xQueueCreate(BLE_TX_QUEUE_DEPTH, sizeof(BleTxItem));
    }

    BLEDevice::init("QuestHub-Receiver");
    BLEDevice::setMTU(247);

    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new MyServerCallbacks());

    BLEService *pService = pServer->createService(SERVICE_UUID);

    pTxCharacteristic = pService->createCharacteristic(
        CHARACTERISTIC_UUID_TX,
        BLECharacteristic::PROPERTY_NOTIFY
    );
    pTxCharacteristic->addDescriptor(new BLE2902());

    BLECharacteristic *pRxCharacteristic = pService->createCharacteristic(
        CHARACTERISTIC_UUID_RX,
        BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
    );
    pRxCharacteristic->setCallbacks(new MyRxCallbacks());

    pService->start();

    BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06);
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();

    broadcastOutput("SYSTEM_MSG:BLE Initialized. Advertising as 'QuestHub-Receiver'");
}

void stopBLE() {
    BLEDevice::stopAdvertising();
    BLEDevice::deinit(false);
    pServer = nullptr;
    pTxCharacteristic = nullptr;
    deviceConnected = false;
    oldDeviceConnected = false;
}

bool isBleConnected() {
    return deviceConnected;
}

bool dequeueBleCommand(CmdLineItem &outCmd) {
    if (bleRxQueue == nullptr) {
        return false;
    }
    return xQueueReceive(bleRxQueue, &outCmd, 0) == pdTRUE;
}

void enqueueBleTx(const char *msg, size_t len) {
    if (!deviceConnected || bleTxQueue == nullptr || msg == nullptr) {
        return;
    }

    BleTxItem item;
    size_t copyLen = len;
    if (copyLen > BLE_TX_MAX_LINE - 1) {
        copyLen = BLE_TX_MAX_LINE - 1;
    }
    if (copyLen > 0) {
        memcpy(item.data, msg, copyLen);
    }
    item.data[copyLen] = '\n';
    item.len = static_cast<uint16_t>(copyLen + 1);

    xQueueSend(bleTxQueue, &item, 0);
}

void drainBleTxQueue() {
    uint32_t now = millis();
    bool connectedNow = deviceConnected;

    if (!connectedNow && oldDeviceConnected) {
        oldDeviceConnected = false;
        hasActiveTxItem = false;
        activeTxOffset = 0;
        if (bleTxQueue != nullptr) {
            xQueueReset(bleTxQueue);
        }
        uint32_t targetMs = now + BLE_READVERTISE_DELAY_MS;
        reAdvertiseAtMs = (targetMs == 0) ? 1 : targetMs;
    } else if (connectedNow && !oldDeviceConnected) {
        oldDeviceConnected = true;
        reAdvertiseAtMs = 0;
    }

    if (!connectedNow) {
        if (reAdvertiseAtMs != 0 && (int32_t)(now - reAdvertiseAtMs) >= 0) {
            reAdvertiseAtMs = 0;
            if (pServer != nullptr) {
                pServer->startAdvertising();
            }
        }
        return;
    }

    if (pTxCharacteristic == nullptr || bleTxQueue == nullptr || pServer == nullptr) {
        return;
    }

    if ((uint32_t)(now - lastBleNotifyMs) < BLE_NOTIFY_INTERVAL_MS) {
        return;
    }

    if (!hasActiveTxItem) {
        if (xQueueReceive(bleTxQueue, &activeTxItem, 0) != pdTRUE) {
            return;
        }
        activeTxOffset = 0;
        hasActiveTxItem = true;
    }

    uint16_t peerMtu = pServer->getPeerMTU(pServer->getConnId());
    size_t maxPayload = (peerMtu > 23) ? static_cast<size_t>(peerMtu - 3) : 20;

    size_t remaining = static_cast<size_t>(activeTxItem.len - activeTxOffset);
    size_t chunkLen = (remaining < maxPayload) ? remaining : maxPayload;

    pTxCharacteristic->setValue(
        reinterpret_cast<uint8_t *>(&activeTxItem.data[activeTxOffset]),
        chunkLen
    );
    pTxCharacteristic->notify();
    lastBleNotifyMs = now;

    activeTxOffset = static_cast<uint16_t>(activeTxOffset + chunkLen);
    if (activeTxOffset >= activeTxItem.len) {
        hasActiveTxItem = false;
        activeTxOffset = 0;
    }
}
