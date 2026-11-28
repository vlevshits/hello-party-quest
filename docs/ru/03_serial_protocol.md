# Спецификация протоколов Serial, BLE и ESP-NOW (Protocol Specification)

> **Проект**: Hello Party Quest (Quest Hub)  
> **Версия экосистемы**: v0.1.7  
> **Транспорты**: USB Serial (115200 бод), BLE (Nordic UART Service), ESP-NOW (2.4 ГГц радио)

---

## 1. Архитектура протоколов и параметры подключения

Обмен данными в экосистеме **Hello Party Quest** организован по двум независимым интерфейсам:
1. **Хост-интерфейс (Хост-приложение <-> Хаб-приемник)**: Работает через **USB Serial (CP2102/CH340)** на macOS/desktop или **Bluetooth Low Energy (BLE NUS)** на iPadOS/macOS текстовыми строками с разделителем перевода строки (`\n`).
2. **Радиоинтерфейс (Хаб-приемник <-> Беспроводные пульты)**: Работает по прямому радиопротоколу **ESP-NOW** с бинарными упакованными C-структурами и задержкой доставки менее 5 мс.

### 1.1. Параметры физического и транспортного уровней

| Параметр | USB Serial | Bluetooth Low Energy (BLE) | Радиоканал ESP-NOW |
| :--- | :--- | :--- | :--- |
| **Физическая среда** | USB-C / Micro-USB (UART мост) | 2.4 ГГц Bluetooth LE 5.0 | 2.4 ГГц 802.11 Wi-Fi PHY (Station) |
| **Скорость / Битрейт** | **115,200 бод** | 1 Мбит/с BLE PHY | 1 Мбит/с 802.11b DSSS / OFDM |
| **Формат кадра** | **8 бит данных, 1 стоп-бит, без четности (8N1)** | Пакеты GATT ATT (MTU 247) | Кадры действий ESP-NOW (Action Frames) |
| **Контроль потока** | Отключен (Hardware flow control OFF) | LL Flow Control | Аппаратный 802.11 MAC ACK / Retry |
| **Канал связи** | Виртуальный COM (`/dev/cu.usbserial-*`) | NUS Service UUID | **Wi-Fi Канал 1 (Зафиксирован)** |
| **Адрес назначения** | Точка-точка | UUID / MAC периферии | **`DE:AD:BE:EF:32:01`** |
| **Разделитель** | Перевод строки (`\n` / ASCII `0x0A`) | Перевод строки (`\n` / ASCII `0x0A`) | Упакованная бинарная структура |

### 1.2. Матрица UUID сервиса Bluetooth Low Energy (NUS) и конвейер фрагментации

Хаб-приемник на базе ESP32 анонсирует имя `QuestHub-Receiver` со службой Nordic Semiconductor UART Service (`BLEDevice::setMTU(247)`):

| Сервис / Характеристика | UUID | Свойства | Направление | Назначение |
| :--- | :--- | :--- | :---: | :--- |
| **NUS Service** | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | Primary Service | — | Корневая служба Nordic UART |
| **NUS RX Characteristic** | `6e400002-b5a3-f393-e0a9-e50e24dcca9e` | Write, Write Without Response | Хост $\to$ Хаб | Входящий поток команд от хоста (`180`-байтные чанки записи хоста, собираемые по `\n`) |
| **NUS TX Characteristic** | `6e400003-b5a3-f393-e0a9-e50e24dcca9e` | Notify (с дескриптором BLE 2902) | Хаб $\to$ Хост | Дозированная телеметрия и уведомления о событиях (`>= 4 мс` интервал, срезы `peerMtu - 3`) |

#### Фрейминг BLE, MTU и гарантии очередей FreeRTOS:
* **Разбиение записи на стороне хоста (`host-app/src-tauri/src/ble.rs`)**: `send_ble_cmd` добавляет `\n` при его отсутствии и разбивает исходящие команды на чанки по `BLE_WRITE_CHUNK_BYTES = 180` байт (`WriteType::WithoutResponse`), чтобы не превышать согласованный лимит ATT MTU. При подключении `ble.rs` ожидает `peripheral.subscribe(&tx_char)` до открытия `peripheral.notifications()`, изолирует задачи чтения на сессию через `stop_flag` и ограничивает RX-буфер порогом `8192` байта.
* **Развязка через очереди на хабе (`firmware-receiver/src/ble_nus.cpp`)**: GATT-колбэки никогда не парсят строки и не вызывают ESP-NOW напрямую. `NUSRxCallbacks::onWrite` накапливает байты между GATT-записями в `bleAccumBuf[128]` до `\n` и помещает готовые строки в `bleRxQueue` (очередь FreeRTOS, глубина `16`). Исходящая телеметрия помещается в `bleTxQueue` (глубина `48`, строки по `160` байт) и вычитывается в `loop()` функцией `pumpBleTxQueue()` с интервалом `>= 4 мс` (`BLE_NOTIFY_INTERVAL_MS`) на каждый срез уведомления (`peerMtu - 3`). При отключении реклама BLE перезапускается через `500 мс` в `loop()`.

