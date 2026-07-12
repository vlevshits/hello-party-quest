#include "main.h"
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_arduino_version.h>
#include <Preferences.h>

ButtonBoxDevice registry[MAX_DEVICES];
int deviceCount = 0;

Preferences preferences;

int targetBoxId = -1;

// Predefined 12 bright, saturated colors
const uint8_t BRIGHT_COLORS[][3] = {
    {255, 0, 0},     // Red
    {0, 255, 0},     // Green
    {0, 0, 255},     // Blue
    {255, 255, 0},   // Yellow
    {255, 0, 255},   // Magenta
    {0, 255, 255},   // Cyan
    {255, 128, 0},   // Orange
    {128, 0, 255},   // Purple
    {255, 0, 128},   // Pink
    {128, 255, 0},   // Lime
    {0, 255, 128},   // Mint
    {0, 128, 255}    // Sky Blue
};
const int NUM_BRIGHT_COLORS = 12;

OperatingMode currentMode = MODE_SIMPLE;
RoundState roundState = ROUND_IDLE;
int winnerBoxId = -1;

// ── Simon Says ────────────────────────────────────────────────────────────────
uint8_t simonSequence[SIMON_MAX_SEQ];
int     simonSeqLen        = 0;
int     simonCurrentStep   = 0;
bool    simonPlayerTurn    = false;  // false = playback, true = player replicates

// ── Hot Potato ────────────────────────────────────────────────────────────────
int hotBoxId = -1;

// ── Fastest Finger ────────────────────────────────────────────────────────────
bool ffWaiting = false;  // true = pre-GO (get-ready) phase

// ── Whack-a-Mole ─────────────────────────────────────────────────────────────
int moleBoxId = -1;

// ── Elimination ──────────────────────────────────────────────────────────────
// Press timestamps stored per-slot; 0 = not yet pressed this round
unsigned long elimPressTime[MAX_DEVICES];
int           elimRound = 0;

void saveMode() {
    preferences.begin("receiver-hub", false);
    preferences.putUChar("mode", (uint8_t)currentMode);
    preferences.end();
}

void loadMode() {
    preferences.begin("receiver-hub", false);
    currentMode = (OperatingMode)preferences.getUChar("mode", (uint8_t)MODE_SIMPLE);
    preferences.end();
}

void saveDevice(int idx) {
    if (idx < 0 || idx >= deviceCount) return;
    preferences.begin("receiver-hub", false);
    uint8_t box_id = registry[idx].box_id;
    
    String keyActive = "act_" + String(box_id);
    preferences.putBool(keyActive.c_str(), registry[idx].active);
    
    String keyMac = "mac_" + String(box_id);
    preferences.putBytes(keyMac.c_str(), registry[idx].mac, 6);
    
    String keyR = "r_" + String(box_id);
    preferences.putUChar(keyR.c_str(), registry[idx].r);
    
    String keyG = "g_" + String(box_id);
    preferences.putUChar(keyG.c_str(), registry[idx].g);
    
    String keyB = "b_" + String(box_id);
    preferences.putUChar(keyB.c_str(), registry[idx].b);
    
    String keyLock = "lock_" + String(box_id);
    preferences.putBool(keyLock.c_str(), registry[idx].locked);
    
    preferences.end();
}

void loadRegistry() {
    preferences.begin("receiver-hub", false);
    deviceCount = 0;
    
    // Clear registry first with sensible defaults
    for (int i = 0; i < MAX_DEVICES; i++) {
        registry[i].box_id = 0;
        registry[i].active = false;
        registry[i].locked = false;
        registry[i].eliminated = false;
        registry[i].r = 0;
        registry[i].g = 128;
        registry[i].b = 255;
        registry[i].temp_r = 0;
        registry[i].temp_g = 0;
        registry[i].temp_b = 0;
        registry[i].use_temp_color = false;
    }
    
    // Load saved devices (scan possible IDs 0 to 255)
    for (int box_id = 0; box_id <= 255; box_id++) {
        String keyActive = "act_" + String(box_id);
        if (preferences.isKey(keyActive.c_str())) {
            if (deviceCount < MAX_DEVICES) {
                int idx = deviceCount++;
                registry[idx].box_id = box_id;
                registry[idx].active = preferences.getBool(keyActive.c_str(), false);
                
                String keyMac = "mac_" + String(box_id);
                preferences.getBytes(keyMac.c_str(), registry[idx].mac, 6);
                
                String keyR = "r_" + String(box_id);
                String keyG = "g_" + String(box_id);
                String keyB = "b_" + String(box_id);
                registry[idx].r = preferences.getUChar(keyR.c_str(), 0);
                registry[idx].g = preferences.getUChar(keyG.c_str(), 128);
                registry[idx].b = preferences.getUChar(keyB.c_str(), 255);
                
                String keyLock = "lock_" + String(box_id);
                registry[idx].locked = preferences.getBool(keyLock.c_str(), false);
                
                Serial.printf("SYSTEM_MSG:Loaded Box %d from NVS (MAC %02X:%02X:%02X:%02X:%02X:%02X, Color R:%d G:%d B:%d, Locked:%s)\n",
                              box_id,
                              registry[idx].mac[0], registry[idx].mac[1], registry[idx].mac[2],
                              registry[idx].mac[3], registry[idx].mac[4], registry[idx].mac[5],
                              registry[idx].r, registry[idx].g, registry[idx].b,
                              registry[idx].locked ? "YES" : "NO");
            }
        }
    }
    preferences.end();
}

void setup() {
    Serial.begin(SERIAL_BAUD);
    while (!Serial) {
        delay(10);
    }
    
    initWiFi();
    initESPNow();
    
    // Load saved registry configuration from NVS
    loadRegistry();
    loadMode();
}

