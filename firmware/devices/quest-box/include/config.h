#pragma once
#include <Arduino.h>

/* ==========================================================================
 * QuestBox Hardware & System Configuration
 * ========================================================================== */

// --- Firmware Metadata ---
#define FW_VERSION_MAJOR 2
#define FW_VERSION_MINOR 0

// --- ESP32-S3 I2C Bus Pins ---
#define I2C_SDA_PIN          8   // Hardware SDA
#define I2C_SCL_PIN          9   // Hardware SCL

// --- PN532 RFID/NFC Module Pins ---
#define PN532_IRQ_PIN        10  // PN532 IRQ interrupt pin
#define PN532_RESET_PIN      11  // PN532 RST pin (-1 if unmanaged)

// --- Stepper Motor Driver (A4988 / DRV8825 / TMC2208/2209) ---
#define STEPPER_ENABLE_PIN   4   // ENABLE pin (Active LOW: LOW=Driver ON, HIGH=Driver OFF/Cool)
#define STEPPER_STEP_PIN     5   // STEP pulse pin
#define STEPPER_DIR_PIN      6   // DIR direction pin
#define STEPPER_DIR_INVERTED true // Invert direction pin logic (true = flip CW/CCW)

// --- Calibration / Bottom Limit Switch ---
#define LIMIT_SWITCH_PIN     7   // Bottom limit switch (INPUT_PULLUP, pressed = LOW)

// --- Addressable RGB LEDs (WS2812B / NeoPixel) ---
#define NEOPIXEL_PIN         12  // Data pin for WS2812B LED strip
#define LEDS_PER_RING        7   // 6 outer ring LEDs + 1 center LED
#define NUM_RINGS            2   // 2 round LED modules chained sequentially
#define NUM_LEDS             (LEDS_PER_RING * NUM_RINGS) // 14 addressable LEDs total
#define RING_CIRCLE_LEDS     6   // Outer perimeter circle LEDs (indices 0..5 in each module)
#define RING_CENTER_LED_IDX  6   // Center LED index in each module (last LED)

// --- PCF8574 8-Channel Lock Relay Expander ---
#define PCF8574_I2C_ADDR       0x20
#define NUM_LOCK_CHANNELS      8   // P0..P7 on PCF8574 map to Locks 1..8
#define DEFAULT_RFID_LOCK_CH   0   // Channel triggered by RFID card (Lock 1)

// --- Relay & Solenoid Lock Configuration ---
// Most 8-channel relay boards are ACTIVE-LOW (triggered by LOW / GND).
#define RELAY_ACTIVE_LOW       true

// Electromagnetic / Solenoid Lock Thermal Protection:
// Solenoid locks overheat and burn out if energized continuously.
// The system allows customizable pulses up to MAX_LOCK_PULSE_MS (800ms) with cooldown.
#define DEFAULT_LOCK_PULSE_MS  500    // Default unlock pulse (500 ms: strong retraction to overcome latch friction)
#define MAX_LOCK_PULSE_MS      800    // Safety ceiling (max 800 ms to protect solenoid coil)
#define LOCK_COOLDOWN_MS       300    // Minimum cooldown delay between pulses per channel (ms)

// --- Startup Door Pulse Configuration ---
// Sequentially pulses each door open during system boot to avoid current surge
#define STARTUP_DOOR_PULSE_ENABLED  false // Disabled to prevent unintended clicking on boot
#define STARTUP_DOOR_PULSE_MS       500   // Pulse duration per door during startup (500 ms)
#define STARTUP_DOOR_INTERVAL_MS    200   // Pause between doors to protect power rail (ms)

// --- Sequential Pulse Configuration (Power Rail Protection) ---
// When unlocking multiple doors or all doors, pulse each lock sequentially ("side by side")
// so the power rail only ever supplies current to a single solenoid at any time.
#define DOOR_SEQUENCE_INTERVAL_MS   150   // Pause between sequential door pulses (allows rail capacitor recharge)

// --- Stepper Motion Settings ---
#define STARTUP_MOTOR_HOMING_ENABLED false // Disabled: homing must be triggered manually from web portal
#define HOMING_TIMEOUT_MS            120000 // Safety timeout if switch is never hit (2 minutes)
#define STARTUP_HOMING_TIMEOUT_MS    HOMING_TIMEOUT_MS
#define MOTOR_MAX_SPEED       500.0f   // Steps / sec (matches homing calibration speed for reliable torque)
#define MOTOR_ACCELERATION    600.0f   // Steps / sec^2 (smooth acceleration curve)
#define HOMING_SPEED          -500.0f  // Direction towards bottom limit switch
#define HOMING_BACKOFF_STEPS  200      // Steps to back off switch after zeroing
#define MOTOR_BOTTOM_POS      200      // Bottom safe position after calibration (steps)
#define MOTOR_TOP_POS         21200    // Highest safe top position (steps)
#define MOTOR_IDLE_HOLD_MS    300      // Keep holding torque for 300ms after move settles before disabling

// --- Lock Bitmasks (bit 0 = Lock 1, bit 7 = Lock 8) ---
#define LOCK_1 (1 << 0) // 0x01
#define LOCK_2 (1 << 1) // 0x02
#define LOCK_3 (1 << 2) // 0x04
#define LOCK_4 (1 << 3) // 0x08
#define LOCK_5 (1 << 4) // 0x10
#define LOCK_6 (1 << 5) // 0x20
#define LOCK_7 (1 << 6) // 0x40
#define LOCK_8 (1 << 7) // 0x80
#define LOCK_ALL (0xFF) // All 8 locks

// --- Authorized RFID Cards & Lock Association ---
// Generic M:N mapping: one or more cards can open one or more locks
struct CardMapping {
  const char *label; // Human-readable card name
  uint8_t uid[7];    // Tag UID bytes (4 or 7 bytes)
  uint8_t uidLen;    // Length in bytes (4 for Mifare Classic, 7 for Ultralight)
  uint8_t lockMask;  // Which lock(s) this card pulses open
};

// Default authorized cards initialized empty so user can register their own
// cards during setup
const CardMapping AUTHORIZED_CARDS[] = {};
const size_t NUM_AUTHORIZED_CARDS = 0;
