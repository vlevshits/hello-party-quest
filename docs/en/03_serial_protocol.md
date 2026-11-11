# Serial & Wireless Communication Protocol Specification

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.7  
> **Transports**: USB Serial (115200 Baud), BLE (Nordic UART Service), ESP-NOW (2.4 GHz Radio)

---

## 1. Protocol Architecture & Connection Parameters

Communication in the **Hello Party Quest** ecosystem is organized into two primary interfaces:
1. **Host Interface (Host App <-> Receiver Hub)**: Operates over **USB Serial (CP2102/CH340)** on macOS/desktop or **Bluetooth Low Energy (BLE NUS)** on iPadOS/macOS using newline-delimited ASCII strings (`\n`).
2. **Radio Interface (Receiver Hub <-> Button Boxes)**: Operates over direct peer-to-peer **ESP-NOW** radio frames with packed binary C structures and sub-5ms packet flight time.

### 1.1. Physical & Transport Layer Parameters

| Parameter | USB Serial Specification | BLE Specification | ESP-NOW Radio Specification |
| :--- | :--- | :--- | :--- |
| **Physical Medium** | USB-C / Micro-USB (UART bridge) | 2.4 GHz Bluetooth LE 5.0 | 2.4 GHz 802.11 Wi-Fi PHY (Station Mode) |
| **Baud Rate / Bitrate** | **115,200 Baud** | 1 Mbps BLE PHY | 1 Mbps 802.11b DSSS / OFDM |
| **Framing & Data Bits** | **8 Data Bits, 1 Stop Bit, No Parity (8N1)** | GATT ATT Packets (MTU 247) | ESP-NOW Action Frames |
| **Flow Control** | None (Hardware flow control OFF) | LL Flow Control | 802.11 MAC ACK / Retry |
| **Service / Channel** | Virtual COM (`/dev/cu.usbserial-*`) | NUS Service UUID | **Wi-Fi Channel 1 (Locked)** |
| **Destination Address** | Point-to-point stream | Peripheral UUID / MAC | **`DE:AD:BE:EF:32:01`** |
| **Line Delimiter** | Newline (`\n` / ASCII `0x0A`) | Newline (`\n` / ASCII `0x0A`) | Packed binary byte array |

### 1.2. Bluetooth Low Energy (NUS) UUID Matrix

The ESP32 Receiver Hub advertises as `QuestHub-Receiver` implementing the Nordic Semiconductor UART Service:

| Service / Characteristic | UUID | Properties | Direction | Description |
| :--- | :--- | :--- | :---: | :--- |
| **NUS Service** | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | Primary Service | — | Root Nordic UART Service |
| **NUS RX Characteristic** | `6e400002-b5a3-f393-e0a9-e50e24dcca9e` | Write, Write Without Response | Host $\to$ Hub | Incoming command stream from host |
| **NUS TX Characteristic** | `6e400003-b5a3-f393-e0a9-e50e24dcca9e` | Notify (with BLE 2902 CCCD) | Hub $\to$ Host | Asynchronous telemetry & event notifications |

---

## 2. Radio Link Binary Packet Framing (ESP-NOW)

Button boxes and the Receiver Hub communicate using fixed-size packed binary structs defined in `main.h`.

### 2.1. Upstream Packet: Button Box $\to$ Receiver Hub (`button_box_packet_t`)

Total Size: **2 Bytes** (`__attribute__((packed))`).

```c
typedef struct __attribute__((packed)) {
    uint8_t box_id; // Assigned box ID (0 = unassigned boot announce, 1..10 = active ID)
    uint8_t status; // 0 = ANNOUNCE/PING, 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;
```

#### Field Breakdown:
* **`box_id` (Byte 0)**:
  * `0`: Remote button box is newly booted or unconfigured; requests ID assignment.
  * `1`–`10`: Hardware ID currently assigned in remote RTC memory.
* **`status` (Byte 1)**:
  * `0` (`ANNOUNCE`): Sent on power-up reset and periodically every 5000 ms as a keepalive.
  * `1` (`PRESSED`): Physical button pressed while unlocked (falling edge on GPIO 3).
  * `2` (`LOCKED_ATTEMPT`): Physical button pressed while device is locally or remotely locked.

---

### 2.2. Downstream Packet: Receiver Hub $\to$ Button Box (`receiver_packet_t`)

Total Size: **6 Bytes** (`__attribute__((packed))`).

