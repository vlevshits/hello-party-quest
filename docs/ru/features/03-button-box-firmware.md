# Прошивка кнопочного пульта

> **Статус:** Реализовано · **Код:** `firmware-button-box/include/main.h`, `firmware-button-box/src/main.cpp`, `firmware-button-box/src/espnow_link.{h,cpp}`, `firmware-button-box/src/led_engine.{h,cpp}`, `firmware-button-box/src/ota_mode.{h,cpp}`, `firmware-button-box/platformio.ini` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [03 Протокол](../03_serial_protocol.md), [06 Диагностика](../06_troubleshooting.md)

## 1. Обзор
Энергоэффективная модульная 4-компонентная прошивка Arduino/ESP-IDF (`>= 5.1`) **FW v2.0** для беспроводных игровых пультов **ESP32-C3 (`esp32-c3-devkitm-1`)** (разметка `min_spiffs.csv` с двумя OTA-разделами по `1.9 МБ`). Каждый пульт опрашивает аркадную кнопку на `GPIO 3` (active-LOW) через мгновенный FSM переднего фронта (`задержка < 1 мс`), управляет кольцом `4 × 8` из 32 адресных светодиодов `WS2812` на `GPIO 4` через `FastLED` (лимит питания `5 В / 500 мА`, **11 шейдеров** и **5 переходных состояний**), обменивается пакетами ESP-NOW на канале 1 (`WIFI_PS_NONE`) с хабом `DE:AD:BE:EF:32:01`, защищен сторожевым таймером Task Watchdog (`10 с`), поддерживает беспроводное обновление SoftAP OTA по требованию и уходит в глубокий сон с пробуждением от кнопки после настраиваемого простоя (`10 мин` по умолчанию).

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):** Отображает живые статусы нажатий, отпусканий, длинных нажатий, блокировок и версию `FW:2.0`, настраивает индивидуальные или глобальные RGB-цвета, анимации (`0..10`), `anim_param`, глобальную яркость (`1..255`), неразрушающие вспышки `FLASH`, таймаут сна (`CMD_SET_SLEEP`), принудительный сон (`CMD_SLEEP`), 6-секундный белый поисковый строб (`PROBE:<id>`) и удаленное обновление (`ENTER_OTA:<id>`).
- **Экран проектора для зрителей:** За миллисекунды реагирует на физические нажатия кнопок по переднему фронту, ретранслируемые через хаб-приемник.
- **Аппаратная индикация:**
  - **11 фоновых / сценических анимаций (`ButtonAnimMode` `0..10`):** `0 = BREATHING` (`beatsin8(16, 22, 125)`), `1 = STILL` (постоянное свечение), `2 = CIRCLE` (круговая комета из 6 LED), `3 = RAINBOW` (бегущий спектр HSV), `4 = SPARKLE` (приглушенный фон с белыми искрами), `5 = PULSE` (двойной удар сердца), `6 = PROGRESS` (субпиксельная шкала 0..32 LED через `animParam`), `7 = QUADRANTS` (4 блока по 8 LED через 4-битную маску `animParam & 0x0F`), `8 = STROBE` (стробоскоп со скважностью `35%`), `9 = CHASE_DUAL` (две противоположные кометы по 5 LED), `10 = CONFETTI` (затухающее конфетти). При `(ledR, ledG, ledB) == (0, 0, 0)` все 11 режимов полностью гасятся.
  - **5 переходных вспышек (`LedState`):** Теплый бело-желтый `(255, 230, 150)` в ожидании ответа хаба (`STATE_PRESSED`), ярко-зеленый `(0, 255, 0)` при подтверждении (`STATE_SUCCEEDED`, `350 мс`), красный при ошибке/таймауте доставки (`STATE_FAILED`, `700 мс`), красная вспышка отклонения `(255, 0, 0)` при нажатии заблокированной кнопки (`STATE_LOCKED`, `500 мс`) и пользовательские серии вспышек (`STATE_CUSTOM_FLASH` через `CMD_FLASH`).
  - **Кардинальный индикатор офлайна:** При `!connectionEstablished` (3 неудачных TX ACK) и ненулевой подсветке (`(ledR | ledG | ledB) != 0`) каждые `2000 мс` на `300 мс` дает слабый темно-красный импульс (`24..90`) на 4 кардинальных пикселях `{0, 8, 16, 24}`.
  - **Визуализация беспроводного SoftAP OTA:** Удержание кнопки в офлайне дольше `3 с` заполняет фиолетовую шкалу прогресса (`3 с..10 с`); в режиме OTA вращается двойная фиолетово-бирюзовая комета ожидания, при загрузке `.bin` отображается зеленая шкала прогресса, а завершение или ошибка сопровождаются `3×` зеленой или красной вспышкой.

