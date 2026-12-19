# Hardware Driver App (GPUI)

> **Status:** Proposed · **Code:** `driver-app/` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [07 Driver Protocol](../07_driver_protocol.md), [01 Serial & BLE Transport](01-serial-ble-transport.md), [02 Receiver Hub Firmware](02-receiver-hub-firmware.md), [03 Button Box Firmware](03-button-box-firmware.md)

---

## 1. Overview, Goals & Explicit Non-Goals

The **Quest Hub Hardware Driver App** (`driver-app/`) is a standalone, lightweight desktop utility for **macOS** and **Windows** that manages the ESP32 **Receiver Hub** (`QuestHub-Receiver`) over **USB Serial** or **Bluetooth LE (NUS)** (plus a hardware-free **Virtual / Mock Button Box** simulator), delivers **sequential bulk Button Box firmware updates (Auto-OTA)** with **GitHub Releases update checking**, and exposes a local **HTTP + WebSocket API (`v1`)**, self-documenting discovery endpoints, and an **MCP server** for external game applications and AI coding agents. It leaves the existing Tauri host application (`host-app/`) completely untouched.

### 1.1. Goals
- **Cross-Platform Desktop Driver:** Native **macOS** and **Windows** desktop binary built with **GPUI** (`gpui` + `gpui-component`) and `tray-icon`, resident in the menu bar / system tray with a restrained OpenLogi-style drill-down UI.
- **Reliable Hardware Transport & Auto-Reconnect:** Supports USB Serial (`115200` 8N1, macOS `/dev/cu.usb*` and Windows USB `COM*` port detection) and BLE Nordic UART Service (`QuestHub-Receiver`, `6e400001-...`, `180`-byte write chunking, `GOT-004` task abort before disconnect) with automatic capped exponential backoff reconnect.
- **Sequential Bulk Firmware Updates & GitHub Release Check:** Checks `vlevshits/hello-party-quest` GitHub Releases for new Button Box `.bin` builds (with offline/manual `.bin` support) and updates selected v2.0 boxes sequentially over SoftAP (`QuestHub-Box-<id>` → `http://192.168.4.1/update`) with automatic OS Wi-Fi switching, guided fallback, and Hub telemetry version verification.
- **Virtual / Mock Button Boxes (Test Mode):** Configurable virtual fleet (`1..10` boxes, default `4`) speaking the exact same WebSocket `v1` protocol and faithfully simulating Hub v2 state (RGB, animation `0..10`, brightness, lock, `PAUSE_ALL`/`PROBE` backups, `RESTORE_STANDBY`, and `pressed`/`locked_attempt`/`released`/`long_press` events).
- **External Game-App Protocol (`v1`):** Exposes `127.0.0.1:4777` (configurable port, opt-in LAN `0.0.0.0:<port>` with auto-generated PIN/token) with HTTP `GET /health`, `GET /state`, WebSocket `GET /ws`, multi-client event broadcast, and single Active Controller lease management with automatic `RESTORE_STANDBY` on controller disconnect.
- **AI-Agent Developer Ecosystem:** Ships machine-readable `GET /schema` (`schemars`), agent-ready `GET /llms.txt`, a built-in loopback MCP server (`POST /mcp` + `--mcp` stdio proxy), and a portable cross-harness skill (`driver-app/skill/quest-driver/`).
- **English-Only UI:** Clean English-only desktop interface and system tray menus.

### 1.2. Explicit Non-Goals (Out of Scope)
- Built-in game modes (`OperatingMode` `0..11`), team rosters, scoring, or tournament leaderboards.
- OS keyboard macro synthesis (`enigo`, macOS Accessibility `AXIsProcessTrusted()`).
- Web Audio / `SoundEngine` playback or custom sound packs.
- Secondary projector / spectator screen rendering (`ProjectorView`, `ExternalDisplayManager`).
- iPadOS / iOS app target (`host-app/` continues to serve iPadOS).
- External TypeScript/NPM client SDK package (external web apps connect directly via standard browser `WebSocket` using [07 Driver Protocol](../07_driver_protocol.md)).
- Bilingual EN/RU UI localization in `driver-app/`.
- Simultaneous parallel OTA flashing across all boxes at once (incompatible with v2.0 SoftAP `192.168.4.1` architecture; would require a future v3 `WIFI_STA` firmware mode).

---

## 2. Cargo Workspace & Crate Architecture (`driver-app/`)

