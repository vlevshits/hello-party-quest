#include "EspNowManager.h"

EspNowManager* EspNowManager::s_instance = nullptr;

EspNowManager::EspNowManager()
    : _initialized(false),
      _discovered(false),
      _lastSeen(0),
      _macAddress(""),
      _deviceName("ToyBomb"),
      _senderType(DEV_UNKNOWN),
      _state(STATE_START),
      _durationSec(180),
      _remainingSec(180),
      _wireRealIntact(true),
      _wireFakeIntact(true),
      _lastEventType(0),
      _broadcastAddress{0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF} {
    s_instance = this;
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void EspNowManager::onDataRecvStatic(const esp_now_recv_info_t *info, const uint8_t *data, int len) {
    if (s_instance && info) {
        s_instance->handleReceivedPacket(info->src_addr, data, len);
    }
}
#else
void EspNowManager::onDataRecvStatic(const uint8_t *mac_addr, const uint8_t *data, int len) {
    if (s_instance) {
        s_instance->handleReceivedPacket(mac_addr, data, len);
    }
}
#endif

bool EspNowManager::init() {
#if !defined(ESPNOW_ENABLED) || !ESPNOW_ENABLED
    Serial.println(F("[EspNowManager] ESP-NOW is disabled in configuration."));
    return false;
#endif

    if (_initialized) {
        return true;
    }

    Serial.printf("[EspNowManager] Initializing ESP-NOW on Channel %d...\n", ESPNOW_CHANNEL);
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
    esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);

    esp_err_t err = esp_now_init();
    if (err != ESP_OK) {
        Serial.printf("[EspNowManager] ERROR: esp_now_init() failed with code 0x%X\n", err);
        return false;
    }

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    err = esp_now_register_recv_cb(EspNowManager::onDataRecvStatic);
#else
    err = esp_now_register_recv_cb(EspNowManager::onDataRecvStatic);
#endif
    if (err != ESP_OK) {
        Serial.printf("[EspNowManager] Warning: failed to register recv callback: 0x%X\n", err);
    }

    // Register broadcast peer (FF:FF:FF:FF:FF:FF)
    esp_now_peer_info_t peerInfo = {};
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, _broadcastAddress, 6);
    peerInfo.channel = ESPNOW_CHANNEL;
    peerInfo.encrypt = false;
    peerInfo.ifidx = WIFI_IF_STA;

    err = esp_now_add_peer(&peerInfo);
    if (err != ESP_OK && err != ESP_ERR_ESPNOW_EXIST) {
        // Fallback to AP interface if STA interface fails
        peerInfo.ifidx = WIFI_IF_AP;
        err = esp_now_add_peer(&peerInfo);
    }

    if (err == ESP_OK || err == ESP_ERR_ESPNOW_EXIST) {
        Serial.println(F("[EspNowManager] Broadcast peer registered successfully."));
    } else {
        Serial.printf("[EspNowManager] Warning: failed to add broadcast peer: 0x%X\n", err);
    }

    _initialized = true;

    // Send discovery broadcast to locate any active devices (e.g. ToyBomb)
    sendDiscover();

    return true;
}

void EspNowManager::update() {
    // Optional periodic tasks can be performed here
}

bool EspNowManager::isOnline() const {
    if (!_discovered) return false;
    // ToyBomb sends heartbeat every 1s (running) or 5s (idle). Offline if no packet in 12s.
    return (millis() - _lastSeen) < 12000;
}

unsigned long EspNowManager::getLastSeenMs() const {
    if (!_discovered || _lastSeen == 0) return 0;
    return millis() - _lastSeen;
}