## 3. Правила и поведение
- **4-компонентная модульная архитектура (`firmware-button-box/src/` + `include/main.h`):**
  - `main.cpp`: Состояние в `RTC_DATA_ATTR`, `setup()` / `loop()`, Task Watchdog, FSM переднего фронта `pollButtonFsm()` и `goToSleep()`.
  - `espnow_link.{h,cpp}`: `WIFI_STA` на Канале 1 с `esp_wifi_set_ps(WIFI_PS_NONE)`, пир `DE:AD:BE:EF:32:01`, валидация MAC отправителя (`memcmp(src_mac, receiverMac, 6) == 0`) с совместимостью `len >= 6`, очереди FreeRTOS (`espNowRxQueue`, `espNowTxAckQueue`, глубина `8`) и `processEspNowEvents()`.
  - `led_engine.{h,cpp}`: `FastLED` (`32` LED, лимит `5 В / 500 мА`, неблокирующий пейсер `~60 FPS` `16 мс`), 11 анимаций, 5 переходных состояний, кардинальный импульс офлайна и шейдеры OTA.
  - `ota_mode.{h,cpp}`: HTTP-сервер SoftAP OTA по требованию (`QuestHub-Box-<id|MAC>` на `192.168.4.1`), отмена отката (`confirmOtaBootValid()`), автоперезагрузка через `5 мин` простоя и выход по `3 с` удержанию.
- **Мгновенный FSM переднего фронта (`pollButtonFsm` в `main.cpp`):**
  - Пин `BUTTON_PIN` (`GPIO 3`, `INPUT_PULLUP`) срабатывает **мгновенно по первому замеру `LOW`** (`задержка < 1 мс`), когда `(now - btnEdgeMs) >= BOUNCE_LOCKOUT_MS` (`50 мс`).
  - `RAPID_TAP_COOLDOWN_MS = 150 мс` и условие `currentLedState != STATE_PRESSED && currentLedState != STATE_LOCKED` ограничивают частоту новых отправок `BTN_STATUS_PRESSED` (`1`) / `BTN_STATUS_LOCKED_ATTEMPT` (`2`).
  - Непрерывное удержание `LONG_PRESS_MS = 1000 мс` однократно отправляет `BTN_STATUS_LONG_PRESS` (`4`). Устойчивое отпускание (`HIGH` в течение `RELEASE_STABLE_MS = 30 мс` и `>= 50 мс` после фронта нажатия) отправляет `BTN_STATUS_RELEASED` (`3`), если было отправлено событие нажатия.
