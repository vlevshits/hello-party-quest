#include <Arduino.h>
#include <Wire.h>
#include "config.h"
#include "RelayManager.h"
#include "MotorManager.h"
#include "LedManager.h"
#include "RfidManager.h"
#include "EspNowManager.h"
#include <quest_ota.h>
#include <stdio.h>

/* ==========================================================================
 * QuestBox - ESP32-S3 (N16R8) Main Coordinator
 * ========================================================================== */

// Modular Subsystem Managers
RelayManager relayMgr;
MotorManager motorMgr;
LedManager   ledMgr;
RfidManager  rfidMgr;
EspNowManager espNowMgr;

void enterQuestBoxOtaMode() {
    Serial.println(F("--> [OTA] Safely stopping motor and locking all relays before OTA..."));
    motorMgr.stop();
    relayMgr.lockAll();

    char apSsid[32];
    questOtaFormatMacSsid(apSsid, sizeof(apSsid), "QuestHub-QuestBox");

    char metaBuf[64];
    snprintf(metaBuf, sizeof(metaBuf), "QuestBox Firmware: v%u.%u",
             static_cast<unsigned>(FW_VERSION_MAJOR),
             static_cast<unsigned>(FW_VERSION_MINOR));

    QuestOtaConfig cfg;
    cfg.apSsid = apSsid;
    cfg.pageTitle = "Quest Hub QuestBox OTA";
    cfg.metaLine = metaBuf;
    cfg.accentColorHex = "#10b981";
    cfg.rebootButtonLabel = "Reboot QuestBox";
    cfg.apChannel = 6;
    cfg.idleTimeoutMs = 300000UL;
    cfg.feedWatchdog = false;

    questOtaEnterMode(cfg);
}

void printSystemDiagnostics() {
    Serial.println();
    Serial.println(F("=================================================="));
    Serial.println(F("        QuestBox ESP32-S3 N16R8 Controller        "));
    Serial.println(F("=================================================="));
    Serial.printf("ESP32-S3 Model     : %s (Rev %d)\n", ESP.getChipModel(), ESP.getChipRevision());
    Serial.printf("CPU Frequency      : %u MHz\n", ESP.getCpuFreqMHz());
    Serial.printf("Internal Heap      : %u KB free\n", ESP.getFreeHeap() / 1024);
    if (psramFound()) {
        Serial.printf("Octal PSRAM Size   : %u MB (Free: %u KB)\n",
                      ESP.getPsramSize() / (1024 * 1024), ESP.getFreePsram() / 1024);
    } else {
        Serial.println(F("Octal PSRAM        : Not detected"));
    }
    Serial.println(F("--------------------------------------------------"));
}

