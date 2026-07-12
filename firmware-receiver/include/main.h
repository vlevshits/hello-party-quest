#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_now.h>
#include <esp_arduino_version.h>

// Serial communication settings
#define SERIAL_BAUD 115200

// ESP-NOW and Wi-Fi Configuration
#define MAX_DEVICES 10
#define SIMON_MAX_SEQ 32

// Upstream Packet: Button Box -> Receiver
typedef struct __attribute__((packed)) {
    uint8_t box_id;
    uint8_t status; // 0 = ANNOUNCE (boot), 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;

// Downstream Packet: Receiver -> Button Box
typedef struct __attribute__((packed)) {
    uint8_t command; // 1 = SET_COLOR, 2 = LOCK, 3 = UNLOCK, 4 = CONFIRM_SUCCESS
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t assigned_id; // Assigned ID for the button box
} receiver_packet_t;

enum OperatingMode {
    MODE_SIMPLE          = 0,
    MODE_FIRST_WIN       = 1,
    MODE_PRESS_ALL       = 2,
    MODE_COLOR_MATCH     = 3,
    MODE_SIMON           = 4,
    MODE_HOT_POTATO      = 5,
    MODE_FASTEST_FINGER  = 6,
    MODE_WHACK_MOLE      = 7,
    MODE_ELIMINATION     = 8
};

enum RoundState {
    ROUND_IDLE      = 0,
    ROUND_ACTIVE    = 1,
    ROUND_CHECKING  = 2,
    ROUND_FINISHED  = 3,
    ROUND_WAITING   = 4   // Fastest Finger: get-ready phase
};

// Registry entry for tracking button boxes
struct ButtonBoxDevice {
    uint8_t box_id;
    uint8_t mac[6];
    bool active;
    bool locked;
    bool eliminated;     // Elimination mode: permanently out
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t temp_r;
    uint8_t temp_g;
    uint8_t temp_b;
    bool use_temp_color;
};

// Function prototypes
void initWiFi();
void initESPNow();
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
void lockAllActive();
void turnOffAllActive();

#endif // MAIN_H
