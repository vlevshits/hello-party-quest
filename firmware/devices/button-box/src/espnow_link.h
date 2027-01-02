#ifndef ESPNOW_LINK_H
#define ESPNOW_LINK_H

#include "main.h"

void initWiFi();
void initESPNow();
void sendStatusEvent(uint8_t status, bool wokeFromGpio = false);
void processEspNowEvents();

#endif // ESPNOW_LINK_H
