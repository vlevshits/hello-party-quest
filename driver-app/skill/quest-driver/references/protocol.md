# Quest Hub Driver `v1` Protocol Reference

> Matches `driver-app/crates/quest-driver-protocol` (`PROTOCOL_VERSION = 1`). For live generated schema, query `GET http://127.0.0.1:4777/schema`.

## 1. Endpoints & LAN Authentication

| Endpoint | Method | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/health` | `GET` | None | Liveness probe (`ok`, `protocol_version`, `transport_connected`, `test_mode`, `auth_required`) |
| `/state` | `GET` | LAN PIN off loopback | Full `StateSnapshot` JSON |
| `/schema` | `GET` | None | Draft 2020-12 JSON Schema |
| `/llms.txt` | `GET` | None | Concise protocol summary & snippets |
| `/ws` | `GET` (WS) | LAN PIN off loopback | UTF-8 JSON text command/event stream (`<= 64 KiB` frames) |
| `/mcp` | `POST` | Loopback-only (`403` off loopback, `Origin` rejected) | Streamable HTTP MCP endpoint |

LAN token delivery (when non-loopback LAN mode is enabled):
- Query string: `?token=<PIN>`
- Header: `Authorization: Bearer <PIN>`
- Pending-hello WS handshake (`<= 5000 ms`): first frame `{ "type": "hello", ..., "token": "<PIN>" }`; invalid/missing closes with **`4001`**.

## 2. `AnimationMode` (`0..=10`)

| JSON Value | Firmware Index | Visual | Notes |
| :--- | :---: | :--- | :--- |
| `"breathing"` | `0` | Smooth sine wave | Default idle standby animation |
| `"still"` | `1` | Constant solid RGB | Ignores `anim_param` |
| `"circle"` | `2` | 6-LED orbital comet | `anim_param` adjusts speed |
| `"rainbow"` | `3` | Rotating HSV spectrum | `anim_param` adjusts speed |
| `"sparkle"` | `4` | Dim base + white twinkles | Subtle celebratory texture |
| `"pulse"` | `5` | Double heartbeat pulse | Used by `stage_ready` & `highlight_winner` |
| `"progress"` | `6` | Sub-pixel fill bar | `anim_param` `0..=255` maps `0..32` LEDs |
| `"quadrants"` | `7` | Four 8-LED quadrants | `anim_param & 0x0F` bitmask (`0` = all 4) |
| `"strobe"` | `8` | 35% duty-cycle flash | `anim_param` adjusts period |
| `"chase_dual"` | `9` | Dual opposite 5-LED comets | `anim_param` adjusts speed |
| `"confetti"` | `10` | Multi-color decaying sparkles | Winner/party celebration |

## 3. Client → Driver Commands

Always include optional `"req_id"` for deterministic `ack` / `error` correlation. Valid `box_id` and `except_id` values are `1..=10`. `RgbColor` is `{ "r": 0..255, "g": 0..255, "b": 0..255 }`.

### Session & Lease
- `hello`: `{ client_name, protocol_version: 1, token?, subscribe_raw? }`
- `ping`: `{}`
- `get_state`: `{}`
- `claim_control`: `{ force?: bool }`
- `release_control`: `{ restore_standby?: bool }`

### Hardware Control
- `config_box`: `{ box_id, color, animation, locked? }` *(persists box standby RGB/anim)*
- `config_all`: `{ color, animation, locked? }`
- `set_color`: `{ box_id, color, animation? }` *(transient RGB; uses soft lock if locked)*
- `set_animation`: `{ box_id, animation }`
- `set_animation_all`: `{ animation }`
- `set_brightness`: `{ brightness: 1..255, box_id? }`
- `set_param`: `{ param: 0..255, box_id? }`
- `flash`: `{ box_id, color, duration_ms?: 10..2550, repeats?: 1..10 }`
- `lock`: `{ box_id }` / `lock_all` / `lock_others`: `{ except_id }`
- `unlock`: `{ box_id }` / `unlock_all`
- `pause_all` *(snapshots RAM state + calm amber lock)* / `resume_all`
- `stage_ready`: `{ color? }` *(default `255,0,0` `pulse` unlocked)*
- `stage_go`: `{ color? }` *(default `0,255,0` `circle` unlocked)*
- `restore_standby` *(restores saved standby color/animation & unlocks all)*
- `highlight_winner`: `{ box_id, color? }` *(winner `pulse` unlocked; others dim-red locked)*
- `solo_active`: `{ box_id, color, animation }` *(active box lit unlocked; others blacked out & locked)*
- `probe`: `{ box_id }` *(white `circle` spotlight, blacks out others)* / `unprobe`
- `sleep`: `{ box_id? }` / `set_sleep_timeout`: `{ minutes: 0..255, box_id? }`
- `enter_ota`: `{ box_id }` / `list_devices` / `unregister`: `{ box_id }` / `reset_all`

### Escape Hatch & Virtual Testing
- `raw_command`: `{ line }` (`<= 127` payload bytes, no `\r`, `\n`, `\0`)
- `emulate_event`: `{ box_id, event: "pressed" | "released" | "long_press" }` *(Test Mode only)*

## 4. Driver → Client Events & Error Codes

- **Replies:** `ack` (`req_id`, `command`, `ts_ms`, `data?`), `error` (`req_id`, `command?`, `code`, `message`, `ts_ms`)
- **Hardware Input:** `button_pressed`, `button_locked_attempt`, `button_released`, `button_long_press` (`{ box_id, ts_ms }`)
- **Inventory & Transport:** `state_snapshot`, `device_connected` (`device`, `is_new`), `device_updated` (`device`), `device_unregistered` (`box_id`), `transport_changed` (`transport`)
- **Lease & Diagnostics:** `control_changed` (`controller`, `reason`), `control_revoked` (`new_controller`), `system_message` (`message`, `severity`), `raw_rx` (`line`, opt-in via `hello.subscribe_raw`)
- **`ErrorCode`:** `unauthorized`, `control_held_by_another`, `invalid_params`, `invalid_box_id`, `not_connected`, `transport_error`, `unsupported_command`, `payload_too_large`
