#include "espnow_transport.h"
#include "phone_ap.h"
#include "serial_protocol.h"

#include <Preferences.h>
#include <WiFi.h>
#include <esp_mac.h>
#include <esp_wifi.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <stdio.h>
#include <string.h>

namespace {
constexpr size_t ESPNOW_RX_QUEUE_DEPTH = 24;
constexpr char NVS_NS[] = "receiver-hub";
constexpr char NVS_KEY_CHANNEL[] = "wifi_ch";
const uint8_t BROADCAST_MAC[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

QueueHandle_t espNowRxQueue = nullptr;
uint8_t activeChannel = 1;
uint8_t hubMac[6] = {0};
uint32_t hubNetworkId = 0;

bool isValidHubChannel(uint8_t ch) {
    return ch >= 1 && ch <= 11;
}

void saveChannelToNvs(uint8_t ch) {
    Preferences prefs;
    if (prefs.begin(NVS_NS, false)) {
        prefs.putUChar(NVS_KEY_CHANNEL, ch);
        prefs.end();
    }
}
} // namespace

uint8_t getActiveChannel() {
    return activeChannel;
}

uint32_t getHubNetworkId() {
    return hubNetworkId;
}

const uint8_t *getHubMac() {
    return hubMac;
}

void getHubMacString(char *out, size_t len) {
    if (out == nullptr || len == 0) {
        return;
    }
    snprintf(out, len, "%02X:%02X:%02X:%02X:%02X:%02X",
             hubMac[0], hubMac[1], hubMac[2], hubMac[3], hubMac[4], hubMac[5]);
}

uint8_t selectCleanestChannel() {
    int32_t scores[12];
    for (int ch = 1; ch <= 11; ch++) {
        scores[ch] = 0;
    }
    // Slight preference for non-overlapping channels 1, 6, 11
    scores[1] -= 5;
    scores[6] -= 5;
    scores[11] -= 5;

    int found = WiFi.scanNetworks(false, true, false, 120);
    if (found > 0) {
        for (int i = 0; i < found; i++) {
            int32_t apCh = WiFi.channel(i);
            int32_t rssi = WiFi.RSSI(i);
            if (apCh >= 1 && apCh <= 11) {
                int32_t weight = 100 + rssi; // Stronger signal = higher penalty
                if (weight < 10) weight = 10;
                scores[apCh] += weight;
                if (apCh > 1) scores[apCh - 1] += weight / 3;
                if (apCh < 11) scores[apCh + 1] += weight / 3;
            }
        }
    }
    WiFi.scanDelete();

    uint8_t bestCh = 1;
    int32_t bestScore = scores[1];
    for (uint8_t ch = 2; ch <= 11; ch++) {
        if (scores[ch] < bestScore) {
            bestScore = scores[ch];
            bestCh = ch;
        }
    }
    return bestCh;
}

void initWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();

    esp_read_mac(hubMac, ESP_MAC_WIFI_STA);
    hubNetworkId = (static_cast<uint32_t>(hubMac[2]) << 24) |
                   (static_cast<uint32_t>(hubMac[3]) << 16) |
                   (static_cast<uint32_t>(hubMac[4]) << 8) |
                   static_cast<uint32_t>(hubMac[5]);

    uint8_t savedCh = 0;
    Preferences prefs;
    if (prefs.begin(NVS_NS, true)) {
        savedCh = prefs.getUChar(NVS_KEY_CHANNEL, 0);
        prefs.end();
    }

    if (isValidHubChannel(savedCh)) {
        activeChannel = savedCh;
    } else {
        activeChannel = selectCleanestChannel();
        saveChannelToNvs(activeChannel);
    }

    esp_wifi_set_channel(activeChannel, WIFI_SECOND_CHAN_NONE);

    char macStr[18];
    getHubMacString(macStr, sizeof(macStr));
    broadcastPrintf("SYSTEM_MSG:Hub real MAC %s (Channel %u)", macStr, activeChannel);
}

bool setActiveChannel(uint8_t newChannel, bool broadcastMigrate) {
    if (!isValidHubChannel(newChannel)) {
        return false;
    }

    if (broadcastMigrate && newChannel != activeChannel) {
        QuestChannelMigratePayload mig;
        mig.new_channel = newChannel;
        mig.network_id = hubNetworkId;

        QuestFrameHeader hdr;
        hdr.magic = QUEST_WIRE_MAGIC;
        hdr.proto_ver = QUEST_WIRE_PROTO_V2;
        hdr.device_kind = QUEST_DEV_UNKNOWN;
        hdr.device_id = 0;
        hdr.msg_type = QUEST_MSG_CHANNEL_MIGRATE;
        hdr.seq = 0;
        hdr.flags = 0;
        hdr.payload_len = sizeof(mig);
        hdr.fw_major = HUB_FW_VERSION_MAJOR;
        hdr.fw_minor = HUB_FW_VERSION_MINOR;

        for (int i = 0; i < 3; i++) {
            broadcastQuestFrame(hdr, reinterpret_cast<const uint8_t *>(&mig));
            delay(20);
        }
    }

    activeChannel = newChannel;
    saveChannelToNvs(activeChannel);
    esp_wifi_set_channel(activeChannel, WIFI_SECOND_CHAN_NONE);
    return true;
}

