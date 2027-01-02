#include "EspNowManager.h"
#include <string.h>

EspNowManager* EspNowManager::s_instance = nullptr;

EspNowManager::EspNowManager(RelayManager& relay, MotorManager& motor, LedManager& led, RfidManager& rfid)
    : _relay(relay), _motor(motor), _led(led), _rfid(rfid) {
    s_instance = this;
}

void EspNowManager::onConnectedStatic(uint8_t deviceId, uint8_t channel) {
    Serial.printf("[QuestLink] QuestBox connected as ID %u on Channel %u\n", deviceId, channel);
    if (s_instance != nullptr) {
        s_instance->sendStatusState();
        s_instance->sendCardList();
    }
}

void EspNowManager::onDisconnectedStatic() {
    Serial.println(F("[QuestLink] QuestBox disconnected; scanning..."));
}

void EspNowManager::onDeviceCommandStatic(const uint8_t* payload, uint8_t len, uint8_t flags) {
    (void)flags;
    if (s_instance != nullptr) {
        s_instance->handleDeviceCommand(payload, len);
    }
}

void EspNowManager::onIdentifyStatic() {
    if (s_instance != nullptr) {
        s_instance->_led.setMode(LED_MODE_UNLOCKED, 1500);
    }
}

void EspNowManager::onEnterOtaStatic() {
    if (s_instance != nullptr) {
        s_instance->_otaRequested = true;
    }
}

bool EspNowManager::init() {
    QuestNodeConfig cfg;
    cfg.deviceKind = QUEST_DEV_QUEST_BOX;
    cfg.capabilities = QUEST_CAP_LOCKS | QUEST_CAP_MOTOR | QUEST_CAP_RFID | QUEST_CAP_RGB_LED | QUEST_CAP_OTA;
    cfg.fwMajor = FW_VERSION_MAJOR;
    cfg.fwMinor = FW_VERSION_MINOR;
    cfg.deviceName = "QuestBox";
    cfg.announceIntervalMs = 5000UL;
    cfg.onConnected = onConnectedStatic;
    cfg.onDisconnected = onDisconnectedStatic;
    cfg.onDeviceCommand = onDeviceCommandStatic;
    cfg.onIdentify = onIdentifyStatic;
    cfg.onEnterOta = onEnterOtaStatic;
    return _node.begin(cfg);
}

void EspNowManager::buildStatePayload(QuestBoxStatePayload& out) const {
    memset(&out, 0, sizeof(out));
    for (uint8_t ch = 0; ch < NUM_LOCK_CHANNELS; ch++) {
        if (_relay.isUnlocked(ch)) out.locks_energized_mask |= (1U << ch);
        if (_relay.isCoolingDown(ch)) out.locks_cooldown_mask |= (1U << ch);
    }
    if (_relay.isSequenceRunning()) out.flags |= QBOX_STATE_SEQ_RUNNING;
    if (_motor.isCalibrated()) out.flags |= QBOX_STATE_CALIBRATED;
    if (_motor.isHoming()) out.flags |= QBOX_STATE_HOMING;
    if (_motor.isMoving()) out.flags |= QBOX_STATE_MOVING;
    if (_motor.isLimitSwitchPressed()) out.flags |= QBOX_STATE_LIMIT_SWITCH;
    if (_rfidAutoUnlock) out.flags |= QBOX_STATE_RFID_AUTO_UNLOCK;

    out.led_mode = static_cast<uint8_t>(_led.getMode());
    out.motor_pos = static_cast<int32_t>(_motor.getCurrentPosition());
    out.card_count = static_cast<uint8_t>(_rfid.getCardCount());
    out.r = _solidR;
    out.g = _solidG;
    out.b = _solidB;
}

void EspNowManager::sendStatusState() {
    QuestBoxStatePayload state;
    buildStatePayload(state);
    _node.sendDeviceState(&state, sizeof(state));
}

