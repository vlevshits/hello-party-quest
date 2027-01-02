#include "LedManager.h"

LedManager::LedManager()
    : _strip(NUM_LEDS, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800),
      _currentMode(LED_MODE_BREATHE),
      _customColor(_strip.Color(0, 80, 255)),
      _lastUpdate(0),
      _modeTimeout(0),
      _chaseTimer(0),
      _blinkTimer(0),
      _breatheVal(0),
      _breatheStep(2),
      _chaseIndex(0),
      _blinkState(false) {}

void LedManager::init() {
    _strip.begin();
    _strip.setBrightness(120);
    setAll(_strip.Color(0, 40, 100));
    Serial.printf("[LedManager] Initialized %d WS2812B LEDs (%d rings x %d LEDs: %d circle + 1 center) on GPIO %d.\n",
                  NUM_LEDS, NUM_RINGS, LEDS_PER_RING, RING_CIRCLE_LEDS, NEOPIXEL_PIN);
}

void LedManager::setAll(uint32_t color) {
    for (int i = 0; i < NUM_LEDS; i++) {
        _strip.setPixelColor(i, color);
    }
    _strip.show();
}

void LedManager::setRingPixel(uint8_t ring, uint8_t indexInRing, uint32_t color) {
    if (ring >= NUM_RINGS || indexInRing >= LEDS_PER_RING) return;
    _strip.setPixelColor(ring * LEDS_PER_RING + indexInRing, color);
}

void LedManager::setSyncPixel(uint8_t indexInRing, uint32_t color) {
    if (indexInRing >= LEDS_PER_RING) return;
    for (uint8_t r = 0; r < NUM_RINGS; r++) {
        _strip.setPixelColor(r * LEDS_PER_RING + indexInRing, color);
    }
}

void LedManager::setSyncCirclePixel(uint8_t indexInCircle, uint32_t color) {
    if (indexInCircle >= RING_CIRCLE_LEDS) return;
    setSyncPixel(indexInCircle, color);
}

void LedManager::setSyncCenterPixel(uint32_t color) {
    setSyncPixel(RING_CENTER_LED_IDX, color);
}

void LedManager::setMode(LedMode mode, uint32_t durationMs) {
    _currentMode = mode;
    _modeTimeout = (durationMs > 0) ? (millis() + durationMs) : 0;
    _chaseTimer = 0;
    _blinkTimer = 0;
    _blinkState = true;
}

void LedManager::setSolidColor(uint8_t r, uint8_t g, uint8_t b) {
    _customColor = _strip.Color(r, g, b);
    _currentMode = LED_MODE_SOLID;
    _modeTimeout = 0;
    setAll(_customColor);
}

LedMode LedManager::getMode() const {
    return _currentMode;
}

void LedManager::update() {
    unsigned long now = millis();
    if (now - _lastUpdate < 25) return;
    _lastUpdate = now;

    // Check if temporary mode expired
    if (_modeTimeout > 0 && now >= _modeTimeout) {
        _currentMode = LED_MODE_BREATHE;
        _modeTimeout = 0;
    }

    switch (_currentMode) {
        case LED_MODE_BREATHE: {
            _breatheVal += _breatheStep;
            if (_breatheVal <= 10 || _breatheVal >= 180) {
                _breatheStep = -_breatheStep;
            }
            // Ambient cyan/blue glow on outer ring with bright core on center
            uint32_t ringColor = _strip.Color(0, (_breatheVal * 50) / 255, _breatheVal);
            uint32_t centerColor = _strip.Color(0, (_breatheVal * 75) / 255, min(255, _breatheVal + 30));
            for (uint8_t i = 0; i < RING_CIRCLE_LEDS; i++) {
                setSyncCirclePixel(i, ringColor);
            }
            setSyncCenterPixel(centerColor);
            _strip.show();
            break;
        }

        case LED_MODE_UNLOCKED: {
            // Bright emerald green on outer circle with brilliant green-white core
            uint32_t greenOuter = _strip.Color(0, 255, 30);
            uint32_t greenCenter = _strip.Color(120, 255, 120);
            for (uint8_t i = 0; i < RING_CIRCLE_LEDS; i++) {
                setSyncCirclePixel(i, greenOuter);
            }
            setSyncCenterPixel(greenCenter);
            _strip.show();
            break;
        }

        case LED_MODE_DENIED: {
            // Bright warning red on both modules
            setAll(_strip.Color(255, 0, 0));
            break;
        }

        case LED_MODE_MOVING: {
            // Motor is moving: Rotary chasing effect on the 6 circle LEDs, with amber center core
            // Both round LED modules spin synchronously in the exact same phase
            if (now - _chaseTimer >= 60) {
                _chaseTimer = now;
                _chaseIndex = (_chaseIndex + 1) % RING_CIRCLE_LEDS;
            }
            for (uint8_t i = 0; i < RING_CIRCLE_LEDS; i++) {
                int dist = (_chaseIndex - i + RING_CIRCLE_LEDS) % RING_CIRCLE_LEDS;
                if (dist == 0) {
                    setSyncCirclePixel(i, _strip.Color(255, 180, 0)); // Leading bright amber head
                } else if (dist == 1) {
                    setSyncCirclePixel(i, _strip.Color(150, 80, 0));  // Mid tail
                } else if (dist == 2) {
                    setSyncCirclePixel(i, _strip.Color(50, 20, 0));   // Faint tail
                } else {
                    setSyncCirclePixel(i, _strip.Color(10, 4, 0));    // Subtle ambient background
                }
            }
            setSyncCenterPixel(_strip.Color(180, 90, 0)); // Steady amber core
            _strip.show();
            break;
        }

        case LED_MODE_CALIBRATING: {
            // Motor homing/calibrating: Clear synchronized amber pulse/blink at 250ms
            if (now - _blinkTimer >= 250) {
                _blinkTimer = now;
                _blinkState = !_blinkState;
            }
            if (_blinkState) {
                for (uint8_t i = 0; i < RING_CIRCLE_LEDS; i++) {
                    setSyncCirclePixel(i, _strip.Color(255, 180, 0));
                }
                setSyncCenterPixel(_strip.Color(255, 220, 40));
            } else {
                setAll(_strip.Color(0, 0, 0));
            }
            _strip.show();
            break;
        }

        case LED_MODE_SOLID:
            setAll(_customColor);
            break;
    }
}
