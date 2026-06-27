# Quest Hub: Wireless Hotkey Box Ecosystem

Quest Hub is an ultra-low-latency, zero-configuration hardware-software ecosystem that maps wireless button boxes to system-wide macOS macros. 

It leverages a dedicated wired **ESP32 Receiver** connected via USB to bypass local Wi-Fi router configurations, using **ESP-NOW** to communicate directly with battery-powered **ESP32-C3 Button Boxes**.

---

## Workspace Structure

- [`/firmware-receiver`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-receiver/): Routing Hub firmware (ESP32-WROOM-32).
- [`/firmware-button-box`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-button-box/): Button client firmware (ESP32-C3 SuperMini).
- [`/firmware-button-box-c6`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-button-box-c6/): Touch button client firmware (Waveshare ESP32-C6-Touch-LCD-1.47).
- [`/host-app`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/): Tauri v2 macOS native utility client.

---

## Hardware Topology

```mermaid
flowchart LR
    Mac[macOS Host App] <-->|USB Serial 115200| Recv[ESP32 Receiver Hub\nDE:AD:BE:EF:32:01]
    Recv <-->|ESP-NOW Radio| Box1[Button Box #1\nESP32-C3]
    Recv <-->|ESP-NOW Radio| Box2[Button Box #2\nESP32-C3]
```

---

## Hardware Pin Mappings

### 1. ESP32 Receiver Hub (ESP32-WROOM-32)
- Connected to Mac via onboard USB-to-UART bridge (CP2102/CH340).
- Fixed custom MAC address: `DE:AD:BE:EF:32:01` (overriding the factory address on STA interface).

### 2. ESP32-C3 SuperMini Button Box
- **Onboard WS2812 Smart LED**: **GPIO 8**
- **Onboard BOOT Button**: **GPIO 9** (Configured as `INPUT_PULLUP`, active `LOW` when pressed)
- **Powering Option**: Powered by an 18650 cell via a protected TP4056 charger module. The 5V output of the TP4056 is connected directly to the `5V` pin on the SuperMini board, which utilizes the onboard LDO regulator to provide clean 3.3V power.

### 3. Waveshare ESP32-C6 1.47" Touch LCD Button Box
- **ST7789 LCD Display**:
  - **MOSI (SDA)**: **GPIO 6**
  - **SCLK**: **GPIO 7**
  - **CS**: **GPIO 14**
  - **DC**: **GPIO 15**
  - **RST**: **GPIO 21**
  - **BL (Backlight)**: **GPIO 22**
- **AXS5106L Touch Controller (I2C Address 0x63)**:
  - **SDA**: **GPIO 18**
  - **SCL**: **GPIO 19**
  - **RST**: **GPIO 20**
  - **INT**: **GPIO 21**

---

## Communication Protocols

### 1. Host <-> Receiver Serial Protocol (115200 Baud)
All commands are terminated by a newline (`\n`).

#### Host to Receiver (Commands)
- **Set Led Color**: `SET_COLOR:[BOX_ID]:[R,G,B]\n` (e.g., `SET_COLOR:1:255,0,128\n`)
- **Lock Clicks**: `LOCK:[BOX_ID]\n` (Prevents the targeted box from emitting macros; lights box solid Red)
- **Unlock Clicks**: `UNLOCK:[BOX_ID]\n` (Re-enables macros; returns box to Idle profile)

#### Receiver to Host (Events)
- **Button Press Report**: `BOX_ID:[ID]:STATUS:[PRESSED/LOCKED]\n` (e.g., `BOX_ID:1:STATUS:PRESSED\n`)

### 2. Wireless ESP-NOW Protocol
Both devices exchange raw packed C-struct frames.

#### Upstream Packet (Button Box -> Receiver)
```cpp
typedef struct __attribute__((packed)) {
    uint8_t box_id;     // Assigned hardware Box ID (e.g. 1, 2, 3...)
    uint8_t status;     // 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;
```

#### Downstream Packet (Receiver -> Button Box)
```cpp
typedef struct __attribute__((packed)) {
    uint8_t command;    // 1 = SET_COLOR, 2 = LOCK, 3 = UNLOCK
    uint8_t r;          // Red LED Value (0-255)
    uint8_t g;          // Green LED Value (0-255)
    uint8_t b;          // Blue LED Value (0-255)
} receiver_packet_t;
```

---

## Getting Started

### CLion & PlatformIO Setup
1. Open CLion and import `/firmware-receiver` or `/firmware-button-box`.
2. Generate CMake configurations by running the following command in each project's directory:
   ```bash
   platformio project init --ide clion
   ```
3. Use the generated CMake configurations in CLion to compile, upload, and monitor.

### Host Application Setup
1. Navigate to `/host-app`.
2. Install npm dependencies and run the Tauri dev server:
   ```bash
   npm install
   # Run in dev mode
   npm run tauri dev
   ```
