# Receiver Hub Firmware

> **Status:** Implemented · **Code:** `firmware-receiver/include/main.h`, `firmware-receiver/src/main.cpp`, `firmware-receiver/platformio.ini` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [04 Setup & Build](../04_setup_and_build.md)

## 1. Overview
Arduino/ESP-IDF firmware for the central **ESP32 (`esp32dev`) Receiver Hub** (`QuestHub-Receiver`). It locks its 2.4 GHz Wi-Fi Station interface to **Channel 1** with fixed MAC `DE:AD:BE:EF:32:01`, runs software Wi-Fi + BLE radio coexistence (`huge_app.csv`), maintains a non-volatile Flash NVS registry of up to **10 wireless Button Boxes**, and bridges binary ESP-NOW packets with host USB Serial (`115200` baud) and BLE NUS streams simultaneously.

## 2. User Experience
- **Operator Console (iPad / Mac):** Connects to the hub via USB (`115200`) or BLE (`QuestHub-Receiver`), receives live press/pairing telemetry (`BOX_ID:<id>:...`) and `3000 ms` `SYSTEM_MSG` heartbeats, and dispatches atomic scene/lock/color commands.
- **Spectator Projector:** Indirectly reflects hub connection status and registered button box events forwarded by the host app.
- **Hardware Feedback:** Immediately answers every incoming Button Box `ANNOUNCE`, `PRESSED`, or `LOCKED_ATTEMPT` frame with a 6-byte `receiver_packet_t` carrying the box's assigned ID, lock status, RGB values, and `anim_mode`.

## 3. Rules & Behaviour
- **Zero-Config Pairing (`registerDevice`):**
  1. Matches incoming frames by 6-byte sender MAC (`findDeviceByMac`) first so rebooted or re-flashed boxes retain their assigned `box_id`.
  2. For unknown MACs, preserves `client_box_id` if unused, or assigns the lowest free integer slot, adds the peer via `esp_now_add_peer` (Channel 1, unencrypted), persists to NVS, and broadcasts `SYSTEM_MSG:[NEW DEVICE] Box ID:<id> | ...`.
- **Packet Relay (`onDataRecv`):**
  - `status == 0` (`ANNOUNCE`): When newly discovered or silent `> 8000 ms`, emits `BOX_ID:<id>:STATUS:<LOCKED|IDLE>` + `BOX_ID:<id>:CONNECTED` and calls `sendConfigToBox`.
  - `status == 1` (`PRESSED`) or `2` (`LOCKED_ATTEMPT`): Emits `BOX_ID:<id>:STATUS:<PRESSED|LOCKED>` and immediately calls `sendConfigToBox` to confirm reception on the box's LED ring.
- **RAM Scene Snapshots (`backupStates[10]`):** `PAUSE_ALL` and `PROBE:<id>` snapshot active states in RAM (`saveBackupStates()`) without overwriting NVS so `RESUME_ALL` and `UNPROBE` restore mid-round colors and locks cleanly. `STAGE_READY`, `STAGE_GO`, `HIGHLIGHT_WINNER`, and `SOLO_ACTIVE` likewise mutate RAM only, whereas `RESTORE_STANDBY` reloads saved NVS defaults.
- **BLE Advertising Lifecycle:** Stops advertising on client connect and restarts advertising `500 ms` after disconnect in `loop()`.

## 4. Configuration & Persistence
| Constant / NVS Key | Location | Value / Format | Notes |
| :--- | :--- | :--- | :--- |
| `MAX_DEVICES` | `include/main.h` | `10` | Maximum registered Button Boxes (`registry[10]`). |
| Custom Hub MAC | `src/main.cpp` | `DE:AD:BE:EF:32:01` | Set via `esp_wifi_set_mac(WIFI_IF_STA, ...)` on Wi-Fi Channel `1`. |
| Partition & Coex | `platformio.ini` | `huge_app.csv` | `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` required for simultaneous Wi-Fi + BLE. |
| NVS `"receiver-hub"` | `Preferences` | `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>` | Persists active flag, 6-byte MAC, RGB (`0–255`), lock bool, and `ButtonAnimMode` (`0–5`). |

