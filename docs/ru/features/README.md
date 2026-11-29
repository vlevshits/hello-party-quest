# Quest Hub — Каталог спецификаций функций

> **Язык:** Русский · [English version](../../en/features/README.md) · **Главы:** [01 Архитектура](../01_architecture.md) · [02 Механики игры](../02_gameplay_mechanics.md) · [03 Протокол](../03_serial_protocol.md) · [04 Сборка и настройка](../04_setup_and_build.md) · [05 Конфигурация](../05_configuration.md) · [06 Диагностика](../06_troubleshooting.md)

Канонический каталог спецификаций **Quest Hub (Hello Party Quest)** (`v0.1.7`). Нумерация функций (`00`–`11` платформа и оборудование, `20`–`31` игровые режимы по индексам `OperatingMode` `0`–`11`) совпадает 1:1 между `docs/en/features/`, `docs/ru/features/` и `docs/memory-bank/features/`.

## Функции платформы и оборудования (`00`–`11`)

| # | Функция | Статус | Основные модули кода | Краткое описание |
| :-: | :--- | :---: | :--- | :--- |
| `00` | [Интернационализация (EN/RU)](00-internationalization.md) | Реализовано | `host-app/src/i18n/`, `contexts/I18nContext.tsx`, `IpadToolbar.tsx` | Синхронный англо-русский словарь UI (~600 ключей в 6 модулях), автоопределение локали и синхронизация с экраном проектора. |
| `01` | [Транспорт Serial и BLE](01-serial-ble-transport.md) | Реализовано | `src-tauri/src/{serial,ble}.rs`, `services/serialReceiver.ts` | Единый ASCII-транспорт команд и телеметрии поверх USB UART (`115200` 8N1) и BLE Nordic UART Service (`6e400001-...`). |
| `02` | [Прошивка хаба-приемника](02-receiver-hub-firmware.md) | Реализовано | `firmware-receiver/{include/main.h,src/main.cpp}` | Шлюз ESP32 (`DE:AD:BE:EF:32:01`), связывающий ESP-NOW на канале 1 (`MAX_DEVICES = 10`, реестр в NVS) с USB Serial и BLE NUS. |
| `03` | [Прошивка кнопочного пульта](03-button-box-firmware.md) | Реализовано | `firmware-button-box/{include/main.h,src/main.cpp}` | Беспроводной пульт ESP32-C3: кнопка `GPIO 3` (active-LOW), кольцо 32 WS2812 FastLED (6 анимаций), ESP-NOW, глубокий сон через 10 мин. |
| `04` | [Реестр устройств и тестовый режим](04-device-registry-and-test-mode.md) | Реализовано | `hooks/{useButtonBox.ts,devices/*.ts}`, `contexts/DevicesContext.tsx`, `components/{DeviceGrid,DeviceCard}.tsx` | Динамическое обнаружение пультов, синхронизация палитр/анимаций, аппаратный поиск `PROBE`, сохранение имён пультов и тестовый режим на 4 виртуальных пульта. |
| `05` | [Управление командами](05-team-management.md) | Реализовано | `hooks/{useTeamManager.ts,teams/*.ts}`, `contexts/TeamsContext.tsx`, `components/TeamManager/` | Шаблоны составов, команды матча, 4 модели назначения пультов, привязка нажатием 1:1, очередь ходов и зачет очков (Raw / Гран-при). |
| `06` | [Фреймворк игровых режимов](06-game-mode-framework.md) | Реализовано | `modes/{config,registry,types,index}.ts`, `contexts/GameSessionContext.tsx`, `RoundControlCenter.tsx` | Модульная 3-слойная архитектура режимов (хук логики + ленивые пары `Admin`/`Presenter` в `MODE_REGISTRY`), защита активного раунда и глобальная пауза. |
| `07` | [Экран проектора](07-projector-display.md) | Реализовано | `components/App/ProjectorApp.tsx`, `ProjectorView.tsx`, `hooks/projector/*.ts`, `gen/apple/Sources/quest-hub/ExternalDisplay*.swift` | Выделенный внешний дисплей `UIWindowScene` на iPadOS (USB-C/HDMI/AirPlay, без модального окна) и второе окно `WebviewWindow` на ПК с единым `html`-масштабом. |
| `08` | [Звуковой движок](08-sound-engine.md) | Реализовано | `services/{soundEngine,customSoundStorage}.ts`, `hooks/useSoundEffects.ts` | Полифонический Web Audio синтезатор (4 встроенных пака × 7 эффектов + пентатоника Саймона) и пользовательские звуки в IndexedDB. |
| `09` | [Эмуляция макросов и доступность](09-macro-emulation-accessibility.md) | Частично | `src-tauri/src/{macros,serial}.rs`, `hooks/useAccessibilityPermission.ts` | Синтез системных нажатий клавиш через `enigo` (Carbon-коды на macOS) и опрос разрешений `AXIsProcessTrusted()`. |
| `10` | [Настройки и хранение данных](10-settings-and-persistence.md) | Реализовано | `components/Settings/GeneralSettingsModal.tsx`, `lib/imageOptimizer.ts` | Модальное окно настроек на 3 вкладки (Проектор, Подсветка, Аудио), 24 ключа `localStorage`, 2 базы `IndexedDB` и экспорт JSON. |
| `11` | [Оболочка приложения и навигация](11-app-shell-and-navigation.md) | Реализовано | `App.tsx`, `IpadToolbar.tsx`, `Sidebar.tsx`, `Console.tsx`, `src-tauri/src/lib.rs` | Адаптивная оболочка оператора Mac/iPad с учетом safe-area, маршрутизация `?view=projector`, клавиши `Space`/`⌘B`, консоль и системный трей. |

