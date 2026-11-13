# Serial & BLE Transport

> **Status:** Implemented · **Code:** `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/ble.rs`, `host-app/src/services/serialReceiver.ts`, `host-app/src/hooks/useSerialConnection.ts` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Provides a unified bidirectional ASCII command and telemetry transport between the **Quest Hub** host app (macOS / iPadOS) and the **ESP32 Receiver Hub** over either wired **USB Serial (`115200` 8N1)** or wireless **Bluetooth Low Energy** via the Nordic UART Service (`NUS`). Game modes and UI hooks consume a single `serialReceiver` service regardless of which physical link is active.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - On macOS/desktop, `SidebarPortSection` displays a `USB Serial` / `Bluetooth` segmented switcher, a device/port dropdown, a refresh/scan button (`2000 ms` BLE scan), a `Connect` / `Disconnect` button, and a pulsing status badge showing elapsed seconds since the last hub telemetry frame.
  - On iPadOS, the transport switcher is hidden and locked to `Bluetooth`, scanning for `QuestHub-Receiver` (with RSSI dBm readouts).
  - The collapsible `Live Serial Console` drawer logs system events and optional raw `RX:` telemetry lines.
- **Spectator Projector:** Reflects `isConnected` / `isConnecting` status passively via `useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`).
- **Hardware Feedback:** Connecting triggers `LIST_DEVICES`, prompting the Receiver Hub to report all registered boxes and synchronize active session colors/animations.

## 3. Rules & Behaviour
- **Mutual Exclusivity:** Only one transport (`"serial"` or `"ble"`) is active at a time. Opening a BLE session closes any open `AppState.port` UART handle, and disconnecting aborts the active reader thread or Tokio BLE notification task.
- **Port & BLE Filtering:**
  - `list_serial_ports` filters ports to names containing `usbserial`, `usbmodem`, `tty.usb`, or `cu.usb` (preferring `/dev/cu.*` on macOS).
  - `list_ble_devices` scans `2000 ms` via `btleplug`, accepting peripherals advertising `NUS_SERVICE_UUID` (`6e400001-b5a3-f393-e0a9-e50e24dcca9e`) or names matching `QuestHub`, `PartyQuest`, `Receiver`, `ESP32`, or `UART`.
- **Host → Hub ASCII Commands (`\n`-terminated):**