void initESPNow() {
    if (espNowRxQueue == nullptr) {
        espNowRxQueue = xQueueCreate(ESPNOW_RX_QUEUE_DEPTH, sizeof(EspNowRxItem));
    }

    if (esp_now_init() != ESP_OK) {
        broadcastOutput("SYSTEM_MSG:Error initializing ESP-NOW");
        return;
    }

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
#endif

    ensurePeerAdded(BROADCAST_MAC);
    broadcastOutput("SYSTEM_MSG:ESP-NOW Initialized Successfully");
}

bool dequeueEspNowPacket(EspNowRxItem &outItem) {
    if (espNowRxQueue == nullptr) {
        return false;
    }
    return xQueueReceive(espNowRxQueue, &outItem, 0) == pdTRUE;
}

bool isZeroMac(const uint8_t *mac) {
    if (mac == nullptr) {
        return true;
    }
    for (int i = 0; i < 6; i++) {
        if (mac[i] != 0) {
            return false;
        }
    }
    return true;
}

bool ensurePeerAdded(const uint8_t *mac) {
    if (isZeroMac(mac)) {
        return false;
    }
    if (esp_now_is_peer_exist(mac)) {
        return true;
    }

    esp_now_peer_info_t peerInfo;
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, mac, 6);
    peerInfo.channel = 0; // Always follow active Wi-Fi interface channel
    peerInfo.encrypt = false;

    return esp_now_add_peer(&peerInfo) == ESP_OK;
}

void removePeer(const uint8_t *mac) {
    if (isZeroMac(mac)) {
        return;
    }
    if (esp_now_is_peer_exist(mac)) {
        esp_now_del_peer(mac);
    }
}

bool sendQuestFrame(const uint8_t *mac, const QuestFrameHeader &hdr, const uint8_t *payload) {
    if (hdr.payload_len > QUEST_MAX_PAYLOAD_LEN) {
        return false;
    }
    if (!ensurePeerAdded(mac)) {
        return false;
    }
    uint8_t buf[QUEST_MAX_FRAME_LEN];
    memcpy(buf, &hdr, sizeof(hdr));
    if (hdr.payload_len > 0 && payload != nullptr) {
        memcpy(buf + sizeof(hdr), payload, hdr.payload_len);
    }
    return esp_now_send(mac, buf, sizeof(hdr) + hdr.payload_len) == ESP_OK;
}

bool broadcastQuestFrame(const QuestFrameHeader &hdr, const uint8_t *payload) {
    return sendQuestFrame(BROADCAST_MAC, hdr, payload);
}

void sendPacketToBox(
    const uint8_t *mac,
    uint8_t command,
    uint8_t r,
    uint8_t g,
    uint8_t b,
    uint8_t assigned_id,
    uint8_t anim_mode,
    uint8_t brightness,
    uint8_t param,
    uint8_t flash_duration_10ms,
    uint8_t flash_repeats,
    uint8_t flags,
    uint8_t reserved
) {
    if (!ensurePeerAdded(mac)) {
        return;
    }

    receiver_packet_t packet;
    packet.command = command;
    packet.r = r;
    packet.g = g;
    packet.b = b;
    packet.assigned_id = assigned_id;
    packet.anim_mode = anim_mode;
    packet.brightness = brightness;
    packet.param = param;
    packet.flash_duration_10ms = flash_duration_10ms;
    packet.flash_repeats = flash_repeats;
    packet.flags = flags;
    packet.reserved = reserved;

    esp_now_send(mac, reinterpret_cast<const uint8_t *>(&packet), sizeof(packet));
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status) {
    (void)tx_info;
    (void)status;
}
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
    (void)mac_addr;
    (void)status;
}
#endif

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *recv_info, const uint8_t *incomingData, int len) {
    const uint8_t *mac_addr = (recv_info != nullptr) ? recv_info->src_addr : nullptr;
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
#endif
    if (mac_addr == nullptr || incomingData == nullptr || len < 2 || espNowRxQueue == nullptr) {
        return;
    }

    EspNowRxItem item;
    memset(&item, 0, sizeof(item));
    memcpy(item.mac, mac_addr, 6);
    size_t copyLen = (static_cast<size_t>(len) <= sizeof(item.raw))
                         ? static_cast<size_t>(len)
                         : sizeof(item.raw);
    item.packetLen = static_cast<uint8_t>(copyLen);
    memcpy(item.raw, incomingData, copyLen);
    xQueueSend(espNowRxQueue, &item, 0);
}
