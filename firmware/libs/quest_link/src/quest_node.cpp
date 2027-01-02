#include "quest_node.h"

#include <Arduino.h>
#include <Preferences.h>
#include <WiFi.h>
#include <esp_arduino_version.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <string.h>

namespace {
constexpr size_t NODE_RX_QUEUE_DEPTH = 8;
constexpr size_t NODE_TX_ACK_QUEUE_DEPTH = 8;
constexpr uint32_t SCAN_RETRY_MS = 40UL;
constexpr uint32_t SCAN_DWELL_MS = 85UL;
constexpr uint32_t SCAN_COOLDOWN_MS = 1500UL;
constexpr uint8_t MAX_FAILED_TX_BEFORE_RESCAN = 3;
constexpr char NVS_NAMESPACE[] = "quest_link";

const uint8_t BROADCAST_MAC[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

struct NodeRxItem {
    uint8_t srcMac[6];
    uint8_t len;
    uint8_t data[QUEST_MAX_FRAME_LEN];
};

QueueHandle_t gRxQueue = nullptr;
QueueHandle_t gTxAckQueue = nullptr;

bool isValidChannel(uint8_t ch) {
    return ch >= 1 && ch <= 13;
}

bool isZeroMac(const uint8_t *mac) {
    if (mac == nullptr) return true;
    for (int i = 0; i < 6; i++) {
        if (mac[i] != 0) return false;
    }
    return true;
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onNodeDataSent(const esp_now_send_info_t *txInfo, esp_now_send_status_t status) {
    (void)txInfo;
#else
void onNodeDataSent(const uint8_t *macAddr, esp_now_send_status_t status) {
    (void)macAddr;
#endif
    uint8_t ok = (status == ESP_NOW_SEND_SUCCESS) ? 1 : 0;
    if (gTxAckQueue != nullptr) {
        xQueueSend(gTxAckQueue, &ok, 0);
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onNodeDataRecv(const esp_now_recv_info_t *recvInfo, const uint8_t *data, int len) {
    const uint8_t *srcMac = (recvInfo != nullptr) ? recvInfo->src_addr : nullptr;
#else
void onNodeDataRecv(const uint8_t *macAddr, const uint8_t *data, int len) {
    const uint8_t *srcMac = macAddr;
#endif
    if (srcMac == nullptr || data == nullptr || gRxQueue == nullptr) {
        return;
    }
    if (len < static_cast<int>(sizeof(QuestFrameHeader)) || len > static_cast<int>(QUEST_MAX_FRAME_LEN)) {
        return;
    }
    if (data[0] != QUEST_WIRE_MAGIC || data[1] != QUEST_WIRE_PROTO_V2) {
        return;
    }

    NodeRxItem item;
    memcpy(item.srcMac, srcMac, 6);
    item.len = static_cast<uint8_t>(len);
    memcpy(item.data, data, static_cast<size_t>(len));
    xQueueSend(gRxQueue, &item, 0);
}
} // namespace

uint8_t QuestNode::nextSeq() {
    _seq++;
    if (_cfg.rtcCache != nullptr) {
        _cfg.rtcCache->seq = _seq;
    }
    return _seq;
}

void QuestNode::syncRtcCache() {
    if (_cfg.rtcCache == nullptr) {
        return;
    }
    _cfg.rtcCache->magic = QUEST_RTC_CACHE_MAGIC;
    memcpy(_cfg.rtcCache->hub_mac, _hubMac, 6);
    _cfg.rtcCache->channel = _channel;
    _cfg.rtcCache->device_id = _deviceId;
    _cfg.rtcCache->network_id = _networkId;
    _cfg.rtcCache->seq = _seq;
    _cfg.rtcCache->valid = (_state == LINK_PAIRED && isValidChannel(_channel) && !isZeroMac(_hubMac)) ? 1 : 0;
}

void QuestNode::loadPairing() {
    // Fast path: deep-sleep RTC cache (zero flash reads for <5ms wake latency)
    if (_cfg.rtcCache != nullptr &&
        _cfg.rtcCache->magic == QUEST_RTC_CACHE_MAGIC &&
        _cfg.rtcCache->valid == 1 &&
        isValidChannel(_cfg.rtcCache->channel) &&
        !isZeroMac(_cfg.rtcCache->hub_mac)) {
        memcpy(_hubMac, _cfg.rtcCache->hub_mac, 6);
        _channel = _cfg.rtcCache->channel;
        _deviceId = _cfg.rtcCache->device_id;
        _networkId = _cfg.rtcCache->network_id;
        _seq = _cfg.rtcCache->seq;
        _state = LINK_PAIRED;
        return;
    }

    // Fallback: persistent NVS pairing
    Preferences prefs;
    if (prefs.begin(NVS_NAMESPACE, true)) {
        uint8_t savedCh = prefs.getUChar("ch", 0);
        uint8_t savedMac[6] = {0};
        size_t macLen = prefs.getBytes("mac", savedMac, 6);
        uint8_t savedId = prefs.getUChar("id", 0);
        uint32_t savedNet = prefs.getUInt("net", 0);
        prefs.end();

        if (macLen == 6 && isValidChannel(savedCh) && !isZeroMac(savedMac)) {
            memcpy(_hubMac, savedMac, 6);
            _channel = savedCh;
            _deviceId = savedId;
            _networkId = savedNet;
            _state = LINK_PAIRED;
            syncRtcCache();
            return;
        }
    }

    memset(_hubMac, 0, 6);
    _channel = 0;
    _deviceId = 0;
    _networkId = 0;
    _state = LINK_SCANNING;
    syncRtcCache();
}

void QuestNode::savePairing() {
    Preferences prefs;
    if (prefs.begin(NVS_NAMESPACE, false)) {
        prefs.putUChar("ch", _channel);
        prefs.putBytes("mac", _hubMac, 6);
        prefs.putUChar("id", _deviceId);
        prefs.putUInt("net", _networkId);
        prefs.end();
    }
    syncRtcCache();
}

void QuestNode::buildScanOrder() {
    _scanCount = 0;
    auto pushUnique = [this](uint8_t ch) {
        if (!isValidChannel(ch)) return;
        for (uint8_t i = 0; i < _scanCount; i++) {
            if (_scanChannels[i] == ch) return;
        }
        if (_scanCount < 13) {
            _scanChannels[_scanCount++] = ch;
        }
    };

    if (isValidChannel(_channel)) {
        pushUnique(_channel);
    }
    const uint8_t preferred[] = {1, 6, 11, 2, 3, 4, 5, 7, 8, 9, 10, 12, 13};
    for (size_t i = 0; i < sizeof(preferred); i++) {
        pushUnique(preferred[i]);
    }
}

bool QuestNode::ensurePeer(const uint8_t *mac) {
    if (mac == nullptr || isZeroMac(mac)) {
        return false;
    }
    if (esp_now_is_peer_exist(mac)) {
        return true;
    }
    esp_now_peer_info_t peerInfo;
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, mac, 6);
    peerInfo.channel = 0; // Follow active Wi-Fi interface channel dynamically
    peerInfo.encrypt = false;
    peerInfo.ifidx = WIFI_IF_STA;
    return esp_now_add_peer(&peerInfo) == ESP_OK;
}

void QuestNode::removeHubPeer() {
    if (!isZeroMac(_hubMac) && esp_now_is_peer_exist(_hubMac)) {
        esp_now_del_peer(_hubMac);
    }
}

bool QuestNode::begin(const QuestNodeConfig &cfg) {
    _cfg = cfg;
    _connected = false;
    _failedTxCount = 0;

    if (gRxQueue == nullptr) {
        gRxQueue = xQueueCreate(NODE_RX_QUEUE_DEPTH, sizeof(NodeRxItem));
    } else {
        xQueueReset(gRxQueue);
    }
    if (gTxAckQueue == nullptr) {
        gTxAckQueue = xQueueCreate(NODE_TX_ACK_QUEUE_DEPTH, sizeof(uint8_t));
    } else {
        xQueueReset(gTxAckQueue);
    }

    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
    esp_wifi_set_ps(WIFI_PS_NONE);

    loadPairing();

    if (esp_now_init() != ESP_OK) {
        Serial.println("[QuestNode] esp_now_init failed");
        return false;
    }

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onNodeDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onNodeDataRecv));
#else
    esp_now_register_send_cb(onNodeDataSent);
    esp_now_register_recv_cb(onNodeDataRecv);
#endif

    ensurePeer(BROADCAST_MAC);

    if (_state == LINK_PAIRED) {
        esp_wifi_set_channel(_channel, WIFI_SECOND_CHAN_NONE);
        ensurePeer(_hubMac);
        _lastAnnounceMs = millis();
    } else {
        startScan();
    }

    return true;
}

void QuestNode::startScan() {
    _state = LINK_SCANNING;
    _connected = false;
    _failedTxCount = 0;
    buildScanOrder();
    _scanIndex = 0;
    _scanStepPhase = 0;
    _scanStepStartMs = millis();

    if (_scanCount > 0) {
        uint8_t ch = _scanChannels[0];
        esp_wifi_set_channel(ch, WIFI_SECOND_CHAN_NONE);
        sendDiscoverReq();
        _scanStepPhase = 1;
    }
}

void QuestNode::clearPairing() {
    removeHubPeer();
    memset(_hubMac, 0, 6);
    _channel = 0;
    _deviceId = 0;
    _networkId = 0;
    _connected = false;
    _failedTxCount = 0;

    Preferences prefs;
    if (prefs.begin(NVS_NAMESPACE, false)) {
        prefs.clear();
        prefs.end();
    }
    syncRtcCache();
    if (_cfg.onDisconnected != nullptr) {
        _cfg.onDisconnected();
    }
    startScan();
}

bool QuestNode::sendFrame(const uint8_t *dstMac, uint8_t msgType, uint8_t flags, const void *payload, uint8_t len) {
    if (dstMac == nullptr || len > QUEST_MAX_PAYLOAD_LEN) {
        return false;
    }
    if (!ensurePeer(dstMac)) {
        return false;
    }

    uint8_t frame[QUEST_MAX_FRAME_LEN];
    QuestFrameHeader hdr;
    hdr.magic = QUEST_WIRE_MAGIC;
    hdr.proto_ver = QUEST_WIRE_PROTO_V2;
    hdr.device_kind = static_cast<uint8_t>(_cfg.deviceKind);
    hdr.device_id = _deviceId;
    hdr.msg_type = msgType;
    hdr.seq = nextSeq();
    hdr.flags = flags;
    hdr.payload_len = len;
    hdr.fw_major = _cfg.fwMajor;
    hdr.fw_minor = _cfg.fwMinor;

    memcpy(frame, &hdr, sizeof(hdr));
    if (len > 0 && payload != nullptr) {
        memcpy(frame + sizeof(hdr), payload, len);
    }

    return esp_now_send(dstMac, frame, sizeof(hdr) + len) == ESP_OK;
}

void QuestNode::sendDiscoverReq() {
    QuestDiscoverReqPayload req;
    memset(&req, 0, sizeof(req));
    req.capabilities = _cfg.capabilities;
    if (_cfg.deviceName != nullptr) {
        strncpy(req.name, _cfg.deviceName, sizeof(req.name) - 1);
    }
    sendFrame(BROADCAST_MAC, QUEST_MSG_DISCOVER_REQ, 0, &req, sizeof(req));
}

bool QuestNode::sendAnnounce(uint8_t flags) {
    if (_state != LINK_PAIRED || isZeroMac(_hubMac)) {
        return false;
    }
    QuestDiscoverReqPayload req;
    memset(&req, 0, sizeof(req));
    req.capabilities = _cfg.capabilities;
    if (_cfg.deviceName != nullptr) {
        strncpy(req.name, _cfg.deviceName, sizeof(req.name) - 1);
    }
    _lastAnnounceMs = millis();
    return sendFrame(_hubMac, QUEST_MSG_ANNOUNCE, flags, &req, sizeof(req));
}

bool QuestNode::sendDeviceEvent(const void *payload, uint8_t len, uint8_t flags) {
    if (_state != LINK_PAIRED || isZeroMac(_hubMac)) {
        return false;
    }
    return sendFrame(_hubMac, QUEST_MSG_DEV_EVENT, flags, payload, len);
}

bool QuestNode::sendDeviceState(const void *payload, uint8_t len, uint8_t flags) {
    if (_state != LINK_PAIRED || isZeroMac(_hubMac)) {
        return false;
    }
    return sendFrame(_hubMac, QUEST_MSG_DEV_STATE, flags, payload, len);
}

void QuestNode::handleRxFrame(const uint8_t *srcMac, const uint8_t *data, uint8_t len) {
    if (len < sizeof(QuestFrameHeader)) {
        return;
    }
    QuestFrameHeader hdr;
    memcpy(&hdr, data, sizeof(hdr));
    if (hdr.magic != QUEST_WIRE_MAGIC || hdr.proto_ver != QUEST_WIRE_PROTO_V2) {
        return;
    }
    if (sizeof(QuestFrameHeader) + hdr.payload_len > len) {
        return;
    }

    const uint8_t *payload = data + sizeof(QuestFrameHeader);
    const uint8_t payloadLen = hdr.payload_len;

    switch (hdr.msg_type) {
        case QUEST_MSG_DISCOVER_ACK: {
            if (payloadLen < sizeof(QuestDiscoverAckPayload)) {
                return;
            }
            // Only accept ACKs while scanning or from our already-paired Hub
            if (_state == LINK_PAIRED && memcmp(srcMac, _hubMac, 6) != 0) {
                return;
            }

            QuestDiscoverAckPayload ack;
            memcpy(&ack, payload, sizeof(ack));
            if (!isValidChannel(ack.channel) || ack.assigned_id == 0) {
                return;
            }

            bool macChanged = (memcmp(_hubMac, srcMac, 6) != 0);
            if (macChanged) {
                removeHubPeer();
            }
            memcpy(_hubMac, srcMac, 6);
            _channel = ack.channel;
            _deviceId = ack.assigned_id;
            _networkId = ack.network_id;
            _state = LINK_PAIRED;
            _connected = true;
            _failedTxCount = 0;

            esp_wifi_set_channel(_channel, WIFI_SECOND_CHAN_NONE);
            ensurePeer(_hubMac);
            savePairing();
            _lastAnnounceMs = millis();

            if (_cfg.onConnected != nullptr) {
                _cfg.onConnected(_deviceId, _channel);
            }
            break;
        }
        case QUEST_MSG_CHANNEL_MIGRATE: {
            if (payloadLen < sizeof(QuestChannelMigratePayload)) {
                return;
            }
            QuestChannelMigratePayload mig;
            memcpy(&mig, payload, sizeof(mig));
            if (!isValidChannel(mig.new_channel)) {
                return;
            }
            bool fromHub = (_state == LINK_PAIRED) &&
                           (memcmp(srcMac, _hubMac, 6) == 0 ||
                            (_networkId != 0 && mig.network_id == _networkId));
            if (!fromHub) {
                return;
            }

            _channel = mig.new_channel;
            esp_wifi_set_channel(_channel, WIFI_SECOND_CHAN_NONE);
            savePairing();
            sendAnnounce(0);
            break;
        }
        case QUEST_MSG_SYS_CMD: {
            if (_state != LINK_PAIRED || memcmp(srcMac, _hubMac, 6) != 0) {
                return;
            }
            if (payloadLen < sizeof(QuestSysCmdPayload)) {
                return;
            }
            _failedTxCount = 0;
            _connected = true;

            QuestSysCmdPayload sys;
            memcpy(&sys, payload, sizeof(sys));
            switch (sys.sys_op) {
                case QUEST_SYS_PING:
                    sendAnnounce(QUEST_FLAG_PING_ECHO);
                    break;
                case QUEST_SYS_IDENTIFY:
                    if (_cfg.onIdentify != nullptr) _cfg.onIdentify();
                    break;
                case QUEST_SYS_ENTER_OTA:
                    if (_cfg.onEnterOta != nullptr) _cfg.onEnterOta();
                    break;
                case QUEST_SYS_SLEEP:
                    if (_cfg.onSleep != nullptr) _cfg.onSleep();
                    break;
                case QUEST_SYS_SET_SLEEP:
                    if (_cfg.onSetSleepTimeout != nullptr) _cfg.onSetSleepTimeout(sys.arg0);
                    break;
                case QUEST_SYS_UNPAIR:
                    clearPairing();
                    break;
                default:
                    break;
            }
            break;
        }
        case QUEST_MSG_DEV_CMD: {
            if (_state != LINK_PAIRED || memcmp(srcMac, _hubMac, 6) != 0) {
                return;
            }
            _failedTxCount = 0;
            _connected = true;
            if (_cfg.onDeviceCommand != nullptr) {
                _cfg.onDeviceCommand(payload, payloadLen, hdr.flags);
            }
            break;
        }
        default:
            break;
    }
}

void QuestNode::update(uint32_t nowMs) {
    // 1. Drain TX ACK queue
    uint8_t ok = 0;
    while (gTxAckQueue != nullptr && xQueueReceive(gTxAckQueue, &ok, 0) == pdTRUE) {
        if (_state != LINK_PAIRED) {
            continue;
        }
        if (ok != 0) {
            _failedTxCount = 0;
            if (!_connected) {
                _connected = true;
                if (_cfg.onConnected != nullptr) {
                    _cfg.onConnected(_deviceId, _channel);
                }
            }
            if (_cfg.onTxResult != nullptr) {
                _cfg.onTxResult(true);
            }
        } else {
            if (_failedTxCount < 255) {
                _failedTxCount++;
            }
            if (_cfg.onTxResult != nullptr) {
                _cfg.onTxResult(false);
            }
            if (_failedTxCount >= MAX_FAILED_TX_BEFORE_RESCAN) {
                bool wasConnected = _connected;
                _connected = false;
                if (wasConnected && _cfg.onDisconnected != nullptr) {
                    _cfg.onDisconnected();
                }
                startScan();
            }
        }
    }

    // 2. Drain RX queue
    NodeRxItem item;
    while (gRxQueue != nullptr && xQueueReceive(gRxQueue, &item, 0) == pdTRUE) {
        handleRxFrame(item.srcMac, item.data, item.len);
    }

    // 3. Drive non-blocking channel-hopping discovery scanner
    if (_state == LINK_SCANNING) {
        uint32_t elapsed = nowMs - _scanStepStartMs;
        if (_scanStepPhase == 2) {
            if (elapsed >= SCAN_COOLDOWN_MS) {
                _scanIndex = 0;
                _scanStepPhase = 0;
                _scanStepStartMs = nowMs;
            }
            return;
        }

        if (_scanStepPhase == 0) {
            if (_scanIndex >= _scanCount) {
                _scanStepPhase = 2;
                _scanStepStartMs = nowMs;
                return;
            }
            esp_wifi_set_channel(_scanChannels[_scanIndex], WIFI_SECOND_CHAN_NONE);
            sendDiscoverReq();
            _scanStepStartMs = nowMs;
            _scanStepPhase = 1;
        } else if (_scanStepPhase == 1) {
            if (elapsed >= SCAN_DWELL_MS) {
                _scanIndex++;
                _scanStepPhase = 0;
                _scanStepStartMs = nowMs;
            } else if (elapsed >= SCAN_RETRY_MS) {
                sendDiscoverReq();
                _scanStepPhase = 3; // waiting for end of dwell
            }
        } else if (_scanStepPhase == 3) {
            if (elapsed >= SCAN_DWELL_MS) {
                _scanIndex++;
                _scanStepPhase = 0;
                _scanStepStartMs = nowMs;
            }
        }
        return;
    }

    // 4. Periodic announce while paired
    if (_state == LINK_PAIRED &&
        _cfg.announceIntervalMs > 0 &&
        (uint32_t)(nowMs - _lastAnnounceMs) >= _cfg.announceIntervalMs) {
        sendAnnounce(0);
    }
}
