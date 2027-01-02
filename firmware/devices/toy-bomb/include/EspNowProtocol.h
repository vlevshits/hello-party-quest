#pragma once
#include <Arduino.h>

// Firmware Metadata
#define FW_VERSION_MAJOR 1
#define FW_VERSION_MINOR 0

// ESP-NOW default Wi-Fi Channel
constexpr uint8_t DEFAULT_ESPNOW_CHANNEL = 1;

// Packet Magic identifier
constexpr uint8_t PACKET_MAGIC = 0xBB;

// Device Types in the SmartThings Quest Ecosystem
enum DeviceType : uint8_t {
    DEV_UNKNOWN     = 0x00,
    DEV_TOY_BOMB    = 0x01,  // This device (ToyBomb countdown prop)
    DEV_REMOTE      = 0x02,  // Game master / player handheld remote
    DEV_QUEST_BOX   = 0x03,  // Detective quest box (locks, RFID, puzzles)
    DEV_ANY         = 0xFF   // Broadcast target for any device
};

// Message Types
enum MessageType : uint8_t {
    // Discovery
    CMD_DISCOVER    = 0x00,  // "Who is there?" (request announcements)
    EVENT_ANNOUNCE  = 0x09,  // "I am here!" (device discovery announcement)

    // Commands (Remote/QuestBox -> ToyBomb)
    CMD_SET_TIME    = 0x01,  // Set countdown duration (uses durationSec)
    CMD_START       = 0x02,  // Start countdown / Arm
    CMD_STOP        = 0x03,  // Pause / Stop countdown
    CMD_RESET       = 0x04,  // Reset to initial state
    CMD_GET_STATUS  = 0x05,  // Request current status packet

    // Events (ToyBomb -> Remote/QuestBox / Broadcast)
    EVENT_STATUS    = 0x10,  // Periodic or query response status
    EVENT_ARMED     = 0x11,  // Timer started & bomb is armed
    EVENT_DISARMED  = 0x12,  // Correct wire cut (defused successfully)
    EVENT_EXPLODED  = 0x13,  // Time expired or wrong wire cut
    EVENT_STOPPED   = 0x14,  // Countdown stopped
    EVENT_RESET     = 0x15   // Reset to ready state
};

// Game States
enum class GameState : uint8_t {
    START   = 0,  // Ready to start (showing STRT / REDY)
    RUNNING = 1,  // Armed, timer running down
    SUCCESS = 2,  // Defused / Disarmed
    FAIL    = 3,  // Exploded / Time ran out
    STOPPED = 4   // Stopped / Paused
};

// Packed binary packet structure for ESP-NOW (19 bytes)
struct __attribute__((packed)) BombPacket {
    uint8_t  magic;          // Must be PACKET_MAGIC (0xBB)
    uint8_t  senderType;     // DeviceType of sender (e.g. DEV_TOY_BOMB)
    uint8_t  targetType;     // DeviceType of recipient (e.g. DEV_TOY_BOMB or DEV_ANY)
    uint8_t  type;           // MessageType (CMD_*, EVENT_*)
    uint8_t  state;          // GameState
    uint16_t durationSec;    // Configured duration (seconds)
    uint16_t remainingSec;   // Remaining seconds
    uint8_t  wireRealIntact; // 1 = connected, 0 = cut
    uint8_t  wireFakeIntact; // 1 = connected, 0 = cut
    char     deviceName[8];  // Short identifier string (e.g. "ToyBomb\0")
};

// Alias for generic ecosystem naming
using SmartThingsPacket = BombPacket;
