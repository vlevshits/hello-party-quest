# Code Review — Button Box v2.0 Lock-Ready Firmware & Receiver Hub Companion Updates

**Date:** 2026-11-28  
**Scope:**
- `firmware-button-box/platformio.ini` (`21` L), `firmware-button-box/include/main.h` (`132` L), `firmware-button-box/src/main.cpp` (`271` L), `firmware-button-box/src/espnow_link.{h,cpp}` (`19`/`286` L), `firmware-button-box/src/led_engine.{h,cpp}` (`16`/`375` L), `firmware-button-box/src/ota_mode.{h,cpp}` (`10`/`283` L)
- `firmware-receiver/include/main.h` (`99` L), `firmware-receiver/src/espnow_transport.{h,cpp}` (`51`/`166` L), `firmware-receiver/src/device_registry.{h,cpp}` (`74`/`587` L), `firmware-receiver/src/serial_protocol.cpp` (`787` L), `firmware-receiver/src/main.cpp` (`49` L)
- Cross-tier compatibility check against `host-app/src-tauri/src/serial.rs`, `host-app/src/services/serialReceiver.ts`, and `host-app/src/hooks/devices/useDeviceRegistry.ts`

## Verdict: APPROVE WITH COMMENTS

Zero **Blocker** defects were found. Cross-tier binary structs (`6` B upstream / `12` B downstream), bidirectional v1/v2 backward compatibility, `PKT_FLAG_PING_ECHO` inactivity preservation, `GPIO 4` hold management, `2000 ms` anti-bootloop stuck-LOW guard, instant leading-edge button latency, and Host App ASCII protocol stability are all sound.

One **Major** defensive hardening item (`IDLE0` Task Watchdog starvation risk during >10 s SoftAP OTA uploads on single-core ESP32-C3) and five **Minor** polish items are flagged below — addressing the Major item and running a physical SoftAP OTA + deep-sleep smoke test is strongly recommended before permanently sealing button enclosures.

---

## Findings

