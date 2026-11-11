#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <stdint.h>

// Serial communication settings
#define SERIAL_BAUD 115200

// ESP-NOW and Device Registry Configuration
#define MAX_DEVICES 10
#define INVALID_BOX_ID 0xFF

// Bounded ASCII command framing limit (Serial & BLE NUS RX)
#define CMD_LINE_MAX_LEN 128

// Upstream Packet: Button Box -> Receiver (2 Bytes)
typedef struct __attribute__((packed)) {
    uint8_t box_id;
    uint8_t status; // 0 = ANNOUNCE (boot/ping), 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;

static_assert(sizeof(button_box_packet_t) == 2, "button_box_packet_t must be 2 bytes");

// Downstream Packet: Receiver -> Button Box (6 Bytes)
typedef struct __attribute__((packed)) {
    uint8_t command;     // 1 = SET_COLOR/CONFIG, 2 = LOCK, 3 = UNLOCK, 4 = CONFIRM_SUCCESS
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t assigned_id; // Assigned ID (1..10) for the button box
    uint8_t anim_mode;   // 0 = BREATHING, 1 = STILL, 2 = CIRCLE, 3 = RAINBOW, 4 = SPARKLE, 5 = PULSE
} receiver_packet_t;

static_assert(sizeof(receiver_packet_t) == 6, "receiver_packet_t must be 6 bytes");

// Downstream command opcodes
enum ReceiverPacketCmd : uint8_t {
    CMD_SET_COLOR       = 1,
    CMD_LOCK            = 2,
    CMD_UNLOCK          = 3,
    CMD_CONFIRM_SUCCESS = 4
};

// Animation modes for idle/standby and stage scenes
enum ButtonAnimMode : uint8_t {
    ANIM_BREATHING = 0,
    ANIM_STILL     = 1,
    ANIM_CIRCLE    = 2,
    ANIM_RAINBOW   = 3,
    ANIM_SPARKLE   = 4,
    ANIM_PULSE     = 5
};

// Fixed-size newline-framed command item queued from BLE RX to loop()
struct CmdLineItem {
    char line[CMD_LINE_MAX_LEN];
};

#endif // MAIN_H
