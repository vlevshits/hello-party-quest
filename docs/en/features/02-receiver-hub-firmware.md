# Receiver Hub Firmware

> **Status:** Implemented · **Code:** `firmware-receiver/include/main.h`, `firmware-receiver/src/main.cpp`, `firmware-receiver/src/espnow_transport.{h,cpp}`, `firmware-receiver/src/ble_nus.{h,cpp}`, `firmware-receiver/src/device_registry.{h,cpp}`, `firmware-receiver/src/serial_protocol.{h,cpp}`, `firmware-receiver/platformio.ini` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [04 Setup & Build](../04_setup_and_build.md)

## 1. Overview
Modular 5-unit Arduino/ESP-IDF firmware (**Hub v2**) for the central **ESP32 (`esp32dev`) Receiver Hub** (`QuestHub-Receiver`). It locks its 2.4 GHz Wi-Fi Station interface to **Channel 1** with fixed MAC `DE:AD:BE:EF:32:01`, runs software Wi-Fi + BLE radio coexistence (`huge_app.csv`), maintains a non-volatile Flash NVS registry of up to **10 wireless Button Boxes** (`1..10`), decouples Wi-Fi and BLE callbacks via FreeRTOS queues (`espNowRxQueue`, `bleRxQueue`, `bleTxQueue`), and bridges binary ESP-NOW packets (`6`-byte upstream / `12`-byte downstream with legacy `len >= 2` v1 coexistence) with host USB Serial (`115200` baud) and BLE NUS (`MTU 247`) streams simultaneously.

## 2. User Experience
- **Operator Console (iPad / Mac):** Connects to the hub via USB (`115200`) or BLE (`QuestHub-Receiver`), receives live press/release/long-press/firmware telemetry (`BOX_ID:<id>:...`) and `3000 ms` `SYSTEM_MSG` heartbeats, and dispatches atomic scene, brightness, parameter, flash, sleep, OTA, and lock commands.
- **Spectator Projector:** Indirectly reflects hub connection status and registered button box events forwarded by the host app.
- **Hardware Feedback:** Immediately answers every incoming Button Box `ANNOUNCE`, `PRESSED`, or `LOCKED_ATTEMPT` frame with a 12-byte `receiver_packet_t` carrying the box's assigned ID (`1..10`), lock opcode (`CMD_LOCK` vs `CMD_UNLOCK`), RGB values, `anim_mode` (`0..10`), `brightness` (`1..255`), `anim_param` (`0..255`), and `PKT_FLAG_PING_ECHO` (on `ANNOUNCE` echoes so boxes can still deep-sleep).

## 3. Rules & Behaviour
- **Zero-Config Pairing & Strict `1..10` ID Allocation (`registerDevice`, `parseValidBoxId`):**
  1. Matches incoming frames by 6-byte sender MAC (`findDeviceByMac`) first so rebooted or re-flashed boxes retain their assigned `box_id`.
  2. For unknown MACs, preserves `client_box_id` if within `1..10` and unused, or assigns the lowest free integer ID in `1..10` (`findDeviceIndex` / `isBoxIdActive`), reusing inactive slots via `ensureDeviceSlot()`. If all 10 slots are active, returns `INVALID_BOX_ID` (`0xFF`) and emits `SYSTEM_MSG:ERROR - Device registry full, cannot register new box.`.
  3. On `loadRegistry()` boot, automatically purges any legacy `box_id == 0` NVS keys (`act_0`..`brt_0`). On `UNREGISTER:<id>`, MAC replacement, or `RESET_ALL` (`CLEAR_DEVICES`), removes ESP-NOW peers (`esp_now_del_peer`) and cleans all NVS keys (`act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_`, `brt_`).
  4. `parseValidBoxId()` validates strict numeric `1..10` box IDs across all box-targeted ASCII commands—including `LOCK_OTHERS:<except_id>`—silently ignoring invalid or out-of-range IDs.
