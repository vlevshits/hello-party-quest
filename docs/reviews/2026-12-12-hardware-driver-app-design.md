# Design Plan — Quest Hub Hardware Driver App (`driver-app/`)

**Date:** 2026-12-12 · **Author:** `architect-reviewer` (Mode 1 — Technical Design Plan) · **Protocol Version:** `v1`  
**Primary Inputs:** [`07_driver_protocol.md`](../en/07_driver_protocol.md), [`12-hardware-driver-app.md`](../en/features/12-hardware-driver-app.md), [`03_serial_protocol.md`](../en/03_serial_protocol.md)  
**Memory Bank & Source Code Verified:** [`active-context.md`](../memory-bank/active-context.md), [`glossary.md`](../memory-bank/glossary.md), [`gotchas.md`](../memory-bank/gotchas.md) (`GOT-004`, `GOT-006`, `GOT-028`), [`decisions.md`](../memory-bank/decisions.md) (`ADR-002`, `ADR-003`, `ADR-023`), [`firmware-receiver/include/main.h`](../../firmware-receiver/include/main.h), [`firmware-receiver/src/serial_protocol.cpp`](../../firmware-receiver/src/serial_protocol.cpp), [`firmware-receiver/src/device_registry.cpp`](../../firmware-receiver/src/device_registry.cpp), [`firmware-receiver/src/ble_nus.cpp`](../../firmware-receiver/src/ble_nus.cpp), [`firmware-button-box/src/ota_mode.cpp`](../../firmware-button-box/src/ota_mode.cpp), [`firmware-button-box/platformio.ini`](../../firmware-button-box/platformio.ini), [`host-app/src-tauri/src/serial.rs`](../../host-app/src-tauri/src/serial.rs), [`host-app/src-tauri/src/ble.rs`](../../host-app/src-tauri/src/ble.rs).

> **Scope Rule:** Standalone greenfield workspace under `driver-app/`. Zero edits to `host-app/`, `firmware-receiver/`, `firmware-button-box/`, or `docs/memory-bank/`.

---

## 1. Crate Boundaries & Dependency Graph (`driver-app/`)

### 1.1. Cross-Tier Impact Summary

| Tier | Path | Status | Summary |
| :--- | :--- | :--- | :--- |
| **Button Boxes** | `firmware-button-box/` | **Untouched (0 edits)** | Reuses v2.0 `min_spiffs.csv` dual `1.9 MB` (`0x1E0000`) SoftAP OTA (`QuestHub-Box-<id\|MAC>` → `POST /update` field `"firmware"`) and `6`B/`12`B ESP-NOW frames. |
| **Receiver Hub** | `firmware-receiver/` | **Untouched (0 edits)** | Reuses existing Receiver Hub v2 ASCII command/telemetry protocol (`CMD_LINE_MAX_LEN = 128`, `115200` Serial + BLE NUS `6e400001-...`, `3000 ms` heartbeat). |
| **Host App** | `host-app/` | **Untouched (0 edits)** | Tauri macOS/iPadOS host app continues independently. |
| **Driver Workspace** | `driver-app/` | **New (3 crates + skill)** | `quest-driver-protocol` → `quest-driver-core` → `quest-driver-app`, plus `driver-app/skill/quest-driver/`. |

### 1.2. Workspace Dependency DAG

```mermaid
flowchart TD
    APP["quest-driver-app<br/>(GPUI + gpui-kit + tray-icon + --mcp stdio proxy)"]
    CORE["quest-driver-core<br/>(Axum, Tokio, serialport, btleplug, reqwest, directories, sha2)<br/>ZERO GPUI dependency"]
    PROTO["quest-driver-protocol<br/>(serde + serde_json + schemars v1)<br/>Pure types & JSON Schema"]

    APP --> CORE
    APP --> PROTO
    CORE --> PROTO
```

Enforce `resolver = "2"` in `driver-app/Cargo.toml` with `[workspace.dependencies]` pinning shared versions (`serde`, `serde_json`, `schemars`, `tokio`).

### 1.3. Crate Responsibilities & Key Types

#### A. `driver-app/crates/quest-driver-protocol` (Pure Contract Layer)
- **Allowed Dependencies:** `serde` (`derive`), `serde_json`, `schemars` (`v1`, `derive`). **No** `tokio`, `axum`, `serialport`, `btleplug`, `reqwest`, or UI crates.
- **Shared Constants (`src/lib.rs`):**
  - `PROTOCOL_VERSION: u32 = 1`
  - `MAX_DEVICES: u8 = 10`, `CMD_LINE_MAX_LEN: usize = 128`, `CMD_MAX_PAYLOAD_BYTES: usize = 127` (verified against `firmware-receiver/include/main.h:12,16`)
  - `DEFAULT_SERVER_PORT: u16 = 4777`
  - `MAX_WS_FRAME_BYTES: usize = 65_536` (`64 KiB`)
  - `PENDING_HELLO_TIMEOUT_MS: u64 = 5_000`
  - `DEFAULT_BOX_BRIGHTNESS: u8 = 200`, `DEFAULT_SLEEP_TIMEOUT_MIN: u8 = 10`
  - `MAX_OTA_BINARY_BYTES: usize = 1_966_080` (`0x1E0000`), `ESP32_IMAGE_MAGIC: u8 = 0xE9`