---

## 2. Бинарные структуры радиоканала ESP-NOW

Беспроводные пульты и хаб обмениваются фиксированными упакованными структурами, объявленными в `main.h`.

### 2.1. Пакет от пульта к приемнику (`button_box_packet_t`)

Размер: **6 байт** (`__attribute__((packed))`, проверяется `static_assert(sizeof(button_box_packet_t) == 6)`).

```c
typedef struct __attribute__((packed)) {
    uint8_t box_id;    // 0 = не назначен, 1..10 = назначенный ID
    uint8_t status;    // 0=ANNOUNCE, 1=PRESSED, 2=LOCKED_ATTEMPT, 3=RELEASED, 4=LONG_PRESS
    uint8_t seq;       // Монотонный счетчик пакетов (0..255) для дедупликации
    uint8_t fw_major;  // Мажорная версия прошивки (2)
    uint8_t fw_minor;  // Минорная версия прошивки (0)
    uint8_t flags;     // Бит0=isLocked, Бит1=wokeFromGpio, Бит2=otaPendingVerify
} button_box_packet_t;
```

#### Описание полей:
* **`box_id` (Байт 0)**:
  * `0`: Новый или неинициализированный пульт (запрос выдачи ID).
  * `1`–`10`: Текущий ID пульта, сохраненный в памяти RTC.
* **`status` (Байт 1)** (`ButtonEventStatus` `0..4`):
  * `0` (`BTN_STATUS_ANNOUNCE`): Отправляется при холодном старте (если кнопка не удерживается) и каждые `5000 мс` как Keepalive-пинг при `!expectingResponse`.
  * `1` (`BTN_STATUS_PRESSED`): Физическое нажатие кнопки в разблокированном состоянии (передний спад уровня на `GPIO 3` или пробуждение по GPIO).
  * `2` (`BTN_STATUS_LOCKED_ATTEMPT`): Физическое нажатие кнопки во время локальной или удаленной блокировки (`isLocked == true`).
  * `3` (`BTN_STATUS_RELEASED`): Устойчивое отпускание кнопки (`HIGH` в течение `RELEASE_STABLE_MS = 30 мс`) после события `PRESSED` или `LOCKED_ATTEMPT`.
  * `4` (`BTN_STATUS_LONG_PRESS`): Непрерывное удержание кнопки в течение `LONG_PRESS_MS = 1000 мс`.
* **`seq` (Байт 2)**: Монотонный счетчик `uint8_t` (`0..255`, сохраняемый в глубоком сне через `RTC_DATA_ATTR`), используемый хабом для дедупликации событий в окне `100 мс` (`EVENT_DEDUP_WINDOW_MS`).
* **`fw_major`, `fw_minor` (Байты 3–4)**: Версия прошивки пульта (`2`, `0` для FW v2.0).
* **`flags` (Байт 5)**: Битовая маска телеметрии:
  * `0x01` (`UPSTREAM_FLAG_LOCKED`): Состояние `isLocked` на момент отправки.
  * `0x02` (`UPSTREAM_FLAG_WOKE_GPIO`): Пакет вызван пробуждением `ESP_SLEEP_WAKEUP_GPIO`.
  * `0x04` (`UPSTREAM_FLAG_OTA_PENDING`): Активный OTA-раздел находится в состоянии `ESP_OTA_IMG_PENDING_VERIFY`.
* **Обратная совместимость с `len >= 2`**: `firmware-receiver/src/espnow_transport.cpp` (`onDataRecv`) принимает пакеты длиной `len >= 2`, дополняет их нулями до `button_box_packet_t` и фиксирует `item.packetLen`. Устаревшие 2-байтные кадры v1 (`packetLen < 6`) полностью поддерживаются без отчетов `FW` и дедупликации `seq`.

---

### 2.2. Пакет от приемника к пульту (`receiver_packet_t`)

Размер: **12 байт** (`__attribute__((packed))`, проверяется `static_assert(sizeof(receiver_packet_t) == 12)`).

