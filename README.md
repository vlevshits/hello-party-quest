# Quest Hub: Wireless Hotkey Box Ecosystem

Quest Hub is an ultra-low-latency, zero-configuration hardware-software ecosystem that maps wireless button boxes to system-wide macOS macros. 

It leverages a dedicated wired **ESP32 Receiver** connected via USB to bypass local Wi-Fi router configurations, using **ESP-NOW** to communicate directly with battery-powered **ESP32 Button Boxes**.

---

## Workspace Structure

- [`/firmware-receiver`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-receiver/): Routing Hub firmware (ESP32-WROOM-32 / ESP32 Dev Module). Directs ESP-NOW radio signals to and from the serial port.
- [`/firmware-button-box`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-button-box/): Button client firmware (ESP32-C3 SuperMini). Simple tactile button box with RGB LED.
- [`/firmware-button-box-c6`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-button-box-c6/): Touch/Display button client firmware (Waveshare ESP32-C6-LCD-1.47). Features an ST7789 LCD screen and onboard RGB LED to show status.
- [`/firmware-display-test`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-display-test/): Technical diagnostics and test firmware for Waveshare LCD display and touch controllers.
- [`/host-app`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/): Tauri v2 macOS native utility app.
  - **Rust Backend**: Manages serial connections, parses inputs, and simulates native keyboard macros using macOS Accessibility APIs.
  - **React Frontend**: Elegant dashboard built with React 19, TypeScript, and Tailwind CSS. Features localization (EN/RU), a live serial console, dynamic device registration, device cards with individual macro actions, color pickers, and round control dashboards.

---

## Hardware Topology

```mermaid
flowchart TD
    subgraph macOS Host [macOS Desktop Host]
        App[Tauri React UI Dashboard] <-->|Tauri IPC / Emitter| Core[Rust Serial Manager]
        Core -->|Keystroke Simulation| OS[macOS OS Accessibility API]
    end

    subgraph Receiver [Receiver Hub]
        Dongle[ESP32 Receiver Hub\nDE:AD:BE:EF:32:01]
    end

    subgraph Clients [Wireless Clients]
        Box1[Button Box #1\nESP32-C3 SuperMini]
        Box2[Button Box #2\nESP32-C6 LCD Touch]
    end

    Core <-->|USB Serial\n115200 Baud| Dongle
    Dongle <-->|ESP-NOW Radio\n2.4GHz Direct| Box1
    Dongle <-->|ESP-NOW Radio\n2.4GHz Direct| Box2
```

---

## Game & Operational Modes

Quest Hub supports four operational modes configured from the frontend dashboard:

| Mode ID | Mode Name | Description |
| :--- | :--- | :--- |
| **0** | **Direct Emulation** | Standalone macro triggers. Clicks from active boxes fire keyboard macros instantly without locking. |
| **1** | **Buzzer Duel** | A Jeopardy-style lockout game. The first player to press locks out all other boxes. The operator evaluates the guess (Success / Skip) to proceed. |
| **2** | **All-Press Challenge** | Speed trial. Every active player must press their button box once. Pressing locks the button box, and the round completes once all players are locked. |
| **3** | **Color Match Game** | **[NEW]** Cognitive speed game. Active button boxes light up with randomized, unique colors from a 12-color palette. The host displays a target color. Pressing the correct color wins; pressing any incorrect color results in a failure. Button lights are completely turned off in standby state. |

---

## Hardware Pin Mappings

### 1. ESP32 Receiver Hub (ESP32-WROOM-32)
- Connected to Mac via CP2102/CH340 USB-to-UART bridge.
- Override MAC address set to: `DE:AD:BE:EF:32:01` (STA interface).

### 2. ESP32-C3 SuperMini Button Box
- **Onboard WS2812 Smart LED**: **GPIO 8**
- **Onboard BOOT Button**: **GPIO 9** (Configured as `INPUT_PULLUP`, active `LOW`)

### 3. Waveshare ESP32-C6 1.47" LCD Button Box
- **ST7789 LCD Display (SPI)**:
  - **MOSI (SDA)**: **GPIO 6**
  - **SCLK**: **GPIO 7**
  - **CS**: **GPIO 14**
  - **DC**: **GPIO 15**
  - **RST**: **GPIO 21**
  - **BL (Backlight)**: **GPIO 22**
- **AXS5106L Touch Controller (I2C 0x63)**:
  - **SDA**: **GPIO 18**
  - **SCL**: **GPIO 19**
  - **RST**: **GPIO 20**
  - **INT**: **GPIO 21**

