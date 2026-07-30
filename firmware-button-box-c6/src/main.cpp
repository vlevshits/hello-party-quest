#include "main.h"
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_arduino_version.h>

// Global instances
Arduino_DataBus *bus = new Arduino_HWSPI(LCD_DC, LCD_CS, LCD_SCK, LCD_MOSI);

// ST7789 — standard driver, no custom init ops needed (gfx->begin() handles it)
Arduino_GFX *gfx = new Arduino_ST7789(
  bus, LCD_RST, 0 /* rotation */, true /* IPS */,
  172 /* width */, 320 /* height */,
  34 /*col_offset1*/, 0 /*row_offset1*/,
  34 /*col_offset2*/, 0 /*row_offset2*/);

DeviceStatus currentStatus = STATUS_IDLE;
bool isLocked = false;
bool connectionEstablished = false;
bool responseReceived = false;
bool sendAckReceived = false;
bool sendAckSuccess = false;
bool lastBtnState = false;     // Last debounced BOOT button state
bool needsRedraw = true;
bool expectingResponse = false;

uint8_t ledR = 0;
uint8_t ledG = 128; // Default: elegant teal/cyan
uint8_t ledB = 255;

uint8_t boxId = 0;

uint8_t receiverMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
unsigned long stateTimer = 0;
unsigned long lastActivityTime = 0;

unsigned long lastAnnounceTime = 0;

void setup() {
    Serial.begin(SERIAL_BAUD);
    delay(1000); // Give serial monitor time to connect
    Serial.println("=========================================");
    Serial.println("SYSTEM: Waveshare ESP32-C6-LCD-1.47 Booting...");


    // Initialize BOOT button (GPIO9) as tap input — active-LOW with internal pull-up
    pinMode(BOOT_BTN, INPUT_PULLUP);
    
    // Initialize LCD (SPI)
    Serial.println("SYSTEM: Initializing LCD (ST7789)...");
    initLCD();
    Serial.println("SYSTEM: LCD Initialized successfully.");
    
    // Initialize RGB LED
    Serial.println("SYSTEM: Initializing Onboard RGB LED...");
    updateRGBLED();
    
    // Initialize Wi-Fi
    Serial.println("SYSTEM: Initializing Wi-Fi STA mode...");
    initWiFi();
    Serial.println("SYSTEM: Wi-Fi STA mode Initialized.");
    
    // Initialize ESP-NOW
    Serial.println("SYSTEM: Initializing ESP-NOW...");
    initESPNow();
    Serial.println("SYSTEM: ESP-NOW Initialized.");
    
    lastActivityTime = millis();
    needsRedraw = true;
    
    // Announce our presence to the receiver so it can register us immediately
    // without requiring a button press first.
    sendAnnounce();
    lastAnnounceTime = millis();
    
    Serial.println("SYSTEM: Boot Sequence Completed successfully!");
    Serial.println("=========================================");
}

void loop() {
    // Send periodic announce/ping requests every 5 seconds
    if (millis() - lastAnnounceTime > 5000) {
        sendAnnounce();
        lastAnnounceTime = millis();
    }

    // Poll BOOT button periodically (~every 20ms)
    static unsigned long lastBtnCheck = 0;
    if (millis() - lastBtnCheck > 20) {
        checkButton();
        lastBtnCheck = millis();
    }

    // Handle status timer resets (returning to IDLE or LOCKED from success/fail flashes)
    if (currentStatus == STATUS_PRESSED || currentStatus == STATUS_SUCCEEDED || currentStatus == STATUS_FAILED) {
        if (millis() - stateTimer > 1500) {
            currentStatus = isLocked ? STATUS_LOCKED : STATUS_IDLE;
            needsRedraw = true;
            expectingResponse = false;
        }
    }
    
    // Redraw HMI UI if state or color changed
    if (needsRedraw) {
        drawUI();
        needsRedraw = false;
    }
    
    delay(5);
}

uint8_t failedPingCount = 0;

void initWiFi() {
    WiFi.mode(WIFI_STA);
    esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);
    WiFi.disconnect();
}

