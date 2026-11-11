# Button Box Firmware

> **Status:** Implemented · **Code:** `firmware-button-box/include/main.h`, `firmware-button-box/src/main.cpp`, `firmware-button-box/platformio.ini` · **Related:** [01 Architecture](../01_architecture.md), [03 Serial Protocol](../03_serial_protocol.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Battery-optimized Arduino/ESP-IDF (`>= 5.1`) firmware for wireless **ESP32-C3 (`esp32-c3-devkitm-1`)** player button boxes. Each unit debounces an active-LOW arcade dome switch on `GPIO 3`, drives a 32-LED `WS2812` ring on `GPIO 4` via `FastLED` across 6 standby shaders and 4 status flashes, communicates over Channel 1 ESP-NOW with `DE:AD:BE:EF:32:01`, and enters GPIO-wakeable deep sleep after 10 minutes of inactivity.

## 2. User Experience
- **Operator Console (iPad / Mac):** Displays live press/lock states, customizes per-box or global RGB colors and animations, and triggers 6-second white `CIRCLE` identification strobes (`PROBE:<id>`).
- **Spectator Projector:** Reacts within milliseconds to physical button presses forwarded through the Receiver Hub.
- **Hardware Feedback:**
  - **6 Idle / Scene Animations (`ButtonAnimMode`):** `0 = BREATHING` (`beatsin8(16, 18, 100)` sine wave), `1 = STILL` (solid fill), `2 = CIRCLE` (6-LED orbiting comet), `3 = RAINBOW` (rotating HSV spectrum), `4 = SPARKLE` (dimmed base + white twinkles), `5 = PULSE` (`1000 ms` double heartbeat).
  - **4 Transient Press Flashes (`LedState`):** Warm white/amber `255,230,150` while awaiting hub ACK (`STATE_PRESSED`), bright green `0,255,0` on ACK (`STATE_SUCCEEDED`, `1000 ms`), red blink on delivery timeout (`STATE_FAILED`, `1000 ms`), or solid red `255,0,0` when pressed while locked (`STATE_LOCKED`, `1500 ms`).

## 3. Rules & Behaviour
- **Input Debounce & Hardware Rate-Limit:** `BUTTON_PIN` (`GPIO 3`, `INPUT_PULLUP`) uses a `50 ms` debounce window (`debounceDelay = 50`). Presses are accepted only when `currentLedState == STATE_IDLE`, creating a natural ~`1.0–1.5 s` post-press cooldown during transient flashes.
- **Press & Delivery Timeout:** An unlocked press sends `button_box_packet_t { boxId, status = 1 }`, sets `expectingResponse = true`, and enters `STATE_PRESSED`. Receiving `command == 3` (`UNLOCK`) or `4` (`CONFIRM_SUCCESS`) transitions to `STATE_SUCCEEDED` (`1000 ms` green); if no response arrives within `1500 ms`, the ring flashes `STATE_FAILED` (`1000 ms` red) before returning to `STATE_IDLE`. A press while `isLocked == true` sends `status = 2` (`LOCKED_ATTEMPT`) and shows `STATE_LOCKED` (`1500 ms` red).
- **Keepalive Announce:** Transmits `sendAnnounce()` (`status = 0`) every `5000 ms` while awake so the hub tracks presence and pushes configuration updates.
- **Deep Sleep & Instant Wake-Press (`goToSleep`):** After `INACTIVITY_TIMEOUT = 600,000 ms` (10 min) with no button presses or incoming ESP-NOW packets, the box clears LEDs, disables Wi-Fi, arms `esp_deep_sleep_enable_gpio_wakeup(1ULL << 3, ESP_GPIO_WAKEUP_GPIO_LOW)`, and enters deep sleep. On GPIO wake (`ESP_SLEEP_WAKEUP_GPIO` or `GPIO 3 == LOW`), `setup()` immediately calls `sendPressEvent()` so the waking tap counts as a live buzz.

## 4. Configuration & Persistence
| Constant / Variable | Location | Value / Default | Persistence |
| :--- | :--- | :--- | :--- |
| `BUTTON_PIN` / `LED_PIN` | `include/main.h` | `GPIO 3` (RTC wake-capable) / `GPIO 4` | Compile-time (`GPIO 0–5` required for C3 wake). |
| `NUM_LEDS` | `include/main.h` | `32` (`4 × 8` WS2812 `GRB`, initial brightness `50`) | Compile-time (`FastLED @ ^3.6.0`). |
| `INACTIVITY_TIMEOUT` | `include/main.h` | `600000 ms` (`10 min`) | Compile-time. |
| `boxId`, `ledR/G/B`, `animMode`, `isLocked` | `src/main.cpp` | `0`, `(0, 128, 255)`, `0` (`BREATHING`), `false` | `RTC_DATA_ATTR` (survives deep sleep; resets on full power loss, then re-synced by hub). |

## 5. Technical Architecture
```mermaid
stateDiagram-v2
  [*] --> STATE_IDLE: "Boot / RTC Restore"
  STATE_IDLE --> STATE_PRESSED: "GPIO 3 LOW (Unlocked)"
  STATE_IDLE --> STATE_LOCKED: "GPIO 3 LOW (isLocked)"
  STATE_PRESSED --> STATE_SUCCEEDED: "Hub ACK (cmd 3 or 4)"
  STATE_PRESSED --> STATE_FAILED: "Timeout > 1500 ms"
  STATE_SUCCEEDED --> STATE_IDLE: "After 1000 ms"
  STATE_FAILED --> STATE_IDLE: "After 1000 ms"
  STATE_LOCKED --> STATE_IDLE: "After 1500 ms"
  STATE_IDLE --> DeepSleep: "Idle > 600000 ms"
  DeepSleep --> STATE_PRESSED: "GPIO 3 Wake Press"
```

## 6. Localization
- Pure embedded C++ firmware with no text UI; animation mode names map to `animBreathing`, `animStill`, `animCircle`, `animRainbow`, `animSparkle`, and `animPulse` in `host-app/src/hooks/useI18n.ts`.

## 7. Limitations & Edge Cases
- **Local `CMD_LOCK` Solid Red & Hub Soft-Lock Workaround:** On `firmware-button-box` (kept untouched), `command == 2` (`LOCK`) sets `isLocked = true` and `handleLEDAnimation()` forces solid red `(255,0,0)`. For scenes requiring custom locked colors or blackouts (`PAUSE_ALL` amber, `HIGHLIGHT_WINNER` dim losers, `SOLO_ACTIVE` / `PROBE` blackouts, `Simon` playback), `firmware-receiver` uses **Custom-RGB Soft Lock** (`command == 3` with custom RGB + Hub-side press rejection and a `350 ms` `CMD_LOCK` flash).
- **`500 ms` Boot Delay on Deep-Sleep Wake ([TD-008](../../technical-debt.md)):** `setup()` runs an unconditional `delay(500)` before Wi-Fi/ESP-NOW initialization, adding `500 ms` latency to a wake-from-sleep button press.
- **Internal `connectionEstablished` Flag & `BOX_HARDWARE_ID`:** `#define BOX_HARDWARE_ID 1` in `main.h` is unreferenced (`boxId` starts at `0`, ignores `assigned_id == 0`, and receives `1..10` from the Hub), and `connectionEstablished = false` after 3 failed `onDataSent` ACKs (`failedPingCount >= 3`) is tracked internally without altering `handleLEDAnimation()` idle visuals.

## 8. Acceptance Checklist
- [ ] Pressing an unlocked button transmits `status = 1` on Channel 1 to `DE:AD:BE:EF:32:01` and flashes green (`STATE_SUCCEEDED`) for `1000 ms` upon hub ACK.
- [ ] All 6 `ButtonAnimMode` shaders (`0`–`5`) render smoothly across all 32 `WS2812` LEDs when selected from the host app.
- [ ] Leaving a box untouched for `10` minutes turns off all LEDs and enters deep sleep.
- [ ] Pressing `GPIO 3` during deep sleep wakes the ESP32-C3, retains `RTC_DATA_ATTR` colors/ID, and transmits the wake press automatically.
