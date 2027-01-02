# BOOP! BASH — Quest Hub Driver v1 Demo Game

A standalone, Saturday-morning-cartoon web arcade game demonstrating how third-party web apps and party games integrate with the **Quest Hub Hardware Driver (`v1`)** over HTTP & WebSocket.

## Quick Start

1. Start **Quest Hub Driver** (with physical ESP32 button boxes via Receiver Hub, or toggle **Virtual Test Mode** in the Driver UI for hardware-free play).
2. Install dependencies and launch the Vite dev server:

```bash
cd examples/boop-bash
npm install
npm run dev
```

3. Open `http://127.0.0.1:5178` in your browser and click **Connect**.
   - If connecting over LAN with LAN mode enabled in the Driver, click **🔑 PIN** and enter the 6-digit PIN from **Settings → API & Clients**.
   - When Virtual Test Mode is active, each character card renders **👆 BOOP!** and **🎈 HOLD (1s)** buttons that trigger `emulate_event` directly.

## Game Twists

- **👀 Twist 1 — Don't Blink!**: Uses `stage_ready` (red `pulse`), traps early presses with `flash` + `lock` (`button_locked_attempt` feedback), opens the floor with `stage_go` (green `circle`), computes reaction time from driver host timestamps (`button_pressed.ts_ms - stage_go_ack.ts_ms`), and celebrates with `highlight_winner` + transient `confetti`.
- **🍩 Twist 2 — Golden Snack!**: Runs a paced `progress` countdown across active boxes via `set_color(..., "progress")` and broadcast `set_param` (`box_id: null`, ~4.5 cmd/s within BLE pacing limits), then isolates a random winner target using `solo_active`.
- **🎈 Twist 3 — Pump the Balloon!**: Uses `button_pressed`, `button_released`, and `button_long_press` (1000 ms hold) to inflate or pop a cartoon balloon.

## Driver Integration Map

| File | What It Demonstrates |
| :--- | :--- |
| [src/protocol.ts](src/protocol.ts) | Strongly typed `v1` `ClientCommand`, `ClientMessage`, `ServerMessage`, `StateSnapshot`, `DeviceState`, and `HealthResponse` contracts |
| [src/questClient.ts](src/questClient.ts) | `GET /health` liveness probe, `hello` handshake awaiting `ack.data.state`, `req_id` correlation, `claim_control` / `release_control`, `ping` clock sync, exponential-backoff reconnect, `beforeunload` cleanup, and live TX/RX ring buffer |
| [src/gameEngine.ts](src/gameEngine.ts) | Transient stage choreography (without mutating NVS standby presets), `pause_all` / `resume_all`, `control_revoked` handling, `probe` / `unprobe`, and `restore_standby` |
| [src/characters.ts](src/characters.ts) | 10 cartoon player personas (`box_id` `1..=10`) with RGB LED mappings |
| [src/sfx.ts](src/sfx.ts) | Zero-asset Web Audio API cartoon sound synthesizer |
| [src/main.ts](src/main.ts) | Live LED ring mirror, Virtual Test Mode emulator buttons, and collapsible **Protocol Spy** inspector |
