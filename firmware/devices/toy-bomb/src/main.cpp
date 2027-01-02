#include <Arduino.h>
#include <Preferences.h>
#include <SmartTM1637.h>
#include <quest_node.h>
#include <quest_ota.h>
#include <stdio.h>
#include <string.h>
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
QuestNode questNode;
Preferences preferences;

GameState currentState = GameState::START;

constexpr uint16_t DEFAULT_DURATION_SEC = 120;
uint16_t timerDurationSeconds = DEFAULT_DURATION_SEC;
int remainingSeconds = DEFAULT_DURATION_SEC;

unsigned long timerStartMillis = 0;
unsigned long pausedElapsedMillis = 0;
unsigned long lastStatusBroadcastMillis = 0;

bool isRealWireIntact = true;
bool isFakeWireIntact = true;

// Non-blocking fail buzz & identify indicator
bool failBuzzActive = false;
unsigned long failBuzzStartMillis = 0;
bool identifyActive = false;
unsigned long identifyStartMillis = 0;
bool otaRequested = false;

void initHardware();
void initQuestLink();
void loadConfig();
void saveTimerDuration(uint16_t durationSec);
void sendBombState(QuestBombEvent evt, bool asEvent);

void setTimeDuration(uint16_t durationSec);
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
void loadConfig() {
    preferences.begin("toybomb", true);
    uint16_t savedDuration = preferences.getUShort("duration", DEFAULT_DURATION_SEC);
    preferences.end();

    if (savedDuration > 0 && savedDuration <= 36000) {
        timerDurationSeconds = savedDuration;
    } else {
        timerDurationSeconds = DEFAULT_DURATION_SEC;
    }
    remainingSeconds = timerDurationSeconds;
    Serial.printf("[CONFIG] Timer duration: %u seconds\n", timerDurationSeconds);
}

void saveTimerDuration(uint16_t durationSec) {
    if (durationSec == 0) return;
    preferences.begin("toybomb", false);
    if (preferences.getUShort("duration", 0) != durationSec) {
        preferences.putUShort("duration", durationSec);
    }
    preferences.end();
}

// ============================================================================
// Display Driver Wrapper (Dirty-checked)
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
    if (identifyActive) {
        unsigned long elapsed = now - identifyStartMillis;
        if (elapsed >= 900) {
            identifyActive = false;
            noTone(PIN_BUZZER);
            updateLeds(currentState);
        } else {
            bool on = ((elapsed / 150) % 2) == 0;
            digitalWrite(PIN_YELLOW_LED, on ? HIGH : LOW);
            digitalWrite(PIN_GREEN_LED, on ? HIGH : LOW);
            digitalWrite(PIN_RED_LED, on ? HIGH : LOW);
            if (on) tone(PIN_BUZZER, 1400);
            else noTone(PIN_BUZZER);
        }
        return;
    }

    if (failBuzzActive) {
        unsigned long elapsed = now - failBuzzStartMillis;
        static int lastTone = 0;
        int currentTone = 0;

        if (elapsed < 250) currentTone = 262;
        else if (elapsed < 500) currentTone = 294;
        else if (elapsed < 750) currentTone = 330;
        else {
            failBuzzActive = false;
            currentTone = 0;
        }

        if (currentTone != lastTone) {
            lastTone = currentTone;
            if (currentTone > 0) tone(PIN_BUZZER, currentTone);
            else noTone(PIN_BUZZER);
        }
        return;
    }

    if (currentState == GameState::RUNNING) {
        unsigned long phase = (now - timerStartMillis) % 1000;
        static bool isBeeping = false;
        if (phase < 80) {
            if (!isBeeping) {
                tone(PIN_BUZZER, 1000);
                isBeeping = true;
            }
        } else if (isBeeping) {
            noTone(PIN_BUZZER);
            isBeeping = false;
        }
    }
}

// ============================================================================
// Wire Testing & Button Input
// ============================================================================
bool checkWireIntact(uint8_t pinOut, uint8_t pinIn) {
    if (digitalRead(pinIn) == HIGH) return false;
    digitalWrite(pinOut, HIGH);
    delayMicroseconds(5);
    bool readsHigh = (digitalRead(pinIn) == HIGH);
    digitalWrite(pinOut, LOW);
    delayMicroseconds(5);
    return readsHigh;
}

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

    if ((now - lastDebounceTime) >= 35) {
        if (reading != buttonState) {
            buttonState = reading;
            if (buttonState == LOW) {
                pressStartTime = now;
                longPressTriggered = false;
                if (currentState == GameState::START || currentState == GameState::STOPPED) {
                    startGame();
                } else if (currentState == GameState::FAIL) {
                    resetGame();
                }
            } else {
                longPressTriggered = false;
            }
        }
    }

    if (buttonState == LOW && !longPressTriggered) {
        if (currentState == GameState::SUCCESS && (now - pressStartTime) >= 1000) {
            longPressTriggered = true;
            resetGame();
        } else if (currentState == GameState::START && (now - pressStartTime) >= 5000) {
            longPressTriggered = true;
            otaRequested = true;
        }
    }
}

