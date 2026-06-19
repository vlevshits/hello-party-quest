#include "main.h"
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_arduino_version.h>

ButtonBoxDevice registry[MAX_DEVICES];
int deviceCount = 0;

void setup() {
    Serial.begin(SERIAL_BAUD);
    while (!Serial) {
        delay(10);
    }
    
    initWiFi();
    initESPNow();
    
    // Pre-populate some empty slots in registry
    for (int i = 0; i < MAX_DEVICES; i++) {
        registry[i].box_id = 0;
        registry[i].active = false;
        registry[i].locked = false;
        registry[i].r = 0;
        registry[i].g = 0;
        registry[i].b = 0;
    }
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
    esp_now_register_send_cb(onDataSent);
    
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_recv_cb(onDataRecv);
#endif

    Serial.println("SYSTEM_MSG:ESP-NOW Initialized Successfully");
}

void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
    // Optional diagnostics
}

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
    registerDevice(packet.box_id, mac_addr);
    
    int idx = findDeviceIndex(packet.box_id);
    if (idx != -1) {
        // Emit Status back to host app
        bool isLocked = registry[idx].locked;
        Serial.printf("BOX_ID:%d:STATUS:%s\n", packet.box_id, isLocked ? "LOCKED" : "PRESSED");
        
        // Respond to the Button Box immediately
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
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
            }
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

void registerDevice(uint8_t box_id, const uint8_t *mac) {
    int idx = findDeviceIndex(box_id);
    if (idx == -1) {
        if (deviceCount < MAX_DEVICES) {
            idx = deviceCount++;
            registry[idx].box_id = box_id;
        } else {
            return; // Registry full
        }
    }
    
    // Update MAC and active state
    memcpy(registry[idx].mac, mac, 6);
    if (!registry[idx].active) {
        registry[idx].active = true;
        Serial.printf("SYSTEM_MSG:Registered Box %d at MAC %02X:%02X:%02X:%02X:%02X:%02X\n", 
                      box_id, mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    }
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
        packet.command = 4; // CONFIRM_SUCCESS (sends default or assigned color)
    }
    packet.r = registry[devIdx].r;
    packet.g = registry[devIdx].g;
    packet.b = registry[devIdx].b;
    
    esp_err_t result = esp_now_send(registry[devIdx].mac, (uint8_t *)&packet, sizeof(packet));
    if (result != ESP_OK) {
        // Handle send error if necessary
    }
}
