#ifndef QUEST_LED_FX_H
#define QUEST_LED_FX_H

#include <FastLED.h>
#include <stdint.h>

void questLedRenderAnimation(
    CRGB *leds,
    uint16_t numLeds,
    uint8_t animMode,
    uint8_t r,
    uint8_t g,
    uint8_t b,
    uint8_t animParam,
    uint8_t brightness,
    uint32_t nowMs
);

#endif // QUEST_LED_FX_H
