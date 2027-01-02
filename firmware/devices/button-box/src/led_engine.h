#ifndef LED_ENGINE_H
#define LED_ENGINE_H

#include "main.h"

void initLeds();
void enterLedState(LedState state);
void triggerCustomFlash(uint8_t r, uint8_t g, uint8_t b, uint32_t durationMs, uint8_t repeats);
void clearLedsImmediate();
void handleLEDAnimation();

void renderOtaHoldProgress(uint8_t progress0to255);
void renderOtaMode(int uploadPercent);
void flashOtaStatus(bool success, uint8_t count);

#endif // LED_ENGINE_H

