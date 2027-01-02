#ifndef QUEST_WIRE_H
#define QUEST_WIRE_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// ============================================================================
// v1 Button Box <-> Receiver Hub Wire Protocol (6B upstream / 12B downstream)
// Kept 100% compatible with existing flashed v2.x Receiver & Button Boxes.
// ============================================================================

// Packet Flags
static const uint8_t PKT_FLAG_PING_ECHO      = 0x01;
static const uint8_t PKT_FLAG_SUPPRESS_FLASH = 0x02;

static const uint8_t UPSTREAM_FLAG_LOCKED      = 0x01;
static const uint8_t UPSTREAM_FLAG_WOKE_GPIO   = 0x02;
static const uint8_t UPSTREAM_FLAG_OTA_PENDING = 0x04;

// Upstream Packet: Button Box -> Receiver (6 Bytes)
typedef struct __attribute__((packed)) {
    uint8_t box_id;    // 0 = unassigned, 1..10 = assigned ID
    uint8_t status;    // 0=ANNOUNCE, 1=PRESSED, 2=LOCKED_ATTEMPT, 3=RELEASED, 4=LONG_PRESS
    uint8_t seq;       // Monotonic sequence counter (0..255) for dedup
    uint8_t fw_major;  // Firmware major version
    uint8_t fw_minor;  // Firmware minor version
    uint8_t flags;     // Bit0=isLocked, Bit1=wokeFromGpio, Bit2=otaPendingVerify
} button_box_packet_t;

// Downstream Packet: Receiver -> Button Box (12 Bytes)
typedef struct __attribute__((packed)) {
    uint8_t command;             // ReceiverPacketCmd (1..9)
    uint8_t r;                   // 0..255
    uint8_t g;                   // 0..255
    uint8_t b;                   // 0..255
    uint8_t assigned_id;         // 1..10 (0 = unchanged)
    uint8_t anim_mode;           // ButtonAnimMode (0..10)
    uint8_t brightness;          // 0 = keep current, 1..255 = global brightness scale
    uint8_t param;               // Mode parameter: progress (0..255), quadrant mask (0x01..0x0F), or speed/tempo
    uint8_t flash_duration_10ms; // CMD_FLASH: duration in 10ms units (e.g. 50 = 500ms)
    uint8_t flash_repeats;       // CMD_FLASH: repeat count (1..10); CMD_SET_SLEEP: timeout minutes (0=disabled, 1..255)
    uint8_t flags;               // Bit0=PKT_FLAG_PING_ECHO, Bit1=PKT_FLAG_SUPPRESS_FLASH
    uint8_t reserved;            // 0
} receiver_packet_t;

#ifdef __cplusplus
static_assert(sizeof(button_box_packet_t) == 6, "button_box_packet_t must be 6 bytes");
static_assert(sizeof(receiver_packet_t) == 12, "receiver_packet_t must be 12 bytes");
#else
_Static_assert(sizeof(button_box_packet_t) == 6, "button_box_packet_t must be 6 bytes");
_Static_assert(sizeof(receiver_packet_t) == 12, "receiver_packet_t must be 12 bytes");
#endif

// Upstream status codes
enum ButtonEventStatus : uint8_t {
    BTN_STATUS_ANNOUNCE       = 0,
    BTN_STATUS_PRESSED        = 1,
    BTN_STATUS_LOCKED_ATTEMPT = 2,
    BTN_STATUS_RELEASED       = 3,
    BTN_STATUS_LONG_PRESS     = 4
};

// Downstream command opcodes
enum ReceiverPacketCmd : uint8_t {
    CMD_SET_COLOR       = 1,
    CMD_LOCK            = 2,
    CMD_UNLOCK          = 3,
    CMD_CONFIRM_SUCCESS = 4,
    CMD_SET_CONFIG      = 5,
    CMD_FLASH           = 6,
    CMD_SLEEP           = 7,
    CMD_SET_SLEEP       = 8,
    CMD_ENTER_OTA       = 9
};

// Animation modes for idle/standby and stage scenes
enum ButtonAnimMode : uint8_t {
    ANIM_BREATHING  = 0,
    ANIM_STILL      = 1,
    ANIM_CIRCLE     = 2,
    ANIM_RAINBOW    = 3,
    ANIM_SPARKLE    = 4,
    ANIM_PULSE      = 5,
    ANIM_PROGRESS   = 6,
    ANIM_QUADRANTS  = 7,
    ANIM_STROBE     = 8,
    ANIM_CHASE_DUAL = 9,
    ANIM_CONFETTI   = 10,
    ANIM_MAX        = ANIM_CONFETTI
};

// ============================================================================
// v2 Multi-Device ESP-NOW Envelope (reserved for Phase 2 dynamic discovery)
// Uses magic 0x51 ('Q') so it never collides with v1 Button Box (0..10) or
// legacy ToyBomb (0xBB) packets.
// ============================================================================

static const uint8_t QUEST_WIRE_MAGIC      = 0x51; // 'Q'
static const uint8_t QUEST_WIRE_PROTO_V2   = 2;
static const uint8_t QUEST_MAX_PAYLOAD_LEN = 240;

enum QuestDeviceKind : uint8_t {
    QUEST_DEV_UNKNOWN      = 0,
    QUEST_DEV_BUTTON_BOX   = 1,
    QUEST_DEV_TOY_BOMB     = 2,
    QUEST_DEV_QUEST_BOX    = 3,
    QUEST_DEV_ILLUMINATION = 4
};

enum QuestMsgType : uint8_t {
    QUEST_MSG_DISCOVER_REQ    = 0x01,
    QUEST_MSG_DISCOVER_ACK    = 0x02,
    QUEST_MSG_ANNOUNCE        = 0x03,
    QUEST_MSG_CHANNEL_MIGRATE = 0x04,
    QUEST_MSG_SYS_CMD         = 0x05,
    QUEST_MSG_DEV_CMD         = 0x10,
    QUEST_MSG_DEV_EVENT       = 0x11,
    QUEST_MSG_DEV_STATE       = 0x12
};

typedef struct __attribute__((packed)) {
    uint8_t magic;       // QUEST_WIRE_MAGIC (0x51)
    uint8_t proto_ver;   // QUEST_WIRE_PROTO_V2 (2)
    uint8_t device_kind; // QuestDeviceKind
    uint8_t device_id;   // 0 = unassigned, 1..20 assigned by Hub
    uint8_t msg_type;    // QuestMsgType
    uint8_t seq;         // Monotonic sequence counter for dedup
    uint8_t flags;       // Bitflags (ping_echo, ota_pending, etc.)
    uint8_t payload_len; // 0..QUEST_MAX_PAYLOAD_LEN
    uint8_t fw_major;    // Sender firmware major version
    uint8_t fw_minor;    // Sender firmware minor version
} QuestFrameHeader;

#ifdef __cplusplus
static_assert(sizeof(QuestFrameHeader) == 10, "QuestFrameHeader must be 10 bytes");
#else
_Static_assert(sizeof(QuestFrameHeader) == 10, "QuestFrameHeader must be 10 bytes");
#endif

#ifdef __cplusplus
}
#endif

#endif // QUEST_WIRE_H
