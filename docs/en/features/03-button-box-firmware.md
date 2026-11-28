# Button Box Firmware

> **Status:** Implemented · **Code:** `firmware-button-box/include/main.h`, `firmware-button-box/src/main.cpp`, `firmware-button-box/src/espnow_link.{h,cpp}`, `firmware-button-box/src/led_engine.{h,cpp}`, `firmware-button-box/src/ota_mode.{h,cpp}`, `firmware-button-box/platformio.ini` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Battery-optimized modular 4-unit Arduino/ESP-IDF (`>= 5.1`) **FW v2.0** firmware for wireless **ESP32-C3 (`esp32-c3-devkitm-1`)** player button boxes (`min_spiffs.csv` dual `1.9 MB` OTA partitions). Each unit samples an active-LOW arcade switch on `GPIO 3` via an instant leading-edge FSM (`< 1 ms` latency), drives a `4 × 8` 32-LED `WS2812` ring on `GPIO 4` via `FastLED` (`5 V / 500 mA` power limit) across **11 shaders** and **5 transient states**, communicates over Channel 1 ESP-NOW (`WIFI_PS_NONE`) with `DE:AD:BE:EF:32:01`, guards execution with a `10 s` Task Watchdog, supports on-demand SoftAP Wireless OTA, and enters GPIO-wakeable deep sleep after configurable inactivity (`10 min` default).

## 2. User Experience
- **Operator Console (iPad / Mac):** Displays live press/release/long-press/lock states and `FW:2.0` version, customizes per-box or global RGB colors, animations (`0..10`), `anim_param`, global `brightness` (`1..255`), non-destructive `FLASH` bursts, sleep timeout (`CMD_SET_SLEEP`), forced sleep (`CMD_SLEEP`), 6-second white `CIRCLE` probes (`PROBE:<id>`), and remote OTA (`ENTER_OTA:<id>`).
- **Spectator Projector:** Reacts within milliseconds to physical leading-edge button presses forwarded through the Receiver Hub.
- **Hardware Feedback:**
  - **11 Idle / Scene Animations (`ButtonAnimMode` `0..10`):** `0 = BREATHING` (`beatsin8(16, 22, 125)`), `1 = STILL` (solid fill), `2 = CIRCLE` (6-LED orbiting comet), `3 = RAINBOW` (rotating HSV spectrum), `4 = SPARKLE` (dimmed base + white twinkles), `5 = PULSE` (double heartbeat), `6 = PROGRESS` (sub-pixel 0..32 LED bar via `animParam`), `7 = QUADRANTS` (4×8 LED blocks via 4-bit `animParam & 0x0F`), `8 = STROBE` (`35%` duty flash), `9 = CHASE_DUAL` (two opposite 5-LED comets), `10 = CONFETTI` (fading rainbow speckles). When `(ledR, ledG, ledB) == (0, 0, 0)`, all 11 modes render pure black.
  - **5 Transient Flashes (`LedState`):** Warm white/amber `(255, 230, 150)` while awaiting Hub ACK (`STATE_PRESSED`), crisp green `(0, 255, 0)` on ACK (`STATE_SUCCEEDED`, `350 ms`), red on delivery failure/timeout (`STATE_FAILED`, `700 ms`), red rejection flash `(255, 0, 0)` when pressed while locked (`STATE_LOCKED`, `500 ms`), and custom color bursts (`STATE_CUSTOM_FLASH` via `CMD_FLASH`).
  - **Offline Cardinal Indicator:** When `!connectionEstablished` (3 failed TX ACKs) and not blacked out (`(ledR | ledG | ledB) != 0`), pulses the 4 cardinal pixels `{0, 8, 16, 24}` in dim red (`24..90`) for `300 ms` every `2000 ms`.
  - **Wireless SoftAP OTA Visuals:** Holding an offline button past `3 s` sweeps a purple progress bar (`3 s..10 s`); inside OTA mode, a dual purple/cyan comet spins while idle, switches to a green progress bar during `.bin` upload, and flashes green/red `3×` on completion/error.