void EspNowManager::handleReceivedPacket(const uint8_t* mac, const uint8_t* data, int len) {
    if (!data || len <= 0) return;

    if (len >= (int)sizeof(BombPacket)) {
        const BombPacket* pkt = reinterpret_cast<const BombPacket*>(data);
        if (pkt->magic == ESPNOW_PACKET_MAGIC) {
            // Check target: accept DEV_ANY, DEV_QUEST_BOX, or general announcements/status from ToyBomb
            if (pkt->targetType != DEV_ANY && pkt->targetType != DEV_QUEST_BOX &&
                pkt->senderType != DEV_TOY_BOMB) {
                return;
            }

            _discovered = true;
            _lastSeen = millis();
            _macAddress = formatMac(mac);
            _senderType = pkt->senderType;
            _state = pkt->state;
            _durationSec = pkt->durationSec;
            _remainingSec = pkt->remainingSec;
            _wireRealIntact = (pkt->wireRealIntact != 0);
            _wireFakeIntact = (pkt->wireFakeIntact != 0);
            _lastEventType = pkt->type;

            char buf[9] = {0};
            memcpy(buf, pkt->deviceName, min((size_t)8, sizeof(pkt->deviceName)));
            if (strlen(buf) > 0) {
                _deviceName = String(buf);
            }

            Serial.printf("[ESP-NOW] Rx from %s (%s): type=0x%02X (%s), state=%d (%s), rem=%us, real=%d, fake=%d\n",
                          _deviceName.c_str(), _macAddress.c_str(),
                          _lastEventType, getLastEventName().c_str(),
                          _state, getStateName().c_str(),
                          _remainingSec, _wireRealIntact ? 1 : 0, _wireFakeIntact ? 1 : 0);
            return;
        }
    }

    // Handle ASCII string packets (e.g. debugging or legacy text responses)
    char asciiBuf[64] = {0};
    int copyLen = min(len, (int)sizeof(asciiBuf) - 1);
    memcpy(asciiBuf, data, copyLen);
    asciiBuf[copyLen] = '\0';
    Serial.printf("[ESP-NOW] Rx ASCII from %s: %s\n", formatMac(mac).c_str(), asciiBuf);
}

bool EspNowManager::sendCommand(MessageType cmd, uint16_t durationSec, DeviceType target) {
    if (!_initialized) {
        if (!init()) return false;
    }

    BombPacket packet = {};
    packet.magic       = ESPNOW_PACKET_MAGIC;
    packet.senderType  = DEV_QUEST_BOX;
    packet.targetType  = (cmd == CMD_DISCOVER) ? DEV_ANY : target;
    packet.type        = cmd;
    packet.state       = _state;
    packet.durationSec = durationSec;
    packet.remainingSec = (durationSec > 0) ? durationSec : _remainingSec;
    packet.wireRealIntact = 1;
    packet.wireFakeIntact = 1;
    strncpy(packet.deviceName, ESPNOW_DEVICE_NAME, sizeof(packet.deviceName) - 1);

    esp_err_t res = esp_now_send(_broadcastAddress, reinterpret_cast<const uint8_t*>(&packet), sizeof(packet));
    if (res == ESP_OK) {
        Serial.printf("[ESP-NOW] Sent cmd 0x%02X (%s) target=0x%02X dur=%us\n",
                      cmd, eventToString(cmd).c_str(), packet.targetType, durationSec);
        return true;
    } else {
        Serial.printf("[ESP-NOW] Failed to send cmd 0x%02X: error 0x%X\n", cmd, res);
        return false;
    }
}

bool EspNowManager::sendDiscover() {
    Serial.println(F("[ESP-NOW] Sending CMD_DISCOVER ping..."));
    return sendCommand(CMD_DISCOVER, 0, DEV_ANY);
}

bool EspNowManager::sendStart() {
    Serial.println(F("[ESP-NOW] Sending CMD_START (Arm/Start countdown)..."));
    return sendCommand(CMD_START, 0, DEV_TOY_BOMB);
}

bool EspNowManager::sendStop() {
    Serial.println(F("[ESP-NOW] Sending CMD_STOP (Pause countdown)..."));
    return sendCommand(CMD_STOP, 0, DEV_TOY_BOMB);
}

bool EspNowManager::sendReset() {
    Serial.println(F("[ESP-NOW] Sending CMD_RESET (Reset to ready)..."));
    return sendCommand(CMD_RESET, 0, DEV_TOY_BOMB);
}

