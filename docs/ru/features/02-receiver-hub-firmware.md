# Прошивка хаба-приемника

> **Статус:** Реализовано · **Код:** `firmware-receiver/include/main.h`, `firmware-receiver/src/main.cpp`, `firmware-receiver/src/espnow_transport.{h,cpp}`, `firmware-receiver/src/ble_nus.{h,cpp}`, `firmware-receiver/src/device_registry.{h,cpp}`, `firmware-receiver/src/serial_protocol.{h,cpp}`, `firmware-receiver/platformio.ini` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [03 Протокол](../03_serial_protocol.md), [04 Сборка и настройка](../04_setup_and_build.md)

## 1. Обзор
Модульная 5-компонентная прошивка Arduino/ESP-IDF (**Hub v2**) для центрального **хаба-приемника ESP32 (`esp32dev`)** (`QuestHub-Receiver`). Фиксирует интерфейс Wi-Fi Station на **канале 1** с заданным MAC-адресом `DE:AD:BE:EF:32:01`, использует программное сосуществование радиомодулей Wi-Fi + BLE (`huge_app.csv`), хранит в энергонезависимой памяти Flash NVS реестр до **10 беспроводных кнопочных пультов** (`1..10`), развязывает колбэки Wi-Fi и BLE через очереди FreeRTOS (`espNowRxQueue`, `bleRxQueue`, `bleTxQueue`) и одновременно транслирует бинарные пакеты ESP-NOW (`6`-байтный восходящий / `12`-байтный нисходящий формат с обратной совместимостью `len >= 2` для v1) в потоки хоста USB Serial (`115200` бод) и BLE NUS (`MTU 247`).

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):** Подключается к хабу по USB (`115200`) или BLE (`QuestHub-Receiver`), получает живую телеметрию нажатий/отпусканий/длинных нажатий/версии прошивки (`BOX_ID:<id>:...`) и heartbeat-сообщения `SYSTEM_MSG` каждые `3000 мс`, а также отправляет атомарные команды управления сценами, яркостью, параметрами, вспышками, сном, OTA и блокировкой.
- **Экран проектора для зрителей:** Опосредованно отображает статус связи с хабом и события зарегистрированных кнопочных пультов через хост-приложение.
- **Аппаратная индикация:** На каждый входящий кадр пульта (`ANNOUNCE`, `PRESSED`, `LOCKED_ATTEMPT`) мгновенно отвечает 12-байтным пакетом `receiver_packet_t` с назначенным ID пульта (`1..10`), опкодом блокировки (`CMD_LOCK` или `CMD_UNLOCK`), значениями RGB, `anim_mode` (`0..10`), `brightness` (`1..255`), `anim_param` (`0..255`) и `PKT_FLAG_PING_ECHO` (на эхо `ANNOUNCE`, чтобы пульты могли уходить в глубокий сон).

## 3. Правила и поведение
- **Автоматическое сопряжение и строгое выделение ID `1..10` (`registerDevice`, `parseValidBoxId`):**
  1. Сначала сопоставляет входящие кадры по 6-байтному MAC отправителя (`findDeviceByMac`), чтобы перезагруженные или перепрошитые пульты сохраняли свой `box_id`.
  2. Для неизвестных MAC сохраняет `client_box_id`, если он находится в диапазоне `1..10` и свободен, либо выделяет наименьший свободный целочисленный ID в `1..10` (`findDeviceIndex` / `isBoxIdActive`), повторно используя неактивные слоты через `ensureDeviceSlot()`. Если все 10 слотов заняты, возвращает `INVALID_BOX_ID` (`0xFF`) и отправляет `SYSTEM_MSG:ERROR - Device registry full, cannot register new box.`.
  3. При загрузке в `loadRegistry()` автоматически очищает устаревшие некорректные NVS-ключи для `box_id == 0` (`act_0`..`brt_0`). При `UNREGISTER:<id>`, замене MAC или `RESET_ALL` (`CLEAR_DEVICES`) удаляет пиры ESP-NOW (`esp_now_del_peer`) и очищает все ключи NVS (`act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_`, `brt_`).
  4. `parseValidBoxId()` проверяет строгий числовой диапазон `1..10` во всех адресных ASCII-командах — включая `LOCK_OTHERS:<except_id>` — тихо игнорируя некорректные или выходящие за пределы ID.