## 3. Rules & Behaviour
- **4-Unit Modular Architecture (`firmware-button-box/src/` + `include/main.h`):**
  - `main.cpp`: `RTC_DATA_ATTR` state, `setup()` / `loop()`, Task Watchdog, leading-edge `pollButtonFsm()`, and `goToSleep()`.
  - `espnow_link.{h,cpp}`: `WIFI_STA` Channel 1 with `esp_wifi_set_ps(WIFI_PS_NONE)`, `DE:AD:BE:EF:32:01` peer, source MAC validation (`memcmp(src_mac, receiverMac, 6) == 0`) with `len >= 6` legacy coexistence, FreeRTOS queues (`espNowRxQueue`, `espNowTxAckQueue`, depth `8`), and `processEspNowEvents()`.
  - `led_engine.{h,cpp}`: `FastLED` (`32` LEDs, `5 V / 500 mA` limit, `~60 FPS` `16 ms` non-blocking pacer), 11 animations, 5 transient states, offline cardinal pulse, and OTA shaders.
  - `ota_mode.{h,cpp}`: On-demand SoftAP HTTP OTA server (`QuestHub-Box-<id|MAC>` at `192.168.4.1`), rollback cancellation (`confirmOtaBootValid()`), `5 min` idle reboot, and `3 s` hold exit.
- **Instant Leading-Edge Input FSM (`pollButtonFsm` in `main.cpp`):**
  - `BUTTON_PIN` (`GPIO 3`, `INPUT_PULLUP`) triggers **immediately on the first `LOW` sample** (`< 1 ms` latency) once `(now - btnEdgeMs) >= BOUNCE_LOCKOUT_MS` (`50 ms`).
  - `RAPID_TAP_COOLDOWN_MS = 150 ms` and `currentLedState != STATE_PRESSED && currentLedState != STATE_LOCKED` rate-limit new `BTN_STATUS_PRESSED` (`1`) / `BTN_STATUS_LOCKED_ATTEMPT` (`2`) transmissions.
  - Holding continuously for `LONG_PRESS_MS = 1000 ms` emits `BTN_STATUS_LONG_PRESS` (`4`) once. Releasing stably (`HIGH` for `RELEASE_STABLE_MS = 30 ms` and `>= 50 ms` after press edge) emits `BTN_STATUS_RELEASED` (`3`) if a press event was sent.
- **Downstream Opcode Handling (`ReceiverPacketCmd` `1..9`) & `PKT_FLAG_*`:**
  - Opcodes `1..5` (`CMD_SET_COLOR`, `CMD_LOCK`, `CMD_UNLOCK`, `CMD_CONFIRM_SUCCESS`, `CMD_SET_CONFIG`) update `(ledR, ledG, ledB, animMode, ledBrightness, animParam)` (`brightness == 0` preserves current `ledBrightness`).
  - **`PKT_FLAG_PING_ECHO` (`0x01`) Deep-Sleep Fix & Transient Preservation:** `lastActivityTime = millis()` is only refreshed on RX when `!isPingEcho || hasConfigChanged(packet)`, preventing `5000 ms` `ANNOUNCE` echoes from indefinitely postponing deep sleep. `preserveTransientState` (`isPingEcho && (expectingResponse || (!changed && currentLedState != STATE_IDLE))`) prevents `ANNOUNCE` echoes from cutting off active transient flashes.
  - **`CMD_LOCK` (`2`) / `CMD_UNLOCK` (`3`) / `CMD_CONFIRM_SUCCESS` (`4`):** `isPressReply = expectingResponse && !isPingEcho` and `suppressFlash = (packet.flags & PKT_FLAG_SUPPRESS_FLASH) != 0`. `CMD_LOCK` sets `isLocked = true` and flashes `STATE_LOCKED` (`500 ms`) only when `isPressReply && !suppressFlash` (otherwise entering `STATE_IDLE` directly with custom RGB/animation). `CMD_UNLOCK`/`CMD_CONFIRM_SUCCESS` clear `isLocked` and flash `STATE_SUCCEEDED` (`350 ms`) only when `isPressReply && !suppressFlash`.
  - **`CMD_FLASH` (`6`):** Runs `triggerCustomFlash(r, g, b, dur10 * 10, repeats)` in `STATE_CUSTOM_FLASH` without altering standby RGB.
  - **`CMD_SLEEP` (`7`) / `CMD_SET_SLEEP` (`8`) / `CMD_ENTER_OTA` (`9`):** Sets `sleepRequested = true`, updates `sleepTimeoutMin` (`0` = disabled, `1..255` min), or sets `otaRequested = true`.
