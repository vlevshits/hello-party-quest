# 03 — Button Box Firmware — Implementation Memory

**Docs:** [EN](../../en/features/03-button-box-firmware.md) · [RU](../../ru/features/03-button-box-firmware.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [03 Serial Protocol](../../en/03_serial_protocol.md) · [06 Troubleshooting](../../en/06_troubleshooting.md) · **Status:** implemented

## 1. Summary
Modular 4-unit Arduino/ESP-IDF (`>=5.1`) firmware (`FW v2.0`) for wireless **ESP32-C3 (`esp32-c3-devkitm-1`)** player button boxes (`firmware-button-box/`). Each box triggers on the instant leading edge of an active-LOW switch on `GPIO 3` (`< 1 ms` latency, `delay(1)` loop), drives 32 WS2812 LEDs on `GPIO 4` via `FastLED` (`5 V / 500 mA` power limit, `16 ms` ~60 FPS pacer) across 11 animations (`0..10`) and 5 transient states (`STATE_PRESSED`, `STATE_LOCKED`, `STATE_SUCCEEDED`, `STATE_FAILED`, `STATE_CUSTOM_FLASH`), exchanges FreeRTOS-queued `6`B / `12`B ESP-NOW frames on Wi-Fi Channel 1 with `DE:AD:BE:EF:32:01`, includes an on-demand SoftAP HTTP OTA portal on `min_spiffs.csv` dual `1.9 MB` partitions, and enters GPIO-wakeable deep sleep with `RTC_DATA_ATTR` state retention.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Build config | `firmware-button-box/platformio.ini`, `firmware-button-box/src/idf_component.yml` | `board = esp32-c3-devkitm-1`, `board_build.partitions = min_spiffs.csv` (dual `1.9 MB` OTA slots), `ARDUINO_USB_MODE=1`, `ARDUINO_USB_CDC_ON_BOOT=1`, `fastled/FastLED @ ^3.6.0`, `idf: '>=5.1'` |
| Header / structs | `firmware-button-box/include/main.h` (`132`L) | `BUTTON_PIN` (`3`), `LED_PIN` (`4`), `NUM_LEDS` (`32`), `FW_VERSION_MAJOR` (`2`), `FW_VERSION_MINOR` (`0`), `DEFAULT_SLEEP_TIMEOUT_MIN` (`10`), `DEFAULT_BRIGHTNESS` (`200`), `PKT_FLAG_*`, `UPSTREAM_FLAG_*`, `button_box_packet_t` (`6`B), `receiver_packet_t` (`12`B), `ButtonEventStatus` (`0..4`), `ReceiverPacketCmd` (`1..9`), `ButtonAnimMode` (`0..10`), `LedState` |
| Main & input FSM | `firmware-button-box/src/main.cpp` (`289`L) | `RTC_DATA_ATTR` globals, `initWatchdog()` (`10 s`, `.idle_core_mask = 0`), `pollButtonFsm()` (leading-edge `< 1 ms`, `50 ms` bounce, `150 ms` rapid-tap cooldown, `30 ms` release, `1000 ms` long-press, `3..10 s` offline OTA hold), `setup()`, `loop()`, `goToSleep()` |
| ESP-NOW link | `firmware-button-box/src/espnow_link.{h,cpp}` (`20`/`288`L) | `initWiFi()` (`WiFi.disconnect()` + Ch. 1 + `WIFI_PS_NONE`), `initESPNow()` (`ESPNOW_QUEUE_DEPTH = 8`), `sendStatusEvent()`, `onDataRecv()` (`len >= 6`, source MAC check), `onDataSent()`, `processEspNowEvents()` (opcodes `1..9`, `hasConfigChanged()`, `PKT_FLAG_PING_ECHO` preservation) |
| LED engine | `firmware-button-box/src/led_engine.{h,cpp}` (`17`/`376`L) | `initLeds()` (`gpio_hold_dis` + `setMaxPowerInVoltsAndMilliamps(5, 500)`), `enterLedState()`, `triggerCustomFlash()`, `clearLedsImmediate()`, `handleLEDAnimation()` (`16 ms` pacer, pure-black guard, 11 shaders, cardinal offline indicator), `renderOtaHoldProgress()`, `renderOtaMode()`, `flashOtaStatus()` |
| OTA portal | `firmware-button-box/src/ota_mode.{h,cpp}` (`11`/`284`L) | `isOtaPendingVerify()`, `confirmOtaBootValid()` (`esp_ota_mark_app_valid_cancel_rollback()`), `enterOtaMode()` (SoftAP `QuestHub-Box-<id|MAC>` on Ch. 6 `192.168.4.1`, `WebServer(80)` `GET /`, `POST /update`, `POST /reboot`, `5 min` idle reboot, `3 s` post-release cancel) |
| Persistence | ESP32-C3 RTC Slow Memory (`RTC_DATA_ATTR`) | Retains `isLocked`, `ledR/G/B` (`0,128,255`), `boxId` (`0`), `animMode` (`ANIM_BREATHING`), `ledBrightness` (`200`), `animParam` (`0`), `sleepTimeoutMin` (`10`), `packetSeq` (`0`) across deep sleep |
| Tests | `firmware-button-box/test/README` | No automated PlatformIO unit tests yet (precompiled `firmware.bin` ~`1,098,448` B / `54.0%` Flash on `min_spiffs.csv`) |

## 3. Key Flows
1. **Cold Boot vs Deep-Sleep GPIO Wake (`setup()`)**:
   - Captures `esp_sleep_get_wakeup_cause()` immediately, calls `gpio_hold_dis((gpio_num_t)LED_PIN)`, and skips `delay(500)` on `ESP_SLEEP_WAKEUP_GPIO`.
   - Initializes `BUTTON_PIN` (`INPUT_PULLUP`), `initLeds()`, `initWiFi()` (`WiFi.disconnect()`, Ch. 1, `WIFI_PS_NONE`), `initESPNow()`, and `initWatchdog()` (`10 s`, `.idle_core_mask = 0`).
   - If `wokeFromGpio || digitalRead(BUTTON_PIN) == LOW`, seeds `btnActive = true` and `pressEventSent = true` (preventing hold/release double-triggers in `loop()`), enters `STATE_PRESSED` or `STATE_LOCKED`, and sends `sendStatusEvent(..., wokeFromGpio)` (`UPSTREAM_FLAG_WOKE_GPIO` set only on actual GPIO sleep wake). Otherwise sends `BTN_STATUS_ANNOUNCE`.
   - Calls `confirmOtaBootValid()` once setup completes.
2. **Instant Leading-Edge Input FSM (`pollButtonFsm`)**:
   - Triggers on the first `LOW` sample after `BOUNCE_LOCKOUT_MS` (`50 ms`) in `delay(1)` loop (`< 1 ms` latency).
   - Emits `BTN_STATUS_PRESSED` / `BTN_STATUS_LOCKED_ATTEMPT` and sets `pressEventSent = true` only when `RAPID_TAP_COOLDOWN_MS` (`150 ms`) has elapsed and state is neither `STATE_PRESSED` nor `STATE_LOCKED`.
   - Holding `>= 1000 ms` emits `BTN_STATUS_LONG_PRESS`. When `!connectionEstablished`, holding `3..10 s` renders `renderOtaHoldProgress()` and enters `enterOtaMode()` at `10 s`.
   - Releasing requires `RELEASE_STABLE_MS` (`30 ms`) continuous `HIGH`; emits `BTN_STATUS_RELEASED` only if `pressEventSent == true`.
3. **ESP-NOW Queues, Source Filtering & `PKT_FLAG_PING_ECHO` (`espnow_link.cpp`)**:
   - `onDataRecv` enforces `len >= 6` (zero-padding v1 `6`B hub packets into `12`B `receiver_packet_t`) and drops frames whose `src_mac != receiverMac` (`DE:AD:BE:EF:32:01`).
   - `processEspNowEvents()` resets `lastActivityTime` only when `!isPingEcho || hasConfigChanged(packet)` so periodic `ANNOUNCE` echoes never defeat sleep timeouts.
   - `preserveTransientState` prevents delayed `PKT_FLAG_PING_ECHO` replies from cutting off active `STATE_PRESSED` / `STATE_SUCCEEDED` / `STATE_FAILED` / `STATE_LOCKED` / `STATE_CUSTOM_FLASH` flashes.
   - Handles opcodes `1..9`: `1..5` update `(ledR, ledG, ledB, animMode, ledBrightness, animParam)` and lock state (`PKT_FLAG_SUPPRESS_FLASH` skips transient success/locked flashes); `CMD_FLASH` (`6`) triggers `triggerCustomFlash()`; `CMD_SLEEP` (`7`) sets `sleepRequested`; `CMD_SET_SLEEP` (`8`) sets `sleepTimeoutMin`; `CMD_ENTER_OTA` (`9`) sets `otaRequested`.
4. **LED Engine (`led_engine.cpp`)**:
   - `handleLEDAnimation()` checks timeouts every `loop()` (`STATE_PRESSED` `1500 ms` → `STATE_FAILED`, `STATE_SUCCEEDED` `350 ms`, `STATE_FAILED` `700 ms`, `STATE_LOCKED` `500 ms`, `STATE_CUSTOM_FLASH`) and pushes `FastLED.show()` on a `16 ms` (~60 FPS) pacer.
   - `renderIdleAnimation()` enforces a pure-black `(0, 0, 0)` guard across all 11 modes (`ANIM_BREATHING..ANIM_CONFETTI`), scales brightness by `ledBrightness`, and pulses dim red on cardinal pixels `{0, 8, 16, 24}` every `2000 ms` when `!connectionEstablished && (ledR | ledG | ledB) != 0`.
5. **Hardened Deep Sleep (`goToSleep()`)**:
   - After `sleepRequested` or `sleepTimeoutMin * 60000 ms` inactivity (`sleepTimeoutMin == 0` disables auto-sleep), waits for `RELEASE_STABLE_MS` (`30 ms`) continuous `HIGH` (aborting after `2000 ms` if stuck `LOW` to prevent boot-loops).
   - Clears LEDs, drives `LED_PIN` `LOW` with `gpio_hold_en((gpio_num_t)LED_PIN)`, tears down ESP-NOW/Wi-Fi, configures `BUTTON_PIN` internal pull-up + `ESP_GPIO_WAKEUP_GPIO_LOW`, and enters deep sleep.
6. **Wireless SoftAP OTA (`ota_mode.cpp`)**:
   - Tears down ESP-NOW/STA and opens passwordless AP `QuestHub-Box-<id>` (or `QuestHub-Box-<MAC[4..5]>` if unassigned) on Channel 6 (`192.168.4.1`) serving `GET /`, `POST /update` (`Update` with `esp_task_wdt_reset()` and `delay(1)` yield every `32 ms` LED update), and `POST /reboot`.
   - Reboots automatically after `5 min` HTTP inactivity or `3 s` post-release button hold.

## 4. Invariants & Business Rules
- `GPIO 3` is an RTC-capable pin on ESP32-C3 (`GPIO 0–5` support `esp_deep_sleep_enable_gpio_wakeup` on C3); moving `BUTTON_PIN` above `GPIO 5` breaks deep-sleep wakeup.
- `gpio_hold_dis((gpio_num_t)LED_PIN)` must run before `FastLED.addLeds` on wake, and `gpio_hold_en((gpio_num_t)LED_PIN)` must run before `esp_deep_sleep_start()`, preventing LED ring ghost-glow/leakage during sleep.
- Partition migration to `min_spiffs.csv` requires a one-time USB flash (`pio run -t upload`) per button box before wireless SoftAP OTA can be used.
- `initWatchdog()` must keep `.idle_core_mask = 0` on ESP-IDF v5 / Arduino Core 3.x so single-core `IDLE0` does not panic during >10 s SoftAP OTA uploads.

## 5. Decisions
- [ADR-002](../decisions.md#adr-002): Hardcoded hub MAC `DE:AD:BE:EF:32:01` on Channel 1; standardized on ESP32-C3.
- [ADR-008](../decisions.md#adr-008): Deep sleep with `RTC_DATA_ATTR` state retention and immediate wake-press forwarding.
- [ADR-023](../decisions.md#adr-023): `6`B/`12`B extensible ESP-NOW protocol, v1/v2 coexistence, and on-demand SoftAP OTA on `min_spiffs.csv`.

## 6. Gotchas & Known Limitations
- **Partition Migration & Rollback Nuance:** See [GOT-028](../gotchas.md#got-028) — switching from the default single-app partition table to `min_spiffs.csv` requires one-time USB flashing per box, and standard prebuilt `arduino-esp32` bootloaders ship with `CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE` disabled by default (`isOtaPendingVerify()` returns `false`, leaving manual `10 s` offline-hold OTA recovery available whenever `setup()` reaches `loop()`).
- Pending physical on-device smoke tests outside sandbox: SoftAP OTA upload end-to-end, `min_spiffs.csv` USB migration on all physical boxes, and GPIO deep-sleep wake latency.

## 7. Extension Points
- Add new idle LED shaders by appending to `ButtonAnimMode` in both `firmware-button-box/include/main.h` and `firmware-receiver/include/main.h`, `ButtonAnimationMode` in `host-app/src/types/enums.ts`, `parseAnimMode`/`getAnimName` in `firmware-receiver/src/device_registry.cpp`, and `renderIdleAnimation()` in `firmware-button-box/src/led_engine.cpp`.
- Add PlatformIO unit tests in `firmware-button-box/test/` for `hasConfigChanged()` and input FSM debounce/cooldown edge cases.

_Last curated: 2026-11-28 (Button Box v2.0 Lock-Ready modular firmware + OTA)_
