# Hello Party Quest: Interactive Game Show & Buzzer Ecosystem

[![Website](https://img.shields.io/badge/Website-hello--party--quest.levshitsvv.pro-gold?style=flat&logo=safari)](https://hello-party-quest.levshitsvv.pro/)
[![Architecture](https://img.shields.io/badge/Docs-Architecture-blue?style=flat)](https://hello-party-quest.levshitsvv.pro/architecture.html)
[![Language](https://img.shields.io/badge/Language-English%20%7C%20Русский-green?style=flat)](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/README.ru.md)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-green?style=flat)](https://hello-party-quest.levshitsvv.pro/privacy.html)
[![Support](https://img.shields.io/badge/Support-Help%20Center-cyan?style=flat)](https://hello-party-quest.levshitsvv.pro/support.html)

**Hello Party Quest (Quest Hub)** is an ultra-low-latency (< 5ms), zero-configuration hardware-software ecosystem that turns an **iPad** or **Mac** into an interactive game show host console and live spectator scoreboard.

It uses a dedicated wireless **ESP32 Receiver Hub** connected via BLE / USB Serial to bypass local Wi-Fi router latency, communicating over **ESP-NOW** directly with battery-powered **ESP32-C3 Wireless Button Boxes**.

🌐 **Official Website & Documentation**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)  
🇷🇺 **Русская версия документации**: [`README.ru.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/README.ru.md)

---

## 📚 Technical Documentation Hub

Comprehensive, production-grade technical documentation is fully synchronized across English and Russian:

| Chapter | English Documentation | Russian Documentation | Key Topics Covered |
| :---: | :--- | :--- | :--- |
| **01** | [**System Architecture**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/01_architecture.md) | [**Архитектура системы**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/01_architecture.md) | Three-tier hardware topology, Rust backend, Tauri IPC, Web Audio polyphony. |
| **02** | [**Gameplay Mechanics**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/02_gameplay_mechanics.md) | [**Игровые механики**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/02_gameplay_mechanics.md) | 11 Game modes, Finite State Machine (FSM), Grand Prix scoring, lockouts. |
| **03** | [**Serial & Radio Protocol**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/03_serial_protocol.md) | [**Протокол связи**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/03_serial_protocol.md) | ESP-NOW C packed structs, Nordic UART Service (NUS), command opcodes. |
| **04** | [**Setup & Compilation**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/04_setup_and_build.md) | [**Сборка и прошивка**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/04_setup_and_build.md) | PlatformIO flashing, Tauri v2 build, physical iPad `devicectl` deployment. |
| **05** | [**Configuration & Tuning**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/05_configuration.md) | [**Конфигурация и профили**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/05_configuration.md) | Game balance tables, team roster presets, audio sound packs, hardware timers. |
| **06** | [**Troubleshooting**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/06_troubleshooting.md) | [**Диагностика неполадок**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/06_troubleshooting.md) | BLE discovery, macOS Accessibility permissions, ESP-NOW channel lockouts. |

---

## 🎮 11 Supported Game Formats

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
| **10** | **Guess the Picture** | `DEDICATED_PER_TEAM` | Visual deduction game with progressive reveals (Zoom, Blur, Tiles). |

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