- **FreeRTOS Callback Decoupling (`loop()` on Core 1):**
  - `espnow_transport.cpp`: `onDataRecv` accepts `len >= 2` (zero-padding legacy 2-byte v1 frames alongside 6-byte v2 `button_box_packet_t` and recording `item.packetLen`) and pushes frames + MAC into `espNowRxQueue` (depth `32`), drained by `dequeueEspNowPacket()` in `main.cpp`.
  - `ble_nus.cpp`: `NUSRxCallbacks::onWrite` accumulates GATT chunks in `bleAccumBuf[128]` until `\n` and pushes lines into `bleRxQueue` (depth `16`); `enqueueBleTx` pushes outgoing lines (`160` bytes) into `bleTxQueue` (depth `48`), drained non-blockingly by `drainBleTxQueue()` at `>= 4 ms` per `peerMtu - 3` slice.
- **v2 Event Deduplication, Telemetry & `PKT_FLAG_PING_ECHO`:**
  - **100 ms `seq` Deduplication:** For v2 event packets (`item.packetLen >= sizeof(button_box_packet_t)` and `dev.fw_major >= 2`) other than `BTN_STATUS_ANNOUNCE`, `handleEspNowPacket()` drops duplicate `item.packet.seq` packets arriving within `EVENT_DEDUP_WINDOW_MS = 100 ms`.
  - **Firmware & Secondary Edge Telemetry:** On the first v2 `ANNOUNCE` (or after `> 8000 ms` reconnect silence or version change), emits `BOX_ID:<id>:FW:<fw_major>.<fw_minor>`. `BTN_STATUS_RELEASED` (`3`) emits `BOX_ID:<id>:EVENT:RELEASED` and `BTN_STATUS_LONG_PRESS` (`4`) emits `BOX_ID:<id>:EVENT:LONG_PRESS` without triggering a reply packet or altering lock state.
  - **Sleep-Safe `ANNOUNCE` Echoes:** `BTN_STATUS_ANNOUNCE` calls `sendConfigToBox(idx, true)`, setting `PKT_FLAG_PING_ECHO` (`0x01`) so Button Boxes sync config without resetting their inactivity deep-sleep timer. Press replies call `sendConfigToBox(idx, false)`.
- **Standby vs Live Override Separation & Custom-RGB Lock (`device_registry.cpp`):**
  - Persistent `standby_r/g/b/anim` and `brightness` (`brt_<id>`) are stored separately from transient stage `r/g/b/anim_mode/anim_param` fields; `saveDevice()` writes `standby_*` and `brightness` to NVS so transient `LOCK`/`STAGE_*`/`PAUSE_ALL`/`PROBE`/`SET_PARAM` states never corrupt saved team colors.
  - **Hard Red Lock (`locked && !soft_locked`):** `LOCK`, `LOCK_ALL`, and `LOCK_OTHERS` call `sendConfigToBox()`, transmitting `CMD_LOCK` (`2`) with `(255, 0, 0, ANIM_STILL)` and `dev.brightness` while keeping `dev.r/g/b` and `dev.standby_*` intact on the Hub.
  - **Custom-RGB Lock (`locked && soft_locked`):** `PAUSE_ALL` `(60,45,10)` amber `STILL`, `HIGHLIGHT_WINNER` losers `(50,0,0)` `STILL`, `SOLO_ACTIVE` non-targets `(0,0,0)` `STILL`, `PROBE` non-targets `(0,0,0)` `STILL`, `CONFIG_BOX`/`CONFIG_ALL` with `<lock>=1`, and `SET_COLOR` on a locked box transmit `CMD_LOCK` (`2`) directly with `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)`. Pressing a locked box suppresses `PRESSED`, emits `BOX_ID:<id>:STATUS:LOCKED`, and replies via `sendConfigToBox(idx, false)`.