- **Обработка нисходящих опкодов (`ReceiverPacketCmd` `1..9`) и флагов `PKT_FLAG_*`:**
  - Опкоды `1..5` (`CMD_SET_COLOR`, `CMD_LOCK`, `CMD_UNLOCK`, `CMD_CONFIRM_SUCCESS`, `CMD_SET_CONFIG`) обновляют `(ledR, ledG, ledB, animMode, ledBrightness, animParam)` (`brightness == 0` сохраняет текущую `ledBrightness`).
  - **Исправление глубокого сна с `PKT_FLAG_PING_ECHO` (`0x01`) и сохранение вспышек:** `lastActivityTime = millis()` при приеме пакета обновляется только если `!isPingEcho || hasConfigChanged(packet)`, благодаря чему эхо `ANNOUNCE` каждые `5000 мс` больше не блокирует уход в глубокий сон. Флаг `preserveTransientState` (`isPingEcho && (expectingResponse || (!changed && currentLedState != STATE_IDLE))`) не позволяет фоновым ответам `ANNOUNCE` обрывать активные переходные вспышки.
  - **`CMD_LOCK` (`2`) / `CMD_UNLOCK` (`3`) / `CMD_CONFIRM_SUCCESS` (`4`):** `isPressReply = expectingResponse && !isPingEcho` и `suppressFlash = (packet.flags & PKT_FLAG_SUPPRESS_FLASH) != 0`. `CMD_LOCK` выставляет `isLocked = true` и включает `STATE_LOCKED` (`500 мс`) только при `isPressReply && !suppressFlash` (иначе сразу переходит в `STATE_IDLE` с кастомным RGB/анимацией). `CMD_UNLOCK`/`CMD_CONFIRM_SUCCESS` сбрасывают `isLocked` и включают `STATE_SUCCEEDED` (`350 мс`) только при `isPressReply && !suppressFlash`.
  - **`CMD_FLASH` (`6`):** Запускает `triggerCustomFlash(r, g, b, dur10 * 10, repeats)` в `STATE_CUSTOM_FLASH` без изменения базового standby RGB.
  - **`CMD_SLEEP` (`7`) / `CMD_SET_SLEEP` (`8`) / `CMD_ENTER_OTA` (`9`):** Устанавливает `sleepRequested = true`, обновляет `sleepTimeoutMin` (`0` = откл., `1..255` мин) или устанавливает `otaRequested = true`.
- **Глубокий сон, удержание GPIO и защита от циклической перезагрузки (`goToSleep`):**
  - Запускается по `sleepRequested` или `(sleepTimeoutMin > 0) && (now - lastActivityTime > sleepTimeoutMin * 60000 мс)`.
  - Ждет до `2000 мс` непрерывного уровня `HIGH` на `BUTTON_PIN` в течение `RELEASE_STABLE_MS` (`30 мс`); если кнопка зажата в `LOW` все `2000 мс`, отменяет сон и сбрасывает `lastActivityTime` (защита от бутлупа).
  - Гасит светодиоды, переводит `LED_PIN` в `OUTPUT LOW` + `gpio_hold_en((gpio_num_t)LED_PIN)` (снимается при пробуждении через `gpio_hold_dis` в `setup()` и `initLeds()`), деинициализирует ESP-NOW и Wi-Fi, включает `INPUT_PULLUP` + `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)` и переходит в глубокий сон.
  - `setup()` немедленно фиксирует `esp_sleep_get_wakeup_cause()`, пропускает `delay(500)` при `ESP_SLEEP_WAKEUP_GPIO`, инициализирует FSM переднего фронта (`btnActive = true`, `pressEventSent = true`) при пробуждении от GPIO или зажатой кнопке `LOW`, отправляет `BTN_STATUS_PRESSED`/`BTN_STATUS_LOCKED_ATTEMPT` с флагом `wokeFromGpio` и вызывает `confirmOtaBootValid()`.
- **Task Watchdog и беспроводной SoftAP OTA (`ota_mode.cpp`):**
  - `initWatchdog()` настраивает Task Watchdog на `10 с` (`WDT_TIMEOUT_MS = 10000UL`) с `.idle_core_mask = 0` и `.trigger_panic = true` (ESP-Arduino >= 3.0), сбрасываемый в `loop()`, `goToSleep()`, `enterOtaMode()` и `flashOtaStatus()`.
  - **Вход в беспроводной OTA:** Либо по команде `CMD_ENTER_OTA` (`9`) от хаба, либо при удержании кнопки `10 с` (`OTA_HOLD_TRIGGER_MS`) в офлайне (`!connectionEstablished`, фиолетовая шкала с `3 с`). Отключает ESP-NOW, поднимает точку доступа `QuestHub-Box-<boxId>` (или `QuestHub-Box-<MAC4><MAC5>`) на Канале 6 (`192.168.4.1`, без пароля), обслуживает `GET /`, `POST /update` (`Update.begin(UPDATE_SIZE_UNKNOWN)`) и `POST /reboot`. Автоматически перезагружается через `5 мин` (`300,000 мс`) бездействия HTTP или по `3 с` удержанию кнопки (взводится после `50 мс` отпускания).
  - **Примечание по переразметке флеш-памяти:** Для перехода со схемы с одним разделом на `min_spiffs.csv` (два OTA-слота по `1.9 МБ`) требуется **однократная прошивка по USB** (`pio run -t upload`); все последующие обновления можно загружать по воздуху через SoftAP OTA.