void checkButton() {
    // BOOT button is active-LOW (pressed = LOW, released = HIGH)
    // Simple 50ms debounce: only trigger on the falling edge
    static unsigned long pressedAt = 0;
    bool currentlyPressed = (digitalRead(BOOT_BTN) == LOW);

    if (currentlyPressed && !lastBtnState) {
        // Falling edge detected — start debounce timer
        pressedAt = millis();
    } else if (currentlyPressed && lastBtnState) {
        // Still held — fire once after debounce window
        if (pressedAt > 0 && millis() - pressedAt >= 50) {
            Serial.println("DEBUG: BOOT button press detected.");
            handleTouchPress();
            pressedAt = 0; // Prevent re-firing while held
        }
    }

    lastBtnState = currentlyPressed;
}

void initESPNow() {
    if (esp_now_init() != ESP_OK) {
        Serial.println("ERROR: ESP-NOW initialization failed");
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
        Serial.println("ERROR: Failed to add ESP-NOW peer");
    } else {
        Serial.println("SYSTEM: ESP-NOW Peer Added Successfully.");
    }
}

void initLCD() {
    gfx->begin(); // Standard ST7789 init — driver handles Sleep Out, pixel format, display ON

#ifdef GFX_BL
    pinMode(GFX_BL, OUTPUT);
    digitalWrite(GFX_BL, HIGH); // Turn backlight ON
#endif

    gfx->fillScreen(RGB565_BLACK);
}

void updateRGBLED() {
    rgbLedWrite(RGB_CONTROL, ledR, ledG, ledB);
}




void handleTouchPress() {
    if (currentStatus == STATUS_PRESSED) {
        return; // Already sending
    }
    
    lastActivityTime = millis();
    
    if (isLocked) {
        currentStatus = STATUS_LOCKED;
        stateTimer = millis();
        needsRedraw = true;
        sendPressEvent(); // Report locked attempt
    } else {
        currentStatus = STATUS_PRESSED;
        stateTimer = millis();
        needsRedraw = true;
        sendPressEvent(); // Send normal click event
    }
}

void sendPressEvent() {
    button_box_packet_t packet;
    packet.box_id = boxId;
    packet.status = isLocked ? 2 : 1; // 1 = PRESSED, 2 = LOCKED_ATTEMPT
    
    responseReceived = false;
    sendAckReceived = false;
    expectingResponse = true;
    
    esp_err_t result = esp_now_send(receiverMac, (uint8_t *)&packet, sizeof(packet));
    if (result != ESP_OK) {
        currentStatus = STATUS_FAILED;
        stateTimer = millis();
        needsRedraw = true;
        expectingResponse = false;
    }
}

