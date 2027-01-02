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

// Packet Flags (v1)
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
// v2 Multi-Device ESP-NOW Envelope (Dynamic MAC + Channel Discovery)
// Uses magic 0x51 ('Q') so it never collides with v1 Button Box (0..10) or
// legacy ToyBomb (0xBB) packets.
// ============================================================================

static const uint8_t QUEST_WIRE_MAGIC      = 0x51; // 'Q'
static const uint8_t QUEST_WIRE_PROTO_V2   = 2;
static const uint8_t QUEST_MAX_FRAME_LEN   = 128;
static const uint8_t QUEST_MAX_PAYLOAD_LEN = 118;

// Frame flags (QuestFrameHeader.flags)
static const uint8_t QUEST_FLAG_PING_ECHO      = 0x01;
static const uint8_t QUEST_FLAG_SUPPRESS_FLASH = 0x02;
static const uint8_t QUEST_FLAG_WOKE_GPIO      = 0x04;
static const uint8_t QUEST_FLAG_OTA_PENDING    = 0x08;

// Capability bitmask (advertised in QuestDiscoverReqPayload.capabilities)
static const uint16_t QUEST_CAP_BUTTON     = 0x0001;
static const uint16_t QUEST_CAP_RGB_LED    = 0x0002;
static const uint16_t QUEST_CAP_DEEP_SLEEP = 0x0004;
static const uint16_t QUEST_CAP_OTA        = 0x0008;
static const uint16_t QUEST_CAP_COUNTDOWN  = 0x0010;
static const uint16_t QUEST_CAP_LOCKS      = 0x0020;
static const uint16_t QUEST_CAP_MOTOR      = 0x0040;
static const uint16_t QUEST_CAP_RFID       = 0x0080;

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

enum QuestSysOp : uint8_t {
    QUEST_SYS_PING      = 1,
    QUEST_SYS_IDENTIFY  = 2,
    QUEST_SYS_ENTER_OTA = 3,
    QUEST_SYS_SLEEP     = 4,
    QUEST_SYS_SET_SLEEP = 5,
    QUEST_SYS_UNPAIR    = 6
};

typedef struct __attribute__((packed)) {
    uint8_t magic;       // QUEST_WIRE_MAGIC (0x51)
    uint8_t proto_ver;   // QUEST_WIRE_PROTO_V2 (2)
    uint8_t device_kind; // QuestDeviceKind
    uint8_t device_id;   // 0 = unassigned, 1..20 assigned by Hub
    uint8_t msg_type;    // QuestMsgType
    uint8_t seq;         // Monotonic sequence counter for dedup
    uint8_t flags;       // QUEST_FLAG_*
    uint8_t payload_len; // 0..QUEST_MAX_PAYLOAD_LEN
    uint8_t fw_major;    // Sender firmware major version
    uint8_t fw_minor;    // Sender firmware minor version
} QuestFrameHeader;

// --- System Payloads ---
typedef struct __attribute__((packed)) {
    uint16_t capabilities; // QUEST_CAP_*
    char name[16];         // NUL-terminated short display name
} QuestDiscoverReqPayload;

typedef struct __attribute__((packed)) {
    uint8_t channel;       // Active Wi-Fi channel (1..11)
    uint8_t assigned_id;   // Assigned device slot (1..20)
    uint32_t network_id;   // Hub network ID (lower 4 bytes of Hub STA MAC)
} QuestDiscoverAckPayload;

typedef struct __attribute__((packed)) {
    uint8_t new_channel;   // Target Wi-Fi channel (1..11)
    uint32_t network_id;   // Hub network ID
} QuestChannelMigratePayload;

typedef struct __attribute__((packed)) {
    uint8_t sys_op;        // QuestSysOp
    uint8_t arg0;          // Optional byte arg (e.g. sleep timeout minutes)
    uint16_t arg1;         // Optional u16 arg
} QuestSysCmdPayload;

// --- Button Box Payloads (QUEST_DEV_BUTTON_BOX = 1) ---
typedef struct __attribute__((packed)) {
    uint8_t status;        // ButtonEventStatus (0..4)
    uint8_t locked;        // 1 if box is currently locked
} QuestButtonEventPayload;

