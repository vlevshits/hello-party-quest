# Hello Party Quest: Interactive Game Show & Buzzer Ecosystem

[![Website](https://img.shields.io/badge/Website-hello--party--quest.levshitsvv.pro-gold?style=flat&logo=safari)](https://hello-party-quest.levshitsvv.pro/)
[![Architecture](https://img.shields.io/badge/Docs-Architecture-blue?style=flat)](https://hello-party-quest.levshitsvv.pro/architecture.html)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-green?style=flat)](https://hello-party-quest.levshitsvv.pro/privacy.html)
[![Support](https://img.shields.io/badge/Support-Help%20Center-cyan?style=flat)](https://hello-party-quest.levshitsvv.pro/support.html)

**Hello Party Quest** is an ultra-low-latency, zero-configuration hardware-software ecosystem that turns an **iPad** or **Mac** into an interactive game show host console.

It uses a dedicated wireless **ESP32 Receiver Hub** connected via BLE / USB to bypass local Wi-Fi router latency, communicating over **ESP-NOW** directly with battery-powered **ESP32 Wireless Button Boxes**.

🌐 **Official Website & Docs**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)

---

## Workspace Structure

- [`/host-app`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/): Tauri v2 iPadOS (iOS 17+) & macOS Host Application.
  - **Host Console (iPad)**: Game master control center to select game formats, trigger rounds, configure team palettes, and inspect live device telemetry.
  - **Projector Spectator View**: Native multi-display window casting real-time animated scoreboards, timers, and image reveals via HDMI or AirPlay.
  - **Rust Backend**: Manages CoreBluetooth / Serial communication and macro emulation.
- [`/firmware-receiver`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-receiver/): Routing Hub firmware (ESP32-WROOM-32). Bridges ESP-NOW peer-to-peer radio packets to BLE / USB Serial.
- [`/firmware-button-box`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/firmware-button-box/): Wireless button client firmware (ESP32-C3 SuperMini) with addressable WS2812B RGB backlight rings and low-latency arcade buttons.
- [`/pages`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/pages/): Cloudflare Pages website containing the App Store landing page, [System Architecture](https://hello-party-quest.levshitsvv.pro/architecture.html), [Privacy Policy](https://hello-party-quest.levshitsvv.pro/privacy.html), and [Support Portal](https://hello-party-quest.levshitsvv.pro/support.html).

---

## Hardware Topology

```mermaid
flowchart TD
    subgraph Host [iPad / Mac Host App]
        App[Host Console Dashboard] <-->|Tauri IPC / Multi-Window| Core[Rust CoreBluetooth / Serial Manager]
        App -->|AirPlay / HDMI Secondary Screen| Projector[Live Spectator Projector View]
    end

    subgraph Receiver [Receiver Hub]
        Dongle[ESP32 BLE / RF Receiver Hub]
    end

    subgraph Clients [Wireless Controllers]
        Box1[Button Box #1\nESP32-C3 + RGB Ring]
        Box2[Button Box #2\nESP32-C3 + RGB Ring]
        BoxN[Button Box #N\nESP32-C3 + RGB Ring]
    end

    Core <-->|Bluetooth Low Energy / USB Serial| Dongle
    Dongle <-->|ESP-NOW Radio <5ms| Box1
    Dongle <-->|ESP-NOW Radio <5ms| Box2
    Dongle <-->|ESP-NOW Radio <5ms| BoxN
```

---

## 11 Supported Game Formats

> 📖 **Полная спецификация всех режимов**: Подробное описание правил, фаз, командных механик и логики начисления очков доступно в файле [`docs/GAME_MODES.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/GAME_MODES.md).

| Mode | Name | Description |
| :--- | :--- | :--- |
| **0** | **Direct Emulation** | Standalone macro triggers. Clicks from active boxes fire keyboard macros or actions instantly without locking. |
| **1** | **Buzzer Duel** | Jeopardy-style lockout duel. First player to press locks out all other boxes with microsecond accuracy. |
| **2** | **All-Press Challenge** | Speed trial. Every team must press once to lock in. Round completes and resets once all players finish. |
| **3** | **Color Match Game** | Cognitive speed game. Match the chosen target color displayed on screen using illuminated wireless buttons. |
| **4** | **Simon Says** | Multi-stage memory test. Memorize and repeat the light sequence shown on the boxes. |
| **5** | **Hot Potato** | Avoid pressing the secretly "hot" box. Safe presses survive and score points; hot press loses! |
| **6** | **Fastest Finger** | Wait for the random GO cue, then press first! False starts trigger permanent round disqualification. |
| **7** | **Whack-a-Mole** | High-energy reaction battle. Tap the lit box across the room before the timer expires. |
| **8** | **Elimination** | All players press each round — the slowest responder is eliminated until one winner remains. |
| **9** | **Guess the Movie** | Multi-stage emoji trivia duel! Guess movies from emoji clues with temporary team lockouts. |
| **10** | **Guess the Picture** | Image deduction with 3 progressive reveal stages (Zoom, Blur, Tiles) and lockout mechanics. |

---

## Hardware Pin Mappings

### 1. ESP32 Receiver Hub (ESP32-WROOM-32)
- Connected to Host via Bluetooth Low Energy (BLE) or CP2102/CH340 USB Serial bridge (115200 Baud).
- Default override MAC address: `DE:AD:BE:EF:32:01`.

### 2. ESP32-C3 SuperMini Wireless Button Box
- **Onboard / Ring WS2812 Smart LEDs**: **GPIO 8**
- **Arcade Pushbutton**: **GPIO 9** (Configured as `INPUT_PULLUP`, active `LOW`)

---

## Communication Protocols

### 1. Host <-> Receiver Serial / BLE Protocol (115200 Baud)
All commands and events are terminated by a newline (`\n`):

#### Host to Receiver (Commands)
- `LIST_DEVICES\n` — Requests registry dump of all active paired boxes.
- `SET_MODE:[MODE_ID]\n` — Changes active game mode (0–10).
- `SET_COLOR:[BOX_ID]:[R,G,B]\n` — Sets RGB backlight color for a specific box.
- `LOCK:[BOX_ID]\n` / `UNLOCK:[BOX_ID]\n` — Locks/unlocks button input.
- `START_ROUND\n` / `RESET_ROUND\n` — Triggers round start or state reset.
- `ROUND_SUCCESS\n` / `ROUND_SKIP\n` — Confirms guess success or skip in quiz modes.
- `UNREGISTER:[BOX_ID]\n` — Removes device from receiver memory.

#### Receiver to Host (Events)
- `BOX_ID:[ID]:STATUS:[IDLE/PRESSED/LOCKED/SUCCESS/FAILED/UNREGISTERED]\n`
- `ROUND_STATUS:[IDLE/ACTIVE/CHECKING:WINNER:[ID]/FINISHED/ALL_PRESSED]\n`
- `TARGET_BOX:[BOX_ID]\n` — Target box indicator for reaction & color match modes.

---

## Installation & Running

### 1. Compile Receiver Firmware
```bash
cd firmware-receiver
pio run -t upload
```

### 2. Run Host App (iPad / iOS Simulator / macOS)
```bash
cd host-app
npm install

# Run locally on macOS
npm run tauri dev

# Run on iPad Simulator
npx tauri ios dev "iPad Pro 13-inch (M5)"
```

### 3. Deploy Documentation Site (Cloudflare Pages)
```bash
cd pages
npx wrangler pages deploy . --project-name=hello-party-quest
```

---

## Documentation & Links
- **Website**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)
- **System Architecture**: [https://hello-party-quest.levshitsvv.pro/architecture.html](https://hello-party-quest.levshitsvv.pro/architecture.html)
- **Privacy Policy**: [https://hello-party-quest.levshitsvv.pro/privacy.html](https://hello-party-quest.levshitsvv.pro/privacy.html)
- **Support**: [https://hello-party-quest.levshitsvv.pro/support.html](https://hello-party-quest.levshitsvv.pro/support.html)
