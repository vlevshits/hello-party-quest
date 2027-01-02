#include "led_engine.h"

#include <driver/gpio.h>
#include <esp_task_wdt.h>
#include <quest_led_fx.h>

namespace {
constexpr uint32_t FRAME_INTERVAL_MS = 16; // ~60 FPS non-blocking pacer

CRGB leds[NUM_LEDS];
uint32_t lastFrameMs = 0;
bool forceFrameRedraw = true;

// Custom flash parameters (STATE_CUSTOM_FLASH)
uint8_t flashR = 255;
uint8_t flashG = 255;
uint8_t flashB = 255;
uint32_t flashDurationMs = 200;
uint32_t flashOffGapMs = 120;
uint8_t flashRepeats = 1;

void renderIdleAnimation(uint32_t now) {
    questLedRenderAnimation(leds, NUM_LEDS, animMode, ledR, ledG, ledB, animParam, ledBrightness, now);

    // Subtle offline indicator on 4 cardinal pixels every 2000 ms (only if not blacked out)
    if (!connectionEstablished && (ledR | ledG | ledB) != 0) {
        uint32_t phase = now % 2000UL;
        if (phase < 300UL) {
            uint8_t dimRed = scale8(sin8((phase * 255UL) / 300UL), 90);
            if (dimRed < 24) {
                dimRed = 24;
            }
            const uint8_t cardinals[4] = {0, 8, 16, 24};
            for (uint8_t c = 0; c < 4; c++) {
                leds[cardinals[c]] = CRGB(dimRed, 0, 0);
            }
        }
    }
}
} // namespace

void initLeds() {
    gpio_hold_dis((gpio_num_t)LED_PIN);
    FastLED.addLeds<WS2812, LED_PIN, GRB>(leds, NUM_LEDS);
    FastLED.setMaxPowerInVoltsAndMilliamps(5, 500);
    FastLED.setBrightness(ledBrightness);
    fill_solid(leds, NUM_LEDS, CRGB(ledR, ledG, ledB));
    FastLED.show();
    lastFrameMs = millis();
    forceFrameRedraw = true;
}

void enterLedState(LedState state) {
    currentLedState = state;
    stateTimer = millis();
    forceFrameRedraw = true;
}

void triggerCustomFlash(uint8_t r, uint8_t g, uint8_t b, uint32_t durationMs, uint8_t repeats) {
    flashR = r;
    flashG = g;
    flashB = b;
    flashDurationMs = (durationMs >= 10) ? durationMs : 100;
    flashOffGapMs = (flashDurationMs < 150) ? flashDurationMs : 150;
    flashRepeats = (repeats >= 1) ? repeats : 1;
    currentLedState = STATE_CUSTOM_FLASH;
    stateTimer = millis();
    forceFrameRedraw = true;
}

void clearLedsImmediate() {
    fill_solid(leds, NUM_LEDS, CRGB::Black);
    FastLED.show();
}

void handleLEDAnimation() {
    uint32_t now = millis();

    // Evaluate transient state timeouts on every loop() iteration (< 1 ms latency)
    switch (currentLedState) {
        case STATE_PRESSED:
            if ((uint32_t)(now - stateTimer) > 1500UL) {
                currentLedState = STATE_FAILED;
                stateTimer = now;
                expectingResponse = false;
                forceFrameRedraw = true;
            }
            break;
        case STATE_SUCCEEDED:
            if ((uint32_t)(now - stateTimer) > 350UL) {
                currentLedState = STATE_IDLE;
                expectingResponse = false;
                forceFrameRedraw = true;
            }
            break;
        case STATE_FAILED:
            if ((uint32_t)(now - stateTimer) > 700UL) {
                currentLedState = STATE_IDLE;
                expectingResponse = false;
                forceFrameRedraw = true;
            }
            break;
        case STATE_LOCKED:
            if ((uint32_t)(now - stateTimer) > 500UL) {
                currentLedState = STATE_IDLE;
                expectingResponse = false;
                forceFrameRedraw = true;
            }
            break;
        case STATE_CUSTOM_FLASH: {
            uint32_t totalMs = (uint32_t)flashRepeats * flashDurationMs +
                               (uint32_t)(flashRepeats - 1) * flashOffGapMs;
            if ((uint32_t)(now - stateTimer) >= totalMs) {
                currentLedState = STATE_IDLE;
                forceFrameRedraw = true;
            }
            break;
        }
        case STATE_IDLE:
        default:
            break;
    }

    // Non-blocking ~60 FPS frame pacer
    if (!forceFrameRedraw && (uint32_t)(now - lastFrameMs) < FRAME_INTERVAL_MS) {
        return;
    }
    lastFrameMs = now;
    forceFrameRedraw = false;

    switch (currentLedState) {
        case STATE_IDLE:
            renderIdleAnimation(now);
            break;
        case STATE_PRESSED:
            fill_solid(leds, NUM_LEDS, CRGB(255, 230, 150));
            FastLED.setBrightness(scale8(160, ledBrightness));
            break;
        case STATE_SUCCEEDED:
            fill_solid(leds, NUM_LEDS, CRGB(0, 255, 0));
            FastLED.setBrightness(scale8(160, ledBrightness));
            break;
        case STATE_FAILED:
            fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0));
            FastLED.setBrightness(scale8(160, ledBrightness));
            break;
        case STATE_LOCKED:
            fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0));
            FastLED.setBrightness(scale8(115, ledBrightness));
            break;
        case STATE_CUSTOM_FLASH: {
            uint32_t elapsed = now - stateTimer;
            uint32_t cycleMs = flashDurationMs + flashOffGapMs;
            uint32_t inCycle = (cycleMs > 0) ? (elapsed % cycleMs) : 0;
            if (inCycle < flashDurationMs) {
                fill_solid(leds, NUM_LEDS, CRGB(flashR, flashG, flashB));
                FastLED.setBrightness(scale8(180, ledBrightness));
            } else {
                fill_solid(leds, NUM_LEDS, CRGB::Black);
            }
            break;
        }
    }

    FastLED.show();
}

