# 02 — Receiver Hub Firmware — Implementation Memory

**Docs:** [EN](../../en/features/02-receiver-hub-firmware.md) · [RU](../../ru/features/02-receiver-hub-firmware.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [03 Serial Protocol](../../en/03_serial_protocol.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Arduino/ESP-IDF firmware for the central **ESP32 (`esp32dev`) Receiver Hub** (`firmware-receiver/`). It locks Wi-Fi Station mode to Channel 1 with custom MAC `DE:AD:BE:EF:32:01`, runs software Wi-Fi + BLE coexistence (`huge_app.csv` partition) to host both **ESP-NOW** and the **BLE Nordic UART Service (`QuestHub-Receiver`)** simultaneously alongside `115200` baud USB UART, and maintains an NVS-backed registry of up to 10 wireless button boxes.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Build config | `firmware-receiver/platformio.ini` | `board = esp32dev`, `huge_app.csv`, `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1`, `115200` baud |
| Header / structs | `firmware-receiver/include/main.h` | `MAX_DEVICES` (`10`), `button_box_packet_t` (2B), `receiver_packet_t` (6B), `ButtonAnimMode`, `ButtonBoxDevice` |
| Firmware entry & modules | `firmware-receiver/src/main.cpp` (`52`L), `firmware-receiver/src/ble_nus.{h,cpp}` (`19`/`247`L), `firmware-receiver/src/device_registry.{h,cpp}` (`67`/`568`L), `firmware-receiver/src/espnow_transport.{h,cpp}` (`44`/`149`L), `firmware-receiver/src/serial_protocol.{h,cpp}` (`14`/`594`L) | Modular split (`TD-011` Resolved): `setup()`/`loop()` (`main.cpp`), BLE NUS (`initBLE`, `broadcastOutput`), NVS registry (`loadRegistry`, `saveDevice`, `registerDevice`, `saveBackupStates`, `restoreBackupStates`), ESP-NOW (`initWiFi`, `initESPNow`, `onDataRecv`, `sendConfigToBox`), and Serial/BLE ASCII handler (`processCommand`) |
| Persistence | ESP32 Flash NVS (`Preferences` `"receiver-hub"`) | Keys per `box_id`: `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>` |
| Tests | `firmware-receiver/test/README` | No automated PlatformIO unit tests yet |

## 3. Key Flows
1. **Boot Sequence (`setup()`)**: Initializes `Serial` at `115200` (waits on `while (!Serial)`), sets `WIFI_STA` on Channel 1 with MAC `DE:AD:BE:EF:32:01` (`esp_wifi_set_mac`), starts ESP-NOW, starts BLE advertising as `"QuestHub-Receiver"` (`SERVICE_UUID` `6e400001-b5a3-f393-e0a9-e50e24dcca9e`), and loads paired devices from NVS `Preferences` `"receiver-hub"` (`loadRegistry`).
2. **Dynamic Box Pairing & Press Relay (`onDataRecv`)**:
   - Validates `len >= sizeof(button_box_packet_t)` (2 bytes) and calls `registerDevice(packet.box_id, mac_addr)`.
   - `registerDevice` matches by 6-byte MAC first (`findDeviceByMac`); otherwise keeps `client_box_id` if free or assigns the lowest unused integer starting at `0`, saving to NVS and broadcasting `[NEW DEVICE]` / `[MAC UPDATE]`.
   - If `status == 0` (`ANNOUNCE`) and the box is newly seen or silent `> 8000 ms`, broadcasts `BOX_ID:<id>:STATUS:<LOCKED|IDLE>` + `BOX_ID:<id>:CONNECTED` and pushes current config via `sendConfigToBox`.
   - If `status == 1` (`PRESSED`) or `2` (`LOCKED_ATTEMPT`), broadcasts `BOX_ID:<id>:STATUS:<PRESSED|LOCKED>` and immediately calls `sendConfigToBox(idx)` so the box receives its downstream confirmation packet.
3. **Temporary Scene Overrides (`PAUSE_ALL` / `PROBE`)**: `saveBackupStates()` snapshots `active`, `locked`, `r`, `g`, `b`, and `anim_mode` into RAM `backupStates[MAX_DEVICES]` without overwriting NVS, allowing `RESUME_ALL` and `UNPROBE` to restore mid-round colors/locks cleanly.

## 4. Invariants & Business Rules
- `button_box_packet_t` (2B) and `receiver_packet_t` (6B) must match `firmware-button-box/include/main.h` byte-for-byte (`__attribute__((packed))`).
- Wi-Fi must remain on **Channel 1** (`WIFI_SECOND_CHAN_NONE`) and `huge_app.csv` + `CONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` must stay enabled in `firmware-receiver/platformio.ini` because BLE + Wi-Fi/ESP-NOW stacks exceed the default ESP32 app partition and share one 2.4 GHz radio.
- BLE advertising stops on client connect (`MyServerCallbacks::onConnect`) and restarts `500 ms` after disconnect in `loop()`.

## 5. Decisions
- [ADR-002](../decisions.md#adr-002): Custom Hub MAC `DE:AD:BE:EF:32:01` on locked Channel 1 for zero-config pairing.
- [ADR-003](../decisions.md#adr-003): Simultaneous Serial + BLE NUS broadcast via `broadcastOutput`.

## 6. Gotchas & Known Limitations
- **[GOT-002](../gotchas.md#got-002)**: `sendConfigToBox` only emits `packet.command = 2` (`LOCK`) or `3` (`UNLOCK`), so locked boxes ignore custom RGB (e.g., `PAUSE_ALL` amber) and show solid red.
- **[GOT-006](../gotchas.md#got-006)**: `broadcastOutput` sleeps `delay(10)` per BLE notification line, and `MyRxCallbacks::onWrite` flushes partial non-`\n` buffers at the end of each GATT write.
- **[GOT-007](../gotchas.md#got-007)**: First unconfigured box (`box_id = 0`) is assigned ID `0` when slot `0` is free.
- **[GOT-008](../gotchas.md#got-008)**: `UNREGISTER:<id>` neither decrements `deviceCount` (`MAX_DEVICES = 10`) nor removes `r_`/`g_`/`b_`/`lock_` keys from NVS.
- **`TD-011` Resolved:** `firmware-receiver/src/main.cpp` (`52`L) is now split into cohesive `{ble_nus,device_registry,espnow_transport,serial_protocol}.{h,cpp}` modules, all below the 800-line ceiling.
- `setup()` blocks on `while (!Serial) { delay(10); }` — harmless on ESP32 boards with UART0 bridge chips (`esp32dev`), but would hang on native USB-CDC boards if ported without care.

## 7. Extension Points
- Send `packet.command = 1` (or update button-box `LOCK` handling) if distinct locked-state LED colors (such as `PAUSE_ALL` standby amber or dim red loser lights) are desired on physical hardware.

_Last curated: 2026-11-14 (TD-011 modular firmware split sync)_
