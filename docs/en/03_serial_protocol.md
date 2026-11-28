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

### 1.2. Bluetooth Low Energy (NUS) UUID Matrix & Chunking Pipeline

The ESP32 Receiver Hub advertises as `QuestHub-Receiver` implementing the Nordic Semiconductor UART Service (`BLEDevice::setMTU(247)`):

| Service / Characteristic | UUID | Properties | Direction | Description |
| :--- | :--- | :--- | :---: | :--- |
| **NUS Service** | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | Primary Service | — | Root Nordic UART Service |
| **NUS RX Characteristic** | `6e400002-b5a3-f393-e0a9-e50e24dcca9e` | Write, Write Without Response | Host $\to$ Hub | Incoming command stream (`180`-byte host write chunks reassembled on `\n`) |
| **NUS TX Characteristic** | `6e400003-b5a3-f393-e0a9-e50e24dcca9e` | Notify (with BLE 2902 CCCD) | Hub $\to$ Host | Paced telemetry & event notifications (`>= 4 ms` interval, `peerMtu - 3` slices) |

#### BLE Framing, MTU & FreeRTOS Queue Guarantees:
* **Host Write Chunking (`host-app/src-tauri/src/ble.rs`)**: `send_ble_cmd` appends `\n` if missing and splits outgoing payloads into `BLE_WRITE_CHUNK_BYTES = 180` chunks (`WriteType::WithoutResponse`) so commands never exceed negotiated ATT MTU limits. On connect, `ble.rs` awaits `peripheral.subscribe(&tx_char)` before opening `peripheral.notifications()`, isolates reader tasks per session via `stop_flag`, and enforces an `8192`-byte RX buffer ceiling.
* **Hub Queue Decoupling (`firmware-receiver/src/ble_nus.cpp`)**: GATT callbacks never parse strings or call ESP-NOW directly. `NUSRxCallbacks::onWrite` accumulates bytes across GATT writes in `bleAccumBuf[128]` until `\n` and pushes complete lines into `bleRxQueue` (FreeRTOS queue, depth `16`). Outgoing telemetry is pushed into `bleTxQueue` (depth `48`, `160`-byte lines) and drained on `loop()` by `pumpBleTxQueue()` with `>= 4 ms` (`BLE_NOTIFY_INTERVAL_MS`) spacing per notification slice (`peerMtu - 3`). On disconnect, advertising restarts cleanly after `500 ms` on `loop()`.

---

## 2. Radio Link Binary Packet Framing (ESP-NOW)

Button boxes and the Receiver Hub communicate using fixed-size packed binary structs defined in `main.h`.

### 2.1. Upstream Packet: Button Box $\to$ Receiver Hub (`button_box_packet_t`)

Total Size: **6 Bytes** (`__attribute__((packed))`, verified by `static_assert(sizeof(button_box_packet_t) == 6)`).

```c
typedef struct __attribute__((packed)) {
    uint8_t box_id;    // 0 = unassigned, 1..10 = assigned ID
    uint8_t status;    // 0=ANNOUNCE, 1=PRESSED, 2=LOCKED_ATTEMPT, 3=RELEASED, 4=LONG_PRESS
    uint8_t seq;       // Monotonic sequence counter (0..255) for dedup
    uint8_t fw_major;  // Firmware major version (2)
    uint8_t fw_minor;  // Firmware minor version (0)
    uint8_t flags;     // Bit0=isLocked, Bit1=wokeFromGpio, Bit2=otaPendingVerify
} button_box_packet_t;
```

#### Field Breakdown:
* **`box_id` (Byte 0)**:
  * `0`: Remote button box is newly booted or unconfigured; requests ID assignment.
  * `1`–`10`: Hardware ID currently assigned in remote RTC memory.