```c
typedef struct __attribute__((packed)) {
    uint8_t command;             // ReceiverPacketCmd (1..9)
    uint8_t r;                   // 0..255
    uint8_t g;                   // 0..255
    uint8_t b;                   // 0..255
    uint8_t assigned_id;         // 1..10 (0 = без изменений)
    uint8_t anim_mode;           // ButtonAnimMode (0..10)
    uint8_t brightness;          // 0 = сохранить текущую, 1..255 = глобальный масштаб яркости
    uint8_t param;               // Параметр режима: прогресс (0..255 -> 0..32 LED), маска квадрантов (0x01..0x0F) или скорость/темп
    uint8_t flash_duration_10ms; // CMD_FLASH: длительность в единицах 10 мс (напр., 50 = 500 мс)
    uint8_t flash_repeats;       // CMD_FLASH: число повторов (1..10); CMD_SET_SLEEP: таймаут в минутах (0=откл., 1..255)
    uint8_t flags;               // Бит0=PKT_FLAG_PING_ECHO (НЕ сбрасывать таймер сна), Бит1=PKT_FLAG_SUPPRESS_FLASH
    uint8_t reserved;            // 0
} receiver_packet_t;
```

#### Описание полей:
* **`command` (Байт 0)** (`ReceiverPacketCmd` `1..9`):
  * `1` (`CMD_SET_COLOR`) / `5` (`CMD_SET_CONFIG`): Обновляют `(ledR, ledG, ledB, animMode, ledBrightness, animParam)` без изменения `isLocked`, возвращая переходные состояния (`STATE_SUCCEEDED`, `STATE_LOCKED`, `STATE_FAILED`, `STATE_PRESSED`) в `STATE_IDLE`, если не активно `preserveTransientState`.
  * `2` (`CMD_LOCK`): Применяет `(r, g, b, anim_mode, brightness, param)` и устанавливает `isLocked = true`. При `isPressReply && !suppressFlash` (`expectingResponse && !isPingEcho` и снятом `PKT_FLAG_SUPPRESS_FLASH`) мигает красным `STATE_LOCKED` `(255, 0, 0)` в течение `500 мс`; в остальных случаях сразу переходит в `STATE_IDLE` с `(ledR, ledG, ledB, animMode)`.
  * `3` (`CMD_UNLOCK`) / `4` (`CMD_CONFIRM_SUCCESS`): Применяет `(r, g, b, anim_mode, brightness, param)` и сбрасывает `isLocked = false`. Вспыхивает зеленым `STATE_SUCCEEDED` на `350 мс` при `isPressReply && !suppressFlash` или возвращается в `STATE_IDLE` в остальных случаях.
  * `6` (`CMD_FLASH`): Запускает неблокирующую серию вспышек `STATE_CUSTOM_FLASH` с цветом `(r, g, b)`, длительностью `flash_duration_10ms * 10 мс` и числом повторов `flash_repeats` без изменения базового цвета `(ledR, ledG, ledB)`.
  * `7` (`CMD_SLEEP`): Устанавливает `sleepRequested = true`, инициируя `goToSleep()` на следующей итерации `loop()`.
  * `8` (`CMD_SET_SLEEP`): Обновляет `RTC_DATA_ATTR sleepTimeoutMin` значением из `flash_repeats` (`0` = сон по простою отключен, `1..255` минут) и сбрасывает `lastActivityTime`.
  * `9` (`CMD_ENTER_OTA`): Устанавливает `otaRequested = true`, переводя пульт в режим беспроводного SoftAP OTA (`QuestHub-Box-<id|MAC>`).
