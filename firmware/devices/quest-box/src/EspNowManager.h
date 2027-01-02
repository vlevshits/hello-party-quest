#pragma once
#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include "config.h"

class EspNowManager {
public:
    EspNowManager();
    bool init();
    void update();

    bool isInitialized() const { return _initialized; }
    bool isDiscovered() const { return _discovered; }
    bool isOnline() const;

    // Device telemetry getters
    String getMacAddress() const { return _macAddress; }
    String getDeviceName() const { return _deviceName; }
    uint8_t getSenderType() const { return _senderType; }
    uint8_t getState() const { return _state; }
    String getStateName() const { return stateToString(_state); }
    uint16_t getDurationSec() const { return _durationSec; }
    uint16_t getRemainingSec() const { return _remainingSec; }
    bool isWireRealIntact() const { return _wireRealIntact; }
    bool isWireFakeIntact() const { return _wireFakeIntact; }
    uint8_t getLastEventType() const { return _lastEventType; }
    String getLastEventName() const { return eventToString(_lastEventType); }
    unsigned long getLastSeenMs() const;

    // Supported Actions per ESP_NOW_CONTRACT.md
    bool sendDiscover();
    bool sendStart();
    bool sendStop();
    bool sendReset();
    bool sendSetTime(uint16_t durationSec);
    bool sendGetStatus();
    bool sendAsciiCommand(const String& cmd);

    bool sendCommand(MessageType cmd, uint16_t durationSec = 0, DeviceType target = DEV_TOY_BOMB);

    // JSON format for Web API
    String getStatusJson() const;

    // Static Helpers
    static String stateToString(uint8_t state);
    static String eventToString(uint8_t eventType);
    static String formatMac(const uint8_t* mac);

private:
    static EspNowManager* s_instance;

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    static void onDataRecvStatic(const esp_now_recv_info_t *info, const uint8_t *data, int len);
#else
    static void onDataRecvStatic(const uint8_t *mac_addr, const uint8_t *data, int len);
#endif

    void handleReceivedPacket(const uint8_t* mac, const uint8_t* data, int len);

    bool _initialized;
    bool _discovered;
    unsigned long _lastSeen;
    String _macAddress;
    String _deviceName;
    uint8_t _senderType;
    uint8_t _state;
    uint16_t _durationSec;
    uint16_t _remainingSec;
    bool _wireRealIntact;
    bool _wireFakeIntact;
    uint8_t _lastEventType;

    uint8_t _broadcastAddress[6];
};
