# Архитектура системы и технический дизайн (System Architecture)

> **Проект**: Hello Party Quest (Quest Hub)  
> **Версия экосистемы**: v0.1.5  
> **Целевые платформы**: iPadOS (iOS 17+), macOS (12+), ESP32-WROOM-32 (Хаб-приемник), ESP32-C3 SuperMini (Беспроводные пульты)

---

## 1. Высокоуровневый обзор архитектуры

**Hello Party Quest** — это высокопроизводительная аппаратно-программная экосистема для проведения интерактивных викторин, телешоу и брейн-рингов с ультранизкой задержкой отклика (< 5 мс).

Архитектура системы разделена на три ключевых звена:
1. **Уровень беспроводных контроллеров (Пульты-клиенты)**: Автономные устройства на базе ESP32-C3 SuperMini с аркадными кнопками, адресными кольцами WS2812B RGB (32 светодиода) и энергосбережением через глубокий сон (Deep Sleep) с пробуждением по прерыванию.
2. **Уровень аппаратного шлюза (Хаб-приемник)**: Микроконтроллер ESP32-WROOM-32, работающий в режиме Wi-Fi Station на зафиксированном 1-м канале (`DE:AD:BE:EF:32:01`). Он транслирует радиопакеты **ESP-NOW** в хост-систему через **USB Serial** (115200 бод) или **Bluetooth Low Energy (BLE)** по протоколу Nordic UART Service (NUS).
3. **Уровень хост-приложения и презентации**: Кроссплатформенное приложение на **Tauri v2** (Rust-бэкенд + React 18 фронтенд), управляющее конечными автоматами игр, подсчетом очков, процедурным звуковым синтезом, окном проектора для зрителей и эмуляцией горячих клавиш ОС.

```mermaid
flowchart TD
    subgraph Presentation ["Уровень представления (Tauri v2 + React 18)"]
        AdminConsole["Панель ведущего (iPad / Mac)"]
        ProjectorWindow["Экран проектора (AirPlay / HDMI)"]
        SoundEngine["Полифонический синтезатор Web Audio"]
    end

    subgraph HostBackend ["Уровень бэкенда хоста (Rust / Tokio / Btleplug)"]
        SerialDriver["Драйвер SerialPort (115200 бод 8N1)"]
        BleDriver["Драйвер CoreBluetooth NUS BLE"]
        MacroEngine["Инжектор макросов Enigo"]
        StateDispatcher["Диспетчер событий и мост IPC"]
    end

    subgraph ReceiverHub ["Аппаратный шлюз (ESP32-WROOM-32)"]
        BleNusServer["GATT BLE NUS Сервер"]
        UsbUartBridge["USB-UART мост CP2102/CH340"]
        NvsRegistry["Реестр устройств NVS (Preferences.h)"]
        EspNowRouter["Радиомаршрутизатор ESP-NOW (Канал 1)"]
    end

    subgraph WirelessControllers ["Беспроводные пульты (ESP32-C3 SuperMini)"]
        Box1["Пульт #1\nGPIO 3 (Вход) + GPIO 4 (WS2812 32-LED)"]
        Box2["Пульт #2\nGPIO 3 (Вход) + GPIO 4 (WS2812 32-LED)"]
        BoxN["Пульт #N\nGPIO 3 (Вход) + GPIO 4 (WS2812 32-LED)"]
    end

    AdminConsole <-->|События IPC / Синхронизация| StateDispatcher
    ProjectorWindow <-->|Локальный веб-канал / Multi-Window| StateDispatcher
    SoundEngine <-->|Триггеры аудио| AdminConsole

    StateDispatcher <-->|Поток чтения/записи| SerialDriver
    StateDispatcher <-->|Асинхронная задача Tokio| BleDriver
    StateDispatcher -->|Макросы клавиатуры ОС| MacroEngine

    SerialDriver <-->|USB кабель (macOS)| UsbUartBridge
    BleDriver <-->|BLE 2.4 GHz NUS (iPadOS/macOS)| BleNusServer

    UsbUartBridge <--> EspNowRouter
    BleNusServer <--> EspNowRouter
    EspNowRouter <--> NvsRegistry

    EspNowRouter <-->|Радио ESP-NOW <5мс| Box1
    EspNowRouter <-->|Радио ESP-NOW <5мс| Box2
    EspNowRouter <-->|Радио ESP-NOW <5мс| BoxN
```

