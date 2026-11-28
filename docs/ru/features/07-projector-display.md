# Экран проектора

> **Статус:** Реализовано · **Код:** `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/hooks/projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts`, `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`, `host-app/src-tauri/gen/apple/Sources/quest-hub/{main.mm,ExternalDisplaySceneDelegate.swift,ExternalDisplayView.swift,ExternalDisplayManager.swift}` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [04 Сборка и настройка](../04_setup_and_build.md), [06 Диагностика и устранение неполадок](../06_troubleshooting.md)

## 1. Обзор
Зрительский презентационный экран (`index.html?view=projector`) для телевизоров, сценических проекторов, мониторов USB-C/Thunderbolt/HDMI и приёмников AirPlay. На **macOS/ПК** Tauri открывает дополнительное окно `WebviewWindow` `"projector"` (`1024×768`); на **iPadOS** выделенный мультисценовый конвейер `UIWindowScene` (`ExternalDisplaySceneDelegate` + SwiftUI `ExternalDisplayView`) рендерит `<ProjectorApp />` строго на внешнем дисплее, никогда не перекрывая встроенный экран iPad ведущего.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - На **macOS/ПК** нажатие **Открыть экран проектора** (`openProjector`) в `SidebarPortSection` открывает или фокусирует второе окно `"projector"` `WebviewWindow` (его можно чисто закрыть в любой момент без сворачивания или выхода из главного окна оператора).
  - На **iPadOS** подключение дисплея USB-C/Thunderbolt/HDMI или запуск AirPlay Screen Mirroring автоматически создаёт внешнюю сцену `UIWindowScene` и обновляет индикатор в боковой панели через `external_display_changed`. Если внешний дисплей не подключён (`!hasExternalDisplay`), кнопка **Открыть экран проектора** отключена и показывает `externalDisplayRequired` (`"Требуется внешний экран (USB-C / AirPlay)"`) — одноэкранный модальный fallback на встроенном экране iPad намеренно **отсутствует**.
  - Вкладка **Проектор** (`ProjectorTab.tsx`) в `GeneralSettingsModal` управляет масштабом (`1.0×`–`3.0×` с шагом `0.25×` и пресетами `Вписать 1.0×`, `1.5× (Стандарт)`, `Заполнить 2.0×`), заголовком шапки, видимостью верхней/нижней панелей и загрузкой фоновых обоев.
- **Экран проектора для зрителей:** Монтирует `<ProjectorApp />` → `<ProjectorView />` с опциональной шапкой `ProjectorHeader` (название события, бейдж режима, плашка активной команды), центрированным `.projector-canvas` с `PresenterView` активного режима, опциональной нижней строкой статуса, выводом от края до края (`overscanCompensation = .none`) и полноэкранным размытым оверлеем (`z-[120]`) при глобальной паузе.
- **Аппаратная индикация:** Прямого управления нет; в реальном времени визуализирует синхронизированный массив `boxes`, облегчённое состояние медиа-викторин и победителей раунда.

