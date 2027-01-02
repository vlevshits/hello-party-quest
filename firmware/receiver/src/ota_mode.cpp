#include "ota_mode.h"
#include "ble_nus.h"
#include "main.h"
#include "serial_protocol.h"

#include <quest_ota.h>
#include <stdio.h>

namespace {
constexpr const char *HUB_OTA_AP_SSID = "QuestHub-Receiver";

void onHubBeforeOtaStart() {
    broadcastPrintf("SYSTEM_MSG:ENTER_HUB_OTA:%s", HUB_OTA_AP_SSID);

    // Flush BLE TX notifications briefly before shutting down BLE and switching to SoftAP
    uint32_t drainStart = millis();
    while ((uint32_t)(millis() - drainStart) < 150UL) {
        drainBleTxQueue();
        delay(5);
    }

    stopBLE();
}

void onHubOtaLog(const char *msg) {
    Serial.printf("SYSTEM_MSG:HUB_OTA:%s\n", msg);
}
} // namespace

void confirmHubOtaBootValid() {
    if (questOtaConfirmBootValid()) {
        broadcastOutput("SYSTEM_MSG:HUB_OTA:New firmware verified and rollback cancelled.");
    }
}

void enterHubOtaMode() {
    char metaBuf[64];
    snprintf(metaBuf, sizeof(metaBuf), "Receiver Hub Firmware: v%u.%u",
             static_cast<unsigned>(HUB_FW_VERSION_MAJOR),
             static_cast<unsigned>(HUB_FW_VERSION_MINOR));

    QuestOtaConfig cfg;
    cfg.apSsid = HUB_OTA_AP_SSID;
    cfg.pageTitle = "Quest Hub Receiver Hub OTA";
    cfg.metaLine = metaBuf;
    cfg.accentColorHex = "#3b82f6";
    cfg.rebootButtonLabel = "Reboot Hub";
    cfg.apChannel = 6;
    cfg.idleTimeoutMs = 300000UL;
    cfg.feedWatchdog = false;
    cfg.onBeforeStart = onHubBeforeOtaStart;
    cfg.onLog = onHubOtaLog;

    questOtaEnterMode(cfg);
}
