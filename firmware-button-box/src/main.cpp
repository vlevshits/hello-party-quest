#include "main.h"
#include "espnow_link.h"
#include "led_engine.h"
#include "ota_mode.h"

#include <WiFi.h>
#include <driver/gpio.h>
#include <esp_now.h>
#include <esp_sleep.h>
#include <esp_task_wdt.h>

// RTC-persistent configuration & state (survives deep sleep)
RTC_DATA_ATTR bool isLocked = false;
RTC_DATA_ATTR uint8_t ledR = 0;
RTC_DATA_ATTR uint8_t ledG = 128;
RTC_DATA_ATTR uint8_t ledB = 255;
RTC_DATA_ATTR uint8_t boxId = 0;
RTC_DATA_ATTR uint8_t animMode = ANIM_BREATHING;
RTC_DATA_ATTR uint8_t ledBrightness = DEFAULT_BRIGHTNESS;
RTC_DATA_ATTR uint8_t animParam = 0;
RTC_DATA_ATTR uint8_t sleepTimeoutMin = DEFAULT_SLEEP_TIMEOUT_MIN;
RTC_DATA_ATTR uint8_t packetSeq = 0;

// Runtime state shared across modules
LedState currentLedState = STATE_IDLE;
unsigned long lastActivityTime = 0;
unsigned long stateTimer = 0;
bool expectingResponse = false;
bool connectionEstablished = false;
bool sleepRequested = false;
bool otaRequested = false;
uint8_t receiverMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};

namespace {
constexpr uint32_t ANNOUNCE_INTERVAL_MS = 5000UL;
constexpr uint32_t BOUNCE_LOCKOUT_MS = 50UL;
constexpr uint32_t RAPID_TAP_COOLDOWN_MS = 150UL;
constexpr uint32_t RELEASE_STABLE_MS = 30UL;
constexpr uint32_t LONG_PRESS_MS = 1000UL;
constexpr uint32_t OTA_HOLD_START_MS = 3000UL;
constexpr uint32_t OTA_HOLD_TRIGGER_MS = 10000UL;
constexpr uint32_t WDT_TIMEOUT_MS = 10000UL;

unsigned long lastAnnounceTime = 0;

// Instant Leading-Edge Input FSM state
bool btnActive = false;
uint32_t btnEdgeMs = 0;
uint32_t btnPressStartMs = 0;
uint32_t lastPressTriggerMs = 0;
uint32_t releaseHighStartMs = 0;
bool longPressFired = false;
bool pressEventSent = false;
bool otaHoldRendering = false;
uint32_t lastOtaHoldLedMs = 0;

void initWatchdog() {
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_task_wdt_config_t wdt_config = {
        .timeout_ms = WDT_TIMEOUT_MS,
        .idle_core_mask = 0,
        .trigger_panic = true
    };
    if (esp_task_wdt_reconfigure(&wdt_config) != ESP_OK) {
        esp_task_wdt_init(&wdt_config);
    }
    if (esp_task_wdt_status(NULL) != ESP_OK) {
        esp_task_wdt_add(NULL);
    }
#else
    esp_task_wdt_init(WDT_TIMEOUT_MS / 1000UL, true);
    esp_task_wdt_add(NULL);
#endif
}

void pollButtonFsm(uint32_t now) {
    int raw = digitalRead(BUTTON_PIN);

    if (!btnActive) {
        if (raw == LOW && (uint32_t)(now - btnEdgeMs) >= BOUNCE_LOCKOUT_MS) {
            // Instant leading-edge trigger (< 1 ms latency)
            btnActive = true;
            btnEdgeMs = now;
            btnPressStartMs = now;
            releaseHighStartMs = 0;
            longPressFired = false;
            lastActivityTime = now;

            if ((uint32_t)(now - lastPressTriggerMs) >= RAPID_TAP_COOLDOWN_MS &&
                currentLedState != STATE_PRESSED &&
                currentLedState != STATE_LOCKED) {
                lastPressTriggerMs = now;
                pressEventSent = true;
                if (isLocked) {
                    enterLedState(STATE_LOCKED);
                    sendStatusEvent(BTN_STATUS_LOCKED_ATTEMPT, false);
                } else {
                    enterLedState(STATE_PRESSED);
                    sendStatusEvent(BTN_STATUS_PRESSED, false);
                }
            } else {
                pressEventSent = false;
            }
        }
        return;
    }

    // Button is currently held
    if (raw == LOW) {
        releaseHighStartMs = 0;
        lastActivityTime = now;

        uint32_t holdMs = now - btnPressStartMs;
        if (!longPressFired && holdMs >= LONG_PRESS_MS) {
            longPressFired = true;
            sendStatusEvent(BTN_STATUS_LONG_PRESS, false);
        }

        // Fail-safe Offline OTA Hold (only when Hub is NOT connected)
        if (!connectionEstablished) {
            if (holdMs >= OTA_HOLD_TRIGGER_MS) {
                otaHoldRendering = false;
                enterOtaMode();
            } else if (holdMs >= OTA_HOLD_START_MS) {
                otaHoldRendering = true;
                if ((uint32_t)(now - lastOtaHoldLedMs) >= 16UL) {
                    lastOtaHoldLedMs = now;
                    uint8_t progress = static_cast<uint8_t>(
                        ((holdMs - OTA_HOLD_START_MS) * 255UL) /
                        (OTA_HOLD_TRIGGER_MS - OTA_HOLD_START_MS));
                    renderOtaHoldProgress(progress);
                }
            }
        } else {
            otaHoldRendering = false;
        }
    } else {
        // Button released; confirm stable HIGH for RELEASE_STABLE_MS
        if (releaseHighStartMs == 0) {
            releaseHighStartMs = now;
        } else if ((uint32_t)(now - releaseHighStartMs) >= RELEASE_STABLE_MS &&
                   (uint32_t)(now - btnEdgeMs) >= BOUNCE_LOCKOUT_MS) {
            btnActive = false;
            btnEdgeMs = now;
            releaseHighStartMs = 0;
            otaHoldRendering = false;
            lastActivityTime = now;
            if (pressEventSent) {
                pressEventSent = false;
                sendStatusEvent(BTN_STATUS_RELEASED, false);
            }
        }
    }
}
} // namespace

