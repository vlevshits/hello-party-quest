#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <SmartTM1637.h>
#include <Preferences.h>
#include <quest_ota.h>
#include <stdio.h>
#include "EspNowProtocol.h"

// ============================================================================
// Pin Configuration (ESP32-C3 SuperMini)
// ============================================================================
constexpr uint8_t PIN_CLK              = 0;
constexpr uint8_t PIN_DIO              = 1;
constexpr uint8_t PIN_BUZZER           = 2;
constexpr uint8_t PIN_START_BTN        = 9;  // Onboard BOOT button or external button to GND

constexpr uint8_t PIN_SHORT_TEST       = 4;  // Pulse output for real wire
constexpr uint8_t PIN_SHORT_SENSE      = 5;  // Sense input for real wire

constexpr uint8_t PIN_SHORT_FAKE_TEST  = 6;  // Pulse output for fake wire
constexpr uint8_t PIN_SHORT_FAKE_SENSE = 7;  // Sense input for fake wire

constexpr uint8_t PIN_YELLOW_LED       = 3;
constexpr uint8_t PIN_GREEN_LED        = 10;
constexpr uint8_t PIN_RED_LED          = 20;
constexpr uint8_t PIN_ONBOARD_LED      = 8;  // SuperMini onboard LED (active LOW)

// ============================================================================
// Hardware Objects & Global State
// ============================================================================
SmartTM1637 display(PIN_CLK, PIN_DIO);

GameState currentState = GameState::START;

constexpr uint16_t DEFAULT_DURATION_SEC = 120; // 2 minutes default
uint16_t timerDurationSeconds = DEFAULT_DURATION_SEC;
int remainingSeconds = DEFAULT_DURATION_SEC;

unsigned long timerStartMillis = 0;
unsigned long pausedElapsedMillis = 0;
unsigned long lastStatusBroadcastMillis = 0;

bool isRealWireIntact = true;
bool isFakeWireIntact = true;

// Non-blocking fail buzz sequencer
bool failBuzzActive = false;
unsigned long failBuzzStartMillis = 0;