- **Data Models (`src/types.rs`):**
  - `RgbColor { r: u8, g: u8, b: u8 }`
  - `AnimationMode`: snake_case enum mapped 1:1 to firmware indices `0..=10` and ASCII tokens (`Breathing=0`, `Still=1`, `Circle=2`, `Rainbow=3`, `Sparkle=4`, `Pulse=5`, `Progress=6`, `Quadrants=7`, `Strobe=8`, `ChaseDual=9`, `Confetti=10`) with `const fn firmware_index(self) -> u8`, `const fn as_firmware_str(self) -> &'static str`, and `from_firmware_str(&str) -> Option<Self>`.
  - `BoxStatus` (`Idle`, `Pressed`, `Locked`, `Unregistered`), `DeviceState`, `TransportState` (`Disconnected`, `Connecting`, `Connected`, `Reconnecting`, `TestMode`), `TransportKind` (`None`, `Serial`, `Ble`, `TestMode`), `TransportStatus`, `ControllerInfo`, `StateSnapshot`, `HealthResponse`.
  - `EmulateEventKind` (`Pressed`, `Released`, `LongPress`), `ControlChangeReason` (`Claimed`, `AutoClaimed`, `Forced`, `Released`, `Disconnected`), `SystemSeverity` (`Info`, `Warning`, `Error`).
- **Messages & Errors (`src/messages.rs`):**
  - **Serde + `schemars` v1 envelope design note:** In `serde_json`, `#[serde(tag = "type")]` unit variants reject extra envelope keys like `req_id`. Model the incoming frame as:
    ```rust
    #[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
    pub struct ClientMessage {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub req_id: Option<String>,
        #[serde(flatten)]
        pub command: ClientCommand,
    }
    ```
    where `ClientCommand` uses `#[serde(tag = "type", rename_all = "snake_case")]` covering all 5 session/lease commands (`Hello`, `Ping`, `GetState`, `ClaimControl`, `ReleaseControl`), 28 hardware commands (`ConfigBox`, `ConfigAll`, `SetColor`, `SetAnimation`, `SetAnimationAll`, `SetBrightness`, `SetParam`, `Flash`, `Lock`, `LockAll`, `LockOthers`, `Unlock`, `UnlockAll`, `PauseAll`, `ResumeAll`, `StageReady`, `StageGo`, `RestoreStandby`, `HighlightWinner`, `SoloActive`, `Probe`, `Unprobe`, `Sleep`, `SetSleepTimeout`, `EnterOta`, `ListDevices`, `Unregister`, `ResetAll`), and 2 debug/test commands (`RawCommand`, `EmulateEvent`). Do **not** attach `#[serde(deny_unknown_fields)]` on `ClientMessage` because `#[serde(flatten)]` does not support it; validate unknown `type` values cleanly as `ErrorCode::UnsupportedCommand` via an explicit parse helper.
  - `ServerMessage` (`#[serde(tag = "type", rename_all = "snake_case")]`): `Ack` (with `req_id`, `command`, `ts_ms`, `data: Option<AckData>`), `Error` (`req_id`, `command`, `code: ErrorCode`, `message`, `ts_ms`), `StateSnapshot`, `ButtonPressed`, `ButtonLockedAttempt`, `ButtonReleased`, `ButtonLongPress`, `DeviceConnected`, `DeviceUpdated`, `DeviceUnregistered`, `TransportChanged`, `ControlChanged`, `ControlRevoked`, `SystemMessage`, `RawRx`.
  - `ErrorCode` (`#[serde(rename_all = "snake_case")]`): `Unauthorized`, `ControlHeldByAnother`, `InvalidParams`, `InvalidBoxId`, `NotConnected`, `TransportError`, `UnsupportedCommand`, `PayloadTooLarge`.
- **Schema Generator (`src/schema.rs`):**
  - `generate_protocol_schema() -> schemars::Schema` (or `serde_json::Value` draft 2020-12 root bundle covering `ClientMessage`, `ServerMessage`, `StateSnapshot`, `DeviceState`, `AnimationMode`, `BoxStatus`, `TransportStatus`, `ControllerInfo`, `ErrorCode`).