typedef struct __attribute__((packed)) {
    uint8_t command;             // ReceiverPacketCmd (1..9)
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t anim_mode;           // ButtonAnimMode (0..10)
    uint8_t brightness;          // 0 = keep current, 1..255
    uint8_t param;               // 0..255
    uint8_t flash_duration_10ms; // CMD_FLASH duration in 10ms units
    uint8_t flash_repeats;       // CMD_FLASH repeats / CMD_SET_SLEEP minutes
    uint8_t flags;               // QUEST_FLAG_*
    uint8_t reserved;            // 0
} QuestButtonCmdPayload;

// --- ToyBomb Payloads (QUEST_DEV_TOY_BOMB = 2) ---
enum QuestBombCmd : uint8_t {
    BOMB_CMD_SET_TIME   = 1,
    BOMB_CMD_START      = 2,
    BOMB_CMD_STOP       = 3,
    BOMB_CMD_RESET      = 4,
    BOMB_CMD_GET_STATUS = 5
};

enum QuestBombEvent : uint8_t {
    BOMB_EVT_STATUS   = 0,
    BOMB_EVT_ARMED    = 1,
    BOMB_EVT_DISARMED = 2,
    BOMB_EVT_EXPLODED = 3,
    BOMB_EVT_STOPPED  = 4,
    BOMB_EVT_RESET    = 5
};

typedef struct __attribute__((packed)) {
    uint8_t op;            // QuestBombCmd
    uint16_t duration_sec; // Used by BOMB_CMD_SET_TIME
} QuestBombCmdPayload;

typedef struct __attribute__((packed)) {
    uint8_t event;            // QuestBombEvent
    uint8_t state;            // 0=START, 1=RUNNING, 2=SUCCESS, 3=FAIL, 4=STOPPED
    uint16_t duration_sec;    // Configured duration
    uint16_t remaining_sec;   // Remaining countdown
    uint8_t wire_real_intact; // 1=intact, 0=cut
    uint8_t wire_fake_intact; // 1=intact, 0=cut
} QuestBombStatePayload;

// --- QuestBox Payloads (QUEST_DEV_QUEST_BOX = 3) ---
enum QuestBoxCmd : uint8_t {
    QBOX_CMD_GET_STATUS          = 1,
    QBOX_CMD_UNLOCK_PULSE        = 2,
    QBOX_CMD_UNLOCK_SEQ          = 3,
    QBOX_CMD_LOCK_ALL            = 4,
    QBOX_CMD_MOTOR_HOME          = 5,
    QBOX_CMD_MOTOR_MOVE          = 6,
    QBOX_CMD_MOTOR_MOVE_TO       = 7,
    QBOX_CMD_MOTOR_STOP          = 8,
    QBOX_CMD_SET_LED             = 9,
    QBOX_CMD_RFID_SET_AUTO_UNLOCK = 10,
    QBOX_CMD_RFID_UPSERT_CARD    = 11,
    QBOX_CMD_RFID_DELETE_CARD    = 12,
    QBOX_CMD_RFID_RESET_CARDS    = 13,
    QBOX_CMD_RFID_LIST_CARDS     = 14
};

enum QuestBoxEvent : uint8_t {
    QBOX_EVT_STATUS        = 0,
    QBOX_EVT_RFID_SCANNED  = 1,
    QBOX_EVT_MOTOR_ARRIVED = 2,
    QBOX_EVT_LOCK_CHANGED  = 3
};

// QuestBoxStatePayload.flags bits
static const uint8_t QBOX_STATE_SEQ_RUNNING      = 0x01;
static const uint8_t QBOX_STATE_CALIBRATED       = 0x02;
static const uint8_t QBOX_STATE_HOMING           = 0x04;
static const uint8_t QBOX_STATE_MOVING           = 0x08;
static const uint8_t QBOX_STATE_LIMIT_SWITCH     = 0x10;
static const uint8_t QBOX_STATE_RFID_AUTO_UNLOCK = 0x20;

// Frame flags bit for QuestBox RFID card list entry packets carried in QUEST_MSG_DEV_STATE
static const uint8_t QBOX_FLAG_RFID_CARD_ENTRY = 0x10;

typedef struct __attribute__((packed)) {
    uint8_t locks_energized_mask;
    uint8_t locks_cooldown_mask;
    uint8_t flags;         // QBOX_STATE_*
    uint8_t led_mode;      // 0..5
    int32_t motor_pos;
    uint8_t card_count;
    uint8_t r;
    uint8_t g;
    uint8_t b;
} QuestBoxStatePayload;