void sendAnnounce() {
    // Sends a boot-time announcement / periodic ping packet (status=0) to the receiver.
    // The receiver logs and registers/updates us.
    button_box_packet_t packet;
    packet.box_id = boxId;
    packet.status = 0; // ANNOUNCE / PING
    
    expectingResponse = false;
    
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
void onDataSent(const wifi_tx_info_t *tx_info, esp_now_send_status_t status) {
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
#endif
    sendAckReceived = true;
    sendAckSuccess = (status == ESP_NOW_SEND_SUCCESS);
    bool prevConnection = connectionEstablished;

    if (sendAckSuccess) {
        failedPingCount = 0;
        connectionEstablished = true;
    } else {
        failedPingCount++;
        if (failedPingCount >= 3) {
            connectionEstablished = false;
        }
    }

    if (!sendAckSuccess) {
        expectingResponse = false;
        if (currentStatus == STATUS_PRESSED) {
            currentStatus = STATUS_FAILED;
            stateTimer = millis();
            needsRedraw = true;
        }
    } else if (connectionEstablished != prevConnection) {
        needsRedraw = true;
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
    failedPingCount = 0;
    bool prevConnection = connectionEstablished;
    connectionEstablished = true;
    if (connectionEstablished != prevConnection) {
        needsRedraw = true;
    }
    lastActivityTime = millis();
    
    // Process incoming commands from receiver
    if (packet.command == 1 || packet.command == 3 || packet.command == 4) { // SET_COLOR, UNLOCK or CONFIRM_SUCCESS
        if (ledR != packet.r || ledG != packet.g || ledB != packet.b) {
            ledR = packet.r;
            ledG = packet.g;
            ledB = packet.b;
            needsRedraw = true;
            updateRGBLED();
        }
    }
    
    if (packet.command == 2) { // LOCK
        if (!isLocked || currentStatus != STATUS_LOCKED) {
            isLocked = true;
            currentStatus = STATUS_LOCKED;
            stateTimer = millis();
            needsRedraw = true;
        }
    } else if (packet.command == 3) { // UNLOCK
        bool wasLocked = isLocked;
        isLocked = false;
        if (expectingResponse) {
            currentStatus = STATUS_SUCCEEDED;
            stateTimer = millis();
            needsRedraw = true;
        } else if (wasLocked) {
            currentStatus = STATUS_IDLE;
            needsRedraw = true;
        }
    } else if (packet.command == 4) { // CONFIRM_SUCCESS
        if (isLocked) {
            isLocked = false;
            needsRedraw = true;
        }
        if (expectingResponse) {
            currentStatus = STATUS_SUCCEEDED;
            stateTimer = millis();
            needsRedraw = true;
        }
    }

    // Update boxId if assigned_id is different from current
    if (packet.assigned_id != 0 && packet.assigned_id != boxId) {
        boxId = packet.assigned_id;
        Serial.printf("SYSTEM: Received new Box ID: %d\n", boxId);
        needsRedraw = true;
    }
    
    expectingResponse = false;
}

void drawUI() {
    // 1. Draw Background
    uint16_t bgColor = gfx->color565(15, 15, 20); // Sleek dark charcoal/zinc
    gfx->fillScreen(bgColor);
    
    // 2. Draw Header Bar (Y: 8 to 44)
    uint16_t headerColor = gfx->color565(25, 25, 35);
    gfx->fillRoundRect(8, 8, 172 - 16, 36, 10, headerColor);
    
    gfx->setTextColor(RGB565_WHITE);
    gfx->setTextSize(2);
    // Center alignment: "QUEST C6" (8 chars, 8*12=96px width). Center offset: 86 - 48 = 38
    gfx->setCursor(38, 18);
    gfx->print("QUEST C6");
    
    // 3. Draw Connection Status Indicator in Header
    uint16_t connIndicatorColor = connectionEstablished ? gfx->color565(16, 185, 129) : gfx->color565(239, 68, 68);
    gfx->fillCircle(24, 26, 4, connIndicatorColor);
    
    // 4. Draw Central Swatch Button (X: 86, Y: 155, Radius: 50)
    // Draw button frame for elegant glassmorphism border
    uint16_t outerRingColor = gfx->color565(50, 50, 65);
    gfx->drawCircle(86, 155, 52, outerRingColor);
    gfx->drawCircle(86, 155, 51, outerRingColor);
    
    uint16_t btnColor;
    String btnText = "PRESS";
    uint16_t textColor = RGB565_WHITE;
    int textOffset = 50; // default for 6 chars ("LOCKED", "FAILED") -> 86 - 36 = 50
    
    switch (currentStatus) {
        case STATUS_PRESSED:
            btnColor = gfx->color565(245, 158, 11); // Vibrant Amber/Yellow
            btnText = "SENDING";
            textColor = gfx->color565(15, 15, 20);
            textOffset = 44; // 7 chars -> 86 - 42 = 44
            break;
        case STATUS_LOCKED:
            btnColor = gfx->color565(220, 38, 38);  // Elegant dark red
            btnText = "LOCKED";
            textOffset = 50; // 6 chars
            break;
        case STATUS_SUCCEEDED:
            btnColor = gfx->color565(16, 185, 129); // Success green
            btnText = "SUCCESS";
            textOffset = 44; // 7 chars
            break;
        case STATUS_FAILED:
            btnColor = gfx->color565(239, 68, 68);  // Error red
            btnText = "FAILED";
            textOffset = 50; // 6 chars
            break;
        case STATUS_IDLE:
        default:
            if (!connectionEstablished && boxId == 0) {
                btnColor = gfx->color565(40, 45, 60); // Sleek dark steel blue
                btnText = "CONNECT";
                textColor = gfx->color565(180, 180, 200);
                textOffset = 44; // 7 chars -> 86 - 42 = 44
            } else if (isLocked) {
                btnColor = gfx->color565(220, 38, 38);
                btnText = "LOCKED";
                textOffset = 50; // 6 chars
            } else {
                btnColor = gfx->color565(ledR, ledG, ledB); // Sync color with Tauri host app (corrected by IPS mode)
                btnText = "Press";
                textOffset = 50; // 5 chars -> 86 - 36 = 50
                
                // Set high contrast text color for the button
                // Calculate relative luminance
                float luminance = (0.299 * ledR + 0.587 * ledG + 0.114 * ledB) / 255.0;
                textColor = (luminance > 0.5) ? gfx->color565(15, 15, 20) : RGB565_WHITE;
            }
            break;
    }
    
    // Draw filled center circle
    gfx->fillCircle(86, 155, 49, btnColor);
    
    // Draw button text
    gfx->setTextColor(textColor);
    gfx->setTextSize(2);
    gfx->setCursor(textOffset, 147);
    gfx->print(btnText);
    
    // 5. Draw Bottom Status Box (Y: 235 to 275)
    uint16_t statusBoxColor = gfx->color565(25, 25, 35);
    gfx->fillRoundRect(16, 235, 172 - 32, 40, 8, statusBoxColor);
    
    String statusLabel = "READY";
    uint16_t labelColor = gfx->color565(160, 160, 180);
    int labelOffset = 56; // 5 chars ("READY") -> 86 - 30 = 56
    
    switch (currentStatus) {
        case STATUS_PRESSED:
            statusLabel = "SENDING...";
            labelColor = gfx->color565(245, 158, 11);
            labelOffset = 26; // 10 chars -> 86 - 60 = 26
            break;
        case STATUS_LOCKED:
            statusLabel = "BLOCKED";
            labelColor = gfx->color565(239, 68, 68);
            labelOffset = 44; // 7 chars -> 86 - 42 = 44
            break;
        case STATUS_SUCCEEDED:
            statusLabel = "SENT OK";
            labelColor = gfx->color565(16, 185, 129);
            labelOffset = 44; // 7 chars -> 86 - 42 = 44
            break;
        case STATUS_FAILED:
            statusLabel = "SEND ERROR";
            labelColor = gfx->color565(239, 68, 68);
            labelOffset = 26; // 10 chars -> 86 - 60 = 26
            break;
        case STATUS_IDLE:
        default:
            if (!connectionEstablished) {
                if (boxId == 0) {
                    statusLabel = "CONNECTING";
                    labelColor = gfx->color565(245, 158, 11); // Amber
                    labelOffset = 26; // 10 chars
                } else {
                    statusLabel = "RECONNECT";
                    labelColor = gfx->color565(245, 158, 11); // Amber
                    labelOffset = 32; // 9 chars -> 86 - 54 = 32
                }
            } else if (isLocked) {
                statusLabel = "LOCKED";
                labelColor = gfx->color565(239, 68, 68);
                labelOffset = 50; // 6 chars -> 86 - 36 = 50
            } else {
                statusLabel = "IDLE";
                labelColor = gfx->color565(16, 185, 129);
                labelOffset = 62; // 4 chars -> 86 - 24 = 62
            }
            break;
    }
    
    gfx->setTextColor(labelColor);
    gfx->setTextSize(2);
    gfx->setCursor(labelOffset, 247);
    gfx->print(statusLabel);
    
    // 6. Draw Device Identification at the very bottom
    gfx->setTextColor(gfx->color565(100, 100, 120));
    gfx->setTextSize(1);
    char idStr[32];
    if (boxId == 0) {
        snprintf(idStr, sizeof(idStr), "DEVICE ID: ?");
    } else {
        snprintf(idStr, sizeof(idStr), "DEVICE ID: %d", boxId);
    }
    // Center: "DEVICE ID: X" (length * 6px font width)
    int len = strlen(idStr);
    int offset = 86 - (len * 6 / 2);
    gfx->setCursor(offset, 298);
    gfx->print(idStr);
}
