# Quest Hub — Feature Specifications Index

> **Chapters:** [01 Architecture](../01_architecture.md) · [03 Protocol](../03_serial_protocol.md) · [04 Setup & Build](../04_setup_and_build.md) · [06 Troubleshooting](../06_troubleshooting.md) · [07 Driver Protocol](../07_driver_protocol.md)

Canonical specification catalog for the **Quest Hub Multi-Device Platform** (English-only).

## Platform & Hardware Features

| # | Feature | Status | Primary Code Locations | Summary |
| :-: | :--- | :---: | :--- | :--- |
| `01` | [Serial & BLE Transport](01-serial-ble-transport.md) | Implemented | `driver-app/crates/quest-driver-core/src/transport/` | Unified `115200` 8N1 USB UART and BLE NUS (`6e400001-...`) ASCII command/telemetry transport. |
| `02` | [Receiver Hub Firmware](02-receiver-hub-firmware.md) | Implemented | `firmware/receiver/`, `firmware/libs/quest_link/` | ESP32-WROOM-32 FreeRTOS gateway hub with ESP-NOW, BLE NUS, USB Serial, Phone Remote AP, NVS registry, and shared SoftAP OTA. |
| `03` | [Button Box Firmware](03-button-box-firmware.md) | Implemented | `firmware/devices/button-box/`, `firmware/libs/quest_link/`, `firmware/libs/quest_led_fx/` | ESP32-C3 wireless button box: active-LOW `GPIO 3` input, 32-LED WS2812 ring (11 animations), deep sleep, and shared SoftAP OTA. |
| `04` | [Device Registry & Test Mode](04-device-registry-and-test-mode.md) | Implemented | `driver-app/crates/quest-driver-core/src/{registry,simulator}.rs` | Dynamic device discovery, state caching, and hardware-free Virtual Test Mode simulation. |
| `12` | [Hardware Driver App (GPUI)](12-hardware-driver-app.md) | Implemented | `driver-app/` | Standalone macOS/Windows GPUI + tray hardware driver with WS/HTTP `v1`, `/schema`, `/llms.txt`, MCP server, OTA manager, Phone Remote, and agent skill. |

## Additional Devices (Phase 1 Imported)

| Device | Firmware Location | MCU | Hardware |
| :--- | :--- | :--- | :--- |
| **ToyBomb** | `firmware/devices/toy-bomb/` | ESP32-C3 SuperMini | TM1637 display, real/trap cut wires, buzzer, 3 status LEDs, shared SoftAP OTA |
| **QuestBox** | `firmware/devices/quest-box/` | ESP32-S3 N16R8 | 8 solenoid locks (PCF8574), stepper lift (AccelStepper + limit switch), PN532 RFID, 2×7 NeoPixel rings, shared SoftAP OTA |

## Cross-Cutting References
- **Known Issues & Technical Debt:** [`docs/technical-debt.md`](../../technical-debt.md)
- **Domain Glossary:** [`docs/memory-bank/glossary.md`](../../memory-bank/glossary.md)
