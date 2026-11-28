#include "led_engine.h"

#include <driver/gpio.h>
#include <esp_task_wdt.h>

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
    // Pure black across ALL 11 animations when RGB == (0, 0, 0)
    if (ledR == 0 && ledG == 0 && ledB == 0) {
        fill_solid(leds, NUM_LEDS, CRGB::Black);
        FastLED.setBrightness(scale8(100, ledBrightness));
        return;
    }

    const CRGB baseColor(ledR, ledG, ledB);

    switch (animMode) {
        case ANIM_STILL: {
            fill_solid(leds, NUM_LEDS, baseColor);
            FastLED.setBrightness(scale8(95, ledBrightness));
            break;
        }
        case ANIM_CIRCLE: {
            CRGB dimAmbient = baseColor;
            dimAmbient.nscale8_video(35);
            fill_solid(leds, NUM_LEDS, dimAmbient);

            uint32_t stepMs = (animParam > 0) ? (64UL - ((uint32_t)animParam * 54UL) / 255UL) : 32UL;
            uint8_t head = (now / stepMs) % NUM_LEDS;
            for (uint8_t i = 0; i < 6; i++) {
                uint8_t idx = (head + NUM_LEDS - i) % NUM_LEDS;
                uint8_t tailScale = 255 - (i * 42);
                CRGB cometColor = baseColor;
                cometColor.nscale8_video(tailScale);
                leds[idx] = cometColor;
            }
            FastLED.setBrightness(scale8(110, ledBrightness));
            break;
        }
        case ANIM_RAINBOW: {
            uint32_t stepMs = (animParam > 0) ? (40UL - ((uint32_t)animParam * 34UL) / 255UL) : 20UL;
            uint8_t startHue = (now / stepMs) % 256;
            for (int i = 0; i < NUM_LEDS; i++) {
                leds[i] = CHSV(startHue + (i * 256 / NUM_LEDS), 240, 220);
            }
            FastLED.setBrightness(scale8(95, ledBrightness));
            break;
        }
        case ANIM_SPARKLE: {
            CRGB baseAmbient = baseColor;
            baseAmbient.nscale8_video(45);
            for (int i = 0; i < NUM_LEDS; i++) {
                leds[i] = blend(leds[i], baseAmbient, 45);
            }
            if (random8() < 70) {
                leds[random8(NUM_LEDS)] = CRGB::White;
            }
            FastLED.setBrightness(scale8(105, ledBrightness));
            break;
        }
        case ANIM_PULSE: {
            uint32_t periodMs = (animParam > 0) ? (1000UL - ((uint32_t)animParam * 700UL) / 255UL) : 1000UL;
            uint32_t beatScaled = ((now % periodMs) * 1000UL) / periodMs;
            uint8_t pulseBrightness = 18;
            if (beatScaled < 120) {
                pulseBrightness = map(sin8((beatScaled * 256UL) / 120UL), 0, 255, 24, 140);
            } else if (beatScaled >= 200 && beatScaled < 340) {
                pulseBrightness = map(sin8(((beatScaled - 200) * 256UL) / 140UL), 0, 255, 24, 165);
            }
            fill_solid(leds, NUM_LEDS, baseColor);
            FastLED.setBrightness(scale8(pulseBrightness, ledBrightness));
            break;
        }
        case ANIM_PROGRESS: {
            fill_solid(leds, NUM_LEDS, CRGB::Black);
            uint32_t totalSub = ((uint32_t)animParam * NUM_LEDS * 256UL + 127UL) / 255UL;
            uint8_t fullLeds = static_cast<uint8_t>(totalSub >> 8);
            uint8_t frac = static_cast<uint8_t>(totalSub & 0xFF);

            for (uint8_t i = 0; i < fullLeds && i < NUM_LEDS; i++) {
                leds[i] = baseColor;
            }
            if (fullLeds < NUM_LEDS && frac > 0) {
                CRGB tip = baseColor;
                tip.nscale8_video(frac);
                leds[fullLeds] = tip;
            }
            FastLED.setBrightness(scale8(120, ledBrightness));
            break;
        }
        case ANIM_QUADRANTS: {
            uint8_t mask = animParam & 0x0F;
            if (mask == 0) {
                mask = 0x0F;
            }
            for (uint8_t q = 0; q < 4; q++) {
                CRGB blockColor = (mask & (1 << q)) ? baseColor : CRGB::Black;
                for (uint8_t i = 0; i < 8; i++) {
                    leds[q * 8 + i] = blockColor;
                }
            }
            FastLED.setBrightness(scale8(115, ledBrightness));
            break;
        }
        case ANIM_STROBE: {
            uint32_t periodMs = (animParam > 0) ? (300UL - ((uint32_t)animParam * 220UL) / 255UL) : 160UL;
            uint32_t phase = now % periodMs;
            bool onPhase = phase < (periodMs * 35UL) / 100UL;
            fill_solid(leds, NUM_LEDS, onPhase ? baseColor : CRGB::Black);
            FastLED.setBrightness(scale8(140, ledBrightness));
            break;
        }
        case ANIM_CHASE_DUAL: {
            CRGB dimAmbient = baseColor;
            dimAmbient.nscale8_video(25);
            fill_solid(leds, NUM_LEDS, dimAmbient);

            uint32_t stepMs = (animParam > 0) ? (64UL - ((uint32_t)animParam * 54UL) / 255UL) : 32UL;
            uint8_t head1 = (now / stepMs) % NUM_LEDS;
            uint8_t head2 = (head1 + (NUM_LEDS / 2)) % NUM_LEDS;
            for (uint8_t i = 0; i < 5; i++) {
                uint8_t tailScale = 255 - (i * 50);
                CRGB cometColor = baseColor;
                cometColor.nscale8_video(tailScale);
                leds[(head1 + NUM_LEDS - i) % NUM_LEDS] = cometColor;
                leds[(head2 + NUM_LEDS - i) % NUM_LEDS] = cometColor;
            }
            FastLED.setBrightness(scale8(115, ledBrightness));
            break;
        }
        case ANIM_CONFETTI: {
            fadeToBlackBy(leds, NUM_LEDS, 22);
            if (random8() < 110) {
                uint8_t pos = random8(NUM_LEDS);
                leds[pos] += CHSV(random8(), 220, 255);
            }
            FastLED.setBrightness(scale8(110, ledBrightness));
            break;
        }
        case ANIM_BREATHING:
        default: {
            uint8_t breathVal = beatsin8(16, 22, 125);
            fill_solid(leds, NUM_LEDS, baseColor);
            FastLED.setBrightness(scale8(breathVal, ledBrightness));
            break;
        }
    }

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