* **`r`, `g`, `b` (Байты 1–3)**: 8-битные компоненты цвета RGB (учитываются во всех опкодах `1..5`, включая `CMD_LOCK`; `(0, 0, 0)` полностью гасит все 11 анимаций).
* **`assigned_id` (Байт 4)**: Авторитетный идентификатор пульта (`1..10`; `0` оставляет текущий `boxId` без изменений).
* **`anim_mode` (Байт 5)** (`ButtonAnimMode` `0..10`):
  * `0` (`ANIM_BREATHING`): Плавная синусоидальная пульсация яркости (`beatsin8(16, 22, 125)`).
  * `1` (`ANIM_STILL`): Статичное постоянное свечение (`scale8(95, ledBrightness)`).
  * `2` (`ANIM_CIRCLE`): Бегущая по кругу комета из 6 диодов по слабому фону (`stepMs = 32 мс` или `64 - (animParam * 54)/255 мс` при `animParam > 0`).
  * `3` (`ANIM_RAINBOW`): Вращение спектральной радужной волны HSV (`stepMs = 20 мс` или `40 - (animParam * 34)/255 мс`).
  * `4` (`ANIM_SPARKLE`): Приглушенный базовый тон со случайными белыми искрами.
  * `5` (`ANIM_PULSE`): Двойной ритмичный пульс сердцебиения (`periodMs = 1000 мс` или `1000 - (animParam * 700)/255 мс`).
  * `6` (`ANIM_PROGRESS`): Субпиксельная шкала прогресса по кольцу, отображающая `animParam` (`0..255`) на `0..32` светодиодах.
  * `7` (`ANIM_QUADRANTS`): Четыре блока по 8 диодов (`0..7`, `8..15`, `16..23`, `24..31`), управляемые 4-битной маской `animParam & 0x0F` (`0x0F` по умолчанию при `0`).
  * `8` (`ANIM_STROBE`): Стробоскоп со скважностью `35%` (`periodMs = 160 мс` или `300 - (animParam * 220)/255 мс`).
  * `9` (`ANIM_CHASE_DUAL`): Две противоположные кометы по 5 диодов (`head1`, `head2 = head1 + 16`; `stepMs = 32 мс` или `64 - (animParam * 54)/255 мс`).
  * `10` (`ANIM_CONFETTI`): Затухающее многоцветное конфетти HSV (`fadeToBlackBy(..., 22)`).
* **`brightness` (Байт 6)**: Глобальная шкала яркости (`0` = сохранить текущую `ledBrightness`, `1..255` = обновить `ledBrightness`; по умолчанию `200`).
* **`param` (Байт 7)**: Обобщенный параметр режима (`0..255`) для `ANIM_PROGRESS`, `ANIM_QUADRANTS` и масштабируемых по темпу анимаций (`CIRCLE`, `RAINBOW`, `PULSE`, `STROBE`, `CHASE_DUAL`).
* **`flash_duration_10ms` (Байт 8)**: Длительность для `CMD_FLASH` в единицах `10 мс` (ограничивается командой хаба `FLASH:` в диапазоне `1..255`, напр., `50` = `500 мс`).
* **`flash_repeats` (Байт 9)**: Число повторов (`1..10`) для `CMD_FLASH` или таймаут в минутах (`0` = отключен, `1..255`) для `CMD_SET_SLEEP`.
* **`flags` (Байт 10)**:
  * `0x01` (`PKT_FLAG_PING_ECHO`): Выставляется хабом при ответе на `BTN_STATUS_ANNOUNCE`. Пульт не сбрасывает `lastActivityTime`, если конфигурация не менялась, и сохраняет активные переходные состояния LED (`preserveTransientState`).
  * `0x02` (`PKT_FLAG_SUPPRESS_FLASH`): Подавляет переходную вспышку `STATE_LOCKED` / `STATE_SUCCEEDED` при ответе на нажатие, сразу переходя в `STATE_IDLE`.
* **`reserved` (Байт 11)**: Всегда `0`.
* **Обратная совместимость с `len >= 6`**: `firmware-button-box/src/espnow_link.cpp` (`onDataRecv`) проверяет MAC отправителя (`receiverMac`) и принимает пакеты длиной `len >= 6`, дополняя устаревшие 6-байтные кадры v1 нулями до 12-байтного `receiver_packet_t` (`brightness = 0` сохраняет текущую яркость).

