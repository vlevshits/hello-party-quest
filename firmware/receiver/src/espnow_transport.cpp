#include "espnow_transport.h"
#include "serial_protocol.h"

#include <WiFi.h>
#include <esp_wifi.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <string.h>

namespace {
constexpr size_t ESPNOW_RX_QUEUE_DEPTH = 32;
QueueHandle_t espNowRxQueue = nullptr;
} // namespace

void initWiFi() {
    WiFi.mode(WIFI_STA);
    esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);

    uint8_t customMac[6] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
    esp_err_t err = esp_wifi_set_mac(WIFI_IF_STA, customMac);
    if (err == ESP_OK) {
        broadcastOutput("SYSTEM_MSG:WiFi MAC set to DE:AD:BE:EF:32:01 (Channel 1 locked)");
    } else {
        broadcastPrintf("SYSTEM_MSG:Failed to set MAC: %d", err);
    }

    WiFi.disconnect();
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
    peerInfo.channel = 0;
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
    if (mac_addr == nullptr || incomingData == nullptr || len < 2) {
        return;
    }
    if (espNowRxQueue == nullptr) {
        return;
    }

    EspNowRxItem item;
    memset(&item, 0, sizeof(item));
    memcpy(item.mac, mac_addr, 6);
    size_t copyLen = (static_cast<size_t>(len) < sizeof(button_box_packet_t))
                         ? static_cast<size_t>(len)
                         : sizeof(button_box_packet_t);
    item.packetLen = static_cast<uint8_t>(copyLen);
    memcpy(&item.packet, incomingData, copyLen);
    xQueueSend(espNowRxQueue, &item, 0);
}
