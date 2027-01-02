# External Game-App Driver Protocol (`v1`)

> **Project:** Hello Party Quest (Quest Hub)  
> **Protocol Version:** `1` (`v1`)  
> **Feature Spec:** [12 — Hardware Driver App (GPUI)](features/12-hardware-driver-app.md) · **Wire Reference:** [03 — Serial & Wireless Protocol](03_serial_protocol.md)  
> **Target Crate:** `driver-app/crates/quest-driver-protocol` · **Server Crate:** `driver-app/crates/quest-driver-core`

---

## 1. Overview & Endpoints

The **Quest Hub Hardware Driver App** (`driver-app/`) decouples low-level Receiver Hub I/O (USB Serial, BLE Nordic UART Service, and Virtual Test Mode) from external game applications, quiz engines, and stage tools. External applications connect over **localhost HTTP + WebSocket** (or opt-in LAN) using a typed JSON `v1` protocol instead of managing serial ports, BLE GATT subscriptions, or raw ASCII framing directly.

### 1.1. Network Bindings & Discovery

| Endpoint / Parameter | Default Value | Configurable | Notes |
| :--- | :--- | :---: | :--- |
| **Loopback Bind** | `127.0.0.1:4777` | Port (`1024..65535`) | Default bind address; zero authentication required for loopback clients (`127.0.0.1` / `::1`). |
| **LAN Bind (Opt-In)** | `0.0.0.0:<port>` | Toggle in UI / Config | Disabled by default. When enabled, non-loopback connections require the auto-generated access PIN/token. |
| **HTTP `GET /health`** | `http://127.0.0.1:4777/health` | — | **Unauthenticated** health probe returning driver status, protocol version, and current transport summary. |
| **HTTP `GET /state`** | `http://127.0.0.1:4777/state` | — | Returns the full `StateSnapshot` JSON payload (requires PIN/token when accessed from non-loopback). |
| **HTTP `GET /schema`** | `http://127.0.0.1:4777/schema` | — | **Unauthenticated** read-only JSON Schema (draft 2020-12) auto-generated via `schemars` from `quest-driver-protocol`. |
| **HTTP `GET /llms.txt`** | `http://127.0.0.1:4777/llms.txt` | — | **Unauthenticated** read-only, agent-optimized Markdown protocol reference with quick-start snippets. |
| **HTTP `POST /mcp`** | `http://127.0.0.1:4777/mcp` | — | Loopback-only Streamable HTTP MCP endpoint for IDE/agent tooling (see [§8](#8-ai-agent-discovery--mcp-interface)). |
| **WebSocket `GET /ws`** | `ws://127.0.0.1:4777/ws` | — | Primary bidirectional JSON text-frame stream for commands, replies, and live hardware/lease events. |

#### `GET /health` Response (`200 OK`)

Always unauthenticated so local launchers, health monitors, and LAN discovery checks can verify reachability before authenticating:

```json
{
  "ok": true,
  "protocol_version": 1,
  "driver_version": "0.1.0",
  "transport_connected": true,
  "transport_kind": "serial",
  "test_mode": false,
  "auth_required": false
}
```

#### `GET /state` Response (`200 OK`)

Returns the complete `StateSnapshot` JSON object defined in [§4.7 StateSnapshot](#47-statesnapshot). Requires authentication when called from a non-loopback IP address.

### 1.2. Authentication & Security Model

- **Loopback (`127.0.0.1` / `::1`):** Unauthenticated by default (`auth_required: false` for loopback peers).
- **Non-Loopback / LAN Clients (`0.0.0.0:<port>`):** Require an auto-generated access PIN/token persisted in the driver's local configuration (regenerable from the GPUI **Network & Clients** tab).
- **Token Delivery Mechanisms:**
  1. **Query parameter:** `GET /state?token=<pin>` or `ws://<host>:4777/ws?token=<pin>`.
  2. **HTTP header:** `Authorization: Bearer <pin>` (valid on `GET /state` and the WebSocket upgrade `GET /ws`).
  3. **In-band `hello` handshake (WebSocket):** For browser or WebSocket clients that cannot easily set custom headers during upgrade, the server may allow the WebSocket handshake to open in an unauthenticated *pending-hello* state for up to `5000 ms`, requiring the very first message to be `hello` with `"token": "<pin>"`. Any other command before a valid `hello` is rejected.
- **Failure Responses:**
  - HTTP `GET /state` with missing/invalid token returns **`401 Unauthorized`** with JSON `{ "code": "unauthorized", "message": "..." }`.
  - WebSocket connection with missing/invalid token (or expired/failed `hello.token`) returns an `error` frame (`code: "unauthorized"`, when upgraded) and closes immediately with WebSocket close code **`4001` (`Unauthorized`)**.

> [!NOTE]
> **CORS for Browser-Based Game Apps:** Because `GET /health`, `GET /state`, and WebSocket upgrades may be invoked from web-hosted game apps (e.g., `http://localhost:*` or LAN web apps), the HTTP server responds to `OPTIONS` preflight requests and emits `Access-Control-Allow-Origin: *` alongside `Access-Control-Allow-Headers: Authorization, Content-Type` and `Access-Control-Allow-Methods: GET, OPTIONS`. Security on LAN relies strictly on the non-loopback PIN/token rather than browser `Origin` filtering.

---

## 2. Message Framing & Envelope

All WebSocket communication uses **UTF-8 JSON text frames** (`Message::Text`). Binary frames are unsupported and closed or ignored with `unsupported_command` / `invalid_params`.

### 2.1. Client → Driver Command Envelope

Every client message is a JSON object containing a mandatory `type` discriminator, an optional `req_id` correlation string, and command-specific fields:

```json
{
  "type": "set_color",
  "req_id": "req-42",
  "box_id": 1,
  "color": { "r": 255, "g": 80, "b": 0 },
  "animation": "pulse"
}
```

- **`type`** (`string`, required): Snake-case command identifier from [§5 Client → Driver Command Catalog](#5-client--driver-command-catalog).
- **`req_id`** (`string`, optional): Client-supplied correlation ID echoed verbatim in the resulting `ack` or `error` reply. Recommended for all commands so callers can await deterministic completion.
- **Maximum WebSocket frame size:** `64 KiB` (`65536` bytes). Oversized frames return `payload_too_large` (or close the socket if exceeding transport framing limits). Additionally, raw Hub ASCII lines must respect the Receiver Hub's `CMD_LINE_MAX_LEN = 128` limit (`<= 127` payload bytes excluding `\n`, see `firmware-receiver/include/main.h`).

### 2.2. Driver → Client Reply & Event Envelopes

#### Synchronous Reply (`ack` / `error`)

Sent **only to the requesting WebSocket client** in direct response to a Client → Driver command:

```json
{
  "type": "ack",
  "req_id": "req-42",
  "command": "set_color",
  "ts_ms": 1734000123456
}
```

Commands that return data (`hello`, `ping`, `get_state`, `claim_control`, `release_control`, `list_devices`) include an optional `data` payload on `ack` (e.g., `StateSnapshot`, `ControllerInfo`, or `pong`).

On failure, the driver responds with `error`:

```json
{
  "type": "error",
  "req_id": "req-42",
  "command": "lock",
  "code": "control_held_by_another",
  "message": "Active controller lease is held by 'QuizMaster' (client-7f2a)",
  "ts_ms": 1734000123459
}
```

#### Asynchronous Broadcast Event

Delivered to **all authenticated WebSocket clients** (except `control_revoked`, which is unicast to the displaced controller, and `raw_rx`, which is sent only to clients with `hello.subscribe_raw: true`). Every server message carries `ts_ms` (Unix epoch milliseconds):

```json
{
  "type": "button_pressed",
  "ts_ms": 1734000124100,
  "box_id": 1
}
```

### 2.3. Complete `ErrorCode` Catalog

| `ErrorCode` | Typical Cause | HTTP / WS Behavior |
| :--- | :--- | :--- |
| `unauthorized` | Missing or invalid PIN/token on non-loopback `GET /state`, `GET /ws`, or `hello.token`. | HTTP `401` / WS `error` + close `4001` |
| `control_held_by_another` | Hardware write command (or `claim_control` with `force: false`) sent while another client holds the Active Controller lease. | WS `error` reply |
| `invalid_params` | Malformed JSON, missing required field, out-of-range numeric parameter, or newline/control char inside `raw_command.line`. | WS `error` reply |
| `invalid_box_id` | `box_id` (or `except_id`) is outside the valid firmware range `1..=10` (`MAX_DEVICES = 10` in `firmware-receiver/include/main.h`). | WS `error` reply |
| `not_connected` | Hardware command issued when neither Serial, BLE NUS, nor Virtual Test Mode is connected/active. | WS `error` reply |
| `transport_error` | Underlying OS serial write failure, BLE GATT write failure, or Hub command length overflow (`> 127` bytes). | WS `error` reply |
| `unsupported_command` | Unknown `type`, or `emulate_event` called while Virtual Test Mode is disabled. | WS `error` reply |
| `payload_too_large` | WebSocket JSON message exceeds `64 KiB`, or `raw_command.line` exceeds `127` bytes (`CMD_LINE_MAX_LEN - 1`). | WS `error` reply |

---

## 3. Active Controller Lease State Machine

Multiple WebSocket clients (e.g., an active game host, a scoreboard/overlay observer, and a diagnostics monitor) may connect concurrently and **all** receive broadcast hardware/state events. However, **at most one client at a time** may mutate hardware state (`Active Controller`).

```mermaid
stateDiagram-v2
    [*] --> Unclaimed
    Unclaimed --> Held: "claim_control (any) OR implicit first hardware write"
    Held --> Unclaimed: "release_control(restore_standby=true)"
    Held --> Unclaimed: "Controller WS disconnect -> auto RESTORE_STANDBY"
    Held --> Held: "claim_control(force=true) by another client -> control_revoked to prior holder"
```

### 3.1. Lease Rules & Invariants

1. **Read-Only / Session Commands (No Lease Required):** `hello`, `ping`, and `get_state` may be invoked by any authenticated client at any time without claiming or displacing control.
2. **Explicit Claim (`claim_control`):**
   - If `controller == null`, the requesting client becomes the Active Controller and `control_changed` is broadcast to all clients.
   - If the requesting client already holds control, `claim_control` is an idempotent `ack`.
   - If another client holds control and `force` is `false` (default), returns `error` with `code: "control_held_by_another"`.
   - If another client holds control and `force: true`, the driver revokes the prior holder (sending unicast `control_revoked` to the prior holder), assigns control to the caller, replies `ack`, and broadcasts `control_changed` to all clients.
3. **Implicit Auto-Claim on First Hardware Write:**
   - When `controller == null`, sending any hardware write command (e.g., `stage_ready`, `set_color`, `lock`, `raw_command`, `emulate_event`) **automatically claims** the Active Controller lease for the caller before executing the command, emitting `control_changed` to all clients.
   - When `controller != null` and belongs to a different client, hardware write commands immediately fail with `control_held_by_another` (no silent hijacking without `claim_control { "force": true }`).
4. **Clean Release & Auto-Standby on Disconnect:**
   - Calling `release_control` (`restore_standby?: bool`, default `true`) releases the lease; when `restore_standby` is `true` and a transport is active, the driver issues `RESTORE_STANDBY` to the Hub (or virtual simulator) before emitting `control_changed` (`controller: null`).
   - If the Active Controller WebSocket disconnects unexpectedly (network drop, process crash, tab close), the driver **automatically releases the lease and issues `RESTORE_STANDBY`** (when a transport is active) so physical Button Boxes never remain stuck locked, dimmed, or blacked out after a game crashes.

---

## 4. Data Models

### 4.1. `RgbColor`

```json
{ "r": 0, "g": 128, "b": 255 }
```

- `r`, `g`, `b`: integers `0..=255`.

### 4.2. `AnimationMode` (1:1 Firmware `0..10` Mapping)

Defined verbatim from `enum ButtonAnimMode` in `firmware-receiver/include/main.h` and `parseAnimMode()` / `getAnimName()` in `firmware-receiver/src/device_registry.cpp`:

| JSON `AnimationMode` | Firmware Enum Index | Firmware ASCII Token | Description |
| :--- | :---: | :--- | :--- |
| `"breathing"` | `0` | `BREATHING` | Smooth sinusoidal brightness wave (`beatsin8`). Default idle animation. |
| `"still"` | `1` | `STILL` | Constant solid RGB fill. |
| `"circle"` | `2` | `CIRCLE` | 6-LED orbital comet (`anim_param` scales step tempo). |
| `"rainbow"` | `3` | `RAINBOW` | Rotating HSV spectrum across 32 LEDs (`anim_param` scales speed). |
| `"sparkle"` | `4` | `SPARKLE` | Dimmed base RGB with random white twinkles. |
| `"pulse"` | `5` | `PULSE` | Double heartbeat pulse (`anim_param` scales period). |
| `"progress"` | `6` | `PROGRESS` | Sub-pixel progress bar mapping `anim_param` (`0..255`) to `0..32` LEDs. |
| `"quadrants"` | `7` | `QUADRANTS` | Four 8-LED quadrants lit by 4-bit mask `anim_param & 0x0F` (defaults to `0x0F` when `0`). |
| `"strobe"` | `8` | `STROBE` | 35% duty-cycle strobe (`anim_param` scales period). |
| `"chase_dual"` | `9` | `CHASE_DUAL` | Dual opposite 5-LED comets (`anim_param` scales step tempo). |
| `"confetti"` | `10` | `CONFETTI` | Fading multi-color HSV confetti. |

### 4.3. `BoxStatus`

Maps Hub ASCII `BOX_ID:<id>:STATUS:<...>` tokens from `firmware-receiver/src/device_registry.cpp`:

| JSON `BoxStatus` | Firmware Status Token | Meaning |
| :--- | :--- | :--- |
| `"idle"` | `IDLE` | Online, unlocked, ready for player press. |
| `"pressed"` | `PRESSED` | Button pressed while unlocked. |
| `"locked"` | `LOCKED` | Button locked (Hard Red Lock or Custom-RGB Lock); presses rejected. |
| `"unregistered"` | `UNREGISTERED` | Removed from Hub NVS registry (`UNREGISTER` / `RESET_ALL`). |

### 4.4. `DeviceState`

```json
{
  "box_id": 1,
  "online": true,
  "status": "idle",
  "locked": false,
  "color": { "r": 0, "g": 128, "b": 255 },
  "animation": "breathing",
  "brightness": 200,
  "anim_param": 0,
  "fw_version": "2.0",
  "last_seen_ms": 1734000123000
}
```

- `box_id`: integer `1..=10` (`1..MAX_DEVICES`).
- `online`: `boolean` (`true` while active in current driver session; resets on disconnect/reset).
- `status`: `BoxStatus`.
- `locked`: `boolean`.
- `color`: `RgbColor` (defaults to Hub slot default `0, 128, 255` until updated).
- `animation`: `AnimationMode` (defaults to `"breathing"`).
- `brightness`: integer `1..=255` (`DEFAULT_BOX_BRIGHTNESS = 200` in `device_registry.cpp`).
- `anim_param`: integer `0..=255` (default `0`).
- `fw_version`: optional `string` (e.g. `"2.0"` from `BOX_ID:<id>:FW:2.0`; `null`/omitted for legacy v1 boxes or before first v2 announce).
- `last_seen_ms`: Unix epoch milliseconds of the last received telemetry line for this box.

### 4.5. `TransportStatus`

```json
{
  "state": "connected",
  "kind": "serial",
  "target": "/dev/cu.usbserial-0001",
  "display_name": "CP2102 USB to UART Bridge",
  "reconnect_attempt": 0,
  "last_rx_ms": 1734000123000,
  "error": null
}
```

- `state`: `"disconnected" | "connecting" | "connected" | "reconnecting" | "test_mode"`.
- `kind`: `"none" | "serial" | "ble" | "test_mode"`.
- `target`: optional port path (`/dev/cu.usbserial-*`, `COM3`), BLE peripheral ID, or `"virtual-4"` in Test Mode.
- `display_name`: optional human-readable port/device label.
- `reconnect_attempt`: integer `>= 0`.
- `last_rx_ms`: optional Unix epoch milliseconds of last Hub line (including `3000 ms` heartbeat).
- `error`: optional last transport error message.
- `hub_fw_version`: optional Receiver Hub firmware string (e.g. `"3.0"`).
- `hub_radio`: optional `HubRadioInfo` (`{ channel: 1..11, mac: string, pairing_open: bool }`) reported by Receiver Hub `v3.0` or Virtual Test Mode.

### 4.6. `DeviceKind` & Multi-Device State Extensions

`DeviceState` includes:
- `kind`: `"button_box" | "toy_bomb" | "quest_box" | "illumination" | "unknown"` (defaults to `"button_box"`).
- `capabilities`: `u16` capability bitmask mirrored from `quest_wire.h`.
- `bomb`: optional `ToyBombState` (`state`, `duration_sec`, `remaining_sec`, `wire_real_intact`, `wire_fake_intact`).
- `quest_box`: optional `QuestBoxState` (`locks_energized_mask`, `locks_cooldown_mask`, `sequence_running`, `motor_pos`, `motor_calibrated`, `motor_homing`, `motor_moving`, `limit_switch`, `rfid_auto_unlock`, `led_mode`, `led_color`, `card_count`, `last_rfid`).

Device IDs (`box_id`) span `1..=20` across ESP-NOW `v2` devices (while legacy phone slots remain capped at `1..=10`).

### 4.7. `ControllerInfo`

```json
{
  "client_id": "client-7f2a",
  "client_name": "QuizMaster",
  "claimed_at_ms": 1734000100000
}
```

### 4.7. `StateSnapshot`

```json
{
  "protocol_version": 1,
  "driver_version": "0.1.0",
  "transport": {
    "state": "connected",
    "kind": "serial",
    "target": "/dev/cu.usbserial-0001",
    "display_name": "CP2102 USB to UART Bridge",
    "reconnect_attempt": 0,
    "last_rx_ms": 1734000123000,
    "error": null
  },
  "controller": {
    "client_id": "client-7f2a",
    "client_name": "QuizMaster",
    "claimed_at_ms": 1734000100000
  },
  "test_mode": false,
  "paused": false,
  "probing_box_id": null,
  "devices": []
}
```

---

## 5. Client → Driver Command Catalog

### 5.1. Session, Lease & State Commands

| JSON `type` | Payload Fields | Lease? | Driver Behaviour |
| :--- | :--- | :---: | :--- |
| `hello` | `client_name: string`, `protocol_version: number` (`1`), `token?: string`, `subscribe_raw?: bool` (default `false`) | No | Registers client metadata, validates `protocol_version == 1` and optional `token` (mandatory for pending non-loopback sockets), replies `ack` with `{ client_id, state: StateSnapshot }`. |
| `ping` | *(none)* | No | Replies `ack` with `{ pong: true, server_ts_ms }`. |
| `get_state` | *(none)* | No | Replies `ack` with full `StateSnapshot`. |
| `claim_control` | `force?: bool` (default `false`) | — | Claims Active Controller lease (see [§3](#3-active-controller-lease-state-machine)). Replies `ack` with `ControllerInfo`. |
| `release_control` | `restore_standby?: bool` (default `true`) | Holder only | Releases Active Controller lease; if `restore_standby` is `true` and transport is connected, executes `RESTORE_STANDBY` first. |

### 5.2. Hardware Commands (1:1 Receiver Hub v2 Wire Mapping)

Every hardware command below requires an active transport (`not_connected` otherwise) and either holds or auto-claims the Active Controller lease (`control_held_by_another` if held by another client). Parameter ranges are validated against `firmware-receiver/src/serial_protocol.cpp` (`box_id` in `1..=10`; `r/g/b` in `0..=255`; `brightness` in `1..=255`; `param` in `0..=255`; `minutes` in `0..=255`).

| JSON `type` | JSON Payload Fields | Receiver Hub v2 Wire Format (`serial_protocol.cpp`) | Firmware Semantics & Notes |
| :--- | :--- | :--- | :--- |
| `config_box` | `box_id: 1..10`, `color: RgbColor`, `animation: AnimationMode`, `locked?: bool` | `CONFIG_BOX:<box_id>:<r>,<g>,<b>:<ANIM>[:<0\|1>]` | Calls `ensureDeviceSlot`, sets both `standby_*` and live RGB/anim, optional lock (`1`/`0`), saves NVS, sends to box if active. |
| `config_all` | `color: RgbColor`, `animation: AnimationMode`, `locked?: bool` | `CONFIG_ALL:<r>,<g>,<b>:<ANIM>[:<0\|1>]` | Updates all active boxes (`standby_*` + live + optional lock), saves NVS. |
| `set_color` | `box_id: 1..10`, `color: RgbColor`, `animation?: AnimationMode` | `SET_COLOR:<box_id>:<r>,<g>,<b>[:<ANIM>]` | Transient live RGB (and optional anim) without altering NVS `standby_*`. If box is locked, enables Custom-RGB Lock (`soft_locked = true`). |
| `set_animation` | `box_id: 1..10`, `animation: AnimationMode` | `SET_ANIM:<box_id>:<ANIM>` | Updates `standby_anim` + `anim_mode` and saves NVS (`findDeviceIndex`). |
| `set_animation_all` | `animation: AnimationMode` | `SET_ANIM_ALL:<ANIM>` | Updates `standby_anim` + `anim_mode` on all active boxes and saves NVS. |
| `set_brightness` | `brightness: 1..255`, `box_id?: 1..10` | `SET_BRIGHTNESS:<val>` or `SET_BRIGHTNESS:<box_id>:<val>` | Updates global brightness (`1..255`), saves `brt_<id>` in NVS, pushes config. |
| `set_param` | `param: 0..255`, `box_id?: 1..10` | `SET_PARAM:<box_id>:<val>` or `SET_PARAM_ALL:<val>` | Sets transient `anim_param` (`0..255`) for `progress`, `quadrants` mask, or animation speed (no NVS write). |
| `flash` | `box_id: 1..10`, `color: RgbColor`, `duration_ms?: 10..2550` (`500`), `repeats?: 1..10` (`1`) | `FLASH:<box_id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]` | Non-destructive `CMD_FLASH` burst (`dur10 = clamp(dur_ms / 10, 1, 255)`). Note: Hub emits **no** ASCII reply line for `FLASH`. |
| `lock` | `box_id: 1..10` | `LOCK:<box_id>` | Hard Red Lock (`locked = true, soft_locked = false`, solid red `255,0,0` on hardware) + saves NVS. |
| `lock_all` | *(none)* | `LOCK_ALL` | Hard Red Lock on all active boxes + saves NVS. |
| `lock_others` | `except_id: 1..10` | `LOCK_OTHERS:<except_id>` | Hard Red Lock on all active boxes except `except_id` + saves NVS. |
| `unlock` | `box_id: 1..10` | `UNLOCK:<box_id>` | Unlocks target box (`findDeviceIndex`) and saves NVS. |
| `unlock_all` | *(none)* | `UNLOCK_ALL` | Unlocks all active boxes and saves NVS. |
| `pause_all` | *(none)* | `PAUSE_ALL` | Snapshots `backupStates[]` in RAM; Custom-RGB locks all active boxes in calm amber `(60, 45, 10)` `STILL`. |
| `resume_all` | *(none)* | `RESUME_ALL` | Restores `backupStates[]` if paused (or unlocks all if not paused). |
| `stage_ready` | `color?: RgbColor` (`255,0,0`) | `STAGE_READY[:<r>,<g>,<b>]` | Transient RAM update: unlocks all active boxes in `PULSE` with `(r,g,b)` (default `255,0,0`). |
| `stage_go` | `color?: RgbColor` (`0,255,0`) | `STAGE_GO[:<r>,<g>,<b>]` | Transient RAM update: unlocks all active boxes in `CIRCLE` with `(r,g,b)` (default `0,255,0`). |
| `restore_standby` | *(none)* | `RESTORE_STANDBY` | Clears pause/probe flags, copies NVS `standby_*` back to live state, sets `anim_param = 0`, unlocks all active boxes. |
| `highlight_winner` | `box_id: 1..10`, `color?: RgbColor` (`0,255,0`) | `HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]` | Unlocks winner in `PULSE` (default `0,255,0`); Custom-RGB locks all others in dim red `(50, 0, 0)` `STILL`. |
| `solo_active` | `box_id: 1..10`, `color: RgbColor`, `animation: AnimationMode` | `SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<ANIM>` | Unlocks `box_id` with `(color, animation)`; Custom-RGB locks and blacks out `(0, 0, 0)` `STILL` all others. |
| `probe` | `box_id: 1..10` | `PROBE:<box_id>` | Snapshots `backupStates[]`; unlocks `box_id` in white `(255, 255, 255)` `CIRCLE` and blacks out/locks others. |
| `unprobe` | *(none)* | `UNPROBE` | Restores `backupStates[]` if probing (no-op in firmware if not probing). |
| `sleep` | `box_id?: 1..10` | `SLEEP:<box_id>` or `SLEEP_ALL` | Sends `CMD_SLEEP` (`7`) to one active box (`box_id` given) or all active boxes (`box_id` omitted). |
| `set_sleep_timeout` | `minutes: 0..255`, `box_id?: 1..10` | `SET_SLEEP_TIMEOUT:<min>` or `SET_SLEEP_TIMEOUT:<box_id>:<min>` | Sends `CMD_SET_SLEEP` (`8`) (`0` = inactivity sleep disabled, `1..255` minutes). |
| `enter_ota` | `box_id: 1..10` | `ENTER_OTA:<box_id>` | Sends `CMD_ENTER_OTA` (`9`) to transition an active v2 box into SoftAP OTA mode (`QuestHub-Box-<id\|MAC>`). |
| `list_devices` | *(none)* | `LIST_DEVICES` | Queries active Hub registry (`STATUS`, `COLOR`, `ANIM` lines per active box) and refreshes driver `DeviceState` cache. |
| `unregister` | `box_id: 1..10` | `UNREGISTER:<box_id>` | Marks box inactive, deletes ESP-NOW peer, and removes all NVS keys for `box_id`. |
| `reset_all` | *(none)* | `RESET_ALL` | Clears all ESP-NOW peers and NVS `"receiver-hub"` keys; emits `device_unregistered` for active boxes. *(Firmware also accepts alias `CLEAR_DEVICES`.)* |

#### Wire-Mapping Notes Verified Against `firmware-receiver/src/serial_protocol.cpp`

- **`CMD_LINE_MAX_LEN = 128`:** Both USB Serial (`handleSerialInput`) and BLE NUS (`MyRxCallbacks::onWrite`) discard any line exceeding `127` bytes before `\n`. Every structured command above fits well below `128` bytes (longest `CONFIG_BOX:10:255,255,255:CHASE_DUAL:1` is `40` bytes).
- **Slot Creation vs Existing Lookup:** In firmware, `CONFIG_BOX`, `SET_COLOR`, `LOCK`, `SET_BRIGHTNESS:<id>:<val>`, `SET_PARAM:<id>:<val>`, and `SET_SLEEP_TIMEOUT:<id>:<min>` call `ensureDeviceSlot(box_id)` (pre-allocating inactive slots), whereas `SET_ANIM`, `UNLOCK`, `SLEEP:<id>`, `ENTER_OTA:<id>`, `FLASH:<id>`, and `UNREGISTER:<id>` call `findDeviceIndex(box_id)`.
- **`FLASH` Has No Telemetry Reply:** `serial_protocol.cpp` sends `CMD_FLASH` over ESP-NOW without emitting a `BOX_ID:` or `SYSTEM_MSG:` line. The driver acknowledges `flash` immediately after writing the command to the transport.
- **`PAUSE_ALL` LED State:** Firmware emits `BOX_ID:<id>:STATUS:LOCKED` and `SYSTEM_MSG:PAUSE_ALL_ACTIVE` without `COLOR`/`ANIM` lines; the driver sets `paused: true` and updates cached `DeviceState` for active boxes to `locked: true, status: "locked", color: {60,45,10}, animation: "still"` so `/state` stays accurate.

### 5.3. Debug Escape Hatch & Test Mode Helper

| JSON `type` | Payload Fields | Rules & Behaviour |
| :--- | :--- | :--- |
| `raw_command` | `line: string` | Requires active transport and Active Controller lease. Strips optional single trailing `\n`; rejects embedded `\r`, `\n`, or NUL bytes (`invalid_params`); rejects lines `> 127` bytes (`payload_too_large`). Writes `<line>\n` to the transport (or virtual simulator) and logs the command in the driver **Console** view. |
| `emulate_event` | `box_id: 1..20`, `event: "pressed" \| "released" \| "long_press"` | Injects simulated press/release/long-press for virtual buttons in Test Mode or active boxes on a connected Receiver Hub. |

### 5.4. Hub v3.0 Radio & Multi-Device System Commands

| JSON `type` | Payload Fields | Receiver Hub v3.0 Wire Format | Behaviour |
| :--- | :--- | :--- | :--- |
| `hub_info` | *(none)* | `HUB_INFO` | Queries Receiver Hub FW version, active channel, factory MAC, and pairing flag. |
| `set_channel` | `channel: 1..11` | `SET_CHANNEL:<ch>` | Migrates Receiver Hub and paired `v2` devices to Wi-Fi channel `1..11`. |
| `scan_channel` | *(none)* | `SCAN_CHANNEL` | Scans Wi-Fi channels `1..11` and migrates Hub to the cleanest channel. |
| `set_pairing_mode` | `open: bool` | `PAIR_MODE:<ON\|OFF>` | Opens or locks new-device pairing on the Receiver Hub. |
| `identify_device` | `box_id: 1..20` | `QL_SYS:<id>:IDENTIFY` | Triggers the identify flash/beep indicator on any `v2` device. |
| `unpair_device` | `box_id: 1..20` | `QL_SYS:<id>:UNPAIR` | Unpairs a `v2` device so it re-enters dynamic channel-hopping discovery. |

### 5.5. ToyBomb Commands & Virtual Emulation

| JSON `type` | Payload Fields | Behaviour |
| :--- | :--- | :--- |
| `bomb_set_time` | `box_id: 1..20`, `duration_sec: u16` | Sets countdown duration in seconds (persisted in device NVS). |
| `bomb_start` | `box_id: 1..20` | Arms and starts (or resumes) ToyBomb countdown. |
| `bomb_stop` | `box_id: 1..20` | Pauses ToyBomb countdown. |
| `bomb_reset` | `box_id: 1..20` | Resets ToyBomb to `start` state and restores wires. |
| `bomb_get_status` | `box_id: 1..20` | Requests live `ToyBombState`. |
| `emulate_bomb_wire_cut` | `box_id: 1..20`, `wire: "real" \| "fake"` | **Test Mode only:** cuts the real defuse wire (`disarmed`) or fake trap wire (`exploded`). |

### 5.6. QuestBox Commands & Virtual Emulation

| JSON `type` | Payload Fields | Behaviour |
| :--- | :--- | :--- |
| `quest_box_get_status` | `box_id: 1..20` | Requests live `QuestBoxState`. |
| `quest_box_unlock_pulse` | `box_id: 1..20`, `mask: u8`, `duration_ms?: u16` | Pulses solenoid lock channels matching `mask` (bit 0 = lock 1..bit 7 = lock 8; clamped `<= 800 ms` on firmware). |
| `quest_box_unlock_sequence` | `box_id: 1..20`, `mask?: u8`, `pulse_ms?: u16`, `interval_ms?: u16` | Runs safe sequential unlock across channels in `mask` (default `0xFF`). |
| `quest_box_lock_all` | `box_id: 1..20` | Immediately de-energizes all 8 lock channels. |
| `quest_box_motor_home` | `box_id: 1..20` | Homes the stepper lift to the bottom limit switch. |
| `quest_box_motor_move` | `box_id: 1..20`, `steps: i32` | Relative stepper lift move. |
| `quest_box_motor_move_to` | `box_id: 1..20`, `position: i32` | Absolute stepper lift move (`200..=21200`). |
| `quest_box_motor_stop` | `box_id: 1..20` | Emergency-stops stepper motion. |
| `quest_box_set_led` | `box_id: 1..20`, `mode: QuestBoxLedMode`, `color?: RgbColor`, `duration_ms?: u16` | Controls NeoPixel ring mode (`breathe`, `unlocked`, `denied`, `moving`, `calibrating`, `solid`). |
| `quest_box_rfid_set_auto_unlock` | `box_id: 1..20`, `enabled: bool` | Toggles local automatic lock unlock on authorized RFID scan. |
| `quest_box_rfid_upsert_card` | `box_id: 1..20`, `uid: string`, `label: string`, `lock_mask: u8` | Adds or updates an authorized RFID card on QuestBox. |
| `quest_box_rfid_delete_card` | `box_id: 1..20`, `uid: string` | Removes an authorized RFID card by UID. |
| `quest_box_rfid_reset_cards` | `box_id: 1..20` | Resets authorized RFID cards to defaults. |
| `emulate_quest_box_rfid` | `box_id: 1..20`, `uid: string`, `label?: string`, `authorized?: bool`, `lock_mask?: u8` | **Test Mode only:** simulates scanning an RFID tag on a virtual QuestBox. |

*(Additional events emitted by `quest_link` v2 devices: `bomb_event { box_id, event, state }` and `quest_box_rfid_scanned { box_id, scan }`.)*

---

## 6. Driver → Client Event Catalog

The driver parses every incoming ASCII line from `firmware-receiver/src/device_registry.cpp` and `serial_protocol.cpp` (or Virtual Test Mode simulator), updates its internal `StateSnapshot`, and broadcasts typed JSON events to all authenticated clients.

| JSON Event `type` | Triggering Hub v2 Telemetry (`device_registry.cpp` / `serial_protocol.cpp`) | JSON Payload Fields |
| :--- | :--- | :--- |
| `state_snapshot` | Emitted on explicit sync or full transport state transition | Full `StateSnapshot` fields (`protocol_version`, `driver_version`, `transport`, `controller`, `test_mode`, `paused`, `probing_box_id`, `devices`). |
| `button_pressed` | `BOX_ID:<id>:STATUS:PRESSED` | `box_id: number` |
| `button_locked_attempt` | Unsolicited `BOX_ID:<id>:STATUS:LOCKED` while box is already `locked == true` (Hub `BTN_STATUS_LOCKED_ATTEMPT`), or virtual locked-box click | `box_id: number` |
| `button_released` | `BOX_ID:<id>:EVENT:RELEASED` (`BTN_STATUS_RELEASED`) | `box_id: number` |
| `button_long_press` | `BOX_ID:<id>:EVENT:LONG_PRESS` (`BTN_STATUS_LONG_PRESS`) | `box_id: number` |
| `device_connected` | `BOX_ID:<id>:CONNECTED` or `SYSTEM_MSG:[NEW DEVICE] Box ID:<id> \| ...` | `device: DeviceState`, `is_new: bool` |
| `device_updated` | `BOX_ID:<id>:STATUS:<IDLE\|LOCKED>` (command/list/announce state), `BOX_ID:<id>:COLOR:<r>,<g>,<b>`, `BOX_ID:<id>:ANIM:<NAME>`, `BOX_ID:<id>:FW:<maj>.<min>`, plus `SYSTEM_MSG:BRIGHTNESS*` / `PARAM*` updates | `device: DeviceState` |
| `device_unregistered` | `BOX_ID:<id>:STATUS:UNREGISTERED` | `box_id: number` |
| `transport_changed` | Transport connect, disconnect, reconnect attempt, or Test Mode toggle | `transport: TransportStatus` |
| `control_changed` | `claim_control`, implicit auto-claim, `release_control`, or controller disconnect | `controller: ControllerInfo \| null`, `reason: "claimed" \| "auto_claimed" \| "forced" \| "released" \| "disconnected"` |
| `control_revoked` | Unicast **only** to displaced Active Controller on `claim_control(force=true)` | `new_controller: ControllerInfo` |
| `system_message` | `SYSTEM_MSG:<text>` (excluding 3 s keepalive heartbeat noise unless surfaced as transport health) | `message: string`, `severity: "info" \| "warning" \| "error"` |
| `raw_rx` | **Opt-in only** (`hello.subscribe_raw: true`): every non-empty ASCII line from Hub or virtual simulator | `line: string` |

### Disambiguating `BOX_ID:<id>:STATUS:LOCKED`

In `firmware-receiver/src/device_registry.cpp:580-585`, both locking a box (`LOCK:<id>`, `LOCK_ALL`, `LOCK_OTHERS:<id>`, `PAUSE_ALL`, `CONFIG_BOX` with lock) and pressing an already-locked box (`BTN_STATUS_LOCKED_ATTEMPT`) emit `BOX_ID:<id>:STATUS:LOCKED`. The driver tracks pending lock commands and `DeviceState.locked`:

- When `BOX_ID:<id>:STATUS:LOCKED` transitions `locked: false -> true` or arrives inside a `LIST_DEVICES` / `CONFIG_*` / `HIGHLIGHT_WINNER` / `SOLO_ACTIVE` / `PROBE` / `PAUSE_ALL` / `CONNECTED` sequence, it emits `device_updated`.
- When `DeviceState.locked` is already `true` and an unsolicited `BOX_ID:<id>:STATUS:LOCKED` arrives outside those bursts, the driver emits `button_locked_attempt`.

---

## 7. End-to-End Example Flow: Buzzer Duel Round

```mermaid
sequenceDiagram
    participant App as "External Game App (WS)"
    participant Driver as "Quest Driver Core (:4777)"
    participant Hub as "Receiver Hub (ESP32)"

    App->>Driver: "hello { client_name: 'BuzzerApp', protocol_version: 1 }"
    Driver-->>App: "ack { client_id, state: StateSnapshot }"
    App->>Driver: "claim_control { req_id: 'c1' }"
    Driver-->>App: "ack { req_id: 'c1' } + control_changed"
    App->>Driver: "stage_ready { req_id: 'r1' }"
    Driver->>Hub: "STAGE_READY:255,0,0\n"
    Hub-->>Driver: "BOX_ID:1..2:STATUS:IDLE / COLOR / ANIM:PULSE + SYSTEM_MSG:STAGE_READY_ACTIVE"
    Driver-->>App: "ack { req_id: 'r1' } + device_updated"
    Note over Hub: "Player 1 presses physical button #1"
    Hub-->>Driver: "BOX_ID:1:STATUS:PRESSED"
    Driver-->>App: "button_pressed { box_id: 1 }"
    App->>Driver: "highlight_winner { req_id: 'w1', box_id: 1 }"
    Driver->>Hub: "HIGHLIGHT_WINNER:1:0,255,0\n"
    Hub-->>Driver: "BOX_ID:1..2:... + SYSTEM_MSG:WINNER_HIGHLIGHTED:1"
    Driver-->>App: "ack { req_id: 'w1' } + device_updated"
    Note over App: "Game app closes WebSocket unexpectedly"
    Driver->>Hub: "RESTORE_STANDBY\n"
    Driver-->>App: "(other observers receive control_changed(null) + device_updated)"
```

### Concrete JSON Transcript

1. **Client connects to `ws://127.0.0.1:4777/ws` and sends `hello`:**
   ```json
   { "type": "hello", "req_id": "1", "client_name": "BuzzerApp", "protocol_version": 1 }
   ```
   Driver replies:
   ```json
   {
     "type": "ack",
     "req_id": "1",
     "command": "hello",
     "ts_ms": 1734000100000,
     "data": {
       "client_id": "client-1a2b",
       "state": {
         "protocol_version": 1,
         "driver_version": "0.1.0",
         "transport": { "state": "connected", "kind": "serial", "target": "/dev/cu.usbserial-0001", "display_name": "USB Serial", "reconnect_attempt": 0, "last_rx_ms": 1734000099500, "error": null },
         "controller": null,
         "test_mode": false,
         "paused": false,
         "probing_box_id": null,
         "devices": [
           { "box_id": 1, "online": true, "status": "idle", "locked": false, "color": { "r": 0, "g": 128, "b": 255 }, "animation": "breathing", "brightness": 200, "anim_param": 0, "fw_version": "2.0", "last_seen_ms": 1734000099000 },
           { "box_id": 2, "online": true, "status": "idle", "locked": false, "color": { "r": 0, "g": 128, "b": 255 }, "animation": "breathing", "brightness": 200, "anim_param": 0, "fw_version": "2.0", "last_seen_ms": 1734000099000 }
         ]
       }
     }
   }
   ```

2. **Client claims control (`claim_control`):**
   ```json
   { "type": "claim_control", "req_id": "2" }
   ```
   Driver broadcasts `control_changed` and sends `ack`:
   ```json
   { "type": "control_changed", "ts_ms": 1734000100100, "controller": { "client_id": "client-1a2b", "client_name": "BuzzerApp", "claimed_at_ms": 1734000100100 }, "reason": "claimed" }
   { "type": "ack", "req_id": "2", "command": "claim_control", "ts_ms": 1734000100100, "data": { "client_id": "client-1a2b", "client_name": "BuzzerApp", "claimed_at_ms": 1734000100100 } }
   ```

3. **Client arms the round (`stage_ready`):**
   ```json
   { "type": "stage_ready", "req_id": "3" }
   ```
   Driver writes `STAGE_READY:255,0,0\n` to Hub and replies:
   ```json
   { "type": "ack", "req_id": "3", "command": "stage_ready", "ts_ms": 1734000101000 }
   ```

4. **Player 1 buzzes in (`BOX_ID:1:STATUS:PRESSED` from Hub):**
   ```json
   { "type": "button_pressed", "ts_ms": 1734000102450, "box_id": 1 }
   ```

5. **Client highlights the winner and locks Box #2 (`highlight_winner`):**
   ```json
   { "type": "highlight_winner", "req_id": "4", "box_id": 1 }
   ```
   Driver writes `HIGHLIGHT_WINNER:1:0,255,0\n` to Hub, replies `ack`, and emits `device_updated` for Box #1 (unlocked green `pulse`) and Box #2 (locked dim-red `still`).

6. **Client disconnects unexpectedly:**
   Driver detects WebSocket EOF on the Active Controller socket, automatically sends `RESTORE_STANDBY\n` to the Hub so both boxes return to their unlocked NVS standby colors, and broadcasts `control_changed` with `"controller": null, "reason": "disconnected"` to any remaining observers.

---

## 8. AI-Agent Discovery & MCP Interface

To ensure external coding agents and IDE harnesses can integrate with Quest Hub hardware without guessing message shapes or conflicting with an active game app, the driver exposes self-documenting HTTP endpoints and a built-in Model Context Protocol (MCP) interface.

### 8.1. Self-Documenting HTTP Endpoints (`GET /schema`, `GET /llms.txt`)

- **`GET /schema` (`200 OK`, `application/schema+json`):**
  - **Unauthenticated** read-only JSON Schema (**draft 2020-12**) generated directly at compile/startup time from `quest-driver-protocol` Rust types using `schemars`.
  - Covers `ClientMessage`, `ServerMessage`, `DeviceState`, `AnimationMode`, `BoxStatus`, `TransportStatus`, `ControllerInfo`, `StateSnapshot`, and `ErrorCode` so documentation and client codegen never drift from the runtime parser.
- **`GET /llms.txt` (`200 OK`, `text/markdown; charset=utf-8`):**
  - **Unauthenticated** read-only, token-efficient Markdown summary tailored for LLM context windows.
  - Includes the active `protocol_version`, bound HTTP/WS endpoints, Active Controller lease lifecycle rules, compact client command and server event tables, and minimal copy-paste client snippets for **JS/TS (browser WebSocket)**, **Python (`websockets`)**, and **Rust (`tokio-tungstenite`)**.

### 8.2. Lightweight MCP Server (`POST /mcp` + Stdio Bridge)

- **Transports:**
  - **Streamable HTTP (`POST /mcp`):** Served directly by the Axum server inside `quest-driver-core` on **loopback only (`127.0.0.1:<port>/mcp`)** by default for safety (never exposed over unauthenticated LAN).
  - **Stdio Bridge (`quest-driver-app --mcp` / `quest-driver-mcp`):** Thin CLI mode that reads JSON-RPC requests from `stdin` and proxies them to the already-running driver's `http://127.0.0.1:<port>/mcp` endpoint, allowing desktop IDEs and CLI agent harnesses to attach cleanly without competing for the USB Serial port or BLE peripheral.
- **MCP Resources:**

  | Resource URI | MIME Type | Source / Contents |
  | :--- | :--- | :--- |
  | `questhub://protocol/llms.txt` | `text/markdown` | Identical to `GET /llms.txt` agent-optimized protocol reference. |
  | `questhub://protocol/schema.json` | `application/schema+json` | Identical to `GET /schema` draft 2020-12 JSON Schema. |
  | `questhub://state` | `application/json` | Live `StateSnapshot` JSON (`GET /state` equivalent). |

- **MCP Tools:**

  | Tool Name | Arguments | Purpose |
  | :--- | :--- | :--- |
  | `get_driver_status` | *(none)* | Returns transport connectivity, port/BLE target, Test Mode status, Active Controller info, and server bind address. |
  | `list_devices` | *(none)* | Returns the current `devices: DeviceState[]` inventory (and optionally queries `LIST_DEVICES` when hardware is connected). |
  | `set_test_mode` | `enabled: bool`, `box_count?: 1..10` | Enables or disables Virtual Test Mode (`box_count` defaults to `4`) for hardware-free E2E testing. |
  | `emulate_button_event` | `box_id: 1..10`, `event: "pressed" \| "released" \| "long_press"` | Triggers a simulated button input in Virtual Test Mode so agents can verify external game reactions end-to-end. |
  | `send_hardware_command` | `command: ClientMessage`, `force_control?: bool` | Dispatches any typed `v1` hardware command (claiming or optionally forcing control if `force_control: true`) for interactive verification or choreography testing. |
  | `restore_standby` | *(none)* | Resets all active boxes (physical or virtual) back to unlocked standby state via `RESTORE_STANDBY`. |

