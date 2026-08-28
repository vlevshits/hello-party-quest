# System Architecture & Technical Design

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.5  
> **Target Platforms**: iPadOS (iOS 17+), macOS (12+), ESP32-WROOM-32 (Hub), ESP32-C3 SuperMini (Wireless Button Remotes)

---

## 1. High-Level Architecture Overview

**Hello Party Quest** is a low-latency, multi-tier interactive game show hardware and software ecosystem. It bridges physical wireless buzzer buttons to an operator host application and an external spectator projector screen with sub-5ms round-trip latency.

The system is organized into three distinct tiers:
1. **Wireless Controller Tier (Peripherals)**: Battery-powered ESP32-C3 SuperMini remotes equipped with arcade buttons, addressable WS2812B RGB LED rings, and RTC deep sleep power management.
2. **Hardware Gateway Tier (Receiver Hub)**: An ESP32-WROOM-32 microcontroller operating in Wi-Fi Station mode on locked Channel 1 (`DE:AD:BE:EF:32:01`). It bridges peer-to-peer **ESP-NOW** radio packets to the host via **USB Serial** (115200 Baud) or **Bluetooth Low Energy (BLE)** using the Nordic UART Service (NUS).
3. **Host Application & Presentation Tier**: A cross-platform **Tauri v2** application (Rust backend + React 18 frontend) that handles game state machines, scoring, audio synthesis, multi-window projector mirroring, and OS hotkey macro injection.

```mermaid
flowchart TD
    subgraph Presentation ["Host Presentation Layer (Tauri v2 + React 18)"]
        AdminConsole["Host Control Center (iPad / Mac)"]
        ProjectorWindow["Spectator Projector Display (AirPlay / HDMI)"]
        SoundEngine["Web Audio Polyphonic Synthesizer"]
    end

    subgraph HostBackend ["Host Backend Layer (Rust / Tokio / Btleplug)"]
        SerialDriver["SerialPort Driver (115200 Baud 8N1)"]
        BleDriver["CoreBluetooth NUS BLE Driver"]
        MacroEngine["Enigo Keystroke Macro Injector"]
        StateDispatcher["Event Dispatcher & IPC Bridge"]
    end

    subgraph ReceiverHub ["Hardware Routing Gateway (ESP32-WROOM-32)"]
        BleNusServer["BLE GATT NUS Server"]
        UsbUartBridge["CP2102/CH340 USB-UART"]
        NvsRegistry["NVS Device Registry (Preferences.h)"]
        EspNowRouter["ESP-NOW Radio Engine (Channel 1)"]
    end

    subgraph WirelessControllers ["Wireless Button Boxes (ESP32-C3 SuperMini)"]
        Box1["Button Box #1\nGPIO 3 (In) + GPIO 4 (WS2812 32-LED)"]
        Box2["Button Box #2\nGPIO 3 (In) + GPIO 4 (WS2812 32-LED)"]
        BoxN["Button Box #N\nGPIO 3 (In) + GPIO 4 (WS2812 32-LED)"]
    end

    AdminConsole <-->|IPC Events / State Sync| StateDispatcher
    ProjectorWindow <-->|Local Web Broadcast / Multi-Window| StateDispatcher
    SoundEngine <-->|Trigger Audio Events| AdminConsole

    StateDispatcher <-->|Read / Write Thread| SerialDriver
    StateDispatcher <-->|Tokio Stream Task| BleDriver
    StateDispatcher -->|OS Accessibility Keystrokes| MacroEngine

    SerialDriver <-->|USB Serial Cable (macOS)| UsbUartBridge
    BleDriver <-->|BLE 2.4 GHz NUS (iPadOS/macOS)| BleNusServer

    UsbUartBridge <--> EspNowRouter
    BleNusServer <--> EspNowRouter
    EspNowRouter <--> NvsRegistry

    EspNowRouter <-->|ESP-NOW Radio <5ms| Box1
    EspNowRouter <-->|ESP-NOW Radio <5ms| Box2
    EspNowRouter <-->|ESP-NOW Radio <5ms| BoxN
```

---

## 2. Event Flow & Sequence Diagrams

### 2.1. Physical Button Press to UI & Projector Render

When a player hits an arcade button, the signal transitions from hardware interrupt to network packet, host dispatcher, sound synthesizer, and synchronized multi-window render within milliseconds:

```mermaid
sequenceDiagram
    autonumber
    actor Player
    participant Box as Button Box (ESP32-C3)
    participant Hub as Receiver Hub (ESP32)
    participant Rust as Tauri Rust Backend
    participant React as React Host Console
    participant Projector as Projector View
    participant Audio as Web Audio Engine

    Player->>Box: Presses Arcade Button (GPIO 3 LOW)
    Box->>Box: FastLED flash yellow (STATE_PRESSED)
    Box->>Hub: ESP-NOW button_box_packet_t (box_id: 1, status: 1)
    Hub->>Hub: Check NVS lock status & register MAC
    Hub->>Rust: Serial/BLE line "BOX_ID:1:STATUS:PRESSED\n"
    Rust->>Rust: handle_serial_line() parses packet
    Rust->>React: emit("button-event", { box_id: 1, status: "PRESSED" })
    
    rect rgb(20, 30, 50)
        Note over React,Projector: State Machine & Multi-Window Processing
        React->>React: Mode FSM Evaluates Trigger (FirstWin / Quiz Buzz)
        React->>Audio: soundEngine.playSfx(SoundEffectType.Buzzer)
        React->>Rust: send_serial_cmd("LOCK_OTHERS:1\n")
        Rust->>Hub: Writes command over Serial/BLE
        Hub->>Box: ESP-NOW receiver_packet_t (cmd: 2 [LOCK], box_id: 2..N)
        React->>Projector: Broadcast state update (winnerId: 1, timers)
        Projector->>Projector: Renders winner banner & triggers CSS animations
    end
```

