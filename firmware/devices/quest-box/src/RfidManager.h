#pragma once
#include <Arduino.h>
#include <Adafruit_PN532.h>
#include <vector>
#include <Preferences.h>
#include "config.h"

struct RfidScanResult {
    bool hasCard;
    bool isAuthorized;
    String uidString;
    String cardLabel;
    uint8_t lockMask;   // Bitmask of which locks this card triggers
};

struct ConfiguredCard {
    String label;
    uint8_t uid[7];
    uint8_t uidLen;
    uint8_t lockMask;   // Bitmask of which locks this card triggers
};

class RfidManager {
public:
    RfidManager();
    bool init();
    RfidScanResult poll(uint16_t timeoutMs = 25);

    bool isOnline() const { return _isOnline; }
    String getLastUid() const;
    String getLastCardLabel() const;
    bool wasLastAuthorized() const;
    uint8_t getLastLockMask() const;

    // Configurable Card API
    const std::vector<ConfiguredCard>& getCards() const { return _cards; }
    size_t getCardCount() const { return _cards.size(); }
    bool addOrUpdateCard(const String& uidStr, const String& label, uint8_t lockMask);
    bool deleteCard(const String& uidStr);
    void resetToDefaults();
    String getCardsJson() const;

    // Static Helpers
    static String formatUid(const uint8_t* uid, uint8_t len);
    static bool parseUid(const String& str, uint8_t* outUid, uint8_t& outLen);

private:
    void loadFromNvs();
    void saveToNvs();

    Adafruit_PN532 _nfc;
    bool _isOnline;
    bool _readerDisabled;
    unsigned long _lastCardReadTime;
    int _irqPrev;
    String _lastUid;
    String _lastCardLabel;
    bool _lastAuthorized;
    uint8_t _lastLockMask;
    unsigned long _lastPollTime;

    std::vector<ConfiguredCard> _cards;
};