| # | Severity | File:line | Issue | Recommended fix |
| :- | :--- | :--- | :--- | :--- |
| 1 | **major** | `firmware-button-box/src/main.cpp:60`, `firmware-button-box/src/ota_mode.cpp:178` | `initWatchdog()` sets `.idle_core_mask = (1 << portNUM_PROCESSORS) - 1`, subscribing `IDLE0` to the `10 s` panic-mode TWDT on single-core ESP32-C3. Inside `ota_mode.cpp`, `UPLOAD_FILE_WRITE` calls `esp_task_wdt_reset()` (which only resets `loopTask`'s subscription, not `IDLE0`). If a sustained HTTP upload takes `> 10 s` without `WebServer::handleClient()` blocking/yielding via `vTaskDelay`, `IDLE0` can starve and trigger a TWDT reset mid-OTA (safe rollback/retry, but could block OTA on slow Wi-Fi after sealing). | Yield periodically (e.g., `delay(1)` every ~50–100 ms inside `UPLOAD_FILE_WRITE`) or set `.idle_core_mask = 0` in `initWatchdog()` while keeping `delay(1)` in `loop()`. |
| 2 | **minor** | `firmware-button-box/src/espnow_link.cpp:209-214`, `230-234`, `251-255` | A delayed `PKT_FLAG_PING_ECHO` packet (e.g., from an `ANNOUNCE` sent just before a press) arriving while `expectingResponse` (`STATE_PRESSED`) or `STATE_SUCCEEDED`/`STATE_LOCKED`/`STATE_FAILED` is active satisfies `else if (currentLedState != STATE_CUSTOM_FLASH || !isPingEcho)` and immediately forces `enterLedState(STATE_IDLE)`, prematurely cutting off the transient visual flash. | Skip `enterLedState(STATE_IDLE)` when `isPingEcho && (expectingResponse || (!changed && currentLedState != STATE_IDLE))`. |
| 3 | **minor** | `firmware-button-box/src/main.cpp:239-248` | `goToSleep()` exits the `while (digitalRead(BUTTON_PIN) == LOW)` guard on the first single `HIGH` sample; if a mechanical switch bounces back LOW right after `CMD_SLEEP` release, `esp_deep_sleep_start()` can immediately wake. | Require `RELEASE_STABLE_MS` (`30 ms`) of continuous `HIGH` before breaking out of the pre-sleep wait loop. |
| 4 | **minor** | `firmware-button-box/src/main.cpp:88-100`, `133-146` | When a tap occurs after `BOUNCE_LOCKOUT_MS` (`50 ms`) but inside `RAPID_TAP_COOLDOWN_MS` (`150 ms`), `btnActive` arms while `BTN_STATUS_PRESSED`/`LOCKED_ATTEMPT` is suppressed; releasing later still emits `BTN_STATUS_RELEASED` (and holding emits `BTN_STATUS_LONG_PRESS`) for an unreported press. | Track `bool pressEventSent` (set on emitted `PRESSED`/`LOCKED_ATTEMPT` and `wokeFromGpio`) and gate `BTN_STATUS_RELEASED` on `pressEventSent`. |
| 5 | **minor** | `firmware-button-box/src/main.cpp:175-176` | `bool wokeFromGpio = (wakeup_reason == ESP_SLEEP_WAKEUP_GPIO) || (digitalRead(BUTTON_PIN) == LOW)` sets `UPSTREAM_FLAG_WOKE_GPIO` even on a cold power-on boot if the button is held LOW during power-up. | Seed `btnActive` when `(wakeup_reason == ESP_SLEEP_WAKEUP_GPIO) || (digitalRead(BUTTON_PIN) == LOW)`, but pass `(wakeup_reason == ESP_SLEEP_WAKEUP_GPIO)` for `UPSTREAM_FLAG_WOKE_GPIO`. |
| 6 | **minor** | `firmware-receiver/src/serial_protocol.cpp:549` & file size (`787` L) | `LOCK_OTHERS:` parses the target ID with `.toInt()` instead of `parseValidBoxId(...)`, so a malformed token (`LOCK_OTHERS:abc`) resolves to `0` and locks all boxes. Also, `serial_protocol.cpp` is `787` lines (13 lines below the `800`-line hard ceiling). | Validate `LOCK_OTHERS:` with `parseValidBoxId(...)` and split `serial_protocol.cpp` into command-group modules (`serial_commands_*.cpp`) before adding new commands. |

---

## Doc / DoD Checklist

- [x] **Binary struct & protocol parity (`6 B` upstream, `12 B` downstream):** `button_box_packet_t` (`6` B, `static_assert`) and `receiver_packet_t` (`12` B, `static_assert`), `ButtonEventStatus` (`0..4`), `ReceiverPacketCmd` (`1..9`), `ButtonAnimMode` (`0..10`), and bitflags (`PKT_FLAG_*`, `UPSTREAM_FLAG_*`) are byte-for-byte identical in `firmware-button-box/include/main.h` and `firmware-receiver/include/main.h`.
- [x] **Bidirectional v1/v2 backward compatibility:** Receiver `onDataRecv` (`firmware-receiver/src/espnow_transport.cpp:150-164`) accepts `len >= 2`, zero-pads `EspNowRxItem`, and gates `fw_*` / `seq` dedup on `item.packetLen >= sizeof(button_box_packet_t)` (`firmware-receiver/src/device_registry.cpp:535`). Button Box v2.0 `onDataRecv` (`firmware-button-box/src/espnow_link.cpp:140-153`) accepts `len >= 6` and zero-pads `brightness`/`param`/`flags`. Legacy v1 Button Box (`len >= 6`) also accepts `12` B v2 Hub packets.
- [x] **Zero breaking changes to Host App:** `host-app/src-tauri/src/serial.rs:277` strictly matches `BOX_ID:<id>:STATUS:<status>`; new lines (`BOX_ID:<id>:FW:<maj>.<min>`, `BOX_ID:<id>:EVENT:RELEASED|LONG_PRESS`, `SYSTEM_MSG:SLEEP_*|ENTER_OTA_SENT|BRIGHTNESS*|PARAM*`) are safely passed to `serial-rx` and update `lastSeen` / `lastPingTime` in `host-app/src/hooks/devices/useDeviceRegistry.ts:163-170` without triggering unintended button presses or macros.
- [x] **Deep-sleep `PKT_FLAG_PING_ECHO` & power safety:** `lastActivityTime` is skipped when `isPingEcho && !hasConfigChanged(packet)` (`firmware-button-box/src/espnow_link.cpp:181-185`). `gpio_hold_dis((gpio_num_t)LED_PIN)` runs in `setup()` (`firmware-button-box/src/main.cpp:155`) and `initLeds()` (`firmware-button-box/src/led_engine.cpp:181`) prior to `FastLED.addLeds`; `FastLED.setMaxPowerInVoltsAndMilliamps(5, 500)` is set (`firmware-button-box/src/led_engine.cpp:183`); `gpio_hold_en((gpio_num_t)LED_PIN)` runs before `esp_deep_sleep_start()` (`firmware-button-box/src/main.cpp:255`); and the `2000 ms` stuck-LOW guard prevents boot-loops (`firmware-button-box/src/main.cpp:238-248`).
- [x] **Input latency & edge-case safety:** Instant leading-edge falling-edge trigger on `GPIO 3` (`firmware-button-box/src/main.cpp:79-99`), `50 ms` bounce lockout, `150 ms` rapid-tap cooldown, `30 ms` release debounce (`BTN_STATUS_RELEASED`), `1000 ms` `BTN_STATUS_LONG_PRESS`, offline OTA hold (`3..10 s`, gated by `!connectionEstablished`), and `ESP_SLEEP_WAKEUP_GPIO` fast wake (`delay(500)` skipped, FSM seeded pressed).
- [x] **OTA & Rollback safety:** `board_build.partitions = min_spiffs.csv` configured (`firmware-button-box/platformio.ini:16`); pre-existing compiled `firmware.bin` (`1,098,448` B) fits comfortably inside dual ~`1.9` MB OTA slots; `confirmOtaBootValid()` calls `esp_ota_mark_app_valid_cancel_rollback()` after full setup (`firmware-button-box/src/main.cpp:198`); SoftAP `QuestHub-Box-<id|MAC>` enforces `5 min` idle reboot + `3 s` post-release cancel; source MAC filtered (`memcmp(src_mac, receiverMac, 6) == 0`, `firmware-button-box/src/espnow_link.cpp:143`).
- [x] **File size ceiling (`< 800` lines):** All firmware files are under `800` lines (`serial_protocol.cpp` is `787` L; `device_registry.cpp` `587` L; `led_engine.cpp` `375` L; `espnow_link.cpp` `286` L; `ota_mode.cpp` `283` L; `main.cpp` `271` L).
- [ ] **Documentation parity (deferred to Close step per workflow):** `docs/en/03_serial_protocol.md`, `docs/en/features/02-receiver-hub-firmware.md`, and `docs/en/features/03-button-box-firmware.md` still reflect v1 (`2` B / `6` B structs, `CMD` `1..5`, `ANIM` `0..5`) and should be updated by `spec-writer` before Close & Russian translation.

---

## Verification Run

- `cd host-app && npm run build` → **PASS** (`tsc && vite build`, `2166` modules, `1.15s`)
- `cd host-app/src-tauri && cargo check` → **PASS** (`0.47s`, `0` warnings)
- `cd firmware-button-box && pio run` / `cd firmware-receiver && pio run` → **BLOCKED IN SANDBOX** (`FileExistsError: [Errno 17] File exists: '/Users/.../.platformio'` in PlatformIO telemetry initialization). Pre-existing `.pio/build/` artifacts from `18:28` are present on disk (`firmware-button-box/.pio/build/esp32-c3-devkitm-1/firmware.bin` = `1,098,448` B; `firmware-receiver/.pio/build/esp32dev/firmware.bin` = `1,691,808` B); re-run `pio run` outside sandbox and execute physical OTA + deep-sleep hardware smoke tests after applying Finding #1.
- `wc -l firmware-button-box/... firmware-receiver/...` → **PASS** (all files `<= 787` lines).

---

## Architectural Notes & Suggested Tech-Debt Entries

- **Bootloader Rollback Behavior:** `firmware-button-box/src/ota_mode.cpp:91` properly calls `esp_ota_mark_app_valid_cancel_rollback()`, and `firmware.map` confirms `libapp_update.a` linkage. Note that standard prebuilt `arduino-esp32` bootloaders ship with `CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE` disabled by default (`isOtaPendingVerify()` safely returns `false`). Automatic bootloader rollback on a broken OTA image only triggers if flashed with a rollback-enabled bootloader; manual recovery via the `10 s` offline hold into SoftAP OTA remains available as long as `setup()` reaches `loop()`.
- **TD candidate:** Split `firmware-receiver/src/serial_protocol.cpp` (`787` L) — `firmware-receiver/src/serial_protocol.cpp` — approaching the `800`-line hard ceiling (`600`-line soft warning exceeded) — extract command handlers into `serial_commands_config.cpp` and `serial_commands_stage.cpp` (also fixing `LOCK_OTHERS:` `parseValidBoxId` validation).
- **TD candidate:** Update firmware protocol docs for v2.0 — `docs/en/03_serial_protocol.md`, `docs/en/features/02-receiver-hub-firmware.md`, `docs/en/features/03-button-box-firmware.md` — sync `6` B / `12` B structs, opcodes `1..9`, animations `0..10`, OTA mode, and NVS `brt_<id>` key prior to Close.

## Memory Notes

- **New/changed terms:**
  - `PKT_FLAG_PING_ECHO` (`0x01`), `PKT_FLAG_SUPPRESS_FLASH` (`0x02`), `UPSTREAM_FLAG_LOCKED` (`0x01`), `UPSTREAM_FLAG_WOKE_GPIO` (`0x02`), `UPSTREAM_FLAG_OTA_PENDING` (`0x04`).
  - Upstream `button_box_packet_t` expanded from `2` B to `6` B (`box_id`, `status`, `seq`, `fw_major=2`, `fw_minor=0`, `flags`); `ButtonEventStatus` adds `BTN_STATUS_RELEASED = 3` and `BTN_STATUS_LONG_PRESS = 4`.
  - Downstream `receiver_packet_t` expanded from `6` B to `12` B (`brightness`, `param`, `flash_duration_10ms`, `flash_repeats`, `flags`, `reserved`); `ReceiverPacketCmd` adds `CMD_FLASH = 6`, `CMD_SLEEP = 7`, `CMD_SET_SLEEP = 8`, `CMD_ENTER_OTA = 9`; `ButtonAnimMode` adds `ANIM_PROGRESS = 6`..`ANIM_CONFETTI = 10` (`ANIM_MAX = 10`).
  - Hub ASCII commands added in `firmware-receiver/src/serial_protocol.cpp`: `SLEEP_ALL`, `SLEEP:<id>`, `SET_SLEEP_TIMEOUT:[<id>:]<min>`, `ENTER_OTA:<id>`, `SET_BRIGHTNESS:[<id>:]<val>`, `SET_PARAM_ALL:<val>`, `SET_PARAM:<id>:<val>`, `FLASH:<id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]`; Hub emits `BOX_ID:<id>:FW:<maj>.<min>`, `BOX_ID:<id>:EVENT:RELEASED`, and `BOX_ID:<id>:EVENT:LONG_PRESS`.
- **Decisions:**
  - `firmware-button-box` refactored from monolithic `main.cpp` into 4 modules (`main.cpp`, `espnow_link.{h,cpp}`, `led_engine.{h,cpp}`, `ota_mode.{h,cpp}`) and switched to `min_spiffs.csv` dual-OTA partition layout (`1.9` MB slots).
  - SoftAP OTA (`QuestHub-Box-<id|MAC>`) uses passwordless local AP on Channel 6 triggered via `ENTER_OTA:<id>` or `10 s` offline button hold (`!connectionEstablished`), with `5 min` inactivity reboot and `3 s` post-release button exit.
- **Gotchas:**
  - `firmware-receiver/src/serial_protocol.cpp` is at `787` lines (just under `800` L ceiling); `firmware-receiver/src/device_registry.cpp` persists new NVS key `brt_<id>`.
  - `firmware-button-box` uses `idle_core_mask = (1 << portNUM_PROCESSORS) - 1` on TWDT; `UPLOAD_FILE_WRITE` in `ota_mode.cpp` must yield (`delay(1)`) or adjust `idle_core_mask` if uploads exceed `10 s` without TCP idle gaps.
- **Code map changes:**
  - Added `firmware-button-box/src/{espnow_link,led_engine,ota_mode}.{h,cpp}`; shrunk `firmware-button-box/src/main.cpp` (`498` L -> `271` L).
  - Updated `firmware-receiver/include/main.h`, `firmware-receiver/src/{espnow_transport.{h,cpp},device_registry.{h,cpp},serial_protocol.cpp}`.
- **Stale memory:**
  - `docs/memory-bank/features/02-receiver-hub-firmware.md`, `docs/memory-bank/features/03-button-box-firmware.md`, and `docs/memory-bank/conventions-and-patterns.md` §6 still cite `2` B / `6` B structs, `CMD` `1..5`, `ANIM` `0..5`, and old line counts (`main.cpp` `498` L, `serial_protocol.cpp` `588` L, `device_registry.cpp` `507` L) — needs `memory-bank-curator` update after firmware changes settle.