```c
typedef struct __attribute__((packed)) {
    uint8_t command;     // Command opcode: 1=SET_COLOR, 2=LOCK, 3=UNLOCK, 4=CONFIRM_SUCCESS (5=SET_CONFIG on Box)
    uint8_t r;           // Red color channel (0–255)
    uint8_t g;           // Green color channel (0–255)
    uint8_t b;           // Blue color channel (0–255)
    uint8_t assigned_id; // Assigned ID for remote box
    uint8_t anim_mode;   // Animation mode: 0=BREATHING, 1=STILL, 2=CIRCLE, 3=RAINBOW, 4=SPARKLE, 5=PULSE
} receiver_packet_t;
```

#### Field Breakdown:
* **`command` (Byte 0)**:
  * `1` (`SET_COLOR`) / `5` (`SET_CONFIG`): Supported on `firmware-button-box` to update RGB target values and `anim_mode`. *(Note: `firmware-receiver`'s `sendConfigToBox()` always transmits `2` when locked or `3` when unlocked.)*
  * `2` (`LOCK`): Set `isLocked = true`; switch LED state to solid red (`STATE_LOCKED`).
  * `3` (`UNLOCK`): Set `isLocked = false`; apply `r, g, b` and `anim_mode` (flashing green `STATE_SUCCEEDED` if acknowledging a press).
  * `4` (`CONFIRM_SUCCESS`): Acknowledge winning press; clear lock and trigger 1s green pulse (`STATE_SUCCEEDED`).
* **`r`, `g`, `b` (Bytes 1–3)**: 8-bit RGB color components.
* **`assigned_id` (Byte 4)**: The authoritative box ID assigned by the Hub's NVS registry.
* **`anim_mode` (Byte 5)**:
  * `0` (`BREATHING`): Smooth sine brightness wave (`beatsin8(16, 18, 100)`).
  * `1` (`STILL`): Constant solid illumination at fixed brightness.
  * `2` (`CIRCLE`): 6-LED sequential orbital comet around the 32-LED circular ring.
  * `3` (`RAINBOW`): Continuous chromatic HSV rainbow wave rotation.
  * `4` (`SPARKLE`): Dimmed base hue with random LEDs flaring to pure white.
  * `5` (`PULSE`): Double lub-dub heartbeat pulse (`1000 ms` period).

---

## 3. Host Protocol Command Matrix (Serial / BLE)

All commands and events exchanged between the Host application and the Receiver Hub are plain ASCII lines terminated with a single newline character (`\n`).

### 3.1. Outgoing Commands (Host $\to$ Receiver Hub)

| Command / Opcode | Direction | Description | Payload Format | Actual Hub Response |
| :--- | :---: | :--- | :--- | :--- |
| `SET_COLOR` | Host $\to$ Hub | Sets RGB backlight color (and optional animation) for a box | `SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]\n` | `BOX_ID:<id>:COLOR:<r>,<g>,<b>\n` + `BOX_ID:<id>:ANIM:<name>\n` |
| `CONFIG_BOX` | Host $\to$ Hub | Atomic configuration of RGB, animation, and optional lock state | `CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:<LOCKED\|IDLE>` |
| `CONFIG_ALL` | Host $\to$ Hub | Broadcasts RGB, animation, and optional lock state to active boxes | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:...` per box |
| `SET_ANIM` | Host $\to$ Hub | Updates LED animation mode for a specific box | `SET_ANIM:<box_id>:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` |
| `SET_ANIM_ALL` | Host $\to$ Hub | Updates LED animation mode across all active boxes | `SET_ANIM_ALL:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` for each active box |
| `LOCK` | Host $\to$ Hub | Locks physical button input on a specific box ID | `LOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` |
| `LOCK_ALL` | Host $\to$ Hub | Locks all active paired button boxes | `LOCK_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` for each box |
| `LOCK_OTHERS` | Host $\to$ Hub | Locks all active boxes except the specified ID | `LOCK_OTHERS:<except_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` for others |
| `UNLOCK` | Host $\to$ Hub | Unlocks physical button input on a specific box ID | `UNLOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:IDLE\n` |
| `UNLOCK_ALL` | Host $\to$ Hub | Unlocks all active paired button boxes | `UNLOCK_ALL\n` | `BOX_ID:<id>:STATUS:IDLE\n` for each box |
| `PAUSE_ALL` | Host $\to$ Hub | Master pause: backs up state, locks all boxes in standby amber `(60,45,10)` `STILL` | `PAUSE_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` + `SYSTEM_MSG:PAUSE_ALL_ACTIVE\n` |
| `RESUME_ALL` | Host $\to$ Hub | Master resume: restores backed-up states (or unlocks active boxes) | `RESUME_ALL\n` | `SYSTEM_MSG:RESUME_ALL_COMPLETE\n` |
| `STAGE_READY` | Host $\to$ Hub | Pre-round staging: **unlocks** all boxes in red `(255,0,0)` `PULSE` for false-start detection | `STAGE_READY[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:PULSE` + `SYSTEM_MSG:STAGE_READY_ACTIVE\n` |
| `STAGE_GO` | Host $\to$ Hub | Round start: unlocks all boxes in vibrant green `(0,255,0)` `CIRCLE` | `STAGE_GO[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:CIRCLE` + `SYSTEM_MSG:STAGE_GO_ACTIVE\n` |
| `RESTORE_STANDBY` | Host $\to$ Hub | Post-round reset: restores NVS palette colors & animation unlocked | `RESTORE_STANDBY\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:STANDBY_RESTORED\n` |
| `HIGHLIGHT_WINNER` | Host $\to$ Hub | Unlocks winner in `(0,255,0)` `PULSE`, locks others in dim red `(50,0,0)` `STILL` | `HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:WINNER_HIGHLIGHTED:<id>\n` |
| `SOLO_ACTIVE` | Host $\to$ Hub | Unlocks one target box with RGB/anim while locking/blacking out `(0,0,0)` others | `SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<anim>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:SOLO_ACTIVE:<id>\n` |
| `PROBE` | Host $\to$ Hub | Identifies physical button: unlocks target in white `(255,255,255)` `CIRCLE`, locks/dims others | `PROBE:<box_id>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:PROBE_ACTIVE:<id>\n` |
| `UNPROBE` | Host $\to$ Hub | Cancels probe mode and restores backed-up states to all boxes | `UNPROBE\n` | `SYSTEM_MSG:PROBE_RESTORED\n` |
| `UNREGISTER` | Host $\to$ Hub | Marks box inactive and removes its NVS keys (`act_`, `mac_`, `anim_`) | `UNREGISTER:<box_id>\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:Unregistered Box ID <id>\n` |
| `LIST_DEVICES` | Host $\to$ Hub | Requests status, color & animation dump of all active boxes | `LIST_DEVICES\n` | `BOX_ID:<id>:STATUS/COLOR/ANIM` lines (or `No active devices...`) |
| `RESET_ALL` / `CLEAR_DEVICES` | Host $\to$ Hub | Unregisters all active boxes and clears entire `receiver-hub` NVS namespace | `RESET_ALL\n` or `CLEAR_DEVICES\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:All devices reset...` |

---

### 3.2. Incoming Events & Telemetry (Receiver Hub $\to$ Host)

| Event Opcode | Direction | Description | Example Payload Line | Host Action / Reactive Effect |
| :--- | :---: | :--- | :--- | :--- |
| `BOX_ID...STATUS` | Hub $\to$ Host | Button state transition event | `BOX_ID:1:STATUS:PRESSED\n` | Dispatches `button-event`, evaluates game FSM, triggers audio |
| `BOX_ID...COLOR` | Hub $\to$ Host | Confirms box RGB color setting | `BOX_ID:1:COLOR:0,128,255\n` | Updates frontend UI color indicator |
| `BOX_ID...ANIM` | Hub $\to$ Host | Confirms box LED animation mode | `BOX_ID:1:ANIM:BREATHING\n` | Updates per-box animation state in `useButtonBox` |
| `BOX_ID...CONNECTED` | Hub $\to$ Host | Signals newly booted or reconnected (>8s) box | `BOX_ID:1:CONNECTED\n` | Triggers auto-sync (`CONFIG_BOX`) with active session palette |
| `SYSTEM_MSG` | Hub $\to$ Host | Diagnostic, stage ACK, or heartbeat info | `SYSTEM_MSG:STAGE_READY_ACTIVE\n` | Emits to host console; updates ping timestamp |

#### Possible Status Enum Values:
* `IDLE`: Device is online, unlocked, and waiting for user interaction.
* `PRESSED`: Button has been physically pressed by a player.
* `LOCKED`: Button is locked from accepting inputs.
* `SUCCESS`: Press verified as correct/winning.
* `FAILED`: Press verified as incorrect/penalty.
* `DISQUALIFIED`: Box committed a false start during Waiting phase.
* `UNREGISTERED`: Box has been unlinked and cleared from memory.

---

## 4. Concrete Message Traces & Hexadecimal Dumps

### 4.1. Remote Boot & Registration Trace

```text
[Button Box Power On]
ESP-NOW TX (2 Bytes): 00 00  (box_id: 0, status: 0 [ANNOUNCE])
  └─> Receiver Hub matches MAC [34:85:18:90:AB:CD] -> Assigns Box ID 1
Receiver Hub Serial TX:
  BOX_ID:1:STATUS:IDLE\n
  BOX_ID:1:COLOR:0,128,255\n
  BOX_ID:1:ANIM:BREATHING\n
  SYSTEM_MSG:[NEW DEVICE] Box ID:1 | MAC:34:85:18:90:AB:CD | Lock:NO\n
ESP-NOW RX (6 Bytes): 03 00 80 FF 01 00  (cmd: 3 [UNLOCK], r:0, g:128, b:255, id:1, anim:0)
```

### 4.2. Button Press in Buzzer Duel Mode

```text
[Player Hits Button #1]
ESP-NOW TX (2 Bytes): 01 01  (box_id: 1, status: 1 [PRESSED])
Receiver Hub Serial TX:
  BOX_ID:1:STATUS:PRESSED\n
Host App Logic: FirstWin mode triggers winner -> Host sends lock others:
Host App Serial TX:
  LOCK_OTHERS:1\n
Receiver Hub Serial TX:
  BOX_ID:2:STATUS:LOCKED\n
  BOX_ID:3:STATUS:LOCKED\n
ESP-NOW RX on Box #2 (6 Bytes): 02 00 80 FF 02 00  (cmd: 2 [LOCK], r:0, g:128, b:255, id:2, anim:0)
ESP-NOW RX on Box #3 (6 Bytes): 02 00 80 FF 03 00  (cmd: 2 [LOCK], r:0, g:128, b:255, id:3, anim:0)
```

### 4.3. Color Match Target Assignment

```text
Host App Serial TX:
  SET_COLOR:1:239,68,68\n    (Set Box 1 to Red #ef4444)
  SET_COLOR:2:59,130,246\n   (Set Box 2 to Blue #3b82f6)
Receiver Hub Serial TX:
  BOX_ID:1:COLOR:239,68,68\n
  BOX_ID:1:ANIM:BREATHING\n
  BOX_ID:2:COLOR:59,130,246\n
  BOX_ID:2:ANIM:BREATHING\n
ESP-NOW RX on Box #1 (6 Bytes): 03 EF 44 44 01 00  (cmd: 3 [UNLOCK], r:239, g:68, b:68, id:1, anim:0)
ESP-NOW RX on Box #2 (6 Bytes): 03 3B 82 F6 02 00  (cmd: 3 [UNLOCK], r:59, g:130, b:246, id:2, anim:0)
```

---

## 5. Error Handling, Timeouts & Re-synchronization

1. **Heartbeat Monitoring & Desync Detection**:
   * The Receiver Hub broadcasts `SYSTEM_MSG:Receiver hub is active and listening...` every **3000 ms**.
   * The host tracks `lastPingTime = Date.now()`. If no serial/BLE line is received for > 5000 ms, the host UI flags the hardware status as `OFFLINE / DESYNC`.
2. **Packet Corruption Recovery**:
   * The host parser in `handle_serial_line` strictly validates line structure with colon token counting (`split(':').len() == 4`).
   * Malformed or partial strings caused by hot-plugging are safely ignored without crashing the parser.
3. **ESP-NOW Send Ack Failures**:
   * In `firmware-button-box`, `onDataSent` monitors delivery acknowledgments: if a button press packet fails MAC ACK (or receives no Hub response within `1500 ms`), `STATE_PRESSED` transitions to `STATE_FAILED` (1000 ms red flash). Three missed keepalive ACKs set `connectionEstablished = false` internally without changing the idle LED animation.
4. **Session Connect Auto-Synchronization**:
   * When a button box boots up or reconnects after being offline (> 8s), the Receiver Hub broadcasts `BOX_ID:<id>:STATUS:IDLE` and `BOX_ID:<id>:CONNECTED`.
   * The host app automatically resets/configures newly connected buttons (`CONFIG_BOX`) to the current session's active palette color and animation mode, eliminating stale NVS or previous session states.