// ============================================================================
// QuestNode v2 Callbacks & State Emission
// ============================================================================
void sendBombState(QuestBombEvent evt, bool asEvent) {
    QuestBombStatePayload payload;
    payload.event = static_cast<uint8_t>(evt);
    payload.state = static_cast<uint8_t>(currentState);
    payload.duration_sec = timerDurationSeconds;
    payload.remaining_sec = (remainingSeconds >= 0) ? static_cast<uint16_t>(remainingSeconds) : 0;
    payload.wire_real_intact = isRealWireIntact ? 1 : 0;
    payload.wire_fake_intact = isFakeWireIntact ? 1 : 0;

    if (asEvent) {
        questNode.sendDeviceEvent(&payload, sizeof(payload));
    } else {
        questNode.sendDeviceState(&payload, sizeof(payload));
    }
}

void onLinkConnected(uint8_t deviceId, uint8_t channel) {
    Serial.printf("[QuestLink] Connected as ID %u on Channel %u\n", deviceId, channel);
    digitalWrite(PIN_ONBOARD_LED, LOW);
    sendBombState(BOMB_EVT_STATUS, false);
}

void onLinkDisconnected() {
    Serial.println(F("[QuestLink] Disconnected; scanning..."));
    digitalWrite(PIN_ONBOARD_LED, HIGH);
}

void onLinkTxResult(bool ok) {
    digitalWrite(PIN_ONBOARD_LED, ok ? LOW : HIGH);
}

void onLinkIdentify() {
    identifyActive = true;
    identifyStartMillis = millis();
}

void onLinkEnterOta() {
    otaRequested = true;
}

void onLinkDeviceCommand(const uint8_t *payload, uint8_t len, uint8_t flags) {
    (void)flags;
    if (payload == nullptr || len < sizeof(QuestBombCmdPayload)) {
        return;
    }
    QuestBombCmdPayload cmd;
    memcpy(&cmd, payload, sizeof(cmd));

    switch (cmd.op) {
        case BOMB_CMD_SET_TIME:
            setTimeDuration(cmd.duration_sec);
            break;
        case BOMB_CMD_START:
            startGame();
            break;
        case BOMB_CMD_STOP:
            stopGame();
            break;
        case BOMB_CMD_RESET:
            resetGame();
            break;
        case BOMB_CMD_GET_STATUS:
            sendBombState(BOMB_EVT_STATUS, false);
            break;
        default:
            Serial.printf("[CMD] Unknown ToyBomb op: %u\n", cmd.op);
            break;
    }
}

void initQuestLink() {
    QuestNodeConfig cfg;
    cfg.deviceKind = QUEST_DEV_TOY_BOMB;
    cfg.capabilities = QUEST_CAP_COUNTDOWN | QUEST_CAP_OTA;
    cfg.fwMajor = FW_VERSION_MAJOR;
    cfg.fwMinor = FW_VERSION_MINOR;
    cfg.deviceName = "ToyBomb";
    cfg.announceIntervalMs = 5000UL;
    cfg.onConnected = onLinkConnected;
    cfg.onDisconnected = onLinkDisconnected;
    cfg.onDeviceCommand = onLinkDeviceCommand;
    cfg.onIdentify = onLinkIdentify;
    cfg.onEnterOta = onLinkEnterOta;
    cfg.onTxResult = onLinkTxResult;
    questNode.begin(cfg);
}

// ============================================================================
// Game Logic & State Transitions
// ============================================================================
void setTimeDuration(uint16_t durationSec) {
    if (durationSec == 0) return;
    timerDurationSeconds = durationSec;
    saveTimerDuration(durationSec);
    if (currentState == GameState::START || currentState == GameState::STOPPED) {
        remainingSeconds = timerDurationSeconds;
        pausedElapsedMillis = 0;
        if (currentState == GameState::START) {
            displayShowText("STRT");
        }
    }
    Serial.printf("[GAME] Timer set to %u seconds\n", timerDurationSeconds);
    sendBombState(BOMB_EVT_STATUS, false);
}