- **Развязка колбэков через FreeRTOS (`loop()` на Core 1):**
  - `espnow_transport.cpp`: `onDataRecv` принимает кадры длиной `len >= 2` (дополняя нулями устаревшие 2-байтные кадры v1 наряду с 6-байтными v2 `button_box_packet_t` и сохраняя `item.packetLen`) и помещает их с MAC в `espNowRxQueue` (глубина `32`), вычитываемую функцией `dequeueEspNowPacket()` в `main.cpp`.
  - `ble_nus.cpp`: `NUSRxCallbacks::onWrite` накапливает GATT-чанки в `bleAccumBuf[128]` до `\n` и помещает строки в `bleRxQueue` (глубина `16`); `enqueueBleTx` помещает исходящие строки (`160` байт) в `bleTxQueue` (глубина `48`), неблокирующе вычитываемую функцией `drainBleTxQueue()` с интервалом `>= 4 мс` на каждый срез `peerMtu - 3`.
- **Дедупликация событий v2, телеметрия и `PKT_FLAG_PING_ECHO`:**
  - **Дедупликация `seq` в окне 100 мс:** Для пакетов событий v2 (`item.packetLen >= sizeof(button_box_packet_t)` и `dev.fw_major >= 2`), кроме `BTN_STATUS_ANNOUNCE`, `handleEspNowPacket()` отбрасывает дубликаты `item.packet.seq`, пришедшие в пределах `EVENT_DEDUP_WINDOW_MS = 100 мс`.
  - **Телеметрия версии прошивки и вторичных фронтов:** При первом v2 `ANNOUNCE` (или после паузы переподключения `> 8000 мс` либо смены версии) отправляет `BOX_ID:<id>:FW:<fw_major>.<fw_minor>`. `BTN_STATUS_RELEASED` (`3`) формирует `BOX_ID:<id>:EVENT:RELEASED`, а `BTN_STATUS_LONG_PRESS` (`4`) — `BOX_ID:<id>:EVENT:LONG_PRESS` без ответного пакета и без изменения состояния блокировки.
  - **Сон-безопасные ответы на `ANNOUNCE`:** `BTN_STATUS_ANNOUNCE` вызывает `sendConfigToBox(idx, true)`, выставляя `PKT_FLAG_PING_ECHO` (`0x01`), чтобы пульты синхронизировали конфигурацию без сброса таймера неактивности глубокого сна. Ответы на нажатие вызывают `sendConfigToBox(idx, false)`.
- **Разделение Standby и сценических переопределений, Custom-RGB Lock (`device_registry.cpp`):**
  - Постоянные поля `standby_r/g/b/anim` и `brightness` (`brt_<id>`) хранятся отдельно от временных сценических полей `r/g/b/anim_mode/anim_param`; `saveDevice()` записывает `standby_*` и `brightness` в NVS, поэтому временные состояния `LOCK`/`STAGE_*`/`PAUSE_ALL`/`PROBE`/`SET_PARAM` никогда не портят сохраненные цвета команд.
  - **Hard Red Lock (`locked && !soft_locked`):** `LOCK`, `LOCK_ALL` и `LOCK_OTHERS` вызывают `sendConfigToBox()`, которая передает `CMD_LOCK` (`2`) с `(255, 0, 0, ANIM_STILL)` и `dev.brightness`, окрашивая пульт в сплошной ярко-красный свет без изменения `dev.r/g/b` и `dev.standby_*` на хабе.
  - **Custom-RGB Lock (`locked && soft_locked`):** `PAUSE_ALL` `(60,45,10)` янтарный `STILL`, проигравшие в `HIGHLIGHT_WINNER` `(50,0,0)` `STILL`, нецелевые в `SOLO_ACTIVE` `(0,0,0)` `STILL`, нецелевые в `PROBE` `(0,0,0)` `STILL`, `CONFIG_BOX`/`CONFIG_ALL` с `<lock>=1` и `SET_COLOR` для заблокированного пульта напрямую передают `CMD_LOCK` (`2`) с `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)`. Нажатие заблокированного пульта подавляет `PRESSED`, отправляет `BOX_ID:<id>:STATUS:LOCKED` и отвечает через `sendConfigToBox(idx, false)`.