void renderOtaHoldProgress(uint8_t progress0to255) {
    fill_solid(leds, NUM_LEDS, CRGB::Black);
    uint32_t totalSub = ((uint32_t)progress0to255 * NUM_LEDS * 256UL + 127UL) / 255UL;
    uint8_t fullLeds = static_cast<uint8_t>(totalSub >> 8);
    uint8_t frac = static_cast<uint8_t>(totalSub & 0xFF);
    const CRGB purple(170, 0, 255);

    for (uint8_t i = 0; i < fullLeds && i < NUM_LEDS; i++) {
        leds[i] = purple;
    }
    if (fullLeds < NUM_LEDS && frac > 0) {
        CRGB tip = purple;
        tip.nscale8_video(frac);
        leds[fullLeds] = tip;
    }
    FastLED.setBrightness(scale8(140, ledBrightness));
    FastLED.show();
}

void renderOtaMode(int uploadPercent) {
    if (uploadPercent < 0) {
        fill_solid(leds, NUM_LEDS, CRGB(15, 0, 25));
        uint8_t head1 = (millis() / 40) % NUM_LEDS;
        uint8_t head2 = (head1 + (NUM_LEDS / 2)) % NUM_LEDS;
        for (uint8_t i = 0; i < 5; i++) {
            uint8_t tailScale = 255 - (i * 50);
            CRGB c1(170, 0, 255);
            CRGB c2(0, 220, 255);
            c1.nscale8_video(tailScale);
            c2.nscale8_video(tailScale);
            leds[(head1 + NUM_LEDS - i) % NUM_LEDS] = c1;
            leds[(head2 + NUM_LEDS - i) % NUM_LEDS] = c2;
        }
        FastLED.setBrightness(scale8(130, ledBrightness));
    } else {
        int clamped = uploadPercent;
        if (clamped > 100) clamped = 100;
        fill_solid(leds, NUM_LEDS, CRGB::Black);
        uint32_t totalSub = ((uint32_t)clamped * NUM_LEDS * 256UL) / 100UL;
        uint8_t fullLeds = static_cast<uint8_t>(totalSub >> 8);
        uint8_t frac = static_cast<uint8_t>(totalSub & 0xFF);
        const CRGB green(0, 255, 80);

        for (uint8_t i = 0; i < fullLeds && i < NUM_LEDS; i++) {
            leds[i] = green;
        }
        if (fullLeds < NUM_LEDS && frac > 0) {
            CRGB tip = green;
            tip.nscale8_video(frac);
            leds[fullLeds] = tip;
        }
        FastLED.setBrightness(scale8(150, ledBrightness));
    }
    FastLED.show();
}

void flashOtaStatus(bool success, uint8_t count) {
    const CRGB color = success ? CRGB(0, 255, 0) : CRGB(255, 0, 0);
    FastLED.setBrightness(scale8(160, ledBrightness));
    for (uint8_t i = 0; i < count; i++) {
        fill_solid(leds, NUM_LEDS, color);
        FastLED.show();
        delay(150);
        esp_task_wdt_reset();
        fill_solid(leds, NUM_LEDS, CRGB::Black);
        FastLED.show();
        delay(120);
        esp_task_wdt_reset();
    }
}

