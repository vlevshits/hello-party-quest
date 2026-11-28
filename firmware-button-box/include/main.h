#ifndef MAIN_H
#define MAIN_H

#include <Arduino.h>
#include <esp_arduino_version.h>
#include <esp_now.h>
#include <FastLED.h>
#include <stdint.h>

// Hardware Pinout (ONLY pins 3 and 4 are connected)
#define BUTTON_PIN 3      // External Button (Active LOW)
#define LED_PIN    4      // External WS2812 Smart LED strip (4 blocks of 8 daisy chained)
#define NUM_LEDS   32     // 4 blocks of 8 = 32 LEDs

// Serial & Firmware Metadata
#define SERIAL_BAUD             115200
#define FW_VERSION_MAJOR        2
#define FW_VERSION_MINOR        0
#define DEFAULT_SLEEP_TIMEOUT_MIN 10
#define DEFAULT_BRIGHTNESS      200

// Packet Flags
static constexpr uint8_t PKT_FLAG_PING_ECHO      = 0x01;
static constexpr uint8_t PKT_FLAG_SUPPRESS_FLASH = 0x02;

static constexpr uint8_t UPSTREAM_FLAG_LOCKED      = 0x01;
static constexpr uint8_t UPSTREAM_FLAG_WOKE_GPIO   = 0x02;
static constexpr uint8_t UPSTREAM_FLAG_OTA_PENDING = 0x04;

// Upstream Packet: Button Box -> Receiver (6 Bytes)
typedef struct __attribute__((packed)) {
    uint8_t box_id;    // 0 = unassigned, 1..10 = assigned ID
    uint8_t status;    // 0=ANNOUNCE, 1=PRESSED, 2=LOCKED_ATTEMPT, 3=RELEASED, 4=LONG_PRESS
    uint8_t seq;       // Monotonic sequence counter (0..255) for dedup
    uint8_t fw_major;  // Firmware major version (2)
    uint8_t fw_minor;  // Firmware minor version (0)
    uint8_t flags;     // Bit0=isLocked, Bit1=wokeFromGpio, Bit2=otaPendingVerify
} button_box_packet_t;

static_assert(sizeof(button_box_packet_t) == 6, "button_box_packet_t must be 6 bytes");

// Downstream Packet: Receiver -> Button Box (12 Bytes)
typedef struct __attribute__((packed)) {
    uint8_t command;             // ReceiverPacketCmd (1..9)
    uint8_t r;                   // 0..255
    uint8_t g;                   // 0..255
    uint8_t b;                   // 0..255
    uint8_t assigned_id;         // 1..10 (0 = unchanged)
    uint8_t anim_mode;           // ButtonAnimMode (0..10)
    uint8_t brightness;          // 0 = keep current, 1..255 = global brightness scale
    uint8_t param;               // Mode parameter: progress (0..255 -> 0..32 LEDs), quadrant mask (0x01..0x0F), or speed/tempo
    uint8_t flash_duration_10ms; // CMD_FLASH: duration in 10ms units (e.g. 50 = 500ms)
    uint8_t flash_repeats;       // CMD_FLASH: repeat count (1..10); CMD_SET_SLEEP: timeout minutes (0=disabled, 1..255)
    uint8_t flags;               // Bit0=PKT_FLAG_PING_ECHO (do NOT reset sleep timer), Bit1=PKT_FLAG_SUPPRESS_FLASH
    uint8_t reserved;            // 0
} receiver_packet_t;

static_assert(sizeof(receiver_packet_t) == 12, "receiver_packet_t must be 12 bytes");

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

// Visual Status Engine states
enum LedState {
    STATE_IDLE,
    STATE_PRESSED,
    STATE_LOCKED,
    STATE_SUCCEEDED,
    STATE_FAILED,
    STATE_CUSTOM_FLASH
};

// RTC-persistent configuration & state (defined with RTC_DATA_ATTR in main.cpp)
extern bool isLocked;
extern uint8_t ledR;
extern uint8_t ledG;
extern uint8_t ledB;
extern uint8_t boxId;
extern uint8_t animMode;
extern uint8_t ledBrightness;
extern uint8_t animParam;
extern uint8_t sleepTimeoutMin;
extern uint8_t packetSeq;

// Runtime state (defined in main.cpp)
extern LedState currentLedState;
extern unsigned long lastActivityTime;
extern unsigned long stateTimer;
extern bool expectingResponse;
extern bool connectionEstablished;
extern bool sleepRequested;
extern bool otaRequested;
extern uint8_t receiverMac[];

void goToSleep();

#endif // MAIN_H
