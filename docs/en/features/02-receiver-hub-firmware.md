# Receiver Hub Firmware

> **Status:** Implemented · **Code:** `firmware-receiver/include/main.h`, `firmware-receiver/src/main.cpp`, `firmware-receiver/src/espnow_transport.{h,cpp}`, `firmware-receiver/src/ble_nus.{h,cpp}`, `firmware-receiver/src/device_registry.{h,cpp}`, `firmware-receiver/src/serial_protocol.{h,cpp}`, `firmware-receiver/platformio.ini` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [04 Setup & Build](../04_setup_and_build.md)

## 1. Overview
Modular 5-unit Arduino/ESP-IDF firmware for the central **ESP32 (`esp32dev`) Receiver Hub** (`QuestHub-Receiver`). It locks its 2.4 GHz Wi-Fi Station interface to **Channel 1** with fixed MAC `DE:AD:BE:EF:32:01`, runs software Wi-Fi + BLE radio coexistence (`huge_app.csv`), maintains a non-volatile Flash NVS registry of up to **10 wireless Button Boxes** (`1..10`), decouples Wi-Fi and BLE callbacks via FreeRTOS queues (`espNowRxQueue`, `bleRxQueue`, `bleTxQueue`), and bridges binary ESP-NOW packets with host USB Serial (`115200` baud) and BLE NUS (`MTU 247`) streams simultaneously.

## 2. User Experience
- **Operator Console (iPad / Mac):** Connects to the hub via USB (`115200`) or BLE (`QuestHub-Receiver`), receives live press/pairing telemetry (`BOX_ID:<id>:...`) and `3000 ms` `SYSTEM_MSG` heartbeats, and dispatches atomic scene/lock/color commands.
- **Spectator Projector:** Indirectly reflects hub connection status and registered button box events forwarded by the host app.
- **Hardware Feedback:** Immediately answers every incoming Button Box `ANNOUNCE`, `PRESSED`, or `LOCKED_ATTEMPT` frame with a 6-byte `receiver_packet_t` carrying the box's assigned ID (`1..10`), lock opcode (`CMD_LOCK` vs `CMD_UNLOCK`), RGB values, and `anim_mode`.

## 3. Rules & Behaviour
- **Zero-Config Pairing & Strict `1..10` ID Allocation (`registerDevice`):**
  1. Matches incoming frames by 6-byte sender MAC (`findDeviceByMac`) first so rebooted or re-flashed boxes retain their assigned `box_id`.
  2. For unknown MACs, preserves `client_box_id` if within `1..10` and unused, or assigns the lowest free integer ID in `1..10` (`findLowestFreeBoxId`), reusing inactive slots via `ensureDeviceSlot()`. If all 10 slots are active, returns `INVALID_BOX_ID` (`0xFF`) and emits `SYSTEM_MSG:ERROR:Max devices (10) reached`.
  3. On `UNREGISTER:<id>`, MAC replacement, or `RESET_ALL` (`CLEAR_DEVICES`), removes ESP-NOW peers (`esp_now_del_peer`) and cleans all NVS keys (`act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_`).
- **FreeRTOS Callback Decoupling (`loop()` on Core 1):**
  - `espnow_transport.cpp`: `onDataRecv` pushes 2-byte frames + MAC into `espNowRxQueue` (depth `32`), drained by `drainEspNowRxQueue()`.
  - `ble_nus.cpp`: `NUSRxCallbacks::onWrite` accumulates GATT chunks in `bleAccumBuf[128]` until `\n` and pushes lines into `bleRxQueue` (depth `16`); `enqueueBleTx` pushes outgoing lines (`160` bytes) into `bleTxQueue` (depth `48`), drained non-blockingly by `pumpBleTxQueue()` at `>= 4 ms` per `peerMtu - 3` slice.
- **Standby vs Live Override Separation & Custom-RGB Soft Lock (`device_registry.cpp`):**
  - Persistent `standby_r/g/b/anim` fields are stored separately from transient stage `r/g/b/anim_mode` fields; `saveDevice()` always writes `standby_*` to NVS so transient `LOCK`/`STAGE_*`/`PAUSE_ALL`/`PROBE` states never corrupt saved team colors.
  - **Hard Red Lock (`locked && !soft_locked`):** `LOCK`, `LOCK_ALL`, and `LOCK_OTHERS` send `CMD_LOCK` (`2`), turning the Button Box solid red `(255,0,0)`.
  - **Custom-RGB Soft Lock (`locked && soft_locked`):** `PAUSE_ALL` `(60,45,10)` amber `STILL`, `HIGHLIGHT_WINNER` losers `(50,0,0)` `STILL`, `SOLO_ACTIVE` non-targets `(0,0,0)` `STILL`, `PROBE` non-targets `(0,0,0)` `STILL`, `CONFIG_BOX`/`CONFIG_ALL` with `<lock>=1`, and `SET_COLOR` on a locked box transmit `CMD_UNLOCK` (`3`) with the custom RGB/animation while `dev.locked = true` on the Hub (`30 ms` `CMD_LOCK` pre-clear if pressed `< 1500 ms` ago). Pressing a soft-locked box suppresses `PRESSED`, emits `BOX_ID:<id>:STATUS:LOCKED`, flashes `CMD_LOCK` red for `350 ms` (`SOFT_LOCK_PRESS_REJECT_MS`), and restores custom RGB via `processSoftLockTimers()`.