#### B. `driver-app/crates/quest-driver-core` (Headless Driver Engine)
- **Allowed Dependencies:** `quest-driver-protocol`, `axum` (`ws`, `macros`), `tokio` (`full`), `tower-http` (`cors`), `futures-util`, `serialport`, `btleplug`, `uuid`, `reqwest` (`multipart`, `stream`, `rustls-tls`), `directories`, `sha2`, `hex`, `rand`, `tracing`, `thiserror`, `tokio-util`.
- **Forbidden Dependencies:** `gpui`, `gpui-kit`, `gpui-component`, `tray-icon`, or any display-server crate.
- **Modules:**
  - `config.rs`: Persistent JSON config in `$CONFIG/QuestHubDriver/config.json` (`directories::ProjectDirs`), `lan_pin` generation (`rand`), port clamping (`1024..=65535`), `last_transport`, `test_mode_box_count` (`1..=10`).
  - `codec.rs`: Pure `encode_command(&ClientCommand) -> Result<String, CodecError>` and `decode_telemetry_line(&str) -> HubLine` matching `serial_protocol.cpp` and `device_registry.cpp` verbatim. Enforces `<= 127` payload bytes and rejects embedded `\r`, `\n`, `\0`.
  - `registry.rs`: In-memory `DeviceState` slots (`1..=10`), `paused` / `probing_box_id` flags, `PAUSE_ALL` `(60,45,10) Still` cache, `FW` preservation across `LIST_DEVICES`, and `BOX_ID:<id>:STATUS:LOCKED` burst/transition disambiguation.
  - `simulator.rs`: `VirtualHubSimulator` (`1..=10` virtual boxes) faithfully mirroring `standby_*`, live RGB/anim/param/brightness, `locked`/`soft_locked`, `backupStates[]` (`PAUSE_ALL`/`PROBE`), `RESTORE_STANDBY`, and `button_locked_attempt` on locked presses.
  - `lease.rs`: `LeaseManager` enforcing single Active Controller, implicit auto-claim on unclaimed hardware writes, `claim_control(force)` revocation, and disconnect/release `RESTORE_STANDBY` triggers.
  - `transport/{mod,serial,ble}.rs`: Mutual-exclusive transport sessions, platform serial discovery, `btleplug` NUS client, `9000 ms` heartbeat watchdog, and capped exponential backoff auto-reconnect (`1s -> 2s -> 4s -> 8s -> 15s`).
  - `ota.rs`: GitHub Releases (`vlevshits/hello-party-quest`) cached checker (`ETag` + TTL), `.bin` cache + SHA-256 + `0xE9` + `<= 1,966,080` B validator, and sequential SoftAP OTA orchestrator (`ENTER_OTA:<id>` → OS Wi-Fi switch/guided fallback → `POST http://192.168.4.1/update` → Hub `:CONNECTED`/`:FW:` check → Wi-Fi restore).
  - `engine.rs`: `DriverEngine` coordinating state, transports, simulator, watchdog, OTA guard, and UI/WS event fanout.
  - `llms.rs`, `mcp.rs`, `server.rs`: Axum HTTP/WS router, auth middleware, loopback-only `POST /mcp` Streamable HTTP JSON-RPC server (3 resources, 6 tools), `/schema`, `/llms.txt`.

#### C. `driver-app/crates/quest-driver-app` (GPUI Desktop Shell + Tray + `--mcp` CLI)
- **Allowed Dependencies:** `quest-driver-protocol`, `quest-driver-core`, `gpui`, `gpui-kit` (or aligned UI component crate), `tray-icon`, `tokio`, `serde_json`.
- **Single-GPUI-Snapshot Pinning Rule:** Pin `gpui` and `gpui-kit` to **one identical upstream git revision / Cargo snapshot** in `driver-app/Cargo.toml` (using `[patch.crates-io]` if transitive crates pull `gpui`) so Cargo resolves exactly **one** `gpui` crate version in `Cargo.lock`. Duplicate `gpui` versions cause `Entity<T>` / `App` / `Window` trait incoherence and double compile times.
- **`--mcp` Early Branch (`main.rs`):** Inspect `std::env::args()` *before* initializing GPUI `Application` or `tray-icon`. If `--mcp` is passed, run a lightweight Tokio stdio JSON-RPC proxy (`stdin` line → `POST http://127.0.0.1:<port>/mcp` → `stdout` line) so IDE agents attach headlessly without opening windows or competing for Serial/BLE hardware.
- **UI Boundary:** UI views (`devices_view.rs`, `box_detail_view.rs`, `lighting_view.rs`, `api_view.rs`, `developer_view.rs`, `connection_view.rs`, `ota_card.rs`) subscribe to a `tokio::sync::broadcast` / `watch` stream from `DriverEngine` and invoke async methods on `Arc<DriverEngine>`; no protocol parsing or raw `serialport`/`btleplug` calls live in `quest-driver-app`.

---

## 2. Concurrency & State Ownership Model

### 2.1. `DriverEngine` Interior Locking & Lock Ordering

```text
DriverEngine
 ├── config: tokio::sync::RwLock<DriverConfig>        (Rank 1 — config reads/writes & persistence)
 ├── transport_op: tokio::sync::Mutex<()>             (Rank 2 — serializes connect/disconnect/reconnect/test_mode)
 ├── active_transport: tokio::sync::Mutex<TransportHandle> (Rank 3 — SerialWriter / BleSession / None)
 ├── ota_op: tokio::sync::Mutex<OtaRuntime>           (Rank 2b — mutually exclusive with Test Mode)
 └── state: std::sync::Mutex<EngineState>             (Rank 4 — LEAF LOCK, synchronous only, NEVER held across .await)
       ├── transport_status: TransportStatus
       ├── registry: DeviceRegistry
       ├── simulator: Option<VirtualHubSimulator>
       ├── lease: LeaseManager
       ├── clients: HashMap<ClientId, ClientChannel>  (bounded mpsc::Sender<ServerMessage>, try_send only)
       ├── last_rx_at: Option<Instant>
       └── console_log: VecDeque<ConsoleEntry>
```

