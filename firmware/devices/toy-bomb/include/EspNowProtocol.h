#pragma once
#include <Arduino.h>

// Firmware Metadata
#define FW_VERSION_MAJOR 2
#define FW_VERSION_MINOR 0

// Game States (matches QuestBombStatePayload.state in quest_wire.h)
enum class GameState : uint8_t {
    START   = 0,  // Ready to start (showing STRT)
    RUNNING = 1,  // Armed, timer running down
    SUCCESS = 2,  // Defused / Disarmed
    FAIL    = 3,  // Exploded / Time ran out
    STOPPED = 4   // Stopped / Paused
};