- **Deep Sleep, GPIO Hold & Anti-Bootloop Guard (`goToSleep`):**
  - Triggered by `sleepRequested` or `(sleepTimeoutMin > 0) && (now - lastActivityTime > sleepTimeoutMin * 60000 ms)`.
  - Waits up to `2000 ms` for `BUTTON_PIN == HIGH` continuously for `RELEASE_STABLE_MS` (`30 ms`); if stuck `LOW` for `>= 2000 ms`, aborts sleep and resets `lastActivityTime` (`anti-bootloop guard`).
  - Clears LEDs, drives `LED_PIN` `OUTPUT LOW` + `gpio_hold_en((gpio_num_t)LED_PIN)` (released on wake via `gpio_hold_dis` in `setup()` and `initLeds()`), de-inits ESP-NOW & Wi-Fi, enables `INPUT_PULLUP` + `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)`, and enters deep sleep.
  - `setup()` captures `esp_sleep_get_wakeup_cause()` immediately, skips `delay(500)` on `ESP_SLEEP_WAKEUP_GPIO`, seeds the leading-edge FSM (`btnActive = true`, `pressEventSent = true`) when waking from GPIO or held `LOW`, sends `BTN_STATUS_PRESSED`/`BTN_STATUS_LOCKED_ATTEMPT` with `wokeFromGpio`, and calls `confirmOtaBootValid()`.
- **Task Watchdog & On-Demand SoftAP OTA (`ota_mode.cpp`):**
  - `initWatchdog()` arms a `10 s` (`WDT_TIMEOUT_MS = 10000UL`) Task Watchdog with `.idle_core_mask = 0` and `.trigger_panic = true` (ESP-Arduino >= 3.0), fed across `loop()`, `goToSleep()`, `enterOtaMode()`, and `flashOtaStatus()`.
  - **Wireless OTA Entry:** Either `CMD_ENTER_OTA` (`9`) from the Hub or holding the button for `10 s` (`OTA_HOLD_TRIGGER_MS`) while offline (`!connectionEstablished`, purple progress bar starting at `3 s`). De-inits ESP-NOW, opens SoftAP `QuestHub-Box-<boxId>` (or `QuestHub-Box-<MAC4><MAC5>`) on Channel 6 (`192.168.4.1`, no password), serves `GET /`, `POST /update` (`Update.begin(UPDATE_SIZE_UNKNOWN)`), and `POST /reboot`. Reboots automatically after `5 min` (`300,000 ms`) HTTP inactivity or a `3 s` button hold (armed after `50 ms` release).
  - **Partition Migration Note:** Switching from single-app partitions to `min_spiffs.csv` (dual `1.9 MB` OTA partitions) requires a **one-time USB serial flash** (`pio run -t upload`); subsequent firmware updates can be delivered wirelessly over SoftAP OTA.

## 4. Configuration & Persistence
| Constant / Variable | Location | Value / Default | Persistence |
| :--- | :--- | :--- | :--- |
| `BUTTON_PIN` / `LED_PIN` | `include/main.h` | `GPIO 3` (RTC wake-capable) / `GPIO 4` | Compile-time (`GPIO 0–5` required for C3 wake). |
| `NUM_LEDS` / Power Cap | `include/main.h` / `led_engine.cpp` | `32` (`4 × 8` WS2812 `GRB`), `FastLED.setMaxPowerInVoltsAndMilliamps(5, 500)` | Compile-time (`FastLED @ ^3.6.0`). |
| `FW_VERSION_MAJOR` / `MINOR` | `include/main.h` | `2` / `0` | Compile-time (`FW v2.0`). |
| `DEFAULT_SLEEP_TIMEOUT_MIN` / `DEFAULT_BRIGHTNESS` | `include/main.h` | `10 min` / `200` | Defaults for `RTC_DATA_ATTR` (`sleepTimeoutMin`, `ledBrightness`). |
| `BOUNCE_LOCKOUT_MS` / `RAPID_TAP_COOLDOWN_MS` / `RELEASE_STABLE_MS` / `LONG_PRESS_MS` | `src/main.cpp` | `50 ms` / `150 ms` / `30 ms` / `1000 ms` | Compile-time input FSM timings. |
| `WDT_TIMEOUT_MS` / `OTA_IDLE_TIMEOUT_MS` / `OTA_EXIT_HOLD_MS` | `src/main.cpp` / `src/ota_mode.cpp` | `10000 ms` / `300000 ms` (`5 min`) / `3000 ms` | Compile-time watchdog & OTA timers. |
| `boxId`, `ledR/G/B`, `animMode`, `isLocked`, `ledBrightness`, `animParam`, `sleepTimeoutMin`, `packetSeq` | `src/main.cpp` | `0`, `(0, 128, 255)`, `0` (`BREATHING`), `false`, `200`, `0`, `10`, `0` | `RTC_DATA_ATTR` (survives deep sleep; resets on full power loss, then re-synced by hub). |
| Partition Table | `platformio.ini` | `min_spiffs.csv` (dual `1.9 MB` OTA slots) | Flash partition table (USB flash required once to switch). |

