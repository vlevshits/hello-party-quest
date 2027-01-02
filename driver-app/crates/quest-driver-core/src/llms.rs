use quest_driver_protocol::PROTOCOL_VERSION;

/// Renders the concise, agent-optimized protocol reference served at `GET /llms.txt`
/// and MCP resource `questhub://protocol/llms.txt`.
pub fn render_llms_txt(port: u16, lan_enabled: bool) -> String {
    let lan_note = if lan_enabled {
        format!("LAN: `ws://<lan-ip>:{port}/ws?token=<PIN>` (non-loopback requires 6-digit PIN)")
    } else {
        "LAN: disabled (loopback only)".to_string()
    };

    format!(
        r#"# Quest Hub Hardware Driver (`v{PROTOCOL_VERSION}`)

## Endpoints, Auth, CORS & LAN Discovery
- WebSocket (UTF-8 JSON text frames, max `64 KiB`; binary frames return `unsupported_command`):
  - Local: `ws://127.0.0.1:{port}/ws` | {lan_note}
- Health probe (unauthenticated): `GET http://127.0.0.1:{port}/health` -> `HealthResponse` (`auth_required` indicates if LAN PIN is enforced for the caller)
- Live state snapshot: `GET http://127.0.0.1:{port}/state` -> `StateSnapshot`
- JSON Schema (draft 2020-12, unauthenticated): `GET http://127.0.0.1:{port}/schema`
- Protocol guide (unauthenticated): `GET http://127.0.0.1:{port}/llms.txt`
- MCP Streamable HTTP (loopback only, rejects `Origin` headers with `403`): `POST http://127.0.0.1:{port}/mcp`
- **Authentication (when LAN mode is enabled):** Loopback (`127.0.0.1` / `::1`) needs no token. Non-loopback clients must supply the 6-digit PIN from **Settings -> API & Clients**:
  - `GET /state`: send `Authorization: Bearer <PIN>` header or `?token=<PIN>` query param (`401` `{{"code":"unauthorized"}}` on failure).
  - `GET /ws`: send `?token=<PIN>` or `Authorization: Bearer <PIN>` on upgrade, **or** connect unauthenticated and send `hello` with `"token":"<PIN>"` as the first message within `5000 ms` (browser WebSocket flow; failure returns `error(unauthorized)` and closes with code `4001`).
- **Browser CORS:** `/health`, `/state`, `/schema`, `/llms.txt`, and `/ws` allow cross-origin browser access (`Access-Control-Allow-Origin: *`, methods `GET, OPTIONS`, headers `Authorization, Content-Type`).
- **LAN Discovery:** No mDNS/SSDP discovery is implemented; read the host LAN IP & port (`4777` default) from **Settings -> API & Clients** and probe `GET http://<lan-ip>:<port>/health`.

## WebSocket Handshake, `AckData` & Active Controller Lease
- **Handshake & pipelining:** Messages are handled sequentially per socket. **Always await `hello`'s `ack` before sending commands** (required on LAN pending-hello sockets, where failed auth closes the connection immediately).
- **Initial state:** `hello` delivers initial state inside `ack.data.state` (`{{"client_id": "...", "state": StateSnapshot}}`), **not** as a separate `state_snapshot` event. (`state_snapshot` broadcasts on transport connect/disconnect/reconnect or Test Mode toggles.)
- **`protocol_version` mismatch:** Any value != `{PROTOCOL_VERSION}` returns `error` with `code: "invalid_params"` (and closes immediately in LAN pending-hello mode).
- **`get_state` vs `list_devices`:** `get_state` is read-only (no lease or transport needed) and returns cached `StateSnapshot`. `list_devices` requires an active transport and lease, sends `LIST_DEVICES` to the Hub to refresh live telemetry (`device_updated` events), and returns cached `{{"devices": DeviceState[]}}`.
- **Active Controller lease:** Multiple WS clients can connect and receive all broadcast events simultaneously, but at most one holds write control:
  - Calling a hardware command while unclaimed **auto-claims** the lease (`control_changed` reason `auto_claimed`).
  - Calling `claim_control` with `"force":true` revokes any current holder (`control_revoked` sent to prior holder; `control_changed` reason `forced`).
  - Disconnecting the Active Controller automatically sends `RESTORE_STANDBY` (`control_changed` reason `disconnected`) so boxes unlock cleanly.
  - *MCP tools:* `send_hardware_command` executes as `"mcp-agent"` (auto-claims if unclaimed; requires `force_control: true` to take over an active WS lease). `emulate_button_event`, `restore_standby`, and `set_test_mode` act out-of-band without claiming or revoking a game client's lease.

### Command -> `ack.data` & Lease Matrix
| `ClientCommand` | `ack.data` shape | Transport required? | Active Controller lease rule |
| :--- | :--- | :--- | :--- |
| `hello` | `{{"client_id": string, "state": StateSnapshot}}` | No | None (registers session; validates `token` / `protocol_version`) |
| `ping` | `{{"pong": true, "server_ts_ms": u64}}` | No | None |
| `get_state` | `StateSnapshot` | No | None |
| `claim_control` | `ControllerInfo` (`client_id`, `client_name`, `claimed_at_ms`) | No | None if free or `force: true`; fails `control_held_by_another` otherwise |
| `release_control` | *omitted* (`null`) | No (runs `restore_standby` if true & connected) | Must hold lease (no-op `ack` if unclaimed) |
| `list_devices` | `{{"devices": DeviceState[]}}` | Yes | Auto-claims if free; fails `control_held_by_another` if held by another |
| `emulate_event` | *omitted* (`null`) | Yes (Test Mode or Connected Hub) | Auto-claims if free; fails `control_held_by_another` if held by another |
| All other hardware commands | *omitted* (`null`) | Yes (Physical or Test Mode) | Auto-claims if free; fails `control_held_by_another` if held by another |

## High-Level Stage & Control Command Semantics
| Command | Target & LED Effect (when `color` omitted/`null`) | Lock Transition | Persisted in NVS? |
| :--- | :--- | :--- | :--- |
| `stage_ready` | All active boxes: default `RGB(255,0,0)` red + `pulse` | Unlocks all (`locked=false`) | Transient |
| `stage_go` | All active boxes: default `RGB(0,255,0)` green + `circle` | Unlocks all (`locked=false`) | Transient |
| `highlight_winner` | Winner `box_id`: default `RGB(0,255,0)` green + `pulse`; others: `RGB(50,0,0)` dim red + `still` | Winner unlocked; others soft-locked | Transient |
| `solo_active` | Target `box_id`: given `color` + `animation`; others: `RGB(0,0,0)` off + `still` | Target unlocked; others soft-locked | Transient |
| `restore_standby` | All boxes restore saved standby color & anim (factory default `RGB(0,128,255)` + `breathing`), `anim_param=0`, clears `paused` & `probing_box_id` | Unlocks all | Resets live state to NVS standby |
| `pause_all` | Snapshots active boxes (if not already paused/probing), sets `paused=true`, all boxes `RGB(60,45,10)` amber + `still` | Soft-locks all | Transient (snapshot held in Hub RAM) |
| `resume_all` | Restores pre-pause snapshot & clears `paused` (or unlocks all preserving LEDs if not paused) | Restores snapshot locks / unlocks all | Transient (unlocks if not paused) |
| `probe` | Snapshots state (if not probing/paused), sets `probing_box_id`, target `RGB(255,255,255)` white + `circle`; others `RGB(0,0,0)` + `still` | Target unlocked; others soft-locked | Transient |
| `unprobe` | Restores pre-probe snapshot & clears `probing_box_id` (no-op if not probing) | Restores snapshot locks | Transient |

- **Hard lock vs Soft lock:** `lock`, `lock_all`, `lock_others` hard-lock boxes (persisted in Hub NVS; button presses flash solid red feedback). `highlight_winner`, `solo_active`, `pause_all`, `probe`, and `set_color` on a locked box use soft-lock so custom stage colors stay visible while input remains locked.

## `AnimationMode` (`0..=10`) & `anim_param` (`set_param`, `0..=255`)
Global rule: `RGB(0, 0, 0)` forces LEDs off regardless of animation mode. `restore_standby` resets `anim_param` to `0`.

| Mode | Idx | `anim_param` (`0..=255`) meaning |
| :--- | :--- | :--- |
| `breathing` | 0 | Ignored (smooth sine brightness wave) |
| `still` | 1 | Ignored (solid RGB ring) |
| `circle` | 2 | Rotation speed: `0` = default `32 ms/step`; `1..255` -> `stepMs = 64 - (param * 54) / 255` (`64 ms` slow -> `10 ms` fast) |
| `rainbow` | 3 | Hue cycle speed: `0` = default `20 ms/step`; `1..255` -> `stepMs = 40 - (param * 34) / 255` (`40 ms` slow -> `6 ms` fast) |
| `sparkle` | 4 | Ignored (random white/color twinkles) |
| `pulse` | 5 | Heartbeat double-beat period: `0` = default `1000 ms`; `1..255` -> `periodMs = 1000 - (param * 700) / 255` (`1000 ms` -> `300 ms`) |
| `progress` | 6 | Linear fill meter from `0` (0 LEDs) to `255` (all 32 LEDs filled with antialiased tip) |
| `quadrants` | 7 | Low 4 bits (`param & 0x0F`) select 4x8-LED quadrants (`bit 0`..`bit 3`); `0` (or low nibble `0`) defaults to `0x0F` (all 4 lit) |
| `strobe` | 8 | Strobe period (35% on-duty): `0` = default `160 ms`; `1..255` -> `periodMs = 300 - (param * 220) / 255` (`300 ms` -> `80 ms`) |
| `chase_dual` | 9 | Dual-comet speed: `0` = default `32 ms/step`; `1..255` -> `stepMs = 64 - (param * 54) / 255` (`64 ms` -> `10 ms`) |
| `confetti` | 10 | Ignored (random hue bursts & decay) |

## Nullable/Optional Parameters & ID Bounds
- **`box_id` / `except_id` bounds:** Strictly `1..=10`. Values `0` or `> 10` are always rejected with `invalid_box_id` (never used as a broadcast sentinel).
- **`box_id: null` / omitted:** Broadcasts to all active boxes in `set_brightness`, `set_param`, `sleep`, and `set_sleep_timeout`.
- **`set_brightness`:** `brightness` in `1..=255` (`0` returns `invalid_params`; default `200`, persisted to Hub NVS).
- **`flash`:** Transient non-destructive burst — box automatically restores its prior color, animation, and lock state afterward. `duration_ms`: `10..=2550` (default `500 ms`, quantized to `10 ms` steps). `repeats`: `1..=10` (default `1`; off-gap = `min(duration_ms, 150 ms)`).
- **`set_color`:** `animation: null`/omitted preserves the box's current animation; transient only (never overwrites NVS standby).
- **`config_box` / `config_all`:** `locked: null`/omitted preserves existing lock state; persists standby `color` + `animation` (and `set_animation`/`set_animation_all`) to Hub NVS.
- **`set_sleep_timeout`:** `minutes` in `0..=255` (default `10`); `0` disables automatic inactivity deep sleep.

## Button Events, Timestamps, Connectivity & Hardware Pacing
- **Physical button event ordering & thresholds:**
  - Leading edge (`< 1 ms` latency, `50 ms` debounce lockout, `150 ms` rapid-tap cooldown): emits `button_pressed` if unlocked, or `button_locked_attempt` if locked (`15 ms` driver lookahead separates real locked taps from wake `ANNOUNCE` echoes).
  - Holding continuously `>= 1000 ms` emits `button_long_press` while still held (after the initial `button_pressed` / `button_locked_attempt`).
  - Release (`30 ms` stable HIGH) emits `button_released` whenever the leading edge fired (for both unlocked and locked presses).
  - When sent directly via WebSocket or MCP, `emulate_event` / `emulate_button_event` injects a single event (`pressed` emits `button_pressed` or `button_locked_attempt` depending on lock state); holding a button dome in the Driver UI emits `button_pressed`, `button_long_press` at `1000 ms`, and `button_released` on release.
- **`DeviceState.status` vs `locked` vs `online`:** `online` reflects Hub presence (`true` unless silent `> 12 s` or disconnected). `locked` is the authoritative lock boolean. `status` is `"idle" | "pressed" | "locked" | "unregistered"` (`pressed` while held, then returns to `locked` or `idle`).
- **Clock domain & reaction times:** All `*_ms` fields (`ts_ms`, `last_seen_ms`, `claimed_at_ms`, `server_ts_ms`, `transport.last_rx_ms`) are **Unix epoch milliseconds** from the driver host clock. Compute reaction time directly via `button_pressed.ts_ms - stage_go_ack.ts_ms`, or synchronize client clocks with `ping.server_ts_ms`.
- **Transport drops & offline box detection:** Hardware commands are **never queued** across transport drops (when `disconnected` or `reconnecting`, writes immediately return `not_connected`). Transport loss clears cached devices and broadcasts `transport_changed` + `state_snapshot`; auto-reconnect retries with backoff. Individual boxes silent for `> 12 s` emit `device_updated` with `online: false` (and `device_connected` with `online: true` on wake/reconnect).
- **Hardware Pacing / Rate Limits:** Receiver Hub BLE NUS paces TX notifications at `4 ms` with a `16`-line RX queue and `127`-byte max ASCII line length; ESP-NOW shares a 32-entry RX queue. Prefer batch stage/all commands (`stage_ready`, `stage_go`, `highlight_winner`, `config_all`, `set_animation_all`, `set_param` with `box_id: null`), and cap sustained per-box LED updates at `<= 15-20 cmd/s` over BLE (`<= 30-50 cmd/s` over USB Serial), avoiding bursts of `> 10` per-box commands in a single tick.

## Admin, Destructive & Test-Only Commands
- **Admin / Destructive / Advanced commands (avoid in normal game loops):**
  - `enter_ota` (`box_id`): reboots box into Wi-Fi SoftAP OTA mode (drops it from ESP-NOW).
  - `enter_hub_ota`: reboots Receiver Hub into Wi-Fi SoftAP OTA mode (tears down active USB/BLE transport).
  - `unregister` (`box_id`): deletes box from Receiver Hub NVS pairing table (`device_unregistered`).
  - `reset_all`: wipes **all** paired boxes and Hub NVS storage (`RESET_ALL`).
  - `raw_command` (`line`): escape hatch sending an arbitrary Hub v2 ASCII command (`<= 127 B`, no CR/LF/NUL); prefer typed commands so driver state stays in sync.
- **Virtual Test Mode & Event Emulation:** Enable/disable Test Mode (`1..=10` simulated boxes) via the Driver UI or MCP `set_test_mode`. `emulate_event` (WebSocket) and `emulate_button_event` (MCP) inject virtual button events in Virtual Test Mode or for active boxes on a connected physical Receiver Hub (`not_connected` if disconnected).

## Quick-Start Snippets (Awaiting `hello` Before Commands)

### TypeScript / Browser WebSocket
```ts
const ws = new WebSocket("ws://127.0.0.1:{port}/ws");
let goTsMs = 0;

ws.onopen = () => {{
  ws.send(JSON.stringify({{ type: "hello", req_id: "h1", client_name: "MyGame", protocol_version: {PROTOCOL_VERSION} }}));
}};

ws.onmessage = (e) => {{
  const msg = JSON.parse(e.data);
  if (msg.type === "ack" && msg.command === "hello") {{
    ws.send(JSON.stringify({{ type: "stage_ready", req_id: "r1" }}));
    ws.send(JSON.stringify({{ type: "stage_go", req_id: "g1" }}));
  }} else if (msg.type === "ack" && msg.command === "stage_go") {{
    goTsMs = msg.ts_ms;
  }} else if (msg.type === "button_pressed") {{
    const reactionMs = goTsMs ? msg.ts_ms - goTsMs : 0;
    ws.send(JSON.stringify({{ type: "highlight_winner", req_id: "w1", box_id: msg.box_id }}));
    console.log("Winner box", msg.box_id, "reactionMs=", reactionMs);
  }}
}};
```

### Python (`websockets`)
```python
import asyncio, json, websockets

async def main():
    async with websockets.connect("ws://127.0.0.1:{port}/ws") as ws:
        await ws.send(json.dumps({{"type": "hello", "req_id": "h1", "client_name": "PyQuiz", "protocol_version": {PROTOCOL_VERSION}}}))
        while True:
            ack = json.loads(await ws.recv())
            if ack.get("type") == "ack" and ack.get("command") == "hello":
                break
            if ack.get("type") == "error":
                raise RuntimeError(ack)

        await ws.send(json.dumps({{"type": "stage_ready", "req_id": "r1"}}))
        await ws.send(json.dumps({{"type": "stage_go", "req_id": "g1"}}))
        go_ts_ms = None
        async for raw in ws:
            msg = json.loads(raw)
            if msg.get("type") == "ack" and msg.get("command") == "stage_go":
                go_ts_ms = msg["ts_ms"]
            elif msg.get("type") == "button_pressed":
                await ws.send(json.dumps({{"type": "highlight_winner", "req_id": "w1", "box_id": msg["box_id"]}}))
                if go_ts_ms:
                    print(f"Box {{msg['box_id']}} reacted in {{msg['ts_ms'] - go_ts_ms}} ms")

asyncio.run(main())
```

### Multi-Device Props (`quest_link` v2) & Hub Radio
Devices expose `kind` (`"button_box"`, `"toy_bomb"`, `"quest_box"`, `"illumination"`) and `capabilities` (`u16` bitmask). `MAX_DEVICES = 20`.
- **Hub Radio (v3.0):** `hub_info`, `set_channel` (`1..=11`), `scan_channel`, `set_pairing_mode` (`open: bool`), `identify_device`, `unpair_device`. Hub state appears in `transport.hub_radio`.
- **ToyBomb (`device.bomb`):** `bomb_set_time`, `bomb_start`, `bomb_stop`, `bomb_reset`, `bomb_get_status`; Test Mode: `emulate_bomb_wire_cut` (`wire: "real"|"fake"`). Emits `bomb_event` (`armed`, `disarmed`, `exploded`, `stopped`, `reset`).
- **QuestBox (`device.quest_box`):** `quest_box_get_status`, `quest_box_unlock_pulse` (`mask`, `duration_ms <= 800`), `quest_box_unlock_sequence`, `quest_box_lock_all`, `quest_box_motor_home`, `quest_box_motor_move`, `quest_box_motor_move_to`, `quest_box_motor_stop`, `quest_box_set_led`, `quest_box_rfid_set_auto_unlock`, `quest_box_rfid_upsert_card`, `quest_box_rfid_delete_card`, `quest_box_rfid_reset_cards`; Test Mode: `emulate_quest_box_rfid`. Emits `quest_box_rfid_scanned`.

### Rust (`tokio-tungstenite`)
```rust
// Deserialize with `quest_driver_protocol::{{ClientMessage, ClientCommand, ServerMessage}}`.
// Connect to ws://127.0.0.1:{port}/ws, send ClientCommand::Hello and await its AckData::Hello,
// then send StageReady / StageGo / HighlightWinner.
```
"#
    )
}
