# Firmware Developer — Reference Guide

## 1. Firmware Monorepo Layout (`firmware/`)
- `platformio_common.ini` — Shared `pioarduino` (`55.03.39`) platform pin, `framework = arduino`, `monitor_speed = 115200`, `board_build.partitions = min_spiffs.csv`.
- `libs/quest_link/` — Shared `quest_wire.h` (v1 Button Box structs + Phase 2 v2 multi-device `0x51` envelope) and `quest_ota.{h,cpp}` (shared SoftAP HTTP OTA server + rollback verification).
- `libs/quest_led_fx/` — Shared FastLED WS2812 11-animation renderer.
- `receiver/` — ESP32-WROOM-32 Receiver Hub (ESP-NOW, BLE NUS, USB Serial, Phone AP, OTA).
- `devices/button-box/` — ESP32-C3 SuperMini Arcade Button Box (FastLED ring, deep sleep, OTA).
- `devices/toy-bomb/` — ESP32-C3 SuperMini ToyBomb (TM1637 display, cut wires, buzzer, LEDs, OTA).
- `devices/quest-box/` — ESP32-S3 N16R8 QuestBox (8 solenoid locks via PCF8574, stepper lift via AccelStepper, PN532 RFID, 2×7 NeoPixel rings, OTA).

## 2. Build & Validate All Firmwares
```bash
./scripts/build-all-firmware.sh
```
Individual builds:
```bash
pio run -d firmware/receiver -e esp32dev
pio run -d firmware/devices/button-box -e esp32-c3-devkitm-1
pio run -d firmware/devices/toy-bomb -e esp32-c3-supermini
pio run -d firmware/devices/quest-box -e esp32-s3-devkitc1-n16r8
```