**Strict Lock Invariants:**
1. **Acquire order:** Never acquire a lower-ranked lock while holding a higher-ranked lock (`config` → `transport_op` → `active_transport` → `state`).
2. **Never hold `std::sync::MutexGuard` across `.await`:** `state` (`std::sync::Mutex<EngineState>`) is strictly a short-lived synchronous leaf lock. Every `.await` (BLE GATT writes, `peripheral.disconnect()`, `tokio::time::sleep`, Axum WS `send`, `reqwest` HTTP) runs **after** dropping `MutexGuard<EngineState>`.
3. **Non-blocking fanout:** Outbound WebSocket frames go into per-client bounded `tokio::sync::mpsc::Sender<ServerMessage>` (e.g., capacity `256`) using `try_send` inside `EngineState`, or via `tokio::sync::broadcast` outside the lock. A slow/stalled WebSocket client drops/closes cleanly instead of stalling hardware press dispatch (`< 5 ms` target).
4. **Non-blocking Serial I/O:** `serialport::SerialPort` runs its reader in a dedicated OS thread (`std::thread::spawn` with `100 ms` read timeout and `stop_flag: Arc<AtomicBool>`) and writes via a dedicated writer channel/thread (or short `spawn_blocking` / `std::sync::Mutex` isolated from `EngineState`) so Tokio worker threads never block on USB UART drivers.

### 2.2. `GOT-004` BLE Session Lifecycle

Mirroring `host-app/src-tauri/src/ble.rs:108-299` (`GOT-004`):
1. **Teardown (`teardown_transport` under `transport_op`):**
   - Take `BleSession` from `active_transport`.
   - `session.stop_flag.store(true, Ordering::SeqCst);`
   - `session.task_handle.abort();` **before** disconnecting the peripheral (prevents CoreBluetooth / WinRT notification stream race while tearing down).
   - `let _ = tokio::time::timeout(Duration::from_secs(2), session.peripheral.disconnect()).await;`
2. **Connect (`connect_ble` under `transport_op`):**
   - Teardown any prior `Serial` or `Ble` session first (enforcing strict transport mutual exclusion).
   - Connect → `discover_services().await` → resolve `NUS_RX_CHAR_UUID` (`6e400002-...`) and `NUS_TX_CHAR_UUID` (`6e400003-...`).
   - `peripheral.subscribe(&tx_char).await?` **and** `peripheral.notifications().await?` **before** spawning the reader task and before sending `LIST_DEVICES\n` (prevents missed initial telemetry).
   - Reader task checks `stop_flag`, polls `peripheral.is_connected().await` every `1500 ms`, accumulates RX up to `8192` bytes, splits on `\n`, and routes each trimmed line into `engine.on_hub_line(line)`.
   - Outgoing commands write in `180`-byte slices with `WriteType::WithoutResponse`.

### 2.3. Heartbeat Watchdog (`9000 ms`) & Auto-Reconnect State Machine

- `firmware-receiver/src/main.cpp:8,45-48` emits `SYSTEM_MSG:Receiver hub is active and listening...` every `3000 ms`.
- Every valid line received from Serial or BLE updates `state.last_rx_at = Some(Instant::now())` and `transport_status.last_rx_ms`.
- A single background `watchdog_task` polls every `1000 ms`:
  - If `transport_status.state == Connected` and `kind` is `Serial | Ble`, and `now.duration_since(last_rx_at) > Duration::from_millis(9_000)` (3 missed heartbeats), it calls `engine.handle_transport_loss("Heartbeat timeout (>9000 ms)")`.
- **Auto-Reconnect loop:** On unexpected transport loss (EOF, I/O error, BLE disconnect, or watchdog timeout), if `config.auto_reconnect && !auto_reconnect_paused`, `DriverEngine` clears `DeviceState` online flags, transitions `TransportStatus.state` → `Reconnecting`, and runs capped exponential backoff (`1s → 2s → 4s → 8s → 15s`) attempting to reopen the target (`serial` port or `ble` peripheral ID). Manual `disconnect()` sets `auto_reconnect_paused = true` and returns to `Disconnected`.

### 2.4. Disconnect `RESTORE_STANDBY` Guarantee

- Each WebSocket connection registers `(client_id, outbound_tx)` on `hello` (or on upgrade if already authenticated) and wraps its socket loop with a scope guard / guaranteed post-loop call:
  ```rust
  engine.handle_client_disconnect(client_id).await;
  ```
- Inside `handle_client_disconnect`:
  1. Remove `client_id` from `EngineState.clients`.
  2. Call `lease.release_if_holder(client_id)`.
  3. If this client **was** the Active Controller:
     - Determine whether a transport or Test Mode simulator is currently active (snapshot outside `.await`).
     - Execute `RESTORE_STANDBY\n` (on Serial/BLE or `VirtualHubSimulator`) **unconditionally** so physical boxes never remain locked/blacked-out/dimmed after a game client crashes or closes its tab.
     - Broadcast `control_changed { controller: None, reason: "disconnected" }` (and updated `device_updated` frames in Test Mode, or Hub-emitted updates on real hardware) to remaining observer clients.
- On full application **Quit** (tray Quit / signal): run `restore_standby` if Active Controller or non-standby stage was active, then tear down Serial/BLE (`GOT-004`) and stop Axum gracefully.

---

## 3. Cross-Tier Protocol Verification

Verified line-by-line against [`07_driver_protocol.md`](../en/07_driver_protocol.md), [`firmware-receiver/include/main.h`](../../firmware-receiver/include/main.h), [`firmware-receiver/src/serial_protocol.cpp`](../../firmware-receiver/src/serial_protocol.cpp), [`firmware-receiver/src/device_registry.cpp`](../../firmware-receiver/src/device_registry.cpp), [`firmware-receiver/src/ble_nus.cpp`](../../firmware-receiver/src/ble_nus.cpp), and [`firmware-button-box/src/ota_mode.cpp`](../../firmware-button-box/src/ota_mode.cpp).

