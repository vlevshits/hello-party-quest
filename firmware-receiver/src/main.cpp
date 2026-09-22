#include "main.h"
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_arduino_version.h>
#include <Preferences.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

#define SERVICE_UUID           "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_RX "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_TX "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

ButtonBoxDevice registry[MAX_DEVICES];
int deviceCount = 0;

Preferences preferences;

// BLE Globals
BLEServer *pServer = NULL;
BLECharacteristic *pTxCharacteristic = NULL;
bool deviceConnected = false;
bool oldDeviceConnected = false;

void broadcastOutput(const String& msg) {
    Serial.println(msg);
    if (deviceConnected && pTxCharacteristic != NULL) {
        String notification = msg + "\n";
        pTxCharacteristic->setValue((uint8_t*)notification.c_str(), notification.length());
        pTxCharacteristic->notify();
        delay(10);
    }
}

void broadcastPrintf(const char *format, ...) {
    char buf[256];
    va_list args;
    va_start(args, format);
    vsnprintf(buf, sizeof(buf), format, args);
    va_end(args);
    String str(buf);
    if (str.endsWith("\n")) {
        str.trim();
    }
    broadcastOutput(str);
}

class MyServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
        deviceConnected = true;
        BLEDevice::stopAdvertising();
    };

    void onDisconnect(BLEServer* pServer) {
        deviceConnected = false;
    }
};

class MyRxCallbacks: public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *pCharacteristic) {
        String rxValue = pCharacteristic->getValue();
        if (rxValue.length() > 0) {
            String inputBuffer = "";
            for (size_t i = 0; i < rxValue.length(); i++) {
                char c = rxValue[i];
                if (c == '\n') {
                    if (inputBuffer.length() > 0) {
                        processCommand(inputBuffer);
                        inputBuffer = "";
                    }
                } else if (c != '\r') {
                    inputBuffer += c;
                }
            }
            if (inputBuffer.length() > 0) {
                processCommand(inputBuffer);
            }
        }
    }
};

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
    
    String keyAnim = "anim_" + String(box_id);
    preferences.putUChar(keyAnim.c_str(), registry[idx].anim_mode);
    
    preferences.end();
}

uint8_t parseAnimMode(String val) {
    val.trim();
    val.toUpperCase();
    if (val == "STILL" || val == "1") return ANIM_STILL;
    if (val == "CIRCLE" || val == "2") return ANIM_CIRCLE;
    if (val == "RAINBOW" || val == "3") return ANIM_RAINBOW;
    if (val == "SPARKLE" || val == "4") return ANIM_SPARKLE;
    if (val == "PULSE" || val == "5") return ANIM_PULSE;
    return ANIM_BREATHING; // 0
}

const char* getAnimName(uint8_t mode) {
    switch (mode) {
        case ANIM_STILL: return "STILL";
        case ANIM_CIRCLE: return "CIRCLE";
        case ANIM_RAINBOW: return "RAINBOW";
        case ANIM_SPARKLE: return "SPARKLE";
        case ANIM_PULSE: return "PULSE";
        default: return "BREATHING";
    }
}

// Backup structure for PAUSE_ALL / PROBE
struct DeviceBackupState {
    bool valid;
    bool locked;
    uint8_t r, g, b;
    uint8_t anim_mode;
};
DeviceBackupState backupStates[MAX_DEVICES];
bool isPaused = false;
bool isProbing = false;

void saveBackupStates() {
    for (int i = 0; i < deviceCount; i++) {
        backupStates[i].valid = registry[i].active;
        backupStates[i].locked = registry[i].locked;
        backupStates[i].r = registry[i].r;
        backupStates[i].g = registry[i].g;
        backupStates[i].b = registry[i].b;
        backupStates[i].anim_mode = registry[i].anim_mode;
    }
}

void restoreBackupStates() {
    for (int i = 0; i < deviceCount; i++) {
        if (backupStates[i].valid && registry[i].active) {
            registry[i].locked = backupStates[i].locked;
            registry[i].r = backupStates[i].r;
            registry[i].g = backupStates[i].g;
            registry[i].b = backupStates[i].b;
            registry[i].anim_mode = backupStates[i].anim_mode;
            sendConfigToBox(i);
            broadcastPrintf("BOX_ID:%d:STATUS:%s", registry[i].box_id, registry[i].locked ? "LOCKED" : "IDLE");
            broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
            broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(registry[i].anim_mode));
        }
    }
}