void EspNowManager::sendCardList() {
    const auto& cards = _rfid.getCards();
    if (cards.empty()) {
        QuestBoxRfidCardListEntryPayload entry;
        memset(&entry, 0, sizeof(entry));
        _node.sendDeviceState(&entry, sizeof(entry), QBOX_FLAG_RFID_CARD_ENTRY);
        return;
    }

    uint8_t total = (cards.size() > 255) ? 255 : static_cast<uint8_t>(cards.size());
    for (uint8_t i = 0; i < total; i++) {
        QuestBoxRfidCardListEntryPayload entry;
        memset(&entry, 0, sizeof(entry));
        entry.index = i;
        entry.total = total;
        uint8_t uidLen = (cards[i].uidLen > 7) ? 7 : cards[i].uidLen;
        entry.uid_len = uidLen;
        if (uidLen > 0) {
            memcpy(entry.uid, cards[i].uid, uidLen);
        }
        entry.lock_mask = cards[i].lockMask;
        strncpy(entry.label, cards[i].label.c_str(), sizeof(entry.label) - 1);
        _node.sendDeviceState(&entry, sizeof(entry), QBOX_FLAG_RFID_CARD_ENTRY);
        if (i + 1 < total) {
            delay(8);
        }
    }
}

void EspNowManager::sendRfidScanEvent(const RfidScanResult& scan, const uint8_t* uid, uint8_t uidLen) {
    QuestBoxRfidEventPayload evt;
    memset(&evt, 0, sizeof(evt));
    uint8_t clampedLen = (uidLen > 7) ? 7 : uidLen;
    evt.uid_len = clampedLen;
    if (uid != nullptr && clampedLen > 0) {
        memcpy(evt.uid, uid, clampedLen);
    }
    evt.authorized = scan.isAuthorized ? 1 : 0;
    evt.lock_mask = scan.lockMask;
    strncpy(evt.label, scan.cardLabel.c_str(), sizeof(evt.label) - 1);
    _node.sendDeviceEvent(&evt, sizeof(evt));
}