```text
driver-app/
├── Cargo.toml                         # Workspace root (resolver = "2")
├── crates/
│   ├── quest-driver-protocol/         # Pure serde + schemars v1 protocol types
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs                 # Protocol version, shared constants (MAX_DEVICES=10, CMD_LINE_MAX_LEN=128)
│   │       ├── types.rs               # RgbColor, AnimationMode (0..10), BoxStatus, DeviceState, TransportStatus, ControllerInfo, StateSnapshot
│   │       ├── messages.rs            # ClientMessage, ServerMessage, ErrorCode
│   │       └── schema.rs              # schemars JSON Schema (draft 2020-12) generator
│   ├── quest-driver-core/             # Headless driver engine (ZERO GPUI dependency)
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── config.rs              # Persistent JSON/TOML config in OS config dir + LAN PIN generation
│   │       ├── codec.rs               # Hub v2 ASCII encoder/decoder (1:1 serial_protocol.cpp / device_registry.cpp)
│   │       ├── registry.rs            # Live DeviceState[1..10], backup/standby tracking, LOCKED_ATTEMPT disambiguation
│   │       ├── transport/
│   │       │   ├── mod.rs             # Unified TransportManager + mutual exclusion + auto-reconnect state machine
│   │       │   ├── serial.rs          # serialport 115200 8N1, macOS /dev/cu.usb* & Windows UsbPort COM* detection
│   │       │   └── ble.rs             # btleplug NUS client (MTU 247, 180B chunks, GOT-004 task abort)
│   │       ├── ota.rs                 # Sequential Bulk OTA orchestrator, OS Wi-Fi switch/guided fallback, 192.168.4.1 multipart uploader, GitHub Releases check/verify
│   │       ├── simulator.rs           # Virtual / Mock Button Box Hub v2 simulator (1..10 boxes)
│   │       ├── lease.rs               # Active Controller lease manager & disconnect RESTORE_STANDBY
│   │       ├── server.rs              # Axum HTTP (/health, /state, /schema, /llms.txt, /mcp) & WS (/ws) + CORS + auth
│   │       ├── llms.rs                # Embedded/dynamic GET /llms.txt renderer
│   │       └── mcp.rs                 # Streamable HTTP POST /mcp handler, stdio bridge client, resources & tools
│   └── quest-driver-app/              # GPUI + gpui-component desktop UI + system tray
│       ├── Cargo.toml
│       └── src/
│           ├── main.rs                # CLI arg check (--mcp stdio proxy vs GPUI desktop app)
│           ├── tray.rs                # tray-icon menu bar / system tray + hide-on-close lifecycle
│           ├── theme.rs               # gpui-component dark/light OpenLogi-style tokens & palette
│           └── ui/
│               ├── mod.rs             # Root drill-down shell (Devices Home / Box Detail / Driver Workspace)
│               ├── devices_view.rs    # Devices grid/list home + ··· menu + Test Mode dome press
│               ├── box_detail_view.rs # "< Devices  Box N" (Overview callout diagram + inspector; Device stack)
│               ├── lighting_view.rs   # Global Lighting (Actions Ring 32-LED preview, 11 modes, param slider, brightness, palette)
│               ├── api_view.rs        # API & Clients (port, LAN toggle, PIN, Active Controller, client table)
│               ├── developer_view.rs  # Developer & MCP (discovery URLs, MCP proxy snippet, live Console + raw command)
│               ├── connection_view.rs # Connection & Hub (USB/BLE/Test Mode + Firmware Updates card + Application settings)
│               └── ota_card.rs        # Firmware Updates card (GitHub check, local .bin picker, sequential bulk OTA queue)
└── skill/
    └── quest-driver/                  # Portable AI-agent skill (Antigravity / Claude Code / Cursor / Codex)
        ├── SKILL.md
        └── references/
            ├── protocol.md
            └── recipes.md
```

### Key Architectural Boundary
- **`quest-driver-core` has zero dependency on `gpui`, `gpui-component`, or `tray-icon`.** All transport switching, Hub v2 ASCII framing, Virtual Test Mode state machines, Active Controller leasing, GitHub release verification, sequential OTA orchestration, HTTP/WS endpoints, `/schema`, `/llms.txt`, and `POST /mcp` are testable via headless `cargo test` unit and integration tests without a display server.

---

## 3. Hardware Transport & Auto-Reconnect Design

