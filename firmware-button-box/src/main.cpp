#include "main.h"
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_sleep.h>
#include <driver/gpio.h>
#include <esp_arduino_version.h>

// Persistent variables saved in RTC memory (survives deep sleep)
RTC_DATA_ATTR bool isLocked = false;
RTC_DATA_ATTR uint8_t ledR = 0;
RTC_DATA_ATTR uint8_t ledG = 128; // Default: elegant teal/cyan
RTC_DATA_ATTR uint8_t ledB = 255;

// LED frame buffer
CRGB leds[NUM_LEDS];
LedState currentLedState = STATE_IDLE;

uint8_t receiverMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
unsigned long lastActivityTime = 0;
unsigned long stateTimer = 0;
bool responseReceived = false;
bool sendAckReceived = false;
bool sendAckSuccess = false;

// Button debounce helpers
bool lastButtonState = HIGH;
unsigned long lastDebounceTime = 0;
const unsigned long debounceDelay = 50;

void setup() {
    Serial.begin(SERIAL_BAUD);
    
    // Set up button pin
    pinMode(BUTTON_PIN, INPUT_PULLUP);
    
    // Initialize FastLED
    FastLED.addLeds<WS2812, LED_PIN, GRB>(leds, NUM_LEDS);
    FastLED.setBrightness(100);
    
    // Check wakeup reason
    esp_sleep_wakeup_cause_t wakeup_reason = esp_sleep_get_wakeup_cause();
    
    initWiFi();
    initESPNow();
    
    lastActivityTime = millis();
    
    // If woken by GPIO (button press), trigger click immediately
    if (wakeup_reason == ESP_SLEEP_WAKEUP_GPIO || digitalRead(BUTTON_PIN) == LOW) {
        if (isLocked) {
            currentLedState = STATE_LOCKED;
            stateTimer = millis();
            sendPressEvent(); // Report lock attempt
        } else {
            currentLedState = STATE_PRESSED;
            stateTimer = millis();
            sendPressEvent(); // Send click event
        }
    }
}

void loop() {
    // Read and debounce physical button (for active mode)
    int reading = digitalRead(BUTTON_PIN);
    if (reading != lastButtonState) {
        lastDebounceTime = millis();
    }
    
    if ((millis() - lastDebounceTime) > debounceDelay) {
        if (reading == LOW && lastButtonState == HIGH) {
            // Button pressed (falling edge)
            lastActivityTime = millis();
            if (currentLedState == STATE_IDLE) {
                if (isLocked) {
                    currentLedState = STATE_LOCKED;
                    stateTimer = millis();
                    sendPressEvent();
                } else {
                    currentLedState = STATE_PRESSED;
                    stateTimer = millis();
                    sendPressEvent();
                }
            }
        }
        lastButtonState = reading;
    }
    
    // Handle status animations and timers
    handleLEDAnimation();
    
    // Inactivity timeout: Go back to deep sleep to save power
    if (millis() - lastActivityTime > INACTIVITY_TIMEOUT) {
        goToSleep();
    }
    
    delay(10);
}

void initWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
}

void initESPNow() {
    if (esp_now_init() != ESP_OK) {
        Serial.println("Error initializing ESP-NOW");
        return;
    }
    
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
#endif

    // Register receiver peer
    esp_now_peer_info_t peerInfo;
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, receiverMac, 6);
    peerInfo.channel = 0;
    peerInfo.encrypt = false;
    
    if (esp_now_add_peer(&peerInfo) != ESP_OK) {
        Serial.println("Failed to add peer");
    }
}

