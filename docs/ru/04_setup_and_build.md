# Руководство по сборке, установке и прошивке (Setup & Build Guide)

> **Проект**: Hello Party Quest (Quest Hub)  
> **Версия экосистемы**: v0.1.7  
> **Целевые платформы**: iPadOS (iOS 17+), macOS, ESP32-WROOM-32 (Хаб), ESP32-C3 SuperMini (Пульты)

---

## 1. Системные требования и инструментарий

Для компиляции прошивок, сборки хост-приложения и запуска тестов на рабочей станции должны быть установлены следующие пакеты:

### 1.1. Инструментарий для микроконтроллеров
* **PlatformIO Core (CLI) или PlatformIO IDE (плагин для VS Code)**:
  * Python 3.10+
  * Платформа Espressif 32 (`platform = espressif32@^6.5.0` или новее)
  * Фреймворк Arduino для ESP32

### 1.2. Инструментарий для хост-приложения
* **Node.js**: `v18.0.0` или выше (рекомендуется Node 20 LTS) + `npm` (фронтенд-стек: **React 19** `^19.3.0`, **Vite 8** `^8.3.0`, **Tailwind CSS v4** `^4.3.3`)
* **Rust**: `1.75.0` или выше с `cargo` и `rustup` (`tauri 2`, `btleplug 0.13`, `serialport 4.10`, `enigo 0.6`, `rfd 0.17`)
* **Tauri v2 CLI**: Устанавливается через npm или cargo (`@tauri-apps/cli`), bundle identifier **`com.levshitsvv.quest-hub`** (`version: "0.1.7"`)
* **Xcode (для macOS и iPadOS)**:
  * Xcode 15.0+ с Command Line Tools (`xcode-select --install`)
  * iOS 17.0+ SDK и симуляторы
  * `xcodegen` (`brew install xcodegen`) для декларативной генерации проекта Xcode (`host-app/src-tauri/gen/apple/project.yml`)

---

## 2. Компиляция и прошивка микроконтроллеров

### 2.1. Прошивка хаба-приемника (`firmware-receiver`)
Хаб-приемник собран на плате **ESP32-WROOM-32** с чипом USB-UART CP2102 или CH340.

1. Подключите плату ESP32-WROOM-32 к компьютеру по USB.
2. Выполните сборку и прошивку:
   ```bash
   cd firmware-receiver
   
   # Компиляция бинарного файла
   pio run
   
   # Прошивка через USB Serial
   pio run -t upload
   
   # Просмотр логов в Serial Monitor (115200 бод)
   pio device monitor -b 115200
   ```
3. **Ожидаемый вывод логов при старте**:
   ```text
   SYSTEM_MSG:WiFi MAC set to DE:AD:BE:EF:32:01 (Channel 1 locked)
   SYSTEM_MSG:ESP-NOW Initialized Successfully
   SYSTEM_MSG:BLE Initialized. Advertising as 'QuestHub-Receiver'
   ```

---

### 2.2. Прошивка беспроводного пульта (`firmware-button-box`)
Пульты собраны на компактных платах **ESP32-C3 SuperMini**.

1. Подключите плату ESP32-C3 по USB-C.
   > **Примечание для ESP32-C3**: Если плата не входит в режим загрузки автоматически, зажмите кнопку **BOOT**, нажмите и отпустите **RESET**, затем отпустите **BOOT**.
2. Выполните сборку и прошивку:
   ```bash
   cd firmware-button-box
   
   # Сборка
   pio run
   
   # Прошивка в микроконтроллер
   pio run -t upload
   
   # Мониторинг вывода
   pio device monitor -b 115200
   ```
3. **Ожидаемый вывод логов при старте**:
   ```text
   ====================================
   Button Box Firmware Initializing...
   Button Pin: 3
   LED Pin: 4
   Number of LEDs: 32
   FastLED initialized. LEDs are now glowing.
   Wi-Fi initialized.
   ESP-NOW initialized.
   Normal boot detected. Sending registration announce packet...
   ====================================
   ```

---

## 3. Запуск и сборка хост-приложения

### 3.1. Десктопное приложение для macOS (Разработка и Релиз)

1. Установите зависимости:
   ```bash
   cd host-app
   npm install
   ```

2. Запуск в режиме разработки с Hot Reload:
   ```bash
   npm run tauri dev
   ```
   Команда запустит десктопное приложение Tauri v2, сервер Vite на `http://localhost:1420` и откроет окно управления с иконкой в трее.

3. Сборка релизного пакета для macOS (`.dmg` / `.app`):
   ```bash
   npm run tauri build
   ```
   Готовый бандл сохраняется в директорию `host-app/src-tauri/target/release/bundle/macos/`.

---

### 3.2. Запуск и установка на iPadOS (Симулятор и Физический iPad)

