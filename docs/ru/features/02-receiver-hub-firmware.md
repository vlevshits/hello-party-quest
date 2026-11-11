# Прошивка хаба-приемника

> **Статус:** Реализовано · **Код:** `firmware-receiver/include/main.h`, `firmware-receiver/src/main.cpp`, `firmware-receiver/platformio.ini` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [03 Протокол](../03_serial_protocol.md), [04 Сборка и настройка](../04_setup_and_build.md)

## 1. Обзор
Прошивка Arduino/ESP-IDF для центрального **хаба-приемника ESP32 (`esp32dev`)** (`QuestHub-Receiver`). Фиксирует интерфейс Wi-Fi Station на **канале 1** с заданным MAC-адресом `DE:AD:BE:EF:32:01`, использует программное сосуществование радиомодулей Wi-Fi + BLE (`huge_app.csv`), хранит в энергонезависимой памяти NVS реестр до **10 беспроводных пультов** и одновременно транслирует пакеты ESP-NOW в USB Serial (`115200` бод) и BLE NUS.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):** Подключается к хабу по USB (`115200`) или BLE (`QuestHub-Receiver`), получает телеметрию нажатий/сопряжения (`BOX_ID:<id>:...`) и heartbeat-сообщения `SYSTEM_MSG` каждые `3000 мс`, а также отправляет команды управления цветом, блокировкой и сценами.
- **Экран проектора для зрителей:** Опосредованно отображает статус связи с хабом и события зарегистрированных кнопок через хост-приложение.
- **Аппаратная индикация:** На каждый входящий пакет пульта (`ANNOUNCE`, `PRESSED`, `LOCKED_ATTEMPT`) мгновенно отвечает 6-байтным пакетом `receiver_packet_t` с назначенным ID, флагом блокировки, RGB-цветом и режимом `anim_mode`.

## 3. Правила и поведение
- **Автоматическое сопряжение (`registerDevice`):**
  1. Сначала ищет устройство по 6-байтному MAC отправителя (`findDeviceByMac`), чтобы перезагруженные или перепрошитые пульты сохраняли свой `box_id`.
  2. Для нового MAC сохраняет `client_box_id`, если он свободен, либо выделяет минимальный свободный индекс, регистрирует пир через `esp_now_add_peer` (канал 1, без шифрования), записывает устройство в NVS и отправляет `SYSTEM_MSG:[NEW DEVICE] Box ID:<id> | ...`.
- **Ретрансляция пакетов (`onDataRecv`):**
  - `status == 0` (`ANNOUNCE`): При первом обнаружении или после молчания `> 8000 мс` отправляет `BOX_ID:<id>:STATUS:<LOCKED|IDLE>` + `BOX_ID:<id>:CONNECTED` и вызывает `sendConfigToBox`.
  - `status == 1` (`PRESSED`) или `2` (`LOCKED_ATTEMPT`): Отправляет `BOX_ID:<id>:STATUS:<PRESSED|LOCKED>` и сразу вызывает `sendConfigToBox` для подтверждения доставки на LED-кольце пульта.
- **Снимки сцен в RAM (`backupStates[10]`):** Команды `PAUSE_ALL` и `PROBE:<id>` сохраняют текущее состояние в RAM (`saveBackupStates()`) без перезаписи NVS, чтобы `RESUME_ALL` и `UNPROBE` точно возвращали цвета и блокировки текущего раунда. `STAGE_READY`, `STAGE_GO`, `HIGHLIGHT_WINNER` и `SOLO_ACTIVE` также меняют только RAM, а `RESTORE_STANDBY` перечитывает сохраненные настройки из NVS.
- **Жизненный цикл BLE-рекламы:** Останавливает рекламу при подключении клиента и перезапускает ее через `500 мс` после разрыва соединения в `loop()`.

## 4. Конфигурация и хранение данных
| Константа / Ключ NVS | Расположение | Значение / Формат | Примечания |
| :--- | :--- | :--- | :--- |
| `MAX_DEVICES` | `include/main.h` | `10` | Максимум зарегистрированных пультов (`registry[10]`). |
| MAC-адрес хаба | `src/main.cpp` | `DE:AD:BE:EF:32:01` | Устанавливается через `esp_wifi_set_mac(WIFI_IF_STA, ...)` на канале `1`. |
| Разметка и Coex | `platformio.ini` | `huge_app.csv` | Флаг `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` для совместной работы Wi-Fi + BLE. |
| NVS `"receiver-hub"` | `Preferences` | `act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>` | Хранит активность, 6-байтный MAC, RGB (`0–255`), блокировку и `ButtonAnimMode` (`0–5`). |