## 3. Правила и поведение
- **Ленивое разделение точек входа (`App.tsx`):** `App.tsx` проверяет `isProjectorView()` (`src/lib/appView.ts`, проверяющий `new URLSearchParams(window.location.search).get("view") === "projector"`) до монтирования хуков и лениво загружает `<ProjectorApp />` (`components/App/ProjectorApp.tsx`) либо `<OperatorApp />` (`components/App/OperatorApp.tsx`). `<ProjectorApp />` монтирует **только** `SettingsProvider`, `useI18n`, `useTheme` и `useProjectorReceiver` — в WebView проектора не запускаются ни serial/BLE, ни accessibility, ни операторские хуки игровых режимов.
- **Единое масштабирование через `font-size` корневого `html`:** `<ProjectorApp />` добавляет `document.documentElement.classList.add("projector-view")`, `data-view="projector"` и задаёт `document.documentElement.style.fontSize = "${(projectorZoom || 2) * 100}%"` (`100%`–`300%`), сбрасывая в `""` при размонтировании. `.projector-canvas` **не** применяет CSS `transform: scale(...)`, исключая двойное умножение масштаба.
- **Жизненный цикл выделенной `UIWindowScene` на iPadOS (`gen/apple/`):**
  1. **`Info.plist` (`UIApplicationSceneManifest`):** Задаёт `UIApplicationSupportsMultipleScenes = true`, сопоставляя `UIWindowSceneSessionRoleApplication` (`"Default Configuration"`) с `TaoSceneDelegate`, а `UIWindowSceneSessionRoleExternalDisplayNonInteractive` (`"External Display Configuration"`) с `ExternalDisplaySceneDelegate`.
  2. **`main.mm` (`QuestHubInstallAppDelegateHook`):** Перехватывает `UIApplication.setDelegate:` до `ffi::start_app()`, добавляя `application:configurationForConnectingSceneSession:options:` к `AppDelegate` Tao, чтобы направлять сессии внешних дисплеев (`UIWindowSceneSessionRoleExternalDisplayNonInteractive` и `"UIWindowSceneSessionRoleExternalDisplay"`) в `ExternalDisplaySceneDelegate`, а основные сцены приложения — в `TaoSceneDelegate`.
  3. **`ExternalDisplaySceneDelegate.swift`:** Проверяет `isNonMainScreen(windowScene)` (исключая привязку ко встроенному экрану iPad), устанавливает `windowScene.screen.overscanCompensation = .none`, размещает `ExternalDisplayView(manager: ExternalDisplayManager.shared)` внутри `UIHostingController` (`safeAreaRegions = []`) в `NonInteractiveExternalWindow` (`canBecomeKey == false`, чтобы фокус аппаратной клавиатуры оставался на iPad оператора) и уведомляет `ExternalDisplayManager.shared` при подключении, изменении координатного пространства и отключении.
  4. **`ExternalDisplayView.swift`:** SwiftUI `ZStack` (`.ignoresSafeArea()`) поверх `ProjectorWebViewRepresentable` (`UIViewRepresentable` над `WKWebView`), внедряющий класс `projector-view` + `data-view="projector"` в момент `.atDocumentStart` и загружающий `?view=projector` с dev-сервера или из бандла `dist/index.html`.
  5. **`ExternalDisplayManager.swift`:** Синглтон `@MainActor @Observable`, отслеживающий `isExternalDisplayConnected: Bool`, `externalScreenBounds: CGRect`, `activeUrlString` и `lastStateJson`, маршалирующий вызовы C FFI (`open_ios_projector_view`, `is_external_screen_connected`) на `DispatchQueue.main`, подключающий `WeakScriptMessageHandler` (`projectorSync`, `requestProjectorSync`) к операторскому `WKWebView` с повторами, внедряющий кадры `STATE_SYNC` через Base64 во внешний `WKWebView` и отправляющий `window.dispatchEvent(new CustomEvent('external_display_changed', { detail: { connected, width, height } }))`.
- **Мультранспортная синхронизация и облегчённый `GuessPictureSyncState` (`src/hooks/projector/`):**
  - `useProjectorBroadcaster` (`ProjectorSyncBridge` в `OperatorApp.tsx`) и `useProjectorReceiver` (`ProjectorApp.tsx`) синхронизируют `ProjectorSyncPayload` (включая `language`, `theme`, параметры отображения проектора, `mode`, `boxes`, флаги подключения и версионированный `GameStateSync` `v: 2`) через Tauri `emit`/`listen("projector-sync")`, единый долгоживущий `BroadcastChannel("quest-hub-sync")` (ограничение `<= 10 Hz` / `100 ms` trailing throttle), события `storage` в `localStorage` и iOS `window.webkit.messageHandlers.projectorSync` / `requestProjectorSync` с валидацией в `parseStateSyncMessage` (`syncChannel.ts`).
  - Исключает многомегабайтные библиотеки base64 из `GuessPicture` и тики таймера `10 Hz` из IPC-пакетов, передавая облегчённый `GuessPictureSyncState` (`currentPicture`, `currentItemIndex`, `totalCount`, `currentStage`, `revealMode`, `effectiveRevealMode`, заголовки категорий, `teams`, `stageStartedAt`, `pausedElapsedMs`).