- **Extended v2 ASCII Commands (`serial_protocol.cpp`):**
  - `SLEEP:<box_id>` / `SLEEP_ALL` (`CMD_SLEEP = 7`), `SET_SLEEP_TIMEOUT:[<box_id>:]<min>` (`CMD_SET_SLEEP = 8`, `0..255` min, `0` = disabled), `ENTER_OTA:<box_id>` (`CMD_ENTER_OTA = 9`), `SET_BRIGHTNESS:[<box_id>:]<val>` (`1..255`, saved to `brt_<id>`), `SET_PARAM:<box_id>:<val>` / `SET_PARAM_ALL:<val>` (`0..255` transient `anim_param`), and `FLASH:<box_id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]` (`CMD_FLASH = 6`, `dur_ms` default `500`, `repeats` `1..10`).
- **RAM Scene Snapshots (`backupStates[10]`):** `PAUSE_ALL` and `PROBE:<id>` snapshot active states (`r/g/b/anim_mode/anim_param`, `locked`, `soft_locked`) in RAM (`saveBackupStates()`) so `RESUME_ALL` and `UNPROBE` restore mid-round colors and locks cleanly. `RESTORE_STANDBY` copies `standby_*` back to live RGB/animation, resets `anim_param = 0`, and unlocks all active boxes.
- **BLE Advertising Lifecycle:** Negotiates `BLEDevice::setMTU(247)`, stops advertising on client connect, and restarts advertising `500 ms` after disconnect in `loop()`.

## 4. Configuration & Persistence
| Constant / NVS Key | Location | Value / Format | Notes |
| :--- | :--- | :--- | :--- |
| `MAX_DEVICES` / `CMD_LINE_MAX_LEN` | `include/main.h` | `10` / `128` bytes | `1..10` valid box IDs (`INVALID_BOX_ID = 0xFF`); bounded UART/BLE line buffers. |
| `EVENT_DEDUP_WINDOW_MS` | `src/device_registry.cpp` | `100 ms` | Drops duplicate v2 `seq` event packets within window. |
| `DEFAULT_BOX_BRIGHTNESS` / `DEFAULT_BOX_SLEEP_MIN` | `src/device_registry.cpp` | `200` / `10 min` | Default global brightness (`1..255`) and sleep timeout (`0..255`). |
| Custom Hub MAC | `src/espnow_transport.cpp` | `DE:AD:BE:EF:32:01` | Set via `esp_wifi_set_mac(WIFI_IF_STA, ...)` on Wi-Fi Channel `1`. |
| FreeRTOS Queues | `espnow_transport` / `ble_nus` | `espNowRxQueue(32)`, `bleRxQueue(16)`, `bleTxQueue(48)` | Decouples Wi-Fi & BLE callbacks from `loop()`. |
| Partition & Coex | `platformio.ini` | `huge_app.csv` | `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` required for simultaneous Wi-Fi + BLE. |
| NVS `"receiver-hub"` | `src/device_registry.cpp` | `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>`, `brt_<id>` | Persists active flag, 6-byte MAC, `standby_*` RGB (`0–255`), lock bool, `standby_anim` (`0–10`), and `brightness` (`1–255`). |

## 5. Technical Architecture
- **Packed Binary ESP-NOW Structs (`include/main.h`):**
  - Upstream `button_box_packet_t` (**6 bytes**, `len >= 2` legacy v1 coexistence): `{ uint8_t box_id; uint8_t status; uint8_t seq; uint8_t fw_major; uint8_t fw_minor; uint8_t flags; }` (`status`: `0 = ANNOUNCE`, `1 = PRESSED`, `2 = LOCKED_ATTEMPT`, `3 = RELEASED`, `4 = LONG_PRESS`).
  - Downstream `receiver_packet_t` (**12 bytes**): `{ uint8_t command; uint8_t r; uint8_t g; uint8_t b; uint8_t assigned_id; uint8_t anim_mode; uint8_t brightness; uint8_t param; uint8_t flash_duration_10ms; uint8_t flash_repeats; uint8_t flags; uint8_t reserved; }` (`command`: `1..9`, `anim_mode`: `0..10`, `flags`: `PKT_FLAG_PING_ECHO = 0x01`, `PKT_FLAG_SUPPRESS_FLASH = 0x02`).