* **`status` (Byte 1)** (`ButtonEventStatus` `0..4`):
  * `0` (`BTN_STATUS_ANNOUNCE`): Sent on cold boot (when button is not held) and periodically every `5000 ms` as a keepalive while `!expectingResponse`.
  * `1` (`BTN_STATUS_PRESSED`): Physical button pressed while unlocked (leading falling edge on `GPIO 3`, or GPIO wake).
  * `2` (`BTN_STATUS_LOCKED_ATTEMPT`): Physical button pressed while device is locally or remotely locked (`isLocked == true`).
  * `3` (`BTN_STATUS_RELEASED`): Physical button released stably (`HIGH` for `RELEASE_STABLE_MS = 30 ms`) after a `PRESSED` or `LOCKED_ATTEMPT` event.
  * `4` (`BTN_STATUS_LONG_PRESS`): Physical button held continuously for `LONG_PRESS_MS = 1000 ms`.
* **`seq` (Byte 2)**: Monotonic `uint8_t` sequence counter (`0..255`, persisted across deep sleep via `RTC_DATA_ATTR`) used by the Receiver Hub for `100 ms` (`EVENT_DEDUP_WINDOW_MS`) event deduplication.
* **`fw_major`, `fw_minor` (Bytes 3–4)**: Button box firmware version (`2`, `0` for FW v2.0).
* **`flags` (Byte 5)**: Bitfield telemetry flags:
  * `0x01` (`UPSTREAM_FLAG_LOCKED`): Box `isLocked` state at transmit time.
  * `0x02` (`UPSTREAM_FLAG_WOKE_GPIO`): Packet originated from `ESP_SLEEP_WAKEUP_GPIO` wake press.
  * `0x04` (`UPSTREAM_FLAG_OTA_PENDING`): Running OTA partition is in `ESP_OTA_IMG_PENDING_VERIFY` state.
* **Legacy `len >= 2` Compatibility**: `firmware-receiver/src/espnow_transport.cpp` (`onDataRecv`) accepts frames with `len >= 2`, zero-pads them into `button_box_packet_t`, and records `item.packetLen`. Legacy 2-byte v1 frames (`packetLen < 6`) remain fully supported without `FW` reporting or `seq` deduplication.

---

### 2.2. Downstream Packet: Receiver Hub $\to$ Button Box (`receiver_packet_t`)

Total Size: **12 Bytes** (`__attribute__((packed))`, verified by `static_assert(sizeof(receiver_packet_t) == 12)`).

```c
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
```

#### Field Breakdown:
* **`command` (Byte 0)** (`ReceiverPacketCmd` `1..9`):
  * `1` (`CMD_SET_COLOR`) / `5` (`CMD_SET_CONFIG`): Updates `(ledR, ledG, ledB, animMode, ledBrightness, animParam)` without changing `isLocked`, returning transient states (`STATE_SUCCEEDED`, `STATE_LOCKED`, `STATE_FAILED`, `STATE_PRESSED`) to `STATE_IDLE` unless `preserveTransientState` is active.
  * `2` (`CMD_LOCK`): Applies `(r, g, b, anim_mode, brightness, param)` and sets `isLocked = true`. When `isPressReply && !suppressFlash` (`expectingResponse && !isPingEcho` and `PKT_FLAG_SUPPRESS_FLASH` unset), flashes `STATE_LOCKED` red `(255, 0, 0)` for `500 ms`; otherwise enters `STATE_IDLE` directly with `(ledR, ledG, ledB, animMode)`.
  * `3` (`CMD_UNLOCK`) / `4` (`CMD_CONFIRM_SUCCESS`): Applies `(r, g, b, anim_mode, brightness, param)` and sets `isLocked = false`. Flashes green `STATE_SUCCEEDED` for `350 ms` when `isPressReply && !suppressFlash`, or returns to `STATE_IDLE` otherwise.
  * `6` (`CMD_FLASH`): Triggers a non-blocking `STATE_CUSTOM_FLASH` burst using `(r, g, b)`, `flash_duration_10ms * 10 ms`, and `flash_repeats` without mutating standby `(ledR, ledG, ledB)`.
  * `7` (`CMD_SLEEP`): Sets `sleepRequested = true`, initiating `goToSleep()` on the next `loop()` pass.
  * `8` (`CMD_SET_SLEEP`): Updates `RTC_DATA_ATTR sleepTimeoutMin` from `flash_repeats` (`0` = inactivity sleep disabled, `1..255` minutes) and resets `lastActivityTime`.
  * `9` (`CMD_ENTER_OTA`): Sets `otaRequested = true`, transitioning the box into Wireless SoftAP OTA mode (`QuestHub-Box-<id|MAC>`).