## 4. Конфигурация и хранение данных
| Ключ `localStorage` | Тип / Диапазон | По умолчанию | Примечания |
| :--- | :--- | :--- | :--- |
| `quest_hub_theme` | `"dark" \| "light"` (`ThemeMode`) | `"dark"` | Синхронизируется вместе с `language` через `ProjectorSyncPayload.theme` и события `storage`. |
| `quest_hub_projector_zoom` | `float` (`1.0`–`3.0`, шаг `0.25`) | `2` (`2.0×`) | `ProjectorZoomPreset`: `Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`. |
| `quest_hub_projector_title` | `string` | `"QUEST SPECTATOR"` | Отображается в `ProjectorHeader`. |
| `quest_hub_projector_bg` | `string \| null` (Data URI) | `null` | Сжимается через `optimizeImageFile(file, 1920, 0.85)`. |
| `quest_hub_projector_show_header` | `"true" \| "false"` | `"true"` | Переключает верхнюю панель `ProjectorHeader`. |
| `quest_hub_projector_show_footer` | `"true" \| "false"` | `"true"` | Переключает нижнюю строку статуса. |

## 5. Техническая архитектура
```mermaid
flowchart LR
  Op["OperatorApp.tsx"] -->|"Tauri emit + BroadcastChannel"| DeskProj["Desktop WebviewWindow ('projector' -> ProjectorApp)"]
  Op -->|"webkit.messageHandlers.projectorSync"| Mgr["@MainActor ExternalDisplayManager.swift"]
  Scene["iPadOS UIWindowSceneSessionRoleExternalDisplayNonInteractive"] --> Del["ExternalDisplaySceneDelegate (overscanCompensation = .none)"]
  Del --> View["ExternalDisplayView -> ProjectorWebViewRepresentable"]
  Mgr -->|"Base64 evaluateJavaScript -> postMessage"| View
  Mgr -->|"CustomEvent('external_display_changed')"| Op
```

## 6. Локализация
- **Префиксы ключей (`src/i18n/`):** `openProjector*`, `projector*`, `presetFit`, `presetNormal`, `preset100`, `presetFill`, `externalDisplay*`, `awaitingConnections`, `gamePaused*`.

## 7. Ограничения и крайние случаи
- **Обязательный внешний дисплей на iPadOS:** Поскольку одноэкранное модальное превью на встроенном экране iPad намеренно удалено, для вывода экрана проектора на iPadOS требуется физический монитор USB-C/Thunderbolt/HDMI, приёмник AirPlay или окно внешнего дисплея в симуляторе Xcode.
- **Аккуратность при регенерации `xcodegen`:** Запуск `xcodegen generate` в `host-app/src-tauri/gen/apple/` должен сохранять `UIApplicationSceneManifest` в `Info.plist` и вызов `QuestHubInstallAppDelegateHook()` в `main.mm`.

## 8. Чек-лист приемки
- [ ] Нажатие `Открыть экран проектора` на macOS открывает (или фокусирует) `index.html?view=projector` (`<ProjectorApp />`) без единого элемента управления ведущего или хуков опроса оборудования и чисто закрывается при закрытии окна.
- [ ] Подключение дисплея USB-C/HDMI или AirPlay на iPadOS автоматически активирует `ExternalDisplaySceneDelegate` + `ExternalDisplayView` от края до края (`overscanCompensation = .none`), оставляя встроенный экран iPad строго на `<OperatorApp />`; при отключении кнопка блокируется с `externalDisplayRequired`.
- [ ] Регулировка масштаба проектора (`1.0×`–`3.0×`) линейно масштабирует корневой `html` `font-size` (`100%`–`300%`) без двойного масштабирования `rem`-элементов.
- [ ] Переключение темы Тёмная ↔ Светлая в `IpadToolbar` мгновенно синхронизирует `ProjectorView` через `ProjectorSyncPayload.theme` на десктопе и внешних дисплеях iPadOS.
- [ ] Включение глобальной паузы мгновенно закрывает `ProjectorView` (включая оверлеи `FastestFinger` / `Elimination`) экраном паузы `z-[120]` до возобновления игры.
