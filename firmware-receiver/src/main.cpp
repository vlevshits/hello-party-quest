#include "main.h"
#include "ble_nus.h"
#include "device_registry.h"
#include "espnow_transport.h"
#include "serial_protocol.h"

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
}

void loop() {
    // 1. Drain upstream ESP-NOW packets received on Wi-Fi Core 0
    EspNowRxItem espNowItem;
    while (dequeueEspNowPacket(espNowItem)) {
        handleEspNowPacket(espNowItem);
    }

    // 2. Drain newline-framed BLE NUS commands received on BLE task
    CmdLineItem bleCmd;
    while (dequeueBleCommand(bleCmd)) {
        processCommand(bleCmd.line);
    }

    // 3. Poll bounded USB Serial input
    handleSerialInput();

    // 4. Advance non-blocking soft-lock custom-RGB restore timers
    processSoftLockTimers();

    // 5. Drain non-blocking BLE NUS TX notifications (>= 4 ms pacing) & re-advertising
    drainBleTxQueue();

    // 6. Emit 3-second host keepalive heartbeat
    static uint32_t lastHeartbeatMs = 0;
    uint32_t now = millis();
    if ((uint32_t)(now - lastHeartbeatMs) > HEARTBEAT_INTERVAL_MS) {
        broadcastOutput("SYSTEM_MSG:Receiver hub is active and listening...");
        lastHeartbeatMs = now;
    }
}
