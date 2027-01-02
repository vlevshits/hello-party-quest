# Codebase Map — Quest Hub Multi-Device Platform

**Rule Reference:** `.agents/rules/modular-architecture-and-file-size.md` (soft warning: 600 lines, hard ceiling: 800 lines).

## 1. Repository Directory & Module Map

| Path | Responsibility |
| :--- | :--- |
| `driver-app/crates/quest-driver-protocol/` | Shared JSON `v1` protocol types, `ClientMessage`/`ServerMessage`, JSON Schema generation (`schemars`). |
| `driver-app/crates/quest-driver-core/` | USB Serial & BLE NUS transports (`src/transport/`), ASCII codec (`src/codec.rs`), lease state machine (`src/lease.rs`), virtual simulator (`src/simulator.rs`), OTA manager (`src/ota.rs`), Phone Remote (`src/phone_remote.rs`), HTTP/WS server (`src/server.rs`), MCP server (`src/mcp.rs`), `/llms.txt` (`src/llms.rs`). |
| `driver-app/crates/quest-driver-app/` | GPUI operator app, tray icon, always-on-top mini widget, i18n, theme, and `quest-driver-mcp` stdio bridge. |
| `driver-app/packaging/` | macOS `.dmg` and Windows `.msi` packaging scripts and assets. |
| `driver-app/skill/quest-driver/` | Portable AI agent integration skill. |
| `firmware/platformio_common.ini` | Shared `pioarduino` (`55.03.39`) platform pin, `framework = arduino`, `monitor_speed = 115200`, `min_spiffs.csv`. |
| `firmware/libs/quest_link/` | Shared wire structs (`src/quest_wire.h`: v1 Button Box + reserved v2 `0x51` envelope) and reusable SoftAP HTTP OTA server (`src/quest_ota.{h,cpp}`). |
| `firmware/libs/quest_led_fx/` | Shared FastLED WS2812 11-animation renderer (`src/quest_led_fx.{h,cpp}`). |
| `firmware/receiver/` | ESP32-WROOM-32 Receiver Hub (`include/main.h`, `src/{main,ble_nus,device_registry,espnow_transport,ota_mode,phone_ap,serial_protocol,serial_commands_admin,serial_commands_scene,virtual_phone_registry}.{h,cpp}`, `src/phone_ui.h`). |
| `firmware/devices/button-box/` | ESP32-C3 Button Box (`include/main.h`, `src/{main,espnow_link,led_engine,ota_mode}.{h,cpp}`). |
| `firmware/devices/toy-bomb/` | ESP32-C3 ToyBomb (`include/EspNowProtocol.h`, `src/main.cpp`, `ESP_NOW_CONTRACT.md`). |
| `firmware/devices/quest-box/` | ESP32-S3 QuestBox (`include/config.h`, `src/{main,RelayManager,MotorManager,LedManager,RfidManager,EspNowManager}.{h,cpp}`, `lib/Adafruit_PN532/`, `README.md`, `ESP_NOW_CONTRACT.md`). |
| `examples/boop-bash/` | Standalone Vite web game (*BOOP! BASH*) consuming Driver `v1`. |
| `docs/en/` | English-only platform architecture, protocol, build, troubleshooting, and feature specs. |
| `docs/memory-bank/` | Engineering implementation memory and glossary. |
| `scripts/` | `build-all-firmware.sh`, `gen-phone-ui-header.py`, `check-memory-bank.sh`. |
| `.agents/` | Agent guidelines (`.agents/AGENTS.md`), modular rules (`.agents/rules/`), and 6 role entrypoints + subfolders (`driver-developer`, `firmware-developer`, `architect-reviewer`, `qa-analyst`, `spec-writer`, `memory-bank-curator`). |
| `.github/workflows/` | `driver-release.yml` (macOS DMG + Windows MSI + skill zip) and `firmware-release.yml` (all 4 ESP32 firmwares + SHA-256). |

## 2. Where to Put New Code
- **New shared firmware wire struct or OTA capability**: `firmware/libs/quest_link/src/`.
- **New shared FastLED animation**: `firmware/libs/quest_led_fx/src/`.
- **New ESP32 device firmware**: `firmware/devices/<device-slug>/` extending `firmware/platformio_common.ini` with `lib_extra_dirs = ../../libs` and `lib_deps = quest_link`.
- **New Driver API command/event**: `driver-app/crates/quest-driver-protocol/src/` → `codec.rs` → `simulator.rs` → `mcp.rs` → `llms.rs` → `docs/en/07_driver_protocol.md`.

_Last curated: 2027-01-02 (Phase 1 monorepo cleanup & multi-device firmware foundation)_