| Protocol Invariant | Source Code Evidence | Verification & Driver Requirement |
| :--- | :--- | :--- |
| **`CMD_LINE_MAX_LEN = 128` (`127` payload bytes)** | `firmware-receiver/include/main.h:16`; `serial_protocol.cpp:140`; `ble_nus.cpp:102` | Both Serial (`serialAccumBuf`) and BLE (`bleAccumBuf`) discard lines `>= 128` bytes before `\n`. `codec.rs` and `raw_command` MUST enforce `line.len() <= 127` (`ErrorCode::PayloadTooLarge`) and reject `\r`, `\n`, `\0` (`ErrorCode::InvalidParams`). Longest structured command (`CONFIG_BOX:10:255,255,255:CHASE_DUAL:1`) is `40` bytes. |
| **All 28 Hardware Commands + `AnimationMode` `0..10`** | `serial_protocol.cpp:165-789`; `device_registry.cpp:87-117` | Every JSON command in `07_driver_protocol.md §5.2` maps 1:1 to an implemented branch in `serial_protocol.cpp`. `RESET_ALL` is primary (`CLEAR_DEVICES` is accepted alias). `parseAnimMode` / `getAnimName` match `0..10` (`BREATHING`..`CONFETTI`) verbatim. |
| **`BOX_ID:<id>:STATUS:LOCKED` Disambiguation** | `device_registry.cpp:544-586`; `serial_protocol.cpp:287-305, 364-473, 518-562, 603-613` | Firmware emits `BOX_ID:<id>:STATUS:LOCKED` for **both** command/list lock states and physical locked presses (`BTN_STATUS_LOCKED_ATTEMPT` or `dev.locked`). Additionally, on `BTN_STATUS_ANNOUNCE` with `isNewConnection`, `device_registry.cpp:545-546` emits `BOX_ID:<id>:STATUS:LOCKED` **one line before** `BOX_ID:<id>:CONNECTED`. |
| **`FLASH` Silent Execution** | `serial_protocol.cpp:744-789` | Sends `CMD_FLASH` (`dur10 = clamp(dur_ms / 10, 1, 255)`, `repeats = clamp(repeats, 1, 10)`) over ESP-NOW with **zero** Serial/BLE reply lines. `DriverEngine` sends `ack` immediately after transport write without waiting for Hub telemetry. |
| **`PAUSE_ALL` Cached `(60, 45, 10)` `still` Update** | `serial_protocol.cpp:287-305` | Sets `r=60, g=45, b=10, anim_mode=ANIM_STILL, locked=true, soft_locked=true`, emits `BOX_ID:<id>:STATUS:LOCKED` + `SYSTEM_MSG:PAUSE_ALL_ACTIVE` with **no** `COLOR`/`ANIM` lines. `registry.rs` sets `paused = true` and updates active cached `DeviceState` to `locked: true, status: Locked, color: (60,45,10), animation: Still`. |
| **`RESUME_ALL`, `LIST_DEVICES`, `BRIGHTNESS`, `PARAM`** | `serial_protocol.cpp:305-321, 603-613, 682-743`; `device_registry.cpp:549-552` | `LIST_DEVICES` does **not** emit `BOX_ID:<id>:FW:*` (only `ANNOUNCE` does); `registry.rs` MUST preserve cached `fw_version` across `LIST_DEVICES`. `registry.rs` MUST also parse `SYSTEM_MSG:BRIGHTNESS[_ALL]:...` and `SYSTEM_MSG:PARAM[_ALL]:...` to keep `DeviceState.{brightness, anim_param}` accurate and emit `device_updated`. |
| **SoftAP `POST /update` & `1.9 MB` / `0xE9` Validation** | `firmware-button-box/src/ota_mode.cpp:42,58,108-118,142-217`; `platformio.ini:16` | AP SSID is `QuestHub-Box-<boxId>` (`1..10`) or `QuestHub-Box-<MAC4><MAC5>` on Ch. 6 (`192.168.4.1`). `GET /` returns `200` HTML (used for readiness polling). `POST /update` requires `multipart/form-data` field **`"firmware"`** and reads `Content-Length` header (`ota_mode.cpp:121,167`) to render progress (`ota.rs` MUST send sized multipart body with `Content-Length`, not chunked transfer encoding). Returns `200 "OK"` before `flashOtaStatus(true, 3)` + `ESP.restart()`. `min_spiffs.csv` dual OTA slots cap images at `0x1E0000` = `1,966,080` bytes (`1.9 MB`); byte `0` must be `0xE9`. |

### 3.1. `registry.rs` Disambiguation Rules for `BOX_ID:<id>:STATUS:LOCKED`