## 4. Конфигурация и хранение данных
| Константа / Переменная | Расположение | Значение / По умолчанию | Хранение |
| :--- | :--- | :--- | :--- |
| `BUTTON_PIN` / `LED_PIN` | `include/main.h` | `GPIO 3` (RTC wake) / `GPIO 4` | Время компиляции (для пробуждения C3 нужны `GPIO 0–5`). |
| `NUM_LEDS` / Ограничение тока | `include/main.h` / `led_engine.cpp` | `32` (`4 × 8` WS2812 `GRB`), `FastLED.setMaxPowerInVoltsAndMilliamps(5, 500)` | Время компиляции (`FastLED @ ^3.6.0`). |
| `FW_VERSION_MAJOR` / `MINOR` | `include/main.h` | `2` / `0` | Время компиляции (`FW v2.0`). |
| `DEFAULT_SLEEP_TIMEOUT_MIN` / `DEFAULT_BRIGHTNESS` | `include/main.h` | `10 мин` / `200` | Значения по умолчанию для `RTC_DATA_ATTR` (`sleepTimeoutMin`, `ledBrightness`). |
| `BOUNCE_LOCKOUT_MS` / `RAPID_TAP_COOLDOWN_MS` / `RELEASE_STABLE_MS` / `LONG_PRESS_MS` | `src/main.cpp` | `50 мс` / `150 мс` / `30 мс` / `1000 мс` | Тайминги FSM ввода (время компиляции). |
| `WDT_TIMEOUT_MS` / `OTA_IDLE_TIMEOUT_MS` / `OTA_EXIT_HOLD_MS` | `src/main.cpp` / `src/ota_mode.cpp` | `10000 мс` / `300000 мс` (`5 мин`) / `3000 мс` | Таймеры сторожевого таймера и OTA (время компиляции). |
| `boxId`, `ledR/G/B`, `animMode`, `isLocked`, `ledBrightness`, `animParam`, `sleepTimeoutMin`, `packetSeq` | `src/main.cpp` | `0`, `(0, 128, 255)`, `0` (`BREATHING`), `false`, `200`, `0`, `10`, `0` | `RTC_DATA_ATTR` (сохраняется в глубоком сне; при полном сбросе питания восстанавливается от хаба). |
| Таблица разделов | `platformio.ini` | `min_spiffs.csv` (два OTA-слота по `1.9 МБ`) | Разметка Flash (требуется 1 прошивка по USB для перехода). |

