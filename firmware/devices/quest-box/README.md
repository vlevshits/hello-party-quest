# QuestBox - ESP32-S3 (N16R8)

Complete hardware controller and firmware for the **QuestBox** project, running on the **ESP32-S3 N16R8** (16 MB Flash, 8 MB Octal PSRAM).

This system integrates:
- **Dual UPS Power System** (Dedicated 5V Logic/Relay rail + Dedicated 12V Stepper Motor rail with independent power switches).
- **PN532 RFID/NFC Reader** over I2C for quest card authentication.
- **PCF8574 I2C I/O Expander** controlling magnetic lock / solenoid relays and status indicators.
- **NEMA 17 Stepper Motor** with linear platform drive, driven via A4988/DRV8825/TMC2208 stepper driver.
- **Bottom Calibration Limit Switch** for automatic zeroing/homing of the platform.
- **WS2812B Addressable RGB LEDs** (3-pin: 5V, GND, DATA) for quest effects and state feedback.
- **Built-in Wi-Fi Web Portal & Captive Portal** for direct smartphone/laptop control without an external Wi-Fi router.

---

## Table of Contents
1. [Project Structure & Architecture](#project-structure--architecture)
2. [System Architecture & Power Distribution](#system-architecture--power-distribution)
   - [Dual UPS Design](#dual-ups-design)
   - [Power Switches Configuration](#power-switches-configuration)
   - [Common Ground (GND) Requirement](#common-ground-gnd-requirement)
3. [Pinout & Wiring Map](#pinout--wiring-map)
   - [ESP32-S3 Master Pin Table](#esp32-s3-master-pin-table)
   - [Stepper Motor Driver (A4988 / DRV8825 / TMC2208)](#stepper-motor-driver-a4988--drv8825--tmc2208)
   - [Bottom Limit / Calibration Switch](#bottom-limit--calibration-switch)
   - [Addressable RGB LEDs (WS2812B / NeoPixel)](#addressable-rgb-leds-ws2812b--neopixel)
   - [PN532 RFID/NFC Module (I2C)](#pn532-rfidnfc-module-i2c)
   - [PCF8574 I/O Expander & Relays](#pcf8574-io-expander--relays)
4. [Complete System Schematic Diagram](#complete-system-schematic-diagram)
5. [Calibration & Motor Homing Logic](#calibration--motor-homing-logic)
6. [Web Control Portal & Captive Portal](#web-control-portal--captive-portal)
   - [Connecting to Wi-Fi](#connecting-to-wi-fi)
   - [REST API Endpoints](#rest-api-endpoints)
7. [Critical ESP32-S3 N16R8 Hardware Rules](#critical-esp32-s3-n16r8-hardware-rules)
8. [Building, Flashing & Monitoring](#building-flashing--monitoring)

---

## Project Structure & Architecture

The codebase is organized into modular subsystems:

```
QuestBox-ESP32/
├── include/
│   └── config.h            # Centralized GPIO pins, Wi-Fi credentials, speeds, and constants
├── src/
│   ├── RelayManager.h/.cpp # PCF8574 expander, relay lock toggles, timed pulses, heartbeat LED
│   ├── MotorManager.h/.cpp # NEMA 17 AccelStepper driver, bottom homing, limit switch, endstop
│   ├── LedManager.h/.cpp   # WS2812B addressable LED animations (Breathe, Unlocked, Denied, Chase)
│   ├── RfidManager.h/.cpp  # PN532 I2C non-blocking polling, tag UID authorization & dynamic registry
│   ├── WebPortal.h/.cpp    # Wi-Fi SoftAP, DNS Captive Portal, LittleFS file server & REST APIs
│   └── main.cpp            # High-level coordinator initializing subsystems and main event loop
├── ui/                     # Modern React + Vite + Tailwind CSS dashboard web app
├── data/                   # Compiled static web assets uploaded to ESP32 LittleFS flash
└── platformio.ini          # PlatformIO environment, build flags, and library dependencies
```

---

## System Architecture & Power Distribution

```
[ 5V UPS Module ] ---> [ Switch 1: Logic Power ] ---> +5V Rail ---> ESP32-S3 (VIN pin)
                                                               ---> Relay Module (VCC)
                                                               ---> WS2812B LEDs (+5V)

[ 12V UPS Module ] --> [ Switch 2: Motor Power ] ---> +12V Rail --> Stepper Driver (VMOT)
                                                                    (With 100µF capacitor)

[ COMMON GND ] ===================================================> Connects ALL GNDs together!
```

### Dual UPS Design
1. **5V UPS Module (Logic & Relays & LEDs)**:
   - Powers the ESP32-S3 via its **5V / VIN** pin (the on-board regulator steps this down to 3.3V for the MCU, PN532, and PCF8574).
   - Powers the **Relay Module** coil (relays require 5V to reliably pull in).
   - Powers the **WS2812B Addressable LEDs** (WS2812B LEDs require 5V $V_{DD}$ for full brightness).
2. **12V UPS Module (NEMA 17 Stepper Motor)**:
   - Powers the stepper motor coils through the driver adapter board **`VMOT`** pin.
   - Steppers draw high current surges and generate inductive flyback noise. Isolating the motor on its own 12V UPS prevents voltage sags and reboots on the ESP32-S3!

### Power Switches Configuration
- **Power Switch 1 (Main Logic Switch)**:
  - SPST toggle or rocker switch rated for at least 3A.
  - Placed on the positive **+5V wire** between the 5V UPS output and the 5V distribution rail.
  - Allows turning off the microcontroller, relays, and LEDs without unplugging the battery.
- **Power Switch 2 (Motor Power Switch)**:
  - SPST toggle switch rated for at least 3A (12V DC).
  - Placed on the positive **+12V wire** between the 12V UPS output and the stepper driver `VMOT` input.
  - Allows de-energizing the stepper motor during testing, software updates, or when manual platform movement is needed.

### Common Ground (GND) Requirement
> [!IMPORTANT]
> The **GND (-)** terminals of the 5V UPS and 12V UPS **MUST BE CONNECTED TOGETHER** to form a single common system ground!
> All logic signals (`STEP`, `DIR`, `ENABLE`, `SDA`, `SCL`, `DATA`) require a common ground reference to function reliably.

---

## Pinout & Wiring Map

### ESP32-S3 Master Pin Table

All connections are grouped safely on the ESP32-S3 DevKit headers, completely avoiding the internal Octal SPI Flash/PSRAM pins (GPIO 33–37).

| ESP32-S3 Pin | Function | Connects To | Voltage Level | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **VIN / 5V** | 5V Power In | 5V UPS (via Switch 1) | 5.0V DC | Powers board via internal 3.3V LDO |
| **3V3** | 3.3V Power Out| PN532 `VCC`, PCF8574 `VCC`, Stepper `VDD` | 3.3V DC | Peripheral logic power |
| **GND** | Ground | Common Ground Rail | 0V | Tie all module grounds here |
| **GPIO 4** | Output | Stepper Driver `ENABLE`| 3.3V Logic | Active-LOW (LOW=On, HIGH=Off) |
| **GPIO 5** | Output | Stepper Driver `STEP` | 3.3V Logic | Step pulse signal |
| **GPIO 6** | Output | Stepper Driver `DIR` | 3.3V Logic | Direction signal |
| **GPIO 7** | Input (Pullup)| Bottom Limit Switch | 3.3V Logic | Closes to GND when platform is at bottom |
| **GPIO 8** | I2C SDA | PN532 `SDA` & PCF8574 `SDA` | 3.3V Logic | I2C Data bus |
| **GPIO 9** | I2C SCL | PN532 `SCL` & PCF8574 `SCL` | 3.3V Logic | I2C Clock bus |
| **GPIO 10** | Input (IRQ) | PN532 `IRQ` | 3.3V Logic | Card detection interrupt |
| **GPIO 11** | Output | PN532 `RST` | 3.3V Logic | Hardware reset |
| **GPIO 12** | Output | WS2812B LEDs `DATA` | 3.3V Logic | Use 330Ω–470Ω series resistor |

---

### Stepper Motor Driver (A4988 / DRV8825 / TMC2208)

The driver adapter board connects to the 12V UPS for motor power and to the ESP32-S3 for logic control.

| Driver Pin | Connects To | Description / Rules |
| :--- | :--- | :--- |
| **VMOT** | **+12V Rail** (from 12V UPS via Switch 2) | Motor power supply (8V–35V). |
| **GND (Motor)** | **Common GND** | **Crucial:** Place a **100µF 25V+ electrolytic capacitor** across `VMOT` and `GND` right at the driver pins! |
| **VDD / VIO** | **ESP32-S3 3V3** | Logic power. Setting VDD to 3.3V ensures 3.3V logic compatibility with ESP32-S3. |
| **GND (Logic)** | **Common GND** | Logic Ground. |
| **ENABLE** | **ESP32-S3 GPIO 4** | LOW = Motor coils energized; HIGH = Motor freewheels (keeps motor cool when idle). |
| **STEP** | **ESP32-S3 GPIO 5** | Each HIGH pulse moves the motor one step (or microstep). |
| **DIR** | **ESP32-S3 GPIO 6** | HIGH = Upward, LOW = Downward (reversed if needed). |
| **1A, 1B** | **NEMA 17 Coil A** (e.g. Black & Green wires) | Phase A of stepper. |
| **2A, 2B** | **NEMA 17 Coil B** (e.g. Red & Blue wires) | Phase B of stepper. |
| **RESET & SLEEP**| Connect together (on A4988 / DRV8825) | Required so driver does not stay in sleep mode. |
| **MS1, MS2, MS3**| 3.3V or GND (Microstep selection) | Configure for desired microstepping (e.g., 1/8 or 1/16 step). |

---

### Bottom Limit / Calibration Switch

Used to calibrate the lowest position of the moving platform.
- **Switch Type**: Normally Open (NO) microswitch or push-button.
- **Wiring**:
  - Terminal 1 (Common / NO) $\rightarrow$ **ESP32-S3 GPIO 7**
  - Terminal 2 (GND) $\rightarrow$ **Common GND**
- **Operation**:
  - The internal pull-up resistor on GPIO 7 holds the pin at `HIGH` (3.3V).
  - When the platform reaches the lowest position, it physically depresses the switch, pulling GPIO 7 to `LOW` (GND).

---

### Addressable RGB LEDs (WS2812B / NeoPixel)

Configured for two round 7-LED modules connected in series (14 LEDs total, 6 outer perimeter LEDs + 1 center LED each):
- **VCC (+5V)** $\rightarrow$ **+5V Rail** (from 5V UPS). *Do NOT power strip from the ESP32 3.3V pin!*
- **GND** $\rightarrow$ **Common GND**.
- **DATA IN (DIN)** $\rightarrow$ **ESP32-S3 GPIO 12** via a **330Ω to 470Ω** series resistor (protects the first LED's data input).
- *(Recommended)* Place a **100µF–470µF** capacitor across the 5V and GND lines near the LED modules to prevent startup voltage surges.

#### LED Visual Feedback States (Synchronized Across Both Modules)
| System State | Color / Animation |
| :--- | :--- |
| **Standby / Idle** | Synchronized gentle Cyan/Blue breathing wave with luminous center core |
| **Access Granted (RFID Match / Web Unlock)** | Synchronized Bright Emerald Green with white-green center |
| **Access Denied (Unauthorized RFID Tag)** | Synchronized Warning Red (for 2.5 seconds) |
| **Platform Moving (Up / Down)** | Synchronized Rotary amber comet spinning around the 6 outer LEDs with illuminated center |
| **Calibrating / Homing** | Synchronized flashing Amber beacon (250ms interval) |
| **Custom Web Color** | User-selected color applied across both modules |

---

### PN532 RFID/NFC Module (I2C)

1. **DIP Switches**: `CH1 = ON (1)`, `CH2 = OFF (0)` (I2C mode).
2. **Wiring**:
   - `VCC` $\rightarrow$ **ESP32-S3 3V3** (keeps I2C logic at 3.3V).
   - `GND` $\rightarrow$ **Common GND**.
   - `SDA` $\rightarrow$ **ESP32-S3 GPIO 8**.
   - `SCL` $\rightarrow$ **ESP32-S3 GPIO 9**.
   - `IRQ` $\rightarrow$ **ESP32-S3 GPIO 10**.
   - `RST` $\rightarrow$ **ESP32-S3 GPIO 11**.

#### 3. Flexible Card-to-Lock Mapping (M:N Association)
The firmware supports generic **M:N card-to-lock mapping**:
- Multiple cards / duplicates can open the same lock.
- A single card can open multiple locks simultaneously (e.g. `LOCK_1 | LOCK_2`).
- A master card can open all locks (`LOCK_ALL`).

Configure your cards in [`include/config.h`](include/config.h):
```cpp
const CardMapping AUTHORIZED_CARDS[] = {
    // Label, UID bytes, Length, Locks to pulse
    { "Room Key 1",         { 0x8A, 0xC0, 0x3B, 0x03 }, 4, LOCK_1 },
    { "Room Key 1 (Backup)",{ 0x12, 0x34, 0x56, 0x78 }, 4, LOCK_1 },
    { "Double Chest",       { 0xAA, 0xBB, 0xCC, 0xDD }, 4, LOCK_2 | LOCK_3 },
    { "Grand Master Key",   { 0xEE, 0xFF, 0x00, 0x11 }, 4, LOCK_ALL }
};
```

---

### PCF8574 I/O Expander & 8-Channel Relay Module

1. **Hardware Address**: Jumper pins `A0=GND`, `A1=GND`, `A2=GND` $\rightarrow$ I2C address `0x20`.
2. **Wiring**:
   - `VCC` $\rightarrow$ **ESP32-S3 3V3**
   - `GND` $\rightarrow$ **Common GND**
   - `SDA` $\rightarrow$ **ESP32-S3 GPIO 8** (shared with PN532)
   - `SCL` $\rightarrow$ **ESP32-S3 GPIO 9** (shared with PN532)
   - `P0` $\rightarrow$ Relay Module `IN1` (Lock 1)
   - `P1` $\rightarrow$ Relay Module `IN2` (Lock 2)
   - `P2` $\rightarrow$ Relay Module `IN3` (Lock 3)
   - `P3` $\rightarrow$ Relay Module `IN4` (Lock 4)
   - `P4` $\rightarrow$ Relay Module `IN5` (Lock 5)
   - `P5` $\rightarrow$ Relay Module `IN6` (Lock 6)
   - `P6` $\rightarrow$ Relay Module `IN7` (Lock 7)
   - `P7` $\rightarrow$ Relay Module `IN8` (Lock 8)

#### 3. Electromagnetic Lock Safety & Solenoid Burnout Protection
> [!CAUTION]
> **Electromagnetic / Solenoid locks MUST NOT be powered continuously!**
> Standard 12V / 5V solenoid lock catches are designed for short intermittent duty cycles (10% max). If energized continuously for more than 10–15 seconds, the internal copper coil rapidly overheats, melts the winding insulation, and permanently burns out.
>
> **Firmware Protection Built-in:**
> - **Pulse-Only Activation**: Permanent "ON" and "Toggle" functions have been intentionally removed from both the RFID handler and the Web Portal.
> - **Auto-Shutoff Timer**: Any unlock request triggers a temporary pulse (default **250 ms**, configurable via `DEFAULT_LOCK_PULSE_MS`).
> - **Startup Door Pulse Sequence**: Automatically cycles each door open sequentially on boot (`STARTUP_DOOR_PULSE_ENABLED`, 250ms per door with 150ms gap) to unlatch doors and test solenoids without drawing simultaneous peak currents.
> - **Startup Motor Homing**: Automatically homes the NEMA 17 stepper downwards to the bottom limit switch on boot (`STARTUP_MOTOR_HOMING_ENABLED`, zeroing position and backing off 100 steps).
> - **Hard Safety Ceiling**: All pulses are strictly capped at **1000 ms** (`MAX_LOCK_PULSE_MS`).
> - **Flyback Diode Requirement**: Always install a flyback diode (e.g. 1N4007 or 1N5819) across each solenoid lock's terminals (cathode with stripe to 12V positive, anode to negative) to quench the large inductive back-EMF spike produced when the relay opens.

---

## Complete System Schematic Diagram

```mermaid
flowchart TD
    subgraph UPS_POWER["Dual UPS Power Subsystem"]
        UPS5["5V UPS Module"]
        UPS12["12V UPS Module"]
        SW1["Switch 1: Logic Power (5V)"]
        SW2["Switch 2: Motor Power (12V)"]
        RAIL5["+5V Distribution Rail"]
        RAIL12["+12V Distribution Rail"]
        CGND["COMMON GROUND (GND)"]

        UPS5 -->|5V Positive| SW1 --> RAIL5
        UPS12 -->|12V Positive| SW2 --> RAIL12
        UPS5 -.->|GND| CGND
        UPS12 -.->|GND| CGND
    end

    subgraph MCU["ESP32-S3-DevKitC-1 N16R8"]
        VIN["VIN (5V In)"]
        V33["3.3V Out"]
        MGND["GND"]
        G4["GPIO 4 (ENABLE)"]
        G5["GPIO 5 (STEP)"]
        G6["GPIO 6 (DIR)"]
        G7["GPIO 7 (LIMIT SWITCH)"]
        G8["GPIO 8 (SDA)"]
        G9["GPIO 9 (SCL)"]
        G10["GPIO 10 (IRQ)"]
        G11["GPIO 11 (RESET)"]
        G12["GPIO 12 (LED DATA)"]
    end

    subgraph STEPPER_SYS["NEMA 17 Stepper Subsystem"]
        DRIVER["Driver (A4988/TMC2208)"]
        CAP["100uF Buffer Cap"]
        MOTOR["NEMA 17 Stepper Motor"]
        LSWITCH["Bottom Limit Switch (NO)"]

        DRIVER --> MOTOR
    end

    subgraph I2C_PERIPH["I2C Bus & 8-Channel Relay Module"]
        PN532["PN532 NFC/RFID (0x48)"]
        PCF["PCF8574 Expander (0x20)"]
        RELAYS["8-Channel Relay Module (IN1..IN8)"]
        LOCKS["8x Electromagnetic Solenoid Locks"]

        PCF -->|P0..P7| RELAYS
        RELAYS --> LOCKS
    end

    subgraph LIGHTS["Addressable Lighting"]
        WSLED["WS2812B 2x Round Modules (14 LEDs)"]
    end

    %% Power Connections
    RAIL5 ==> VIN
    RAIL5 ==> RELAY
    RAIL5 ==> WSLED
    RAIL12 ==> DRIVER
    CAP --- DRIVER
    CGND ==> MGND
    CGND ==> DRIVER
    CGND ==> RELAY
    CGND ==> WSLED
    CGND ==> PN532
    CGND ==> PCF
    CGND ==> LSWITCH

    %% Logic 3.3V Power
    V33 --> PN532
    V33 --> PCF
    V33 --> DRIVER

    %% Stepper Control
    G4 --> DRIVER
    G5 --> DRIVER
    G6 --> DRIVER
    LSWITCH --> G7

    %% I2C Bus
    G8 --> PN532
    G8 --> PCF
    G9 --> PN532
    G9 --> PCF
    G10 --> PN532
    G11 --> PN532

    %% LED Data
    G12 -->|330 Ohm| WSLED
```

---

## Calibration & Motor Homing Logic

When the platform is powered on or calibrated:
1. **Initiation**: Triggered either via the Web Portal (`/api/motor?action=home`) or automatically on boot.
2. **Downward Movement**: The motor turns in the downward direction (`HOMING_SPEED = -400` steps/s) while the LEDs flash yellow.
3. **Switch Trigger**: When the platform reaches the lowest position, it contacts the bottom limit switch, pulling `GPIO 7` to `LOW`.
4. **Zeroing**:
   - The motor stops immediately.
   - Position is set to `0` (`stepper.setCurrentPosition(0)`).
   - System state is set to `isCalibrated = true`.
   - The motor backs up 60 steps upward to relieve mechanical tension on the microswitch.
5. **Safety Endstop**: During any subsequent downward moves, if `GPIO 7` reads `LOW`, the motor immediately halts to protect mechanics.

---

## Web Control Portal & Captive Portal

The ESP32-S3 hosts its own Wi-Fi Access Point and captive DNS server. No router or internet connection is required.

### Connecting to Wi-Fi
1. On your smartphone or laptop, open Wi-Fi settings.
2. Connect to:
   - **SSID**: `QuestBox-Control`
   - **Password**: `questpassword`
3. A captive portal popup should appear automatically. If not, open your browser and go to:
   - **`http://192.168.4.1`** (or `http://questbox.local`)

### Dashboard Features
- **Electromagnetic Lock Controller**:
  - Live state badge (`LOCKED` / `UNLOCKED (PULSING...)` with countdown timer).
  - **Unlock (2s)** and **Unlock (4s)** pulse buttons (automatically re-locks to protect coils).
  - **Lock Now** emergency abort button.
- **Stepper Motor & Calibration**:
  - Current position display in steps.
  - Limit switch state (`TRIGGERED` / `OPEN`).
  - **Calibrate (Home Bottom)** button.
  - **Move Up (+500)** and **Move Down (-500)** buttons.
  - **Emergency Stop** button.
- **RFID Scanner Monitor**:
  - Shows last scanned card UID.
  - Real-time authorization status (`ACCESS GRANTED` / `ACCESS DENIED`).
- **WS2812B LED Control**:
  - Mode switches (Breathe, Success Green, Denied Red).
  - Integrated interactive color picker for custom ambient quest lighting.

### REST API Endpoints
All dashboard actions use asynchronous REST endpoints:
- `GET /api/status`: Returns current telemetry (`unlocked`, `remainingMs`, `motorPos`, `calibrated`, `limitSwitch`, `lastUid`, `lastAuthorized`, `freeHeap`).
- `POST /api/relay?action=pulse&duration=3000`: Pulses unlock for specified milliseconds (clamped to max 5000ms).
- `POST /api/relay?action=lock`: Immediately de-energizes the solenoid.
- `POST /api/motor?action=home`: Starts homing sequence towards bottom limit switch.
- `POST /api/motor?action=top`: Moves platform to highest safe position (`MOTOR_TOP_POS = 21200` steps).
- `POST /api/motor?action=bottom`: Moves platform to bottom calibrated position (`MOTOR_BOTTOM_POS = 200` steps).
- `POST /api/motor?action=moveTo&position=10000`: Moves to arbitrary absolute step position.
- `POST /api/motor?action=move&steps=500`: Moves relative steps.
- `POST /api/motor?action=stop`: Halts motor and disables driver.
- `POST /api/led?mode=solid&r=0&g=150&b=255`: Sets custom RGB color.

---

## Critical ESP32-S3 N16R8 Hardware Rules

1. **NEVER USE GPIO 33, 34, 35, 36, 37**:
   - On the N16R8 module, these pins connect internally to the **Octal SPI Flash & PSRAM**. Touching these pins will crash the board or corrupt flash memory.
2. **3.3V Logic Compliance**:
   - ESP32-S3 inputs are **not 5V tolerant**. Always power the PN532 and PCF8574 from **3.3V**.
3. **Stepper Driver Capacitor**:
   - Always install a **100µF capacitor** between `VMOT` and `GND` at the stepper driver board. Missing this capacitor can cause inductive voltage spikes that destroy the driver when switching on 12V.

---

## Building, Flashing & Monitoring

### 1. Build Firmware
```bash
pio run
```

### 2. Upload to ESP32-S3
Connect your ESP32-S3 via USB cable and run:
```bash
pio run --target upload
```

### 3. Open Serial Monitor (115200 baud)
```bash
pio device monitor -b 115200
```