* **`r`, `g`, `b` (Bytes 1–3)**: 8-bit RGB color components (honored across opcodes `1..5`, including `CMD_LOCK`; `(0, 0, 0)` renders pure black across all 11 animations).
* **`assigned_id` (Byte 4)**: Authoritative box ID (`1..10`; `0` leaves current `boxId` unchanged).
* **`anim_mode` (Byte 5)** (`ButtonAnimMode` `0..10`):
  * `0` (`ANIM_BREATHING`): Smooth sine brightness wave (`beatsin8(16, 22, 125)`).
  * `1` (`ANIM_STILL`): Constant solid fill (`scale8(95, ledBrightness)`).
  * `2` (`ANIM_CIRCLE`): 6-LED orbital comet over dim ambient (`stepMs = 32 ms`, or `64 - (animParam * 54)/255 ms` when `animParam > 0`).
  * `3` (`ANIM_RAINBOW`): Rotating HSV rainbow spectrum (`stepMs = 20 ms`, or `40 - (animParam * 34)/255 ms`).
  * `4` (`ANIM_SPARKLE`): Dimmed base hue with random white twinkles.
  * `5` (`ANIM_PULSE`): Double lub-dub heartbeat (`periodMs = 1000 ms`, or `1000 - (animParam * 700)/255 ms`).
  * `6` (`ANIM_PROGRESS`): Sub-pixel LED ring progress bar mapping `animParam` (`0..255`) across `0..32` LEDs.
  * `7` (`ANIM_QUADRANTS`): Four 8-LED blocks (`0..7`, `8..15`, `16..23`, `24..31`) lit by 4-bit mask `animParam & 0x0F` (defaults to `0x0F` if `0`).
  * `8` (`ANIM_STROBE`): `35%` duty-cycle strobe (`periodMs = 160 ms`, or `300 - (animParam * 220)/255 ms`).
  * `9` (`ANIM_CHASE_DUAL`): Dual opposite 5-LED comets (`head1`, `head2 = head1 + 16`; `stepMs = 32 ms`, or `64 - (animParam * 54)/255 ms`).
  * `10` (`ANIM_CONFETTI`): Fading multi-color HSV confetti (`fadeToBlackBy(..., 22)`).
* **`brightness` (Byte 6)**: Global brightness scale (`0` = keep current `ledBrightness`, `1..255` = update `ledBrightness`; default `200`).
* **`param` (Byte 7)**: Generic mode parameter (`0..255`) consumed by `ANIM_PROGRESS`, `ANIM_QUADRANTS`, and tempo-scalable shaders (`CIRCLE`, `RAINBOW`, `PULSE`, `STROBE`, `CHASE_DUAL`).
* **`flash_duration_10ms` (Byte 8)**: Duration in `10 ms` units for `CMD_FLASH` (clamped `1..255` by Hub `FLASH:` command, e.g., `50` = `500 ms`).
* **`flash_repeats` (Byte 9)**: Repeat count (`1..10`) for `CMD_FLASH`, or timeout in minutes (`0` = disabled, `1..255`) for `CMD_SET_SLEEP`.
* **`flags` (Byte 10)**:
  * `0x01` (`PKT_FLAG_PING_ECHO`): Set by Hub when replying to `BTN_STATUS_ANNOUNCE`. Box does not reset `lastActivityTime` unless configuration changed, and preserves active transient LED states (`preserveTransientState`).
  * `0x02` (`PKT_FLAG_SUPPRESS_FLASH`): Suppresses `STATE_LOCKED` / `STATE_SUCCEEDED` transient flash on press reply, entering `STATE_IDLE` immediately.
* **`reserved` (Byte 11)**: Always `0`.
* **Legacy `len >= 6` Compatibility**: `firmware-button-box/src/espnow_link.cpp` (`onDataRecv`) validates source MAC (`receiverMac`) and accepts packets with `len >= 6`, zero-padding legacy 6-byte v1 frames into the 12-byte `receiver_packet_t` (`brightness = 0` preserves current brightness).