#### Мультисценовая архитектура iPadOS (`gen/apple/`):
Сборка для iPadOS (`com.levshitsvv.quest-hub`) использует выделенную маршрутизацию `UIWindowScene`, благодаря чему экран проектора для зрителей выводится строго на внешние мониторы **USB-C / Thunderbolt / HDMI** и приемники **AirPlay**, никогда не перекрывая встроенный экран iPad оператора:
* `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`: Настраивает `UIApplicationSceneManifest` с `UIApplicationSupportsMultipleScenes = true`, связывая `UIWindowSceneSessionRoleApplication` с `TaoSceneDelegate`, а `UIWindowSceneSessionRoleExternalDisplayNonInteractive` — с `ExternalDisplaySceneDelegate`.
* `host-app/src-tauri/gen/apple/Sources/quest-hub/main.mm`: Устанавливает runtime-перехватчик селектора конфигурации сцен `UIApplicationDelegate` (`QuestHubInstallAppDelegateHook`) до вызова `ffi::start_app()`, чтобы iOS направлял сессии внешнего экрана в `ExternalDisplaySceneDelegate`.
* `ExternalDisplaySceneDelegate.swift`, `ExternalDisplayView.swift` и `ExternalDisplayManager.swift`: Размещают вторичный `WKWebView` (`?view=projector`) внутри SwiftUI-представления `ExternalDisplayView` (`ProjectorWebViewRepresentable` + `NonInteractiveExternalWindow`, `overscanCompensation = .none`) и публикуют состояние подключения (`isExternalDisplayConnected`, `externalScreenBounds`, DOM-события `external_display_changed`) в основной WebView оператора.
* При добавлении или изменении файлов Swift/ObjC++ или `project.yml` в `host-app/src-tauri/gen/apple/` перегенерируйте проект Xcode командой `xcodegen generate` внутри `host-app/src-tauri/gen/apple/`, сохраняя ключи `UIApplicationSceneManifest` в `Info.plist`.

#### Запуск в симуляторе iPad:
```bash
cd host-app

# Список доступных симуляторов
xcrun simctl list devices

# Запуск симулятора iPad Pro
npx tauri ios dev "iPad Pro 13-inch (M5)"
```
*(В Xcode Simulator подключите виртуальный внешний экран через **I/O -> External Displays**, чтобы проверить `ExternalDisplaySceneDelegate`.)*

#### Развертывание на физический iPad через `devicectl`:
1. Подключите iPad к Mac по кабелю USB-C.
2. Включите режим разработчика на iPad (`Настройки -> Конфиденциальность и безопасность -> Режим разработчика`).
3. Соберите подписанный архив и установите:
   ```bash
   cd host-app
   
   # Сборка релизного бандла iOS
   npm run build
   npx tauri ios build
   
   # Установка и запуск на устройстве через Apple devicectl
   xcrun devicectl device install app --device <UDID_УСТРОЙСТВА> <ПУТЬ_К_APP_BUNDLE>
   xcrun devicectl device process launch --device <UDID_УСТРОЙСТВА> com.levshitsvv.quest-hub
   ```

---

### 3.3. Автоматизированное тестирование фронтенда (Vitest и Playwright E2E)

Рабочее пространство `host-app` включает модульные/компонентные тесты (**Vitest** + React Testing Library) и сквозные браузерные тесты (**Playwright**):

```bash
cd host-app

# Запуск модульных и компонентных тестов Vitest (jsdom, src/test/*.test.{ts,tsx})
npm test

# Режим наблюдения при разработке
npm run test:watch

# Первичная настройка Playwright: установка бинарников браузера Chromium
npx playwright install chromium

# Запуск E2E-набора Playwright против dev-сервера Vite (http://localhost:1420)
npm run test:e2e
```

* **`npm test` (`vitest run`)**: Запускает все наборы `src/**/*.test.{ts,tsx}` и `tests/**/*.test.{ts,tsx}` в среде `jsdom` (инициализация в `host-app/src/test/setup.ts`).
* **`npm run test:e2e` (`playwright test`)**: Автоматически поднимает `npm run dev` на `http://localhost:1420` (переиспользуя уже запущенный сервер вне CI) и выполняет сценарии `host-app/e2e/*.spec.ts` в двух проектах с разными вьюпортами Chromium из `host-app/playwright.config.ts`: `desktop` (`1280×800`) и `ipad` (`1024×768`).

---

## 4. Развертывание сайта документации (Cloudflare Pages)

Сайт документации и презентационная страница в директории `/pages` публикуются на Cloudflare Pages:

```bash
cd pages

# Деплой в Cloudflare Pages
npx wrangler pages deploy . --project-name=hello-party-quest
```
Официальный адрес: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)
