---
name: quest-driver
description: Integrate external games, quizzes, or stage tools with the standalone Quest Hub Hardware Driver (v1 HTTP/WebSocket/MCP protocol) and run hardware-free Virtual Test Mode E2E tests.
---

# Quest Hub Hardware Driver Integration (`v1`)

Connect external game apps, web apps, and scripts to physical or virtual **Quest Hub** multi-device hardware (`1..=20` ESP-NOW devices: **ButtonBox**, **ToyBomb**, **QuestBox**) over `ws://127.0.0.1:4777/ws` and `http://127.0.0.1:4777`.

> Never open USB Serial (`/dev/cu.usb*` / `COM*`) or BLE GATT directly when building a game app — talk exclusively to the Quest Hub Driver so multiple viewers, hardware reconnects, and `RESTORE_STANDBY` crash-safety work automatically.

## 1. Quick-Start & Live Discovery

1. **Check liveness (unauthenticated):**
   ```bash
   curl -s http://127.0.0.1:4777/health
   ```
   Verify `"ok": true` and `"protocol_version": 1`.
2. **Pull live protocol contract from the running daemon:**
   - Human/LLM concise briefing: `GET http://127.0.0.1:4777/llms.txt`
   - Exact draft 2020-12 JSON Schema: `GET http://127.0.0.1:4777/schema`
   - Current state snapshot (`devices`, `transport`, `controller`): `GET http://127.0.0.1:4777/state`
3. **Optional MCP Attachment (IDE / CLI agents):**
   - Loopback Streamable HTTP: `POST http://127.0.0.1:4777/mcp`
   - Stdio bridge (macOS `.app` bundle): `"/Applications/Quest Hub Driver.app/Contents/MacOS/quest-driver-mcp" --port 4777`
   - Stdio bridge (Windows): `quest-driver-mcp.exe --port 4777` (or full install path)
   - MCP Resources: `questhub://protocol/llms.txt`, `questhub://protocol/schema.json`, `questhub://state`
   - MCP Tools: `get_driver_status`, `list_devices`, `set_test_mode`, `emulate_button_event`, `send_hardware_command`, `restore_standby`

## 2. Active Controller Lease Lifecycle

Multiple WebSocket clients can connect concurrently and receive every hardware/state event (`button_pressed`, `device_updated`, `transport_changed`, etc.), while **at most one client at a time** holds the Active Controller write lease:

1. Connect to `ws://127.0.0.1:4777/ws` and send `hello`:
   ```json
   { "type": "hello", "req_id": "h1", "client_name": "MyGame", "protocol_version": 1 }
   ```
2. Claim write control explicitly before starting a round:
   ```json
   { "type": "claim_control", "req_id": "c1", "force": false }
   ```
   - Sending any hardware command while unclaimed also auto-claims control.
   - If another app holds control, decide whether to surface a takeover prompt and retry with `"force": true` (displaces the prior holder via `control_revoked`).
   - Listen for `control_revoked` so your game pauses cleanly if an operator or second game takes over.
3. Release cleanly when exiting (`restore_standby: true` resets boxes to standby):
   ```json
   { "type": "release_control", "req_id": "r1", "restore_standby": true }
   ```
   - Even if your WebSocket crashes or closes a browser tab, the driver automatically sends `RESTORE_STANDBY` so boxes never remain locked or blacked out.

## 3. Reconnect Strategy

- Handle `transport_changed` (`"reconnecting"` / `"disconnected"`) gracefully in your UI instead of tearing down game state.
- On WebSocket disconnect, reconnect with capped exponential backoff (`500 ms -> 1s -> 2s -> 5s`), re-send `hello`, check `data.state`, and re-claim control before resuming LED updates.

## 4. Hardware-Free E2E Testing (Virtual Test Mode)

Test every game state machine, buzzer race, and Playwright UI flow without physical ESP32 hardware:

1. Enable Virtual Test Mode (`set_test_mode` via MCP or operator UI, e.g. `box_count: 4`, optionally `include_toy_bomb: true` and `include_quest_box: true`).
2. Drive simulated presses over WebSocket or MCP (`emulate_event` / `emulate_button_event`):
   ```json
   { "type": "emulate_event", "req_id": "e1", "box_id": 2, "event": "pressed" }
   ```
   You can also test multi-device props via `emulate_bomb_wire_cut` (`wire: "real" | "fake"`) and `emulate_quest_box_rfid`, and receive `bomb_event` / `quest_box_rfid_scanned` events.
3. Verify locked boxes emit `button_locked_attempt` while unlocked boxes emit `button_pressed` and update `devices[]` identically to physical hardware.

## 5. Detailed References

- Complete `v1` commands, animations, events & errors: [references/protocol.md](references/protocol.md)
- Tested game-loop choreography & Playwright/WS E2E recipes: [references/recipes.md](references/recipes.md)
