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

#### А. Прошивка беспроводного пульта (`firmware-button-box`, FW v2.0)
* **Модульная 4-компонентная архитектура (`firmware-button-box/src/` + `include/main.h`)**:
  * `main.cpp`: Хранит состояние в `RTC_DATA_ATTR` (`isLocked`, `ledR/G/B`, `boxId`, `animMode`, `ledBrightness`, `animParam`, `sleepTimeoutMin`, `packetSeq`), фиксирует `esp_sleep_get_wakeup_cause()` до любых задержек (пропуская `delay(500)` при `ESP_SLEEP_WAKEUP_GPIO`), снимает удержание `LED_PIN` через `gpio_hold_dis()`, инициализирует FSM переднего фронта при пробуждении по GPIO или удержании кнопки, вызывает `confirmOtaBootValid()`, настраивает **Task Watchdog** (`WDT_TIMEOUT_MS = 10000 мс`, `.idle_core_mask = 0`, `.trigger_panic = true` на ESP-Arduino >= 3.0), запускает `pollButtonFsm()` и `loop()`, а также выполняет `goToSleep()`.
  * `espnow_link.{h,cpp}`: Фиксирует `WIFI_STA` на Канале 1 с `esp_wifi_set_ps(WIFI_PS_NONE)`, сопрягается с `DE:AD:BE:EF:32:01`, проверяет MAC отправителя (`memcmp(src_mac, receiverMac, 6) == 0`) и `len >= 6` (обратная совместимость, дополнение нулями до 12-байтного `receiver_packet_t`) в `onDataRecv`, развязывает `onDataRecv`/`onDataSent` через очереди FreeRTOS (`espNowRxQueue`, `espNowTxAckQueue`, глубина `8`) и реализует `processEspNowEvents()` для опкодов `1..9`, `PKT_FLAG_PING_ECHO` и `PKT_FLAG_SUPPRESS_FLASH`.
  * `led_engine.{h,cpp}`: Управляет `GPIO 4` (`NUM_LEDS = 32` WS2812 `GRB` в виде кольца `4 × 8`) с лимитом `FastLED.setMaxPowerInVoltsAndMilliamps(5, 500)` и неблокирующим пейсером `~60 FPS` (`16 мс`) для **11 шейдеров `ButtonAnimMode` (`0..10`)**, 5 переходных вспышек `LedState` (`STATE_PRESSED`, `STATE_SUCCEEDED` `350 мс`, `STATE_FAILED` `700 мс`, `STATE_LOCKED` `500 мс`, `STATE_CUSTOM_FLASH`), слабого кардинального красного импульса на светодиодах `{0, 8, 16, 24}` каждые `2000 мс` при `!connectionEstablished` (если не погашено), а также индикаторов удержания и загрузки OTA.
  * `ota_mode.{h,cpp}`: Беспроводной **SoftAP OTA** по требованию (`QuestHub-Box-<boxId>` или `QuestHub-Box-<MAC4><MAC5>`, Канал 6, `192.168.4.1`, `WebServer` на порту `80` с `GET /`, `POST /update`, `POST /reboot`), запускаемый по `CMD_ENTER_OTA` (`9`) или удержанию кнопки `10 с` в офлайне (`!connectionEstablished`), с `confirmOtaBootValid()` (`esp_ota_mark_app_valid_cancel_rollback()`), автоперезагрузкой через `5 мин` простоя и выходом по `3 с` удержанию.
* **Таблица разделов (`platformio.ini`)**: Использует `board_build.partitions = min_spiffs.csv` с двумя OTA-разделами по `1.9 МБ` (требуется однократная прошивка по USB при переходе со схемы без OTA).
* **Назначение выводов, FSM переднего фронта и глубокий сон**:
  * `BUTTON_PIN`: `GPIO 3` (активный `LOW`, `INPUT_PULLUP`, поддержка пробуждения RTC).
  * `LED_PIN`: `GPIO 4` (WS2812 `GRB`, `32` светодиода `4 × 8`; `gpio_hold_en` в глубоком сне, `gpio_hold_dis` при пробуждении).
  * **FSM переднего фронта (Leading-Edge)**: Отправляет `BTN_STATUS_PRESSED` / `BTN_STATUS_LOCKED_ATTEMPT` мгновенно по спаду уровня (`задержка < 1 мс`) с ограничениями `BOUNCE_LOCKOUT_MS = 50 мс` и `RAPID_TAP_COOLDOWN_MS = 150 мс`; генерирует `BTN_STATUS_LONG_PRESS` (`4`) при удержании `1000 мс` и `BTN_STATUS_RELEASED` (`3`) после устойчивого `HIGH` в течение `RELEASE_STABLE_MS = 30 мс`.
  * **Глубокий сон и исправление `PKT_FLAG_PING_ECHO`**: Флаг `PKT_FLAG_PING_ECHO` (`0x01`) на периодических ответах хаба на `ANNOUNCE` (`5000 мс`) больше не сбрасывает `lastActivityTime`, если конфигурация не изменилась, позволяя пульту надежно засыпать через `sleepTimeoutMin` минут (по умолчанию `10 мин`, `0` = отключено) или по `CMD_SLEEP`. Перед сном `goToSleep()` ожидает до `2000 мс` непрерывного `HIGH` в течение `30 мс` на `GPIO 3` (отменяя сон при залипании `LOW` для защиты от циклической перезагрузки).