void loop() {
    handleSerialInput();
    
    // Print heartbeat every 3 seconds to verify communication
    static unsigned long lastHeartbeat = 0;
    if (millis() - lastHeartbeat > 3000) {
        Serial.println("SYSTEM_MSG:Receiver hub is active and listening...");
        lastHeartbeat = millis();
    }
}

void initWiFi() {
    WiFi.mode(WIFI_STA);
    
    // Set custom MAC address
    uint8_t customMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
    esp_err_t err = esp_wifi_set_mac(WIFI_IF_STA, customMac);
    if (err == ESP_OK) {
        Serial.println("SYSTEM_MSG:WiFi MAC set to DE:AD:BE:EF:32:01");
    } else {
        Serial.printf("SYSTEM_MSG:Failed to set MAC: %d\n", err);
    }
    
    // Disconnect to avoid connecting to router
    WiFi.disconnect();
}

void initESPNow() {
    if (esp_now_init() != ESP_OK) {
        Serial.println("SYSTEM_MSG:Error initializing ESP-NOW");
        return;
    }
    
    // Register callback functions
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
#endif

    Serial.println("SYSTEM_MSG:ESP-NOW Initialized Successfully");
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status) {
    // Optional diagnostics
}
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
    // Optional diagnostics
}
#endif

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t * recv_info, const uint8_t *incomingData, int len) {
    const uint8_t *mac_addr = recv_info->src_addr;
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
#endif
    if (len < (int)sizeof(button_box_packet_t)) {
        return;
    }
    
    button_box_packet_t packet;
    memcpy(&packet, incomingData, sizeof(button_box_packet_t));
    
    // Register or update device
    uint8_t assigned_id = registerDevice(packet.box_id, mac_addr);
    
    int idx = findDeviceIndex(assigned_id);
    if (idx != -1) {
        // If it's a ping/announcement (status == 0), just register and return config
        if (packet.status == 0) {
            sendConfigToBox(idx);
            return;
        }

        bool isLocked = registry[idx].locked;
        
        if (currentMode == MODE_SIMPLE) {
            const char* statusStr = "IDLE";
            if (packet.status == 1) {
                statusStr = "PRESSED";
            } else if (packet.status == 2 || isLocked) {
                statusStr = "LOCKED";
            }
            Serial.printf("BOX_ID:%d:STATUS:%s\n", assigned_id, statusStr);
            sendConfigToBox(idx);
        }
        else if (currentMode == MODE_FIRST_WIN) {
            if (roundState == ROUND_ACTIVE && packet.status == 1 && !isLocked) {
                // First win! Lock all other devices and set checking mode
                winnerBoxId = assigned_id;
                roundState = ROUND_CHECKING;
                
                // Print winner pressed status first
                Serial.printf("BOX_ID:%d:STATUS:PRESSED\n", assigned_id);
                
                // Immediately respond success to winner
                registry[idx].locked = false;
                saveDevice(idx);
                sendConfigToBox(idx);
                
                // Lock out all other active devices
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active && registry[i].box_id != winnerBoxId) {
                        registry[i].locked = true;
                        saveDevice(i);
                        sendConfigToBox(i);
                        Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                    }
                }
                
                Serial.printf("ROUND_STATUS:CHECKING:WINNER:%d\n", assigned_id);
            } else {
                // Locked out or round inactive
                // Tell the box it's locked
                registry[idx].locked = true;
                sendConfigToBox(idx);
                Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", assigned_id);
            }
        }
        else if (currentMode == MODE_PRESS_ALL) {
            if (packet.status == 1 && !isLocked) {
                // Lock this device immediately (it has pressed)
                registry[idx].locked = true;
                saveDevice(idx);
                sendConfigToBox(idx);

                Serial.printf("BOX_ID:%d:STATUS:PRESSED\n", assigned_id);
                Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", assigned_id);
                
                // Check if all active buttons are pressed (locked)
                bool allPressed = true;
                int activeCount = 0;
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active) {
                        activeCount++;
                        if (!registry[i].locked) {
                            allPressed = false;
                        }
                    }
                }
                
                if (allPressed && activeCount > 0) {
                    roundState = ROUND_FINISHED;
                    Serial.println("ROUND_STATUS:ALL_PRESSED");
                }
            } else {
                // Already pressed/locked
                registry[idx].locked = true;
                sendConfigToBox(idx);
                Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", assigned_id);
            }
        }
        else if (currentMode == MODE_COLOR_MATCH) {
            if (roundState == ROUND_ACTIVE && packet.status == 1 && !isLocked) {
                if (assigned_id == targetBoxId) {
                    // Win!
                    winnerBoxId = assigned_id;
                    roundState = ROUND_FINISHED;
                    
                    // Respond with success to the winner
                    registry[idx].locked = false;
                    saveDevice(idx);
                    // Send CONFIRM_SUCCESS
                    receiver_packet_t resPacket;
                    resPacket.command = 4; // CONFIRM_SUCCESS
                    resPacket.r = registry[idx].temp_r;
                    resPacket.g = registry[idx].temp_g;
                    resPacket.b = registry[idx].temp_b;
                    resPacket.assigned_id = assigned_id;
                    esp_now_send(registry[idx].mac, (uint8_t *)&resPacket, sizeof(resPacket));
                    
                    Serial.printf("BOX_ID:%d:STATUS:SUCCESS\n", assigned_id);
                    
                    // Lock out all other active devices and turn off their LEDs
                    for (int i = 0; i < deviceCount; i++) {
                        if (registry[i].active && registry[i].box_id != winnerBoxId) {
                            registry[i].locked = true;
                            registry[i].temp_r = 0;
                            registry[i].temp_g = 0;
                            registry[i].temp_b = 0;
                            saveDevice(i);
                            sendConfigToBox(i);
                            Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                        }
                    }
                    Serial.printf("ROUND_STATUS:FINISHED:WINNER:%d\n", winnerBoxId);
                } else {
                    // Fail!
                    winnerBoxId = -1;
                    roundState = ROUND_FINISHED;
                    
                    // Print failure for this box
                    Serial.printf("BOX_ID:%d:STATUS:FAILED\n", assigned_id);
                    
                    // Lock all devices and turn off their LEDs
                    for (int i = 0; i < deviceCount; i++) {
                        if (registry[i].active) {
                            registry[i].locked = true;
                            registry[i].temp_r = 0;
                            registry[i].temp_g = 0;
                            registry[i].temp_b = 0;
                            saveDevice(i);
                            sendConfigToBox(i);
                            Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                        }
                    }
                    Serial.println("ROUND_STATUS:FINISHED:FAILED");
                }
            } else {
                // Ignore or respond locked
                registry[idx].locked = true;
                registry[idx].temp_r = 0; registry[idx].temp_g = 0; registry[idx].temp_b = 0;
                registry[idx].use_temp_color = true;
                saveDevice(idx);
                sendConfigToBox(idx);
                Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", assigned_id);
            }
        }
        else if (currentMode == MODE_SIMON) {
            if (roundState == ROUND_ACTIVE && simonPlayerTurn && packet.status == 1 && !registry[idx].locked) {
                uint8_t expected = simonSequence[simonCurrentStep];
                if (assigned_id == expected) {
                    // Correct step!
                    registry[idx].use_temp_color = true;
                    registry[idx].temp_r = 0; registry[idx].temp_g = 255; registry[idx].temp_b = 0;
                    sendConfigToBox(idx);
                    Serial.printf("BOX_ID:%d:COLOR:0,255,0\n", assigned_id);
                    Serial.printf("BOX_ID:%d:STATUS:PRESSED\n", assigned_id);
                    simonCurrentStep++;
                    if (simonCurrentStep >= simonSeqLen) {
                        // Sequence complete — player wins!
                        winnerBoxId = assigned_id;
                        roundState = ROUND_FINISHED;
                        Serial.printf("ROUND_STATUS:FINISHED:WINNER:%d\n", winnerBoxId);
                    } else {
                        Serial.printf("SIMON_STEP:%d\n", simonCurrentStep);
                    }
                } else {
                    // Wrong step — failure!
                    roundState = ROUND_FINISHED;
                    Serial.printf("BOX_ID:%d:STATUS:FAILED\n", assigned_id);
                    lockAllActive();
                    for (int i = 0; i < deviceCount; i++) {
                        if (registry[i].active) Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                    }
                    Serial.println("ROUND_STATUS:FINISHED:FAILED");
                }
            } else {
                // During playback or already locked — just send config
                sendConfigToBox(idx);
            }
        }
        else if (currentMode == MODE_HOT_POTATO) {
            if (roundState == ROUND_ACTIVE && packet.status == 1 && !registry[idx].locked) {
                if (assigned_id == (uint8_t)hotBoxId) {
                    // Pressed the hot potato — you lose!
                    roundState = ROUND_FINISHED;
                    winnerBoxId = -1;
                    Serial.printf("BOX_ID:%d:STATUS:FAILED\n", assigned_id);
                    lockAllActive();
                    // Override the hot box to glow red
                    registry[idx].locked = true;
                    registry[idx].use_temp_color = true;
                    registry[idx].temp_r = 255; registry[idx].temp_g = 0; registry[idx].temp_b = 0;
                    saveDevice(idx);
                    sendConfigToBox(idx);
                    for (int i = 0; i < deviceCount; i++) {
                        if (registry[i].active) Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                    }
                    Serial.println("ROUND_STATUS:FINISHED:FAILED");
                } else {
                    // Safe box — lock it (eliminated from round), glow green!
                    registry[idx].locked = true;
                    registry[idx].use_temp_color = true;
                    registry[idx].temp_r = 0; registry[idx].temp_g = 255; registry[idx].temp_b = 0;
                    saveDevice(idx);
                    sendConfigToBox(idx);
                    Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", assigned_id);
                    // Check if only the hot box remains
                    bool onlyHotLeft = true;
                    for (int i = 0; i < deviceCount; i++) {
                        if (registry[i].active && !registry[i].locked && registry[i].box_id != (uint8_t)hotBoxId) {
                            onlyHotLeft = false;
                            break;
                        }
                    }
                    if (onlyHotLeft) {
                        roundState = ROUND_FINISHED;
                        winnerBoxId = hotBoxId;
                        int hIdx = findDeviceIndex((uint8_t)hotBoxId);
                        if (hIdx != -1) {
                            registry[hIdx].locked = true;
                            registry[hIdx].temp_r = 255; registry[hIdx].temp_g = 0; registry[hIdx].temp_b = 0;
                            sendConfigToBox(hIdx);
                            Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", hotBoxId);
                        }
                        Serial.printf("ROUND_STATUS:FINISHED:WINNER:%d\n", winnerBoxId);
                    }
                }
            } else {
                sendConfigToBox(idx);
            }
        }
        else if (currentMode == MODE_FASTEST_FINGER) {
            if (ffWaiting && packet.status == 1) {
                // False start — permanent disqualification
                registry[idx].locked = true;
                registry[idx].use_temp_color = true;
                registry[idx].temp_r = 255; registry[idx].temp_g = 0; registry[idx].temp_b = 0;
                saveDevice(idx);
                sendConfigToBox(idx);
                Serial.printf("BOX_ID:%d:STATUS:DISQUALIFIED\n", assigned_id);
            } else if (!ffWaiting && roundState == ROUND_ACTIVE && packet.status == 1 && !registry[idx].locked) {
                // Valid press — this player wins!
                unsigned long now = millis();
                winnerBoxId = assigned_id;
                roundState = ROUND_FINISHED;
                Serial.printf("BOX_ID:%d:PRESS_TIME:%lu\n", assigned_id, now);
                Serial.printf("BOX_ID:%d:STATUS:PRESSED\n", assigned_id);
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active && registry[i].box_id != (uint8_t)winnerBoxId) {
                        registry[i].locked = true;
                        registry[i].use_temp_color = true;
                        registry[i].temp_r = 0; registry[i].temp_g = 0; registry[i].temp_b = 0;
                        saveDevice(i);
                        sendConfigToBox(i);
                        Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                    }
                }
                Serial.printf("ROUND_STATUS:FINISHED:WINNER:%d\n", winnerBoxId);
            }
        }
        else if (currentMode == MODE_WHACK_MOLE) {
            if (roundState == ROUND_ACTIVE && packet.status == 1) {
                if (assigned_id == (uint8_t)moleBoxId) {
                    // Hit the mole!
                    registry[idx].use_temp_color = true;
                    registry[idx].temp_r = 0; registry[idx].temp_g = 0; registry[idx].temp_b = 0;
                    sendConfigToBox(idx);
                    Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", assigned_id);
                    Serial.printf("BOX_ID:%d:STATUS:PRESSED\n", assigned_id);
                    moleBoxId = -1;
                    Serial.println("MOLE_HIT");
                } else {
                    // Wrong box — brief lock penalty
                    registry[idx].locked = true;
                    registry[idx].use_temp_color = true;
                    registry[idx].temp_r = 255; registry[idx].temp_g = 0; registry[idx].temp_b = 0;
                    sendConfigToBox(idx);
                    Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", assigned_id);
                    Serial.printf("MOLE_WRONG:%d\n", assigned_id);
                }
            }
        }
        else if (currentMode == MODE_ELIMINATION) {
            if (roundState == ROUND_ACTIVE && packet.status == 1 && !registry[idx].locked && !registry[idx].eliminated) {
                unsigned long now = millis();
                elimPressTime[idx] = now;
                registry[idx].locked = true;
                registry[idx].use_temp_color = true;
                registry[idx].temp_r = 0; registry[idx].temp_g = 80; registry[idx].temp_b = 0;
                saveDevice(idx);
                sendConfigToBox(idx);
                Serial.printf("BOX_ID:%d:PRESS_TIME:%lu\n", assigned_id, now);
                Serial.printf("BOX_ID:%d:STATUS:PRESSED\n", assigned_id);
                // Check if all non-eliminated active players have pressed
                bool allPressed = true;
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active && !registry[i].eliminated && elimPressTime[i] == 0) {
                        allPressed = false;
                        break;
                    }
                }
                if (allPressed) {
                    Serial.println("ROUND_STATUS:ALL_PRESSED");
                }
            }
        }
    }
}
void handleSerialInput() {
    static String inputBuffer = "";
    while (Serial.available()) {
        char c = Serial.read();
        if (c == '\n') {
            processCommand(inputBuffer);
            inputBuffer = "";
        } else if (c != '\r') {
            inputBuffer += c;
        }
    }
}