```mermaid
sequenceDiagram
  participant Box as "Button Box (ESP32-C3)"
  participant Hub as "Receiver Hub (ESP32 Core 1 Loop)"
  participant Host as "Host App (Mac / iPad)"
  Box->>Hub: "button_box_packet_t (6B [or 2B v1] -> espNowRxQueue)"
  Hub->>Hub: "100 ms seq dedup (v2) + NVS MAC lookup"
  Hub->>Host: "BOX_ID:<id>:STATUS:PRESSED / EVENT:RELEASED / FW:2.0"
  Hub->>Box: "receiver_packet_t (12B: cmd=3, RGB, id, anim, brt, param, flags)"
  Host->>Hub: "HIGHLIGHT_WINNER:<id> (or LOCK_OTHERS:<id>)"
  Hub->>Box: "receiver_packet_t (cmd=2: custom RGB/anim or 255,0,0 hard red)"
```

## 6. Localization
- Firmware emits English/ASCII protocol tokens (`BOX_ID`, `STATUS`, `COLOR`, `ANIM`, `CONNECTED`, `FW`, `EVENT`, `SYSTEM_MSG`); the host app localizes device cards and connection badges via `receiverConnected`, `activeNodes`, and `resetDevices` in `src/i18n/`.

## 7. Limitations & Edge Cases
- **10-Box Registry Ceiling:** `MAX_DEVICES = 10` matches ESP-NOW peer budgets alongside BLE coexistence; an 11th unique box receives `SYSTEM_MSG:ERROR - Device registry full, cannot register new box.` until an unused box is unregistered (`UNREGISTER:<id>` or `RESET_ALL`).
- **Custom-RGB Lock & Brief Press Flash:** `Custom-RGB Lock` sends `CMD_LOCK` (`2`) directly with the box's custom `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)` while keeping `dev.standby_*` and `dev.r/g/b` intact on the Hub. Pressing a locked box flashes `STATE_LOCKED` red `(255, 0, 0)` on the Button Box for `500 ms` locally (`isPressReply == true` on the Hub's `CMD_LOCK` reply) and then returns directly to `STATE_IDLE` rendering the configured custom RGB/animation or blackout.
- **v1/v2 Coexistence:** Legacy 2-byte Button Boxes (`packetLen < 6`) continue to register and play without emitting `BOX_ID:<id>:FW:` or participating in `seq` deduplication.

## 8. Acceptance Checklist
- [ ] On boot, the hub sets STA MAC `DE:AD:BE:EF:32:01` on Channel 1, advertises BLE `QuestHub-Receiver`, purges any legacy `act_0` keys, and restores saved NVS entries including `brt_<id>`.
- [ ] Pressing or announcing a v2 Button Box dynamically registers it in NVS, emits `BOX_ID:<id>:FW:2.0` once on connect, sets `PKT_FLAG_PING_ECHO` on `ANNOUNCE` echoes, and deduplicates repeat `seq` frames within `100 ms`.
- [ ] Executing `PAUSE_ALL` followed by `RESUME_ALL` restores pre-pause per-box colors, animations, parameters, and lock states without altering NVS.
- [ ] Executing `SET_BRIGHTNESS`, `SET_PARAM`, `FLASH`, `SLEEP`, `SET_SLEEP_TIMEOUT`, `ENTER_OTA`, or `LOCK_OTHERS:<valid_id>` validates `1..10` box IDs and dispatches the expected 12-byte `receiver_packet_t`.
- [ ] Executing `RESET_ALL` clears NVS `Preferences` and broadcasts `STATUS:UNREGISTERED` for every active box.