#### Hub Lock Semantics (`Hard Red Lock` vs `Custom-RGB Lock`) & Standby Separation:
* **Standby vs Live Override Separation (`device_registry.h`)**: Each `RegisteredDevice` stores persistent NVS standby values (`standby_r`, `standby_g`, `standby_b`, `standby_anim`) separately from live transient stage fields (`r`, `g`, `b`, `anim_mode`, `anim_param`). `saveDevice()` writes `standby_*` and `brightness` (`brt_<id>`) to NVS, ensuring `LOCK`, `UNLOCK`, `STAGE_READY`, `STAGE_GO`, `PAUSE_ALL`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE`, and `PROBE` never overwrite saved team standby colors. `RESTORE_STANDBY` copies `standby_*` back into live `r/g/b/anim_mode` and clears `anim_param = 0`.
* **Hard Red Lock (`locked = true, soft_locked = false`)**: Used by `LOCK:<id>`, `LOCK_ALL`, and `LOCK_OTHERS:<id>`. `sendConfigToBox()` sends `command = 2` (`CMD_LOCK`) with `(255, 0, 0, ANIM_STILL)` and `dev.brightness` without modifying `dev.r/g/b` or `dev.standby_*`, locking the remote Button Box in solid bright red.
* **Custom-RGB Lock (`locked = true, soft_locked = true`)**: Used when a locked box must display non-red or blacked-out LEDs — specifically `PAUSE_ALL` `(60, 45, 10)` amber `STILL`, `HIGHLIGHT_WINNER` losers `(50, 0, 0)` dim red `STILL`, `SOLO_ACTIVE` non-targets `(0, 0, 0)` `STILL`, `PROBE` non-targets `(0, 0, 0)` `STILL`, `CONFIG_BOX`/`CONFIG_ALL` with `<lock>=1`, and `SET_COLOR` on an already-locked box (e.g., Simon sequence playback). `firmware-receiver` no longer uses the `CMD_UNLOCK` + `30 ms`/`350 ms` `processSoftLockTimers()` workaround; instead, `sendConfigToBox()` sends `command = 2` (`CMD_LOCK`) directly with `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)`. Because `firmware-button-box` honors `(r, g, b, anim_mode, brightness, param)` on `CMD_LOCK` and enters `STATE_IDLE` immediately when `!isPressReply`, the box renders the custom color/animation while keeping `isLocked = true`. On a physical press while locked (`status = 2` `LOCKED_ATTEMPT`), the box flashes `STATE_LOCKED` red for `500 ms` (`isPressReply == true`) before returning to `STATE_IDLE` with `(ledR, ledG, ledB, animMode)`, and the Hub suppresses `PRESSED` and emits `BOX_ID:<id>:STATUS:LOCKED`.

---

## 3. Host Protocol Command Matrix (Serial / BLE)

All commands and events exchanged between the Host application and the Receiver Hub are plain ASCII lines terminated with a single newline character (`\n`).

### 3.1. Outgoing Commands (Host $\to$ Receiver Hub)

| Command / Opcode | Direction | Description | Payload Format | Actual Hub Response |
| :--- | :---: | :--- | :--- | :--- |
| `SET_COLOR` | Host $\to$ Hub | Sets live RGB color (and optional animation); enables Custom-RGB lock (`soft_locked`) if box is currently locked | `SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]\n` | `BOX_ID:<id>:COLOR:<r>,<g>,<b>\n` + `BOX_ID:<id>:ANIM:<name>\n` |
| `CONFIG_BOX` | Host $\to$ Hub | Atomic configuration of standby + live RGB, animation, and optional Custom-RGB lock state | `CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:<LOCKED\|IDLE>` |
| `CONFIG_ALL` | Host $\to$ Hub | Broadcasts standby + live RGB, animation, and optional Custom-RGB lock state to active boxes | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:...` per box |
| `SET_ANIM` | Host $\to$ Hub | Updates standby + live LED animation mode for a specific box | `SET_ANIM:<box_id>:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` |
| `SET_ANIM_ALL` | Host $\to$ Hub | Updates standby + live LED animation mode across all active boxes | `SET_ANIM_ALL:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` for each active box |
| `LOCK` | Host $\to$ Hub | Hard-locks physical button input in solid red (`CMD_LOCK`) on a specific box ID | `LOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` |
| `LOCK_ALL` | Host $\to$ Hub | Hard-locks all active paired button boxes in solid red (`CMD_LOCK`) | `LOCK_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` for each box |
| `LOCK_OTHERS` | Host $\to$ Hub | Hard-locks all active boxes in solid red except the specified ID | `LOCK_OTHERS:<except_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` for others |
| `UNLOCK` | Host $\to$ Hub | Unlocks physical button input on a specific box ID | `UNLOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:IDLE\n` |
| `UNLOCK_ALL` | Host $\to$ Hub | Unlocks all active paired button boxes | `UNLOCK_ALL\n` | `BOX_ID:<id>:STATUS:IDLE\n` for each box |
| `PAUSE_ALL` | Host $\to$ Hub | Master pause: backs up state, Custom-RGB locks all boxes in standby amber `(60,45,10)` `STILL` | `PAUSE_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` + `SYSTEM_MSG:PAUSE_ALL_ACTIVE\n` |
| `RESUME_ALL` | Host $\to$ Hub | Master resume: restores backed-up states (or unlocks active boxes) | `RESUME_ALL\n` | `SYSTEM_MSG:RESUME_ALL_COMPLETE\n` |
| `STAGE_READY` | Host $\to$ Hub | Pre-round staging: **unlocks** all boxes in red `(255,0,0)` `PULSE` for false-start detection | `STAGE_READY[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:PULSE` + `SYSTEM_MSG:STAGE_READY_ACTIVE\n` |
| `STAGE_GO` | Host $\to$ Hub | Round start: unlocks all boxes in vibrant green `(0,255,0)` `CIRCLE` | `STAGE_GO[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:CIRCLE` + `SYSTEM_MSG:STAGE_GO_ACTIVE\n` |
| `RESTORE_STANDBY` | Host $\to$ Hub | Post-round reset: restores NVS `standby_*` palette colors & animation unlocked | `RESTORE_STANDBY\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:STANDBY_RESTORED\n` |
| `HIGHLIGHT_WINNER` | Host $\to$ Hub | Unlocks winner in `(0,255,0)` (or custom RGB) `PULSE`; Custom-RGB locks others in dim red `(50,0,0)` `STILL` | `HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:WINNER_HIGHLIGHTED:<id>\n` |
| `SOLO_ACTIVE` | Host $\to$ Hub | Unlocks one target box with RGB/anim while Custom-RGB locking/blacking out `(0,0,0)` others | `SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<anim>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:SOLO_ACTIVE:<id>\n` |
| `PROBE` | Host $\to$ Hub | Identifies physical button: unlocks target in white `(255,255,255)` `CIRCLE`, Custom-RGB locks others `(0,0,0)` | `PROBE:<box_id>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:PROBE_ACTIVE:<id>\n` |
| `UNPROBE` | Host $\to$ Hub | Cancels probe mode and restores backed-up states to all boxes | `UNPROBE\n` | `SYSTEM_MSG:PROBE_RESTORED\n` |
| `UNREGISTER` | Host $\to$ Hub | Marks box inactive, calls `esp_now_del_peer`, and removes all NVS keys (`act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_`, `brt_`) | `UNREGISTER:<box_id>\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:Unregistered Box ID <id>\n` |
| `LIST_DEVICES` | Host $\to$ Hub | Requests status, color & animation dump of all active boxes | `LIST_DEVICES\n` | `BOX_ID:<id>:STATUS/COLOR/ANIM` lines (or `SYSTEM_MSG:No active devices in registry.`) |
| `RESET_ALL` / `CLEAR_DEVICES` | Host $\to$ Hub | Deletes ESP-NOW peers, unregisters all active boxes, and clears `receiver-hub` NVS namespace | `RESET_ALL\n` or `CLEAR_DEVICES\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:All devices reset and NVS cleared.\n` |
| `SLEEP` | Host $\to$ Hub | Commands a specific active box to enter deep sleep immediately (`CMD_SLEEP`) | `SLEEP:<box_id>\n` | `SYSTEM_MSG:SLEEP_SENT:<id>\n` |
| `SLEEP_ALL` | Host $\to$ Hub | Commands all active boxes to enter deep sleep immediately (`CMD_SLEEP`) | `SLEEP_ALL\n` | `SYSTEM_MSG:SLEEP_ALL_SENT\n` |
| `SET_SLEEP_TIMEOUT` | Host $\to$ Hub | Sets inactivity deep-sleep timeout (`0` = disabled, `1..255` min) on one or all boxes (`CMD_SET_SLEEP`) | `SET_SLEEP_TIMEOUT:[<box_id>:]<min>\n` | `SYSTEM_MSG:SLEEP_TIMEOUT_ALL:<min>\n` or `SYSTEM_MSG:SLEEP_TIMEOUT:<id>:<min>\n` |
| `ENTER_OTA` | Host $\to$ Hub | Transitions a specific active box into SoftAP Wireless OTA mode (`CMD_ENTER_OTA`) | `ENTER_OTA:<box_id>\n` | `SYSTEM_MSG:ENTER_OTA_SENT:<id>\n` |
| `SET_BRIGHTNESS` | Host $\to$ Hub | Sets global LED brightness (`1..255`, persisted in NVS `brt_<id>`) on one or all boxes | `SET_BRIGHTNESS:[<box_id>:]<val>\n` | `SYSTEM_MSG:BRIGHTNESS_ALL:<val>\n` or `SYSTEM_MSG:BRIGHTNESS:<id>:<val>\n` |
| `SET_PARAM` | Host $\to$ Hub | Sets transient animation `anim_param` (`0..255`) for a specific box | `SET_PARAM:<box_id>:<val>\n` | `SYSTEM_MSG:PARAM:<id>:<val>\n` |
| `SET_PARAM_ALL` | Host $\to$ Hub | Sets transient animation `anim_param` (`0..255`) across all active boxes | `SET_PARAM_ALL:<val>\n` | `SYSTEM_MSG:PARAM_ALL:<val>\n` |
| `FLASH` | Host $\to$ Hub | Triggers a non-destructive `CMD_FLASH` burst (`dur_ms` default `500`, `repeats` `1..10`) | `FLASH:<box_id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]\n` | Sends `CMD_FLASH` (`dur10 = clamp(dur_ms/10, 1..255)`) |

