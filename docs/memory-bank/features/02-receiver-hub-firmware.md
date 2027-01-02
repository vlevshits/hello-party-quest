# 02 — Receiver Hub Firmware — Implementation Memory

**Docs:** [EN](../../en/features/02-receiver-hub-firmware.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [03 Serial Protocol](../../en/03_serial_protocol.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Modular 5-unit Arduino/ESP-IDF firmware (`v2` companion) for the central **ESP32 (`esp32dev`) Receiver Hub** (`firmware-receiver/`). It locks Wi-Fi Station mode to Channel 1 with custom MAC `DE:AD:BE:EF:32:01`, runs software Wi-Fi + BLE coexistence (`huge_app.csv` partition) to host **ESP-NOW** and the **BLE Nordic UART Service (`QuestHub-Receiver`, MTU `247`)** simultaneously alongside `115200` baud USB UART, decouples Wi-Fi/BLE callbacks from `loop()` via FreeRTOS queues, maintains an NVS-backed registry of up to 10 wireless button boxes (`1..10`), and supports bidirectional v1 (`2`B RX) and v2 (`6`B RX / `12`B TX) ESP-NOW coexistence with per-box brightness, animation parameters, sleep timeouts, custom flashes, and remote OTA triggers.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Build config | `firmware-receiver/platformio.ini` | `board = esp32dev`, `huge_app.csv`, `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1`, `115200` baud |
| Header / structs | `firmware-receiver/include/main.h` (`99`L) | `MAX_DEVICES` (`10`), `INVALID_BOX_ID` (`0xFF`), `CMD_LINE_MAX_LEN` (`128`), `PKT_FLAG_PING_ECHO`, `PKT_FLAG_SUPPRESS_FLASH`, `UPSTREAM_FLAG_*`, `button_box_packet_t` (`6`B), `receiver_packet_t` (`12`B), `ButtonEventStatus` (`0..4`), `ReceiverPacketCmd` (`1..9`), `ButtonAnimMode` (`0..10`, `ANIM_MAX`) |
| Firmware entry | `firmware-receiver/src/main.cpp` (`49`L) | `setup()` + `loop()` draining `dequeueEspNowPacket()`, `dequeueBleCommand()`, `handleSerialInput()`, `drainBleTxQueue()`, and emitting `3 s` heartbeat |
| BLE NUS unit | `firmware-receiver/src/ble_nus.{h,cpp}` (`19`/`247`L) | `BLEDevice::setMTU(247)`, `NUSRxCallbacks::onWrite` (`bleAccumBuf[128]` `\n` framing → `bleRxQueue` depth `16`), `enqueueBleTx` → `bleTxQueue` (depth `48`) drained `>= 4 ms` per slice |
| NVS & lock registry | `firmware-receiver/src/device_registry.{h,cpp}` (`74`/`587`L) | `RegisteredDevice` (`standby_r/g/b/anim` vs live `r/g/b/anim_mode`, `brightness`, `anim_param`, `sleep_timeout_min`, `fw_major/minor`, `lastEventSeq`, `locked`, `soft_locked`), `parseAnimMode()`/`getAnimName()` (`0..10`), `loadRegistry()`, `saveDevice()`, `ensureDeviceSlot()`, `registerDevice()`, `unregisterDevice()`, `resetAllDevices()`, `saveBackupStates()`, `restoreBackupStates()`, `sendConfigToBox()`, `handleEspNowPacket()` |
| ESP-NOW transport | `firmware-receiver/src/espnow_transport.{h,cpp}` (`51`/`166`L) | `EspNowRxItem` (`mac`, `packetLen`, `button_box_packet_t`), `initWiFi()`, `initESPNow()`, `onDataRecv()` (`len >= 2` RX → `espNowRxQueue` depth `32`), `sendPacketToBox()` (`12`B TX), `removePeer()` (`esp_now_del_peer`) |
| Serial/BLE parser | `firmware-receiver/src/serial_protocol.{h,cpp}` (`14`/`790`L) | `handleSerialInput()`, `processCommand()` (opcodes including `SLEEP_ALL`, `SLEEP:<id>`, `SET_SLEEP_TIMEOUT`, `ENTER_OTA:<id>`, `SET_BRIGHTNESS`, `SET_PARAM*`, `FLASH`, `PROGRESS`..`CONFETTI`, `parseValidBoxId` on `LOCK_OTHERS:`) |
| Persistence | ESP32 Flash NVS (`Preferences` `"receiver-hub"`) | Keys per `box_id` (`1..10`): `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>`, `brt_<id>` (`DEFAULT_BOX_BRIGHTNESS = 200`) |
| Tests | `firmware-receiver/test/README` | No automated PlatformIO unit tests yet (flashed to `/dev/cu.usbserial-0001` and verified via `host-app` integration) |

## 3. Key Flows
1. **Boot Sequence (`setup()`)**: Initializes `Serial` at `115200` (waits on `while (!Serial)`), sets `WIFI_STA` on Channel 1 with MAC `DE:AD:BE:EF:32:01` (`esp_wifi_set_mac`), starts ESP-NOW (`espNowRxQueue`), starts BLE advertising as `"QuestHub-Receiver"` (`SERVICE_UUID` `6e400001-b5a3-f393-e0a9-e50e24dcca9e`, MTU `247`), and loads paired devices (`1..MAX_DEVICES`, purging any legacy `act_0` keys) from NVS `Preferences` `"receiver-hub"` (`loadRegistry`).
2. **FreeRTOS Callback Decoupling, v1/v2 Coexistence & Dynamic Pairing (`onDataRecv` → `handleEspNowPacket`)**:
   - `onDataRecv` (Wi-Fi Core 0) accepts `len >= 2`, zero-pads `EspNowRxItem` and records `packetLen` (`min(len, sizeof(button_box_packet_t))`) into `espNowRxQueue` (depth `32`), drained on Core 1 in `loop()`.
   - `registerDevice(packet.box_id, mac)` matches by 6-byte MAC first (`findDeviceByMac`); otherwise preserves `client_box_id` if in `1..MAX_DEVICES` and inactive, or assigns the lowest free integer in `1..MAX_DEVICES` via `ensureDeviceSlot()`.
   - When `item.packetLen >= 6` (`isV2Packet`), updates `fw_major`/`fw_minor` and deduplicates non-announce events (`seq == lastEventSeq` within `100 ms` `EVENT_DEDUP_WINDOW_MS` when `fw_major >= 2`).
   - On `BTN_STATUS_ANNOUNCE` (`0`): if newly seen or silent `> 8000 ms`, emits `BOX_ID:<id>:STATUS:<LOCKED|IDLE>`, `BOX_ID:<id>:CONNECTED`, and (for v2 boxes on connect/fw-change) `BOX_ID:<id>:FW:<maj>.<min>`, then replies with `sendConfigToBox(idx, true)` (`PKT_FLAG_PING_ECHO` so sleeping boxes do not reset their inactivity timer).
   - On `BTN_STATUS_RELEASED` (`3`) or `BTN_STATUS_LONG_PRESS` (`4`): emits `BOX_ID:<id>:EVENT:RELEASED` or `BOX_ID:<id>:EVENT:LONG_PRESS` without overwriting lock state.
   - On `BTN_STATUS_PRESSED` (`1`) or `BTN_STATUS_LOCKED_ATTEMPT` (`2`): emits `BOX_ID:<id>:STATUS:<PRESSED|LOCKED>` and immediately replies via `sendConfigToBox(idx, false)`.
3. **Standby Separation & `CMD_LOCK` Custom-RGB Lock (`sendConfigToBox`)**:
   - `saveDevice()` always writes `standby_r/g/b/anim` and `brightness` (`brt_<id>`) to NVS (never transient stage `r/g/b/anim_mode` or `anim_param`).
   - `!dev.locked` → sends `CMD_UNLOCK` (`3`) with `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)`.
   - `dev.locked && !dev.soft_locked` (**Hard Red Lock**) → sends `CMD_LOCK` (`2`) with `(255, 0, 0, ANIM_STILL, dev.brightness, 0)`.
   - `dev.locked && dev.soft_locked` (**Custom-RGB Lock**) → sends `CMD_LOCK` (`2`) directly with `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)`.
4. **Extended v2 Host Commands (`serial_protocol.cpp`)**:
   - `SLEEP_ALL` / `SLEEP:<id>` → sends `CMD_SLEEP` (`7`) and emits `SYSTEM_MSG:SLEEP_ALL_SENT` / `SYSTEM_MSG:SLEEP_SENT:<id>`.
   - `SET_SLEEP_TIMEOUT:[<id>:]<min>` → updates `sleep_timeout_min` (`0..255`, `0` = disabled) and sends `CMD_SET_SLEEP` (`8`) with `flash_repeats = min`.
   - `ENTER_OTA:<id>` → sends `CMD_ENTER_OTA` (`9`) and emits `SYSTEM_MSG:ENTER_OTA_SENT:<id>`.
   - `SET_BRIGHTNESS:[<id>:]<val>` → persists `brt_<id>` (`1..255`), pushes `sendConfigToBox`, and emits `SYSTEM_MSG:BRIGHTNESS[_ALL]`.
   - `SET_PARAM_ALL:<val>` / `SET_PARAM:<id>:<val>` → sets transient `anim_param` (`0..255`) for `PROGRESS`/`QUADRANTS`/animation speed and pushes `sendConfigToBox`.
   - `FLASH:<id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]` → sends `CMD_FLASH` (`6`) with `flash_duration_10ms` (`1..255`, default `50` = `500 ms`) and `flash_repeats` (`1..10`, default `1`).
5. **Temporary Scene Overrides (`PAUSE_ALL` / `PROBE`)**: `saveBackupStates()` snapshots `box_id`, `locked`, `soft_locked`, `r`, `g`, `b`, `anim_mode`, and `anim_param` into RAM `backupStates[MAX_DEVICES]` without overwriting NVS, allowing `RESUME_ALL` and `UNPROBE` to restore mid-round scenes cleanly.

## 4. Invariants & Business Rules
- `button_box_packet_t` (`6`B) and `receiver_packet_t` (`12`B) must match `firmware-button-box/include/main.h` byte-for-byte (`__attribute__((packed))`, verified by `static_assert`).
- Valid assigned box IDs are strictly `1..MAX_DEVICES` (`1..10`); `box_id == 0` means empty/unregistered, and `LOCK_OTHERS:` validates target IDs via `parseValidBoxId`.
- Wi-Fi must remain on **Channel 1** (`WIFI_SECOND_CHAN_NONE`) and `huge_app.csv` + `CONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` must stay enabled in `firmware-receiver/platformio.ini`.
- BLE advertising stops on client connect and restarts `500 ms` after disconnect in `loop()`.

## 5. Decisions
- [ADR-002](../decisions.md#adr-002): Custom Hub MAC `DE:AD:BE:EF:32:01` on locked Channel 1 for zero-config pairing.
- [ADR-003](../decisions.md#adr-003): Simultaneous Serial + BLE NUS broadcast via `broadcastOutput`.
- [ADR-023](../decisions.md#adr-023): Extensible `6`B / `12`B v2 binary protocol with bidirectional v1/v2 coexistence and `PKT_FLAG_PING_ECHO`.

## 6. Gotchas & Known Limitations
- **`serial_protocol.cpp` File-Size Hotspot (`790` L):** Approaches the `800`-line hard ceiling (exceeding the `600`-line soft warning). Split command groups (`serial_commands_*.cpp`) before adding new ASCII commands.
- `setup()` blocks on `while (!Serial) { delay(10); }` — harmless on ESP32 boards with UART0 bridge chips (`esp32dev`), but would hang on native USB-CDC boards if ported without care.
- `host-app/src-tauri/src/serial.rs` strictly dispatches `button-event` on `BOX_ID:<id>:STATUS:<status>`; new v2 lines (`BOX_ID:<id>:FW:<maj>.<min>`, `BOX_ID:<id>:EVENT:RELEASED|LONG_PRESS`, `SYSTEM_MSG:*`) safely update `lastSeen` in `useDeviceRegistry.ts` without firing unintended button presses or OS macros.

## 7. Extension Points
- Split `firmware-receiver/src/serial_protocol.cpp` into command-group modules before extending the ASCII surface further, and add PlatformIO native unit tests in `firmware-receiver/test/` for `parseAnimMode`, `registerDevice`, and `processCommand`.

_Last curated: 2027-01-02 (Receiver Hub v3.0: real factory MAC, dynamic channel, MAX_DEVICES=20, quest_link v2 router; see docs/en/03_serial_protocol.md)_
