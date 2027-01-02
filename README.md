# Quest Hub — Multi-Device ESP32 Platform & Hardware Driver

**Quest Hub** is a driver-centered ESP32 hardware-software platform that connects interactive party/quest props (Arcade Button Boxes, ToyBomb countdown props, QuestBox puzzle chests, and future props) through a single wireless **ESP32 Receiver Hub** to the standalone **Quest Hub Driver App** (`driver-app/`).

External games, web apps, stage tools, and AI agents integrate exclusively over the Driver App's typed **HTTP / WebSocket / MCP `v1`** API (`127.0.0.1:4777`) instead of managing USB Serial, BLE GATT, or raw ESP-NOW packets directly.

---

## Repository Layout

| Path | Description |
| :--- | :--- |
| [`driver-app/`](driver-app/Cargo.toml) | Centerpiece Rust workspace: `quest-driver-protocol`, `quest-driver-core` (Serial/BLE, codec, lease, simulator, OTA, Phone Remote, HTTP/WS/MCP), `quest-driver-app` (GPUI UI, tray, mini widget), packaging (`.dmg`/`.msi`), and portable `quest-driver` agent skill. |
| [`firmware/platformio_common.ini`](firmware/platformio_common.ini) | Shared `pioarduino` (`55.03.39`) platform pin, Arduino framework, `115200` baud, and `min_spiffs.csv` dual-OTA partition layout. |
| [`firmware/libs/quest_link/`](firmware/libs/quest_link/library.json) | Shared C/C++ wire protocol header (`quest_wire.h`: v1 Button Box + reserved v2 `0x51` multi-device envelope) and reusable SoftAP HTTP OTA service (`quest_ota.{h,cpp}`). |
| [`firmware/libs/quest_led_fx/`](firmware/libs/quest_led_fx/library.json) | Shared FastLED WS2812 11-animation renderer used by LED-equipped devices. |
| [`firmware/receiver/`](firmware/receiver/platformio.ini) | **ESP32-WROOM-32 Receiver Hub** — ESP-NOW radio, BLE NUS, USB Serial bridge, Phone Remote SoftAP, and wireless SoftAP OTA. |
| [`firmware/devices/button-box/`](firmware/devices/button-box/platformio.ini) | **ESP32-C3 SuperMini Button Box** — arcade button input, 32-LED WS2812 ring, deep sleep, and SoftAP OTA. |
| [`firmware/devices/toy-bomb/`](firmware/devices/toy-bomb/platformio.ini) | **ESP32-C3 SuperMini ToyBomb** — TM1637 4-digit countdown display, cut wires (real/trap), buzzer, status LEDs, and SoftAP OTA (`OTA` serial command or 5 s hold in `START`). |
| [`firmware/devices/quest-box/`](firmware/devices/quest-box/platformio.ini) | **ESP32-S3 N16R8 QuestBox** — 8 solenoid locks (PCF8574, thermal-protected pulses), stepper lift (AccelStepper + limit switch), PN532 RFID reader, 2×7 NeoPixel rings, and SoftAP OTA (`o` serial command). |
| [`examples/boop-bash/`](examples/boop-bash/README.md) | Standalone Vite web game (*BOOP! BASH*) demonstrating the Driver `v1` HTTP/WebSocket API and Virtual Test Mode. |
| [`docs/en/`](docs/en/features/README.md) | English-only platform architecture, protocol, build, troubleshooting, and feature specifications. |
| [`docs/memory-bank/`](docs/memory-bank/README.md) | Agent-facing implementation memory and glossary. |

---

## Documentation Hub

| Chapter | Document | Key Topics |
| :---: | :--- | :--- |
| **01** | [System Architecture](docs/en/01_architecture.md) | Hardware topology, FreeRTOS Receiver Hub, transport & IPC |
| **03** | [Serial & Radio Protocol](docs/en/03_serial_protocol.md) | ESP-NOW packed structs, BLE NUS & USB Serial ASCII protocol |
| **04** | [Setup & Build](docs/en/04_setup_and_build.md) | PlatformIO flashing and build toolchain |
| **06** | [Troubleshooting](docs/en/06_troubleshooting.md) | Connectivity, radio, sleep, and OTA diagnostics |
| **07** | [Driver Protocol (`v1`)](docs/en/07_driver_protocol.md) | HTTP/WebSocket/MCP contract, lease state machine, Virtual Test Mode |
| **Features** | [Feature Specifications](docs/en/features/README.md) | Platform & hardware specs (`01`–`04`, `12`) |

---

## Quickstart

### 1. Build & Test the Driver App
```bash
cargo clippy --all-targets --workspace --manifest-path driver-app/Cargo.toml -- -D warnings
cargo test --workspace --manifest-path driver-app/Cargo.toml
cargo run --manifest-path driver-app/Cargo.toml -p quest-driver-app
```

### 2. Build & Validate All ESP32 Firmwares
```bash
./scripts/build-all-firmware.sh
```

Or build/flash a single target:
```bash
pio run -d firmware/receiver -e esp32dev
pio run -d firmware/devices/button-box -e esp32-c3-devkitm-1
pio run -d firmware/devices/toy-bomb -e esp32-c3-supermini
pio run -d firmware/devices/quest-box -e esp32-s3-devkitc1-n16r8
```

### 3. Run the Example Web Game
```bash
cd examples/boop-bash
npm install
npm run dev
```

### 4. Utility Scripts
- `scripts/build-all-firmware.sh` — Builds and validates all 4 ESP32 firmware binaries (`0xE9` magic byte, `<= 1.9 MB` OTA limit).
- `scripts/gen-phone-ui-header.py` — Regenerates `firmware/receiver/src/phone_ui.h` from `driver-app/crates/quest-driver-core/assets/remote.html`.
- `scripts/check-memory-bank.sh` — Enforces relative Markdown links and valid repo-relative path references across `docs/memory-bank/`.