#### Семантика блокировок хаба (`Hard Red Lock` и `Custom-RGB Lock`) и разделение Standby:
* **Разделение Standby и временных сценических переопределений (`device_registry.h`)**: Каждая запись `RegisteredDevice` хранит постоянные NVS-настройки ожидания (`standby_r`, `standby_g`, `standby_b`, `standby_anim`) отдельно от временных сценических полей (`r`, `g`, `b`, `anim_mode`, `anim_param`). `saveDevice()` записывает `standby_*` и `brightness` (`brt_<id>`) в NVS, поэтому `LOCK`, `UNLOCK`, `STAGE_READY`, `STAGE_GO`, `PAUSE_ALL`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE` и `PROBE` никогда не перезаписывают сохраненные цвета команд. `RESTORE_STANDBY` копирует `standby_*` обратно в текущие `r/g/b/anim_mode` и сбрасывает `anim_param = 0`.
* **Hard Red Lock (`locked = true, soft_locked = false`)**: Используется командами `LOCK:<id>`, `LOCK_ALL` и `LOCK_OTHERS:<id>`. `sendConfigToBox()` отправляет `command = 2` (`CMD_LOCK`) с `(255, 0, 0, ANIM_STILL)` и `dev.brightness` без изменения `dev.r/g/b` или `dev.standby_*`, блокируя кнопочный пульт в сплошном ярко-красном свечении.
* **Custom-RGB Lock (`locked = true, soft_locked = true`)**: Используется, когда заблокированный пульт должен отображать не-красный цвет или быть погашен — в частности `PAUSE_ALL` `(60, 45, 10)` янтарный `STILL`, проигравшие в `HIGHLIGHT_WINNER` `(50, 0, 0)` тускло-красный `STILL`, нецелевые пульты в `SOLO_ACTIVE` `(0, 0, 0)` `STILL`, нецелевые в `PROBE` `(0, 0, 0)` `STILL`, `CONFIG_BOX`/`CONFIG_ALL` с `<lock>=1` и `SET_COLOR` для уже заблокированного пульта. `sendConfigToBox()` напрямую отправляет `command = 2` (`CMD_LOCK`) с `(dev.r, dev.g, dev.b, dev.anim_mode, dev.brightness, dev.anim_param)`. Поскольку `firmware-button-box` учитывает `(r, g, b, anim_mode, brightness, param)` в `CMD_LOCK` и при `!isPressReply` сразу переходит в `STATE_IDLE`, пульт отображает заданный цвет/анимацию при активной локальной блокировке (`isLocked = true`). При физическом нажатии в заблокированном состоянии (`status = 2` `LOCKED_ATTEMPT`) пульт дает красную вспышку `STATE_LOCKED` на `500 мс` (`isPressReply == true`) перед возвратом в `STATE_IDLE` с `(ledR, ledG, ledB, animMode)`, а хаб подавляет `PRESSED` и отправляет `BOX_ID:<id>:STATUS:LOCKED`.

---

## 3. Командный протокол хоста (Serial / BLE)

Все сообщения между хостом и хабом представляют собой ASCII-строки с завершающим символом перевода строки `\n`.

### 3.1. Команды от хоста к хабу (Host $\to$ Receiver Hub)

| Команда / Опкод | Направление | Описание | Формат данных | Фактический ответ хаба |
| :--- | :---: | :--- | :--- | :--- |
| `SET_COLOR` | Хост $\to$ Хаб | Устанавливает live RGB-цвет (и опционально анимацию); включает Custom-RGB блокировку (`soft_locked`), если пульт заблокирован | `SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]\n` | `BOX_ID:<id>:COLOR:<r>,<g>,<b>\n` + `BOX_ID:<id>:ANIM:<name>\n` |
| `CONFIG_BOX` | Хост $\to$ Хаб | Атомарная настройка standby + live RGB, анимации и опционального состояния Custom-RGB блокировки | `CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:<LOCKED\|IDLE>` |
| `CONFIG_ALL` | Хост $\to$ Хаб | Широковещательная настройка standby + live RGB, анимации и опционального состояния Custom-RGB блокировки для активных пультов | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:...` для каждого |
| `SET_ANIM` | Хост $\to$ Хаб | Устанавливает режим standby + live анимации для конкретного пульта | `SET_ANIM:<box_id>:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` |
| `SET_ANIM_ALL` | Хост $\to$ Хаб | Устанавливает режим standby + live анимации для всех активных пультов | `SET_ANIM_ALL:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` для каждого пульта |
| `LOCK` | Хост $\to$ Хаб | Жестко блокирует физическую кнопку в сплошном красном (`CMD_LOCK`) на конкретном ID пульта | `LOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` |
| `LOCK_ALL` | Хост $\to$ Хаб | Жестко блокирует все активные сопряженные пульты в сплошном красном (`CMD_LOCK`) | `LOCK_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` для каждого |
| `LOCK_OTHERS` | Хост $\to$ Хаб | Жестко блокирует все активные пульты в сплошном красном, кроме указанного ID | `LOCK_OTHERS:<except_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` для остальных |
| `UNLOCK` | Хост $\to$ Хаб | Разблокирует физическую кнопку на конкретном ID пульта | `UNLOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:IDLE\n` |
| `UNLOCK_ALL` | Хост $\to$ Хаб | Разблокирует все активные сопряженные пульты | `UNLOCK_ALL\n` | `BOX_ID:<id>:STATUS:IDLE\n` для каждого |
| `PAUSE_ALL` | Хост $\to$ Хаб | Мастер-пауза: сохраняет состояние, применяет Custom-RGB блокировку в янтарном `(60,45,10)` `STILL` | `PAUSE_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` + `SYSTEM_MSG:PAUSE_ALL_ACTIVE\n` |
| `RESUME_ALL` | Хост $\to$ Хаб | Снятие паузы: восстанавливает сохраненные состояния (или разблокирует активные пульты) | `RESUME_ALL\n` | `SYSTEM_MSG:RESUME_ALL_COMPLETE\n` |
| `STAGE_READY` | Хост $\to$ Хаб | Подготовка к раунду: **разблокирует** все пульты в красном `(255,0,0)` `PULSE` для детекции фальстарта | `STAGE_READY[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:PULSE` + `SYSTEM_MSG:STAGE_READY_ACTIVE\n` |
| `STAGE_GO` | Хост $\to$ Хаб | Старт раунда: разблокирует все пульты в ярко-зеленом `(0,255,0)` `CIRCLE` | `STAGE_GO[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:CIRCLE` + `SYSTEM_MSG:STAGE_GO_ACTIVE\n` |
| `RESTORE_STANDBY` | Хост $\to$ Хаб | Окончание раунда: восстанавливает цвета и анимации `standby_*` из NVS в разблокированном состоянии | `RESTORE_STANDBY\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:STANDBY_RESTORED\n` |
| `HIGHLIGHT_WINNER` | Хост $\to$ Хаб | Разблокирует победителя в `(0,255,0)` (или заданном RGB) `PULSE`; Custom-RGB блокирует остальных в тускло-красном `(50,0,0)` `STILL` | `HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:WINNER_HIGHLIGHTED:<id>\n` |
| `SOLO_ACTIVE` | Хост $\to$ Хаб | Разблокирует один целевой пульт с RGB/анимацией, Custom-RGB блокируя и гася `(0,0,0)` остальные | `SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<anim>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:SOLO_ACTIVE:<id>\n` |
| `PROBE` | Хост $\to$ Хаб | Идентификация физической кнопки: разблокирует цель в белом `(255,255,255)` `CIRCLE`, Custom-RGB блокирует остальные `(0,0,0)` | `PROBE:<box_id>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:PROBE_ACTIVE:<id>\n` |
| `UNPROBE` | Хост $\to$ Хаб | Отменяет режим идентификации и возвращает сохраненные состояния всем пультам | `UNPROBE\n` | `SYSTEM_MSG:PROBE_RESTORED\n` |
| `UNREGISTER` | Хост $\to$ Хаб | Помечает пульт неактивным, вызывает `esp_now_del_peer` и удаляет все ключи NVS (`act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_`, `brt_`) | `UNREGISTER:<box_id>\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:Unregistered Box ID <id>\n` |
| `LIST_DEVICES` | Хост $\to$ Хаб | Запрашивает дамп статусов, цветов и анимаций всех активных пультов | `LIST_DEVICES\n` | Строки `BOX_ID:<id>:STATUS/COLOR/ANIM` (или `SYSTEM_MSG:No active devices in registry.`) |
| `RESET_ALL` / `CLEAR_DEVICES` | Хост $\to$ Хаб | Удаляет пиры ESP-NOW, снимает регистрацию всех пультов и очищает NVS-пространство `receiver-hub` | `RESET_ALL\n` или `CLEAR_DEVICES\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:All devices reset and NVS cleared.\n` |
| `SLEEP` | Хост $\to$ Хаб | Переводит указанный активный пульт в глубокий сон немедленно (`CMD_SLEEP`) | `SLEEP:<box_id>\n` | `SYSTEM_MSG:SLEEP_SENT:<id>\n` |
| `SLEEP_ALL` | Хост $\to$ Хаб | Переводит все активные пульты в глубокий сон немедленно (`CMD_SLEEP`) | `SLEEP_ALL\n` | `SYSTEM_MSG:SLEEP_ALL_SENT\n` |
| `SET_SLEEP_TIMEOUT` | Хост $\to$ Хаб | Задает таймаут глубокого сна по простою (`0` = откл., `1..255` мин) одному или всем пультам (`CMD_SET_SLEEP`) | `SET_SLEEP_TIMEOUT:[<box_id>:]<min>\n` | `SYSTEM_MSG:SLEEP_TIMEOUT_ALL:<min>\n` или `SYSTEM_MSG:SLEEP_TIMEOUT:<id>:<min>\n` |
| `ENTER_OTA` | Хост $\to$ Хаб | Переводит указанный активный пульт в режим беспроводного SoftAP OTA (`CMD_ENTER_OTA`) | `ENTER_OTA:<box_id>\n` | `SYSTEM_MSG:ENTER_OTA_SENT:<id>\n` |
| `SET_BRIGHTNESS` | Хост $\to$ Хаб | Задает глобальную яркость LED (`1..255`, сохраняется в NVS `brt_<id>`) одному или всем пультам | `SET_BRIGHTNESS:[<box_id>:]<val>\n` | `SYSTEM_MSG:BRIGHTNESS_ALL:<val>\n` или `SYSTEM_MSG:BRIGHTNESS:<id>:<val>\n` |
| `SET_PARAM` | Хост $\to$ Хаб | Устанавливает временный параметр анимации `anim_param` (`0..255`) для конкретного пульта | `SET_PARAM:<box_id>:<val>\n` | `SYSTEM_MSG:PARAM:<id>:<val>\n` |
| `SET_PARAM_ALL` | Хост $\to$ Хаб | Устанавливает временный параметр анимации `anim_param` (`0..255`) для всех активных пультов | `SET_PARAM_ALL:<val>\n` | `SYSTEM_MSG:PARAM_ALL:<val>\n` |
| `FLASH` | Хост $\to$ Хаб | Запускает неразрушающую вспышку `CMD_FLASH` (`dur_ms` по умолчанию `500`, `repeats` `1..10`) | `FLASH:<box_id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]\n` | Отправляет `CMD_FLASH` (`dur10 = clamp(dur_ms/10, 1..255)`) |

