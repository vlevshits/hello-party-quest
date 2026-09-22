#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_now.h>
#include <FastLED.h>

// Hardware Pinout
#define BUTTON_PIN 3      // External Button (Active LOW)
#define LED_PIN 4         // External WS2812 Smart LED strip (4 blocks of 8 daisy chained)
#define NUM_LEDS 32       // 4 blocks of 8 = 32 LEDs
#define BOX_HARDWARE_ID 1 // Assigned Box ID (can be configured per device)

// Serial Speed
#define SERIAL_BAUD 115200

// Inactivity timeout before entering deep sleep (10 minutes = 600,000 milliseconds)
#define INACTIVITY_TIMEOUT 600000

// ESP-NOW / WiFi settings
extern uint8_t receiverMac[];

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

// Visual Status Engine states
enum LedState {
    STATE_IDLE,
    STATE_PRESSED,
    STATE_LOCKED,
    STATE_SUCCEEDED,
    STATE_FAILED
};

// Function declarations
void initWiFi();
void initESPNow();
void sendPressEvent();
void sendAnnounce();
void handleLEDAnimation();
void goToSleep();
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t * recv_info, const uint8_t *incomingData, int len);
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status);
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len);
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status);
#endif

#endif // MAIN_H