void setup() {
    // Capture wakeup reason immediately before any delay
    esp_sleep_wakeup_cause_t wakeup_reason = esp_sleep_get_wakeup_cause();

    // Release deep-sleep GPIO hold on LED_PIN before initializing FastLED
    gpio_hold_dis((gpio_num_t)LED_PIN);

    Serial.begin(SERIAL_BAUD);
    if (wakeup_reason != ESP_SLEEP_WAKEUP_GPIO) {
        delay(500);
    }

    Serial.printf("\n=== Quest Hub Button Box FW v%u.%u ===\n",
                  FW_VERSION_MAJOR, FW_VERSION_MINOR);
    Serial.printf("Wakeup cause: %d | Box ID: %u\n", wakeup_reason, boxId);

    pinMode(BUTTON_PIN, INPUT_PULLUP);
    initLeds();
    initWiFi();
    initESPNow();
    initWatchdog();

    uint32_t now = millis();
    lastActivityTime = now;

    bool wokeFromGpio = (wakeup_reason == ESP_SLEEP_WAKEUP_GPIO);
    if (wokeFromGpio || digitalRead(BUTTON_PIN) == LOW) {
        // Seed FSM as pressed so holding through boot/wake does not double-fire in loop()
        btnActive = true;
        btnEdgeMs = now;
        btnPressStartMs = now;
        lastPressTriggerMs = now;
        releaseHighStartMs = 0;
        longPressFired = false;
        pressEventSent = true;

        if (isLocked) {
            enterLedState(STATE_LOCKED);
            sendStatusEvent(BTN_STATUS_LOCKED_ATTEMPT, wokeFromGpio);
        } else {
            enterLedState(STATE_PRESSED);
            sendStatusEvent(BTN_STATUS_PRESSED, wokeFromGpio);
        }
    } else {
        sendStatusEvent(BTN_STATUS_ANNOUNCE, false);
        lastAnnounceTime = now;
    }

    confirmOtaBootValid();
}

void loop() {
    esp_task_wdt_reset();

    processEspNowEvents();

    if (otaRequested) {
        otaRequested = false;
        enterOtaMode();
    }

    uint32_t now = millis();

    if (!expectingResponse && (uint32_t)(now - lastAnnounceTime) > ANNOUNCE_INTERVAL_MS) {
        sendStatusEvent(BTN_STATUS_ANNOUNCE, false);
        lastAnnounceTime = now;
    }

    pollButtonFsm(now);

    if (!otaHoldRendering) {
        handleLEDAnimation();
    }

    bool inactivityExpired = (sleepTimeoutMin > 0) &&
                             ((uint32_t)(now - lastActivityTime) >
                              static_cast<uint32_t>(sleepTimeoutMin) * 60000UL);
    if (sleepRequested || inactivityExpired) {
        goToSleep();
    }

    delay(1);
}

void goToSleep() {
    Serial.println("Preparing for deep sleep...");

    // Stuck-LOW + release-bounce guard: require continuous HIGH for RELEASE_STABLE_MS within 2000 ms
    uint32_t waitStart = millis();
    uint32_t highSince = (digitalRead(BUTTON_PIN) == HIGH) ? waitStart : 0;
    while (true) {
        esp_task_wdt_reset();
        uint32_t now = millis();
        if (digitalRead(BUTTON_PIN) == HIGH) {
            if (highSince == 0) {
                highSince = now;
            } else if ((uint32_t)(now - highSince) >= RELEASE_STABLE_MS) {
                break;
            }
        } else {
            highSince = 0;
        }
        if ((uint32_t)(now - waitStart) >= 2000UL) {
            Serial.println("Sleep aborted: BUTTON_PIN stuck LOW (anti-bootloop guard).");
            sleepRequested = false;
            lastActivityTime = millis();
            return;
        }
        delay(5);
    }

    sleepRequested = false;

    clearLedsImmediate();
    pinMode(LED_PIN, OUTPUT);
    digitalWrite(LED_PIN, LOW);
    gpio_hold_en((gpio_num_t)LED_PIN);

    esp_now_deinit();
    WiFi.disconnect(true);
    WiFi.mode(WIFI_OFF);

    gpio_config_t io_conf = {};
    io_conf.intr_type = GPIO_INTR_DISABLE;
    io_conf.mode = GPIO_MODE_INPUT;
    io_conf.pin_bit_mask = (1ULL << BUTTON_PIN);
    io_conf.pull_down_en = GPIO_PULLDOWN_DISABLE;
    io_conf.pull_up_en = GPIO_PULLUP_ENABLE;
    gpio_config(&io_conf);

    esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW);
    esp_deep_sleep_start();
}