---

### 3.2. События и телеметрия от хаба к хосту (Receiver Hub $\to$ Host)

| Опкод события | Направление | Описание | Пример строки | Реакция в хост-приложении |
| :--- | :---: | :--- | :--- | :--- |
| `BOX_ID...STATUS` | Хаб $\to$ Хост | Изменение статуса кнопки пульта | `BOX_ID:1:STATUS:PRESSED\n` | Эмит `button-event`, запуск FSM, воспроизведение звука |
| `BOX_ID...COLOR` | Хаб $\to$ Хост | Подтверждение цвета подсветки RGB | `BOX_ID:1:COLOR:0,128,255\n` | Обновление цветового индикатора в UI |
| `BOX_ID...ANIM` | Хаб $\to$ Хост | Подтверждение режима анимации пульта | `BOX_ID:1:ANIM:BREATHING\n` | Обновление состояния анимации в `useButtonBox` |
| `BOX_ID...CONNECTED` | Хаб $\to$ Хост | Сигнал включения или переподключения (>8с) пульта | `BOX_ID:1:CONNECTED\n` | Автосинхронизация (`CONFIG_BOX`) с палитрой сессии |
| `BOX_ID...FW` | Хаб $\to$ Хост | Сообщает версию прошивки v2-пульта при первом `ANNOUNCE` или смене версии | `BOX_ID:1:FW:2.0\n` | Фиксирует ревизию прошивки подключенного пульта |
| `BOX_ID...EVENT` | Хаб $\to$ Хост | Передает вторичные события ввода (`RELEASED`, `LONG_PRESS`) от v2-пультов | `BOX_ID:1:EVENT:RELEASED\n`, `BOX_ID:1:EVENT:LONG_PRESS\n` | Передает телеметрию отпускания и 1с удержания без повторного `PRESSED` |
| `SYSTEM_MSG` | Хаб $\to$ Хост | Диагностика, подтверждения стадий или пинг | `SYSTEM_MSG:STAGE_READY_ACTIVE\n` | Вывод в консоль; обновление таймштампа пинга |

