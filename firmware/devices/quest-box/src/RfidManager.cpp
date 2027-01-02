#include "RfidManager.h"

#pragma pack(push, 1)
struct StoredCardRecord {
    char label[32];
    uint8_t uid[7];
    uint8_t uidLen;
    uint8_t lockMask;
};
#pragma pack(pop)

RfidManager::RfidManager()
    : _nfc(PN532_IRQ_PIN, PN532_RESET_PIN),
      _isOnline(false),
      _readerDisabled(false),
      _lastCardReadTime(0),
      _irqPrev(HIGH),
      _lastUid("None"),
      _lastCardLabel("None"),
      _lastAuthorized(false),
      _lastLockMask(0),
      _lastPollTime(0) {}

String RfidManager::formatUid(const uint8_t* uid, uint8_t len) {
    if (!uid || len == 0) return "None";
    String res = "";
    for (uint8_t i = 0; i < len; i++) {
        char buf[4];
        sprintf(buf, "%02X", uid[i]);
        if (i > 0) res += " ";
        res += buf;
    }
    return res;
}

bool RfidManager::parseUid(const String& str, uint8_t* outUid, uint8_t& outLen) {
    if (!outUid) return false;

    // Extract all hex chars
    String hex = "";
    for (size_t i = 0; i < str.length(); i++) {
        char c = str.charAt(i);
        if ((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
            hex += c;
        }
    }

    if (hex.length() == 0 || (hex.length() % 2 != 0) || hex.length() > 14) {
        return false;
    }

    outLen = hex.length() / 2;
    for (uint8_t i = 0; i < outLen; i++) {
        char byteChars[3] = { hex.charAt(i * 2), hex.charAt(i * 2 + 1), '\0' };
        outUid[i] = (uint8_t)strtol(byteChars, nullptr, 16);
    }
    return true;
}

void RfidManager::loadFromNvs() {
    _cards.clear();
    Preferences prefs;
    if (prefs.begin("rfid_cards", true)) { // Read-only
        bool valid = prefs.getBool("valid", false);
        if (valid) {
            uint32_t count = prefs.getUInt("count", 0);
            if (count > 0 && count <= 64) {
                std::vector<StoredCardRecord> records(count);
                size_t readBytes = prefs.getBytes("data", records.data(), count * sizeof(StoredCardRecord));
                if (readBytes == count * sizeof(StoredCardRecord)) {
                    for (uint32_t i = 0; i < count; i++) {
                        ConfiguredCard card;
                        card.label = String(records[i].label);
                        card.uidLen = records[i].uidLen;
                        memcpy(card.uid, records[i].uid, 7);
                        card.lockMask = records[i].lockMask;
                        _cards.push_back(card);
                    }
                }
            }
            prefs.end();
            Serial.printf("[RfidManager] Loaded %u cards from NVS storage.\n", (unsigned int)_cards.size());
            return;
        }
        prefs.end();
    }

    // Fallback: only seed defaults if NUM_AUTHORIZED_CARDS > 0
    if (NUM_AUTHORIZED_CARDS > 0) {
        Serial.println(F("[RfidManager] Seeding factory default cards..."));
        resetToDefaults();
    } else {
        Serial.println(F("[RfidManager] Starting with 0 cards. Ready for user registration."));
        saveToNvs();
    }
}

void RfidManager::saveToNvs() {
    std::vector<StoredCardRecord> records;
    records.reserve(_cards.size());
    for (const auto& card : _cards) {
        StoredCardRecord rec;
        memset(&rec, 0, sizeof(rec));
        strncpy(rec.label, card.label.c_str(), sizeof(rec.label) - 1);
        memcpy(rec.uid, card.uid, card.uidLen);
        rec.uidLen = card.uidLen;
        rec.lockMask = card.lockMask;
        records.push_back(rec);
    }

    Preferences prefs;
    if (prefs.begin("rfid_cards", false)) { // Read-write
        prefs.putUInt("count", records.size());
        if (!records.empty()) {
            prefs.putBytes("data", records.data(), records.size() * sizeof(StoredCardRecord));
        } else {
            prefs.remove("data");
        }
        prefs.putBool("valid", true);
        prefs.end();
        Serial.printf("[RfidManager] Saved %u cards to NVS storage.\n", (unsigned int)_cards.size());
    } else {
        Serial.println(F("[RfidManager] ERROR: Failed to open Preferences in write mode!"));
    }
}

void RfidManager::resetToDefaults() {
    _cards.clear();
    for (size_t i = 0; i < NUM_AUTHORIZED_CARDS; i++) {
        ConfiguredCard card;
        card.label = AUTHORIZED_CARDS[i].label;
        card.uidLen = AUTHORIZED_CARDS[i].uidLen;
        memcpy(card.uid, AUTHORIZED_CARDS[i].uid, AUTHORIZED_CARDS[i].uidLen);
        card.lockMask = AUTHORIZED_CARDS[i].lockMask;
        _cards.push_back(card);
    }
    saveToNvs();
    Serial.printf("[RfidManager] Reset to %u factory default cards.\n", (unsigned int)_cards.size());
}

bool RfidManager::addOrUpdateCard(const String& uidStr, const String& label, uint8_t lockMask) {
    uint8_t uid[7] = {0};
    uint8_t uidLen = 0;
    if (!parseUid(uidStr, uid, uidLen)) {
        return false;
    }

    String cleanLabel = label;
    cleanLabel.trim();
    if (cleanLabel.length() == 0) {
        cleanLabel = "Keycard " + formatUid(uid, uidLen);
    }

    // Check if card with identical UID already exists
    bool found = false;
    for (auto& card : _cards) {
        if (card.uidLen == uidLen && memcmp(card.uid, uid, uidLen) == 0) {
            card.label = cleanLabel;
            card.lockMask = lockMask;
            found = true;
            break;
        }
    }

    if (!found) {
        ConfiguredCard newCard;
        newCard.label = cleanLabel;
        memcpy(newCard.uid, uid, uidLen);
        newCard.uidLen = uidLen;
        newCard.lockMask = lockMask;
        _cards.push_back(newCard);
    }

    saveToNvs();
    return true;
}

bool RfidManager::deleteCard(const String& uidStr) {
    uint8_t uid[7] = {0};
    uint8_t uidLen = 0;
    if (!parseUid(uidStr, uid, uidLen)) {
        return false;
    }

    for (auto it = _cards.begin(); it != _cards.end(); ++it) {
        if (it->uidLen == uidLen && memcmp(it->uid, uid, uidLen) == 0) {
            _cards.erase(it);
            saveToNvs();
            return true;
        }
    }
    return false;
}

String RfidManager::getCardsJson() const {
    String json = "[";
    for (size_t i = 0; i < _cards.size(); i++) {
        const auto& c = _cards[i];
        json += "{";
        json += "\"uid\":\"" + formatUid(c.uid, c.uidLen) + "\",";
        String escapedLabel = c.label;
        escapedLabel.replace("\"", "\\\"");
        json += "\"label\":\"" + escapedLabel + "\",";
        json += "\"lockMask\":" + String(c.lockMask) + ",";
        json += "\"locks\":[";
        bool firstLock = true;
        for (uint8_t ch = 0; ch < NUM_LOCK_CHANNELS; ch++) {
            if (c.lockMask & (1 << ch)) {
                if (!firstLock) json += ",";
                json += String(ch);
                firstLock = false;
            }
        }
        json += "]";
        json += "}";
        if (i < _cards.size() - 1) json += ",";
    }
    json += "]";
    return json;
}

bool RfidManager::init() {
    _isOnline = false;
    _readerDisabled = false;
    _irqPrev = HIGH;

    // Load registered cards from persistent NVS storage
    loadFromNvs();

    // Hardware reset pulse if RST pin is configured
    if (PN532_RESET_PIN >= 0) {
        pinMode(PN532_RESET_PIN, OUTPUT);
        digitalWrite(PN532_RESET_PIN, LOW);
        delay(30);
        digitalWrite(PN532_RESET_PIN, HIGH);
        delay(50);
    }

    _nfc.begin();
    uint32_t versiondata = _nfc.getFirmwareVersion();
    if (!versiondata) {
        Serial.println(F("[RfidManager] ERROR: PN532 not found! Check I2C switches (CH1=ON, CH2=OFF). Polling disabled."));
        return false;
    }

    _isOnline = true;
    Serial.printf("[RfidManager] Found PN5%02X Firmware ver. %d.%d\n",
                  (versiondata >> 24) & 0xFF,
                  (versiondata >> 16) & 0xFF,
                  (versiondata >> 8) & 0xFF);

    pinMode(PN532_IRQ_PIN, INPUT_PULLUP);
    _nfc.SAMConfig();
    _nfc.startPassiveTargetIDDetection(PN532_MIFARE_ISO14443A);
    Serial.printf("[RfidManager] Loaded %u authorized card rules (IRQ on GPIO%d, RST on GPIO%d).\n",
                  (unsigned int)_cards.size(), PN532_IRQ_PIN, PN532_RESET_PIN);
    return true;
}

RfidScanResult RfidManager::poll(uint16_t timeoutMs) {
    RfidScanResult res = { false, false, "", "Unknown", 0 };

    if (!_isOnline) {
        return res;
    }

    // Cooldown debounce: after a card read, pause RFID polling for 1500ms
    // to give the user time to remove their card and prevent I2C bus collision
    if (_readerDisabled) {
        if (millis() - _lastCardReadTime > 1500) {
            _readerDisabled = false;
            _irqPrev = digitalRead(PN532_IRQ_PIN);
            _nfc.startPassiveTargetIDDetection(PN532_MIFARE_ISO14443A);
            Serial.println(F("[RfidManager] Cooldown elapsed. Reader re-armed for next card."));
        }
        return res;
    }

    int irqCurr = digitalRead(PN532_IRQ_PIN);

    // Falling edge: only trigger when IRQ transitions from HIGH to LOW (card detected)
    if (irqCurr == LOW && _irqPrev == HIGH) {
        uint8_t uid[7] = { 0 };
        uint8_t uidLength = 0;

        if (_nfc.readDetectedPassiveTargetID(uid, &uidLength)) {
            res.hasCard = true;

            // Format UID string
            String str = formatUid(uid, uidLength);
            res.uidString = str;
            _lastUid = str;

            Serial.printf("[RfidManager] Tag detected! UID: %s (Length: %d bytes)\n", str.c_str(), uidLength);

            // Search in dynamic configured cards table
            bool matched = false;
            for (size_t c = 0; c < _cards.size(); c++) {
                const ConfiguredCard& card = _cards[c];

                if (uidLength == card.uidLen && memcmp(uid, card.uid, uidLength) == 0) {
                    matched = true;
                    res.isAuthorized = true;
                    res.cardLabel = card.label;
                    res.lockMask = card.lockMask;

                    _lastCardLabel = card.label;
                    _lastAuthorized = true;
                    _lastLockMask = card.lockMask;

                    Serial.printf("[RfidManager] Card MATCH! Label: '%s' | UID: %s | Lock Mask: 0x%02X\n",
                                  card.label.c_str(), str.c_str(), card.lockMask);
                    break;
                }
            }

            if (!matched) {
                res.isAuthorized = false;
                res.cardLabel = "Unauthorized Tag";
                res.lockMask = 0;

                _lastCardLabel = "Unauthorized Tag";
                _lastAuthorized = false;
                _lastLockMask = 0;

                Serial.printf("[RfidManager] Card DENIED: UID: %s (Not in authorized list)\n", str.c_str());
            }
        }

        // Enter cooldown and disarm reader until cooldown passes
        _readerDisabled = true;
        _lastCardReadTime = millis();
    }

    _irqPrev = irqCurr;
    return res;
}

String RfidManager::getLastUid() const {
    return _lastUid;
}

String RfidManager::getLastCardLabel() const {
    return _lastCardLabel;
}

bool RfidManager::wasLastAuthorized() const {
    return _lastAuthorized;
}

uint8_t RfidManager::getLastLockMask() const {
    return _lastLockMask;
}

