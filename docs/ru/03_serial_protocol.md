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

### 1.2. Матрица UUID сервиса Bluetooth Low Energy (NUS)

Хаб-приемник на базе ESP32 анонсирует имя `QuestHub-Receiver` со службой Nordic Semiconductor UART Service:

| Сервис / Характеристика | UUID | Свойства | Направление | Назначение |
| :--- | :--- | :--- | :---: | :--- |
| **NUS Service** | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | Primary Service | — | Корневая служба Nordic UART |
| **NUS RX Characteristic** | `6e400002-b5a3-f393-e0a9-e50e24dcca9e` | Write, Write Without Response | Хост $\to$ Хаб | Входящий поток команд от хоста |
| **NUS TX Characteristic** | `6e400003-b5a3-f393-e0a9-e50e24dcca9e` | Notify (с дескриптором BLE 2902) | Хаб $\to$ Хост | Асинхронные уведомления и события |

---

## 2. Бинарные структуры радиоканала ESP-NOW

Беспроводные пульты и хаб обмениваются фиксированными упакованными структурами, объявленными в `main.h`.

### 2.1. Пакет от пульта к приемнику (`button_box_packet_t`)

Размер: **2 байта** (`__attribute__((packed))`).

```c
typedef struct __attribute__((packed)) {
    uint8_t box_id; // Номер пульта (0 = автоназначение при включении, 1..10 = активный ID)
    uint8_t status; // 0 = ANNOUNCE/PING, 1 = PRESSED, 2 = LOCKED_ATTEMPT
} button_box_packet_t;
```

#### Описание полей:
* **`box_id` (Байт 0)**:
  * `0`: Новый или неинициализированный пульт (запрос выдачи ID).
  * `1`–`10`: Текущий ID пульта, сохраненный в памяти RTC.
* **`status` (Байт 1)**:
  * `0` (`ANNOUNCE`): Отправляется при включении и каждые 5000 мс в качестве Keepalive-пинга.
  * `1` (`PRESSED`): Физическое нажатие кнопки в разблокированном состоянии (спад уровня на GPIO 3).
  * `2` (`LOCKED_ATTEMPT`): Попытка нажатия кнопки во время блокировки.

---

### 2.2. Пакет от приемника к пульту (`receiver_packet_t`)

Размер: **6 байт** (`__attribute__((packed))`).

```c
typedef struct __attribute__((packed)) {
    uint8_t command;     // Команда: 1=SET_COLOR, 2=LOCK, 3=UNLOCK, 4=CONFIRM_SUCCESS (5=SET_CONFIG на пульте)
    uint8_t r;           // Красный канал RGB (0–255)
    uint8_t g;           // Зеленый канал RGB (0–255)
    uint8_t b;           // Синий канал RGB (0–255)
    uint8_t assigned_id; // Назначенный номер пульта (1..10)
    uint8_t anim_mode;   // Режим анимации: 0=BREATHING, 1=STILL, 2=CIRCLE, 3=RAINBOW, 4=SPARKLE, 5=PULSE
} receiver_packet_t;
```

#### Описание полей:
* **`command` (Байт 0)**:
  * `1` (`SET_COLOR`) / `5` (`SET_CONFIG`): Поддерживаются на `firmware-button-box` для обновления RGB и `anim_mode`. *(Примечание: `sendConfigToBox()` на `firmware-receiver` всегда передает `2` при блокировке или `3` при разблокировке.)*
  * `2` (`LOCK`): Установить `isLocked = true`; переключить пульт в сплошной красный свет (`STATE_LOCKED`).
  * `3` (`UNLOCK`): Установить `isLocked = false`; применить `r, g, b` и `anim_mode` (включая зеленую вспышку `STATE_SUCCEEDED` при подтверждении нажатия).
  * `4` (`CONFIRM_SUCCESS`): Подтвердить победное нажатие; снять блокировку и запустить 1-секундную зеленую вспышку (`STATE_SUCCEEDED`).