void setup() {
    Serial.begin(115200);
    delay(1000); // Allow native USB CDC port to connect

    printSystemDiagnostics();

    // 1. Hardware Reset PN532 if pin configured (GPIO 11) to avoid stuck I2C across ESP32 reboots
    if (PN532_RESET_PIN >= 0) {
        Serial.printf("[Setup] Hardware reset PN532 via GPIO%d...\n", PN532_RESET_PIN);
        pinMode(PN532_RESET_PIN, OUTPUT);
        digitalWrite(PN532_RESET_PIN, LOW);
        delay(100);
        digitalWrite(PN532_RESET_PIN, HIGH);
        delay(100);
    }

    // 2. I2C Bus Recovery: Clock out any hung slave transactions (9 clocks on SCL + STOP condition)
    pinMode(I2C_SDA_PIN, INPUT_PULLUP);
    pinMode(I2C_SCL_PIN, OUTPUT);
    digitalWrite(I2C_SCL_PIN, HIGH);
    delayMicroseconds(10);
    for (int i = 0; i < 9; i++) {
        digitalWrite(I2C_SCL_PIN, LOW);
        delayMicroseconds(10);
        digitalWrite(I2C_SCL_PIN, HIGH);
        delayMicroseconds(10);
    }
    // Generate I2C STOP condition
    pinMode(I2C_SDA_PIN, OUTPUT);
    digitalWrite(I2C_SDA_PIN, LOW);
    delayMicroseconds(10);
    digitalWrite(I2C_SCL_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(I2C_SDA_PIN, HIGH);
    delayMicroseconds(10);

    pinMode(I2C_SDA_PIN, INPUT_PULLUP);
    pinMode(I2C_SCL_PIN, INPUT_PULLUP);
    delay(20);

    // 3. Initialize Shared I2C Bus
    Serial.printf("[Setup] Initializing I2C bus (SDA=GPIO%d, SCL=GPIO%d)...\n",
                  I2C_SDA_PIN, I2C_SCL_PIN);

    // Physical bus state check: both lines MUST be HIGH (3.3V) via pullups when idle
    int sdaRaw = digitalRead(I2C_SDA_PIN);
    int sclRaw = digitalRead(I2C_SCL_PIN);
    Serial.printf("[Setup] Physical I2C Bus State: SDA (GPIO%d)=%s | SCL (GPIO%d)=%s\n",
                  I2C_SDA_PIN, sdaRaw ? "HIGH (Normal)" : "PULLED LOW (SHORT / WIRING ERROR!)",
                  I2C_SCL_PIN, sclRaw ? "HIGH (Normal)" : "PULLED LOW (SHORT / WIRING ERROR!)");

    Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
    Wire.setClock(100000); // 100 kHz Standard Mode for reliable PN532 clock stretching
    Wire.setTimeOut(200);  // 200 ms timeout so clock stretching doesn't cause Error 259

    // 4. Initialize Subsystems
    ledMgr.init();
    relayMgr.init();
    motorMgr.init();
    rfidMgr.init();
    espNowMgr.init();

    if (questOtaConfirmBootValid()) {
        Serial.println(F("[OTA] New firmware verified and rollback cancelled."));
    }

    // 5. Startup Door Pulse (pulse open each door on boot non-blocking)
#if defined(STARTUP_DOOR_PULSE_ENABLED) && STARTUP_DOOR_PULSE_ENABLED
    if (relayMgr.isOnline()) {
        Serial.println(F("\n[Setup] Initiating non-blocking startup door pulse sequence..."));
        relayMgr.startSequence(STARTUP_DOOR_PULSE_MS, STARTUP_DOOR_INTERVAL_MS);
    }
#endif

    // 6. Startup Motor Homing Sequence (home to bottom limit switch asynchronously)
#if defined(STARTUP_MOTOR_HOMING_ENABLED) && STARTUP_MOTOR_HOMING_ENABLED
    Serial.println(F("\n[Setup] Initiating async motor homing (Captive Portal available immediately)..."));
    ledMgr.setMode(LED_MODE_CALIBRATING);
    motorMgr.startHoming();
#endif

    Serial.println(F("=================================================="));
    Serial.println(F("System Ready. Waiting for RFID cards, ESP-NOW, or Serial."));
    Serial.println(F("  Serial cmds  : 'h' (home), 't' (top), 'b' (bottom), 's' (stop), 'p' (pulse doors), 'o' (OTA)"));
    Serial.println(F("  ESP-NOW cmds : '0' (discover), '1' (start bomb), '2' (stop bomb), '3' (reset bomb), '4' (set 3m), '5' (status)"));
    Serial.println(F("==================================================\n"));
}

void loop() {
    // 1. Process ESP-NOW communication
    espNowMgr.update();

    // 2. Process Stepper Motor (moves, homing, safety limit switch)
    motorMgr.update();

    // Auto-restore LED breathe mode when motor stops moving or finishes calibrating
    if (!motorMgr.isMoving()) {
        if (ledMgr.getMode() == LED_MODE_MOVING) {
            ledMgr.setMode(LED_MODE_BREATHE);
            Serial.println(F("[LedManager] Motor movement completed. Restored idle LED breathe mode."));
        } else if (ledMgr.getMode() == LED_MODE_CALIBRATING) {
            if (motorMgr.isCalibrated()) {
                // Calibration succeeded: flash emerald green for 1.5s, then automatically return to breathe
                ledMgr.setMode(LED_MODE_UNLOCKED, 1500);
                Serial.println(F("[LedManager] Calibration completed successfully! Restoring LED breathe mode."));
            } else {
                // Calibration stopped or timed out: return to breathe
                ledMgr.setMode(LED_MODE_BREATHE);
                Serial.println(F("[LedManager] Calibration ended. Restored idle LED breathe mode."));
            }
        }
    }

    // 3. Process Lock Relay pulse timers and Heartbeat LED
    relayMgr.update();

    // 4. Update WS2812B Addressable LED animations
    ledMgr.update();

    // 5. Poll RFID Reader only when online and motor is not actively moving
    if (rfidMgr.isOnline() && !motorMgr.isMoving()) {
        RfidScanResult scan = rfidMgr.poll(50);

        if (scan.hasCard) {
            if (scan.isAuthorized) {
                if (!relayMgr.isAnyUnlocked()) {
                    // Pulse whichever lock(s) are assigned to this specific card (or duplicate)
                    relayMgr.unlockMask(scan.lockMask, DEFAULT_LOCK_PULSE_MS);
                    ledMgr.setMode(LED_MODE_UNLOCKED, 1500);
                    Serial.printf(">>> ACCESS GRANTED [%s]! Pulsed lock mask 0x%02X for %u ms.\n",
                                  scan.cardLabel.c_str(), scan.lockMask, DEFAULT_LOCK_PULSE_MS);
                } else {
                    Serial.printf(">>> Card [%s] detected while door is already unlocked. Ignoring duplicate pulse.\n",
                                  scan.cardLabel.c_str());
                }
            } else {
                ledMgr.setMode(LED_MODE_DENIED, 2500);
                Serial.println(F(">>> ACCESS DENIED! Card UID does not match any authorized key."));
            }
        }
    }

    // 6. Manual Serial Controls
    while (Serial.available()) {
        char cmd = (char)Serial.read();
        if (cmd == '\r' || cmd == '\n' || cmd == ' ') continue;

        switch (cmd) {
            case 'h':
            case 'H':
                Serial.println(F("--> [Serial] Starting Manual Homing to bottom switch..."));
                motorMgr.startHoming();
                ledMgr.setMode(LED_MODE_CALIBRATING);
                break;

            case 't':
            case 'T':
                Serial.printf("--> [Serial] Moving to Top Position (%d steps)\n", MOTOR_TOP_POS);
                motorMgr.moveTo(MOTOR_TOP_POS);
                ledMgr.setMode(LED_MODE_MOVING);
                break;

            case 'b':
            case 'B':
                Serial.printf("--> [Serial] Moving to Bottom Position (%d steps)\n", MOTOR_BOTTOM_POS);
                motorMgr.moveTo(MOTOR_BOTTOM_POS);
                ledMgr.setMode(LED_MODE_MOVING);
                break;

            case 'u':
            case 'U':
                Serial.println(F("--> [Serial] Manual Move Up (+500 steps)"));
                motorMgr.move(500);
                ledMgr.setMode(LED_MODE_MOVING);
                break;

            case 'd':
            case 'D':
                Serial.println(F("--> [Serial] Manual Move Down (-500 steps)"));
                motorMgr.move(-500);
                ledMgr.setMode(LED_MODE_MOVING);
                break;

            case 's':
            case 'S':
                Serial.println(F("--> [Serial] Emergency Stop"));
                motorMgr.stop();
                ledMgr.setMode(LED_MODE_BREATHE);
                break;

            case 'p':
            case 'P':
                Serial.println(F("--> [Serial] Pulsing each door sequentially..."));
                ledMgr.setMode(LED_MODE_UNLOCKED);
                relayMgr.pulseSequence(STARTUP_DOOR_PULSE_MS, STARTUP_DOOR_INTERVAL_MS);
                ledMgr.setMode(LED_MODE_BREATHE);
                break;

            case '0':
                Serial.println(F("--> [Serial] ESP-NOW Discovery Ping"));
                espNowMgr.sendDiscover();
                break;

            case '1':
                Serial.println(F("--> [Serial] ESP-NOW Start ToyBomb"));
                espNowMgr.sendStart();
                break;

            case '2':
                Serial.println(F("--> [Serial] ESP-NOW Stop ToyBomb"));
                espNowMgr.sendStop();
                break;

            case '3':
                Serial.println(F("--> [Serial] ESP-NOW Reset ToyBomb"));
                espNowMgr.sendReset();
                break;

            case '4':
                Serial.println(F("--> [Serial] ESP-NOW Set 3min (180s)"));
                espNowMgr.sendSetTime(180);
                break;

            case '5':
                Serial.println(F("--> [Serial] ESP-NOW Get Status"));
                espNowMgr.sendGetStatus();
                break;

            case 'o':
            case 'O':
                Serial.println(F("--> [Serial] Entering SoftAP OTA Mode..."));
                enterQuestBoxOtaMode();
                break;

            default:
                break;
        }
    }
}
