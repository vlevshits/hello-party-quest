#include "espnow_link.h"
#include "led_engine.h"
#include "ota_mode.h"

#include <quest_node.h>
#include <string.h>

namespace {
RTC_DATA_ATTR QuestNodeRtcCache rtcLinkCache = {};
QuestNode questNode;

bool hasConfigChanged(const QuestButtonCmdPayload &cmd) {
    if (cmd.command >= CMD_SET_COLOR && cmd.command <= CMD_SET_CONFIG) {
        if (ledR != cmd.r || ledG != cmd.g || ledB != cmd.b) {
            return true;
        }
        if (cmd.anim_mode <= ANIM_MAX && animMode != cmd.anim_mode) {
            return true;
        }
        if (cmd.brightness != 0 && ledBrightness != cmd.brightness) {
            return true;
        }
        if (animParam != cmd.param) {
            return true;
        }
        if (cmd.command == CMD_LOCK && !isLocked) {
            return true;
        }
        if ((cmd.command == CMD_UNLOCK || cmd.command == CMD_CONFIRM_SUCCESS) && isLocked) {
            return true;
        }
    }
    return false;
}

void onLinkConnected(uint8_t deviceId, uint8_t channel) {
    connectionEstablished = true;
    if (deviceId != 0 && deviceId != boxId) {
        boxId = deviceId;
    }
    Serial.printf("SYSTEM: Connected to Hub as Box ID %u on Channel %u\n", boxId, channel);
}

void onLinkDisconnected() {
    connectionEstablished = false;
}

void onLinkTxResult(bool ok) {
    if (!ok && currentLedState == STATE_PRESSED) {
        enterLedState(STATE_FAILED);
        expectingResponse = false;
    }
}

void onLinkIdentify() {
    triggerCustomFlash(255, 255, 255, 200, 3);
}

void onLinkEnterOta() {
    otaRequested = true;
}

void onLinkSleep() {
    sleepRequested = true;
}

void onLinkSetSleepTimeout(uint8_t minutes) {
    sleepTimeoutMin = minutes;
    lastActivityTime = millis();
    Serial.printf("SYSTEM: Sleep timeout set to %u min\n", sleepTimeoutMin);
}

void onLinkDeviceCommand(const uint8_t *payload, uint8_t len, uint8_t frameFlags) {
    if (payload == nullptr || len < sizeof(QuestButtonCmdPayload)) {
        return;
    }

    QuestButtonCmdPayload cmd;
    memcpy(&cmd, payload, sizeof(cmd));

    uint8_t flags = cmd.flags | frameFlags;
    bool isPingEcho = (flags & QUEST_FLAG_PING_ECHO) != 0;
    bool changed = hasConfigChanged(cmd);
    if (!isPingEcho || changed) {
        lastActivityTime = millis();
    }

    bool isPressReply = expectingResponse && !isPingEcho;
    bool suppressFlash = (flags & QUEST_FLAG_SUPPRESS_FLASH) != 0;
    bool preserveTransientState = isPingEcho && (expectingResponse || (!changed && currentLedState != STATE_IDLE));

    switch (cmd.command) {
        case CMD_SET_COLOR:
        case CMD_SET_CONFIG: {
            ledR = cmd.r;
            ledG = cmd.g;
            ledB = cmd.b;
            if (cmd.anim_mode <= ANIM_MAX) {
                animMode = cmd.anim_mode;
            }
            if (cmd.brightness != 0) {
                ledBrightness = cmd.brightness;
            }
            animParam = cmd.param;

            if (!preserveTransientState &&
                (currentLedState == STATE_SUCCEEDED ||
                 currentLedState == STATE_LOCKED ||
                 currentLedState == STATE_FAILED ||
                 currentLedState == STATE_PRESSED)) {
                enterLedState(STATE_IDLE);
            }
            break;
        }
        case CMD_LOCK: {
            ledR = cmd.r;
            ledG = cmd.g;
            ledB = cmd.b;
            if (cmd.anim_mode <= ANIM_MAX) {
                animMode = cmd.anim_mode;
            }
            if (cmd.brightness != 0) {
                ledBrightness = cmd.brightness;
            }
            animParam = cmd.param;

            isLocked = true;
            if (isPressReply && !suppressFlash) {
                enterLedState(STATE_LOCKED);
            } else if (!preserveTransientState && (currentLedState != STATE_CUSTOM_FLASH || !isPingEcho)) {
                enterLedState(STATE_IDLE);
            }
            break;
        }
        case CMD_UNLOCK:
        case CMD_CONFIRM_SUCCESS: {
            ledR = cmd.r;
            ledG = cmd.g;
            ledB = cmd.b;
            if (cmd.anim_mode <= ANIM_MAX) {
                animMode = cmd.anim_mode;
            }
            if (cmd.brightness != 0) {
                ledBrightness = cmd.brightness;
            }
            animParam = cmd.param;

            isLocked = false;
            if (isPressReply && !suppressFlash) {
                enterLedState(STATE_SUCCEEDED);
            } else if (!preserveTransientState && (currentLedState != STATE_CUSTOM_FLASH || !isPingEcho)) {
                enterLedState(STATE_IDLE);
            }
            break;
        }
        case CMD_FLASH: {
            uint32_t durMs = static_cast<uint32_t>(cmd.flash_duration_10ms) * 10UL;
            uint8_t repeats = (cmd.flash_repeats > 0) ? cmd.flash_repeats : 1;
            triggerCustomFlash(cmd.r, cmd.g, cmd.b, durMs, repeats);
            break;
        }
        case CMD_SLEEP: {
            sleepRequested = true;
            break;
        }
        case CMD_SET_SLEEP: {
            sleepTimeoutMin = cmd.flash_repeats;
            lastActivityTime = millis();
            Serial.printf("SYSTEM: Sleep timeout set to %u min\n", sleepTimeoutMin);
            break;
        }
        case CMD_ENTER_OTA: {
            otaRequested = true;
            break;
        }
        default:
            break;
    }

    if (!isPingEcho) {
        expectingResponse = false;
    }
}
} // namespace