* **`r`, `g`, `b` (Байты 1–3)**: Компоненты цвета подсветки (0–255).
* **`assigned_id` (Байт 4)**: Авторитетный идентификатор устройства из реестра NVS хаба.
* **`anim_mode` (Байт 5)**:
  * `0` (`BREATHING`): Плавная синусоидальная пульсация яркости (`beatsin8(16, 18, 100)`).
  * `1` (`STILL`): Статичное постоянное свечение на фиксированном уровне яркости.
  * `2` (`CIRCLE`): Бегущая по кругу комета из 6 диодов по 32-пиксельному кольцу.
  * `3` (`RAINBOW`): Непрерывное вращение спектральной радужной волны HSV.
  * `4` (`SPARKLE`): Приглушенный базовый тон со случайными белыми вспышками.
  * `5` (`PULSE`): Двойной ритмичный пульс сердцебиения (`1000 мс` период).

---

## 3. Командный протокол хоста (Serial / BLE)

Все сообщения между хостом и хабом представляют собой ASCII-строки с завершающим символом перевода строки `\n`.

### 3.1. Команды от хоста к хабу (Host $\to$ Receiver Hub)

| Команда / Опкод | Направление | Описание | Формат данных | Фактический ответ хаба |
| :--- | :---: | :--- | :--- | :--- |
| `SET_COLOR` | Хост $\to$ Хаб | Устанавливает цвет RGB (и опционально анимацию) для пульта | `SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]\n` | `BOX_ID:<id>:COLOR:<r>,<g>,<b>\n` + `BOX_ID:<id>:ANIM:<name>\n` |
| `CONFIG_BOX` | Хост $\to$ Хаб | Атомарная настройка RGB, анимации и опционально блокировки | `CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:<LOCKED\|IDLE>` |
| `CONFIG_ALL` | Хост $\to$ Хаб | Широковещательная настройка RGB, анимации и блокировки активных пультов | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]\n` | `BOX_ID:<id>:COLOR:...`, `ANIM:<name>`, `STATUS:...` для каждого |
| `SET_ANIM` | Хост $\to$ Хаб | Устанавливает режим анимации для конкретного пульта | `SET_ANIM:<box_id>:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` |
| `SET_ANIM_ALL` | Хост $\to$ Хаб | Устанавливает режим анимации для всех активных пультов | `SET_ANIM_ALL:<anim>\n` | `BOX_ID:<id>:ANIM:<name>\n` для каждого пульта |
| `LOCK` | Хост $\to$ Хаб | Блокирует кнопку конкретного пульта | `LOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` |
| `LOCK_ALL` | Хост $\to$ Хаб | Блокирует все активные подключенные пульты | `LOCK_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` для каждого |
| `LOCK_OTHERS` | Хост $\to$ Хаб | Блокирует все пульты, кроме указанного ID | `LOCK_OTHERS:<except_id>\n` | `BOX_ID:<id>:STATUS:LOCKED\n` для остальных |
| `UNLOCK` | Хост $\to$ Хаб | Разблокирует конкретный пульт | `UNLOCK:<box_id>\n` | `BOX_ID:<id>:STATUS:IDLE\n` |
| `UNLOCK_ALL` | Хост $\to$ Хаб | Разблокирует все активные подключенные пульты | `UNLOCK_ALL\n` | `BOX_ID:<id>:STATUS:IDLE\n` для каждого |
| `PAUSE_ALL` | Хост $\to$ Хаб | Мастер-пауза: сохраняет состояние, блокирует пульты в янтарном `(60,45,10)` `STILL` | `PAUSE_ALL\n` | `BOX_ID:<id>:STATUS:LOCKED\n` + `SYSTEM_MSG:PAUSE_ALL_ACTIVE\n` |
| `RESUME_ALL` | Хост $\to$ Хаб | Снятие паузы: восстанавливает сохраненные состояния (или разблокирует пульты) | `RESUME_ALL\n` | `SYSTEM_MSG:RESUME_ALL_COMPLETE\n` |
| `STAGE_READY` | Хост $\to$ Хаб | Подготовка к раунду: **разблокирует** пульты в красном `(255,0,0)` `PULSE` для детекции фальстарта | `STAGE_READY[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:PULSE` + `SYSTEM_MSG:STAGE_READY_ACTIVE\n` |
| `STAGE_GO` | Хост $\to$ Хаб | Старт раунда: разблокирует пульты в ярко-зеленом `(0,255,0)` `CIRCLE` | `STAGE_GO[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:STATUS:IDLE`, `COLOR`, `ANIM:CIRCLE` + `SYSTEM_MSG:STAGE_GO_ACTIVE\n` |
| `RESTORE_STANDBY` | Хост $\to$ Хаб | Окончание раунда: восстанавливает цвета и анимации из NVS в разблокированном состоянии | `RESTORE_STANDBY\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:STANDBY_RESTORED\n` |
| `HIGHLIGHT_WINNER` | Хост $\to$ Хаб | Разблокирует победителя в `(0,255,0)` `PULSE`, блокирует остальных в `(50,0,0)` `STILL` | `HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:WINNER_HIGHLIGHTED:<id>\n` |
| `SOLO_ACTIVE` | Хост $\to$ Хаб | Разблокирует один целевой пульт, блокируя и гася `(0,0,0)` остальные | `SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<anim>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:SOLO_ACTIVE:<id>\n` |
| `PROBE` | Хост $\to$ Хаб | Идентификация: разблокирует цель в белом `(255,255,255)` `CIRCLE`, блокирует и гасит остальные | `PROBE:<box_id>\n` | `BOX_ID:<id>:...` + `SYSTEM_MSG:PROBE_ACTIVE:<id>\n` |
| `UNPROBE` | Хост $\to$ Хаб | Завершение идентификации с возвратом сохраненных состояний | `UNPROBE\n` | `SYSTEM_MSG:PROBE_RESTORED\n` |
| `UNREGISTER` | Хост $\to$ Хаб | Деактивирует пульт и удаляет его ключи NVS (`act_`, `mac_`, `anim_`) | `UNREGISTER:<box_id>\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:Unregistered Box ID <id>\n` |
| `LIST_DEVICES` | Хост $\to$ Хаб | Запрашивает дамп статусов, цветов и анимаций активных пультов | `LIST_DEVICES\n` | Строки `BOX_ID:<id>:STATUS/COLOR/ANIM` (или `No active devices...`) |
| `RESET_ALL` / `CLEAR_DEVICES` | Хост $\to$ Хаб | Сбрасывает регистрацию всех пультов и очищает NVS `receiver-hub` | `RESET_ALL\n` или `CLEAR_DEVICES\n` | `BOX_ID:<id>:STATUS:UNREGISTERED\n` + `SYSTEM_MSG:All devices reset...` |

---

### 3.2. События и телеметрия от хаба к хосту (Receiver Hub $\to$ Host)

| Опкод события | Направление | Описание | Пример строки | Реакция в хост-приложении |
| :--- | :---: | :--- | :--- | :--- |
| `BOX_ID...STATUS` | Хаб $\to$ Хост | Изменение статуса кнопки пульта | `BOX_ID:1:STATUS:PRESSED\n` | Эмит `button-event`, запуск FSM, воспроизведение звука |
| `BOX_ID...COLOR` | Хаб $\to$ Хост | Подтверждение цвета подсветки RGB | `BOX_ID:1:COLOR:0,128,255\n` | Обновление цветового индикатора в UI |
| `BOX_ID...ANIM` | Хаб $\to$ Хост | Подтверждение режима анимации пульта | `BOX_ID:1:ANIM:BREATHING\n` | Обновление состояния анимации в `useButtonBox` |
| `BOX_ID...CONNECTED` | Хаб $\to$ Хост | Сигнал включения или переподключения (>8с) пульта | `BOX_ID:1:CONNECTED\n` | Автосинхронизация (`CONFIG_BOX`) с палитрой сессии |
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
ESP-NOW TX (2 байта): 00 00  (box_id: 0, status: 0 [ANNOUNCE])
  └─> Хаб находит совпадение по MAC [34:85:18:90:AB:CD] -> Назначает ID 1
Вывод хаба в Serial:
  BOX_ID:1:STATUS:IDLE\n
  BOX_ID:1:COLOR:0,128,255\n
  BOX_ID:1:ANIM:BREATHING\n
  SYSTEM_MSG:[NEW DEVICE] Box ID:1 | MAC:34:85:18:90:AB:CD | Lock:NO\n
ESP-NOW RX на пульте (6 байт): 03 00 80 FF 01 00  (cmd: 3 [UNLOCK], r:0, g:128, b:255, id:1, anim:0)
```

### 4.2. Нажатие кнопки в режиме «Дуэль кнопок»

```text
[Игрок нажимает Пульт #1]
ESP-NOW TX (2 байта): 01 01  (box_id: 1, status: 1 [PRESSED])
Вывод хаба в Serial:
  BOX_ID:1:STATUS:PRESSED\n
Логика хоста: FirstWin фиксирует лидера -> Хост шлет команду блокировки соперников:
Команда хоста в Serial:
  LOCK_OTHERS:1\n
Вывод хаба в Serial:
  BOX_ID:2:STATUS:LOCKED\n
  BOX_ID:3:STATUS:LOCKED\n
ESP-NOW RX на Пульте #2 (6 байт): 02 00 80 FF 02 00  (cmd: 2 [LOCK], r:0, g:128, b:255, id:2, anim:0)
ESP-NOW RX на Пульте #3 (6 байт): 02 00 80 FF 03 00  (cmd: 2 [LOCK], r:0, g:128, b:255, id:3, anim:0)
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
ESP-NOW RX на Пульте #1 (6 байт): 03 EF 44 44 01 00  (cmd: 3 [UNLOCK], r:239, g:68, b:68, id:1, anim:0)
ESP-NOW RX на Пульте #2 (6 байт): 03 3B 82 F6 02 00  (cmd: 3 [UNLOCK], r:59, g:130, b:246, id:2, anim:0)
```

---

## 5. Обработка сбоев, таймауты и самовосстановление

1. **Мониторинг соединения и Keepalive**:
   * Хаб каждые **3000 мс** транслирует в порт строку `SYSTEM_MSG:Receiver hub is active and listening...`.
   * Хост отслеживает `lastPingTime = Date.now()`. Если данных нет более 5000 мс, UI выставляет статус `ОФЛАЙН / РАССИНХРОНИЗАЦИЯ`.
2. **Защита от поврежденных пакетов**:
   * Парсер `handle_serial_line` в Rust строго проверяет количество двоеточий (`split(':').len() == 4`).
   * Неполные или искаженные строки при горячем подключении безопасно игнорируются без сбоя рантайма.
3. **Обработка сбоев доставки ESP-NOW**:
   * Функция `onDataSent` в `firmware-button-box` отслеживает статус доставки: при сбое MAC ACK нажатия кнопки (или отсутствии ответа хаба за `1500 мс`) `STATE_PRESSED` переходит в `STATE_FAILED` (красная вспышка на 1000 мс). Три пропущенных Keepalive-ответа переводят флаг `connectionEstablished = false` без изменения фоновой LED-анимации.
4. **Автосинхронизация при первом подключении в сессии**:
   * При включении пульта или повторном выходе на связь после офлайна (> 8 с) хаб-приемник передает `BOX_ID:<id>:STATUS:IDLE` и `BOX_ID:<id>:CONNECTED`.
   * Хост-приложение мгновенно перезаписывает устаревшую конфигурацию пульта из памяти NVS или прошлых сессий (`CONFIG_BOX`), выставляя активный цвет палитры сессии и текущий режим анимации.
