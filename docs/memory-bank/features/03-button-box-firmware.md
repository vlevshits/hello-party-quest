# 03 — Button Box Firmware — Implementation Memory

**Docs:** [EN](../../en/features/03-button-box-firmware.md) · [RU](../../ru/features/03-button-box-firmware.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [03 Serial Protocol](../../en/03_serial_protocol.md) · [06 Troubleshooting](../../en/06_troubleshooting.md) · **Status:** implemented

## 1. Summary
Battery-friendly Arduino/ESP-IDF (`>=5.1`) firmware for wireless **ESP32-C3 (`esp32-c3-devkitm-1`)** player button boxes (`firmware-button-box/`). Each box reads an active-LOW arcade button on `GPIO 3`, drives 32 daisy-chained WS2812 smart LEDs on `GPIO 4` via `FastLED` across 6 idle animations and 4 transient status flashes, exchanges packed ESP-NOW frames on Wi-Fi Channel 1 with `DE:AD:BE:EF:32:01`, and enters GPIO-wakeable deep sleep after 10 minutes of inactivity while retaining configuration in `RTC_DATA_ATTR` memory.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Build config | `firmware-button-box/platformio.ini`, `firmware-button-box/src/idf_component.yml` | `board = esp32-c3-devkitm-1`, `ARDUINO_USB_MODE=1`, `ARDUINO_USB_CDC_ON_BOOT=1`, `fastled/FastLED @ ^3.6.0`, `idf: '>=5.1'` |
| Header / structs | `firmware-button-box/include/main.h` | `BUTTON_PIN` (`3`), `LED_PIN` (`4`), `NUM_LEDS` (`32`), `INACTIVITY_TIMEOUT` (`600000`), `button_box_packet_t`, `receiver_packet_t`, `ButtonAnimMode`, `LedState` |
| Firmware main | `firmware-button-box/src/main.cpp` | `RTC_DATA_ATTR` (`isLocked`, `ledR/G/B`, `boxId`, `animMode`), `setup`, `loop`, `sendPressEvent`, `sendAnnounce`, `onDataSent`, `onDataRecv`, `handleLEDAnimation`, `goToSleep` |
| Persistence | ESP32-C3 RTC Slow Memory (`RTC_DATA_ATTR`) | Retains `boxId`, `ledR` (`0`), `ledG` (`128`), `ledB` (`255`), `animMode` (`0`), `isLocked` (`false`) across deep sleep |
| Tests | `firmware-button-box/test/README` | No automated PlatformIO unit tests yet |

## 3. Key Flows
1. **Cold Boot vs Deep-Sleep GPIO Wake (`setup()`)**:
   - Configures `BUTTON_PIN` (`GPIO 3`) as `INPUT_PULLUP` and initializes `FastLED` (`WS2812`, `GRB`, 32 LEDs, initial brightness `50`) with RTC-saved `CRGB(ledR, ledG, ledB)`.
   - Initializes Wi-Fi STA on Channel 1 (`esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE)`) and registers `receiverMac` (`DE:AD:BE:EF:32:01`) as an unencrypted ESP-NOW peer.
   - Checks `esp_sleep_get_wakeup_cause()`: if woken by `ESP_SLEEP_WAKEUP_GPIO` or `digitalRead(BUTTON_PIN) == LOW`, immediately fires `sendPressEvent()` (`status = 1` or `2`) so the wake press itself counts in gameplay! Otherwise sends `sendAnnounce()` (`status = 0`).
2. **Active Loop, Debounce & Keepalive (`loop()`)**:
   - Sends `sendAnnounce()` (`status = 0`) every `5000 ms` (`lastAnnounceTime`).
   - Debounces `BUTTON_PIN` with `debounceDelay = 50` ms; on falling edge while `currentLedState == STATE_IDLE`, resets `lastActivityTime`, enters `STATE_PRESSED` (warm white/yellow `255,230,150` up to `1500 ms` timeout → `STATE_FAILED`) or `STATE_LOCKED` (solid red `1500 ms`), and transmits `button_box_packet_t`.
3. **Downstream Command & Visual Status Engine (`onDataRecv` / `handleLEDAnimation`)**:
   - Receiving `receiver_packet_t` (6 bytes) resets `lastActivityTime` and updates `boxId` if `assigned_id != 0`.
   - `command == 3` (`UNLOCK`) or `4` (`CONFIRM_SUCCESS`) while `expectingResponse == true` transitions to `STATE_SUCCEEDED` (bright green `0,255,0` for `1000 ms`), then returns to `STATE_IDLE` running one of 6 `ButtonAnimMode` shaders: `ANIM_BREATHING` (`0`, `beatsin8`), `ANIM_STILL` (`1`), `ANIM_CIRCLE` (`2`, 6-LED comet), `ANIM_RAINBOW` (`3`, rotating `CHSV`), `ANIM_SPARKLE` (`4`, random white twinkles), or `ANIM_PULSE` (`5`, double lub-dub heartbeat).
4. **Power Management (`goToSleep()`)**: After `600,000 ms` (10 min) without button presses or incoming ESP-NOW packets, clears LEDs, turns off Wi-Fi, enables `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)`, and calls `esp_deep_sleep_start()`.

## 4. Invariants & Business Rules
- `GPIO 3` is an RTC-capable pin on ESP32-C3 (`GPIO 0–5` support `esp_deep_sleep_enable_gpio_wakeup` on C3); moving `BUTTON_PIN` above `GPIO 5` will break deep-sleep wakeup!
- Button presses during non-`STATE_IDLE` flashes (`STATE_PRESSED` 1.5 s, `STATE_SUCCEEDED` 1 s, `STATE_FAILED` 1 s, `STATE_LOCKED` 1.5 s) are ignored at `main.cpp` (`if (currentLedState == STATE_IDLE)`), acting as a ~1 s hardware rate-limiter after each press.
- `setup()` contains `delay(500)` before Wi-Fi/ESP-NOW init — keep this in mind when measuring wake-from-deep-sleep latency (~500 ms delay on wake press).

## 5. Decisions
- [ADR-002](../decisions.md#adr-002): Hardcoded hub MAC `DE:AD:BE:EF:32:01` on Channel 1; standardized on ESP32-C3.
- [ADR-008](../decisions.md#adr-008): 10-minute deep sleep with `RTC_DATA_ATTR` state retention and immediate wake-press forwarding.

## 6. Gotchas & Known Limitations
- **[GOT-002](../gotchas.md#got-002)**: `command == 2` (`LOCK`) does not update `ledR`/`ledG`/`ledB`/`animMode`, and `STATE_IDLE` forces solid red `CRGB(255, 0, 0)` whenever `isLocked` is true.
- **[GOT-007](../gotchas.md#got-007)**: `#define BOX_HARDWARE_ID 1` in `firmware-button-box/include/main.h` is unused (`boxId` starts at `0`), `packet.assigned_id == 0` is skipped in `onDataRecv`, and the comment in `goToSleep()` erroneously mentions `GPIO 9` instead of `BUTTON_PIN` (`GPIO 3`).
- `failedPingCount >= 3` sets `connectionEstablished = false` in `onDataSent`, but `handleLEDAnimation()` does not currently read `connectionEstablished` (contrary to `docs/en/03_serial_protocol.md` §5.3).

## 7. Extension Points
- Add new idle LED shaders by appending to `ButtonAnimMode` in both `firmware-button-box/include/main.h` and `firmware-receiver/include/main.h`, `ButtonAnimationMode` in `host-app/src/types/enums.ts`, `parseAnimMode`/`getAnimName` in `firmware-receiver/src/main.cpp`, and `handleLEDAnimation()` in `firmware-button-box/src/main.cpp` (plus widening `if (packet.anim_mode <= 5)`).

_Last curated: 2026-11-11 (memory bank bootstrap)_
