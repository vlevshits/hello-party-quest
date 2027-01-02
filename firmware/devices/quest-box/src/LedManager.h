#pragma once
#include <Arduino.h>
#include <Adafruit_NeoPixel.h>
#include "config.h"

enum LedMode {
    LED_MODE_BREATHE,
    LED_MODE_UNLOCKED,
    LED_MODE_DENIED,
    LED_MODE_MOVING,
    LED_MODE_CALIBRATING,
    LED_MODE_SOLID
};

class LedManager {
public:
    LedManager();
    void init();
    void update();
    void setMode(LedMode mode, uint32_t durationMs = 0);
    void setSolidColor(uint8_t r, uint8_t g, uint8_t b);
    void setAll(uint32_t color);

    // Apply color to a specific LED inside a specific ring (0..NUM_RINGS-1, indexInRing: 0..LEDS_PER_RING-1)
    void setRingPixel(uint8_t ring, uint8_t indexInRing, uint32_t color);

    // Synchronously set a pixel on all chained rings (indexInRing: 0..LEDS_PER_RING-1)
    void setSyncPixel(uint8_t indexInRing, uint32_t color);

    // Synchronously set outer circle pixel on all chained rings (indexInCircle: 0..RING_CIRCLE_LEDS-1)
    void setSyncCirclePixel(uint8_t indexInCircle, uint32_t color);

    // Synchronously set center pixel on all chained rings (index: RING_CENTER_LED_IDX)
    void setSyncCenterPixel(uint32_t color);

    LedMode getMode() const;

private:
    Adafruit_NeoPixel _strip;
    LedMode _currentMode;
    uint32_t _customColor;
    unsigned long _lastUpdate;
    unsigned long _modeTimeout;
    unsigned long _chaseTimer;
    unsigned long _blinkTimer;
    uint8_t _breatheVal;
    int8_t _breatheStep;
    uint8_t _chaseIndex;
    bool _blinkState;
};