## 5. Техническая архитектура
```mermaid
stateDiagram-v2
  [*] --> STATE_IDLE: "Загрузка / RTC + confirmOtaBootValid()"
  STATE_IDLE --> STATE_IDLE: "Проактивная CMD_LOCK (isPressReply == false)"
  STATE_IDLE --> STATE_PRESSED: "Передний фронт GPIO 3 (Разблокирован, < 1 мс)"
  STATE_IDLE --> STATE_LOCKED: "Передний фронт GPIO 3 (isLocked, < 1 мс)"
  STATE_IDLE --> STATE_CUSTOM_FLASH: "CMD_FLASH"
  STATE_IDLE --> SoftAP_OTA: "CMD_ENTER_OTA или 10 с удержание в офлайне"
  STATE_PRESSED --> STATE_SUCCEEDED: "Ответ хаба (cmd 3 или 4, !suppressFlash)"
  STATE_PRESSED --> STATE_FAILED: "Таймаут > 1500 мс или ошибка Tx"
  STATE_SUCCEEDED --> STATE_IDLE: "Через 350 мс"
  STATE_FAILED --> STATE_IDLE: "Через 700 мс"
  STATE_LOCKED --> STATE_IDLE: "Через 500 мс"
  STATE_CUSTOM_FLASH --> STATE_IDLE: "После repeats * dur + пауз"
  STATE_IDLE --> DeepSleep: "CMD_SLEEP или простой > sleepTimeoutMin (HIGH >= 30 мс)"
  DeepSleep --> STATE_PRESSED: "Пробуждение нажатием GPIO 3 (!isLocked)"
  DeepSleep --> STATE_LOCKED: "Пробуждение нажатием GPIO 3 (isLocked)"
  SoftAP_OTA --> [*]: "OTA ОК / 5 мин простоя / 3 с удержание -> ESP.restart()"
```

## 6. Локализация
- Встроенная C++-прошивка с минимальным англоязычным веб-интерфейсом SoftAP OTA (`Quest Hub Button Box OTA`); названия режимов анимации сопоставлены с ключами `animBreathing`..`animConfetti` в `host-app/src/i18n/`.

## 7. Ограничения и крайние случаи
- **Однократная миграция разделов по USB:** Пульты, ранее прошитые с разметкой `default.csv`, необходимо один раз прошить по USB (`pio run -t upload`), чтобы записать таблицу разделов `min_spiffs.csv` (два слота OTA по `1.9 МБ`) до использования беспроводного SoftAP OTA.
- **Защита от циклической перезагрузки при сне:** Если аркадная кнопка механически заклинила в `LOW` при истечении `sleepTimeoutMin` или получении `CMD_SLEEP`, `goToSleep()` ждет `2000 мс` устойчивого `HIGH` (`30 мс`) и отменяет уход в сон вместо мгновенного пробуждения.
- **Безопасность офлайн-входа в OTA:** Удержание кнопки на `10 с` запускает SoftAP OTA только при `!connectionEstablished`, исключая случайный вход в OTA во время активной игры.

## 8. Чек-лист приемки
- [ ] Нажатие разблокированной кнопки генерирует `PRESSED` (`status = 1`) по переднему фронту (`< 1 мс`), отправляет `RELEASED` (`3`) при отпускании и `LONG_PRESS` (`4`) через `1000 мс`, а при подтверждении хаба включает зеленое свечение (`STATE_SUCCEEDED`) на `350 мс`.
- [ ] Все 11 шейдеров `ButtonAnimMode` (`0..10`) и `STATE_CUSTOM_FLASH` (`CMD_FLASH`) плавно отображаются при `~60 FPS` в пределах лимита питания `FastLED` `5 В / 500 мА`.
- [ ] Периодические ответы `ANNOUNCE` (`5000 мс`) с флагом `PKT_FLAG_PING_ECHO` не сбрасывают `lastActivityTime`, поэтому нетронутый пульт гасит светодиоды, удерживает `LED_PIN` в `LOW` (`gpio_hold_en`) и уходит в глубокий сон через `sleepTimeoutMin` минут (если `GPIO 3` не зажат в `LOW` на `2000 мс`).
- [ ] Нажатие кнопки на `GPIO 3` в глубоком сне пробуждает ESP32-C3, пропускает `delay(500)`, сохраняет состояние `RTC_DATA_ATTR` и отправляет нажатие пробуждения с флагом `UPSTREAM_FLAG_WOKE_GPIO` без двойного срабатывания.
- [ ] Вход в SoftAP OTA (по `CMD_ENTER_OTA` или `10 с` удержанию в офлайне) поднимает точку доступа `QuestHub-Box-<id|MAC>` на `192.168.4.1`, прошивает `.bin`, отменяет откат через `confirmOtaBootValid()` после перезагрузки и безопасно выходит при `5 мин` простоя или `3 с` удержании кнопки.
