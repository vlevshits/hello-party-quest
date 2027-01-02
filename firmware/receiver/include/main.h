#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_arduino_version.h>
#include <stdint.h>
#include <quest_wire.h>

// Serial communication settings
#define SERIAL_BAUD 115200
#define HUB_FW_VERSION_MAJOR 3
#define HUB_FW_VERSION_MINOR 0

extern bool hubOtaRequested;

// ESP-NOW and Device Registry Configuration (20 unencrypted peers max on ESP32)
#define MAX_DEVICES 20
#define MAX_LEGACY_BUTTON_ID 10
#define INVALID_BOX_ID 0xFF

// Bounded ASCII command framing limit (Serial & BLE NUS RX)
#define CMD_LINE_MAX_LEN 256

// Fixed-size newline-framed command item queued from BLE RX to loop()
struct CmdLineItem {
    char line[CMD_LINE_MAX_LEN];
};

#endif // MAIN_H
