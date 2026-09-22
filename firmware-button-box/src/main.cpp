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
RTC_DATA_ATTR uint8_t boxId = 0;   // Dynamically assigned box ID
RTC_DATA_ATTR uint8_t animMode = 0; // 0=Breathing, 1=Still, 2=Circle, 3=Rainbow, 4=Sparkle, 5=Pulse

// LED frame buffer
CRGB leds[NUM_LEDS];
LedState currentLedState = STATE_IDLE;

uint8_t receiverMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
unsigned long lastActivityTime = 0;
unsigned long stateTimer = 0;
unsigned long lastAnnounceTime = 0;
bool responseReceived = false;
bool sendAckReceived = false;
bool sendAckSuccess = false;
bool connectionEstablished = false;
bool expectingResponse = false;

// Button debounce helpers
bool lastRawButtonState = HIGH;
bool debouncedButtonState = HIGH;
unsigned long lastDebounceTime = 0;
const unsigned long debounceDelay = 50;

void setup() {
    Serial.begin(SERIAL_BAUD);
    delay(500); // Give serial monitor time to connect
    Serial.println("\n====================================");
    Serial.println("Button Box Firmware Initializing...");
    Serial.printf("Button Pin: %d\n", BUTTON_PIN);
    Serial.printf("LED Pin: %d\n", LED_PIN);
    Serial.printf("Number of LEDs: %d\n", NUM_LEDS);
    
    // Set up button pin
    pinMode(BUTTON_PIN, INPUT_PULLUP);
    Serial.println("Button pin configured as INPUT_PULLUP.");
    
    // Initialize FastLED
    FastLED.addLeds<WS2812, LED_PIN, GRB>(leds, NUM_LEDS);
    FastLED.setBrightness(50);
    fill_solid(leds, NUM_LEDS, CRGB(ledR, ledG, ledB));
    FastLED.show();
    Serial.println("FastLED initialized. LEDs are now glowing.");
    
    // Check wakeup reason
    esp_sleep_wakeup_cause_t wakeup_reason = esp_sleep_get_wakeup_cause();
    Serial.printf("Wakeup reason code: %d\n", wakeup_reason);
    
    initWiFi();
    Serial.println("Wi-Fi initialized.");
    initESPNow();
    Serial.println("ESP-NOW initialized.");
    
    lastActivityTime = millis();
    
    // If woken by GPIO (button press), trigger click immediately
    if (wakeup_reason == ESP_SLEEP_WAKEUP_GPIO || digitalRead(BUTTON_PIN) == LOW) {
        Serial.println("Wakeup triggered by GPIO/Button press!");
        if (isLocked) {
            currentLedState = STATE_LOCKED;
            stateTimer = millis();
            sendPressEvent(); // Report lock attempt
        } else {
            currentLedState = STATE_PRESSED;
            stateTimer = millis();
            sendPressEvent(); // Send click event
        }
    } else {
        // Normal boot / power-on reset — announce presence
        Serial.println("Normal boot detected. Sending registration announce packet...");
        sendAnnounce();
        lastAnnounceTime = millis();
    }
    
    Serial.println("Initialization complete. Entering loop...");
    Serial.println("====================================\n");
}

void loop() {
    // Send periodic announce/ping requests every 5 seconds
    if (millis() - lastAnnounceTime > 5000) {
        sendAnnounce();
        lastAnnounceTime = millis();
    }

    // Read and debounce physical button (for active mode)
    int reading = digitalRead(BUTTON_PIN);
    if (reading != lastRawButtonState) {
        lastDebounceTime = millis();
    }
    
    if ((millis() - lastDebounceTime) > debounceDelay) {
        if (reading != debouncedButtonState) {
            debouncedButtonState = reading;
            
            if (debouncedButtonState == LOW) {
                // Button pressed (falling edge)
                Serial.println("Physical button pressed (active loop)!");
                lastActivityTime = millis();
                if (currentLedState == STATE_IDLE) {
                    if (isLocked) {
                        Serial.println("Device is locked; sending lock notification.");
                        currentLedState = STATE_LOCKED;
                        stateTimer = millis();
                        sendPressEvent();
                    } else {
                        Serial.println("Sending button press event.");
                        currentLedState = STATE_PRESSED;
                        stateTimer = millis();
                        sendPressEvent();
                    }
                }
            }
        }
    }
    lastRawButtonState = reading;
    
    // Handle status animations and timers
    handleLEDAnimation();
    
    // Inactivity timeout: Go back to deep sleep to save power
    if (millis() - lastActivityTime > INACTIVITY_TIMEOUT) {
        goToSleep();
    }
    
    delay(10);
}

