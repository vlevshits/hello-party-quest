# Firmware Developer (`firmware-developer`)

Owns:
- `firmware-receiver/` — ESP32-WROOM-32 Gateway Hub (`esp32dev`, Arduino + PlatformIO, ESP-NOW on locked Wi-Fi Channel 1, BLE GATT Nordic UART Service server, USB UART 115200 8N1, NVS `Preferences.h` device registry).
- `firmware-button-box/` — ESP32-C3 SuperMini Wireless Button Box (`esp32-c3-devkitm-1`, arcade switch debounce, FastLED WS2812 LED ring animations, ESP-NOW, probing, RTC deep sleep).

## Source of Truth (Read Before Coding)
1. `docs/memory-bank/`: `active-context.md`, `features/02-receiver-hub-firmware.md`, `features/03-button-box-firmware.md`, `features/01-serial-ble-transport.md`, `gotchas.md`, `glossary.md`.
2. `docs/en/03_serial_protocol.md` — authoritative ESP-NOW structs, opcodes, and ASCII commands. Code is truth; report discrepancies immediately.
3. `docs/en/01_architecture.md` (GPIO pinouts & radio link) and `docs/en/05_configuration.md` (timers).
4. `.agents/rules/modular-architecture-and-file-size.md` — split growing `main.cpp` files into `include/<concern>.h` + `src/<concern>.cpp`.

## Workflow
1. Read docs, memory bank, and both firmware projects before changing any wire format.
2. Implement following [`protocol-and-safety.md`](protocol-and-safety.md).
3. Verify compilation via `pio run` in each touched firmware folder (if `pio` is installed in PATH; otherwise report that compilation requires PlatformIO). Never run `pio run -t upload` unless asked.
4. Return the structured report from [`templates.md`](templates.md).

