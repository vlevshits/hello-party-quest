#include "RelayManager.h"

RelayManager::RelayManager()
    : _pcf(PCF8574_I2C_ADDR),
      _isOnline(false),
      _seqState(SEQ_IDLE),
      _seqChannel(0),
      _seqPulseMs(DEFAULT_LOCK_PULSE_MS),
      _seqIntervalMs(STARTUP_DOOR_INTERVAL_MS),
      _seqNextTime(0),
      _seqMask(0) {
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        _channelEnergized[i] = false;
        _pulseStartTime[i] = 0;
        _pulseEndTime[i] = 0;
        _cooldownEndTime[i] = 0;
    }
}

bool RelayManager::init() {
    _isOnline = _pcf.begin();
    if (_isOnline) {
        Serial.printf("[RelayManager] PCF8574 online at 0x%02X (8 Lock Channels configured).\n", PCF8574_I2C_ADDR);
        // Explicitly de-energize (lock) all channels on boot
        lockAll();
    } else {
        Serial.printf("[RelayManager] ERROR: PCF8574 not detected at 0x%02X! Relays disabled.\n", PCF8574_I2C_ADDR);
    }

    return _isOnline;
}

void RelayManager::setPhysicalPin(uint8_t channel, bool energized) {
    if (!_isOnline || channel >= NUM_LOCK_CHANNELS) return;

    _channelEnergized[channel] = energized;
    uint8_t pinLevel = RELAY_ACTIVE_LOW ? (energized ? LOW : HIGH)
                                        : (energized ? HIGH : LOW);
    _pcf.write(channel, pinLevel);
}

bool RelayManager::unlockPulse(uint8_t channel, uint32_t durationMs) {
    if (!_isOnline || channel >= NUM_LOCK_CHANNELS) return false;

    unsigned long now = millis();

    // Check cooldown safety: do not allow rapid re-triggering of the same solenoid
    if (now < _cooldownEndTime[channel]) {
        Serial.printf("[RelayManager] Lock %d in cooldown (%lu ms remaining). Ignoring pulse request.\n",
                      channel + 1, _cooldownEndTime[channel] - now);
        return false;
    }

    // Thermal safety limit: clamp to MAX_LOCK_PULSE_MS (350ms)
    if (durationMs > MAX_LOCK_PULSE_MS) {
        Serial.printf("[RelayManager] Requested duration %u ms clamped to safety max %d ms.\n",
                      durationMs, MAX_LOCK_PULSE_MS);
        durationMs = MAX_LOCK_PULSE_MS;
    } else if (durationMs < 50) {
        durationMs = 50;
    }

    setPhysicalPin(channel, true);
    _pulseStartTime[channel] = now;
    _pulseEndTime[channel] = now + durationMs;
    _cooldownEndTime[channel] = _pulseEndTime[channel] + LOCK_COOLDOWN_MS;

    Serial.printf("[RelayManager] UNLOCKED: Lock %d (P%d) pulsed for %u ms (Auto-lock in %u ms, Cooldown: %d ms).\n",
                  channel + 1, channel, durationMs, durationMs, LOCK_COOLDOWN_MS);
    return true;
}

void RelayManager::startSequence(uint32_t pulseMs, uint32_t intervalMs, uint8_t mask) {
    if (!_isOnline || mask == 0) return;

    // Thermal safety ceiling on pulse duration (350ms)
    if (pulseMs > MAX_LOCK_PULSE_MS) {
        pulseMs = MAX_LOCK_PULSE_MS;
    } else if (pulseMs < 50) {
        pulseMs = 50;
    }

    if (intervalMs < 30) {
        intervalMs = 30;
    }

    // Cancel any running sequence and de-energize
    _seqState = SEQ_IDLE;
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        if (_channelEnergized[i]) {
            lock(i);
        }
    }

    _seqPulseMs = pulseMs;
    _seqIntervalMs = intervalMs;
    _seqMask = mask;

    // Find the first channel enabled in mask
    uint8_t firstCh = 0xFF;
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        if (_seqMask & (1 << i)) {
            firstCh = i;
            break;
        }
    }

    if (firstCh >= NUM_LOCK_CHANNELS) {
        return; // Nothing to pulse
    }

    unsigned long now = millis();
    _seqChannel = firstCh;
    setPhysicalPin(_seqChannel, true);
    _channelEnergized[_seqChannel] = true;
    _pulseStartTime[_seqChannel] = now;
    _pulseEndTime[_seqChannel] = now + _seqPulseMs;
    _cooldownEndTime[_seqChannel] = _pulseEndTime[_seqChannel] + LOCK_COOLDOWN_MS;
    _seqNextTime = now + _seqPulseMs;
    _seqState = SEQ_PULSE_ACTIVE;

    Serial.printf("[RelayManager] Sequential pulse started (Mask: 0x%02X, Pulse: %u ms, Interval: %u ms).\n",
                  mask, pulseMs, intervalMs);
}

void RelayManager::unlockMask(uint8_t mask, uint32_t durationMs) {
    if (!_isOnline || mask == 0) return;

    // Count how many doors are enabled in this mask
    uint8_t count = 0;
    uint8_t singleCh = 0;
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        if (mask & (1 << i)) {
            count++;
            singleCh = i;
        }
    }

    if (count == 1) {
        // Single lock: pulse directly
        unlockPulse(singleCh, durationMs);
    } else {
        // Multiple locks: pulse sequentially one after another to prevent power rail brownout
        Serial.printf("[RelayManager] Multi-door unlock (Mask: 0x%02X): sequencing doors side by side for power safety.\n", mask);
        startSequence(durationMs, DOOR_SEQUENCE_INTERVAL_MS, mask);
    }
}

