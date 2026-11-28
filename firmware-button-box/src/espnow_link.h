#ifndef ESPNOW_LINK_H
#define ESPNOW_LINK_H

#include "main.h"

void initWiFi();
void initESPNow();
void sendStatusEvent(uint8_t status, bool wokeFromGpio = false);
void processEspNowEvents();

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *recv_info, const uint8_t *incomingData, int len);
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status);
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len);
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status);
#endif

#endif // ESPNOW_LINK_H

