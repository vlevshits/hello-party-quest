# Conventions & Proven Code Patterns

**Rule References:** `.agents/rules/modular-architecture-and-file-size.md` · `.agents/rules/documentation-language-workflow.md`

## 1. Shared Firmware Libraries (`firmware/libs/`)
- **Single wire header:** Define packed ESP-NOW structs and enums once in `firmware/libs/quest_link/src/quest_wire.h` with `static_assert` size checks.
- **Shared SoftAP OTA:** Call `questOtaConfirmBootValid()` in `setup()` and `questOtaEnterMode(cfg)` when entering OTA mode rather than duplicating `WebServer`/`Update` HTML code.
- **Shared FastLED FX:** Reuse `questLedRenderAnimation(...)` from `firmware/libs/quest_led_fx/` on WS2812-equipped devices.
- **PlatformIO `lib_extra_dirs`:** Never set `lib_extra_dirs` inside `firmware/platformio_common.ini`; set `../libs` in `firmware/receiver/platformio.ini` and `../../libs` in `firmware/devices/*/platformio.ini`.
- **ESP-Arduino v2/v3 compatibility:** Guard ESP-NOW callback signatures and TWDT calls with `#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)`.

## 2. Driver App (`driver-app/`)
- Keep JSON `v1` protocol structs strictly in `quest-driver-protocol` (drives `/schema` and `/llms.txt`).
- Keep `POST /mcp` loopback-only by default.
- Enforce Active Controller lease invariants and automatic `RESTORE_STANDBY` on unexpected disconnect.
- Validate all OTA `.bin` assets for ESP32 magic byte `0xE9` and `min_spiffs.csv` limit (`<= 1,966,080` bytes).
- Keep UI threads non-blocking in GPUI.

## 3. Documentation & Path Hygiene
- English-only documentation across `docs/en/`, `README.md`, `docs/memory-bank/`, and `.agents/`.
- Strictly relative Markdown links and repo-relative inline code citations; verify with `./scripts/check-memory-bank.sh`.

_Last curated: 2027-01-02 (Phase 1 monorepo cleanup & multi-device firmware foundation)_
