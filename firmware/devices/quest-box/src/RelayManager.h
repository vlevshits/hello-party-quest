#pragma once
#include <Arduino.h>
#include <PCF8574.h>
#include "config.h"

enum SequenceState {
    SEQ_IDLE,
    SEQ_PULSE_ACTIVE,
    SEQ_COOLDOWN
};

class RelayManager {
public:
    RelayManager();
    bool init();

    // Pulse unlock for a specific lock channel (0 to 7), max 250ms, respects cooldown
    bool unlockPulse(uint8_t channel, uint32_t durationMs = DEFAULT_LOCK_PULSE_MS);

    // Pulse unlock multiple locks safely in sequence (prevents high-current power drop)
    void unlockMask(uint8_t mask, uint32_t durationMs = DEFAULT_LOCK_PULSE_MS);

    // Pulse all 8 lock channels safely in sequence (NOT simultaneously)
    void unlockAll(uint32_t durationMs = DEFAULT_LOCK_PULSE_MS);

    // Non-blocking sequential pulse runner
    void startSequence(uint32_t pulseMs = STARTUP_DOOR_PULSE_MS, uint32_t intervalMs = STARTUP_DOOR_INTERVAL_MS, uint8_t mask = 0xFF);

    // Alias for compatibility
    void pulseSequence(uint32_t pulseMs = STARTUP_DOOR_PULSE_MS, uint32_t intervalMs = STARTUP_DOOR_INTERVAL_MS) {
        startSequence(pulseMs, intervalMs, 0xFF);
    }

    // Immediately locks (de-energizes) a specific channel or all channels
    void lock(uint8_t channel);
    void lockAll();

    // State queries
    bool isOnline() const { return _isOnline; }
    bool isUnlocked(uint8_t channel) const;
    bool isAnyUnlocked() const;
    bool isCoolingDown(uint8_t channel) const;
    bool isSequenceRunning() const { return _seqState != SEQ_IDLE; }
    uint32_t getRemainingPulseMs(uint8_t channel) const;
    uint32_t getRemainingCooldownMs(uint8_t channel) const;

    // Background safety timer loop
    void update();

private:
    void setPhysicalPin(uint8_t channel, bool energized);

    PCF8574 _pcf;
    bool _isOnline;
    bool _channelEnergized[NUM_LOCK_CHANNELS];
    unsigned long _pulseStartTime[NUM_LOCK_CHANNELS];
    unsigned long _pulseEndTime[NUM_LOCK_CHANNELS];
    unsigned long _cooldownEndTime[NUM_LOCK_CHANNELS];

    // Non-blocking sequence state machine
    SequenceState _seqState;
    uint8_t _seqChannel;
    uint32_t _seqPulseMs;
    uint32_t _seqIntervalMs;
    unsigned long _seqNextTime;
    uint8_t _seqMask;
};