uint8_t failedPingCount = 0;

void initWiFi() {
    WiFi.mode(WIFI_STA);
    esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);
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
    packet.box_id = boxId;
    packet.status = isLocked ? 2 : 1; // 1 = PRESSED, 2 = LOCKED_ATTEMPT
    
    responseReceived = false;
    sendAckReceived = false;
    expectingResponse = true;
    
    Serial.printf("Sending ESP-NOW press event... Box ID: %d, Status: %d\n", packet.box_id, packet.status);
    esp_err_t result = esp_now_send(receiverMac, (uint8_t *)&packet, sizeof(packet));
    if (result != ESP_OK) {
        Serial.printf("ESP-NOW send failed with error: %d\n", result);
        currentLedState = STATE_FAILED;
        stateTimer = millis();
        expectingResponse = false;
    }
}

void sendAnnounce() {
    button_box_packet_t packet;
    packet.box_id = boxId;
    packet.status = 0; // ANNOUNCE / PING
    
    expectingResponse = false;
    
    Serial.printf("Sending ESP-NOW announce/ping... Box ID: %d\n", packet.box_id);
    esp_err_t result = esp_now_send(receiverMac, (uint8_t *)&packet, sizeof(packet));
    if (result == ESP_OK) {
        if (boxId == 0) {
            Serial.println("SYSTEM: Announce packet sent to receiver.");
        } else {
            Serial.printf("SYSTEM: Ping sent to receiver (ID: %d).\n", boxId);
        }
    } else {
        Serial.println("SYSTEM: Announce/Ping failed.");
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status) {
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
#endif
    sendAckReceived = true;
    sendAckSuccess = (status == ESP_NOW_SEND_SUCCESS);
    if (sendAckSuccess) {
        failedPingCount = 0;
        connectionEstablished = true;
    } else {
        failedPingCount++;
        if (failedPingCount >= 3) {
            connectionEstablished = false;
        }
    }
    Serial.printf("ESP-NOW Tx Ack: %s\n", sendAckSuccess ? "SUCCESS" : "FAILURE");
    if (!sendAckSuccess) {
        expectingResponse = false;
        if (currentLedState == STATE_PRESSED) {
            currentLedState = STATE_FAILED;
            stateTimer = millis();
        }
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t * recv_info, const uint8_t *incomingData, int len) {
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
#endif
    if (len < (int)sizeof(receiver_packet_t)) {
        Serial.printf("Error: Received pack with invalid length (%d bytes)\n", len);
        return;
    }
    
    receiver_packet_t packet;
    memcpy(&packet, incomingData, sizeof(receiver_packet_t));
    
    responseReceived = true;
    failedPingCount = 0;
    connectionEstablished = true;
    lastActivityTime = millis();
    
    Serial.printf("ESP-NOW Rx: Command=%d, RGB=(%d, %d, %d), Anim=%d\n", packet.command, packet.r, packet.g, packet.b, packet.anim_mode);
    
    // Process commands
    if (packet.command == 1 || packet.command == 3 || packet.command == 4 || packet.command == 5) { // SET_COLOR, UNLOCK, CONFIRM_SUCCESS, SET_CONFIG
        ledR = packet.r;
        ledG = packet.g;
        ledB = packet.b;
        if (packet.anim_mode <= 5) {
            animMode = packet.anim_mode;
        }
    }
    
    if (packet.command == 2) { // LOCK
        Serial.println("Command: LOCK");
        isLocked = true;
        currentLedState = STATE_LOCKED;
        stateTimer = millis();
    } else if (packet.command == 3) { // UNLOCK
        Serial.println("Command: UNLOCK");
        bool wasLocked = isLocked;
        isLocked = false;
        if (expectingResponse) {
            currentLedState = STATE_SUCCEEDED;
            stateTimer = millis();
        } else if (wasLocked) {
            currentLedState = STATE_IDLE;
        }
    } else if (packet.command == 4) { // CONFIRM_SUCCESS
        Serial.println("Command: CONFIRM_SUCCESS");
        if (isLocked) {
            isLocked = false;
        }
        if (expectingResponse) {
            currentLedState = STATE_SUCCEEDED;
            stateTimer = millis();
        }
    }

    // Update boxId if assigned_id is different from current
    if (packet.assigned_id != 0 && packet.assigned_id != boxId) {
        boxId = packet.assigned_id;
        Serial.printf("SYSTEM: Received new Box ID: %d\n", boxId);
    }
    
    expectingResponse = false;
}

void handleLEDAnimation() {
    switch (currentLedState) {
        case STATE_IDLE: {
            if (isLocked) {
                // If somehow locked and idle, light up red
                fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0));
                FastLED.setBrightness(50);
            } else {
                switch (animMode) {
                    case ANIM_STILL: {
                        // Constant solid illumination
                        fill_solid(leds, NUM_LEDS, CRGB(ledR, ledG, ledB));
                        FastLED.setBrightness(70);
                        break;
                    }
                    case ANIM_CIRCLE: {
                        // Sequential orbital comet around the 32 LEDs
                        CRGB dimAmbient = CRGB(ledR, ledG, ledB);
                        dimAmbient.nscale8_video(35);
                        fill_solid(leds, NUM_LEDS, dimAmbient);

                        uint8_t head = (millis() / 32) % NUM_LEDS;
                        for (uint8_t i = 0; i < 6; i++) {
                            uint8_t idx = (head + NUM_LEDS - i) % NUM_LEDS;
                            uint8_t scale = 255 - (i * 42);
                            CRGB cometColor = CRGB(ledR, ledG, ledB);
                            cometColor.nscale8_video(scale);
                            leds[idx] = cometColor;
                        }
                        FastLED.setBrightness(85);
                        break;
                    }
                    case ANIM_RAINBOW: {
                        // Dynamic chromatic spectrum cycling around the ring
                        uint8_t startHue = (millis() / 20) % 256;
                        for (int i = 0; i < NUM_LEDS; i++) {
                            leds[i] = CHSV(startHue + (i * 256 / NUM_LEDS), 240, 220);
                        }
                        FastLED.setBrightness(75);
                        break;
                    }
                    case ANIM_SPARKLE: {
                        // Ambient glow with random shimmering starry sparkles
                        CRGB baseAmbient = CRGB(ledR, ledG, ledB);
                        baseAmbient.nscale8_video(45);
                        for (int i = 0; i < NUM_LEDS; i++) {
                            leds[i] = blend(leds[i], baseAmbient, 45);
                        }
                        if (random8() < 70) {
                            uint8_t sparkIdx = random8(NUM_LEDS);
                            leds[sparkIdx] = CRGB(255, 255, 255);
                        }
                        FastLED.setBrightness(80);
                        break;
                    }
                    case ANIM_PULSE: {
                        // Double heartbeat pulse (lub-dub... lub-dub...)
                        uint16_t beatMs = millis() % 1000;
                        uint8_t pulseBrightness = 15;
                        if (beatMs < 120) {
                            pulseBrightness = map(sin8(beatMs * 256 / 120), 0, 255, 20, 110);
                        } else if (beatMs >= 200 && beatMs < 340) {
                            pulseBrightness = map(sin8((beatMs - 200) * 256 / 140), 0, 255, 20, 130);
                        }
                        fill_solid(leds, NUM_LEDS, CRGB(ledR, ledG, ledB));
                        FastLED.setBrightness(pulseBrightness);
                        break;
                    }
                    case ANIM_BREATHING:
                    default: {
                        // Smooth sinusoidal fade
                        uint8_t breathVal = beatsin8(16, 18, 100);
                        fill_solid(leds, NUM_LEDS, CRGB(ledR, ledG, ledB));
                        FastLED.setBrightness(breathVal);
                        break;
                    }
                }
            }
            break;
        }
        case STATE_PRESSED: {
            // Flash white/yellow during transition
            fill_solid(leds, NUM_LEDS, CRGB(255, 230, 150));
            FastLED.setBrightness(128);
            
            // Timeout if no ACK/response is received
            if (millis() - stateTimer > 1500) {
                currentLedState = STATE_FAILED;
                stateTimer = millis();
                expectingResponse = false;
            }
            break;
        }
        case STATE_SUCCEEDED: {
            // High intensity green pulse
            fill_solid(leds, NUM_LEDS, CRGB(0, 255, 0));
            FastLED.setBrightness(128);
            if (millis() - stateTimer > 1000) {
                currentLedState = STATE_IDLE;
                expectingResponse = false;
            }
            break;
        }
        case STATE_FAILED: {
            // Quick red flash
            fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0));
            FastLED.setBrightness(128);
            if (millis() - stateTimer > 1000) {
                currentLedState = STATE_IDLE;
                expectingResponse = false;
            }
            break;
        }
        case STATE_LOCKED: {
            // Solid red status
            fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0));
            FastLED.setBrightness(90);
            if (millis() - stateTimer > 1500) {
                // Return to idle state (it will display solid red if isLocked is true)
                currentLedState = STATE_IDLE;
                expectingResponse = false;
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
