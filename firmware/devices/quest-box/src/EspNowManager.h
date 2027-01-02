#pragma once
#include <Arduino.h>
#include <quest_node.h>
#include "config.h"
#include "RelayManager.h"
#include "MotorManager.h"
#include "LedManager.h"
#include "RfidManager.h"

class EspNowManager {
public:
    EspNowManager(RelayManager& relay, MotorManager& motor, LedManager& led, RfidManager& rfid);
    bool init();
    void update();

    bool isConnected() const { return _node.isConnected(); }
    bool isRfidAutoUnlockEnabled() const { return _rfidAutoUnlock; }
    bool isOtaRequested() const { return _otaRequested; }
    void clearOtaRequested() { _otaRequested = false; }
    uint8_t getDeviceId() const { return _node.deviceId(); }
    void clearPairing() { _node.clearPairing(); }

    void sendStatusState();
    void sendCardList();
    void sendRfidScanEvent(const RfidScanResult& scan, const uint8_t* uid, uint8_t uidLen);

private:
    static EspNowManager* s_instance;
    static void onConnectedStatic(uint8_t deviceId, uint8_t channel);
    static void onDisconnectedStatic();
    static void onDeviceCommandStatic(const uint8_t* payload, uint8_t len, uint8_t flags);
    static void onIdentifyStatic();
    static void onEnterOtaStatic();

    void handleDeviceCommand(const uint8_t* payload, uint8_t len);
    void buildStatePayload(QuestBoxStatePayload& out) const;

    RelayManager& _relay;
    MotorManager& _motor;
    LedManager& _led;
    RfidManager& _rfid;
    QuestNode _node;

    bool _rfidAutoUnlock = true;
    bool _otaRequested = false;
    uint8_t _solidR = 0;
    uint8_t _solidG = 128;
    uint8_t _solidB = 255;
    unsigned long _lastStateMs = 0;
    uint8_t _lastEnergizedMask = 0;
    bool _lastMoving = false;
};
