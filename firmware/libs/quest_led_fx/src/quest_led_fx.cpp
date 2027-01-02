#include "quest_led_fx.h"
#include <quest_wire.h>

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
) {
    if (leds == nullptr || numLeds == 0) {
        return;
    }

    // Pure black across ALL 11 animations when RGB == (0, 0, 0)
    if (r == 0 && g == 0 && b == 0) {
        fill_solid(leds, numLeds, CRGB::Black);
        FastLED.setBrightness(scale8(100, brightness));
        return;
    }

    const CRGB baseColor(r, g, b);

    switch (animMode) {
        case ANIM_STILL: {
            fill_solid(leds, numLeds, baseColor);
            FastLED.setBrightness(scale8(95, brightness));
            break;
        }
        case ANIM_CIRCLE: {
            CRGB dimAmbient = baseColor;
            dimAmbient.nscale8_video(35);
            fill_solid(leds, numLeds, dimAmbient);

            uint32_t stepMs = (animParam > 0) ? (64UL - ((uint32_t)animParam * 54UL) / 255UL) : 32UL;
            uint16_t head = (nowMs / stepMs) % numLeds;
            uint16_t tailLen = (numLeds < 6) ? numLeds : 6;
            for (uint16_t i = 0; i < tailLen; i++) {
                uint16_t idx = (head + numLeds - i) % numLeds;
                uint8_t tailScale = 255 - (i * 42);
                CRGB cometColor = baseColor;
                cometColor.nscale8_video(tailScale);
                leds[idx] = cometColor;
            }
            FastLED.setBrightness(scale8(110, brightness));
            break;
        }
        case ANIM_RAINBOW: {
            uint32_t stepMs = (animParam > 0) ? (40UL - ((uint32_t)animParam * 34UL) / 255UL) : 20UL;
            uint8_t startHue = (nowMs / stepMs) % 256;
            for (uint16_t i = 0; i < numLeds; i++) {
                leds[i] = CHSV(startHue + (i * 256 / numLeds), 240, 220);
            }
            FastLED.setBrightness(scale8(95, brightness));
            break;
        }
        case ANIM_SPARKLE: {
            CRGB baseAmbient = baseColor;
            baseAmbient.nscale8_video(45);
            for (uint16_t i = 0; i < numLeds; i++) {
                leds[i] = blend(leds[i], baseAmbient, 45);
            }
            if (random8() < 70) {
                leds[random8(numLeds)] = CRGB::White;
            }
            FastLED.setBrightness(scale8(105, brightness));
            break;
        }
        case ANIM_PULSE: {
            uint32_t periodMs = (animParam > 0) ? (1000UL - ((uint32_t)animParam * 700UL) / 255UL) : 1000UL;
            uint32_t beatScaled = ((nowMs % periodMs) * 1000UL) / periodMs;
            uint8_t pulseBrightness = 18;
            if (beatScaled < 120) {
                pulseBrightness = map(sin8((beatScaled * 256UL) / 120UL), 0, 255, 24, 140);
            } else if (beatScaled >= 200 && beatScaled < 340) {
                pulseBrightness = map(sin8(((beatScaled - 200) * 256UL) / 140UL), 0, 255, 24, 165);
            }
            fill_solid(leds, numLeds, baseColor);
            FastLED.setBrightness(scale8(pulseBrightness, brightness));
            break;
        }
        case ANIM_PROGRESS: {
            fill_solid(leds, numLeds, CRGB::Black);
            uint32_t totalSub = ((uint32_t)animParam * numLeds * 256UL + 127UL) / 255UL;
            uint16_t fullLeds = static_cast<uint16_t>(totalSub >> 8);
            uint8_t frac = static_cast<uint8_t>(totalSub & 0xFF);

            for (uint16_t i = 0; i < fullLeds && i < numLeds; i++) {
                leds[i] = baseColor;
            }
            if (fullLeds < numLeds && frac > 0) {
                CRGB tip = baseColor;
                tip.nscale8_video(frac);
                leds[fullLeds] = tip;
            }
            FastLED.setBrightness(scale8(120, brightness));
            break;
        }
        case ANIM_QUADRANTS: {
            uint8_t mask = animParam & 0x0F;
            if (mask == 0) {
                mask = 0x0F;
            }
            uint16_t quadSize = numLeds / 4;
            if (quadSize == 0) {
                quadSize = 1;
            }
            for (uint8_t q = 0; q < 4; q++) {
                CRGB blockColor = (mask & (1 << q)) ? baseColor : CRGB::Black;
                uint16_t start = q * quadSize;
                uint16_t end = (q == 3) ? numLeds : (start + quadSize);
                for (uint16_t i = start; i < end && i < numLeds; i++) {
                    leds[i] = blockColor;
                }
            }
            FastLED.setBrightness(scale8(115, brightness));
            break;
        }
        case ANIM_STROBE: {
            uint32_t periodMs = (animParam > 0) ? (300UL - ((uint32_t)animParam * 220UL) / 255UL) : 160UL;
            uint32_t phase = nowMs % periodMs;
            bool onPhase = phase < (periodMs * 35UL) / 100UL;
            fill_solid(leds, numLeds, onPhase ? baseColor : CRGB::Black);
            FastLED.setBrightness(scale8(140, brightness));
            break;
        }
        case ANIM_CHASE_DUAL: {
            CRGB dimAmbient = baseColor;
            dimAmbient.nscale8_video(25);
            fill_solid(leds, numLeds, dimAmbient);

            uint32_t stepMs = (animParam > 0) ? (64UL - ((uint32_t)animParam * 54UL) / 255UL) : 32UL;
            uint16_t head1 = (nowMs / stepMs) % numLeds;
            uint16_t head2 = (head1 + (numLeds / 2)) % numLeds;
            uint16_t tailLen = (numLeds < 5) ? numLeds : 5;
            for (uint16_t i = 0; i < tailLen; i++) {
                uint8_t tailScale = 255 - (i * 50);
                CRGB cometColor = baseColor;
                cometColor.nscale8_video(tailScale);
                leds[(head1 + numLeds - i) % numLeds] = cometColor;
                leds[(head2 + numLeds - i) % numLeds] = cometColor;
            }
            FastLED.setBrightness(scale8(115, brightness));
            break;
        }
        case ANIM_CONFETTI: {
            fadeToBlackBy(leds, numLeds, 22);
            if (random8() < 110) {
                uint16_t pos = random8(numLeds);
                leds[pos] += CHSV(random8(), 220, 255);
            }
            FastLED.setBrightness(scale8(110, brightness));
            break;
        }
        case ANIM_BREATHING:
        default: {
            uint8_t breathVal = beatsin8(16, 22, 125);
            fill_solid(leds, numLeds, baseColor);
            FastLED.setBrightness(scale8(breathVal, brightness));
            break;
        }
    }
}