void sendPressEvent() {
    button_box_packet_t packet;
    packet.box_id = BOX_HARDWARE_ID;
    packet.status = isLocked ? 2 : 1; // 1 = PRESSED, 2 = LOCKED_ATTEMPT
    
    responseReceived = false;
    sendAckReceived = false;
    
    esp_err_t result = esp_now_send(receiverMac, (uint8_t *)&packet, sizeof(packet));
    if (result != ESP_OK) {
        currentLedState = STATE_FAILED;
        stateTimer = millis();
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status) {
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
#endif
    sendAckReceived = true;
    sendAckSuccess = (status == ESP_NOW_SEND_SUCCESS);
    if (!sendAckSuccess && currentLedState == STATE_PRESSED) {
        currentLedState = STATE_FAILED;
        stateTimer = millis();
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t * recv_info, const uint8_t *incomingData, int len) {
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
#endif
    if (len < (int)sizeof(receiver_packet_t)) {
        return;
    }
    
    receiver_packet_t packet;
    memcpy(&packet, incomingData, sizeof(receiver_packet_t));
    
    responseReceived = true;
    lastActivityTime = millis();
    
    // Process commands
    if (packet.command == 1 || packet.command == 3 || packet.command == 4) { // SET_COLOR, UNLOCK or CONFIRM_SUCCESS
        ledR = packet.r;
        ledG = packet.g;
        ledB = packet.b;
    }
    
    if (packet.command == 2) { // LOCK
        isLocked = true;
        currentLedState = STATE_LOCKED;
        stateTimer = millis();
    } else if (packet.command == 3) { // UNLOCK
        isLocked = false;
        currentLedState = STATE_SUCCEEDED;
        stateTimer = millis();
    } else if (packet.command == 4) { // CONFIRM_SUCCESS
        isLocked = false;
        currentLedState = STATE_SUCCEEDED;
        stateTimer = millis();
    }
}

void handleLEDAnimation() {
    switch (currentLedState) {
        case STATE_IDLE: {
            if (isLocked) {
                // If somehow locked and idle, light up red
                leds[0] = CRGB(255, 0, 0);
                FastLED.setBrightness(100);
            } else {
                // Breath effect
                uint8_t breathVal = beatsin8(15, 30, 220); // 15 breaths per minute, brightness 30 to 220
                leds[0] = CRGB(ledR, ledG, ledB);
                FastLED.setBrightness(breathVal);
            }
            break;
        }
        case STATE_PRESSED: {
            // Flash white/yellow during transition
            leds[0] = CRGB(255, 230, 150);
            FastLED.setBrightness(255);
            
            // Timeout if no ACK/response is received
            if (millis() - stateTimer > 1500) {
                currentLedState = STATE_FAILED;
                stateTimer = millis();
            }
            break;
        }
        case STATE_SUCCEEDED: {
            // High intensity green pulse
            leds[0] = CRGB(0, 255, 0);
            FastLED.setBrightness(255);
            if (millis() - stateTimer > 1000) {
                currentLedState = STATE_IDLE;
            }
            break;
        }
        case STATE_FAILED: {
            // Quick red flash
            leds[0] = CRGB(255, 0, 0);
            FastLED.setBrightness(255);
            if (millis() - stateTimer > 1000) {
                currentLedState = STATE_IDLE;
            }
            break;
        }
        case STATE_LOCKED: {
            // Solid red status
            leds[0] = CRGB(255, 0, 0);
            FastLED.setBrightness(180);
            if (millis() - stateTimer > 1500) {
                // Return to idle state (it will display solid red if isLocked is true)
                currentLedState = STATE_IDLE;
            }
            break;
        }
    }
    FastLED.show();
}

void goToSleep() {
    Serial.println("Inactivity detected. Entering deep sleep...");
    
    // Shut down LED
    FastLED.clear();
    FastLED.show();
    
    // Shut down Wi-Fi to save power
    WiFi.disconnect(true);
    WiFi.mode(WIFI_OFF);
    
    // Configure button pin for deep sleep wake-up (GPIO 9, active low)
    gpio_config_t io_conf;
    io_conf.intr_type = GPIO_INTR_DISABLE;
    io_conf.mode = GPIO_MODE_INPUT;
    io_conf.pin_bit_mask = (1ULL << BUTTON_PIN);
    io_conf.pull_down_en = GPIO_PULLDOWN_DISABLE;
    io_conf.pull_up_en = GPIO_PULLUP_ENABLE;
    gpio_config(&io_conf);
    
    esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW);
    
    // Start deep sleep
    esp_deep_sleep_start();
}