### 3.1. Mutual Exclusion Across Modes
Exactly one backend mode is active at any moment: **Disconnected (`none`)**, **USB Serial (`serial`)**, **BLE NUS (`ble`)**, or **Virtual Test Mode (`test_mode`)**.
- Switching to a new transport or enabling Test Mode cleanly tears down the prior session first:
  1. Drops any active `SerialSession` (setting its `stop_flag` so the reader thread exits cleanly).
  2. Aborts and disconnects any active `BleSession` (`stop_flag` → `task_handle.abort()` → `peripheral.disconnect().await`, per [GOT-004](../../memory-bank/gotchas.md#got-004)).
  3. Clears live `DeviceState` cache, resets `paused` / `probing_box_id`, and broadcasts `transport_changed` + `state_snapshot` to all connected WebSocket clients.

### 3.2. Platform-Specific Port & Device Detection

| Platform | USB Serial Detection (`serialport`) | BLE NUS Detection (`btleplug`) |
| :--- | :--- | :--- |
| **macOS** | Enumerates `available_ports()`, selecting `/dev/cu.usbserial*`, `/dev/cu.usbmodem*`, or `SerialPortType::UsbPort` (`cu.usb*`, skipping duplicate `/dev/tty.*` dial-in devices). | CoreBluetooth via `btleplug`; scans `2000 ms` filtering for `NUS_SERVICE_UUID` (`6e400001-b5a3-f393-e0a9-e50e24dcca9e`) or names matching `QuestHub`, `PartyQuest`, `Receiver`, `ESP32`, or `UART`. |
| **Windows** | Enumerates `available_ports()`, filtering `COM*` ports backed by `SerialPortType::UsbPort` (matching CP210x / CH340 / ESP32 USB-UART bridges while excluding motherboard legacy `COM1` or unrelated virtual ports where possible, with an optional "Show all COM ports" toggle in UI). | WinRT Bluetooth LE via `btleplug` using the same `NUS_SERVICE_UUID` / device-name filter. |

### 3.3. Wire & Coexistence Rules
- **USB Serial:** `115200` baud, `8N1`, no hardware flow control, `100 ms` read timeout, `\n`-delimited lines. Sends `LIST_DEVICES\n` immediately upon connect.
- **BLE NUS:** Subscribes to `6e400003-b5a3-f393-e0a9-e50e24dcca9e` (TX Notify) before opening the notification stream, sends outgoing `\n`-terminated ASCII commands on `6e400002-...` in `180`-byte `WriteType::WithoutResponse` chunks, enforces an `8192`-byte RX accumulator ceiling, and polls `is_connected()` every `1500 ms` alongside notifications.
- **Command Line Bound:** Enforces `CMD_LINE_MAX_LEN = 128` (`<= 127` payload bytes before `\n`) matching `firmware-receiver/include/main.h`.

### 3.4. Auto-Reconnect State Machine

```mermaid
stateDiagram-v2
    [*] --> Disconnected
    Disconnected --> Connecting: "User connect OR startup auto-connect (last target)"
    Connecting --> Connected: "Port/BLE open + LIST_DEVICES"
    Connecting --> Reconnecting: "Open error (if auto_reconnect)"
    Connected --> Reconnecting: "Unexpected EOF / IO error / BLE drop / >8s heartbeat loss"
    Reconnecting --> Connecting: "Backoff timer fires (1s -> 2s -> 4s -> 8s -> max 15s)"
    Connected --> Disconnected: "Explicit user Disconnect / Quit / Mode switch"
    Reconnecting --> Disconnected: "Explicit user Disconnect / Quit / Mode switch"
```

- **Last-Used Target Persistence:** The driver stores the last successfully connected transport kind (`serial` or `ble`) and target identifier in local config so launching the driver automatically attempts to re-attach (unless Test Mode was explicitly pinned or `auto_reconnect` is disabled).
- **Heartbeat Watchdog:** The Receiver Hub emits `SYSTEM_MSG:Receiver hub is active and listening...` every `3000 ms` (`firmware-receiver/src/main.cpp`). If no serial/BLE RX arrives within `9000 ms` (3 missed heartbeats) on an apparently open link, the driver marks the link degraded/dropped and enters `Reconnecting` rather than leaving clients hung.
- **User Disconnect Suppression:** Clicking **Disconnect** in the GPUI window sets `auto_reconnect_paused = true` until the user initiates a new connection.

---

## 4. Virtual / Mock Button Boxes (Test Mode)

When **Test Mode** is enabled (via GPUI, tray menu, or MCP `set_test_mode`), `quest-driver-core::simulator` replaces hardware I/O with an in-memory **Hub v2 Simulator** supporting `1..10` virtual boxes (default `4`).

- **Protocol Parity:** External WebSocket clients receive the exact same `DeviceState`, `button_pressed`, `button_locked_attempt`, `button_released`, `button_long_press`, `device_updated`, and `system_message` events (plus `raw_rx` lines like `BOX_ID:1:STATUS:PRESSED` when `subscribe_raw` is enabled).
- **Faithful Hub v2 Semantics:**
  - Tracks separate persistent `standby_{r,g,b,anim}`, live `{r,g,b,anim_mode,anim_param}`, `brightness` (`1..255`, default `200`), `locked`, and `soft_locked` per box.
  - Simulates `PAUSE_ALL` / `RESUME_ALL` and `PROBE:<id>` / `UNPROBE` RAM backups (`backupStates[]`) without overwriting `standby_*`.
  - Executes `RESTORE_STANDBY` cleanly on explicit command or Active Controller disconnect.
  - Hard-locked and Custom-RGB-locked virtual boxes reject `pressed` triggers and emit `button_locked_attempt` (and synthetic `BOX_ID:<id>:STATUS:LOCKED` in `raw_rx`).
- **Triggering Events:**
  - **In GPUI (`Devices` Home & `Box Detail`):** Clicking a virtual box's 32-LED dome in `Devices` triggers a press; `Box Detail` provides **Press**, **Release**, and **Long Press** test actions alongside live visual ring/lock state.
  - **Over WebSocket / MCP:** External automated tests call `emulate_event` (WS) or `emulate_button_event` (MCP) with `box_id` and `"pressed" | "released" | "long_press"`.

---

## 5. Sequential Bulk Firmware Updates (Auto-OTA) & GitHub Release Check

Implemented in `quest-driver-core::ota` (`ota.rs`) and surfaced in GPUI via `ota_card.rs` (both in **`Connection & Hub` → `Firmware Updates`** for bulk updates and **`Box Detail` → `Device` → `Update Firmware`** for single-box updates).

### 5.1. GitHub Releases Check (`vlevshits/hello-party-quest`)
- **Endpoint & Schedule:** Queries `GET https://api.github.com/repos/vlevshits/hello-party-quest/releases` (with `Accept: application/vnd.github+json` and `User-Agent: QuestHubDriver`) on demand when the user clicks **Check for Updates** and optionally via a cached startup check (e.g., respecting `ETag` / TTL so normal hardware operation is never blocked by network failures, offline venues, or GitHub API rate limits).
- **Asset Matching & Version Comparison:** Scans release assets for Button Box firmware binaries (e.g., `firmware-button-box-v<maj>.<min>.bin` and optional `.sha256` checksum asset) and compares semantic `major.minor` against each connected box's Hub-reported `fw_version` (`BOX_ID:<id>:FW:<maj>.<min>`).
- **Download, Caching & Validation:**
  - Downloads selected release `.bin` files to the OS cache directory (`$CACHE/QuestHubDriver/firmware/` via the `directories` crate).
  - Validates:
    1. **SHA-256 digest** (when a matching `.sha256` asset is published).
    2. **ESP32 image magic byte:** first byte must equal `0xE9`.
    3. **Partition size ceiling:** `<= 1.9 MB` (`1,966,080` bytes, matching `min_spiffs.csv` dual `0x1E0000` OTA app slots in `firmware-button-box/platformio.ini`; see [GOT-028](../../memory-bank/gotchas.md#got-028)).
  - **Offline / Custom `.bin` Fallback:** Operators can select a local `.bin` file directly (running the same `0xE9` magic-byte and `<= 1.9 MB` checks) without GitHub connectivity.

### 5.2. Sequential Automated Bulk OTA (Zero Firmware Changes on Box v2.0)

In `firmware-button-box/src/ota_mode.cpp`, each Button Box v2.0 enters SoftAP OTA mode (`ENTER_OTA:<id>`) by stopping ESP-NOW, starting a passwordless Wi-Fi AP named `QuestHub-Box-<id>` on **Channel 6** (`192.168.4.1`, `5 min` inactivity timeout), and serving `POST /update` (`multipart/form-data`, form field name `"firmware"`). Because a Mac or Windows host typically has a single Wi-Fi radio and every box uses the same `192.168.4.1` gateway IP, **Auto-OTA executes sequentially, one box at a time (~15 s per box)**:

```mermaid
sequenceDiagram
    participant UI as "GPUI (ota_card.rs)"
    participant Core as "quest-driver-core (ota.rs)"
    participant OS as "macOS / Windows Wi-Fi"
    participant Hub as "Receiver Hub"
    participant Box as "Button Box #N (v2.0)"

    UI->>Core: "Start Bulk OTA (boxes [1..K], verified .bin)"
    Core->>OS: "Record active Wi-Fi SSID (best-effort)"
    loop For each selected box_id in queue
        Core->>Hub: "ENTER_OTA:<box_id>\n"
        Hub->>Box: "CMD_ENTER_OTA (9)"
        Note over Box: "Opens SoftAP QuestHub-Box-<box_id> (Ch.6, 192.168.4.1)"
        Core->>OS: "Auto-join QuestHub-Box-<box_id> (networksetup/CoreWLAN or netsh/WinRT)"
        alt Auto-join blocked or unsupported
            Core-->>UI: "Show Guided Wi-Fi Prompt while polling GET http://192.168.4.1/"
        end
        Core->>Box: "POST http://192.168.4.1/update (multipart field 'firmware', live %)"
        Box-->>Core: "HTTP 200 OK -> flashes green & ESP.restart()"
        Core->>Hub: "Await BOX_ID:<box_id>:CONNECTED + BOX_ID:<box_id>:FW:<new>"
    end
    Core->>OS: "Restore original host Wi-Fi SSID (best-effort)"
    Core-->>UI: "Bulk OTA Summary (per-box Updated / Failed / Skipped)"
```

1. **Snapshot Host Wi-Fi & Enter OTA:** Records the host's current Wi-Fi SSID (if connected) and sends `ENTER_OTA:<id>\n` via the connected Receiver Hub.
2. **Auto-Join SoftAP (with Guided Fallback):** Attempts to connect to `QuestHub-Box-<id>` via OS Wi-Fi APIs (`networksetup` / CoreWLAN on macOS; `netsh wlan` / WinRT on Windows). If OS Location/Wi-Fi permissions or adapter state prevent automatic switching, `ota.rs` transitions that step to a **Guided Wi-Fi Prompt** in the UI instructing the user to connect to `QuestHub-Box-<id>` while polling `GET http://192.168.4.1/` until reachable.
3. **Multipart Upload with Live Progress:** Streams the validated `.bin` to `POST http://192.168.4.1/update` under multipart field `"firmware"` while streaming upload `%` progress to the UI.
4. **Reboot & Hub Telemetry Verification:** Awaits HTTP `200 OK` (box flashes green 3x and calls `ESP.restart()`), then awaits `BOX_ID:<id>:CONNECTED` and `BOX_ID:<id>:FW:<maj>.<min>` over the Receiver Hub serial/BLE link to confirm the new version is live before advancing.
5. **Queue Completion & Wi-Fi Restore:** Moves to the next queued box (`1..K`), then restores the host's original Wi-Fi network when the queue finishes or is cancelled.

### 5.3. Safety Guards & Recovery
- **Test Mode Guard:** Bulk/single OTA controls are disabled when Virtual Test Mode is active.
- **Active Controller Guard:** If an external game app holds the Active Controller lease, the UI warns and requires operator confirmation (or pauses/releases control) before rebooting boxes into OTA mode.
- **Clean Cancel:** Clicking **Cancel** stops advancing the queue after the current safe checkpoint and restores the host's original Wi-Fi. If a box upload is interrupted mid-transfer, `Update.begin` leaves the inactive OTA partition bootable so the box reboots to its previous working firmware after the `5 min` SoftAP timeout (`OTA_IDLE_TIMEOUT_MS`) or a `3 s` button hold (`OTA_EXIT_HOLD_MS`, `firmware-button-box/src/ota_mode.cpp:13-14`).
- **Scope Note:** True simultaneous parallel OTA across multiple boxes at once is explicitly out of scope for v2.0 firmware and would require a future v3 `WIFI_STA` firmware mode joining a shared router/AP.

---

## 6. AI-Agent Developer Ecosystem

To make third-party game development and automated E2E testing effortless for AI coding agents, `driver-app/` includes three coordinated developer-experience layers:

### 6.1. Self-Documenting Endpoints in `quest-driver-core`
- **`server.rs` + `quest-driver-protocol::schema` (`GET /schema`):** Uses `schemars` derive macros on `ClientMessage`, `ServerMessage`, `DeviceState`, `AnimationMode`, `BoxStatus`, `TransportStatus`, `ControllerInfo`, `StateSnapshot`, and `ErrorCode` to serve an unauthenticated, always-accurate **JSON Schema (draft 2020-12)** at `GET /schema`.
- **`llms.rs` (`GET /llms.txt`):** Serves an unauthenticated, concise Markdown briefing containing the active `protocol_version`, actual bound HTTP/WS URLs, lease lifecycle rules, compact command/event tables, and minimal copy-paste snippets for JS/TS (browser `WebSocket`), Python, and Rust.

### 6.2. Lightweight MCP Server (`quest-driver-core::mcp` + `--mcp`)
- **Loopback Streamable HTTP (`POST /mcp`):** Mounted inside `quest-driver-core/src/server.rs` and restricted strictly to loopback connections (`127.0.0.1` / `::1`) even when LAN mode is enabled for `/ws`.
- **Stdio Proxy (`quest-driver-app --mcp` or `quest-driver-mcp` binary):** Reads newline-delimited JSON-RPC from `stdin`, forwards requests to `http://127.0.0.1:<port>/mcp`, and writes responses to `stdout`. This lets IDE agents attach without launching a duplicate process that contends for the USB Serial or BLE port.
- **Exposed MCP Capabilities:**
  - **Resources:** `questhub://protocol/llms.txt`, `questhub://protocol/schema.json`, `questhub://state`.
  - **Tools:** `get_driver_status`, `list_devices`, `set_test_mode(enabled, box_count?)`, `emulate_button_event(box_id, event)`, `send_hardware_command(command, force_control?)`, `restore_standby`.

### 6.3. Portable Agent Skill (`driver-app/skill/quest-driver/`)
- Structured for drop-in compatibility across Antigravity, Claude Code, Cursor, and Codex:
  - `SKILL.md`: Quick-start workflow, endpoint discovery (`GET /llms.txt`, `GET /schema`), Active Controller lease handling, reconnect strategy, and Test Mode E2E loop.
  - `references/protocol.md`: Compact reference of `v1` commands, Hub v2 `0..10` animations, and event payloads.
  - `references/recipes.md`: Tested LED choreography & game-loop recipes (**Buzzer Duel**, **Reaction Sprint**, **Quiz Choice**, **Simon Sequence**) plus automated Playwright/WebSocket verification patterns using `emulate_event`.

---

## 7. GPUI + Tray UX Specification (English-Only)

Built with **`gpui`** + **`gpui-component`** and **`tray-icon`**, following an **OpenLogi-style** quiet hardware utility aesthetic.

### 7.1. Visual System & Copy Discipline
- **Dark Theme Palette (Default):**
  - Canvas: `#16171a` · Top Header: `#1c1e23` · Left Sidebar: `#181a1f` · Cards & Surfaces: `#1e2026` · Borders: `1px` subtle hairline (`#2a2d36`).
  - **Single Accent Color:** System blue `#2563eb` (primary CTAs, active ring strokes, focus rings); active sidebar pill `#232d3f`.
  - **Zero Translucent Badge Clutter:** Status indicators use a clean `6px` status dot inside neutral hairline pills (`Connected`, `Locked`, `Test Mode`, `Update Available`), avoiding rainbow translucent pill walls.
- **Light Theme Equivalent:** Matched neutral light surfaces (`gpui-component` light tokens with `1px` hairline borders, `#2563eb` primary accent, and neutral `6px`-dot status pills) selectable in **Connection & Hub → Application** or synced to OS appearance.
- **Plain Human-Friendly Copy:** Regular views (`Devices`, `Box Detail`, `Lighting`, `API & Clients`, `Connection & Hub`) use plain English labels (`Breathing`, `Heartbeat Pulse`, `Connected`, `Standby Color`) and never leak raw firmware opcodes (`CMD_LOCK`, `STAGE_READY`) or numeric enum indices (`0..10`) outside **`Developer & MCP`**.

### 7.2. Menu Bar / System Tray Lifecycle
- **Tray Icon Indicator:** Concise live state tooltip & icon state (`Connected`, `Test Mode`, `Disconnected`, plus active controller indicator when held).
- **Tray Context Menu:**
  1. `Status: <Connected / Test Mode / Disconnected>` (disabled info item + active controller name if held)
  2. `Show / Hide Window`
  3. `Mini Widget` (toggles the minimal always-on-top floating button widget)
  4. `Restore Standby` (sends `RESTORE_STANDBY` to active hardware/virtual boxes)
  5. `Toggle Test Mode`
  6. `Quit Quest Hub Driver`
- **Window Close vs Quit:** Clicking the window close button **hides** the GPUI window to the menu bar / system tray while keeping transports and the WebSocket/HTTP server running. Selecting **Quit Quest Hub Driver** releases the Active Controller (issuing `RESTORE_STANDBY` if boxes were held), disconnects Serial/BLE cleanly (`GOT-004`), cancels any idle OTA, stops Axum, and exits `0`.

### 7.3. 3-View Drill-Down Navigation

1. **`Devices` Home (`devices_view.rs`):**
   - **Header:** Title (`Devices`), `[Grid | List]` view toggle, quick-jump buttons (`[Test Mode]`, `[Mini Widget]`, `[Lighting]`, `[API]`, `[Settings]` opening Driver Workspace or floating Mini Widget), and a single primary blue CTA (e.g., `Connect Receiver` when disconnected or `Identify All` / `Check Updates` when applicable).
   - **Hardware Cards / Rows:** Minimal hardware-first tiles rendering a crisp 32-LED arcade button visual reflecting live color/animation/lock state, `Box N` title, `v2.0` firmware label (with subtle update dot when a newer GitHub release is available), neutral status pill, and a `···` action menu (`Identify / Probe`, `Lock / Unlock`, `Sleep`, `Update Firmware`, `Forget Device`). Clicking a box opens `Box Detail`; in Test Mode, clicking the dome itself triggers a virtual press.

2. **`Box Detail` (`box_detail_view.rs` — `< Devices  Box N`):**
   - **Left Sidebar (`Overview`, `Device`):**
     - **`Overview`:** Central hardware diagram with orthogonal callout lines pointing to **`LED Ring`**, **`Lock State`**, **`Arcade Switch`**, and **`Identify / Probe`** action, paired with a flush right-hand inspector panel containing **per-box standby color override only** (color swatches + RGB sliders — **no per-box animation selector**, keeping animation global). In Test Mode, includes **Press**, **Release**, and **Long Press** test triggers.
     - **`Device`:** Clean stacked cards with `148px`-aligned key-value rows (`Hardware ID`, `Firmware`, `Status`, `Brightness`, `Last Seen`), **Inactivity Sleep Timeout** selector (`Never` / `1..255` min), **`Update Firmware`** button (launches single-box OTA), and **`Forget Device`** (`UNREGISTER:<id>`).

3. **Driver Workspace (`< Devices  <Section>`):**
   - Unified left sidebar (`#181a1f`, active pill `#232d3f`) with 4 sections:
     - **`Lighting` (`lighting_view.rs`):** Global `Actions Ring`-style 32-LED live preview ring, **11-mode animation grid** (human-friendly names for `breathing` through `confetti`), contextual **Parameter Slider** (Progress fill / Quadrant mask / Tempo speed depending on active mode), **Global Brightness** slider (`1..255`), **Standby Palette** presets, and **Quick Actions** (`Stage Ready`, `Stage Go`, `Pause All`, `Restore Standby`).
     - **`API & Clients` (`api_view.rs`):** Server port (`4777`), **Allow LAN Connections (`0.0.0.0`)** toggle, auto-generated **Access PIN** with **Copy** & **Regenerate PIN**, **Active Controller** banner (with **Release Control** button), and live connected WebSocket clients table (`Client Name`, `Address`, `Role`, `Connected`).
     - **`Developer & MCP` (`developer_view.rs`):** Live HTTP/WS/MCP endpoint cards (`/health`, `/state`, `/schema`, `/llms.txt`, `POST /mcp`), copyable `--mcp` stdio proxy config snippet, and scrollable monospaced **Console** (TX/RX Hub lines, **Show 3s Heartbeats** filter, **Clear**, and validated single-line **Send Raw Command** input `<= 127` bytes).
     - **`Connection & Hub` (`connection_view.rs` + `ota_card.rs`):**
       - **Hardware Connection:** Mutual-exclusive selector for **USB Serial** (macOS `/dev/cu.usb*`, Windows `UsbPort` `COM*` + "Show all COM ports"), **Bluetooth LE** (`QuestHub-Receiver` scan), and **Virtual Test Mode** (`1..10` boxes, default `4`), plus **Auto-Reconnect** toggle.
       - **`Firmware Updates` Card (`ota_card.rs`):** Shows latest `vlevshits/hello-party-quest` release vs per-box `fw_version`, **Check for Updates** button, **Browse Local `.bin`** fallback, per-box selection checkboxes, **Update Selected Boxes** sequential Auto-OTA queue with live step status (`Entering OTA` → `Joining QuestHub-Box-N` / `Guided Wi-Fi` → `Uploading %` → `Verifying Reboot`) and **Cancel**.
       - **Application Settings:** Theme (`System`, `Dark`, `Light`) and tray/startup preferences.

4. **Mini Widget Window (`mini_widget_view.rs` — Always-On-Top Floating Panel):**
   - Minimal floating window designed for side-by-side testing while another application stays focused (accessible from the `Devices` header **`Mini Widget`** button, the `Window` menu / `Cmd+Shift+M`, or the tray menu).
   - **Window Behavior:** Uses a non-activating floating panel on macOS (`WindowKind::PopUp` configured via AppKit to `hidesOnDeactivate = NO`, `NSFloatingWindowLevel`, `CanJoinAllSpaces | FullScreenAuxiliary`) and `HWND_TOPMOST` on Windows so it stays visible above other windows without stealing focus when domes are clicked.
   - **Scope:** Shows only an ultra-slim `30px` draggable header (transport status label, **`Full`** button to return to the main window, and close button on non-macOS) and a wrapping grid of `108×138px` button tiles containing the animated 32-LED pressable dome (`begin_virtual_press` / `end_virtual_press`), box name, and read-only status dot/label (`Unlocked`, `Locked`, `Pressed`, `Offline`, `Unreg.`). Automatically resizes whenever the device count changes (e.g., pairing a new box or toggling Test Mode) so all active buttons fit cleanly. No settings, lock/unlock toggles, identify controls, or drill-down views.

---

## 8. Security, Persistence & Acceptance Criteria (DoD)

### 8.1. Persistence & Security
- **Config Location:** Stored as JSON or TOML in the OS standard application config directory (`~/Library/Application Support/QuestHubDriver/` on macOS, `%APPDATA%\QuestHubDriver\` on Windows via `directories` crate):
  - `server_port` (default `4777`)
  - `lan_enabled` (default `false`)
  - `lan_pin` (auto-generated random token on first run when missing; regenerable in UI)
  - `auto_reconnect` (default `true`)
  - `last_transport` (`kind`, `target`, `display_name`)
  - `test_mode_box_count` (default `4`, clamped `1..10`)
  - `theme` (`system | dark | light`)
  - `check_updates_on_startup` (default `true`, cached/non-blocking)
- **Firmware Download Cache:** Stored in `$CACHE/QuestHubDriver/firmware/` via `directories` crate.
- **Security Boundaries:**
  - Loopback (`127.0.0.1` / `::1`) WebSocket and HTTP endpoints require zero auth for frictionless local game integration.
  - Non-loopback connections (when LAN is enabled) are strictly gated by `lan_pin` (`401` on `GET /state`, WS close `4001` on `/ws`).
  - `POST /mcp` is **loopback-only** regardless of the LAN toggle.
  - `GET /health`, `GET /schema`, and `GET /llms.txt` are read-only and unauthenticated.

### 8.2. Acceptance Criteria (Definition of Done)
- [ ] **Workspace & Builds:** `cargo test --workspace` passes headless on both macOS and Windows (`quest-driver-protocol` + `quest-driver-core` require zero GUI/display server), and `cargo build -p quest-driver-app` succeeds on both macOS and Windows.
- [ ] **Transport Mutual Exclusion & Auto-Reconnect:** Connecting USB Serial (`115200`), BLE NUS (`QuestHub-Receiver`, `180`-byte chunks, `GOT-004` task abort before disconnect), or Virtual Test Mode cleanly tears down the previous session; unexpected USB unplug or BLE drop enters `reconnecting` with capped exponential backoff and resumes automatically on re-plug/power-on, while manual Disconnect suppresses reconnect.
- [ ] **Windows & macOS Port Detection:** USB Serial discovery finds `/dev/cu.usb*` on macOS and `SerialPortType::UsbPort` `COM*` ports on Windows.
- [ ] **Virtual Test Mode Parity:** Toggling Test Mode spawns configurable `1..10` virtual boxes (default `4`) that faithfully handle all `v1` commands (`config_box`, `set_color`, `set_animation*`, `set_brightness`, `set_param`, `flash`, `lock*`, `unlock*`, `pause_all`/`resume_all`, `stage_*`, `restore_standby`, `highlight_winner`, `solo_active`, `probe`/`unprobe`), reject presses while locked (`button_locked_attempt`), and trigger via both GPUI dome/detail buttons and WS `emulate_event`.
- [ ] **HTTP & WebSocket Protocol Conformance:** `GET /health`, `GET /state`, and `GET /ws` match [07 Driver Protocol](../07_driver_protocol.md) verbatim; all 28 hardware commands encode exact Receiver Hub v2 ASCII lines (`<= 127` bytes) and all Hub telemetry (`PRESSED`, `LOCKED`, `RELEASED`, `LONG_PRESS`, `FW`, `CONNECTED`, `UNREGISTERED`) maps to typed JSON events.
- [ ] **Active Controller Lease & Crash Safety:** Multi-client broadcast works concurrently; `claim_control(force: true)` emits `control_revoked` to the prior holder and `control_changed` to all; unexpected disconnect of the Active Controller automatically sends `RESTORE_STANDBY` to physical or virtual boxes.
- [ ] **LAN PIN Enforcement:** Enabling LAN (`0.0.0.0:<port>`) rejects unauthenticated non-loopback `GET /state` (`401`) and `GET /ws` (`4001`) while accepting valid `?token=`, `Authorization: Bearer`, or `hello.token`.
- [ ] **GitHub Releases Check & Firmware Validation:** Querying `vlevshits/hello-party-quest` releases matches button-box `.bin` assets against Hub-reported `fw_version`, validates SHA-256 (when present), `0xE9` magic byte, and `<= 1.9 MB` size bound, supports manual local `.bin` selection, and degrades gracefully when offline or rate-limited without blocking hardware play.
- [ ] **Sequential Bulk OTA (Auto-OTA):** Orchestrates multi-box v2.0 SoftAP updates one box at a time (`ENTER_OTA:<id>` → OS Wi-Fi join to `QuestHub-Box-<id>` or guided `192.168.4.1` fallback → `POST /update` multipart `"firmware"` with live `%` → `BOX_ID:<id>:FW:<new>` verification → restore original host Wi-Fi on completion or Cancel), disabled in Test Mode and guarded against Active Controller leases.
- [ ] **OpenLogi-Style Drill-Down UI & Global Lighting:** Implements the 3-view drill-down navigation (`Devices` Home → `Box Detail` with `Overview` callouts + standby-color-only inspector and `Device` stack → Driver Workspace with `Lighting`, `API & Clients`, `Developer & MCP`, and `Connection & Hub`) in restrained Dark/Light themes with global `Actions Ring`-style 32-LED preview and plain English copy outside `Developer & MCP`.
- [ ] **Self-Documenting Endpoints & MCP:** `GET /schema` returns valid JSON Schema (draft 2020-12) matching `quest-driver-protocol`; `GET /llms.txt` returns a concise protocol guide + JS/Python/Rust snippets; `POST /mcp` (loopback-only) and `quest-driver-app --mcp` expose all 3 resources (`questhub://protocol/llms.txt`, `questhub://protocol/schema.json`, `questhub://state`) and all 6 tools (`get_driver_status`, `list_devices`, `set_test_mode`, `emulate_button_event`, `send_hardware_command`, `restore_standby`).
- [ ] **Portable Agent Skill:** `driver-app/skill/quest-driver/` contains `SKILL.md`, `references/protocol.md`, and `references/recipes.md` covering WS connection, lease handling, LED recipes, and Test Mode E2E flows.
- [ ] **Tray & Window Lifecycle:** Closing the GPUI window hides to the menu bar / system tray without dropping connections or the WS server; tray `Restore Standby`, `Toggle Test Mode`, `Show/Hide`, and `Quit` (cleanly tearing down transports + server) all work as specified.