To prevent false `button_locked_attempt` events on idempotent lock commands (`LOCK:<id>` / `LOCK_ALL` / `PAUSE_ALL` / `HIGHLIGHT_WINNER` / `LIST_DEVICES` when a box was already locked) **and** on the `device_registry.cpp:545-546` wake-announce ordering (`STATUS:LOCKED` before `CONNECTED`):
1. **Pending Command Burst Tracker:** When `DriverEngine` sends `config_box(locked=true)`, `config_all(locked=true)`, `lock`, `lock_all`, `lock_others`, `pause_all`, `highlight_winner`, `solo_active`, `probe`, or `list_devices`, `registry.rs` records an expected-status token (per `box_id` or broadcast burst, expiring after `300 ms` or cleared by matching `SYSTEM_MSG:*` terminator such as `PAUSE_ALL_ACTIVE`, `WINNER_HIGHLIGHTED:*`, `SOLO_ACTIVE:*`, `PROBE_ACTIVE:*`). Any `BOX_ID:<id>:STATUS:LOCKED` consumed by an active expectation resolves to `device_updated`, **even if `DeviceState.locked` was already `true`**.
2. **State Transition Rule:** Outside a command burst, if `DeviceState.locked` transitions `false -> true` (or box was offline/unseen), emit `device_updated`.
3. **1-Line Wake-Announce Lookahead (`STATUS:LOCKED` → `CONNECTED`):** When `DeviceState.locked` is already `true` and no command burst is active, buffer the `LockedAttempt` classification briefly (`~15 ms` timer or until the next line arrives). If the very next line is `BOX_ID:<id>:CONNECTED`, treat `STATUS:LOCKED` as part of the `ANNOUNCE` connect sequence (`device_updated` + `device_connected`); otherwise flush `button_locked_attempt` immediately. Unlocked `PRESSED` events never wait on this path (`0 ms` added latency).

---

## 4. Security Boundaries

1. **Loopback vs. Non-Loopback LAN PIN Authentication:**
   - Classify peers via Axum `ConnectInfo<SocketAddr>` using `addr.ip().to_canonical().is_loopback()` (covers `127.0.0.1`, `::1`, and IPv4-mapped `::ffff:127.0.0.1`).
   - When `lan_enabled == false`, bind TCP listener exclusively to `127.0.0.1:<port>`.
   - When `lan_enabled == true`, bind to `0.0.0.0:<port>`. Loopback peers remain unauthenticated; non-loopback peers MUST present `config.lan_pin` (constant-time equality check):
     - `GET /health`, `GET /schema`, `GET /llms.txt`: always unauthenticated, read-only.
     - `GET /state`: accepts `?token=<pin>` or `Authorization: Bearer <pin>`; missing/invalid returns **`401 Unauthorized`** with `{ "code": "unauthorized", "message": "..." }`.
     - `GET /ws`: accepts `?token=<pin>` or `Authorization: Bearer <pin>` during HTTP upgrade. If absent on a non-loopback upgrade, accept into a **pending-hello** state with a **`5000 ms` deadline** (`PENDING_HELLO_TIMEOUT_MS`); the first frame MUST be `hello` with valid `token`. Any other command, invalid token, or deadline expiry emits `ServerMessage::Error { code: ErrorCode::Unauthorized, ... }` and closes immediately with WebSocket close code **`4001`**.
2. **`POST /mcp` Strictly Loopback-Only:**
   - Regardless of `lan_enabled`, `POST /mcp` checks `addr.ip().to_canonical().is_loopback()`. Non-loopback clients receive **`403 Forbidden`** (`{ "error": "MCP endpoint is restricted to loopback" }`).
   - Additionally validate `Host` (loopback host + bound port) and reject browser cross-origin `Origin` headers on `POST /mcp` (DNS-rebinding mitigation) since `POST /mcp` can mutate Test Mode and hardware state via `send_hardware_command`.
3. **CORS Policy (`tower-http`):**
   - Apply `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, OPTIONS`, `Access-Control-Allow-Headers: Authorization, Content-Type` on `/health`, `/state`, `/schema`, `/llms.txt`, and `/ws`. **Do not** expose `POST /mcp` to wildcard CORS.
4. **WebSocket Frame Size & Framing Guards:**
   - Configure Axum `WebSocketUpgrade::max_frame_size(65_536)` and `max_message_size(65_536)` (`64 KiB`). Reject `Message::Binary` with `ErrorCode::UnsupportedCommand`, and reject oversized UTF-8 payloads with `ErrorCode::PayloadTooLarge`.
