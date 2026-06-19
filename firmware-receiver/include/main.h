#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_now.h>

// Serial communication settings
#define SERIAL_BAUD 115200

// ESP-NOW and Wi-Fi Configuration
#define MAX_DEVICES 10

// Upstream Packet: Button Box -> Receiver
typedef struct __attribute__((packed)) {
    uint8_t box_id;
    uint8_t status; // 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;

// Downstream Packet: Receiver -> Button Box
typedef struct __attribute__((packed)) {
    uint8_t command; // 1 = SET_COLOR, 2 = LOCK, 3 = UNLOCK, 4 = CONFIRM_SUCCESS
    uint8_t r;
    uint8_t g;
    uint8_t b;
} receiver_packet_t;

// Registry entry for tracking button boxes
struct ButtonBoxDevice {
    uint8_t box_id;
    uint8_t mac[6];
    bool active;
    bool locked;
    uint8_t r;
    uint8_t g;
    uint8_t b;
};

// Function prototypes
void initWiFi();
void initESPNow();
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len);
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status);
void handleSerialInput();
void processCommand(const String& cmd);
int findDeviceIndex(uint8_t box_id);
int findDeviceByMac(const uint8_t *mac);
void registerDevice(uint8_t box_id, const uint8_t *mac);
void sendConfigToBox(int devIdx);

#endif // MAIN_H