- **Расширенные ASCII-команды v2 (`serial_protocol.cpp`):**
  - `SLEEP:<box_id>` / `SLEEP_ALL` (`CMD_SLEEP = 7`), `SET_SLEEP_TIMEOUT:[<box_id>:]<min>` (`CMD_SET_SLEEP = 8`, `0..255` мин, `0` = откл.), `ENTER_OTA:<box_id>` (`CMD_ENTER_OTA = 9`), `SET_BRIGHTNESS:[<box_id>:]<val>` (`1..255`, сохраняется в `brt_<id>`), `SET_PARAM:<box_id>:<val>` / `SET_PARAM_ALL:<val>` (`0..255` временный `anim_param`) и `FLASH:<box_id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]` (`CMD_FLASH = 6`, `dur_ms` по умолчанию `500`, `repeats` `1..10`).
- **Снимки сцен в RAM (`backupStates[10]`):** `PAUSE_ALL` и `PROBE:<id>` сохраняют активные состояния (`r/g/b/anim_mode/anim_param`, `locked`, `soft_locked`) в RAM (`saveBackupStates()`), чтобы `RESUME_ALL` и `UNPROBE` корректно восстанавливали цвета и блокировки посреди раунда. `RESTORE_STANDBY` копирует `standby_*` обратно в live RGB/анимацию, сбрасывает `anim_param = 0` и разблокирует все активные пульты.
- **Жизненный цикл BLE-рекламы:** Согласует `BLEDevice::setMTU(247)`, останавливает рекламу при подключении клиента и перезапускает ее через `500 мс` после отключения в `loop()`.

## 4. Конфигурация и хранение данных
| Константа / Ключ NVS | Расположение | Значение / Формат | Примечания |
| :--- | :--- | :--- | :--- |
| `MAX_DEVICES` / `CMD_LINE_MAX_LEN` | `include/main.h` | `10` / `128` байт | Допустимые ID пультов `1..10` (`INVALID_BOX_ID = 0xFF`); ограниченные строковые буферы UART/BLE. |
| `EVENT_DEDUP_WINDOW_MS` | `src/device_registry.cpp` | `100 мс` | Отбрасывает дублирующиеся пакеты событий v2 по `seq` в пределах окна. |
| `DEFAULT_BOX_BRIGHTNESS` / `DEFAULT_BOX_SLEEP_MIN` | `src/device_registry.cpp` | `200` / `10 мин` | Глобальная яркость (`1..255`) и таймаут сна (`0..255`) по умолчанию. |
| Пользовательский MAC хаба | `src/espnow_transport.cpp` | `DE:AD:BE:EF:32:01` | Устанавливается через `esp_wifi_set_mac(WIFI_IF_STA, ...)` на Wi-Fi канале `1`. |
| Очереди FreeRTOS | `espnow_transport` / `ble_nus` | `espNowRxQueue(32)`, `bleRxQueue(16)`, `bleTxQueue(48)` | Развязывают колбэки Wi-Fi и BLE от `loop()`. |
| Разметка и Coex | `platformio.ini` | `huge_app.csv` | Флаг `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` обязателен для одновременной работы Wi-Fi + BLE. |
| NVS `"receiver-hub"` | `src/device_registry.cpp` | `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>`, `brt_<id>` | Хранит флаг активности, 6-байтный MAC, `standby_*` RGB (`0–255`), флаг блокировки, `standby_anim` (`0–10`) и `brightness` (`1–255`). |

## 5. Техническая архитектура
- **Упакованные бинарные структуры ESP-NOW (`include/main.h`):**
  - Восходящий `button_box_packet_t` (**6 байт**, обратная совместимость с v1 `len >= 2`): `{ uint8_t box_id; uint8_t status; uint8_t seq; uint8_t fw_major; uint8_t fw_minor; uint8_t flags; }` (`status`: `0 = ANNOUNCE`, `1 = PRESSED`, `2 = LOCKED_ATTEMPT`, `3 = RELEASED`, `4 = LONG_PRESS`).
  - Нисходящий `receiver_packet_t` (**12 байт**): `{ uint8_t command; uint8_t r; uint8_t g; uint8_t b; uint8_t assigned_id; uint8_t anim_mode; uint8_t brightness; uint8_t param; uint8_t flash_duration_10ms; uint8_t flash_repeats; uint8_t flags; uint8_t reserved; }` (`command`: `1..9`, `anim_mode`: `0..10`, `flags`: `PKT_FLAG_PING_ECHO = 0x01`, `PKT_FLAG_SUPPRESS_FLASH = 0x02`).