typedef struct __attribute__((packed)) {
    uint8_t uid_len;       // 4 or 7
    uint8_t uid[7];
    uint8_t authorized;    // 0 or 1
    uint8_t lock_mask;
    char label[16];
} QuestBoxRfidEventPayload;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_UNLOCK_PULSE
    uint8_t mask;
    uint16_t duration_ms;
} QuestBoxUnlockPulseCmd;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_UNLOCK_SEQ
    uint8_t mask;
    uint16_t pulse_ms;
    uint16_t interval_ms;
} QuestBoxUnlockSeqCmd;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_MOTOR_MOVE / QBOX_CMD_MOTOR_MOVE_TO
    int32_t value;
} QuestBoxMotorCmd;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_SET_LED
    uint8_t mode;
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint16_t duration_ms;
} QuestBoxLedCmd;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_RFID_SET_AUTO_UNLOCK
    uint8_t enabled;       // 0 or 1
} QuestBoxRfidAutoCmd;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_RFID_UPSERT_CARD
    uint8_t uid_len;
    uint8_t uid[7];
    uint8_t lock_mask;
    char label[16];
} QuestBoxRfidUpsertCmd;

typedef struct __attribute__((packed)) {
    uint8_t op;            // QBOX_CMD_RFID_DELETE_CARD
    uint8_t uid_len;
    uint8_t uid[7];
} QuestBoxRfidDeleteCmd;

typedef struct __attribute__((packed)) {
    uint8_t index;         // 0-based card index
    uint8_t total;         // Total cards (0 = empty list)
    uint8_t uid_len;       // 4 or 7 (0 when total == 0)
    uint8_t uid[7];
    uint8_t lock_mask;
    char label[16];
} QuestBoxRfidCardListEntryPayload;

// --- Compile-Time Wire Size Assertions ---
#ifdef __cplusplus
#define QUEST_STATIC_ASSERT(cond, msg) static_assert(cond, msg)
#else
#define QUEST_STATIC_ASSERT(cond, msg) _Static_assert(cond, msg)
#endif

QUEST_STATIC_ASSERT(sizeof(button_box_packet_t) == 6, "button_box_packet_t must be 6 bytes");
QUEST_STATIC_ASSERT(sizeof(receiver_packet_t) == 12, "receiver_packet_t must be 12 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestFrameHeader) == 10, "QuestFrameHeader must be 10 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestDiscoverReqPayload) == 18, "QuestDiscoverReqPayload must be 18 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestDiscoverAckPayload) == 6, "QuestDiscoverAckPayload must be 6 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestChannelMigratePayload) == 5, "QuestChannelMigratePayload must be 5 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestSysCmdPayload) == 4, "QuestSysCmdPayload must be 4 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestButtonEventPayload) == 2, "QuestButtonEventPayload must be 2 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestButtonCmdPayload) == 11, "QuestButtonCmdPayload must be 11 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBombCmdPayload) == 3, "QuestBombCmdPayload must be 3 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBombStatePayload) == 8, "QuestBombStatePayload must be 8 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxStatePayload) == 12, "QuestBoxStatePayload must be 12 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxRfidEventPayload) == 26, "QuestBoxRfidEventPayload must be 26 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxUnlockPulseCmd) == 4, "QuestBoxUnlockPulseCmd must be 4 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxUnlockSeqCmd) == 6, "QuestBoxUnlockSeqCmd must be 6 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxMotorCmd) == 5, "QuestBoxMotorCmd must be 5 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxLedCmd) == 7, "QuestBoxLedCmd must be 7 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxRfidAutoCmd) == 2, "QuestBoxRfidAutoCmd must be 2 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxRfidUpsertCmd) == 26, "QuestBoxRfidUpsertCmd must be 26 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxRfidDeleteCmd) == 9, "QuestBoxRfidDeleteCmd must be 9 bytes");
QUEST_STATIC_ASSERT(sizeof(QuestBoxRfidCardListEntryPayload) == 27, "QuestBoxRfidCardListEntryPayload must be 27 bytes");

#ifdef __cplusplus
}
#endif

#endif // QUEST_WIRE_H
