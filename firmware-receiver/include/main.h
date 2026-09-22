#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_now.h>
#include <esp_arduino_version.h>

// Serial communication settings
#define SERIAL_BAUD 115200

// ESP-NOW and Wi-Fi Configuration
#define MAX_DEVICES 10

// Upstream Packet: Button Box -> Receiver
typedef struct __attribute__((packed)) {
    uint8_t box_id;
    uint8_t status; // 0 = ANNOUNCE (boot), 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;

// Downstream Packet: Receiver -> Button Box
typedef struct __attribute__((packed)) {
    uint8_t command; // 1 = SET_COLOR/CONFIG, 2 = LOCK, 3 = UNLOCK, 4 = CONFIRM_SUCCESS
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t assigned_id; // Assigned ID for the button box
    uint8_t anim_mode;   // 0 = BREATHING, 1 = STILL, 2 = CIRCLE, 3 = RAINBOW, 4 = SPARKLE, 5 = PULSE
} receiver_packet_t;

// Animation modes for idle/standby
enum ButtonAnimMode {
    ANIM_BREATHING = 0,
    ANIM_STILL     = 1,
    ANIM_CIRCLE    = 2,
    ANIM_RAINBOW   = 3,
    ANIM_SPARKLE   = 4,
    ANIM_PULSE     = 5
};

// Registry entry for tracking button boxes
struct ButtonBoxDevice {
    uint8_t box_id;
    uint8_t mac[6];
    bool active;
    bool locked;
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t anim_mode;
    uint32_t lastSeenMs;
};

// Function prototypes
void initWiFi();
void initESPNow();
void initBLE();
void broadcastOutput(const String& msg);
void broadcastPrintf(const char *format, ...);

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t * recv_info, const uint8_t *incomingData, int len);
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status);
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len);
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status);
#endif

void handleSerialInput();
void processCommand(const String& cmd);
int findDeviceIndex(uint8_t box_id);
int findDeviceByMac(const uint8_t *mac);
uint8_t registerDevice(uint8_t box_id, const uint8_t *mac);
void sendConfigToBox(int devIdx);

#endif // MAIN_H