## 5. Technical Architecture
- **Packed Binary ESP-NOW Structs (`include/main.h`):**
  - Upstream `button_box_packet_t` (**2 bytes**): `{ uint8_t box_id; uint8_t status; }` (`0 = ANNOUNCE`, `1 = PRESSED`, `2 = LOCKED_ATTEMPT`).
  - Downstream `receiver_packet_t` (**6 bytes**): `{ uint8_t command; uint8_t r; uint8_t g; uint8_t b; uint8_t assigned_id; uint8_t anim_mode; }` (`command`: `1 = SET_COLOR`, `2 = LOCK`, `3 = UNLOCK`, `4 = CONFIRM_SUCCESS`).

```mermaid
sequenceDiagram
  participant Box as "Button Box (ESP32-C3)"
  participant Hub as "Receiver Hub (ESP32)"
  participant Host as "Host App (Mac / iPad)"
  Box->>Hub: "button_box_packet_t (2B: box_id, status=1)"
  Hub->>Host: "BOX_ID:<id>:STATUS:PRESSED (USB + BLE NUS)"
  Hub->>Box: "receiver_packet_t (6B: cmd, RGB, assigned_id, anim)"
  Host->>Hub: "LOCK_OTHERS:<id>"
  Hub->>Box: "receiver_packet_t (cmd=2 LOCK to peers)"
```

## 6. Localization
- Firmware emits English/ASCII protocol tokens (`BOX_ID`, `STATUS`, `SYSTEM_MSG`); the host app localizes device cards and connection badges via `receiverConnected`, `activeNodes`, and `resetDevices` in `useI18n.ts`.

## 7. Limitations & Edge Cases
- **Locked Command Forces Solid Red ([TD-001](../../technical-debt.md)):** `sendConfigToBox` only sends `command = 2` (`LOCK`) or `3` (`UNLOCK`), and Button Boxes render `isLocked` as solid red `(255,0,0)` instead of custom `PAUSE_ALL` amber or dim loser colors.
- **First Pairing Off-by-Zero ([TD-002](../../technical-debt.md)):** Pairing an unconfigured box (`box_id = 0`) against an empty hub assigns `assigned_id = 0` (`BOX_ID:0`) instead of starting at `1`.
- **RTOS Callback Blocking & BLE Framing ([TD-006](../../technical-debt.md)):** `onDataRecv` and BLE `onWrite` run directly in Wi-Fi/BLE callbacks, and `broadcastOutput` calls `delay(10)` per BLE notification line.
- **Registry Slot & Peer Exhaustion on `UNREGISTER` ([TD-007](../../technical-debt.md)):** `UNREGISTER:<id>` marks `active = false` without compacting `deviceCount`, deleting `r_`/`g_`/`b_`/`lock_` NVS keys, or calling `esp_now_del_peer()`.
- **File Size Hotspot ([TD-011](../../technical-debt.md)):** `firmware-receiver/src/main.cpp` is `990` lines (above the 800-line modular ceiling).

## 8. Acceptance Checklist
- [ ] On boot, the hub sets STA MAC `DE:AD:BE:EF:32:01` on Channel 1, advertises BLE `QuestHub-Receiver`, and restores saved NVS entries.
- [ ] Pressing a previously unseen Button Box dynamically registers it in NVS and broadcasts `[NEW DEVICE]` plus `STATUS` over both USB and BLE.
- [ ] Executing `PAUSE_ALL` followed by `RESUME_ALL` restores pre-pause per-box colors, animations, and lock states without altering NVS.
- [ ] Executing `RESET_ALL` clears NVS `Preferences` and broadcasts `STATUS:UNREGISTERED` for every active box.
