#include "ota_mode.h"
#include "led_engine.h"

#include <quest_ota.h>
#include <stdio.h>

namespace {
constexpr uint32_t OTA_EXIT_HOLD_MS = 3000UL; // 3 seconds button hold to exit

bool gButtonReleasedOnce = false;
uint32_t gReleaseHighStartMs = 0;
uint32_t gExitHoldStartMs = 0;

void onBoxOtaResult(bool ok) {
    flashOtaStatus(ok, 3);
}

bool onBoxOtaShouldExit() {
    uint32_t now = millis();
    int raw = digitalRead(BUTTON_PIN);
    if (!gButtonReleasedOnce) {
        if (raw == HIGH) {
            if (gReleaseHighStartMs == 0) {
                gReleaseHighStartMs = now;
            } else if ((uint32_t)(now - gReleaseHighStartMs) >= 50UL) {
                gButtonReleasedOnce = true;
            }
        } else {
            gReleaseHighStartMs = 0;
        }
        return false;
    }

    if (raw == LOW) {
        if (gExitHoldStartMs == 0) {
            gExitHoldStartMs = now;
        } else if ((uint32_t)(now - gExitHoldStartMs) >= OTA_EXIT_HOLD_MS) {
            Serial.println("OTA: Exit requested by 3s button hold. Rebooting...");
            clearLedsImmediate();
            return true;
        }
    } else {
        gExitHoldStartMs = 0;
    }
    return false;
}
} // namespace

bool isOtaPendingVerify() {
    return questOtaIsPendingVerify();
}

void confirmOtaBootValid() {
    if (questOtaConfirmBootValid()) {
        Serial.println("OTA: New firmware verified and rollback cancelled.");
    }
}

void enterOtaMode() {
    Serial.println("OTA: Entering Wireless SoftAP OTA Mode...");

    char apSsid[32];
    if (boxId >= 1 && boxId <= 10) {
        snprintf(apSsid, sizeof(apSsid), "QuestHub-Box-%u", boxId);
    } else {
        questOtaFormatMacSsid(apSsid, sizeof(apSsid), "QuestHub-Box");
    }

    char metaBuf[80];
    if (boxId >= 1 && boxId <= 10) {
        snprintf(metaBuf, sizeof(metaBuf), "Box ID: %u | Firmware: v%u.%u",
                 static_cast<unsigned>(boxId),
                 static_cast<unsigned>(FW_VERSION_MAJOR),
                 static_cast<unsigned>(FW_VERSION_MINOR));
    } else {
        snprintf(metaBuf, sizeof(metaBuf), "Box ID: Unassigned | Firmware: v%u.%u",
                 static_cast<unsigned>(FW_VERSION_MAJOR),
                 static_cast<unsigned>(FW_VERSION_MINOR));
    }

    gButtonReleasedOnce = (digitalRead(BUTTON_PIN) == HIGH);
    gReleaseHighStartMs = 0;
    gExitHoldStartMs = 0;

    QuestOtaConfig cfg;
    cfg.apSsid = apSsid;
    cfg.pageTitle = "Quest Hub Button Box OTA";
    cfg.metaLine = metaBuf;
    cfg.accentColorHex = "#7c3aed";
    cfg.rebootButtonLabel = "Reboot Box";
    cfg.apChannel = 6;
    cfg.idleTimeoutMs = 300000UL;
    cfg.feedWatchdog = true;
    cfg.onProgress = renderOtaMode;
    cfg.onResult = onBoxOtaResult;
    cfg.shouldExit = onBoxOtaShouldExit;

    questOtaEnterMode(cfg);
}