## 5. Техническая архитектура
- **Упакованные бинарные структуры ESP-NOW (`include/main.h`):**
  - Восходящий `button_box_packet_t` (**2 байта**): `{ uint8_t box_id; uint8_t status; }` (`0 = ANNOUNCE`, `1 = PRESSED`, `2 = LOCKED_ATTEMPT`).
  - Нисходящий `receiver_packet_t` (**6 байт**): `{ uint8_t command; uint8_t r; uint8_t g; uint8_t b; uint8_t assigned_id; uint8_t anim_mode; }` (`command`: `1 = SET_COLOR`, `2 = LOCK`, `3 = UNLOCK`, `4 = CONFIRM_SUCCESS`).

```mermaid
sequenceDiagram
  participant Box as "Кнопочный пульт (ESP32-C3)"
  participant Hub as "Хаб-приемник (ESP32)"
  participant Host as "Хост-приложение (Mac / iPad)"
  Box->>Hub: "button_box_packet_t (2Б: box_id, status=1)"
  Hub->>Host: "BOX_ID:<id>:STATUS:PRESSED (USB + BLE NUS)"
  Hub->>Box: "receiver_packet_t (6Б: cmd, RGB, assigned_id, anim)"
  Host->>Hub: "LOCK_OTHERS:<id>"
  Hub->>Box: "receiver_packet_t (cmd=2 LOCK остальным)"
```

## 6. Локализация
- Прошивка передает англоязычные ASCII-токены протокола (`BOX_ID`, `STATUS`, `SYSTEM_MSG`); хост-приложение локализует карточки и индикаторы через ключи `receiverConnected`, `activeNodes` и `resetDevices` в `useI18n.ts`.

## 7. Ограничения и крайние случаи
- **Принудительный красный цвет при блокировке ([TD-001](../../technical-debt.md)):** `sendConfigToBox` отправляет только `command = 2` (`LOCK`) или `3` (`UNLOCK`), а прошивка пульта при `isLocked` всегда включает сплошной красный `(255,0,0)` вместо янтарного `PAUSE_ALL` или приглушенных цветов.
- **Назначение нулевого ID первому пульту ([TD-002](../../technical-debt.md)):** При сопряжении нового пульта (`box_id = 0`) с пустым хабом назначается `assigned_id = 0` (`BOX_ID:0`) вместо старта с `1`.
- **Блокировки в колбэках RTOS и фрагментация BLE ([TD-006](../../technical-debt.md)):** `onDataRecv` и BLE `onWrite` выполняются прямо в контексте драйверов, а `broadcastOutput` вызывает `delay(10)` на каждую строку BLE.
- **Исчерпание слотов реестра и пиров при `UNREGISTER` ([TD-007](../../technical-debt.md)):** `UNREGISTER:<id>` сбрасывает `active = false`, но не уменьшает `deviceCount`, не удаляет ключи `r_`/`g_`/`b_`/`lock_` из NVS и не вызывает `esp_now_del_peer()`.
- **Превышение лимита размера файла ([TD-011](../../technical-debt.md)):** `firmware-receiver/src/main.cpp` содержит `990` строк (выше модульного потолка в 800 строк).

## 8. Чек-лист приемки
- [ ] При загрузке хаб выставляет STA MAC `DE:AD:BE:EF:32:01` на канале 1, запускает BLE-рекламу `QuestHub-Receiver` и восстанавливает реестр из NVS.
- [ ] Нажатие ранее неизвестного пульта автоматически регистрирует его в NVS и транслирует `[NEW DEVICE]` и `STATUS` по USB и BLE.
- [ ] Выполнение `PAUSE_ALL` с последующим `RESUME_ALL` возвращает допаузные цвета, анимации и блокировки без перезаписи NVS.
- [ ] Команда `RESET_ALL` очищает пространство `Preferences` в NVS и рассылает `STATUS:UNREGISTERED` для всех активных пультов.
