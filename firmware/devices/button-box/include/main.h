#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_arduino_version.h>
#include <esp_now.h>
#include <FastLED.h>
#include <stdint.h>
#include <quest_wire.h>

// Hardware Pinout (ONLY pins 3 and 4 are connected)
#define BUTTON_PIN 3      // External Button (Active LOW)
#define LED_PIN    4      // External WS2812 Smart LED strip (4 blocks of 8 daisy chained)
#define NUM_LEDS   32     // 4 blocks of 8 = 32 LEDs

// Serial & Firmware Metadata
#define SERIAL_BAUD             115200
#define FW_VERSION_MAJOR        2
#define FW_VERSION_MINOR        1
#define DEFAULT_SLEEP_TIMEOUT_MIN 10
#define DEFAULT_BRIGHTNESS      200

// Visual Status Engine states
enum LedState {
    STATE_IDLE,
    STATE_PRESSED,
    STATE_LOCKED,
    STATE_SUCCEEDED,
    STATE_FAILED,
    STATE_CUSTOM_FLASH
};

// RTC-persistent configuration & state (defined with RTC_DATA_ATTR in main.cpp)
extern bool isLocked;
extern uint8_t ledR;
extern uint8_t ledG;
extern uint8_t ledB;
extern uint8_t boxId;
extern uint8_t animMode;
extern uint8_t ledBrightness;
extern uint8_t animParam;
extern uint8_t sleepTimeoutMin;
extern uint8_t packetSeq;

// Runtime state (defined in main.cpp)
extern LedState currentLedState;
extern unsigned long lastActivityTime;
extern unsigned long stateTimer;
extern bool expectingResponse;
extern bool connectionEstablished;
extern bool sleepRequested;
extern bool otaRequested;
extern uint8_t receiverMac[];

void goToSleep();

#endif // MAIN_H