- **RAM Scene Snapshots (`backupStates[10]`):** `PAUSE_ALL` and `PROBE:<id>` snapshot active states (`r/g/b/anim`, `standby_*`, `locked`, `soft_locked`) in RAM (`saveBackupStates()`) so `RESUME_ALL` and `UNPROBE` restore mid-round colors and locks cleanly. `RESTORE_STANDBY` copies `standby_*` back to live RGB/animation and unlocks all active boxes.
- **BLE Advertising Lifecycle:** Negotiates `BLEDevice::setMTU(247)`, stops advertising on client connect, and restarts advertising `500 ms` after disconnect in `loop()`.

## 4. Configuration & Persistence
| Constant / NVS Key | Location | Value / Format | Notes |
| :--- | :--- | :--- | :--- |
| `MAX_DEVICES` / `CMD_LINE_MAX_LEN` | `include/main.h` | `10` / `128` bytes | `1..10` valid box IDs (`INVALID_BOX_ID = 0xFF`); bounded UART/BLE line buffers. |
| Custom Hub MAC | `src/espnow_transport.cpp` | `DE:AD:BE:EF:32:01` | Set via `esp_wifi_set_mac(WIFI_IF_STA, ...)` on Wi-Fi Channel `1`. |
| FreeRTOS Queues | `espnow_transport` / `ble_nus` | `espNowRxQueue(32)`, `bleRxQueue(16)`, `bleTxQueue(48)` | Decouples Wi-Fi & NimBLE/Bluedroid callbacks from `loop()`. |
| Partition & Coex | `platformio.ini` | `huge_app.csv` | `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` required for simultaneous Wi-Fi + BLE. |
| NVS `"receiver-hub"` | `src/device_registry.cpp` | `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>` | Persists active flag, 6-byte MAC, `standby_*` RGB (`0–255`), lock bool, and `standby_anim` (`0–5`). |

## 5. Technical Architecture
- **Packed Binary ESP-NOW Structs (`include/main.h`):**
  - Upstream `button_box_packet_t` (**2 bytes**): `{ uint8_t box_id; uint8_t status; }` (`0 = ANNOUNCE`, `1 = PRESSED`, `2 = LOCKED_ATTEMPT`).
  - Downstream `receiver_packet_t` (**6 bytes**): `{ uint8_t command; uint8_t r; uint8_t g; uint8_t b; uint8_t assigned_id; uint8_t anim_mode; }` (`command`: `2 = CMD_LOCK` for Hard Red Lock, `3 = CMD_UNLOCK` when unlocked or in Custom-RGB Soft Lock).

```mermaid
sequenceDiagram
  participant Box as "Button Box (ESP32-C3)"
  participant Hub as "Receiver Hub (ESP32 Core 1 Loop)"
  participant Host as "Host App (Mac / iPad)"
  Box->>Hub: "button_box_packet_t (2B -> espNowRxQueue)"
  Hub->>Host: "BOX_ID:<id>:STATUS:PRESSED (USB + bleTxQueue)"
  Hub->>Box: "receiver_packet_t (6B: cmd=3, RGB, assigned_id, anim)"
  Host->>Hub: "HIGHLIGHT_WINNER:<id> (or LOCK_OTHERS:<id>)"
  Hub->>Box: "receiver_packet_t (cmd=3 soft-lock custom RGB or cmd=2 hard red lock)"
```

## 6. Localization
- Firmware emits English/ASCII protocol tokens (`BOX_ID`, `STATUS`, `COLOR`, `ANIM`, `CONNECTED`, `SYSTEM_MSG`); the host app localizes device cards and connection badges via `receiverConnected`, `activeNodes`, and `resetDevices` in `useI18n.ts`.

## 7. Limitations & Edge Cases
- **10-Box Registry Ceiling:** `MAX_DEVICES = 10` matches ESP-NOW encrypted/unencrypted peer budgets alongside BLE coexistence; an 11th unique box receives `SYSTEM_MSG:ERROR:Max devices (10) reached` until an unused box is unregistered (`UNREGISTER:<id>` or `RESET_ALL`).
- **Soft-Lock Press Flash:** Because `firmware-button-box` remains untouched (`CMD_LOCK` always renders red on the box), pressing a soft-locked box briefly flashes yellow (`STATE_PRESSED`) before the Hub's immediate `CMD_LOCK` turns it red for `350 ms` and restores the custom soft-lock RGB/blackout.

## 8. Acceptance Checklist
- [ ] On boot, the hub sets STA MAC `DE:AD:BE:EF:32:01` on Channel 1, advertises BLE `QuestHub-Receiver`, and restores saved NVS entries.
- [ ] Pressing a previously unseen Button Box dynamically registers it in NVS and broadcasts `[NEW DEVICE]` plus `STATUS` over both USB and BLE.
- [ ] Executing `PAUSE_ALL` followed by `RESUME_ALL` restores pre-pause per-box colors, animations, and lock states without altering NVS.
- [ ] Executing `RESET_ALL` clears NVS `Preferences` and broadcasts `STATUS:UNREGISTERED` for every active box.