---

## Communication Protocols

### 1. Host <-> Receiver Serial Protocol (115200 Baud)
All serial commands and replies are terminated by a newline (`\n`).

#### Host to Receiver (Commands)
- **List Devices**: `LIST_DEVICES\n` (Requests registry dump of active nodes)
- **Change Mode**: `SET_MODE:[MODE_ID]\n` (e.g., `SET_MODE:3\n`)
- **Set LED Color**: `SET_COLOR:[BOX_ID]:[R,G,B]\n` (e.g., `SET_COLOR:1:255,0,128\n`)
- **Lock Device**: `LOCK:[BOX_ID]\n` (Locks button and turns screen/LED red)
- **Unlock Device**: `UNLOCK:[BOX_ID]\n` (Unlocks button and returns to idle profile)
- **Start/Reset Round**: `START_ROUND\n` / `RESET_ROUND\n`
- **Buzzer Success**: `ROUND_SUCCESS\n` (Confirms win of the currently checked buzzer)
- **Buzzer Skip**: `ROUND_SKIP\n` (Locks current guesser and unlocks other players to buzzer again)
- **Unregister Box**: `UNREGISTER:[BOX_ID]\n` (Removes device MAC from receiver registry)

#### Receiver to Host (Events)
- **Current Mode Broadcast**: `CURRENT_MODE:[MODE_ID]\n`
- **Device Color Broadcast**: `BOX_ID:[ID]:COLOR:[R,G,B]\n`
- **Device Status Update**: `BOX_ID:[ID]:STATUS:[IDLE/PRESSED/LOCKED/SUCCESS/FAILED/UNREGISTERED]\n`
- **Round Status Update**:
  - `ROUND_STATUS:IDLE\n`
  - `ROUND_STATUS:ACTIVE\n`
  - `ROUND_STATUS:CHECKING:WINNER:[BOX_ID]\n`
  - `ROUND_STATUS:FINISHED\n`
  - `ROUND_STATUS:ALL_PRESSED\n`
  - `ROUND_STATUS:FINISHED:WINNER:[BOX_ID]\n`
  - `ROUND_STATUS:FINISHED:FAILED\n`
- **Target Box Indicator (Color Match Mode)**: `TARGET_BOX:[BOX_ID]\n`

---

### 2. Wireless ESP-NOW Protocol
Exchanges binary C-struct payloads over direct 2.4GHz radio channels.

#### Upstream Packet (Button Box -> Receiver)
```cpp
typedef struct __attribute__((packed)) {
    uint8_t box_id;     // 0 on first boot (dynamic assignment), otherwise 1-10
    uint8_t status;     // 0 = ANNOUNCE/PING, 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;
```

#### Downstream Packet (Receiver -> Button Box)
```cpp
typedef struct __attribute__((packed)) {
    uint8_t command;     // 1 = SET_COLOR, 2 = LOCK, 3 = UNLOCK, 4 = CONFIRM_SUCCESS
    uint8_t r;           // Red LED/LCD channel (0-255)
    uint8_t g;           // Green LED/LCD channel (0-255)
    uint8_t b;           // Blue LED/LCD channel (0-255)
    uint8_t assigned_id; // Unique ID assigned to box by receiver hub
} receiver_packet_t;
```

---

## Predefined Color Palette (Color Match Mode)
The Color Match mode uses 12 highly saturated color configurations:

1. **Red** (`255, 0, 0`)
2. **Green** (`0, 255, 0`)
3. **Blue** (`0, 0, 255`)
4. **Yellow** (`255, 255, 0`)
5. **Magenta** (`255, 0, 255`)
6. **Cyan** (`0, 255, 255`)
7. **Orange** (`255, 128, 0`)
8. **Purple** (`128, 0, 255`)
9. **Pink** (`255, 0, 128`)
10. **Lime** (`128, 255, 0`)
11. **Mint** (`0, 255, 128`)
12. **Sky Blue** (`0, 128, 255`)

All color values are fully localized in the host application in both English and Russian.

---

## Installation & Running

### 1. Compile Receiver Firmware
The receiver uses PlatformIO.
```bash
cd firmware-receiver
pio run -t upload
```

### 2. Run Host Application (Development)
Ensure Node.js and Rust are installed.
```bash
cd host-app
npm install
npm run tauri dev
```

### 3. Build Host Application (Production Release)
Builds optimized native binaries (`.dmg`/`.app`) for macOS:
```bash
cd host-app
npm run tauri build
```