void loadRegistry() {
    preferences.begin("receiver-hub", false);
    deviceCount = 0;
    
    for (int i = 0; i < MAX_DEVICES; i++) {
        registry[i].box_id = 0;
        registry[i].active = false;
        registry[i].locked = false;
        registry[i].r = 0;
        registry[i].g = 128;
        registry[i].b = 255;
        registry[i].anim_mode = 0;
        registry[i].lastSeenMs = 0;
        memset(registry[i].mac, 0, 6);
    }
    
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

                String keyAnim = "anim_" + String(box_id);
                registry[idx].anim_mode = preferences.getUChar(keyAnim.c_str(), 0);
                
                broadcastPrintf("SYSTEM_MSG:Loaded Box %d from NVS (MAC %02X:%02X:%02X:%02X:%02X:%02X, Color R:%d G:%d B:%d, Anim:%s, Locked:%s)",
                              box_id,
                              registry[idx].mac[0], registry[idx].mac[1], registry[idx].mac[2],
                              registry[idx].mac[3], registry[idx].mac[4], registry[idx].mac[5],
                              registry[idx].r, registry[idx].g, registry[idx].b,
                              getAnimName(registry[idx].anim_mode),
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
    initBLE();
    loadRegistry();
}

void loop() {
    handleSerialInput();
    
    if (!deviceConnected && oldDeviceConnected) {
        delay(500);
        pServer->startAdvertising();
        oldDeviceConnected = deviceConnected;
    }
    if (deviceConnected && !oldDeviceConnected) {
        oldDeviceConnected = deviceConnected;
    }

    static unsigned long lastHeartbeat = 0;
    if (millis() - lastHeartbeat > 3000) {
        broadcastOutput("SYSTEM_MSG:Receiver hub is active and listening...");
        lastHeartbeat = millis();
    }
}

void initWiFi() {
    WiFi.mode(WIFI_STA);
    esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);
    
    uint8_t customMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
    esp_err_t err = esp_wifi_set_mac(WIFI_IF_STA, customMac);
    if (err == ESP_OK) {
        broadcastOutput("SYSTEM_MSG:WiFi MAC set to DE:AD:BE:EF:32:01 (Channel 1 locked)");
    } else {
        broadcastPrintf("SYSTEM_MSG:Failed to set MAC: %d", err);
    }
    
    WiFi.disconnect();
}

void initESPNow() {
    if (esp_now_init() != ESP_OK) {
        broadcastOutput("SYSTEM_MSG:Error initializing ESP-NOW");
        return;
    }
    
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
#endif

    broadcastOutput("SYSTEM_MSG:ESP-NOW Initialized Successfully");
}

