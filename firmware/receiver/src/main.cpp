#include "main.h"
#include "ble_nus.h"
#include "device_registry.h"
#include "espnow_transport.h"
#include "ota_mode.h"
#include "phone_ap.h"
#include "serial_protocol.h"

bool hubOtaRequested = false;

namespace {
constexpr uint32_t HEARTBEAT_INTERVAL_MS = 3000;
} // namespace

void setup() {
    Serial.begin(SERIAL_BAUD);
    while (!Serial) {
        delay(10);
    }

    initWiFi();
    initESPNow();
    initBLE();
    loadRegistry();
    confirmHubOtaBootValid();
    broadcastPrintf("SYSTEM_MSG:HUB_FW:%u.%u", HUB_FW_VERSION_MAJOR, HUB_FW_VERSION_MINOR);
    emitHubRadioStatus();
}

void loop() {
    if (hubOtaRequested) {
        hubOtaRequested = false;
        enterHubOtaMode();
    }

    // 1. Drain upstream ESP-NOW packets received on Wi-Fi Core 0
    EspNowRxItem espNowItem;
    while (dequeueEspNowPacket(espNowItem)) {
        handleEspNowPacket(espNowItem);
    }

    // 2. Drain newline-framed BLE NUS commands received on BLE task
    CmdLineItem bleCmd;
    while (dequeueBleCommand(bleCmd)) {
        processCommand(bleCmd.line, true);
    }

    // 3. Poll bounded USB Serial input
    handleSerialInput();

    // 3b. Poll on-demand SoftAP DNS captive portal and smartphone WS queue
    pollPhoneAp();

    // 4. Drain non-blocking BLE NUS TX notifications (>= 4 ms pacing) & re-advertising
    drainBleTxQueue();

    // 5. Poll device presence timeout (1s interval) and emit 3-second host keepalive heartbeat
    static uint32_t lastPresenceCheckMs = 0;
    static uint32_t lastHeartbeatMs = 0;
    uint32_t now = millis();
    if ((uint32_t)(now - lastPresenceCheckMs) >= 1000UL) {
        pollDevicePresence();
        lastPresenceCheckMs = now;
    }
    if ((uint32_t)(now - lastHeartbeatMs) > HEARTBEAT_INTERVAL_MS) {
        broadcastOutput("SYSTEM_MSG:Receiver hub is active and listening...");
        lastHeartbeatMs = now;
    }
}