#### Возможные значения статусов:
* `IDLE`: Пульт в сети, разблокирован и готов к нажатию.
* `PRESSED`: Кнопка физически нажата игроком.
* `LOCKED`: Кнопка заблокирована хостом от повторных нажатий.
* `SUCCESS`: Действие подтверждено как правильное/победное.
* `FAILED`: Ошибка игрока или штраф.
* `DISQUALIFIED`: Фальстарт во время фазы ожидания.
* `UNREGISTERED`: Устройство удалено из реестра сессии.

---

## 4. Примеры реальных трассировок пакетов и Hex-дампов

### 4.1. Включение пульта и регистрация в реестре

```text
[Включение питания пульта]
ESP-NOW TX (6 байт): 00 00 01 02 00 00  (box_id: 0, status: 0 [ANNOUNCE], seq: 1, fw: 2.0, flags: 0x00)
  └─> Хаб находит совпадение по MAC [34:85:18:90:AB:CD] -> Назначает ID 1
Вывод хаба в Serial:
  BOX_ID:1:STATUS:IDLE\n
  BOX_ID:1:COLOR:0,128,255\n
  BOX_ID:1:ANIM:BREATHING\n
  SYSTEM_MSG:[NEW DEVICE] Box ID:1 | MAC:34:85:18:90:AB:CD | Lock:NO\n
  BOX_ID:1:CONNECTED\n
  BOX_ID:1:FW:2.0\n
ESP-NOW RX на пульте (12 байт): 03 00 80 FF 01 00 C8 00 00 00 01 00
  (cmd: 3 [UNLOCK], r:0, g:128, b:255, id:1, anim:0, brt:200, param:0, dur10:0, rep:0, flags:0x01 [PING_ECHO], res:0)
```

