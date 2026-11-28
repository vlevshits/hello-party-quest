#ifndef ESPNOW_TRANSPORT_H
#define ESPNOW_TRANSPORT_H

#include "main.h"
#include <esp_now.h>
#include <esp_arduino_version.h>

// Queued upstream ESP-NOW packet transferred from Wi-Fi Core 0 callback to loop() Core 1
struct EspNowRxItem {
    uint8_t mac[6];
    uint8_t packetLen;
    button_box_packet_t packet;
};

void initWiFi();
void initESPNow();

// Pop next received ESP-NOW packet on loop() task; returns false when queue is empty
bool dequeueEspNowPacket(EspNowRxItem &outItem);

// Peer table management
bool isZeroMac(const uint8_t *mac);
bool ensurePeerAdded(const uint8_t *mac);
void removePeer(const uint8_t *mac);

// Send 12-byte downstream receiver_packet_t to a target Button Box MAC
void sendPacketToBox(
    const uint8_t *mac,
    uint8_t command,
    uint8_t r,
    uint8_t g,
    uint8_t b,
    uint8_t assigned_id,
    uint8_t anim_mode,
    uint8_t brightness = 0,
    uint8_t param = 0,
    uint8_t flash_duration_10ms = 0,
    uint8_t flash_repeats = 0,
    uint8_t flags = 0,
    uint8_t reserved = 0
);

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *recv_info, const uint8_t *incomingData, int len);
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status);
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len);
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status);
#endif

#endif // ESPNOW_TRANSPORT_H