### 2.2. Host Command & Visual Feedback Flow

```mermaid
sequenceDiagram
    autonumber
    actor Host as Game Master (Host)
    participant React as React Host Console
    participant Rust as Tauri Rust Backend
    participant Hub as Receiver Hub (ESP32)
    participant Box as Button Box (ESP32-C3)

    Host->>React: Selects "Color Match" & clicks "Start Round"
    React->>React: Assigns random palette colors across active boxes
    React->>Rust: send_serial_cmd("SET_COLOR:1:255,0,0\n")
    Rust->>Hub: Serial/BLE "SET_COLOR:1:255,0,0\n"
    Hub->>Hub: Updates NVS memory cache (r_1, g_1, b_1)
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 1, r: 255, g: 0, b: 0, assigned_id: 1)
    Box->>Box: FastLED updates frame buffer -> Solid Red Glow
    React->>Rust: send_serial_cmd("UNLOCK_ALL\n")
    Rust->>Hub: Serial/BLE "UNLOCK_ALL\n"
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 3 [UNLOCK])
    Box->>Box: isLocked = false -> Breathing LED animation
```

---

## 3. Subsystem Architecture

### 3.1. Firmware Architecture (`firmware-receiver` & `firmware-button-box`)

#### A. Button Box Firmware (`firmware-button-box`)
* **Pin Mapping**:
  * `BUTTON_PIN`: GPIO 3 (Active `LOW`, configured with internal `INPUT_PULLUP`).
  * `LED_PIN`: GPIO 4 (Connected to WS2812 addressable LED strip array, 32 LEDs).
* **Power Management & RTC Memory**:
  * Utilizes ESP32-C3 RTC slow memory attributes (`RTC_DATA_ATTR`) for state retention across deep sleep:
    * `RTC_DATA_ATTR bool isLocked;`
    * `RTC_DATA_ATTR uint8_t ledR, ledG, ledB;`
    * `RTC_DATA_ATTR uint8_t boxId;`
  * After 10 minutes (`600,000 ms`) of zero activity, the microcontroller shuts down Wi-Fi, clears FastLED buffers, arms `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)`, and enters ultra-low-power deep sleep (< 15 µA).
  * Waking from GPIO immediately triggers the button press callback and transmits the upstream packet without requiring Wi-Fi association delays.
* **Debouncing & FastLED Animation Engine**:
  * 50 ms debounce threshold for physical contacts.
  * FastLED sine-wave breathing effect `beatsin8(15, 15, 110)` in `STATE_IDLE`.

#### B. Receiver Hub Firmware (`firmware-receiver`)
* **Radio Engine**: Wi-Fi Station mode locked to Channel 1 with hardware MAC `DE:AD:BE:EF:32:01`.
* **Non-Volatile Storage (NVS)**: Uses Arduino `Preferences` library under namespace `receiver-hub` to store registration records for up to `MAX_DEVICES = 10` devices (`act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`).
* **Dual Transports**:
  * CP2102/CH340 USB-UART bridge at 115200 Baud.
  * BLE GATT Server advertising as `QuestHub-Receiver` with Nordic Semiconductor UART Service UUID.

---

### 3.2. Host Rust Backend (`host-app/src-tauri`)

The native Rust layer provides high-performance asynchronous I/O and OS integration:

| Module | Implementation | Description |
| :--- | :--- | :--- |
| [`serial.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/serial.rs) | `serialport` crate | Manages USB serial connections at 115200 Baud on macOS. Spawns a dedicated OS thread with `BufReader` to parse lines ending in `\n` and dispatches `serial-rx` and `button-event` Tauri events. |
| [`ble.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/ble.rs) | `btleplug` crate | Handles cross-platform CoreBluetooth BLE communication on iPadOS and macOS. Scans for Nordic UART Service UUIDs, subscribes to TX notifications, and chunks outgoing RX commands. |
| [`macros.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/macros.rs) | `enigo` crate | Translates hardware button clicks into OS keystrokes/hotkeys (e.g., `Cmd+Space`, `F5`, `1-9`). Includes macOS Accessibility permission validation via `AXIsProcessTrusted()` to prevent crashes. |
| [`lib.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/lib.rs) | Tauri Runtime | Configures multi-window instances (`main` console and `projector` screen), system tray integration, and native file dialogs. |

---

### 3.3. React Frontend & State Management (`host-app/src`)

The frontend application follows a modular, reactive architecture:
* **Custom Hooks Layer**:
  * `useButtonBox`: Maintains reactive registry of connected boxes, lock states, online telemetry, and signal ping heartbeats.
  * `useSerialConnection`: Manages dual-mode USB Serial / BLE state, connection lifecycle, and baud rate handshakes.
  * `useTeamManager`: Controls 4 assignment models (`DIRECT_EMULATION`, `DEDICATED_PER_TEAM`, `SHARED_TEAM_ROTATION`, `SOLO_INDIVIDUAL`), roster presets, and score multipliers.
  * `useProjectorSync`: Synchronizes the secondary display window with zero-latency visual states, image reveal masks, and countdown timers.
  * `useI18n`: Enforces complete localization parity between English and Russian.
* **Audio Synthesis Engine (`soundEngine.ts`)**:
  * Real-time procedural audio synthesis using the Web Audio API (`AudioContext`, `OscillatorNode`, `GainNode`, `BiquadFilterNode`).
  * 5 selectable sound presets (`TvQuiz`, `ClassicArcade`, `MinimalDigital`, `CartoonFun`, `Custom`) plus Simon pitch generator (`playSimonTone`).
  * Custom sound file upload support backed by IndexedDB storage.