void startGame() {
    if (currentState == GameState::RUNNING) return;
    if (currentState == GameState::STOPPED) {
        timerStartMillis = millis() - pausedElapsedMillis;
    } else {
        pausedElapsedMillis = 0;
        remainingSeconds = timerDurationSeconds;
        timerStartMillis = millis();
        isRealWireIntact = true;
        isFakeWireIntact = true;
    }
    currentState = GameState::RUNNING;
    updateLeds(currentState);
    displayShowTime(remainingSeconds / 60, remainingSeconds % 60, true);
    sendBombState(BOMB_EVT_ARMED, true);
}

void stopGame() {
    if (currentState != GameState::RUNNING) return;
    pausedElapsedMillis = millis() - timerStartMillis;
    currentState = GameState::STOPPED;
    updateLeds(currentState);
    displayShowText("PAUS");
    noTone(PIN_BUZZER);
    sendBombState(BOMB_EVT_STOPPED, true);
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
    sendBombState(BOMB_EVT_RESET, true);
}

void explodeGame() {
    currentState = GameState::FAIL;
    updateLeds(currentState);
    displayShowText("OVER");
    failBuzzStartMillis = millis();
    failBuzzActive = true;
    sendBombState(BOMB_EVT_EXPLODED, true);
}

void defuseGame() {
    currentState = GameState::SUCCESS;
    updateLeds(currentState);
    noTone(PIN_BUZZER);
    displayShowTime(remainingSeconds / 60, remainingSeconds % 60, true);
    sendBombState(BOMB_EVT_DISARMED, true);
}

// ============================================================================
// Serial Debug & OTA
// ============================================================================
void processSerialLine(char* line) {
    while (*line == ' ' || *line == '\t') line++;
    if (*line == '\0') return;

    if (strcasecmp(line, "START") == 0) startGame();
    else if (strcasecmp(line, "STOP") == 0) stopGame();
    else if (strcasecmp(line, "RESET") == 0) resetGame();
    else if (strcasecmp(line, "STATUS") == 0) sendBombState(BOMB_EVT_STATUS, false);
    else if (strcasecmp(line, "OTA") == 0) otaRequested = true;
    else if (strcasecmp(line, "UNPAIR") == 0) questNode.clearPairing();
    else if (strncasecmp(line, "TIME", 4) == 0) {
        char* p = line + 4;
        while (*p == ' ' || *p == ':' || *p == '=') p++;
        int sec = atoi(p);
        if (sec > 0) setTimeDuration(static_cast<uint16_t>(sec));
    } else {
        Serial.println(F("[CMD] START, STOP, RESET, STATUS, TIME <sec>, OTA, UNPAIR"));
    }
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

void enterToyBombOtaMode() {
    noTone(PIN_BUZZER);
    displayShowText("OTA ");

    char apSsid[32];
    if (questNode.deviceId() > 0) {
        snprintf(apSsid, sizeof(apSsid), "QuestHub-ToyBomb-%u", questNode.deviceId());
    } else {
        questOtaFormatMacSsid(apSsid, sizeof(apSsid), "QuestHub-ToyBomb");
    }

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

void initHardware() {
    pinMode(PIN_START_BTN, INPUT_PULLUP);
    pinMode(PIN_BUZZER, OUTPUT);
    digitalWrite(PIN_BUZZER, LOW);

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
    digitalWrite(PIN_ONBOARD_LED, HIGH);

    display.begin(7);
    displayShowText("STRT");
    updateLeds(GameState::START);
}

void setup() {
    Serial.begin(115200);
    delay(200);
    Serial.printf("\n=== Quest Hub ToyBomb FW v%u.%u ===\n", FW_VERSION_MAJOR, FW_VERSION_MINOR);

    loadConfig();
    initHardware();
    initQuestLink();

    if (questOtaConfirmBootValid()) {
        Serial.println(F("[OTA] New firmware verified and rollback cancelled."));
    }
}

void loop() {
    unsigned long now = millis();
    questNode.update(now);

    if (otaRequested) {
        otaRequested = false;
        enterToyBombOtaMode();
    }

    handleSerialCommands();
    updateButton(now);

    if (currentState == GameState::RUNNING) {
        isFakeWireIntact = checkWireIntact(PIN_SHORT_FAKE_TEST, PIN_SHORT_FAKE_SENSE);
        if (!isFakeWireIntact) {
            explodeGame();
        } else {
            isRealWireIntact = checkWireIntact(PIN_SHORT_TEST, PIN_SHORT_SENSE);
            if (!isRealWireIntact) {
                defuseGame();
            } else {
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

    updateBuzzer(now);

    unsigned long broadcastInterval = (currentState == GameState::RUNNING) ? 1000UL : 5000UL;
    if (questNode.isConnected() && (now - lastStatusBroadcastMillis >= broadcastInterval)) {
        lastStatusBroadcastMillis = now;
        sendBombState(BOMB_EVT_STATUS, false);
    }

    yield();
}