bool EspNowManager::sendSetTime(uint16_t durationSec) {
    Serial.printf("[ESP-NOW] Sending CMD_SET_TIME (%u seconds)...\n", durationSec);
    return sendCommand(CMD_SET_TIME, durationSec, DEV_TOY_BOMB);
}

bool EspNowManager::sendGetStatus() {
    Serial.println(F("[ESP-NOW] Sending CMD_GET_STATUS..."));
    return sendCommand(CMD_GET_STATUS, 0, DEV_TOY_BOMB);
}

bool EspNowManager::sendAsciiCommand(const String& cmd) {
    if (!_initialized) {
        if (!init()) return false;
    }

    String trimmed = cmd;
    trimmed.trim();
    if (trimmed.length() == 0) return false;

    esp_err_t res = esp_now_send(_broadcastAddress, (const uint8_t*)trimmed.c_str(), trimmed.length());
    if (res == ESP_OK) {
        Serial.printf("[ESP-NOW] Sent ASCII command: '%s'\n", trimmed.c_str());
        return true;
    } else {
        Serial.printf("[ESP-NOW] Failed to send ASCII command: error 0x%X\n", res);
        return false;
    }
}

String EspNowManager::getStatusJson() const {
    String json = "{";
    json += "\"enabled\":" + String(_initialized ? "true" : "false") + ",";
    json += "\"channel\":" + String(ESPNOW_CHANNEL) + ",";
    json += "\"discovered\":" + String(_discovered ? "true" : "false") + ",";
    bool online = isOnline();
    json += "\"online\":" + String(online ? "true" : "false") + ",";
    json += "\"lastSeenMs\":" + String(getLastSeenMs()) + ",";
    json += "\"mac\":\"" + _macAddress + "\",";
    json += "\"deviceName\":\"" + _deviceName + "\",";
    json += "\"senderType\":" + String(_senderType) + ",";
    json += "\"state\":" + String(_state) + ",";
    json += "\"stateName\":\"" + getStateName() + "\",";
    json += "\"durationSec\":" + String(_durationSec) + ",";
    json += "\"remainingSec\":" + String(_remainingSec) + ",";
    json += "\"wireRealIntact\":" + String(_wireRealIntact ? "true" : "false") + ",";
    json += "\"wireFakeIntact\":" + String(_wireFakeIntact ? "true" : "false") + ",";
    json += "\"lastEventType\":" + String(_lastEventType) + ",";
    json += "\"lastEventName\":\"" + getLastEventName() + "\"";
    json += "}";
    return json;
}

String EspNowManager::stateToString(uint8_t state) {
    switch (state) {
        case STATE_START:   return "START";
        case STATE_RUNNING: return "RUNNING";
        case STATE_SUCCESS: return "SUCCESS";
        case STATE_FAIL:    return "FAIL";
        case STATE_STOPPED: return "STOPPED";
        default:            return "UNKNOWN";
    }
}

String EspNowManager::eventToString(uint8_t eventType) {
    switch (eventType) {
        case CMD_DISCOVER:   return "CMD_DISCOVER";
        case CMD_SET_TIME:   return "CMD_SET_TIME";
        case CMD_START:      return "CMD_START";
        case CMD_STOP:       return "CMD_STOP";
        case CMD_RESET:      return "CMD_RESET";
        case CMD_GET_STATUS: return "CMD_GET_STATUS";
        case EVENT_ANNOUNCE: return "EVENT_ANNOUNCE";
        case EVENT_STATUS:   return "EVENT_STATUS";
        case EVENT_ARMED:    return "EVENT_ARMED";
        case EVENT_DISARMED: return "EVENT_DISARMED";
        case EVENT_EXPLODED: return "EVENT_EXPLODED";
        case EVENT_STOPPED:  return "EVENT_STOPPED";
        case EVENT_RESET:    return "EVENT_RESET";
        default:             return "UNKNOWN";
    }
}

String EspNowManager::formatMac(const uint8_t* mac) {
    if (!mac) return "";
    char buf[18];
    snprintf(buf, sizeof(buf), "%02X:%02X:%02X:%02X:%02X:%02X",
             mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    return String(buf);
}
