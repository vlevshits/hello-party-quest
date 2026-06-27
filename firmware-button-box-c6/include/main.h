#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_now.h>
#include <Arduino_GFX_Library.h>

// Assigned Hardware ID for this touch screen button box
#define BOX_HARDWARE_ID 2

// Serial speed
#define SERIAL_BAUD 115200

// Board: Waveshare ESP32-C6-LCD-1.47 (ST7789, no touch, 18-pin header)
// LCD Pinout
#define GFX_BL  22
#define LCD_DC  15
#define LCD_CS  14
#define LCD_SCK  7
#define LCD_MOSI  6
#define LCD_RST 21

// BOOT button (GPIO9) — active-LOW, usable as tap input after boot
// RST button is wired to EN pin and cannot be used as GPIO
#define BOOT_BTN 9

// Onboard RGB LED (GPIO8)
#define RGB_CONTROL 8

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

// Visual Button box states
enum DeviceStatus {
    STATUS_IDLE,
    STATUS_PRESSED,
    STATUS_LOCKED,
    STATUS_SUCCEEDED,
    STATUS_FAILED
};

// Function prototypes
void initWiFi();
void initESPNow();
void initLCD();
void checkButton();
void handleTouchPress();
void sendPressEvent();
void sendAnnounce();
void drawUI();
void updateRGBLED();
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *recv_info, const uint8_t *incomingData, int len);
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len);
#endif
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const wifi_tx_info_t *tx_info, esp_now_send_status_t status);
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status);
#endif

#endif // MAIN_H
