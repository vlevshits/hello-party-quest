#include "main.h"
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_arduino_version.h>
#include <Preferences.h>

ButtonBoxDevice registry[MAX_DEVICES];
int deviceCount = 0;

Preferences preferences;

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
    
    for (int i = 0; i < MAX_DEVICES; i++) {
        registry[i].box_id = 0;
        registry[i].active = false;
        registry[i].locked = false;
        registry[i].r = 0;
        registry[i].g = 128;
        registry[i].b = 255;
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
    loadRegistry();
}

void loop() {
    handleSerialInput();
    
    static unsigned long lastHeartbeat = 0;
    if (millis() - lastHeartbeat > 3000) {
        Serial.println("SYSTEM_MSG:Receiver hub is active and listening...");
        lastHeartbeat = millis();
    }
}

void initWiFi() {
    WiFi.mode(WIFI_STA);
    esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);
    
    uint8_t customMac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
    esp_err_t err = esp_wifi_set_mac(WIFI_IF_STA, customMac);
    if (err == ESP_OK) {
        Serial.println("SYSTEM_MSG:WiFi MAC set to DE:AD:BE:EF:32:01 (Channel 1 locked)");
    } else {
        Serial.printf("SYSTEM_MSG:Failed to set MAC: %d\n", err);
    }
    
    WiFi.disconnect();
}

void initESPNow() {
    if (esp_now_init() != ESP_OK) {
        Serial.println("SYSTEM_MSG:Error initializing ESP-NOW");
        return;
    }
    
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
        if (packet.status == 0) {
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
        Serial.printf("BOX_ID:%d:STATUS:%s\n", assigned_id, statusStr);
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
    if (cmd.startsWith("SET_COLOR:")) {
        // SET_COLOR:<box_id>:<r>,<g>,<b>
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
                if (idx == -1 && deviceCount < MAX_DEVICES) {
                    idx = deviceCount++;
                    registry[idx].box_id = box_id;
                    registry[idx].active = false;
                }
                
                if (idx != -1) {
                    registry[idx].r = r;
                    registry[idx].g = g;
                    registry[idx].b = b;
                    saveDevice(idx);
                    if (registry[idx].active) {
                        sendConfigToBox(idx);
                    }
                    Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", box_id, r, g, b);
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
                Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", box_id);
            }
        }
    } else if (cmd == "LOCK_ALL") {
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = true;
                saveDevice(i);
                sendConfigToBox(i);
                Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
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
                    Serial.printf("BOX_ID:%d:STATUS:LOCKED\n", registry[i].box_id);
                }
            }
        }
    } else if (cmd == "UNLOCK_ALL") {
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                saveDevice(i);
                sendConfigToBox(i);
                Serial.printf("BOX_ID:%d:STATUS:IDLE\n", registry[i].box_id);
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
                Serial.printf("BOX_ID:%d:STATUS:IDLE\n", box_id);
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
                preferences.end();
                
                Serial.printf("BOX_ID:%d:STATUS:UNREGISTERED\n", box_id);
                Serial.printf("SYSTEM_MSG:Unregistered Box ID %d\n", box_id);
            }
        }
    } else if (cmd == "LIST_DEVICES") {
        int reported = 0;
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                const char* statusStr = registry[i].locked ? "LOCKED" : "IDLE";
                Serial.printf("BOX_ID:%d:STATUS:%s\n", registry[i].box_id, statusStr);
                Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", registry[i].box_id, registry[i].r, registry[i].g, registry[i].b);
                reported++;
            }
        }
        if (reported == 0) {
            Serial.println("SYSTEM_MSG:No active devices in registry.");
        }
    } else if (cmd == "RESET_ALL" || cmd == "CLEAR_DEVICES") {
        for (int i = 0; i < deviceCount; i++) {
            if (registry[i].active) {
                Serial.printf("BOX_ID:%d:STATUS:UNREGISTERED\n", registry[i].box_id);
            }
        }
        deviceCount = 0;
        preferences.begin("receiver-hub", false);
        preferences.clear();
        preferences.end();
        Serial.println("SYSTEM_MSG:All devices reset and NVS cleared. Devices will re-register on next ping.");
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
            memset(registry[idx].mac, 0, 6);
        } else {
            Serial.println("SYSTEM_MSG:ERROR - Device registry full, cannot register new box.");
            return 0;
        }
    }

    bool macChanged = (memcmp(registry[idx].mac, mac, 6) != 0);

    memcpy(registry[idx].mac, mac, 6);

    if (!registry[idx].active) {
        registry[idx].active = true;
        saveDevice(idx);
        Serial.printf("BOX_ID:%d:STATUS:%s\n", assigned_id, registry[idx].locked ? "LOCKED" : "IDLE");
        Serial.printf("BOX_ID:%d:COLOR:%d,%d,%d\n", assigned_id, registry[idx].r, registry[idx].g, registry[idx].b);
        Serial.printf("SYSTEM_MSG:[NEW DEVICE] Box ID:%d | MAC:%02X:%02X:%02X:%02X:%02X:%02X | Lock:%s\n",
                      assigned_id,
                      mac[0], mac[1], mac[2], mac[3], mac[4], mac[5],
                      registry[idx].locked ? "YES" : "NO");
    } else if (macChanged) {
        saveDevice(idx);
        Serial.printf("BOX_ID:%d:STATUS:%s\n", assigned_id, registry[idx].locked ? "LOCKED" : "IDLE");
        Serial.printf("SYSTEM_MSG:[MAC UPDATE] Box ID:%d | New MAC:%02X:%02X:%02X:%02X:%02X:%02X\n",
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
    
    esp_now_send(registry[devIdx].mac, (uint8_t *)&packet, sizeof(packet));
}
