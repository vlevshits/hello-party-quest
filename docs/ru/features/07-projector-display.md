# Экран проектора

> **Статус:** Реализовано · **Код:** `host-app/src/components/ProjectorView.tsx`, `host-app/src/hooks/useProjectorSync.ts`, `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [04 Сборка и настройка](../04_setup_and_build.md)

## 1. Обзор
Зрительский презентационный экран (`index.html?view=projector`) для телевизоров, сценических проекторов и экранов AirPlay/HDMI. Отображает состояние текущего игрового режима, активную команду, брендинг мероприятия, фоновые обои, масштабирование (`1.0x`–`3.0x`) и оверлей глобальной паузы, полностью скрывая ответы викторин и элементы управления ведущего.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - Нажатие кнопки **Открыть экран проектора** (`openProjector`) в `SidebarPortSection` открывает или фокусирует второе окно `"projector"` (`1024×768`) на macOS/ПК, либо вызывает `ExternalDisplayManager` на iPadOS (выводя изображение на подключенный экран USB-C/HDMI/AirPlay или открывая полноэкранное модальное превью с кнопкой `"✕ Close Projector"`, если внешний дисплей не подключен).
  - Вкладка **Проектор** в `GeneralSettingsModal` управляет масштабом (`1.0x`–`3.0x` с шагом `0.25x` и пресетами `Вписать 1.0x`, `100% 1.5x`, `Заполнить 2.0x`), заголовком шапки, видимостью верхней/нижней панелей и загрузкой фонового изображения.
- **Экран проектора для зрителей:** Отображает опциональную шапку `ProjectorHeader` (название события, бейдж режима, плашка активной команды), центрированный холст `.projector-canvas` с `PresenterView` активного режима, опциональный нижний бар, защитные поля `max(2rem, env(safe-area-inset-*))` и размытый оверлей при глобальной паузе.
- **Аппаратная индикация:** Прямого управления железом нет; в реальном времени визуализирует массив `boxes` и победителей раунда.

## 3. Правила и поведение
- **Маршрутизация единого бандла по URL:** `App.tsx` проверяет `new URLSearchParams(window.location.search).get("view") === "projector"`. При значении `true` рендерится исключительно `<ProjectorView />` без `IpadToolbar`, `Sidebar`, `Console` и модальных окон ведущего.
- **Двухканальная синхронизация состояния (`useProjectorSync`):**
  - **ПК (`BroadcastChannel`):** Хост отправляет `{ type: "STATE_SYNC", state }` в `BroadcastChannel("quest-hub-sync")`; при открытии окно проектора отправляет `{ type: "REQUEST_SYNC" }` для мгновенной первичной гидратации.
  - **iPadOS (`WKScriptMessageHandler` + Base64 JS-мост):** Поскольку изолированные `WKWebView` на схеме `file://` не имеют общего `BroadcastChannel`, хост кэширует `window.__PROJECTOR_LAST_STATE__` и передает JSON в `window.webkit.messageHandlers.projectorSync`. `ExternalDisplayManager.swift` кодирует UTF-8 JSON в base64 и выполняет JS во внешнем `externalWebView`, декодируя данные и вызывая `window.postMessage({ type: "STATE_SYNC", state }, "*")`.
- **Горячее подключение экранов (iPadOS):** `ExternalDisplayManager` отслеживает `UIScreen.didConnectNotification` / `didDisconnectNotification`, автоматически поднимая или закрывая внешнее окно `UIWindow` и отправляя `CustomEvent("external_display_changed", { detail: { connected } })` для обновления `SidebarPortSection`.

## 4. Конфигурация и хранение данных
| Ключ `localStorage` | Тип / Диапазон | По умолчанию | Примечания |
| :--- | :--- | :--- | :--- |
| `quest_hub_projector_zoom` | `float` (`1.0`–`3.0`, шаг `0.25`) | `2` (`2.0x`) | Пресеты: `Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`. |
| `quest_hub_projector_title` | `string` | `"QUEST SPECTATOR"` | Отображается в `ProjectorHeader`. |
| `quest_hub_projector_bg` | `string \| null` (Data URI) | `null` | Сжимается через `optimizeImageFile(file, 1920, 0.85)`. |
| `quest_hub_projector_show_header` | `"true" \| "false"` | `"true"` | Переключает верхнюю панель `ProjectorHeader`. |
| `quest_hub_projector_show_footer` | `"true" \| "false"` | `"true"` | Переключает нижнюю строку статуса. |

## 5. Техническая архитектура
```mermaid
flowchart LR
  Host["Хост-приложение (isProjector=false)"] -->|"BroadcastChannel('quest-hub-sync')"| DeskProj["Окно WebviewWindow ('projector') на ПК"]
  Host -->|"webkit.messageHandlers.projectorSync"| Swift["ExternalDisplayManager.swift"]
  Swift -->|"Base64 evaluateJavaScript -> postMessage"| IosProj["Внешний UIScreen / Модальный WKWebView на iPad"]
```

## 6. Локализация
- **Префиксы ключей (`useI18n.ts`):** `openProjector*`, `projector*`, `presetFit`, `preset100`, `presetFill`, `externalDisplay*`, `awaitingConnections`, `gamePaused*`.

## 7. Ограничения и крайние случаи
- **Двойное умножение масштаба до `4.0x` ([TD-005](../../technical-debt.md)):** В режиме проектора `App.tsx` одновременно задает корневой `font-size: ${projectorZoom * 100}%` и CSS-трансформацию `.projector-canvas { transform: scale(var(--projector-scale)) }`, из-за чего масштаб `2.0x` превращается в `4.0x` для `rem`-элементов.
- **Потокобезопасность UIKit и hot-plug на iOS ([TD-009](../../technical-debt.md)):** Вызов `is_external_screen_connected()` обращается к `UIScreen.screens` вне `DispatchQueue.main`, а при горячем подключении кабеля до нажатия кнопки проектора требуется вызов `attachBridgeToMainWebView()`.
- **Монтирование хуков оператора в окне проектора ([TD-010](../../technical-debt.md)):** `App.tsx` инициализирует `useSerialConnection`, `useButtonBox` и `useAccessibilityPermission` до проверки `if (isProjector)` вместо разделения `<ProjectorApp />` и `<OperatorApp />`.
- **Отсутствующий ключ паузы и объем пакетов ([TD-013](../../technical-debt.md)):** `ProjectorView.tsx` вызывает `t("gamePausedTitle")` (реальный ключ: `gamePaused`), кнопка закрытия модального окна iOS содержит строку `"✕ Close Projector"`, а `useProjectorSync` пересылает полные base64-наборы `GuessPicture` на тиках таймера.

## 8. Чек-лист приемки
- [ ] Нажатие `Открыть экран проектора` на macOS открывает (или фокусирует) окно `index.html?view=projector` без единого элемента управления ведущего.
- [ ] На iPadOS при подключенном экране USB-C/HDMI или AirPlay изображение выводится на внешний `UIScreen`, а без внешнего экрана открывается закрываемое полноэкранное превью.
- [ ] Смена режимов, нажатия пультов, изменение очков команд и переключение шапки/подвала/обоев мгновенно отображаются на проекторе.
- [ ] Включение глобальной паузы закрывает `ProjectorView` оверлеем паузы до возобновления игры.