// Broadcast MAC address: FF:FF:FF:FF:FF:FF
const uint8_t broadcastAddress[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

// Volatile struct for passing commands safely from ESP-NOW callbacks into main loop
struct PendingCommand {
    volatile bool pending = false;
    volatile uint8_t type = 0;
    volatile uint16_t durationSec = 0;
};
PendingCommand pendingCommand;

void initHardware();
void initEspNow();
void loadConfig();
void saveTimerDuration(uint16_t durationSec);
void sendEspNowPacket(MessageType type);
void processCommand(uint8_t type, uint16_t durationSec);

void setGameState(GameState newState);
void startGame();
void stopGame();
void resetGame();
void explodeGame();
void defuseGame();

void updateDisplay();
void displayShowText(const char* text);
void displayShowTime(int minutes, int seconds, bool colon = true);

void updateLeds(GameState state);
void updateBuzzer(unsigned long now);
void updateButton(unsigned long now);
bool checkWireIntact(uint8_t pinOut, uint8_t pinIn);
void handleSerialCommands();
void enterToyBombOtaMode();

// ============================================================================
// Persistent Storage (NVS via Preferences)
// ============================================================================
Preferences preferences;

void loadConfig() {
    preferences.begin("toybomb", true); // read-only mode
    uint16_t savedDuration = preferences.getUShort("duration", DEFAULT_DURATION_SEC);
    preferences.end();

    if (savedDuration > 0 && savedDuration <= 36000) {
        timerDurationSeconds = savedDuration;
        remainingSeconds = timerDurationSeconds;
        Serial.printf("[CONFIG] Loaded timer duration from NVS: %u seconds\n", timerDurationSeconds);
    } else {
        timerDurationSeconds = DEFAULT_DURATION_SEC;
        remainingSeconds = timerDurationSeconds;
        Serial.printf("[CONFIG] Using default timer duration: %u seconds\n", timerDurationSeconds);
    }
}

void saveTimerDuration(uint16_t durationSec) {
    if (durationSec == 0) return;
    preferences.begin("toybomb", false); // read-write mode
    uint16_t currentSaved = preferences.getUShort("duration", 0);
    if (currentSaved != durationSec) {
        preferences.putUShort("duration", durationSec);
        Serial.printf("[CONFIG] Saved new timer duration to NVS: %u seconds\n", durationSec);
    }
    preferences.end();
}

// ============================================================================
// Display Driver Wrapper (Dirty-checking to eliminate bit-bang bus congestion)
// ============================================================================
enum class DisplayMode { TEXT, TIME };
static DisplayMode currentDisplayMode = DisplayMode::TEXT;
static char lastDisplayText[5] = "";
static int lastDisplayMin = -1;
static int lastDisplaySec = -1;
static bool lastDisplayColon = false;

void displayShowText(const char* text) {
    if (currentDisplayMode != DisplayMode::TEXT || strncmp(lastDisplayText, text, 4) != 0) {
        strncpy(lastDisplayText, text, 4);
        lastDisplayText[4] = '\0';
        currentDisplayMode = DisplayMode::TEXT;
        display.print(lastDisplayText);
    }
}

void displayShowTime(int minutes, int seconds, bool colon) {
    if (currentDisplayMode != DisplayMode::TIME ||
        lastDisplayMin != minutes ||
        lastDisplaySec != seconds ||
        lastDisplayColon != colon) {
        lastDisplayMin = minutes;
        lastDisplaySec = seconds;
        lastDisplayColon = colon;
        currentDisplayMode = DisplayMode::TIME;
        display.printTime(static_cast<uint8_t>(minutes), static_cast<uint8_t>(seconds), colon);
    }
}

// ============================================================================
// LED & Buzzer Helpers (Non-blocking)
// ============================================================================
void updateLeds(GameState state) {
    switch (state) {
        case GameState::START:
            digitalWrite(PIN_YELLOW_LED, HIGH);
            digitalWrite(PIN_GREEN_LED, LOW);
            digitalWrite(PIN_RED_LED, LOW);
            break;

        case GameState::RUNNING:
            digitalWrite(PIN_YELLOW_LED, LOW);
            digitalWrite(PIN_GREEN_LED, LOW);
            digitalWrite(PIN_RED_LED, HIGH);
            break;

        case GameState::STOPPED:
            digitalWrite(PIN_YELLOW_LED, HIGH);
            digitalWrite(PIN_GREEN_LED, LOW);
            digitalWrite(PIN_RED_LED, HIGH);
            break;

        case GameState::FAIL:
            digitalWrite(PIN_YELLOW_LED, LOW);
            digitalWrite(PIN_GREEN_LED, LOW);
            digitalWrite(PIN_RED_LED, HIGH);
            break;

        case GameState::SUCCESS:
            digitalWrite(PIN_YELLOW_LED, LOW);
            digitalWrite(PIN_GREEN_LED, HIGH);
            digitalWrite(PIN_RED_LED, LOW);
            break;
    }
}

void updateBuzzer(unsigned long now) {
    // 1. Non-blocking explosion tone sequence (C4 -> D4 -> E4)
    if (failBuzzActive) {
        unsigned long elapsed = now - failBuzzStartMillis;
        static int lastTone = 0;
        int currentTone = 0;

        if (elapsed < 250) {
            currentTone = 262; // C4
        } else if (elapsed < 500) {
            currentTone = 294; // D4
        } else if (elapsed < 750) {
            currentTone = 330; // E4
        } else {
            failBuzzActive = false;
            currentTone = 0;
        }

        if (currentTone != lastTone) {
            lastTone = currentTone;
            if (currentTone > 0) {
                tone(PIN_BUZZER, currentTone);
            } else {
                noTone(PIN_BUZZER);
            }
        }
        return;
    }

    // 2. Periodic countdown tick beep during RUNNING (80ms pulse every 1000ms)
    if (currentState == GameState::RUNNING) {
        unsigned long phase = (now - timerStartMillis) % 1000;
        static bool isBeeping = false;

        if (phase < 80) {
            if (!isBeeping) {
                tone(PIN_BUZZER, 1000);
                isBeeping = true;
            }
        } else {
            if (isBeeping) {
                noTone(PIN_BUZZER);
                isBeeping = false;
            }
        }
    }
}

// ============================================================================
// Wire Testing Logic (Low-latency pulse verification)
// ============================================================================
bool checkWireIntact(uint8_t pinOut, uint8_t pinIn) {
    // In normal state pinOut is held LOW.
    // If the wire is cut, pinIn is pulled HIGH by internal pullup.
    if (digitalRead(pinIn) == HIGH) {
        return false;
    }

    // Quick active pulse to confirm it's connected to pinOut and not shorted to GND
    digitalWrite(pinOut, HIGH);
    delayMicroseconds(5);
    bool readsHigh = (digitalRead(pinIn) == HIGH);
    digitalWrite(pinOut, LOW);
    delayMicroseconds(5);

    return readsHigh;
}

// ============================================================================
// Button Input (Crisp non-blocking debouncer with long-press support)
// ============================================================================
void updateButton(unsigned long now) {
    int reading = digitalRead(PIN_START_BTN);
    static int buttonState = HIGH;
    static int lastReading = HIGH;
    static unsigned long lastDebounceTime = 0;
    static unsigned long pressStartTime = 0;
    static bool longPressTriggered = false;

    if (reading != lastReading) {
        lastDebounceTime = now;
        lastReading = reading;
    }

    if ((now - lastDebounceTime) >= 35) { // 35ms stable debounce window
        if (reading != buttonState) {
            buttonState = reading;

            if (buttonState == LOW) {
                // Button pressed DOWN
                pressStartTime = now;
                longPressTriggered = false;

                // Immediate actions for states that only require a short press
                if (currentState == GameState::START || currentState == GameState::STOPPED) {
                    startGame();
                } else if (currentState == GameState::FAIL) {
                    resetGame();
                }
            } else {
                // Button released UP
                longPressTriggered = false;
            }
        }
    }

    // Long press check:
    // - In SUCCESS state (~1000ms) -> Reset game
    // - In START state (~5000ms) -> Enter SoftAP OTA mode
    if (buttonState == LOW && !longPressTriggered) {
        if (currentState == GameState::SUCCESS) {
            if ((now - pressStartTime) >= 1000) {
                longPressTriggered = true;
                Serial.println(F("[BUTTON] Long press detected in SUCCESS state -> Resetting."));
                resetGame();
            }
        } else if (currentState == GameState::START) {
            if ((now - pressStartTime) >= 5000) {
                longPressTriggered = true;
                Serial.println(F("[BUTTON] 5s hold detected in START state -> Entering OTA mode."));
                enterToyBombOtaMode();
            }
        }
    }
}

// ============================================================================
// ESP-NOW Networking Callbacks & Transmission
// ============================================================================
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *info, const uint8_t *data, int len) {
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *data, int len) {
#endif
    if (len <= 0) return;

    // Check for binary BombPacket
    if (len >= (int)sizeof(BombPacket)) {
        const BombPacket *packet = reinterpret_cast<const BombPacket*>(data);
        if (packet->magic == PACKET_MAGIC) {
            if (packet->targetType == DEV_ANY || packet->targetType == DEV_TOY_BOMB) {
                pendingCommand.type = packet->type;
                pendingCommand.durationSec = packet->durationSec;
                pendingCommand.pending = true;
            }
            return;
        }
    }

    // Fallback: Check for ASCII text commands
    char textBuf[32];
    int copyLen = min(len, (int)(sizeof(textBuf) - 1));
    memcpy(textBuf, data, copyLen);
    textBuf[copyLen] = '\0';

    char *cmd = textBuf;
    while (*cmd == ' ' || *cmd == '\r' || *cmd == '\n') cmd++;

    if (strncasecmp(cmd, "DISCOVER", 8) == 0 || strncasecmp(cmd, "PING", 4) == 0 || strncasecmp(cmd, "WHO", 3) == 0) {
        pendingCommand.type = CMD_DISCOVER;
        pendingCommand.pending = true;
    } else if (strncasecmp(cmd, "START", 5) == 0) {
        pendingCommand.type = CMD_START;
        pendingCommand.pending = true;
    } else if (strncasecmp(cmd, "STOP", 4) == 0) {
        pendingCommand.type = CMD_STOP;
        pendingCommand.pending = true;
    } else if (strncasecmp(cmd, "RESET", 5) == 0) {
        pendingCommand.type = CMD_RESET;
        pendingCommand.pending = true;
    } else if (strncasecmp(cmd, "STATUS", 6) == 0) {
        pendingCommand.type = CMD_GET_STATUS;
        pendingCommand.pending = true;
    } else if (strncasecmp(cmd, "TIME", 4) == 0) {
        char *p = cmd + 4;
        while (*p == ' ' || *p == ':' || *p == '=') p++;
        int val = atoi(p);
        if (val > 0) {
            pendingCommand.type = CMD_SET_TIME;
            pendingCommand.durationSec = static_cast<uint16_t>(val);
            pendingCommand.pending = true;
        }
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const wifi_tx_info_t *tx_info, esp_now_send_status_t status) {
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
#endif
    // Flash onboard blue LED on successful transmission
    digitalWrite(PIN_ONBOARD_LED, (status == ESP_NOW_SEND_SUCCESS) ? LOW : HIGH);
}

void initEspNow() {
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();

    esp_wifi_set_channel(DEFAULT_ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);

    if (esp_now_init() != ESP_OK) {
        Serial.println(F("[ESP-NOW] Initialization failed!"));
        return;
    }

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
#endif

    esp_now_peer_info_t peerInfo = {};
    memcpy(peerInfo.peer_addr, broadcastAddress, 6);
    peerInfo.channel = DEFAULT_ESPNOW_CHANNEL;
    peerInfo.encrypt = false;

    if (esp_now_add_peer(&peerInfo) != ESP_OK) {
        Serial.println(F("[ESP-NOW] Failed to add broadcast peer"));
    } else {
        Serial.println(F("[ESP-NOW] Initialized & broadcast peer ready"));
    }

    Serial.print(F("[ESP-NOW] Device MAC: "));
    Serial.println(WiFi.macAddress());
}

void sendEspNowPacket(MessageType type) {
    BombPacket packet = {};
    packet.magic          = PACKET_MAGIC;
    packet.senderType     = DEV_TOY_BOMB;
    packet.targetType     = DEV_ANY;
    packet.type           = type;
    packet.state          = static_cast<uint8_t>(currentState);
    packet.durationSec    = timerDurationSeconds;
    packet.remainingSec   = (remainingSeconds >= 0) ? static_cast<uint16_t>(remainingSeconds) : 0;
    packet.wireRealIntact = isRealWireIntact ? 1 : 0;
    packet.wireFakeIntact = isFakeWireIntact ? 1 : 0;
    strncpy(packet.deviceName, "ToyBomb", sizeof(packet.deviceName) - 1);

    esp_now_send(broadcastAddress, reinterpret_cast<const uint8_t*>(&packet), sizeof(packet));

    Serial.printf("[ESP-NOW] Sent %s (Type: 0x%02X, State: %d, Rem: %ds, W1: %d, W2: %d)\n",
                  (type == EVENT_ANNOUNCE) ? "ANNOUNCE" : "EVENT",
                  type, static_cast<int>(currentState), remainingSeconds, isRealWireIntact, isFakeWireIntact);
}

// ============================================================================
// Game Logic & State Transitions (Instantaneous & Clean)
// ============================================================================
void startGame() {
    if (currentState == GameState::RUNNING) return;

    if (currentState == GameState::STOPPED) {
        // Resume from paused remaining time
        timerStartMillis = millis() - pausedElapsedMillis;
    } else {
        // Fresh start
        pausedElapsedMillis = 0;
        remainingSeconds = timerDurationSeconds;
        timerStartMillis = millis();
        isRealWireIntact = true;
        isFakeWireIntact = true;
    }

    currentState = GameState::RUNNING;
    updateLeds(currentState);
    displayShowTime(remainingSeconds / 60, remainingSeconds % 60, true);
    sendEspNowPacket(EVENT_ARMED);
    Serial.println(F("[GAME] Armed & countdown running!"));
}

void stopGame() {
    if (currentState != GameState::RUNNING) return;

    pausedElapsedMillis = millis() - timerStartMillis;
    currentState = GameState::STOPPED;
    updateLeds(currentState);
    displayShowText("PAUS");
    noTone(PIN_BUZZER);
    sendEspNowPacket(EVENT_STOPPED);
    Serial.println(F("[GAME] Paused!"));
}

void resetGame() {
    currentState = GameState::START;
    remainingSeconds = timerDurationSeconds;
    pausedElapsedMillis = 0;
    timerStartMillis = 0;
    isRealWireIntact = true;
    isFakeWireIntact = true;
    failBuzzActive = false;

    noTone(PIN_BUZZER);
    updateLeds(currentState);
    displayShowText("STRT");
    sendEspNowPacket(EVENT_RESET);
    Serial.println(F("[GAME] Reset to START state."));
}

void explodeGame() {
    currentState = GameState::FAIL;
    updateLeds(currentState);
    displayShowText("OVER");

    // Trigger non-blocking fail buzz sequence
    failBuzzStartMillis = millis();
    failBuzzActive = true;

    sendEspNowPacket(EVENT_EXPLODED);
    Serial.println(F("[ALARM] Bomb Exploded!"));
}

void defuseGame() {
    currentState = GameState::SUCCESS;
    updateLeds(currentState);
    noTone(PIN_BUZZER);
    displayShowTime(remainingSeconds / 60, remainingSeconds % 60, true);
    sendEspNowPacket(EVENT_DISARMED);
    Serial.println(F("[SUCCESS] Real wire cut! Bomb Defused!"));
}

void processCommand(uint8_t type, uint16_t durationSec) {
    switch (type) {
        case CMD_DISCOVER:
            sendEspNowPacket(EVENT_ANNOUNCE);
            break;

        case CMD_START:
            startGame();
            break;

        case CMD_STOP:
            stopGame();
            break;

        case CMD_RESET:
            resetGame();
            break;

        case CMD_SET_TIME:
            if (durationSec > 0) {
                timerDurationSeconds = durationSec;
                saveTimerDuration(durationSec);
                if (currentState == GameState::START || currentState == GameState::STOPPED) {
                    remainingSeconds = timerDurationSeconds;
                    pausedElapsedMillis = 0;
                    if (currentState == GameState::START) {
                        displayShowText("STRT");
                    }
                }
                Serial.printf("[GAME] Timer set to %u seconds (persisted to NVS)\n", timerDurationSeconds);
                sendEspNowPacket(EVENT_STATUS);
            }
            break;

        case CMD_GET_STATUS:
            sendEspNowPacket(EVENT_STATUS);
            break;

        default:
            Serial.printf("[CMD] Unknown command type: 0x%02X\n", type);
            break;
    }
}

// ============================================================================
// Non-blocking Serial Command Parser
// ============================================================================
void processSerialLine(char* line) {
    while (*line == ' ' || *line == '\t') line++;
    if (*line == '\0') return;

    if (strcasecmp(line, "START") == 0) {
        processCommand(CMD_START, 0);
    } else if (strcasecmp(line, "STOP") == 0) {
        processCommand(CMD_STOP, 0);
    } else if (strcasecmp(line, "RESET") == 0) {
        processCommand(CMD_RESET, 0);
    } else if (strcasecmp(line, "STATUS") == 0) {
        processCommand(CMD_GET_STATUS, 0);
    } else if (strcasecmp(line, "DISCOVER") == 0 || strcasecmp(line, "PING") == 0) {
        processCommand(CMD_DISCOVER, 0);
    } else if (strcasecmp(line, "OTA") == 0) {
        enterToyBombOtaMode();
    } else if (strncasecmp(line, "TIME", 4) == 0) {
        char* p = line + 4;
        while (*p == ' ' || *p == ':' || *p == '=') p++;
        int sec = atoi(p);
        if (sec > 0) {
            processCommand(CMD_SET_TIME, static_cast<uint16_t>(sec));
        } else {
            Serial.println(F("[CMD] Usage: TIME <seconds>, e.g. TIME 120"));
        }
    } else {
        Serial.println(F("[CMD] Commands: START, STOP, RESET, STATUS, DISCOVER, TIME <seconds>, OTA"));
    }
}

void enterToyBombOtaMode() {
    noTone(PIN_BUZZER);
    displayShowText("OTA ");

    char apSsid[32];
    questOtaFormatMacSsid(apSsid, sizeof(apSsid), "QuestHub-ToyBomb");

    char metaBuf[64];
    snprintf(metaBuf, sizeof(metaBuf), "ToyBomb Firmware: v%u.%u",
             static_cast<unsigned>(FW_VERSION_MAJOR),
             static_cast<unsigned>(FW_VERSION_MINOR));

    QuestOtaConfig cfg;
    cfg.apSsid = apSsid;
    cfg.pageTitle = "Quest Hub ToyBomb OTA";
    cfg.metaLine = metaBuf;
    cfg.accentColorHex = "#ef4444";
    cfg.rebootButtonLabel = "Reboot ToyBomb";
    cfg.apChannel = 6;
    cfg.idleTimeoutMs = 300000UL;
    cfg.feedWatchdog = false;

    questOtaEnterMode(cfg);
}

void handleSerialCommands() {
    static char buf[32];
    static uint8_t len = 0;

    while (Serial.available()) {
        char c = static_cast<char>(Serial.read());
        if (c == '\r' || c == '\n') {
            if (len > 0) {
                buf[len] = '\0';
                processSerialLine(buf);
                len = 0;
            }
        } else if (len < sizeof(buf) - 1) {
            buf[len++] = c;
        }
    }
}

// ============================================================================
// Hardware Setup
// ============================================================================
void initHardware() {
    pinMode(PIN_START_BTN, INPUT_PULLUP);
    pinMode(PIN_BUZZER, OUTPUT);
    digitalWrite(PIN_BUZZER, LOW);

    // Keep test pins LOW in steady state; internal pullups hold sense pins HIGH when cut
    pinMode(PIN_SHORT_TEST, OUTPUT);
    digitalWrite(PIN_SHORT_TEST, LOW);
    pinMode(PIN_SHORT_SENSE, INPUT_PULLUP);

    pinMode(PIN_SHORT_FAKE_TEST, OUTPUT);
    digitalWrite(PIN_SHORT_FAKE_TEST, LOW);
    pinMode(PIN_SHORT_FAKE_SENSE, INPUT_PULLUP);

    pinMode(PIN_YELLOW_LED, OUTPUT);
    pinMode(PIN_GREEN_LED, OUTPUT);
    pinMode(PIN_RED_LED, OUTPUT);
    pinMode(PIN_ONBOARD_LED, OUTPUT);
    digitalWrite(PIN_ONBOARD_LED, HIGH); // Off for active-low

    display.begin(7);
    displayShowText("STRT");
    updateLeds(GameState::START);
}

// ============================================================================
// Arduino Setup & Main Loop
// ============================================================================
void setup() {
    Serial.begin(115200);
    delay(200);

    Serial.println(F("\n======================================"));
    Serial.println(F("     ToyBomb ESP32-C3 SuperMini       "));
    Serial.println(F("======================================"));

    loadConfig();
    initHardware();
    initEspNow();

    if (questOtaConfirmBootValid()) {
        Serial.println(F("[OTA] New firmware verified and rollback cancelled."));
    }

    // Announce boot online to any listening remote / quest box
    sendEspNowPacket(EVENT_ANNOUNCE);
}

void loop() {
    unsigned long now = millis();

    // 1. Process any pending command from ESP-NOW (thread-safe pickup)
    if (pendingCommand.pending) {
        uint8_t cmdType = pendingCommand.type;
        uint16_t duration = pendingCommand.durationSec;
        pendingCommand.pending = false;
        processCommand(cmdType, duration);
    }

    // 2. Read Serial input (fully non-blocking)
    handleSerialCommands();

    // 3. Physical Start / Reset Button (immediate 35ms debounce)
    updateButton(now);

    // 4. State Machine Evaluation (Zero blocking delays)
    if (currentState == GameState::RUNNING) {
        // Wire checks: Fake wire cut -> EXPLODE!
        isFakeWireIntact = checkWireIntact(PIN_SHORT_FAKE_TEST, PIN_SHORT_FAKE_SENSE);
        if (!isFakeWireIntact) {
            explodeGame();
        } else {
            // Real wire cut -> DEFUSED!
            isRealWireIntact = checkWireIntact(PIN_SHORT_TEST, PIN_SHORT_SENSE);
            if (!isRealWireIntact) {
                defuseGame();
            } else {
                // Compute countdown time
                unsigned long elapsedMs = now - timerStartMillis;
                int newRemaining = static_cast<int>(timerDurationSeconds) - static_cast<int>(elapsedMs / 1000UL);

                if (newRemaining <= 0) {
                    remainingSeconds = 0;
                    explodeGame();
                } else if (newRemaining != remainingSeconds) {
                    remainingSeconds = newRemaining;
                    displayShowTime(remainingSeconds / 60, remainingSeconds % 60, true);
                }
            }
        }
    }

    // 5. Non-blocking audio updates (ticking or explosion melody)
    updateBuzzer(now);

    // 6. Periodic status broadcast (every 1s while running, 5s when idle)
    unsigned long broadcastInterval = (currentState == GameState::RUNNING) ? 1000 : 5000;
    if (now - lastStatusBroadcastMillis >= broadcastInterval) {
        lastStatusBroadcastMillis = now;
        sendEspNowPacket(EVENT_STATUS);
    }

    // Yield CPU to FreeRTOS background tasks without wasting loop cycles
    yield();
}
