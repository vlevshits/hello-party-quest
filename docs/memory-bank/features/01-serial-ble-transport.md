# 01 — Serial & BLE Transport — Implementation Memory

**Docs:** [EN](../../en/features/01-serial-ble-transport.md) · [RU](../../ru/features/01-serial-ble-transport.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [03 Serial Protocol](../../en/03_serial_protocol.md) · [06 Troubleshooting](../../en/06_troubleshooting.md) · **Status:** implemented

## 1. Summary
Unified host-to-hub transport layer supporting wired **USB Serial** (`115200` 8N1 on macOS/desktop) and wireless **Bluetooth Low Energy** via the Nordic UART Service (`6e400001-b5a3-f393-e0a9-e50e24dcca9e` on iPadOS and macOS). Both transports exchange identical `\n`-delimited ASCII lines, share `serial::handle_serial_line` in Rust, and expose a single `serialReceiver` TypeScript service (`host-app/src/services/serialReceiver.ts`) to hooks and game modes.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | `firmware-receiver/src/main.cpp` | `initBLE`, `MyServerCallbacks`, `MyRxCallbacks`, `handleSerialInput`, `processCommand`, `broadcastOutput`, `broadcastPrintf` |
| Native (Rust) | `host-app/src-tauri/src/serial.rs` | `AppState`, `list_serial_ports`, `connect_serial_port`, `disconnect_serial_port`, `send_serial_cmd`, `handle_serial_line`, `emulate_button_press` |
| Native (Rust) | `host-app/src-tauri/src/ble.rs` | `NUS_SERVICE_UUID`, `NUS_RX_CHAR_UUID`, `NUS_TX_CHAR_UUID`, `BleState`, `BleSession`, `list_ble_devices`, `connect_ble_device`, `disconnect_ble_device`, `send_ble_cmd` |
| Native (Rust) | `host-app/src-tauri/src/lib.rs` | Registers serial/BLE commands in both `ios` and `not(ios)` builders; `is_ios` command |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/hooks/useSerialConnection.ts` | `SerialReceiverService` (`serialReceiver`), `ConnectionMode` (`"serial" \| "ble"`), `useSerialConnection` |
| Components | `host-app/src/components/Sidebar/sidebar-port-section.tsx`, `host-app/src/components/Console.tsx` | USB/BLE mode tabs (hidden on iOS), port/BLE scanner & selector, connection badge with ping age, live console |
| Enums / types | `host-app/src/types/enums.ts` | `BoxEventStatus`, `ButtonAnimationMode` |
| i18n | `host-app/src/hooks/useI18n.ts` | `usbReceiverPort`, `bleReceiverDevice`, `scanBleDevices`, `connectReceiver`, `disconnectDongle`, `liveSerialConsole` |
| Persistence | `localStorage` | `quest_hub_connection_mode` (`"serial"` or `"ble"`, forced to `"ble"` on iPadOS) |
| Tests | — | None yet |

## 3. Complete Bidirectional ASCII Protocol Matrix

### 3.1 Outgoing Commands: Host → Receiver Hub (`\n`-terminated)
| Command / Opcode | Wire Format (`processCommand` in `firmware-receiver/src/main.cpp`) | `serialReceiver` Method | Hub Action & Broadcast |
| :--- | :--- | :--- | :--- |
| `CONFIG_BOX` | `CONFIG_BOX:<id>:<r>,<g>,<b>:<anim>[:<lock>]` | `configBox` / `configBoxHex` | Atomic per-box RGB + `anim_mode` + optional lock (`1`/`LOCK`/`LOCKED`/`TRUE`); saves NVS; emits `COLOR`, `ANIM`, `STATUS`. |
| `CONFIG_ALL` | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]` | `configAll` / `configAllHex` | Bulk RGB + `anim_mode` + optional lock across all active boxes; saves NVS; emits `COLOR`, `ANIM`, `STATUS` per box. |
| `SET_ANIM` | `SET_ANIM:<id>:<anim>` | `setAnimation` | Sets `anim_mode` (`BREATHING`/`0`, `STILL`/`1`, `CIRCLE`/`2`, `RAINBOW`/`3`, `SPARKLE`/`4`, `PULSE`/`5`) on one box; saves NVS; emits `BOX_ID:<id>:ANIM:<anim>`. |
| `SET_ANIM_ALL` | `SET_ANIM_ALL:<anim>` | `setAnimationAll` | Updates `anim_mode` on all active boxes; saves NVS; emits `BOX_ID:<id>:ANIM:<anim>` per box. |
| `SET_COLOR` | `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]` | `setColor` / `setHexColor` | Updates RGB (and optional `anim`) on one box (creating an inactive slot if unknown); saves NVS; emits `COLOR` + `ANIM`. |
| `LOCK` | `LOCK:<id>` | `lockBox` | Sets `locked = true` on box, saves NVS, sends ESP-NOW `LOCK`, emits `BOX_ID:<id>:STATUS:LOCKED`. |
| `LOCK_ALL` | `LOCK_ALL` | `lockAll` | Locks all active boxes, saves NVS, emits `BOX_ID:<id>:STATUS:LOCKED` per box. |
| `LOCK_OTHERS` | `LOCK_OTHERS:<except_id>` | `lockOthers` | Locks every active box except `<except_id>`, saves NVS, emits `STATUS:LOCKED` for locked peers. |
| `UNLOCK` | `UNLOCK:<id>` | `unlockBox` | Sets `locked = false` on box, saves NVS, sends ESP-NOW `UNLOCK`, emits `BOX_ID:<id>:STATUS:IDLE`. |
| `UNLOCK_ALL` | `UNLOCK_ALL` | `unlockAll` | Unlocks all active boxes, saves NVS, emits `BOX_ID:<id>:STATUS:IDLE` per box. |
| `PAUSE_ALL` | `PAUSE_ALL` | `pauseAll` | Snapshots `backupStates[]`, locks all active boxes in RAM (amber `60,45,10`, `STILL`), emits `STATUS:LOCKED` + `SYSTEM_MSG:PAUSE_ALL_ACTIVE`. |
| `RESUME_ALL` | `RESUME_ALL` | `resumeAll` | Restores `backupStates[]` (or unlocks all if not paused) and emits `SYSTEM_MSG:RESUME_ALL_COMPLETE`. |
| `STAGE_READY` | `STAGE_READY[:<r>,<g>,<b>]` | `stageReady` | Unlocks all active boxes with default red `255,0,0` + `PULSE` in RAM (no NVS write); emits `STATUS`, `COLOR`, `ANIM` + `SYSTEM_MSG:STAGE_READY_ACTIVE`. |
| `STAGE_GO` | `STAGE_GO[:<r>,<g>,<b>]` | `stageGo` | Unlocks all active boxes with default green `0,255,0` + `CIRCLE` in RAM; emits `STATUS`, `COLOR`, `ANIM` + `SYSTEM_MSG:STAGE_GO_ACTIVE`. |
| `RESTORE_STANDBY` | `RESTORE_STANDBY` | `restoreStandby` | Reloads each active box's saved NVS RGB + `anim_mode`, unlocks, clears `isPaused`/`isProbing`, emits `SYSTEM_MSG:STANDBY_RESTORED`. |
| `HIGHLIGHT_WINNER` | `HIGHLIGHT_WINNER:<id>[:<r>,<g>,<b>]` | `highlightWinner` | Unlocks `<id>` with `PULSE` (default `0,255,0`), locks all others at dim red `50,0,0` `STILL` in RAM; emits `SYSTEM_MSG:WINNER_HIGHLIGHTED:<id>`. |
| `SOLO_ACTIVE` | `SOLO_ACTIVE:<id>:<r>,<g>,<b>:<anim>` | `soloActive` | Unlocks `<id>` with given RGB/anim and locks/blacks out (`0,0,0` `STILL`) all others in RAM; emits `SYSTEM_MSG:SOLO_ACTIVE:<id>`. |
| `PROBE` | `PROBE:<id>` | `probeBox` | Saves `backupStates[]`, unlocks `<id>` in white `255,255,255` `CIRCLE`, locks/blacks out others; emits `SYSTEM_MSG:PROBE_ACTIVE:<id>`. |
| `UNPROBE` | `UNPROBE` | `unprobe` | Restores `backupStates[]` when `isProbing` is true; emits `SYSTEM_MSG:PROBE_RESTORED`. |
| `UNREGISTER` | `UNREGISTER:<id>` | `unregisterBox` | Marks box inactive, clears MAC + partial NVS keys, emits `BOX_ID:<id>:STATUS:UNREGISTERED`. |
| `LIST_DEVICES` | `LIST_DEVICES` | `listDevices` | Emits `STATUS`, `COLOR`, and `ANIM` lines for every active box (or `SYSTEM_MSG:No active devices in registry.`). |
| `RESET_ALL` | `RESET_ALL` | `resetAllDevices` | Emits `STATUS:UNREGISTERED` for active boxes, sets `deviceCount = 0`, calls `preferences.clear()`. |
| `CLEAR_DEVICES` | `CLEAR_DEVICES` | *(alias in firmware)* | Alias for `RESET_ALL` in `processCommand`. |

### 3.2 Incoming Telemetry: Receiver Hub → Host (`\n`-terminated)
| Line Pattern | Emitted Tauri Event(s) | Host Consumer & Effect |
| :--- | :--- | :--- |
| `BOX_ID:<id>:STATUS:<IDLE\|PRESSED\|LOCKED\|UNREGISTERED>` | `serial-rx` + `button-event` (`{ box_id, status }`) | Parsed in `serial::handle_serial_line`; updates `useButtonBox`, triggers active game mode FSM, fires `enigo` hotkey on `PRESSED`. |
| `BOX_ID:<id>:CONNECTED` | `serial-rx` | Emitted on boot or reconnect (> 8 s silence); `useButtonBox` re-pushes session `configBoxHex` and updates `lastSeen`. |
| `BOX_ID:<id>:COLOR:<r>,<g>,<b>` | `serial-rx` | Updates `lastSeen` in `useButtonBox` and `lastPingTime` in `useSerialConnection`. |
| `BOX_ID:<id>:ANIM:<name>` | `serial-rx` | Updates `lastSeen` and `lastPingTime`. |
| `SYSTEM_MSG:[NEW DEVICE] Box ID:<id> \| ...` | `serial-rx` + fallback `button-event` (`IDLE`) | `handle_serial_line` fallback extracts `Box ID:` if `STATUS` line was missed; logged in `Console` when raw logs are off. |
| `SYSTEM_MSG:Receiver hub is active and listening...` | `serial-rx` | Sent every `3000 ms` by hub `loop()`; updates `lastPingTime` (suppressed from non-verbose console log). |
| `ERROR: ...` *(synthetic from `serial.rs`)* | `serial-rx` | Emitted locally by Rust when macOS Accessibility permissions are missing or `trigger_macro` panics. |

## 4. Key Flows
1. **USB Connect (macOS)**: `connect_serial_port` (`serial.rs`) closes any open port (150 ms settle), opens `115200` baud with `100 ms` read timeout, spawns an OS `BufReader` thread, writes `LIST_DEVICES\n`, and `useSerialConnection` calls `serialReceiver.listDevices()` again once connected.
2. **BLE Scan & Connect (iPadOS / macOS)**: `list_ble_devices` (`ble.rs`) scans `2000 ms` via `btleplug`, filtering for `NUS_SERVICE_UUID` or names containing `QuestHub` / `PartyQuest` / `Receiver` / `ESP32` / `UART`. `connect_ble_device` aborts any prior `BleSession`, drops any open serial port, discovers characteristics (`6e400002` RX, `6e400003` TX), spawns a `tokio::select!` loop polling `is_connected()` every `1500 ms` alongside `notification_stream`, and `useSerialConnection` sends `LIST_DEVICES`.

## 5. Invariants & Business Rules
- Only one transport (`serial` or `ble`) is active at a time; connecting BLE closes `AppState.port`.
- On iPadOS (`is_ios` / UA check), `connectionMode` is locked to `"ble"` and the USB/BLE tab switcher in `SidebarPortSection` is hidden.

## 6. Decisions & Gotchas
- **Decisions:** [ADR-001](../decisions.md#adr-001) · [ADR-003](../decisions.md#adr-003).
- **Gotchas:** [GOT-004](../gotchas.md#got-004) (`task_handle.abort()` before BLE disconnect) · [GOT-006](../gotchas.md#got-006) (10 ms BLE TX delay & unchunked BLE RX `onWrite` framing).
- **Doc Drift Note:** `docs/en/03_serial_protocol.md` §3.1 lists slightly different `SYSTEM_MSG` text and defaults for `PAUSE_ALL` / `STAGE_READY` than `firmware-receiver/src/main.cpp` (e.g., code emits `SYSTEM_MSG:PAUSE_ALL_ACTIVE`, and `STAGE_READY` unlocks boxes with red `PULSE` rather than locking with orange).

## 7. Extension Points
- Add new host commands in `firmware-receiver/src/main.cpp` → `processCommand` and `host-app/src/services/serialReceiver.ts` (keep ASCII payload < 180 bytes for single-write BLE NUS safety).

_Last curated: 2026-11-11 (memory bank bootstrap)_