---

## 2. Диаграммы последовательностей и потоки данных

### 2.1. От физического нажатия кнопки до отрисовки в UI и на проекторе

```mermaid
sequenceDiagram
    autonumber
    actor Player as Игрок
    participant Box as Пульт (ESP32-C3)
    participant Hub as Хаб-приемник (ESP32)
    participant Rust as Rust-бэкенд Tauri
    participant React as Консоль ведущего (React)
    participant Projector as Экран проектора
    participant Audio as Аудиодвижок Web Audio

    Player->>Box: Нажатие аркадной кнопки (GPIO 3 LOW)
    Box->>Box: FastLED вспышка желтым (STATE_PRESSED)
    Box->>Hub: Пакет ESP-NOW button_box_packet_t (box_id: 1, status: 1)
    Hub->>Hub: Проверка NVS блокировки и регистрация MAC
    Hub->>Rust: Строка Serial/BLE "BOX_ID:1:STATUS:PRESSED\n"
    Rust->>Rust: Парсинг в handle_serial_line()
    Rust->>React: emit("button-event", { box_id: 1, status: "PRESSED" })
    
    rect rgb(20, 30, 50)
        Note over React,Projector: Обработка автоматом состояний и проектором
        React->>React: Оценка FSM (режим FirstWin / Квиз-триггер)
        React->>Audio: soundEngine.playSfx(SoundEffectType.Buzzer)
        React->>Rust: send_serial_cmd("LOCK_OTHERS:1\n")
        Rust->>Hub: Отправка команды через Serial/BLE
        Hub->>Box: ESP-NOW receiver_packet_t (cmd: 2 [LOCK], box_id: 2..N)
        React->>Projector: Трансляция состояния (winnerId: 1, timers)
        Projector->>Projector: Отрисовка карточки победителя и запуск анимаций
    end
```

### 2.2. Поток команд хоста и световой индикации

```mermaid
sequenceDiagram
    autonumber
    actor Host as Ведущий (Host)
    participant React as Консоль ведущего (React)
    participant Rust as Rust-бэкенд Tauri
    participant Hub as Хаб-приемник (ESP32)
    participant Box as Пульт (ESP32-C3)

    Host->>React: Выбор режима «Угадай цвет» и клик «Старт»
    React->>React: Назначение случайных цветов палитры на активные пульты
    React->>Rust: send_serial_cmd("SET_COLOR:1:255,0,0\n")
    Rust->>Hub: Serial/BLE "SET_COLOR:1:255,0,0\n"
    Hub->>Hub: Обновление кэша NVS (r_1, g_1, b_1)
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 1, r: 255, g: 0, b: 0, assigned_id: 1)
    Box->>Box: FastLED обновляет буфер кадра -> Постоянный красный цвет
    React->>Rust: send_serial_cmd("UNLOCK_ALL\n")
    Rust->>Hub: Serial/BLE "UNLOCK_ALL\n"
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 3 [UNLOCK])
    Box->>Box: isLocked = false -> Запуск эффекта дыхания цвета
```

---

## 3. Архитектура подсистем

### 3.1. Прошивки микроконтроллеров (`firmware-receiver` и `firmware-button-box`)

#### А. Прошивка беспроводного пульта (`firmware-button-box`)
* **Назначение выводов (Pinout)**:
  * `BUTTON_PIN`: GPIO 3 (Активный `LOW`, внутренний `INPUT_PULLUP`).
  * `LED_PIN`: GPIO 4 (Линия данных адресных светодиодов WS2812B, 32 шт.).