5. **Firmware `.bin` Validation (`ota.rs`):**
   - **SHA-256:** When GitHub Releases publishes a matching `.sha256` asset, compute `sha2::Sha256` over the downloaded `.bin` and reject mismatches before caching/flashing.
   - **ESP32 Header & Partition Bound:** Require `len >= 32 && len <= 1_966_080` bytes (`min_spiffs.csv` `0x1E0000` ceiling) and `bytes[0] == 0xE9`.
   - **Cache Hygiene:** Sanitize release tag / filename tokens (no `/`, `\`, `..`) under `$CACHE/QuestHubDriver/firmware/` via `directories::ProjectDirs`.

---

## 5. Phased Implementation Plan

### Milestone 1 — Core Protocol, Headless Engine, Simulator & HTTP/WS/MCP Server

- **Goal:** Complete, display-free Rust backend with full `v1` protocol conformance and automated unit + E2E test suite.
- **Files:**
  - `driver-app/Cargo.toml`
  - `driver-app/crates/quest-driver-protocol/src/{lib,types,messages,schema}.rs`
  - `driver-app/crates/quest-driver-core/src/{lib,config,codec,registry,simulator,lease,engine,llms,mcp,server}.rs`
  - `driver-app/crates/quest-driver-core/tests/` (headless integration suite)
- **Deliverables:**
  1. `quest-driver-protocol` types + `schemars` draft 2020-12 schema generation.
  2. `codec.rs` (all 28 Hub v2 commands + `raw_command` validation + telemetry parsing) & `registry.rs` (all disambiguation/cache invariants).
  3. `simulator.rs` (`VirtualHubSimulator` `1..=10` boxes with full `standby_*` / `backupStates[]` / `soft_locked` / `locked_attempt` parity).
  4. `lease.rs` & `engine.rs` (single Active Controller, auto-claim, `force` revocation, crash-disconnect `RESTORE_STANDBY`).
  5. `server.rs`, `llms.rs`, `mcp.rs` (`/health`, `/state`, `/schema`, `/llms.txt`, `/ws`, loopback `POST /mcp` with 3 resources + 6 tools).
- **Exit Criteria:** `cargo test -p quest-driver-protocol -p quest-driver-core` passes 100% headless covering codec roundtrips, `127`-byte overflow, `STATUS:LOCKED` disambiguation, `PAUSE_ALL`/`PROBE`/`RESTORE_STANDBY` simulator fidelity, WS `4001` / HTTP `401`, 5s pending-hello timeout, `POST /mcp` loopback rejection, `claim_control(force=true)` → `control_revoked`, and unexpected controller disconnect → `RESTORE_STANDBY`.

### Milestone 2 — Hardware Transports (Serial & BLE), Watchdog, GitHub Releases & Sequential Bulk Auto-OTA

- **Goal:** Real Receiver Hub I/O on macOS/Windows, resilient auto-reconnect, and verified SoftAP Bulk Auto-OTA.
- **Files:**
  - `driver-app/crates/quest-driver-core/src/transport/{mod,serial,ble}.rs`
  - `driver-app/crates/quest-driver-core/src/ota.rs`
  - `driver-app/crates/quest-driver-core/tests/ota_and_transport.rs`
- **Deliverables:**
  1. **USB Serial (`serial.rs`):** `115200` 8N1 (`100 ms` timeout), macOS `/dev/cu.usb*` filter, Windows `SerialPortType::UsbPort` `COM*` filter (+ `show_all_com_ports` option), dedicated reader/writer isolation, `LIST_DEVICES\n` on open.
  2. **BLE NUS (`ble.rs`):** `btleplug` scan (`2000 ms`, `NUS_SERVICE_UUID` / name filter), `subscribe` before `notifications()`, `180`-byte `WithoutResponse` write chunks, `8192`-byte RX accumulator, `1500 ms` `is_connected()` poll, `GOT-004` `stop_flag` + `task_handle.abort()` prior to `peripheral.disconnect().await`.
  3. **Transport Manager & Watchdog (`transport/mod.rs`):** Mutual exclusion (`serial` / `ble` / `test_mode` / `disconnected`), `9000 ms` heartbeat watchdog, capped exponential backoff (`1s..15s`), last-target persistence, manual Disconnect pause.
  4. **GitHub Checker & Sequential Bulk Auto-OTA (`ota.rs`):** `vlevshits/hello-party-quest` release checker (`ETag` + TTL cache, non-blocking offline degradation), SHA-256 + `0xE9` + `1,966,080` B validator, local `.bin` support, sequential queue (`ENTER_OTA:<id>` → OS Wi-Fi snapshot/join via `networksetup`/CoreWLAN or `netsh`/WinRT with Guided Wi-Fi fallback polling `GET http://192.168.4.1/` → sized `POST /update` multipart `"firmware"` with live `%` → Hub `:CONNECTED`/`:FW:` check → restore original Wi-Fi on complete/cancel), Test Mode & Active Controller guards.
- **Exit Criteria:** Mocked transport/HTTP integration tests verify `9000 ms` watchdog recovery, backoff progression, `.bin` SHA-256/`0xE9`/size rejection, sized multipart `"firmware"` upload + progress streaming against a mock `192.168.4.1` Axum server, and Wi-Fi restore on cancel. Physical Receiver Hub + Box v2.0 smoke test outside sandbox on macOS/Windows.

### Milestone 3 — GPUI Desktop UI (`gpui-kit`), System Tray, `--mcp` Stdio Proxy & Agent Skill

- **Goal:** Polished OpenLogi-style desktop utility, menu bar / tray residency, headless MCP stdio bridge, and portable AI skill.
- **Files:**
  - `driver-app/crates/quest-driver-app/src/{main,tray,theme}.rs`
  - `driver-app/crates/quest-driver-app/src/ui/{mod,devices_view,box_detail_view,lighting_view,api_view,developer_view,connection_view,ota_card}.rs`
  - `driver-app/skill/quest-driver/{SKILL.md,references/protocol.md,references/recipes.md}`
- **Deliverables:**
  1. **`--mcp` Stdio Proxy (`main.rs`):** Headless stdin/stdout JSON-RPC forwarder to `http://127.0.0.1:<port>/mcp` (zero GPUI/tray init).
  2. **`tray-icon` Lifecycle (`tray.rs`):** Status indicator + 5-item menu (`Status`, `Show / Hide Window`, `Restore Standby`, `Toggle Test Mode`, `Quit Quest Hub Driver`), hide-on-close (`window.hide()`), graceful Quit (`RESTORE_STANDBY` + `GOT-004` + Axum shutdown).
  3. **OpenLogi-Style Drill-Down UI (`theme.rs`, `ui/*.rs`):** Dark (`#16171a`..`#2a2d36`, single `#2563eb` accent) & Light theme, 3-view drill-down (`Devices` Home → `Box Detail` with callout diagram & standby-color-only inspector → 4-tab Driver Workspace: `Lighting` 32-LED `Actions Ring` + 11 modes + param/brightness/palette, `API & Clients`, `Developer & MCP`, `Connection & Hub` + `ota_card.rs`), English-only plain labels outside `Developer & MCP`.
  4. **Portable Skill (`driver-app/skill/quest-driver/`):** `SKILL.md`, `references/protocol.md`, `references/recipes.md`.
- **Exit Criteria:** `cargo test --workspace` and `cargo build --release -p quest-driver-app` succeed on macOS and Windows; manual verification of tray hide/quit, Test Mode dome clicks, `--mcp` attach from an IDE agent, and live WS game connection.

---

## 6. Risks, Alternatives & Open Questions

1. **GPUI / `gpui-kit` Crate Alignment (Risk: Medium):** `gpui` is not published as a stable SemVer crate on crates.io and moves rapidly on `zed-industries/zed`. Pinning `quest-driver-app` to a single tested git revision matching `gpui-kit` (or `gpui-component`) avoids duplicate `gpui` symbols. *Mitigation:* Lock exact `rev` in `driver-app/Cargo.toml` and verify `cargo tree -d` shows zero duplicate `gpui` versions before building Milestone 3 views.
2. **macOS Wi-Fi Auto-Switch Permissions (Risk: Medium):** On modern macOS, `CoreWLAN` / `networksetup -setairportnetwork` may fail or require Location Services authorization when switching to an open SoftAP (`QuestHub-Box-<id>`). *Mitigation:* Always keep the **Guided Wi-Fi Prompt** + `GET http://192.168.4.1/` polling path first-class in `ota.rs` so operators are never blocked by OS Wi-Fi restrictions.
3. **Serial `LIST_DEVICES` Timing on ESP32 DTR/RTS Reset (Risk: Low):** Opening USB Serial on some CP2102/CH340 ESP32-WROOM-32 boards toggles DTR/RTS and resets the MCU (~200–400 ms bootloader delay). *Mitigation:* Keep `LIST_DEVICES\n` on open (matching `host-app/src-tauri/src/serial.rs:125`) and also automatically re-issue `LIST_DEVICES\n` if `SYSTEM_MSG:BLE Initialized` / boot banner arrives within `1500 ms` of port open, ensuring `DeviceState` populates reliably even after an auto-reset.
4. **Open Question (Deferred to Milestone 3 UX):** Confirm whether `quest-driver-app` should ship a standalone `quest-driver-mcp` binary alias alongside `quest-driver-app --mcp` (`07_driver_protocol.md §8.2`); adding a second `[[bin]]` target in `quest-driver-app/Cargo.toml` pointing to the headless proxy module is trivial (`~10` lines) and recommended for Windows GUI-subsystem compatibility (`windows_subsystem = "windows"` suppresses `stdout` on the GUI binary!). **Recommendation:** Ship `quest-driver-app` (`windows_subsystem = "windows"` on Windows) **and** a tiny `quest-driver-mcp` console binary target in Milestone 3 so Windows MCP stdio clients always receive `stdin`/`stdout` pipes cleanly.

---

## Memory Notes

- New/changed terms: `DriverEngine`, `VirtualHubSimulator`, `LeaseManager`, `ClientMessage`, `ClientCommand`, `ServerMessage`, `ErrorCode` (`07_driver_protocol.md` `v1`), `quest-driver-protocol`, `quest-driver-core`, `quest-driver-app`, `quest-driver-mcp` (planned Windows console stdio alias).
- Decisions: Drafted standalone `driver-app/` 3-crate architecture (keeping `host-app/` and `firmware-*/` untouched); leaf `std::sync::Mutex<EngineState>` never held across `.await`; 1-line `STATUS:LOCKED` → `CONNECTED` lookahead + command-burst tracker for `BOX_ID:<id>:STATUS:LOCKED` disambiguation; sized `Content-Length` multipart upload for `ota_mode.cpp` progress reporting; separate `quest-driver-mcp` console bin recommended alongside `--mcp` for Windows `windows_subsystem = "windows"` compatibility. *(To be promoted to an `ADR-NNN` by `memory-bank-curator` once Milestone 1 lands.)*
- Gotchas: `device_registry.cpp:545-546` emits `BOX_ID:<id>:STATUS:LOCKED` one line *before* `BOX_ID:<id>:CONNECTED` on wake `ANNOUNCE`; `firmware-button-box/src/ota_mode.cpp:121,167` reads `Content-Length` to compute LED upload %, requiring non-chunked multipart uploads; `serde` `#[serde(tag = "type")]` unit variants reject `req_id` unless wrapped via `ClientMessage { req_id, #[serde(flatten)] command }`.
- Code map changes: Planned `driver-app/` workspace (`quest-driver-protocol`, `quest-driver-core`, `quest-driver-app`, `skill/quest-driver/`) — not yet created on disk.
- Stale memory: `- none`