| Opcode | Wire Format | Hub Action |
| :--- | :--- | :--- |
| `CONFIG_BOX` | `CONFIG_BOX:<id>:<r>,<g>,<b>:<anim>[:<lock>]` | Atomic per-box RGB, `anim_mode`, and optional lock; saves NVS. |
| `CONFIG_ALL` | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]` | Bulk RGB, `anim_mode`, and optional lock across active boxes; saves NVS. |
| `SET_COLOR` | `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]` | Sets per-box RGB (and optional animation); saves NVS. |
| `SET_ANIM` / `SET_ANIM_ALL` | `SET_ANIM:<id>:<anim>` / `SET_ANIM_ALL:<anim>` | Sets `BREATHING`, `STILL`, `CIRCLE`, `RAINBOW`, `SPARKLE`, or `PULSE`; saves NVS. |
| `LOCK` / `LOCK_ALL` / `LOCK_OTHERS` | `LOCK:<id>` / `LOCK_ALL` / `LOCK_OTHERS:<except_id>` | Locks target box(es) in NVS and over ESP-NOW. |
| `UNLOCK` / `UNLOCK_ALL` | `UNLOCK:<id>` / `UNLOCK_ALL` | Unlocks target box(es) in NVS and over ESP-NOW. |
| `PAUSE_ALL` / `RESUME_ALL` | `PAUSE_ALL` / `RESUME_ALL` | Snapshots `backupStates[]` in RAM and locks/restores all active boxes. |
| `STAGE_READY` / `STAGE_GO` | `STAGE_READY[:<r>,<g>,<b>]` / `STAGE_GO[:<r>,<g>,<b>]` | RAM-only red `PULSE` (`255,0,0`) or green `CIRCLE` (`0,255,0`) scene broadcast. |
| `HIGHLIGHT_WINNER` / `SOLO_ACTIVE` | `HIGHLIGHT_WINNER:<id>[:<r>,<g>,<b>]` / `SOLO_ACTIVE:<id>:<r>,<g>,<b>:<anim>` | RAM-only spotlight on `<id>`, locking other active boxes. |
| `PROBE` / `UNPROBE` | `PROBE:<id>` / `UNPROBE` | White `CIRCLE` strobe on `<id>` (blacking out others) and state restore. |
| `RESTORE_STANDBY` | `RESTORE_STANDBY` | Restores NVS-saved RGB + `anim_mode` and unlocks all active boxes. |
| `LIST_DEVICES` | `LIST_DEVICES` | Emits `STATUS`, `COLOR`, and `ANIM` lines for all active boxes. |
| `UNREGISTER` / `RESET_ALL` | `UNREGISTER:<id>` / `RESET_ALL` (`CLEAR_DEVICES`) | Removes one box or clears the entire NVS registry. |

- **Hub → Host Telemetry Lines:** `BOX_ID:<id>:STATUS:<IDLE|PRESSED|LOCKED|UNREGISTERED>`, `BOX_ID:<id>:CONNECTED`, `BOX_ID:<id>:COLOR:<r>,<g>,<b>`, `BOX_ID:<id>:ANIM:<name>`, and `SYSTEM_MSG:<text>` (including a `3000 ms` keepalive heartbeat).

## 4. Configuration & Persistence
| Parameter / Key | Location | Value / Default | Notes |
| :--- | :--- | :--- | :--- |
| `quest_hub_connection_mode` | `localStorage` | `"serial" \| "ble"` (`"serial"` on Mac, `"ble"` on iOS) | Forced to `"ble"` when `is_ios` is `true`. |
| `SERIAL_BAUD` | `serial.rs` / `main.h` | `115200` baud (8N1, `100 ms` read timeout) | `150 ms` settle delay on port reopen. |
| `NUS_SERVICE_UUID` | `ble.rs` / `ble_nus.cpp` | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | RX Write `6e400002-...` (`WithoutResponse`, `180`-byte chunks), TX Notify `6e400003-...` (`BLEDevice::setMTU(247)`). |
| `BLE_WRITE_CHUNK_BYTES` | `ble.rs` | `180` bytes | Splits outgoing BLE writes below negotiated ATT MTU; Hub reassembles lines up to `128` bytes (`bleRxQueue` depth `16`). |

## 5. Technical Architecture
```mermaid
flowchart LR
  UI["React Hooks & Modes"] -->|"serialReceiver.*"| Svc["SerialReceiverService"]
  Svc -->|"send_serial_cmd / send_ble_cmd (180B chunks)"| Tauri["Tauri Rust (serial.rs / ble.rs)"]
  Tauri <-->|"115200 UART or BLE NUS (MTU 247)"| Hub["ESP32 Receiver Hub (FreeRTOS Queues)"]
  Hub -->|"ASCII \\n lines (>= 4ms BLE TX pacing)"| Parser["serial::handle_serial_line"]
  Parser -->|"serial-rx & button-event"| Svc
```
- **Shared Line Parser & Session Isolation:** Both the `serialport` `BufReader` thread and the `btleplug 0.13` `notification_stream` (subscribed via `peripheral.subscribe(&tx_char)` *before* opening `peripheral.notifications()`, guarded by a per-session `stop_flag: Arc<AtomicBool>`, `8192`-byte RX buffer ceiling, and `1500 ms` `is_connected()` health check) feed lines into `serial::handle_serial_line`, emitting `serial-rx`, `button-event` (`{ box_id, status }`), and `serial-disconnected` Tauri events.

## 6. Localization
- **Key Prefixes (`src/i18n/`):** `usbSerial`, `bluetoothLe`, `usbReceiverPort`, `bleReceiverDevice`, `scanBleDevices`, `rescanUsbPorts`, `connectReceiver`, `disconnectDongle`, `receiverConnected`, `noPortsFound`, `noBleDevicesFound`.

## 7. Limitations & Edge Cases
- **Single BLE Central Connection:** The ESP32 BLE stack stops advertising while a central is connected and resumes advertising `500 ms` after disconnect; connecting from a second host requires disconnecting the first host.
- **Line Length Ceiling (`CMD_LINE_MAX_LEN = 128`):** The Receiver Hub discards malformed lines exceeding `127` ASCII bytes before `\n` on both USB UART and BLE NUS.

## 8. Acceptance Checklist
- [ ] Scanning USB ports on macOS lists connected ESP32 UART bridges (`/dev/cu.usb*`) and connects at `115200` baud.
- [ ] Scanning BLE on iPadOS or macOS discovers `QuestHub-Receiver`, subscribes to NUS TX notifications, and automatically sends `LIST_DEVICES`.
- [ ] Unplugging USB or powering off the BLE hub emits `serial-disconnected` within ~`1.5 s` and resets UI connection state cleanly.
- [ ] All outgoing `serialReceiver` methods behave identically over USB Serial and BLE NUS.
