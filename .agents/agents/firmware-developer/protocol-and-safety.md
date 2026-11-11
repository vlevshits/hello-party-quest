# Firmware Protocol, Radio & Real-Time Safety Rules

1. **Binary Struct Parity**
   - Every ESP-NOW packet struct must use `__attribute__((packed))` with explicit fixed-width integers (`uint8_t`, `uint16_t`, `uint32_t`) identical between `firmware-receiver/` and `firmware-button-box/`.
   - Always check `len` in `OnDataRecv` before casting or `memcpy`-ing payloads; version or extend opcodes rather than silently mutating struct layouts.
2. **ISR & Callback Discipline (< 5 ms Target)**
   - Keep GPIO ISRs (`IRAM_ATTR`) and ESP-NOW / BLE GATT callbacks non-blocking: enqueue events or set `volatile` / critical-section (`portMUX_TYPE`) flags and service them in `loop()`.
   - Never call `delay()`, heavy `Serial.printf()`, NVS writes, or `FastLED.show()` inside ISRs or radio callbacks.
3. **Radio Channel & BLE Coexistence**
   - Receiver hub locks Wi-Fi Channel 1 and enables software coexistence (`-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` in `firmware-receiver/platformio.ini`) so ESP-NOW and BLE NUS operate simultaneously without dropping packets.
4. **Buffer & Command Parsing Safety**
   - Bounds-check ASCII command buffers coming from USB `Serial` and BLE NUS RX characteristics; guard against partial lines, buffer overflows, and malformed hex/MAC tokens.
5. **Power & LEDs (Button Box)**
   - Respect WS2812 current limits (`FastLED.setBrightness`) and non-blocking frame pacing (`millis()`).
   - Preserve inactivity timers and RTC GPIO wakeup (`esp_deep_sleep_enable_gpio_wakeup`) so battery-powered remotes sleep cleanly and wake on press without losing the first press if avoidable.

