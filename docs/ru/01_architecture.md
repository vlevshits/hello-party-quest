# Архитектура системы и технический дизайн (System Architecture)

> **Проект**: Hello Party Quest (Quest Hub)  
> **Версия экосистемы**: v0.1.7  
> **Целевые платформы**: iPadOS (iOS 17+), macOS (12+), ESP32-WROOM-32 (Хаб-приемник), ESP32-C3 SuperMini (Беспроводные пульты)

---

## 1. Высокоуровневый обзор архитектуры

**Hello Party Quest** — это высокопроизводительная аппаратно-программная экосистема для проведения интерактивных викторин, телешоу и брейн-рингов с ультранизкой задержкой отклика (< 5 мс).

Архитектура системы разделена на три ключевых звена:
1. **Уровень беспроводных контроллеров (Пульты-клиенты)**: Автономные устройства на базе ESP32-C3 SuperMini с аркадными кнопками, адресными кольцами WS2812B RGB (32 светодиода) и энергосбережением через глубокий сон (Deep Sleep) с пробуждением по прерыванию.
2. **Уровень аппаратного шлюза (Хаб-приемник)**: Микроконтроллер ESP32-WROOM-32, работающий в режиме Wi-Fi Station на зафиксированном 1-м канале (`DE:AD:BE:EF:32:01`). Он транслирует радиопакеты **ESP-NOW** в хост-систему через **USB Serial** (115200 бод) или **Bluetooth Low Energy (BLE)** по протоколу Nordic UART Service (NUS).
3. **Уровень хост-приложения и презентации**: Кроссплатформенное приложение на **Tauri v2** (Rust-бэкенд + React 19 фронтенд), управляющее конечными автоматами игр, подсчетом очков, процедурным звуковым синтезом, окном проектора для зрителей и эмуляцией горячих клавиш ОС.

```mermaid
flowchart TD
    subgraph Presentation ["Уровень представления (Tauri v2 + React 19)"]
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
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 3 [UNLOCK], r: 255, g: 0, b: 0, assigned_id: 1, anim_mode: 0)
    Box->>Box: FastLED обновляет буфер кадра -> Красное дыхание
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
  * Эффект дыхания синусоидой `beatsin8(16, 18, 100)` в состоянии ожидания `STATE_IDLE`.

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
| [`serial.rs`](../../host-app/src-tauri/src/serial.rs) | Крейт `serialport` | Обеспечивает связь по USB Serial (115200 бод) на macOS. Запускает поток с `BufReader` для построчного парсинга `\n` и отправки событий `serial-rx` и `button-event`. |
| [`ble.rs`](../../host-app/src-tauri/src/ble.rs) | Крейт `btleplug` | Кроссплатформенный стек CoreBluetooth для iPadOS и macOS. Сканирует устройства с сервисом NUS, слушает уведомления TX и отправляет команды в характеристику RX. |
| [`macros.rs`](../../host-app/src-tauri/src/macros.rs) | Крейт `enigo` | Эмулирует нажатия клавиш ОС (напр. `Cmd+Space`, `F5`, `1-9`). Содержит проверку прав Универсального доступа macOS через `AXIsProcessTrusted()`. |
| [`lib.rs`](../../host-app/src-tauri/src/lib.rs) | Рантайм Tauri | Управляет мульти-оконной структурой (`main` консоль и `projector` проектор), нативным мостом внешнего экрана iOS через `ExternalDisplayManager.swift` (прямой вывод независимого `UIWindow` на `UIScreen` для USB-C/HDMI/AirPlay с модальным превью на iPad в качестве фолбэка), системным треем и диалогами сохранения файлов. |

---

### 3.3. Фронтенд на React 19 и управление состоянием (`host-app/src`)

Построенный на **React 19** (`^19.3.0`), **Vite 8** (`^8.3.0`) и **Tailwind CSS v4** (`^4.3.3`), фронтенд разделяет операторский и зрительский рантаймы на корневой точке входа:
* **Двойная точка входа (`App.tsx`)**:
  * Лениво маршрутизирует `?view=projector` в [`ProjectorApp.tsx`](../../host-app/src/components/App/ProjectorApp.tsx) (монтируя `SettingsProvider`, `useI18n` и `useProjectorReceiver`, применяя единый масштаб `fontSize` на корневом `html` для пресетов `Fit 1.0x`, `Normal 1.5x`, `Fill 2.0x`) и основную консоль ведущего в [`OperatorApp.tsx`](../../host-app/src/components/App/OperatorApp.tsx) (компонуя разделённые контексты состояния/действий `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, `GameSessionProvider`, `SettingsProvider` и `ShellUiProvider`, а также `ProjectorSyncBridge` и ленивый `ModalHost`).