void initBLE() {
    BLEDevice::init("QuestHub-Receiver");
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new MyServerCallbacks());

    BLEService *pService = pServer->createService(SERVICE_UUID);

    pTxCharacteristic = pService->createCharacteristic(
        CHARACTERISTIC_UUID_TX,
        BLECharacteristic::PROPERTY_NOTIFY
    );
    pTxCharacteristic->addDescriptor(new BLE2902());

    BLECharacteristic *pRxCharacteristic = pService->createCharacteristic(
        CHARACTERISTIC_UUID_RX,
        BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
    );
    pRxCharacteristic->setCallbacks(new MyRxCallbacks());

    pService->start();

    BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06);
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();

    broadcastOutput("SYSTEM_MSG:BLE Initialized. Advertising as 'QuestHub-Receiver'");
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status) {
}
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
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
    
    uint8_t assigned_id = registerDevice(packet.box_id, mac_addr);
    
    int idx = findDeviceIndex(assigned_id);
    if (idx != -1) {
        uint32_t now = millis();
        bool isNewConnection = (registry[idx].lastSeenMs == 0) || (now - registry[idx].lastSeenMs > 8000);
        registry[idx].lastSeenMs = now;

        if (packet.status == 0) {
            if (isNewConnection) {
                broadcastPrintf("BOX_ID:%d:STATUS:%s", assigned_id, registry[idx].locked ? "LOCKED" : "IDLE");
                broadcastPrintf("BOX_ID:%d:CONNECTED", assigned_id);
                broadcastPrintf("SYSTEM_MSG:[CONNECTED] Box ID:%d online", assigned_id);
            }
            sendConfigToBox(idx);
            return;
        }

        bool isLocked = registry[idx].locked;
        const char* statusStr = "IDLE";
        if (packet.status == 1) {
            statusStr = "PRESSED";
        } else if (packet.status == 2 || isLocked) {
            statusStr = "LOCKED";
        }
        broadcastPrintf("BOX_ID:%d:STATUS:%s", assigned_id, statusStr);
        sendConfigToBox(idx);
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
    if (cmd.startsWith("CONFIG_BOX:")) {
        // CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 != -1 && c2 != -1 && c3 != -1) {
            int box_id = cmd.substring(c1 + 1, c2).toInt();
            String rgbStr = cmd.substring(c2 + 1, c3);
            String rem = cmd.substring(c3 + 1);
            int c4 = rem.indexOf(':');
            String animStr = (c4 != -1) ? rem.substring(0, c4) : rem;
            String lockStr = (c4 != -1) ? rem.substring(c4 + 1) : "";

            int comma1 = rgbStr.indexOf(',');
            int comma2 = rgbStr.indexOf(',', comma1 + 1);
            if (comma1 != -1 && comma2 != -1) {
                uint8_t r = rgbStr.substring(0, comma1).toInt();
                uint8_t g = rgbStr.substring(comma1 + 1, comma2).toInt();
                uint8_t b = rgbStr.substring(comma2 + 1).toInt();
                uint8_t anim = parseAnimMode(animStr);

                int idx = findDeviceIndex(box_id);
                if (idx == -1 && deviceCount < MAX_DEVICES) {
                    idx = deviceCount++;
                    registry[idx].box_id = box_id;
                    registry[idx].active = false;
                }
                if (idx != -1) {
                    registry[idx].r = r;
                    registry[idx].g = g;
                    registry[idx].b = b;
                    registry[idx].anim_mode = anim;
                    if (lockStr.length() > 0) {
                        lockStr.toUpperCase();
                        registry[idx].locked = (lockStr == "1" || lockStr == "LOCK" || lockStr == "LOCKED" || lockStr == "TRUE");
                    }
                    saveDevice(idx);
                    if (registry[idx].active) {
                        sendConfigToBox(idx);
                    }
                    broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", box_id, r, g, b);
                    broadcastPrintf("BOX_ID:%d:ANIM:%s", box_id, getAnimName(anim));
                    broadcastPrintf("BOX_ID:%d:STATUS:%s", box_id, registry[idx].locked ? "LOCKED" : "IDLE");
                }
            }
        }
    } else if (cmd.startsWith("CONFIG_ALL:")) {
        // CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            String rgbStr = cmd.substring(c1 + 1, c2);
            String rem = cmd.substring(c2 + 1);
            int c3 = rem.indexOf(':');
            String animStr = (c3 != -1) ? rem.substring(0, c3) : rem;
            String lockStr = (c3 != -1) ? rem.substring(c3 + 1) : "";

            int comma1 = rgbStr.indexOf(',');
            int comma2 = rgbStr.indexOf(',', comma1 + 1);
            if (comma1 != -1 && comma2 != -1) {
                uint8_t r = rgbStr.substring(0, comma1).toInt();
                uint8_t g = rgbStr.substring(comma1 + 1, comma2).toInt();
                uint8_t b = rgbStr.substring(comma2 + 1).toInt();
                uint8_t anim = parseAnimMode(animStr);
                bool hasLock = (lockStr.length() > 0);
                lockStr.toUpperCase();
                bool shouldLock = (lockStr == "1" || lockStr == "LOCK" || lockStr == "LOCKED" || lockStr == "TRUE");

                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active) {
                        registry[i].r = r;
                        registry[i].g = g;
                        registry[i].b = b;
                        registry[i].anim_mode = anim;
                        if (hasLock) {
                            registry[i].locked = shouldLock;
                        }
                        saveDevice(i);
                        sendConfigToBox(i);
                        broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, r, g, b);
                        broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(anim));
                        broadcastPrintf("BOX_ID:%d:STATUS:%s", registry[i].box_id, registry[i].locked ? "LOCKED" : "IDLE");
                    }
                }
            }
        }
    } else if (cmd.startsWith("SET_ANIM:")) {
        // SET_ANIM:<box_id>:<anim>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            int box_id = cmd.substring(c1 + 1, c2).toInt();
            String animStr = cmd.substring(c2 + 1);
            uint8_t anim = parseAnimMode(animStr);
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].anim_mode = anim;
                saveDevice(idx);
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("BOX_ID:%d:ANIM:%s", box_id, getAnimName(anim));
            }
        }
    } else if (cmd.startsWith("SET_ANIM_ALL:")) {
        // SET_ANIM_ALL:<anim>
        int c1 = cmd.indexOf(':');
        String animStr = cmd.substring(c1 + 1);
        uint8_t anim = parseAnimMode(animStr);
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].anim_mode = anim;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(anim));
            }
        }
    } else if (cmd == "PAUSE_ALL") {
        if (!isPaused && !isProbing) {
            saveBackupStates();
            isPaused = true;
        }
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = true;
                registry[i].r = 60;
                registry[i].g = 45;
                registry[i].b = 10; // Calm standby amber
                registry[i].anim_mode = ANIM_STILL;
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:LOCKED", registry[i].box_id);
            }
        }
        broadcastOutput("SYSTEM_MSG:PAUSE_ALL_ACTIVE");
    } else if (cmd == "RESUME_ALL") {
        if (isPaused) {
            restoreBackupStates();
            isPaused = false;
            broadcastOutput("SYSTEM_MSG:RESUME_ALL_COMPLETE");
        } else {
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%d:STATUS:IDLE", registry[i].box_id);
                }
            }
            broadcastOutput("SYSTEM_MSG:RESUME_ALL_COMPLETE");
        }
    } else if (cmd.startsWith("STAGE_READY")) {
        // STAGE_READY[:<r>,<g>,<b>]
        uint8_t r = 255, g = 0, b = 0;
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            String rgb = cmd.substring(colon + 1);
            int comma1 = rgb.indexOf(',');
            int comma2 = rgb.indexOf(',', comma1 + 1);
            if (comma1 != -1 && comma2 != -1) {
                r = rgb.substring(0, comma1).toInt();
                g = rgb.substring(comma1 + 1, comma2).toInt();
                b = rgb.substring(comma2 + 1).toInt();
            }
        }
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                registry[i].r = r;
                registry[i].g = g;
                registry[i].b = b;
                registry[i].anim_mode = ANIM_PULSE;
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:IDLE", registry[i].box_id);
                broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, r, g, b);
                broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(ANIM_PULSE));
            }
        }
        broadcastOutput("SYSTEM_MSG:STAGE_READY_ACTIVE");
    } else if (cmd.startsWith("STAGE_GO")) {
        // STAGE_GO[:<r>,<g>,<b>]
        uint8_t r = 0, g = 255, b = 0;
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            String rgb = cmd.substring(colon + 1);
            int comma1 = rgb.indexOf(',');
            int comma2 = rgb.indexOf(',', comma1 + 1);
            if (comma1 != -1 && comma2 != -1) {
                r = rgb.substring(0, comma1).toInt();
                g = rgb.substring(comma1 + 1, comma2).toInt();
                b = rgb.substring(comma2 + 1).toInt();
            }
        }
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                registry[i].r = r;
                registry[i].g = g;
                registry[i].b = b;
                registry[i].anim_mode = ANIM_CIRCLE;
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:IDLE", registry[i].box_id);
                broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, r, g, b);
                broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(ANIM_CIRCLE));
            }
        }
        broadcastOutput("SYSTEM_MSG:STAGE_GO_ACTIVE");
    } else if (cmd == "RESTORE_STANDBY") {
        isPaused = false;
        isProbing = false;
        preferences.begin("receiver-hub", true);
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                uint8_t box_id = registry[i].box_id;
                String keyR = "r_" + String(box_id);
                String keyG = "g_" + String(box_id);
                String keyB = "b_" + String(box_id);
                String keyAnim = "anim_" + String(box_id);
                registry[i].r = preferences.getUChar(keyR.c_str(), 0);
                registry[i].g = preferences.getUChar(keyG.c_str(), 128);
                registry[i].b = preferences.getUChar(keyB.c_str(), 255);
                registry[i].anim_mode = preferences.getUChar(keyAnim.c_str(), 0);
                registry[i].locked = false;
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:IDLE", box_id);
                broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", box_id, registry[i].r, registry[i].g, registry[i].b);
                broadcastPrintf("BOX_ID:%d:ANIM:%s", box_id, getAnimName(registry[i].anim_mode));
            }
        }
        preferences.end();
        broadcastOutput("SYSTEM_MSG:STANDBY_RESTORED");
    } else if (cmd.startsWith("HIGHLIGHT_WINNER:")) {
        // HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int winner_id = (c2 != -1) ? cmd.substring(c1 + 1, c2).toInt() : cmd.substring(c1 + 1).toInt();
        uint8_t winR = 0, winG = 255, winB = 0;
        if (c2 != -1) {
            String rgb = cmd.substring(c2 + 1);
            int comma1 = rgb.indexOf(',');
            int comma2 = rgb.indexOf(',', comma1 + 1);
            if (comma1 != -1 && comma2 != -1) {
                winR = rgb.substring(0, comma1).toInt();
                winG = rgb.substring(comma1 + 1, comma2).toInt();
                winB = rgb.substring(comma2 + 1).toInt();
            }
        }
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                if (registry[i].box_id == winner_id) {
                    registry[i].locked = false;
                    registry[i].r = winR;
                    registry[i].g = winG;
                    registry[i].b = winB;
                    registry[i].anim_mode = ANIM_PULSE;
                } else {
                    registry[i].locked = true;
                    registry[i].r = 50;
                    registry[i].g = 0;
                    registry[i].b = 0; // dim red
                    registry[i].anim_mode = ANIM_STILL;
                }
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:%s", registry[i].box_id, registry[i].locked ? "LOCKED" : "IDLE");
                broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(registry[i].anim_mode));
            }
        }
        broadcastPrintf("SYSTEM_MSG:WINNER_HIGHLIGHTED:%d", winner_id);
    } else if (cmd.startsWith("SOLO_ACTIVE:")) {
        // SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<anim>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 != -1 && c2 != -1 && c3 != -1) {
            int active_id = cmd.substring(c1 + 1, c2).toInt();
            String rgbStr = cmd.substring(c2 + 1, c3);
            String animStr = cmd.substring(c3 + 1);
            int comma1 = rgbStr.indexOf(',');
            int comma2 = rgbStr.indexOf(',', comma1 + 1);
            if (comma1 != -1 && comma2 != -1) {
                uint8_t r = rgbStr.substring(0, comma1).toInt();
                uint8_t g = rgbStr.substring(comma1 + 1, comma2).toInt();
                uint8_t b = rgbStr.substring(comma2 + 1).toInt();
                uint8_t anim = parseAnimMode(animStr);

                for (int i = 0; i < deviceCount; i++) {
                    if (registry[i].active) {
                        if (registry[i].box_id == active_id) {
                            registry[i].locked = false;
                            registry[i].r = r;
                            registry[i].g = g;
                            registry[i].b = b;
                            registry[i].anim_mode = anim;
                        } else {
                            registry[i].locked = true;
                            registry[i].r = 0;
                            registry[i].g = 0;
                            registry[i].b = 0;
                            registry[i].anim_mode = ANIM_STILL;
                        }
                        sendConfigToBox(i);
                        broadcastPrintf("BOX_ID:%d:STATUS:%s", registry[i].box_id, registry[i].locked ? "LOCKED" : "IDLE");
                        broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                        broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(registry[i].anim_mode));
                    }
                }
                broadcastPrintf("SYSTEM_MSG:SOLO_ACTIVE:%d", active_id);
            }
        }
    } else if (cmd.startsWith("PROBE:")) {
        // PROBE:<box_id>
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            int probe_id = cmd.substring(colon + 1).toInt();
            if (!isProbing && !isPaused) {
                saveBackupStates();
                isProbing = true;
            }
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active) {
                    if (registry[i].box_id == probe_id) {
                        registry[i].locked = false;
                        registry[i].r = 255;
                        registry[i].g = 255;
                        registry[i].b = 255; // Pure brilliant white strobe orbit
                        registry[i].anim_mode = ANIM_CIRCLE;
                    } else {
                        registry[i].locked = true;
                        registry[i].r = 0;
                        registry[i].g = 0;
                        registry[i].b = 0;
                        registry[i].anim_mode = ANIM_STILL;
                    }
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%d:STATUS:%s", registry[i].box_id, registry[i].locked ? "LOCKED" : "IDLE");
                    broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                    broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(registry[i].anim_mode));
                }
            }
            broadcastPrintf("SYSTEM_MSG:PROBE_ACTIVE:%d", probe_id);
        }
    } else if (cmd == "UNPROBE") {
        if (isProbing) {
            restoreBackupStates();
            isProbing = false;
            broadcastOutput("SYSTEM_MSG:PROBE_RESTORED");
        }
    } else if (cmd.startsWith("SET_COLOR:")) {
        // SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]
        int firstColon = cmd.indexOf(':');
        int secondColon = cmd.indexOf(':', firstColon + 1);
        if (firstColon != -1 && secondColon != -1) {
            int box_id = cmd.substring(firstColon + 1, secondColon).toInt();
            String rem = cmd.substring(secondColon + 1);
            int thirdColon = rem.indexOf(':');
            String rgbStr = (thirdColon != -1) ? rem.substring(0, thirdColon) : rem;
            String animStr = (thirdColon != -1) ? rem.substring(thirdColon + 1) : "";

            int firstComma = rgbStr.indexOf(',');
            int secondComma = rgbStr.indexOf(',', firstComma + 1);
            if (firstComma != -1 && secondComma != -1) {
                uint8_t r = rgbStr.substring(0, firstComma).toInt();
                uint8_t g = rgbStr.substring(firstComma + 1, secondComma).toInt();
                uint8_t b = rgbStr.substring(secondComma + 1).toInt();
                
                int idx = findDeviceIndex(box_id);
                if (idx == -1 && deviceCount < MAX_DEVICES) {
                    idx = deviceCount++;
                    registry[idx].box_id = box_id;
                    registry[idx].active = false;
                }
                
                if (idx != -1) {
                    registry[idx].r = r;
                    registry[idx].g = g;
                    registry[idx].b = b;
                    if (animStr.length() > 0) {
                        registry[idx].anim_mode = parseAnimMode(animStr);
                    }
                    saveDevice(idx);
                    if (registry[idx].active) {
                        sendConfigToBox(idx);
                    }
                    broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", box_id, r, g, b);
                    broadcastPrintf("BOX_ID:%d:ANIM:%s", box_id, getAnimName(registry[idx].anim_mode));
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
                broadcastPrintf("BOX_ID:%d:STATUS:LOCKED", box_id);
            }
        }
    } else if (cmd == "LOCK_ALL") {
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = true;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:LOCKED", registry[i].box_id);
            }
        }
    } else if (cmd.startsWith("LOCK_OTHERS:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            int exceptBoxId = cmd.substring(colon + 1).toInt();
            for (int i = 0; i < deviceCount; i++) {
                if (registry[i].active && registry[i].box_id != exceptBoxId) {
                    registry[i].locked = true;
                    saveDevice(i);
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%d:STATUS:LOCKED", registry[i].box_id);
                }
            }
        }
    } else if (cmd == "UNLOCK_ALL") {
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%d:STATUS:IDLE", registry[i].box_id);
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
                broadcastPrintf("BOX_ID:%d:STATUS:IDLE", box_id);
            }
        }
    } else if (cmd.startsWith("UNREGISTER:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            int box_id = cmd.substring(colon + 1).toInt();
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].active = false;
                memset(registry[idx].mac, 0, 6);
                
                preferences.begin("receiver-hub", false);
                String keyActive = "act_" + String(box_id);
                preferences.remove(keyActive.c_str());
                String keyMac = "mac_" + String(box_id);
                preferences.remove(keyMac.c_str());
                String keyAnim = "anim_" + String(box_id);
                preferences.remove(keyAnim.c_str());
                preferences.end();
                
                broadcastPrintf("BOX_ID:%d:STATUS:UNREGISTERED", box_id);
                broadcastPrintf("SYSTEM_MSG:Unregistered Box ID %d", box_id);
            }
        }
    } else if (cmd == "LIST_DEVICES") {
        int reported = 0;
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                const char* statusStr = registry[i].locked ? "LOCKED" : "IDLE";
                broadcastPrintf("BOX_ID:%d:STATUS:%s", registry[i].box_id, statusStr);
                broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                broadcastPrintf("BOX_ID:%d:ANIM:%s", registry[i].box_id, getAnimName(registry[i].anim_mode));
                reported++;
            }
        }
        if (reported == 0) {
            broadcastOutput("SYSTEM_MSG:No active devices in registry.");
        }
    } else if (cmd == "RESET_ALL" || cmd == "CLEAR_DEVICES") {
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                broadcastPrintf("BOX_ID:%d:STATUS:UNREGISTERED", registry[i].box_id);
            }
        }
        deviceCount = 0;
        preferences.begin("receiver-hub", false);
        preferences.clear();
        preferences.end();
        broadcastOutput("SYSTEM_MSG:All devices reset and NVS cleared. Devices will re-register on next ping.");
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
    int idx = findDeviceByMac(mac);
    if (idx != -1) {
        registry[idx].active = true;
        return registry[idx].box_id;
    }

    uint8_t assigned_id = client_box_id;
    if (findDeviceIndex(assigned_id) != -1) {
        assigned_id = 0;
        while (findDeviceIndex(assigned_id) != -1) {
            assigned_id++;
        }
    }

    idx = findDeviceIndex(assigned_id);
    if (idx == -1) {
        if (deviceCount < MAX_DEVICES) {
            idx = deviceCount++;
            registry[idx].box_id = assigned_id;
            registry[idx].active = false;
            registry[idx].locked = false;
            registry[idx].anim_mode = 0;
            memset(registry[idx].mac, 0, 6);
        } else {
            broadcastOutput("SYSTEM_MSG:ERROR - Device registry full, cannot register new box.");
            return 0;
        }
    }

    bool macChanged = (memcmp(registry[idx].mac, mac, 6) != 0);

    memcpy(registry[idx].mac, mac, 6);

    if (!registry[idx].active) {
        registry[idx].active = true;
        saveDevice(idx);
        broadcastPrintf("BOX_ID:%d:STATUS:%s", assigned_id, registry[idx].locked ? "LOCKED" : "IDLE");
        broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", assigned_id, registry[idx].r, registry[idx].g, registry[idx].b);
        broadcastPrintf("BOX_ID:%d:ANIM:%s", assigned_id, getAnimName(registry[idx].anim_mode));
        broadcastPrintf("SYSTEM_MSG:[NEW DEVICE] Box ID:%d | MAC:%02X:%02X:%02X:%02X:%02X:%02X | Lock:%s",
                      assigned_id,
                      mac[0], mac[1], mac[2], mac[3], mac[4], mac[5],
                      registry[idx].locked ? "YES" : "NO");
    } else if (macChanged) {
        saveDevice(idx);
        broadcastPrintf("BOX_ID:%d:STATUS:%s", assigned_id, registry[idx].locked ? "LOCKED" : "IDLE");
        broadcastPrintf("BOX_ID:%d:COLOR:%d,%d,%d", assigned_id, registry[idx].r, registry[idx].g, registry[idx].b);
        broadcastPrintf("BOX_ID:%d:ANIM:%s", assigned_id, getAnimName(registry[idx].anim_mode));
        broadcastPrintf("SYSTEM_MSG:[MAC UPDATE] Box ID:%d | New MAC:%02X:%02X:%02X:%02X:%02X:%02X",
                      assigned_id,
                      mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    }

    return assigned_id;
}

void sendConfigToBox(int devIdx) {
    if (devIdx < 0 || devIdx >= deviceCount || !registry[devIdx].active) {
        return;
    }
    
    esp_now_peer_info_t peerInfo;
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, registry[devIdx].mac, 6);
    peerInfo.channel = 0;
    peerInfo.encrypt = false;
    
    if (!esp_now_is_peer_exist(registry[devIdx].mac)) {
        esp_now_add_peer(&peerInfo);
    }
    
    receiver_packet_t packet;
    if (registry[devIdx].locked) {
        packet.command = 2; // LOCK
    } else {
        packet.command = 3; // UNLOCK
    }
    packet.r = registry[devIdx].r;
    packet.g = registry[devIdx].g;
    packet.b = registry[devIdx].b;
    packet.assigned_id = registry[devIdx].box_id;
    packet.anim_mode = registry[devIdx].anim_mode;
    
    esp_now_send(registry[devIdx].mac, (uint8_t *)&packet, sizeof(packet));
}