* **Энергосбережение и память RTC**:
  * Переменные сохраняются в энергонезависимой памяти RTC (`RTC_DATA_ATTR`):
    * `RTC_DATA_ATTR bool isLocked;`
    * `RTC_DATA_ATTR uint8_t ledR, ledG, ledB;`
    * `RTC_DATA_ATTR uint8_t boxId;`
  * При отсутствии активности более 10 минут (`600,000 мс`) пульт отключает радиомодуль, очищает буфер FastLED, настраивает пробуждение `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)` и уходит в глубокий сон с током потребления < 15 мкА.
  * Пробуждение по нажатию кнопки немедленно отправляет пакет нажатия без задержек на подключение к сети.
* **Антидребезг и анимации FastLED**:
  * Аппаратный порог антидребезга: 50 мс.
  * Эффект дыхания синусоидой `beatsin8(15, 15, 110)` в состоянии ожидания `STATE_IDLE`.

#### Б. Прошивка хаба-приемника (`firmware-receiver`)
* **Радиомодуль**: Режим Wi-Fi Station, фиксированный Канал 1, MAC-адрес `DE:AD:BE:EF:32:01`.
* **Энергонезависимое хранилище NVS**: Библиотека `Preferences` (пространство имен `receiver-hub`) хранит до `MAX_DEVICES = 10` пультов (`act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`).
* **Двойной транспорт**:
  * USB-UART (CP2102/CH340) на скорости 115200 бод.
  * GATT BLE Сервер с именем `QuestHub-Receiver` (Nordic UART Service).

---

### 3.2. Нативный бэкенд на Rust (`host-app/src-tauri`)

| Модуль | Стек | Описание |
| :--- | :--- | :--- |
| [`serial.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/serial.rs) | Крейт `serialport` | Обеспечивает связь по USB Serial (115200 бод) на macOS. Запускает поток с `BufReader` для построчного парсинга `\n` и отправки событий `serial-rx` и `button-event`. |
| [`ble.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/ble.rs) | Крейт `btleplug` | Кроссплатформенный стек CoreBluetooth для iPadOS и macOS. Сканирует устройства с сервисом NUS, слушает уведомления TX и отправляет команды в характеристику RX. |
| [`macros.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/macros.rs) | Крейт `enigo` | Эмулирует нажатия клавиш ОС (напр. `Cmd+Space`, `F5`, `1-9`). Содержит проверку прав Универсального доступа macOS через `AXIsProcessTrusted()`. |
| [`lib.rs`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/host-app/src-tauri/src/lib.rs) | Рантайм Tauri | Управляет мульти-оконной структурой (`main` консоль и `projector` проектор), системным треем и диалогами сохранения файлов. |

---

### 3.3. Фронтенд на React и архитектура хуков (`host-app/src`)

* **Слой пользовательских хуков**:
  * `useButtonBox`: Реактивный реестр пультов, статусы блокировок, телеметрия и пинги.
  * `useSerialConnection`: Управление двойным режимом связи (Serial / BLE) и жизненным циклом подключения.
  * `useTeamManager`: Управление 4 моделями распределения кнопок, ростерами и очками.
  * `useProjectorSync`: Синхронизация второго экрана с визуальными эффектами, масками зума/блюра и таймерами.
  * `useI18n`: Полная мультиязычность интерфейса (RU / EN) без хардкода строк.
* **Синтезатор звуков (`soundEngine.ts`)**:
  * Процедурный Web Audio API синтезатор с 5 звуковыми паками (`TvQuiz`, `ClassicArcade`, `MinimalDigital`, `CartoonFun`, `Custom`) и генератором тонов Симона (`playSimonTone`).
  * Поддержка загрузки пользовательских аудиофайлов с сохранением в IndexedDB.