---

### 3.2. Incoming Events & Telemetry (Receiver Hub $\to$ Host)

| Event Opcode | Direction | Description | Example Payload Line | Host Action / Reactive Effect |
| :--- | :---: | :--- | :--- | :--- |
| `BOX_ID...STATUS` | Hub $\to$ Host | Button state transition event | `BOX_ID:1:STATUS:PRESSED\n` | Dispatches `button-event`, evaluates game FSM, triggers audio |
| `BOX_ID...COLOR` | Hub $\to$ Host | Confirms box RGB color setting | `BOX_ID:1:COLOR:0,128,255\n` | Updates frontend UI color indicator |
| `BOX_ID...ANIM` | Hub $\to$ Host | Confirms box LED animation mode | `BOX_ID:1:ANIM:BREATHING\n` | Updates per-box animation state in `useButtonBox` |
| `BOX_ID...CONNECTED` | Hub $\to$ Host | Signals newly booted or reconnected (>8s) box | `BOX_ID:1:CONNECTED\n` | Triggers auto-sync (`CONFIG_BOX`) with active session palette |
| `BOX_ID...FW` | Hub $\to$ Host | Reports v2 button box firmware version on first `ANNOUNCE` or version change | `BOX_ID:1:FW:2.0\n` | Logs/records connected button box firmware revision |
| `BOX_ID...EVENT` | Hub $\to$ Host | Reports secondary input edges (`RELEASED`, `LONG_PRESS`) from v2 boxes | `BOX_ID:1:EVENT:RELEASED\n`, `BOX_ID:1:EVENT:LONG_PRESS\n` | Exposes release & 1s hold telemetry without retriggering `PRESSED` |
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
ESP-NOW TX (6 Bytes): 00 00 01 02 00 00  (box_id: 0, status: 0 [ANNOUNCE], seq: 1, fw: 2.0, flags: 0x00)
  └─> Receiver Hub matches MAC [34:85:18:90:AB:CD] -> Assigns Box ID 1