void EspNowManager::handleDeviceCommand(const uint8_t* payload, uint8_t len) {
    if (payload == nullptr || len < 1) {
        return;
    }
    uint8_t op = payload[0];

    switch (op) {
        case QBOX_CMD_GET_STATUS:
            sendStatusState();
            break;

        case QBOX_CMD_UNLOCK_PULSE: {
            if (len < sizeof(QuestBoxUnlockPulseCmd)) return;
            QuestBoxUnlockPulseCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            uint32_t durMs = (cmd.duration_ms == 0) ? DEFAULT_LOCK_PULSE_MS : cmd.duration_ms;
            if (durMs > MAX_LOCK_PULSE_MS) durMs = MAX_LOCK_PULSE_MS;
            _relay.unlockMask(cmd.mask, durMs);
            _led.setMode(LED_MODE_UNLOCKED, 1500);
            sendStatusState();
            break;
        }

        case QBOX_CMD_UNLOCK_SEQ: {
            if (len < sizeof(QuestBoxUnlockSeqCmd)) return;
            QuestBoxUnlockSeqCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            uint32_t pulseMs = (cmd.pulse_ms == 0) ? STARTUP_DOOR_PULSE_MS : cmd.pulse_ms;
            if (pulseMs > MAX_LOCK_PULSE_MS) pulseMs = MAX_LOCK_PULSE_MS;
            uint32_t intervalMs = (cmd.interval_ms == 0) ? STARTUP_DOOR_INTERVAL_MS : cmd.interval_ms;
            _relay.startSequence(pulseMs, intervalMs, cmd.mask);
            _led.setMode(LED_MODE_UNLOCKED, 1500);
            sendStatusState();
            break;
        }

        case QBOX_CMD_LOCK_ALL:
            _relay.lockAll();
            sendStatusState();
            break;

        case QBOX_CMD_MOTOR_HOME:
            _motor.startHoming();
            _led.setMode(LED_MODE_CALIBRATING);
            sendStatusState();
            break;

        case QBOX_CMD_MOTOR_MOVE: {
            if (len < sizeof(QuestBoxMotorCmd)) return;
            QuestBoxMotorCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            _motor.move(cmd.value);
            _led.setMode(LED_MODE_MOVING);
            sendStatusState();
            break;
        }

        case QBOX_CMD_MOTOR_MOVE_TO: {
            if (len < sizeof(QuestBoxMotorCmd)) return;
            QuestBoxMotorCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            long target = cmd.value;
            if (target < MOTOR_BOTTOM_POS) target = MOTOR_BOTTOM_POS;
            if (target > MOTOR_TOP_POS) target = MOTOR_TOP_POS;
            _motor.moveTo(target);
            _led.setMode(LED_MODE_MOVING);
            sendStatusState();
            break;
        }

        case QBOX_CMD_MOTOR_STOP:
            _motor.stop();
            _led.setMode(LED_MODE_BREATHE);
            sendStatusState();
            break;

        case QBOX_CMD_SET_LED: {
            if (len < sizeof(QuestBoxLedCmd)) return;
            QuestBoxLedCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            if (cmd.mode == static_cast<uint8_t>(LED_MODE_SOLID)) {
                _solidR = cmd.r;
                _solidG = cmd.g;
                _solidB = cmd.b;
                _led.setSolidColor(cmd.r, cmd.g, cmd.b);
            } else if (cmd.mode <= static_cast<uint8_t>(LED_MODE_SOLID)) {
                _led.setMode(static_cast<LedMode>(cmd.mode), cmd.duration_ms);
            }
            sendStatusState();
            break;
        }

        case QBOX_CMD_RFID_SET_AUTO_UNLOCK: {
            if (len < sizeof(QuestBoxRfidAutoCmd)) return;
            QuestBoxRfidAutoCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            _rfidAutoUnlock = (cmd.enabled != 0);
            sendStatusState();
            break;
        }

        case QBOX_CMD_RFID_UPSERT_CARD: {
            if (len < sizeof(QuestBoxRfidUpsertCmd)) return;
            QuestBoxRfidUpsertCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            uint8_t uidLen = (cmd.uid_len == 7) ? 7 : 4;
            char labelBuf[17];
            memcpy(labelBuf, cmd.label, 16);
            labelBuf[16] = '\0';
            String uidStr = RfidManager::formatUid(cmd.uid, uidLen);
            _rfid.addOrUpdateCard(uidStr, String(labelBuf), cmd.lock_mask);
            sendStatusState();
            sendCardList();
            break;
        }

        case QBOX_CMD_RFID_DELETE_CARD: {
            if (len < sizeof(QuestBoxRfidDeleteCmd)) return;
            QuestBoxRfidDeleteCmd cmd;
            memcpy(&cmd, payload, sizeof(cmd));
            uint8_t uidLen = (cmd.uid_len == 7) ? 7 : 4;
            String uidStr = RfidManager::formatUid(cmd.uid, uidLen);
            _rfid.deleteCard(uidStr);
            sendStatusState();
            sendCardList();
            break;
        }

        case QBOX_CMD_RFID_RESET_CARDS:
            _rfid.resetToDefaults();
            sendStatusState();
            sendCardList();
            break;

        case QBOX_CMD_RFID_LIST_CARDS:
            sendCardList();
            break;

        default:
            Serial.printf("[QuestLink] Unknown QuestBox op: %u\n", op);
            break;
    }
}

void EspNowManager::update() {
    unsigned long now = millis();
    _node.update(now);

    if (!_node.isConnected()) {
        return;
    }

    uint8_t curEnergized = 0;
    for (uint8_t ch = 0; ch < NUM_LOCK_CHANNELS; ch++) {
        if (_relay.isUnlocked(ch)) curEnergized |= (1U << ch);
    }
    bool curMoving = _motor.isMoving();

    if (curEnergized != _lastEnergizedMask || curMoving != _lastMoving || (now - _lastStateMs >= 5000UL)) {
        _lastEnergizedMask = curEnergized;
        _lastMoving = curMoving;
        _lastStateMs = now;
        sendStatusState();
    }
}