void processCommand(const String& cmd) {
    if (cmd.startsWith("SET_COLOR:")) {
        // SET_COLOR:[BOX_ID]:[R,G,B]
        int firstColon = cmd.indexOf(':');
        int secondColon = cmd.indexOf(':', firstColon + 1);
        if (firstColon != -1 && secondColon != -1) {
            int box_id = cmd.substring(firstColon + 1, secondColon).toInt();
            String rgbStr = cmd.substring(secondColon + 1);
            int firstComma = rgbStr.indexOf(',');
            int secondComma = rgbStr.indexOf(',', firstComma + 1);
            if (firstComma != -1 && secondComma != -1) {
                uint8_t r = rgbStr.substring(0, firstComma).toInt();
                uint8_t g = rgbStr.substring(firstComma + 1, secondComma).toInt();
                uint8_t b = rgbStr.substring(secondComma + 1).toInt();
                
                int idx = findDeviceIndex(box_id);
                if (idx == -1) {
                    // Create entry in registry if it doesn't exist yet
                    if (deviceCount < MAX_DEVICES) {
                        idx = deviceCount++;
                        registry[idx].box_id = box_id;
                        registry[idx].active = false;
                    }
                }
                
                if (idx != -1) {
                    registry[idx].r = r;
                    registry[idx].g = g;
                    registry[idx].b = b;
                    saveDevice(idx);
                    if (registry[idx].active) {
                        sendConfigToBox(idx);
                    }
                }
            }
        }
    } else if (cmd.startsWith("LOCK:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            int box_id = cmd.substring(colon + 1).toInt();
            int idx = findDeviceIndex(box_id);
            if (idx == -1 && deviceCount < MAX_DEVICES) {
                idx = deviceCount++;
                registry[idx].box_id = box_id;
                registry[idx].active = false;
            }
            if (idx != -1) {
                registry[idx].locked = true;
                saveDevice(idx);
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
            }
        }
    } else if (cmd.startsWith("UNLOCK:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            int box_id = cmd.substring(colon + 1).toInt();
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].locked = false;
                saveDevice(idx);
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
            }
        }
    } else if (cmd.startsWith("SET_MODE:")) {
        int mode = cmd.substring(9).toInt();
        currentMode = (OperatingMode)mode;
        saveMode();
        
        roundState = ROUND_IDLE;
        winnerBoxId = -1;
        targetBoxId = -1;
        hotBoxId    = -1;
        moleBoxId   = -1;
        ffWaiting   = false;
        simonSeqLen = 0;
        simonCurrentStep = 0;
        simonPlayerTurn  = false;
        memset(elimPressTime, 0, sizeof(elimPressTime));
        
        // Reset all locks and temp colors when changing mode
        bool useTemp = (currentMode != MODE_SIMPLE && currentMode != MODE_FIRST_WIN && currentMode != MODE_PRESS_ALL);
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                registry[i].eliminated = false;
                registry[i].use_temp_color = useTemp;
                if (useTemp) {
                    registry[i].temp_r = 0;
                    registry[i].temp_g = 0;
                    registry[i].temp_b = 0;
                }
                saveDevice(i);
                sendConfigToBox(i);
                if (useTemp) {
                    Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", registry[i].box_id);
                } else {
                    Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                }
                Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
            }
        }
        
        Serial.printf("SYSTEM_MSG:Operating Mode set to %d\n", currentMode);
        Serial.printf("CURRENT_MODE:%d\n", currentMode);
    } else if (cmd == "START_ROUND" || cmd == "RESET_ROUND" || cmd == "RESTART") {
        roundState = ROUND_ACTIVE;
        winnerBoxId = -1;
        targetBoxId = -1;
        hotBoxId    = -1;
        moleBoxId   = -1;
        ffWaiting   = false;
        simonSeqLen = 0;
        simonCurrentStep = 0;
        simonPlayerTurn  = false;
        memset(elimPressTime, 0, sizeof(elimPressTime));

        if (currentMode == MODE_COLOR_MATCH) {
            // Count active devices
            int activeCount = 0;
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) activeCount++;
            }
            
            if (activeCount > 0) {
                // Shuffle colors using Fisher-Yates and esp_random
                int colorIndices[NUM_BRIGHT_COLORS];
                for (int i = 0; i < NUM_BRIGHT_COLORS; i++) colorIndices[i] = i;
                for (int i = NUM_BRIGHT_COLORS - 1; i > 0; i--) {
                    int j = esp_random() % (i + 1);
                    int temp = colorIndices[i];
                    colorIndices[i] = colorIndices[j];
                    colorIndices[j] = temp;
                }
                int activeIdx = 0;
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active) {
                        registry[i].use_temp_color = true;
                        int colorIdx = colorIndices[activeIdx % NUM_BRIGHT_COLORS];
                        registry[i].temp_r = BRIGHT_COLORS[colorIdx][0];
                        registry[i].temp_g = BRIGHT_COLORS[colorIdx][1];
                        registry[i].temp_b = BRIGHT_COLORS[colorIdx][2];
                        activeIdx++;
                    }
                }
                int targetActiveIdx = esp_random() % activeCount;
                int currentActiveIdx = 0;
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active) {
                        if (currentActiveIdx == targetActiveIdx) {
                            targetBoxId = registry[i].box_id;
                            break;
                        }
                        currentActiveIdx++;
                    }
                }
            }
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", registry[i].box_id, registry[i].temp_r, registry[i].temp_g, registry[i].temp_b);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            if (targetBoxId != -1) Serial.printf("TARGET_BOX:%d\n", targetBoxId);
            Serial.println("ROUND_STATUS:ACTIVE");

        } else if (currentMode == MODE_HOT_POTATO) {
            // Pick a random active box as the "hot potato"
            int activeCount = 0;
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) activeCount++;
            }
            if (activeCount > 0) {
                int hotIdx = esp_random() % activeCount;
                int cur = 0;
                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active) {
                        if (cur == hotIdx) { hotBoxId = registry[i].box_id; break; }
                        cur++;
                    }
                }
            }
            // Turn all boxes white
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    registry[i].use_temp_color = true;
                    registry[i].temp_r = 255; registry[i].temp_g = 255; registry[i].temp_b = 255;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:255,255,255\n", registry[i].box_id);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            if (hotBoxId != -1) Serial.printf("HOT_BOX:%d\n", hotBoxId);
            Serial.println("ROUND_STATUS:ACTIVE");

        } else if (currentMode == MODE_FASTEST_FINGER) {
            // Get-ready phase: all boxes red
            ffWaiting = true;
            roundState = ROUND_WAITING;
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    registry[i].use_temp_color = true;
                    registry[i].temp_r = 255; registry[i].temp_g = 0; registry[i].temp_b = 0;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:255,0,0\n", registry[i].box_id);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            Serial.println("ROUND_STATUS:WAITING");

        } else if (currentMode == MODE_SIMON) {
            // Host app generates sequence and will send SIMON_START; just reset and turn off
            simonPlayerTurn = false;
            simonSeqLen = 0;
            simonCurrentStep = 0;
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    registry[i].use_temp_color = true;
                    registry[i].temp_r = 0; registry[i].temp_g = 0; registry[i].temp_b = 0;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", registry[i].box_id);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            Serial.println("ROUND_STATUS:ACTIVE");

        } else if (currentMode == MODE_WHACK_MOLE) {
            // Unlock all, turn off; host will send MOLE_NEXT
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    registry[i].use_temp_color = true;
                    registry[i].temp_r = 0; registry[i].temp_g = 0; registry[i].temp_b = 0;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", registry[i].box_id);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            Serial.println("ROUND_STATUS:ACTIVE");

        } else if (currentMode == MODE_ELIMINATION) {
            elimRound++;
            memset(elimPressTime, 0, sizeof(elimPressTime));
            // Unlock all non-eliminated active boxes; green
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active && !registry[i].eliminated) {
                    registry[i].locked = false;
                    registry[i].use_temp_color = true;
                    registry[i].temp_r = 0; registry[i].temp_g = 200; registry[i].temp_b = 0;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:0,200,0\n", registry[i].box_id);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            Serial.printf("ELIM_ROUND:%d\n", elimRound);
            Serial.println("ROUND_STATUS:ACTIVE");

        } else {
            // Unlock all active button boxes and ensure use_temp_color is false
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    registry[i].use_temp_color = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            Serial.println("ROUND_STATUS:ACTIVE");
        }
    } else if (cmd == "FASTEST_FINGER_GO") {
        if (currentMode == MODE_FASTEST_FINGER) {
            ffWaiting = false;
            roundState = ROUND_ACTIVE;
            // Turn all non-disqualified (non-locked) boxes green
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active && !registry[i].locked) {
                    registry[i].use_temp_color = true;
                    registry[i].temp_r = 0; registry[i].temp_g = 255; registry[i].temp_b = 0;
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:COLOR:0,255,0\n", registry[i].box_id);
                }
            }
            Serial.println("ROUND_STATUS:ACTIVE");
        }
    } else if (cmd.startsWith("SIMON_START:")) {
        // SIMON_START:<id1>,<id2>,...
        String seqStr = cmd.substring(12);
        simonSeqLen = 0;
        simonCurrentStep = 0;
        simonPlayerTurn = false;
        int start = 0;
        while (start < (int)seqStr.length() && simonSeqLen < SIMON_MAX_SEQ) {
            int comma = seqStr.indexOf(',', start);
            if (comma == -1) comma = seqStr.length();
            int boxId = seqStr.substring(start, comma).toInt();
            simonSequence[simonSeqLen++] = (uint8_t)boxId;
            start = comma + 1;
        }
        // Light up the first box in the sequence
        if (simonSeqLen > 0 && currentMode == MODE_SIMON) {
            int firstIdx = findDeviceIndex(simonSequence[0]);
            if (firstIdx != -1) {
                // Light this box yellow (255,255,0)
                registry[firstIdx].use_temp_color = true;
                registry[firstIdx].temp_r = 255; registry[firstIdx].temp_g = 255; registry[firstIdx].temp_b = 0;
                sendConfigToBox(firstIdx);
                Serial.printf("BOX_ID:%d:COLOR:255,255,0\n", registry[firstIdx].box_id);
            }
            Serial.println("SIMON_STEP:0");
        }
    } else if (cmd == "SIMON_ADVANCE") {
        // Advance to next step in Simon playback, or switch to player turn
        if (currentMode == MODE_SIMON && !simonPlayerTurn) {
            // Turn off current step's light
            if (simonCurrentStep < simonSeqLen) {
                int curIdx = findDeviceIndex(simonSequence[simonCurrentStep]);
                if (curIdx != -1) {
                    registry[curIdx].use_temp_color = true;
                    registry[curIdx].temp_r = 0; registry[curIdx].temp_g = 0; registry[curIdx].temp_b = 0;
                    sendConfigToBox(curIdx);
                    Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", registry[curIdx].box_id);
                }
            }
            simonCurrentStep++;
            if (simonCurrentStep < simonSeqLen) {
                // Light next step
                int nextIdx = findDeviceIndex(simonSequence[simonCurrentStep]);
                if (nextIdx != -1) {
                    registry[nextIdx].use_temp_color = true;
                    registry[nextIdx].temp_r = 255; registry[nextIdx].temp_g = 255; registry[nextIdx].temp_b = 0;
                    sendConfigToBox(nextIdx);
                    Serial.printf("BOX_ID:%d:COLOR:255,255,0\n", registry[nextIdx].box_id);
                }
                Serial.printf("SIMON_STEP:%d\n", simonCurrentStep);
            } else {
                // Playback done — player's turn
                simonPlayerTurn = true;
                simonCurrentStep = 0;
                Serial.println("SIMON_PLAYER_TURN");
            }
        }
    } else if (cmd == "MOLE_NEXT") {
        if (currentMode == MODE_WHACK_MOLE && roundState == ROUND_ACTIVE) {
            // Turn off previous mole
            if (moleBoxId != -1) {
                int prevIdx = findDeviceIndex((uint8_t)moleBoxId);
                if (prevIdx != -1) {
                    registry[prevIdx].use_temp_color = true;
                    registry[prevIdx].temp_r = 0; registry[prevIdx].temp_g = 0; registry[prevIdx].temp_b = 0;
                    sendConfigToBox(prevIdx);
                    Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", registry[prevIdx].box_id);
                }
            }
            // Pick a new random active non-locked box
            int candidates[MAX_DEVICES], count = 0;
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active && !registry[i].locked) candidates[count++] = i;
            }
            if (count > 0) {
                int pick = candidates[esp_random() % count];
                moleBoxId = registry[pick].box_id;
                registry[pick].use_temp_color = true;
                registry[pick].temp_r = 255; registry[pick].temp_g = 200; registry[pick].temp_b = 0;
                sendConfigToBox(pick);
                Serial.printf("BOX_ID:%d:COLOR:255,200,0\n", registry[pick].box_id);
                Serial.printf("MOLE_BOX:%d\n", moleBoxId);
            } else {
                moleBoxId = -1;
            }
        }
    } else if (cmd == "MOLE_TIMEOUT") {
        if (currentMode == MODE_WHACK_MOLE && moleBoxId != -1) {
            int mIdx = findDeviceIndex((uint8_t)moleBoxId);
            if (mIdx != -1) {
                registry[mIdx].use_temp_color = true;
                registry[mIdx].temp_r = 0; registry[mIdx].temp_g = 0; registry[mIdx].temp_b = 0;
                sendConfigToBox(mIdx);
                Serial.printf("BOX_ID:%d:COLOR:0,0,0\n", registry[mIdx].box_id);
            }
            moleBoxId = -1;
            Serial.println("MOLE_MISSED");
        }
    } else if (cmd.startsWith("ELIM_LOCK:")) {
        int box_id = cmd.substring(10).toInt();
        int eIdx = findDeviceIndex((uint8_t)box_id);
        if (eIdx != -1) {
            registry[eIdx].eliminated = true;
            registry[eIdx].locked = true;
            registry[eIdx].use_temp_color = true;
            registry[eIdx].temp_r = 0; registry[eIdx].temp_g = 0; registry[eIdx].temp_b = 0;
            saveDevice(eIdx);
            sendConfigToBox(eIdx);
            Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", box_id);
            Serial.printf("ELIM_ELIMINATED:%d\n", box_id);
            // Check how many non-eliminated active players remain
            int remaining = 0;
            int lastId = -1;
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active && !registry[i].eliminated) {
                    remaining++;
                    lastId = registry[i].box_id;
                }
            }
            if (remaining <= 1) {
                roundState = ROUND_FINISHED;
                winnerBoxId = lastId;
                if (lastId != -1) {
                    Serial.printf("ROUND_STATUS:FINISHED:WINNER:%d\n", lastId);
                } else {
                    Serial.println("ROUND_STATUS:FINISHED");
                }
            } else {
                Serial.println("ELIM_NEXT_ROUND");
            }
        }
        if (currentMode == MODE_FIRST_WIN && roundState == ROUND_CHECKING) {
            roundState = ROUND_FINISHED;
            
            // Lock the winner too now that they succeeded
            if (winnerBoxId != -1) {
                int wIdx = findDeviceIndex(winnerBoxId);
                if (wIdx != -1) {
                    registry[wIdx].locked = true;
                    saveDevice(wIdx);
                    sendConfigToBox(wIdx);
                    Serial.printf("BOX_ID:%d:STATUS:SUCCESS\n", winnerBoxId);
                }
            }
            Serial.println("ROUND_STATUS:FINISHED");
        }
    } else if (cmd == "ROUND_SKIP") {
        if (currentMode == MODE_FIRST_WIN && roundState == ROUND_CHECKING) {
            // Lock the current winner so they cannot press again in this round
            if (winnerBoxId != -1) {
                int wIdx = findDeviceIndex(winnerBoxId);
                if (wIdx != -1) {
                    registry[wIdx].locked = true;
                    saveDevice(wIdx);
                    sendConfigToBox(wIdx);
                    Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", winnerBoxId);
                }
            }
            
            // Unlock all other active boxes so they can continue
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active && registry[i].box_id != winnerBoxId) {
                    registry[i].locked = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
                }
            }
            
            roundState = ROUND_ACTIVE;
            winnerBoxId = -1;
            Serial.println("ROUND_STATUS:ACTIVE");
        }
    } else if (cmd.startsWith("UNREGISTER:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            int box_id = cmd.substring(colon + 1).toInt();
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].active = false;
                memset(registry[idx].mac, 0, 6);
                
                // Clear from NVS preferences
                preferences.begin("receiver-hub", false);
                String keyActive = "act_" + String(box_id);
                preferences.remove(keyActive.c_str());
                String keyMac = "mac_" + String(box_id);
                preferences.remove(keyMac.c_str());
                preferences.end();
                
                Serial.printf("BOX_ID:%d:STATUS:UNREGISTERED\n", box_id);
                Serial.printf("SYSTEM_MSG:Unregistered Box ID %d\n", box_id);
            }
        }
    } else if (cmd == "LIST_DEVICES") {
        // Dump all active registered devices so the host app can populate its UI on connect.
        int reported = 0;
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                // If in buzzer checking state and this is the winner, report PRESSED
                const char* statusStr = "IDLE";
                if (registry[i].locked) {
                    statusStr = "LOCKED";
                } else if (currentMode == MODE_FIRST_WIN && roundState == ROUND_CHECKING && registry[i].box_id == winnerBoxId) {
                    statusStr = "PRESSED";
                }
                Serial.printf("BOX_ID:%d:STATUS:%s\n", registry[i].box_id, statusStr);
                
                if (currentMode == MODE_COLOR_MATCH) {
                    if (registry[i].use_temp_color) {
                        Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", registry[i].box_id, registry[i].temp_r, registry[i].temp_g, registry[i].temp_b);
                    } else {
                        Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                    }
                }
                reported++;
            }
        }
        if (reported == 0) {
            Serial.println("SYSTEM_MSG:No active devices in registry.");
        }
        
        // Report operating mode and round status
        Serial.printf("CURRENT_MODE:%d\n", currentMode);
        
        if (currentMode == MODE_FIRST_WIN) {
            if (roundState == ROUND_IDLE) Serial.println("ROUND_STATUS:IDLE");
            else if (roundState == ROUND_ACTIVE) Serial.println("ROUND_STATUS:ACTIVE");
            else if (roundState == ROUND_CHECKING) Serial.printf("ROUND_STATUS:CHECKING:WINNER:%d\n", winnerBoxId);
            else if (roundState == ROUND_FINISHED) Serial.println("ROUND_STATUS:FINISHED");
        } else if (currentMode == MODE_PRESS_ALL) {
            if (roundState == ROUND_FINISHED) Serial.println("ROUND_STATUS:ALL_PRESSED");
            else Serial.println("ROUND_STATUS:ACTIVE");
        } else if (currentMode == MODE_COLOR_MATCH) {
            if (roundState == ROUND_IDLE) {
                Serial.println("ROUND_STATUS:IDLE");
            } else if (roundState == ROUND_ACTIVE) {
                if (targetBoxId != -1) {
                    Serial.printf("TARGET_BOX:%d\n", targetBoxId);
                }
                Serial.println("ROUND_STATUS:ACTIVE");
            } else if (roundState == ROUND_FINISHED) {
                if (winnerBoxId != -1) {
                    Serial.printf("ROUND_STATUS:FINISHED:WINNER:%d\n", winnerBoxId);
                } else {
                    Serial.println("ROUND_STATUS:FINISHED:FAILED");
                }
            }
        } else {
            Serial.println("ROUND_STATUS:IDLE");
        }
    }
}