void RelayManager::unlockAll(uint32_t durationMs) {
    // Pulse all 8 doors sequentially ("side by side")
    Serial.println(F("[RelayManager] Unlock All: sequencing all 8 doors side by side for power safety."));
    startSequence(durationMs, DOOR_SEQUENCE_INTERVAL_MS, 0xFF);
}

void RelayManager::lock(uint8_t channel) {
    if (channel >= NUM_LOCK_CHANNELS) return;

    setPhysicalPin(channel, false);
    _channelEnergized[channel] = false;
    _pulseStartTime[channel] = 0;
    _pulseEndTime[channel] = 0;
    _cooldownEndTime[channel] = millis() + LOCK_COOLDOWN_MS;
    Serial.printf("[RelayManager] LOCKED: Lock %d (P%d) de-energized.\n", channel + 1, channel);
}

void RelayManager::lockAll() {
    _seqState = SEQ_IDLE; // Immediately abort sequence
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        setPhysicalPin(i, false);
        _pulseStartTime[i] = 0;
        _pulseEndTime[i] = 0;
        _channelEnergized[i] = false;
        _cooldownEndTime[i] = millis() + LOCK_COOLDOWN_MS;
    }
    Serial.println(F("[RelayManager] All 8 locks de-energized (LOCKED)."));
}

bool RelayManager::isUnlocked(uint8_t channel) const {
    if (channel >= NUM_LOCK_CHANNELS) return false;
    return _channelEnergized[channel];
}

bool RelayManager::isAnyUnlocked() const {
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        if (_channelEnergized[i]) return true;
    }
    return false;
}

bool RelayManager::isCoolingDown(uint8_t channel) const {
    if (channel >= NUM_LOCK_CHANNELS) return false;
    return millis() < _cooldownEndTime[channel];
}

uint32_t RelayManager::getRemainingPulseMs(uint8_t channel) const {
    if (channel >= NUM_LOCK_CHANNELS || !_channelEnergized[channel]) return 0;
    unsigned long now = millis();
    if (now >= _pulseEndTime[channel]) return 0;
    return (uint32_t)(_pulseEndTime[channel] - now);
}

uint32_t RelayManager::getRemainingCooldownMs(uint8_t channel) const {
    if (channel >= NUM_LOCK_CHANNELS) return 0;
    unsigned long now = millis();
    if (now >= _cooldownEndTime[channel]) return 0;
    return (uint32_t)(_cooldownEndTime[channel] - now);
}

void RelayManager::update() {
    unsigned long now = millis();

    // 1. Safety timer: immediately shut off any energized lock when its pulse duration expires
    for (uint8_t i = 0; i < NUM_LOCK_CHANNELS; i++) {
        if (_channelEnergized[i] && now >= _pulseEndTime[i]) {
            setPhysicalPin(i, false);
            _channelEnergized[i] = false;
            unsigned long elapsed = (_pulseStartTime[i] > 0) ? (now - _pulseStartTime[i]) : 0;
            _pulseEndTime[i] = 0;
            _pulseStartTime[i] = 0;
            _cooldownEndTime[i] = now + LOCK_COOLDOWN_MS;
            Serial.printf("[RelayManager] Auto-locked: Lock %d (P%d) after %lu ms active pulse.\n", i + 1, i, elapsed);
        }
    }

    // 2. Non-blocking Sequence State Machine
    if (_seqState == SEQ_PULSE_ACTIVE) {
        if (now >= _seqNextTime) {
            // End active pulse on current channel
            if (_channelEnergized[_seqChannel]) {
                setPhysicalPin(_seqChannel, false);
                _channelEnergized[_seqChannel] = false;
                unsigned long elapsed = (_pulseStartTime[_seqChannel] > 0) ? (now - _pulseStartTime[_seqChannel]) : 0;
                _pulseEndTime[_seqChannel] = 0;
                _pulseStartTime[_seqChannel] = 0;
                _cooldownEndTime[_seqChannel] = now + LOCK_COOLDOWN_MS;
                Serial.printf("[RelayManager] Auto-locked sequence: Lock %d (P%d) after %lu ms active pulse.\n", _seqChannel + 1, _seqChannel, elapsed);
            }

            // Find next channel in mask
            uint8_t nextCh = 0xFF;
            for (uint8_t i = _seqChannel + 1; i < NUM_LOCK_CHANNELS; i++) {
                if (_seqMask & (1 << i)) {
                    nextCh = i;
                    break;
                }
            }

            if (nextCh >= NUM_LOCK_CHANNELS) {
                // All channels in mask finished
                _seqState = SEQ_IDLE;
                Serial.println(F("[RelayManager] Door pulse sequence completed successfully."));
            } else {
                // Enter cooldown pause between doors
                _seqChannel = nextCh;
                _seqState = SEQ_COOLDOWN;
                _seqNextTime = now + _seqIntervalMs;
            }
        }
    } else if (_seqState == SEQ_COOLDOWN) {
        if (now >= _seqNextTime) {
            // Energize next channel
            _pulseStartTime[_seqChannel] = now;
            setPhysicalPin(_seqChannel, true);
            _channelEnergized[_seqChannel] = true;
            _pulseEndTime[_seqChannel] = now + _seqPulseMs;
            _cooldownEndTime[_seqChannel] = _pulseEndTime[_seqChannel] + LOCK_COOLDOWN_MS;
            _seqNextTime = now + _seqPulseMs;
            _seqState = SEQ_PULSE_ACTIVE;
            Serial.printf("[RelayManager] Sequence pulsing door %d (P%d)...\n", _seqChannel + 1, _seqChannel);
        }
    }
}