Receiver Hub Serial TX:
  BOX_ID:1:STATUS:IDLE\n
  BOX_ID:1:COLOR:0,128,255\n
  BOX_ID:1:ANIM:BREATHING\n
  SYSTEM_MSG:[NEW DEVICE] Box ID:1 | MAC:34:85:18:90:AB:CD | Lock:NO\n
  BOX_ID:1:CONNECTED\n
  BOX_ID:1:FW:2.0\n
ESP-NOW RX (12 Bytes): 03 00 80 FF 01 00 C8 00 00 00 01 00
  (cmd: 3 [UNLOCK], r:0, g:128, b:255, id:1, anim:0, brt:200, param:0, dur10:0, rep:0, flags:0x01 [PING_ECHO], res:0)
```

### 4.2. Button Press in Buzzer Duel Mode

```text
[Player Hits Button #1]
ESP-NOW TX (6 Bytes): 01 01 02 02 00 00  (box_id: 1, status: 1 [PRESSED], seq: 2, fw: 2.0, flags: 0x00)
Receiver Hub Serial TX:
  BOX_ID:1:STATUS:PRESSED\n
Host App Logic: FirstWin mode triggers winner -> Host sends lock others:
Host App Serial TX:
  LOCK_OTHERS:1\n
Receiver Hub Serial TX:
  BOX_ID:2:STATUS:LOCKED\n
  BOX_ID:3:STATUS:LOCKED\n
ESP-NOW RX on Box #2 (12 Bytes): 02 FF 00 00 02 01 C8 00 00 00 00 00  (cmd: 2 [LOCK], r:255, g:0, b:0, id:2, anim:1 [STILL], brt:200)
ESP-NOW RX on Box #3 (12 Bytes): 02 FF 00 00 03 01 C8 00 00 00 00 00  (cmd: 2 [LOCK], r:255, g:0, b:0, id:3, anim:1 [STILL], brt:200)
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
ESP-NOW RX on Box #1 (12 Bytes): 03 EF 44 44 01 00 C8 00 00 00 00 00  (cmd: 3 [UNLOCK], r:239, g:68, b:68, id:1, anim:0, brt:200)
ESP-NOW RX on Box #2 (12 Bytes): 03 3B 82 F6 02 00 C8 00 00 00 00 00  (cmd: 3 [UNLOCK], r:59, g:130, b:246, id:2, anim:0, brt:200)
```

---

## 5. Error Handling, Timeouts & Re-synchronization

1. **Heartbeat Monitoring & Desync Detection**:
   * The Receiver Hub broadcasts `SYSTEM_MSG:Receiver hub is active and listening...` every **3000 ms**.
   * The host tracks `lastPingTime = Date.now()`. If no serial/BLE line is received for > 5000 ms, the host UI flags the hardware status as `OFFLINE / DESYNC`.
2. **Packet Corruption Recovery**:
   * The host parser in `handle_serial_line` strictly validates line structure with colon token counting (`split(':').len() == 4`).
   * Malformed or partial strings caused by hot-plugging are safely ignored without crashing the parser.
3. **ESP-NOW Send Ack Failures & Offline Indication**:
   * In `firmware-button-box`, `onDataSent` monitors delivery acknowledgments: if a button press packet fails MAC ACK (or receives no Hub response within `1500 ms`), `STATE_PRESSED` transitions to `STATE_FAILED` (`700 ms` red flash). Three missed keepalive ACKs set `connectionEstablished = false`, which renders a subtle dim-red pulse on the 4 cardinal pixels (`0, 8, 16, 24`) every `2000 ms` while not blacked out.
4. **Session Connect Auto-Synchronization**:
   * When a button box boots up or reconnects after being offline (> 8s), the Receiver Hub broadcasts `BOX_ID:<id>:STATUS:IDLE`, `BOX_ID:<id>:CONNECTED`, and (for v2 boxes) `BOX_ID:<id>:FW:<maj>.<min>`.
   * The host app automatically resets/configures newly connected buttons (`CONFIG_BOX`) to the current session's active palette color and animation mode, eliminating stale NVS or previous session states.