#### Б. Прошивка хаба-приемника (`firmware-receiver`, Hub v2)
* **Модульная 5-компонентная архитектура (`firmware-receiver/src/` + `include/main.h`)**:
  * `main.cpp`: Инициализация оборудования (`Serial.begin(115200)`, Wi-Fi/ESP-NOW, BLE NUS, загрузка NVS) и однопоточная оркестрация в `loop()` на Core 1 (`dequeueEspNowPacket`, `dequeueBleCommand`, `handleSerialInput`, `drainBleTxQueue` и heartbeat `3000 мс`).
  * `espnow_transport.{h,cpp}`: Режим Wi-Fi Station на Канале 1 с фиксированным MAC `DE:AD:BE:EF:32:01`, управление пирами `esp_now_add_peer` / `esp_now_del_peer`, ISR-безопасный `onDataRecv` с приемом `len >= 2` (6-байтный v2 `button_box_packet_t` и обратная совместимость с 2-байтным v1) в `espNowRxQueue` (очередь FreeRTOS, глубина `32`) и `sendPacketToBox()` для отправки 12-байтных `receiver_packet_t` (`CMD_SET_COLOR=1`..`CMD_ENTER_OTA=9`).
  * `ble_nus.{h,cpp}`: GATT BLE сервер `QuestHub-Receiver` с `BLEDevice::setMTU(247)`, сборкой строк по `\n` (`bleAccumBuf[128]`) в `bleRxQueue` (глубина `16`), неблокирующей `bleTxQueue` (глубина `48`, строки `160` байт) с интервалом `>= 4 мс` на срез (`peerMtu - 3`) и перезапуском рекламы через `500 мс` после отключения.
  * `device_registry.{h,cpp}`: Реестр NVS `Preferences` (пространство имен `receiver-hub`) до `MAX_DEVICES = 10` пультов (`act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>`, `brt_<id>`), строгое выделение ID `1..10` (`INVALID_BOX_ID = 0xFF` при заполнении), разделение постоянных `standby_r/g/b/anim` и временных сценических `r/g/b/anim_mode`, дедупликация `seq` за `100 мс` (`EVENT_DEDUP_WINDOW_MS`) для v2 пакетов (`fw_major >= 2`), флаг `PKT_FLAG_PING_ECHO` в ответах на `ANNOUNCE`, трансляция телеметрии (`BOX_ID:<id>:FW:<maj>.<min>`, `BOX_ID:<id>:EVENT:RELEASED`, `BOX_ID:<id>:EVENT:LONG_PRESS`) и разделение **Hard Red Lock** (`CMD_LOCK` `(255,0,0)`) / **Custom-RGB Lock** (`CMD_LOCK` с кастомным RGB/анимацией).
  * `serial_protocol.{h,cpp}`: Ограниченный `128`-байтный парсер USB-UART (`serialAccumBuf`), строгая проверка `parseValidBoxId` (`1..10`) во всех адресных командах (включая `LOCK_OTHERS`) и единый ASCII-диспетчер для USB Serial и BLE NUS (включая `SLEEP:<id>`, `SLEEP_ALL`, `SET_SLEEP_TIMEOUT`, `ENTER_OTA:<id>`, `SET_BRIGHTNESS`, `SET_PARAM`, `SET_PARAM_ALL` и `FLASH`).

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
  * Лениво маршрутизирует `?view=projector` в [`ProjectorApp.tsx`](../../host-app/src/components/App/ProjectorApp.tsx) (монтируя `SettingsProvider`, `useI18n`, `useTheme` и `useProjectorReceiver`, применяя единый масштаб `fontSize` на корневом `html` для пресетов `Fit 1.0x`, `Normal 1.5x`, `Fill 2.0x`) и основную консоль ведущего в [`OperatorApp.tsx`](../../host-app/src/components/App/OperatorApp.tsx) (компонуя разделённые контексты состояния/действий `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, `GameSessionProvider`, `SettingsProvider` и `ShellUiProvider`, а также `ProjectorSyncBridge` и ленивый `ModalHost`).
* **Слой контекстов, хуков и UI**:
  * `contexts/ThemeContext.tsx` и `index.css`: Поддерживает двухпозиционную **Тёмную ↔ Светлую** тему (по умолчанию `ThemeMode.Dark`) на базе Tailwind v4 `@custom-variant dark` (тёмные токены `.dark` / `[data-theme="dark"]` против светлых токенов матового стекла в `:root`), синхронно инициализируемую CSP-безопасной функцией `applyInitialTheme()` в `main.tsx`, сохраняемую в `StorageKey.Theme` (`"quest_hub_theme"`), переключаемую из `IpadToolbar.tsx` и синхронизируемую в `ProjectorApp.tsx` через `ProjectorSyncPayload.theme`.
  * `useButtonBox` (`hooks/useButtonBox.ts` + `hooks/devices/{useDeviceRegistry,deviceRegistryHelpers,useHotkeys,useStandbyLighting,useProbe}.ts`) и `DevicesContext`: Реактивный реестр подключённых пультов (`1..10`), статусы блокировок/анимаций, телеметрия, сохранение горячих клавиш (`set_hotkey`), пользовательских имён пультов и синхронизация `LIST_DEVICES` / `CONFIG_BOX`.
  * `useSerialConnection` и `ConnectionContext`: Управление двойным режимом связи (USB Serial / BLE), жизненным циклом подключения и рукопожатием скорости.
  * `useTeamManager` (`hooks/useTeamManager.ts` + `hooks/teams/{teamReducers,stageScoringReducers,useRosterTemplates,useSessionTeams,useBoxAssignments,useTurnQueue,useStageScoring}.ts`) и `TeamsContext`: Управление 4 моделями распределения (`DIRECT_EMULATION`, `DEDICATED_PER_TEAM`, `SHARED_TEAM_ROTATION`, `SOLO_INDIVIDUAL`), пресетами ростеров, `ScoringMode.Raw` vs `ScoringMode.GrandPrixTiers` (`100 / 60 / 30 / 10`) и записью/финализацией ходов этапа.
  * `hooks/projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts`: Синхронизация второго десктопного окна или внешнего дисплея iPadOS (`WKWebView`) через Tauri IPC, `BroadcastChannel`, `localStorage` и iOS `WKScriptMessageHandler` (`projectorSync`) с передачей версионированных облегчённых структур `GameStateSync` (`v: 2`), таких как `GuessPictureSyncState` (метаданные текущей картинки и временные якоря вместо полной библиотеки base64-изображений).
  * `i18n/` (`i18n/index.ts`, `i18n/{en,ru}/{common,settings,teams,modes,projector,trivia}.ts`, `contexts/I18nContext.tsx`, реэкспорт `hooks/useI18n.ts`): Полная паритетная локализация интерфейса (RU / EN) без хардкода строк.
  * `modes/registry.ts` (`MODE_REGISTRY`) и `components/ui/{primitives,composite,layout}/`: Ленивая загрузка пар `Admin`/`Presenter` для каждого режима (благодаря чему `ProjectorApp` не включает в бандл админ-панели) поверх единой библиотеки UI-примитивов, композитов и лэйаутов (`components/ui/index.ts`).
* **Модульный синтезатор звуков (`services/soundEngine.ts` + `services/sound/packs/*`)**:
  * Процедурный Web Audio API синтезатор (`AudioContext`, `OscillatorNode`, `GainNode`, `BiquadFilterNode`), разделённый на `soundEngine.ts` и четыре модуля паков (`tvQuiz.ts`, `classicArcade.ts`, `minimalDigital.ts`, `cartoonFun.ts`).
  * **8 сигналов `SoundEffectType`** (`Buzzer`, `Correct`, `Incorrect`, `FalseStart`, `RoundStart`, `RoundWin`, `TimerTick`, `Explosion` — 32 синтезированных звука в 4 процедурных паках), `SoundPackId.Custom` с загрузкой пользовательских аудиофайлов в IndexedDB и генератор пентатонических тонов Симона (`playSimonTone`).
