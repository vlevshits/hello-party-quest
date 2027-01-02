# Project Context — Quest Hub Multi-Device Platform

**Docs:** [Architecture](../en/01_architecture.md) · [Serial Protocol](../en/03_serial_protocol.md) · [Setup & Build](../en/04_setup_and_build.md) · [Driver Protocol](../en/07_driver_protocol.md)

## 1. Product Purpose
**Quest Hub** is a driver-centered ESP32 hardware-software platform that unifies interactive party/quest props (Arcade Button Boxes, ToyBomb countdown props, QuestBox puzzle chests, and future props) behind one wireless **ESP32 Receiver Hub** and the standalone **Quest Hub Driver App** (`driver-app/`). External games, web apps, stage tools, and AI agents talk exclusively over the Driver App's HTTP / WebSocket / MCP `v1` API (`127.0.0.1:4777`).

## 2. Actors
| Actor | Role & Surface |
| :--- | :--- |
| **Operator / Game Master** | Runs `driver-app/` (macOS/Windows GPUI + tray + mini widget) to connect hardware, manage OTA updates, enable Virtual Test Mode, or open the Phone Remote AP. |
| **External Game / Quest Engine** | Connects to `ws://127.0.0.1:4777/ws` (e.g., `examples/boop-bash/`) to orchestrate multiple devices together. |
| **AI Coding Agent** | Discovers `/schema`, `/llms.txt`, and `POST /mcp` (or `quest-driver-mcp` stdio bridge) via `driver-app/skill/quest-driver/`. |
| **Hardware Builder** | Builds and flashes `firmware/receiver/` and `firmware/devices/*` via PlatformIO and `./scripts/build-all-firmware.sh`. |

## 3. Repository Tiers
| Tier | Location | Stack | Responsibility |
| :--- | :--- | :--- | :--- |
| **Driver App** | `driver-app/` | Rust (`axum`, `tokio`, `gpui`, `btleplug`, `serialport`, `schemars`) | Serial/BLE transport, JSON/WS/MCP `v1` API, lease management, Virtual Test Mode, Phone Remote, OTA manager, packaging |
| **Shared Firmware Libs** | `firmware/libs/` | C/C++ (PlatformIO, Arduino) | `quest_link` (`quest_wire.h`, `quest_ota`) and `quest_led_fx` (FastLED 11-animation engine) |
| **Receiver Hub** | `firmware/receiver/` | ESP32-WROOM-32 (`esp32dev`, `min_spiffs.csv`) | ESP-NOW radio, BLE NUS, USB Serial, Phone SoftAP, NVS registry, SoftAP OTA |
| **Button Box** | `firmware/devices/button-box/` | ESP32-C3 (`esp32-c3-devkitm-1`, `min_spiffs.csv`) | Arcade button FSM, 32-LED WS2812 ring, deep sleep, SoftAP OTA |
| **ToyBomb** | `firmware/devices/toy-bomb/` | ESP32-C3 (`esp32-c3-supermini`, `min_spiffs.csv`) | TM1637 display, real/trap cut wires, buzzer, 3 LEDs, SoftAP OTA |
| **QuestBox** | `firmware/devices/quest-box/` | ESP32-S3 (`esp32-s3-devkitc1-n16r8`, `min_spiffs.csv`) | 8 solenoid locks (PCF8574), stepper lift (AccelStepper), PN532 RFID, 2×7 NeoPixel rings, SoftAP OTA |
| **Example Game** | `examples/boop-bash/` | TypeScript + Vite | Reference WebSocket game client consuming Driver `v1` |

_Last curated: 2027-01-02 (Phase 1 monorepo cleanup & multi-device firmware foundation)_
