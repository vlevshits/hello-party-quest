# Firmware Protocol & Safety Rules

- Keep `firmware/libs/quest_link/src/quest_wire.h` as the single source of truth for packed wire structs (`static_assert` size checks mandatory).
- Reuse `questOtaConfirmBootValid()` and `questOtaEnterMode(...)` from `quest_link` on every device rather than duplicating HTTP OTA servers.
- Keep ESP-NOW callbacks (`onDataRecv`/`onDataSent`) ISR/Wi-Fi-task safe: enqueue into FreeRTOS queues (or minimal volatile state) and process on `loop()`.
- Guard ESP-Arduino v2 vs v3 callback signatures with `ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)`.
- Preserve hardware safety limits locally in device firmware (e.g., QuestBox solenoid `MAX_LOCK_PULSE_MS = 800`, `LOCK_COOLDOWN_MS = 300`, sequential unlock, stepper limit-switch stop, and motor stop + lock all before OTA).
- Validate every compiled binary fits inside the `1.9 MB` `min_spiffs.csv` OTA slot (`<= 1,966,080` bytes) and starts with magic byte `0xE9`.
- Never place `lib_extra_dirs` inside `firmware/platformio_common.ini` — PlatformIO resolves it relative to each project directory (`../libs` for `receiver/`, `../../libs` for `devices/*`).