* **Слой контекстов, хуков и UI**:
  * `useButtonBox` (`hooks/useButtonBox.ts` + `hooks/devices/{useDeviceRegistry,deviceRegistryHelpers,useHotkeys,useStandbyLighting,useProbe}.ts`) и `DevicesContext`: Реактивный реестр подключённых пультов (`1..10`), статусы блокировок/анимаций, телеметрия, сохранение горячих клавиш (`set_hotkey`), пользовательских имён пультов и синхронизация `LIST_DEVICES` / `CONFIG_BOX`.
  * `useSerialConnection` и `ConnectionContext`: Управление двойным режимом связи (USB Serial / BLE), жизненным циклом подключения и рукопожатием скорости.
  * `useTeamManager` (`hooks/useTeamManager.ts` + `hooks/teams/{teamReducers,stageScoringReducers,useRosterTemplates,useSessionTeams,useBoxAssignments,useTurnQueue,useStageScoring}.ts`) и `TeamsContext`: Управление 4 моделями распределения (`DIRECT_EMULATION`, `DEDICATED_PER_TEAM`, `SHARED_TEAM_ROTATION`, `SOLO_INDIVIDUAL`), пресетами ростеров, `ScoringMode.Raw` vs `ScoringMode.GrandPrixTiers` (`100 / 60 / 30 / 10`) и записью/финализацией ходов этапа.
  * `hooks/projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts`: Синхронизация второго десктопного окна или внешнего дисплея iPadOS (`WKWebView`) через Tauri IPC, `BroadcastChannel`, `localStorage` и iOS `WKScriptMessageHandler` (`projectorSync`) с передачей версионированных облегчённых структур `GameStateSync` (`v: 2`), таких как `GuessPictureSyncState` (метаданные текущей картинки и временные якоря вместо полной библиотеки base64-изображений).
  * `i18n/` (`i18n/index.ts`, `i18n/{en,ru}/{common,settings,teams,modes,projector,trivia}.ts`, `contexts/I18nContext.tsx`, реэкспорт `hooks/useI18n.ts`): Полная паритетная локализация интерфейса (RU / EN) без хардкода строк.
  * `modes/registry.ts` (`MODE_REGISTRY`) и `components/ui/{primitives,composite,layout}/`: Ленивая загрузка пар `Admin`/`Presenter` для каждого режима (благодаря чему `ProjectorApp` не включает в бандл админ-панели) поверх единой библиотеки UI-примитивов, композитов и лэйаутов (`components/ui/index.ts`).
* **Модульный синтезатор звуков (`services/soundEngine.ts` + `services/sound/packs/*`)**:
  * Процедурный Web Audio API синтезатор (`AudioContext`, `OscillatorNode`, `GainNode`, `BiquadFilterNode`), разделённый на `soundEngine.ts` и четыре модуля паков (`tvQuiz.ts`, `classicArcade.ts`, `minimalDigital.ts`, `cartoonFun.ts`).
  * **8 сигналов `SoundEffectType`** (`Buzzer`, `Correct`, `Incorrect`, `FalseStart`, `RoundStart`, `RoundWin`, `TimerTick`, `Explosion` — 32 синтезированных звука в 4 процедурных паках), `SoundPackId.Custom` с загрузкой пользовательских аудиофайлов в IndexedDB и генератор пентатонических тонов Симона (`playSimonTone`).