```mermaid
sequenceDiagram
  participant Box as "Кнопочный пульт (ESP32-C3)"
  participant Hub as "Хаб-приемник (ESP32 цикл Core 1)"
  participant Host as "Хост-приложение (Mac / iPad)"
  Box->>Hub: "button_box_packet_t (6Б [или 2Б v1] -> espNowRxQueue)"
  Hub->>Hub: "Дедупликация seq 100 мс (v2) + поиск MAC в NVS"
  Hub->>Host: "BOX_ID:<id>:STATUS:PRESSED / EVENT:RELEASED / FW:2.0"
  Hub->>Box: "receiver_packet_t (12Б: cmd=3, RGB, id, anim, brt, param, flags)"
  Host->>Hub: "HIGHLIGHT_WINNER:<id> (или LOCK_OTHERS:<id>)"
  Hub->>Box: "receiver_packet_t (cmd=2: кастомный RGB/anim или 255,0,0 hard red)"
```

## 6. Локализация
- Прошивка передает англоязычные ASCII-токены протокола (`BOX_ID`, `STATUS`, `COLOR`, `ANIM`, `CONNECTED`, `FW`, `EVENT`, `SYSTEM_MSG`); хост-приложение локализует карточки устройств и индикаторы подключения через ключи `receiverConnected`, `activeNodes` и `resetDevices` в `src/i18n/`.

## 7. Ограничения и крайние случаи
- **Потолок реестра в 10 пультов:** `MAX_DEVICES = 10` соответствует лимиту пиров ESP-NOW при сосуществовании с BLE; 11-й уникальный пульт получает `SYSTEM_MSG:ERROR - Device registry full, cannot register new box.` до удаления неиспользуемого пульта (`UNREGISTER:<id>` или `RESET_ALL`).
- **Custom-RGB Lock и короткая вспышка при нажатии:** `Custom-RGB Lock` напрямую отправляет `CMD_LOCK` (`2`) с заданными `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)` пульта, сохраняя `dev.standby_*` и `dev.r/g/b` на хабе нетронутыми. Нажатие заблокированного пульта локально вызывает красную вспышку `STATE_LOCKED` `(255, 0, 0)` на `500 мс` (`isPressReply == true` при ответе `CMD_LOCK` от хаба), после чего пульт сразу возвращается в `STATE_IDLE` с настроенным кастомным RGB/анимацией или погашенными диодами.
- **Совместимость v1/v2:** Устаревшие 2-байтные пульты (`packetLen < 6`) продолжают регистрироваться и работать в игре без отправки `BOX_ID:<id>:FW:` и без участия в дедупликации по `seq`.

## 8. Чек-лист приемки
- [ ] При загрузке хаб выставляет STA MAC `DE:AD:BE:EF:32:01` на канале 1, запускает BLE-рекламу `QuestHub-Receiver`, очищает устаревшие ключи `act_0` и восстанавливает сохраненные записи NVS, включая `brt_<id>`.
- [ ] Нажатие или анонс v2-пульта автоматически регистрирует его в NVS, однократно отправляет `BOX_ID:<id>:FW:2.0` при подключении, выставляет `PKT_FLAG_PING_ECHO` на ответах `ANNOUNCE` и отсеивает повторные `seq` в окне `100 мс`.
- [ ] Выполнение `PAUSE_ALL` с последующим `RESUME_ALL` возвращает допаузные цвета, анимации, параметры и блокировки отдельных пультов без изменения NVS.
- [ ] Команды `SET_BRIGHTNESS`, `SET_PARAM`, `FLASH`, `SLEEP`, `SET_SLEEP_TIMEOUT`, `ENTER_OTA` и `LOCK_OTHERS:<valid_id>` валидируют ID `1..10` и отправляют ожидаемый 12-байтный `receiver_packet_t`.
- [ ] Выполнение `RESET_ALL` очищает NVS `Preferences` и рассылает `STATUS:UNREGISTERED` для каждого активного пульта.