## 5. Technical Architecture
```mermaid
stateDiagram-v2
  [*] --> STATE_IDLE: "Boot / RTC Restore + confirmOtaBootValid()"
  STATE_IDLE --> STATE_IDLE: "Proactive CMD_LOCK (isPressReply == false)"
  STATE_IDLE --> STATE_PRESSED: "GPIO 3 Leading Edge (Unlocked, < 1 ms)"
  STATE_IDLE --> STATE_LOCKED: "GPIO 3 Leading Edge (isLocked, < 1 ms)"
  STATE_IDLE --> STATE_CUSTOM_FLASH: "CMD_FLASH"
  STATE_IDLE --> SoftAP_OTA: "CMD_ENTER_OTA or 10 s Offline Hold"
  STATE_PRESSED --> STATE_SUCCEEDED: "Hub ACK (cmd 3 or 4, !suppressFlash)"
  STATE_PRESSED --> STATE_FAILED: "Timeout > 1500 ms or Tx Fail"
  STATE_SUCCEEDED --> STATE_IDLE: "After 350 ms"
  STATE_FAILED --> STATE_IDLE: "After 700 ms"
  STATE_LOCKED --> STATE_IDLE: "After 500 ms"
  STATE_CUSTOM_FLASH --> STATE_IDLE: "After repeats * dur + gaps"
  STATE_IDLE --> DeepSleep: "CMD_SLEEP or Idle > sleepTimeoutMin (HIGH >= 30 ms)"
  DeepSleep --> STATE_PRESSED: "GPIO 3 Wake Press (!isLocked)"
  DeepSleep --> STATE_LOCKED: "GPIO 3 Wake Press (isLocked)"
  SoftAP_OTA --> [*]: "OTA Upload OK / 5 min Idle / 3 s Hold -> ESP.restart()"
```

## 6. Localization
- Pure embedded C++ firmware with a minimal English SoftAP OTA web UI (`Quest Hub Button Box OTA`); animation mode names map to `animBreathing`..`animConfetti` in `host-app/src/i18n/`.

## 7. Limitations & Edge Cases
- **One-Time USB Partition Migration:** Existing boxes flashed with `default.csv` must be flashed once via USB (`pio run -t upload`) to write the `min_spiffs.csv` dual `1.9 MB` OTA partition layout before wireless SoftAP OTA uploads can succeed.
- **Anti-Bootloop Sleep Guard:** If the arcade switch is mechanically stuck `LOW` when `sleepTimeoutMin` expires or `CMD_SLEEP` arrives, `goToSleep()` waits `2000 ms` for `30 ms` of continuous `HIGH` and aborts sleep rather than entering an instant-wake bootloop.
- **Offline OTA Hold Safety:** Holding the button for `10 s` only enters SoftAP OTA when `!connectionEstablished`, preventing accidental OTA entry during active gameplay.

## 8. Acceptance Checklist
- [ ] Pressing an unlocked button triggers `< 1 ms` leading-edge `PRESSED` (`status = 1`), emits `RELEASED` (`3`) on release and `LONG_PRESS` (`4`) at `1000 ms`, and flashes green (`STATE_SUCCEEDED`) for `350 ms` upon Hub ACK.
- [ ] All 11 `ButtonAnimMode` shaders (`0..10`) and `STATE_CUSTOM_FLASH` (`CMD_FLASH`) render smoothly at `~60 FPS` within the `5 V / 500 mA` `FastLED` power budget.
- [ ] Periodic `5000 ms` `ANNOUNCE` echoes carrying `PKT_FLAG_PING_ECHO` do not reset `lastActivityTime`, so an untouched box clears LEDs, holds `LED_PIN` LOW (`gpio_hold_en`), and enters deep sleep after `sleepTimeoutMin` minutes (unless `GPIO 3` is stuck `LOW` for `2000 ms`).
- [ ] Pressing `GPIO 3` during deep sleep wakes the ESP32-C3, skips `delay(500)`, retains `RTC_DATA_ATTR` state, and transmits the wake press with `UPSTREAM_FLAG_WOKE_GPIO` without double-firing.
- [ ] Entering SoftAP OTA (via `CMD_ENTER_OTA` or `10 s` offline hold) brings up `QuestHub-Box-<id|MAC>` at `192.168.4.1`, flashes `.bin` firmware, cancels rollback via `confirmOtaBootValid()` on reboot, and safely exits after `5 min` idle or `3 s` button hold.