void initWiFi() {
    // Radio initialization is owned by QuestNode in initESPNow().
}

void initESPNow() {
    QuestNodeConfig cfg;
    cfg.deviceKind = QUEST_DEV_BUTTON_BOX;
    cfg.capabilities = QUEST_CAP_BUTTON | QUEST_CAP_RGB_LED | QUEST_CAP_DEEP_SLEEP | QUEST_CAP_OTA;
    cfg.fwMajor = FW_VERSION_MAJOR;
    cfg.fwMinor = FW_VERSION_MINOR;
    cfg.deviceName = "ButtonBox";
    cfg.announceIntervalMs = 5000UL;
    cfg.rtcCache = &rtcLinkCache;
    cfg.onConnected = onLinkConnected;
    cfg.onDisconnected = onLinkDisconnected;
    cfg.onDeviceCommand = onLinkDeviceCommand;
    cfg.onIdentify = onLinkIdentify;
    cfg.onEnterOta = onLinkEnterOta;
    cfg.onSleep = onLinkSleep;
    cfg.onSetSleepTimeout = onLinkSetSleepTimeout;
    cfg.onTxResult = onLinkTxResult;

    questNode.begin(cfg);
    if (questNode.deviceId() != 0) {
        boxId = questNode.deviceId();
    }
}

void sendStatusEvent(uint8_t status, bool wokeFromGpio) {
    uint8_t flags = 0;
    if (wokeFromGpio) {
        flags |= QUEST_FLAG_WOKE_GPIO;
    }
    if (isOtaPendingVerify()) {
        flags |= QUEST_FLAG_OTA_PENDING;
    }

    if (status == BTN_STATUS_ANNOUNCE) {
        expectingResponse = false;
        questNode.sendAnnounce(flags);
        return;
    }

    if (status == BTN_STATUS_PRESSED || status == BTN_STATUS_LOCKED_ATTEMPT) {
        expectingResponse = true;
    }

    QuestButtonEventPayload evt;
    evt.status = status;
    evt.locked = isLocked ? 1 : 0;

    bool sent = questNode.sendDeviceEvent(&evt, sizeof(evt), flags);
    if (!sent && questNode.isPaired()) {
        Serial.printf("ESP-NOW send failed for status=%u\n", status);
        if (status == BTN_STATUS_PRESSED || status == BTN_STATUS_LOCKED_ATTEMPT) {
            enterLedState(STATE_FAILED);
            expectingResponse = false;
        }
    }
}

void processEspNowEvents() {
    questNode.update(millis());
    connectionEstablished = questNode.isConnected();
    if (questNode.deviceId() != 0) {
        boxId = questNode.deviceId();
    }
}
