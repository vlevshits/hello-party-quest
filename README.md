# Hello Party Quest: Interactive Game Show & Buzzer Ecosystem

[![Website](https://img.shields.io/badge/Website-hello--party--quest.levshitsvv.pro-gold?style=flat&logo=safari)](https://hello-party-quest.levshitsvv.pro/)
[![Architecture](https://img.shields.io/badge/Docs-Architecture-blue?style=flat)](https://hello-party-quest.levshitsvv.pro/architecture.html)
[![Language](https://img.shields.io/badge/Language-English%20%7C%20Русский-green?style=flat)](README.ru.md)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-green?style=flat)](https://hello-party-quest.levshitsvv.pro/privacy.html)
[![Support](https://img.shields.io/badge/Support-Help%20Center-cyan?style=flat)](https://hello-party-quest.levshitsvv.pro/support.html)

**Hello Party Quest (Quest Hub `v0.1.7`)** is an ultra-low-latency (< 5ms), zero-configuration hardware-software ecosystem that turns an **iPad** or **Mac** into an interactive game show host console and live spectator scoreboard — driving a dedicated external **USB-C / HDMI / AirPlay `UIWindowScene`** on iPadOS or a secondary **Tauri Projector Window** on macOS.

It uses a dedicated wireless **ESP32 Receiver Hub** connected via BLE / USB Serial to bypass local Wi-Fi router latency, communicating over **ESP-NOW** directly with battery-powered **ESP32-C3 Wireless Button Boxes**.

🌐 **Official Website & Documentation**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)  
🇷🇺 **Русская версия документации**: [`README.ru.md`](README.ru.md)

---

## 📚 Technical Documentation Hub

Comprehensive, production-grade technical documentation is maintained in English and Russian:

| Chapter | English Documentation | Russian Documentation | Key Topics Covered |
| :---: | :--- | :--- | :--- |
| **01** | [**System Architecture**](docs/en/01_architecture.md) | [**Архитектура системы**](docs/ru/01_architecture.md) | Three-tier hardware topology, 5-module FreeRTOS Hub, Rust/Tauri v2 IPC, iPadOS `UIWindowScene` external display, Web Audio synthesis. |
| **02** | [**Gameplay Mechanics**](docs/en/02_gameplay_mechanics.md) | [**Игровые механики**](docs/ru/02_gameplay_mechanics.md) | 12 Game modes, Finite State Machine (FSM), Grand Prix scoring, hardware LED sync & lockouts. |
| **03** | [**Serial & Radio Protocol**](docs/en/03_serial_protocol.md) | [**Протокол связи**](docs/ru/03_serial_protocol.md) | ESP-NOW C packed structs, BLE NUS chunking & FreeRTOS queues, Hard Red vs Custom-RGB Soft Lock opcodes. |
| **04** | [**Setup & Compilation**](docs/en/04_setup_and_build.md) | [**Сборка и прошивка**](docs/ru/04_setup_and_build.md) | PlatformIO flashing, Tauri v2 + React 19 build, iPadOS multi-scene & physical `devicectl` deployment. |
| **05** | [**Configuration & Tuning**](docs/en/05_configuration.md) | [**Конфигурация и профили**](docs/ru/05_configuration.md) | Game balance & Grand Prix tables, team roster presets, 8-cue audio sound packs, projector zoom & hardware timers. |
| **06** | [**Troubleshooting**](docs/en/06_troubleshooting.md) | [**Диагностика неполадок**](docs/ru/06_troubleshooting.md) | BLE discovery, iPadOS external display scene routing, macOS Accessibility permissions, ESP-NOW channel lockouts. |
| **Features** | [**Feature Specifications**](docs/en/features/README.md) | [**Спецификации функций**](docs/ru/features/README.md) | Per-feature specifications (`00`–`11` platform, `20`–`31` game modes). |

---

## 🎮 12 Supported Game Formats

| Mode | Name | Assignment Model | Description |
| :---: | :--- | :--- | :--- |
| **0** | **Direct Emulation** | `DIRECT_EMULATION` | Standalone macro triggers for OBS, PowerPoint, or vMix without lockouts. |
| **1** | **Buzzer Duel** | `DEDICATED_PER_TEAM` | Jeopardy-style lockout duel with microsecond precision winner detection. |
| **2** | **All-Press Challenge** | `SHARED_TEAM_ROTATION` | Speed relay requiring all participants to hit their button once. |
| **3** | **Color Match** | `SHARED_TEAM_ROTATION` | Cognitive reaction battle matching screen colors with physical illuminated buttons. |
| **4** | **Simon Says** | `SHARED_TEAM_ROTATION` | Progressive memory sequence playback with synthesized musical pitches. |
| **5** | **Hot Potato** | `SOLO_INDIVIDUAL` | Russian roulette game avoiding the secretly armed "bomb" button. |
| **6** | **Fastest Finger** | `DEDICATED_PER_TEAM` | High-stakes reaction test with strict false-start disqualification. |
| **7** | **Whack-a-Mole** | `SHARED_TEAM_ROTATION` | High-energy physical reaction game tapping randomly lit boxes across the room. |
| **8** | **Elimination** | `DEDICATED_PER_TEAM` | Battle Royale tournament where the slowest responder is eliminated each round. |
| **9** | **Guess the Movie** | `DEDICATED_PER_TEAM` | 3-stage multimedia emoji quiz with progressive clues and team lockouts. |
| **10** | **Guess the Picture** | `DEDICATED_PER_TEAM` | Visual deduction game with progressive reveals (Zoom, Blur, Random). |
| **11** | **Quiz** | `DEDICATED_PER_TEAM` / `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` | Slide-deck trivia with `BuzzerRun` & `Choice`, local rich media, `6` slide layouts, `.qhquiz` packs, and podium. |

---

## ⚡ Quickstart Guide

### 1. Flash Hardware Microcontrollers
```bash
# 1. Flash Receiver Hub (ESP32-WROOM-32)
cd firmware-receiver
pio run -t upload

# 2. Flash Button Box Remotes (ESP32-C3 SuperMini)
cd ../firmware-button-box
pio run -t upload
```

### 2. Launch Host Application
```bash
cd host-app
npm install

# Run on macOS desktop
npm run tauri dev

# Run on iPad Simulator
npx tauri ios dev "iPad Pro 13-inch (M5)"
```

---

## 🔌 Hardware Pin Mappings & Radio Link

### 1. Receiver Hub (ESP32-WROOM-32)
* **USB-UART / BLE NUS**: 115200 Baud (CP2102/CH340) & Nordic UART Service GATT (`6e400001-...`).
* **ESP-NOW Radio**: Wi-Fi Station Mode on **Channel 1**, Custom MAC `DE:AD:BE:EF:32:01`.

### 2. Wireless Button Box (ESP32-C3 SuperMini)
* **Arcade Pushbutton**: **GPIO 3** (`INPUT_PULLUP`, active `LOW`, wake from deep sleep).
* **WS2812B Smart LEDs**: **GPIO 4** (32 addressable RGB LEDs, 6 hardware animation modes, monochromatic team palettes, and table probe/identification).
* **Power Management**: Auto deep-sleep after 10 min inactivity (< 15 µA consumption).

---

## 📄 License & Legal
* **Official Website**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)
* **Privacy Policy**: [https://hello-party-quest.levshitsvv.pro/privacy.html](https://hello-party-quest.levshitsvv.pro/privacy.html)
* **Support**: [https://hello-party-quest.levshitsvv.pro/support.html](https://hello-party-quest.levshitsvv.pro/support.html)