### 4.2. Нажатие кнопки в режиме «Дуэль кнопок»

```text
[Игрок нажимает Пульт #1]
ESP-NOW TX (6 байт): 01 01 02 02 00 00  (box_id: 1, status: 1 [PRESSED], seq: 2, fw: 2.0, flags: 0x00)
Вывод хаба в Serial:
  BOX_ID:1:STATUS:PRESSED\n
Логика хоста: FirstWin фиксирует лидера -> Хост шлет команду блокировки соперников:
Команда хоста в Serial:
  LOCK_OTHERS:1\n
Вывод хаба в Serial:
  BOX_ID:2:STATUS:LOCKED\n
  BOX_ID:3:STATUS:LOCKED\n
ESP-NOW RX на Пульте #2 (12 байт): 02 FF 00 00 02 01 C8 00 00 00 00 00  (cmd: 2 [LOCK], r:255, g:0, b:0, id:2, anim:1 [STILL], brt:200)
ESP-NOW RX на Пульте #3 (12 байт): 02 FF 00 00 03 01 C8 00 00 00 00 00  (cmd: 2 [LOCK], r:255, g:0, b:0, id:3, anim:1 [STILL], brt:200)
```

### 4.3. Назначение цветов в режиме «Угадай цвет»

```text
Команда хоста в Serial:
  SET_COLOR:1:239,68,68\n    (Пульт 1 -> Красный #ef4444)
  SET_COLOR:2:59,130,246\n   (Пульт 2 -> Синий #3b82f6)
Вывод хаба в Serial:
  BOX_ID:1:COLOR:239,68,68\n
  BOX_ID:1:ANIM:BREATHING\n
  BOX_ID:2:COLOR:59,130,246\n
  BOX_ID:2:ANIM:BREATHING\n
ESP-NOW RX на Пульте #1 (12 байт): 03 EF 44 44 01 00 C8 00 00 00 00 00  (cmd: 3 [UNLOCK], r:239, g:68, b:68, id:1, anim:0, brt:200)
ESP-NOW RX на Пульте #2 (12 байт): 03 3B 82 F6 02 00 C8 00 00 00 00 00  (cmd: 3 [UNLOCK], r:59, g:130, b:246, id:2, anim:0, brt:200)
```

---

## 5. Обработка сбоев, таймауты и самовосстановление

1. **Мониторинг соединения и Keepalive**:
   * Хаб каждые **3000 мс** транслирует в порт строку `SYSTEM_MSG:Receiver hub is active and listening...`.
   * Хост отслеживает `lastPingTime = Date.now()`. Если данных нет более 5000 мс, UI выставляет статус `ОФЛАЙН / РАССИНХРОНИЗАЦИЯ`.
2. **Защита от поврежденных пакетов**:
   * Парсер `handle_serial_line` в Rust строго проверяет количество двоеточий (`split(':').len() == 4`).
   * Неполные или искаженные строки при горячем подключении безопасно игнорируются без сбоя рантайма.
3. **Обработка сбоев доставки ESP-NOW и индикация офлайна**:
   * Функция `onDataSent` в `firmware-button-box` отслеживает статус доставки: при сбое MAC ACK нажатия кнопки (или отсутствии ответа хаба за `1500 мс`) `STATE_PRESSED` переходит в `STATE_FAILED` (красная вспышка на `700 мс`). Три пропущенных Keepalive-ответа переводят флаг `connectionEstablished = false`, что включает слабый темно-красный импульс на 4 кардинальных пикселях (`0, 8, 16, 24`) каждые `2000 мс`, если подсветка не погашена.
4. **Автосинхронизация при первом подключении в сессии**:
   * При включении пульта или повторном выходе на связь после офлайна (> 8 с) хаб-приемник передает `BOX_ID:<id>:STATUS:IDLE`, `BOX_ID:<id>:CONNECTED` и (для v2-пультов) `BOX_ID:<id>:FW:<maj>.<min>`.
   * Хост-приложение мгновенно перезаписывает устаревшую конфигурацию пульта из памяти NVS или прошлых сессий (`CONFIG_BOX`), выставляя активный цвет палитры сессии и текущий режим анимации.