int findDeviceIndex(uint8_t box_id) {
    for (int i = 0; i < deviceCount; i++) {
        if (registry[i].box_id == box_id) {
            return i;
        }
    }
    return -1;
}

int findDeviceByMac(const uint8_t *mac) {
    for (int i = 0; i < deviceCount; i++) {
        if (registry[i].active && memcmp(registry[i].mac, mac, 6) == 0) {
            return i;
        }
    }
    return -1;
}

uint8_t registerDevice(uint8_t client_box_id, const uint8_t *mac) {
    // 1. Check if this MAC address is already registered
    int idx = findDeviceByMac(mac);
    if (idx != -1) {
        // Device already registered with this MAC, keep its ID
        registry[idx].active = true;
        return registry[idx].box_id;
    }

    // 2. If client_box_id is already taken by another MAC, assign a new unique ID starting from 0
    uint8_t assigned_id = client_box_id;
    if (findDeviceIndex(assigned_id) != -1) {
        assigned_id = 0;
        while (findDeviceIndex(assigned_id) != -1) {
            assigned_id++;
        }
    }

    // 3. Register the device with the assigned_id
    idx = findDeviceIndex(assigned_id);
    if (idx == -1) {
        if (deviceCount < MAX_DEVICES) {
            idx = deviceCount++;
            registry[idx].box_id = assigned_id;
            registry[idx].active = false;
            registry[idx].locked = false;
            registry[idx].eliminated = false;
            registry[idx].temp_r = 0;
            registry[idx].temp_g = 0;
            registry[idx].temp_b = 0;
            registry[idx].use_temp_color = false;
            memset(registry[idx].mac, 0, 6);
        } else {
            Serial.println("SYSTEM_MSG:ERROR - Device registry full, cannot register new box.");
            return 0;
        }
    }

    bool macChanged = (memcmp(registry[idx].mac, mac, 6) != 0);

    // Update MAC and mark active
    memcpy(registry[idx].mac, mac, 6);

    if (!registry[idx].active) {
        registry[idx].active = true;
        saveDevice(idx);
        Serial.printf("SYSTEM_MSG:[NEW DEVICE] Box ID:%d | MAC:%02X:%02X:%02X:%02X:%02X:%02X | Lock:%s\n",
                      assigned_id,
                      mac[0], mac[1], mac[2], mac[3], mac[4], mac[5],
                      registry[idx].locked ? "YES" : "NO");
    } else if (macChanged) {
        saveDevice(idx);
        Serial.printf("SYSTEM_MSG:[MAC UPDATE] Box ID:%d | New MAC:%02X:%02X:%02X:%02X:%02X:%02X\n",
                      assigned_id,
                      mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    } else {
        Serial.printf("SYSTEM_MSG:[PING] Box ID:%d | MAC:%02X:%02X:%02X:%02X:%02X:%02X\n",
                      assigned_id,
                      mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    }

    return assigned_id;
}

void sendConfigToBox(int devIdx) {
    if (devIdx < 0 || devIdx >= deviceCount || !registry[devIdx].active) {
        return;
    }
    
    // Set up peer info
    esp_now_peer_info_t peerInfo;
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, registry[devIdx].mac, 6);
    peerInfo.channel = 0;
    peerInfo.encrypt = false;
    
    if (!esp_now_is_peer_exist(registry[devIdx].mac)) {
        esp_now_add_peer(&peerInfo);
    }
    
    // Prepare packet
    receiver_packet_t packet;
    if (registry[devIdx].locked) {
        packet.command = 2; // LOCK
    } else {
        packet.command = 3; // UNLOCK (unlocks box and sets color)
    }
    if (registry[devIdx].use_temp_color) {
        packet.r = registry[devIdx].temp_r;
        packet.g = registry[devIdx].temp_g;
        packet.b = registry[devIdx].temp_b;
    } else {
        // For new game modes in standby, show off (0,0,0) instead of idle color
        bool newModeStandby = (currentMode >= MODE_SIMON) &&
                              (roundState == ROUND_IDLE || roundState == ROUND_FINISHED || roundState == ROUND_WAITING);
        if (newModeStandby && !registry[devIdx].locked) {
            packet.r = 0; packet.g = 0; packet.b = 0;
        } else {
            packet.r = registry[devIdx].r;
            packet.g = registry[devIdx].g;
            packet.b = registry[devIdx].b;
        }
    }
    packet.assigned_id = registry[devIdx].box_id;
    
    esp_err_t result = esp_now_send(registry[devIdx].mac, (uint8_t *)&packet, sizeof(packet));
    if (result != ESP_OK) {
        // Handle send error if necessary
    }
}

// ── Shared helpers ────────────────────────────────────────────────────────────

void lockAllActive() {
    for (int i = 0; i < deviceCount; i++) {
        if (registry[i].active) {
            registry[i].locked = true;
            registry[i].temp_r = 0; registry[i].temp_g = 0; registry[i].temp_b = 0;
            registry[i].use_temp_color = true;
            saveDevice(i);
            sendConfigToBox(i);
        }
    }
}

void turnOffAllActive() {
    for (int i = 0; i < deviceCount; i++) {
        if (registry[i].active) {
            registry[i].use_temp_color = true;
            registry[i].temp_r = 0; registry[i].temp_g = 0; registry[i].temp_b = 0;
            sendConfigToBox(i);
        }
    }
}