## Игровые режимы (`20`–`31` → `OperatingMode` `0`–`11`)

| # | Режим (`OperatingMode`) | Статус | Основные модули кода | Краткое описание |
| :-: | :--- | :---: | :--- | :--- |
| `20` | [Режим 0 — Прямая эмуляция](20-mode-direct-emulation.md) (`Simple = 0`) | Реализовано | `modes/simple/index.ts`, `components/modes/simple/` | Мгновенная отправка горячей клавиши ОС при каждом нажатии с индикацией `1000 мс` без блокировки раунда. |
| `21` | [Режим 1 — Дуэль кнопок](21-mode-buzzer-duel.md) (`FirstWin = 1`) | Реализовано | `modes/firstWin/index.ts`, `components/modes/firstWin/` | Классическая дуэль: первое нажатие захватывает право ответа, фиксирует время реакции и отправляет `LOCK_OTHERS`. |
| `22` | [Режим 2 — Нажатие всех](22-mode-all-press.md) (`PressAll = 2`) | Реализовано | `modes/pressAll/index.ts`, `components/modes/pressAll/` | Кооперативная проверка готовности: каждый неисключенный пульт должен нажать один раз (`LOCK:<id>`) для завершения раунда. |
| `23` | [Режим 3 — Угадай цвет](23-mode-color-match.md) (`ColorMatch = 3`) | Реализовано | `modes/colorMatch/index.ts`, `components/modes/colorMatch/` | Перемешивает цвета палитры на пультах и предлагает нажать кнопку целевого цвета с экрана в серии из `N` раундов. |
| `24` | [Режим 4 — Саймон говорит](24-mode-simon-says.md) (`Simon = 4`) | Реализовано | `modes/simon/index.ts`, `components/modes/simon/` | Пошаговая игра на память под управлением ведущего с пентатоническими тонами и растущей длиной последовательности. |
| `25` | [Режим 5 — Горячая картошка](25-mode-hot-potato.md) (`HotPotato = 5`) | Реализовано | `modes/hotPotato/index.ts`, `components/modes/hotPotato/` | Сапер на кнопках: один пульт тайно назначен «горячим» (`hotBoxId`); безопасные кнопки блокируются, нажатие «горячей» вызывает взрыв. |
| `26` | [Режим 6 — Быстрый палец](26-mode-fastest-finger.md) (`FastestFinger = 6`) | Реализовано | `modes/fastestFinger/index.ts`, `components/modes/fastestFinger/` | Спринт на реакцию со случайной красной паузой (`1.5–5.0 с`), дисквалификацией за фальстарт и замером миллисекунд. |
| `27` | [Режим 7 — Удар по кроту](27-mode-whack-a-mole.md) (`WhackMole = 7`) | Реализовано | `modes/whackMole/index.ts`, `components/modes/whackMole/` | Аркадный режим на реакцию со случайной подсветкой оранжевых целей (`255,100,0`) на время и до лимита очков. |
| `28` | [Режим 8 — Выбывание](28-mode-elimination.md) (`Elimination = 8`) | Реализовано | `modes/elimination/index.ts`, `components/modes/elimination/` | Турнир на выживание из `N - 1` раундов: самый медленный участник (или допустивший фальстарт) выбывает в каждом раунде. |
| `29` | [Режим 9 — Угадай фильм](29-mode-guess-the-movie.md) (`GuessMovie = 9`) | Реализовано | `modes/guessMovie/index.ts`, `data/defaultMovies.ts`, `components/modes/guessMovie/` | Киновикторина по эмодзи в 3 этапа (`3/2/1` балла): 95 встроенных тайтлов, 7 подборок, менеджер JSON и блокировка на 1 этап при ошибке. |
| `30` | [Режим 10 — Угадай картинку](30-mode-guess-the-picture.md) (`GuessPicture = 10`) | Реализовано | `modes/guessPicture/index.ts`, `services/pictureStorage.ts`, `components/modes/guessPicture/` | Визуальная викторина в 3 этапа (`3/2/1` балла) с эффектами Зум/Размытие/Случайный, режимом VS и хранением наборов в IndexedDB. |
| `31` | [Режим 11 — Квиз](31-mode-quiz.md) (`Quiz = 11`) | Реализовано | `modes/quiz/`, `components/modes/quiz/`, `components/QuizManager/`, `services/quiz{Storage,Media,Bundle}.ts`, `src-tauri/src/quiz_media/`, `gen/apple/Sources/quest-hub/{ExternalDisplayManager+WebViewBridge,QuizMediaSchemeHandler,QuizBundlePicker}.swift` | Полноэкранный слайдовый квиз (`BuzzerRun` и `Choice`), `pointsEnabled`/`timerEnabled`, `6` макетов, локальное медиа `qhmedia://`, пакеты `.qhquiz`, лидерборд и пьедестал. |

## Сквозные справочники
- **Реестр технического долга и известных проблем:** [`docs/technical-debt.md`](../../technical-debt.md) (`TD-001`–`TD-015`)
- **Глоссарий предметной области (EN/RU):** [`docs/memory-bank/glossary.md`](../../memory-bank/glossary.md)
