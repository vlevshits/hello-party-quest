# Оболочка приложения и навигация

> **Статус:** Реализовано · **Код:** `host-app/src/App.tsx`, `host-app/src/components/App/{OperatorApp,ProjectorApp}.tsx`, `host-app/src/components/IpadToolbar.tsx`, `host-app/src/contexts/ThemeContext.tsx`, `host-app/src/components/Sidebar.tsx`, `host-app/src/components/Console.tsx`, `host-app/src-tauri/src/lib.rs` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [04 Сборка и настройка](../04_setup_and_build.md)

## 1. Обзор
Единая оболочка приложения на базе React 19 + Tauri v2, лениво разделяющая **консоль оператора** (`OperatorApp.tsx` на macOS и в основной сцене iPadOS) и **экран проектора для зрителей** (`ProjectorApp.tsx` по `?view=projector`). Объединяет верхнюю панель с поддержкой safe-area (`IpadToolbar`), сворачиваемую левую панель `320 px` (`w-80`) управления связью и настройками (`Sidebar`), основную прокручиваемую рабочую область (`DeviceGrid`), нижнюю консоль логов (`Console`), глобальные горячие клавиши и системный трей macOS.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - **Единая верхняя панель (`IpadToolbar`):** Содержит кнопку скрытия боковой панели (`⌘B` / `Ctrl+B`), название приложения, индикатор подключения, кнопку **Пауза / Продолжить** (`Space` / `Escape`), переключатель **Тестового режима**, кнопку языка `EN`/`RU` и двухпозиционный **переключатель темы Тёмная ↔ Светлая** (по умолчанию `ThemeMode.Dark`), расположенный сразу рядом с переключателем языка (иконка `Sun`/`Moon`, область нажатия `44×44 pt`, локализованные тултип и `aria-label` из ключей `switchToLightTheme` / `switchToDarkTheme`).
  - **Левая панель (`Sidebar`):** Включает `SidebarPortSection` (выбор USB/BLE, запуск `Открыть экран проектора` и подсказку внешнего дисплея на iPadOS), а также кнопки быстрого открытия **Команд** (`TeamManagerModal`) и **Настроек** (`GeneralSettingsModal`).
  - **Центральная рабочая область:** Отображает `AccessibilityPermissionBanner` (на macOS), `ModeSelector`, `RoundControlCenter`, `QuickAssignmentToolbar` / `TeamTurnBanner` и 3-колоночную сетку карточек `DeviceCard` внутри единственного вертикального контейнера прокрутки.
  - **Нижняя панель (`Console`):** Сворачиваемая `Консоль последовательного порта` (`defaultCollapsed = true`) со счетчиком записей, фильтром `Подробные логи` (`showRawLogs`) и кнопкой очистки.
- **Экран проектора для зрителей:** Открывается по параметру `index.html?view=projector`, полностью скрывая оболочку ведущего и рендеря только `<ProjectorView />`.
- **Аппаратная индикация:** Включение глобальной паузы из тулбара или клавишей `Space` мгновенно отправляет `PAUSE_ALL` / `RESUME_ALL` на хаб-приемник.

## 3. Правила и поведение
- **Фиксация вьюпорта и Safe Area:** Корневой контейнер фиксирует `h-screen min-h-[100dvh] w-screen overflow-hidden` с отступами `env(safe-area-inset-top)` у `IpadToolbar`, `env(safe-area-inset-left/right)` у основного блока и `env(safe-area-inset-bottom)` у `Console`, исключая инерционное «резиновое» смещение экрана на iPadOS и перекрытие системными полосами.
- **Инициализация и переключение темы (`ThemeContext.tsx` / `main.tsx`):** `applyInitialTheme()` выполняется синхронно в `main.tsx` до монтирования React (безопасно для CSP, без мерцания неверной темы), выставляя класс `.dark` и атрибут `data-theme="dark" | "light"` на `<html>`. `ThemeProvider` сохраняет выбор в `localStorage` по ключу `StorageKey.Theme` (`"quest_hub_theme"`) через `usePersistentState(..., { sync: true })`, управляет токенами Tailwind v4 `@custom-variant dark` в `host-app/src/index.css` (светлая палитра матового стекла в `:root` против тёмной палитры в `.dark` / `[data-theme="dark"]`, `color-scheme`, `--glass-*`, `--scrollbar-thumb*`) и синхронизирует активную `theme` в `ProjectorView` через `ProjectorSyncPayload.theme`.
- **Глобальные горячие клавиши (`App.tsx`):**
  - `⌘B` / `Ctrl+B`: Сворачивает и разворачивает `Sidebar` из любого места.
  - `Space` (игнорируется в `INPUT`, `TEXTAREA` и `isContentEditable`): Переключает глобальную паузу `isMasterPaused`.
  - `Escape` (вне полей ввода при `isMasterPaused === true`): Снимает игру с паузы.
- **Системный трей и выборочный перехват закрытия окна на ПК (`src-tauri/src/lib.rs`):** На десктопных платформах `TrayIconBuilder` создает иконку в строке меню с пунктами `Show Dashboard` (`unminimize`, `show`, `set_focus`) и `Quit Hello Party Quest` (`app.exit(0)`). Обработчик `on_window_event` перехватывает `WindowEvent::CloseRequested` **только для `"main"`** (`window.label() == "main"`), вызывая `window.hide()` и `api.prevent_close()`, чтобы закрытие основного окна оператора сохраняло активную сессию USB/BLE, а закрытие дополнительного окна `"projector"` корректно уничтожало/размонтировало его.

## 4. Конфигурация и хранение данных
| Параметр | Расположение | Значение / По умолчанию | Примечания |
| :--- | :--- | :--- | :--- |
| Bundle Identifier | `tauri.conf.json` / `project.yml` | `com.levshitsvv.quest-hub` | Имя продукта: `Hello Party Quest` (`v0.1.7`), включена явная политика CSP. |
| Размеры окон по умолчанию | `tauri.conf.json` | `800×600` (`main`), `1024×768` (`projector`) | Изменяемые по размеру окна `WebviewWindow` на ПК. |
| `StorageKey.Theme` (`quest_hub_theme`) | `ThemeContext.tsx` (`localStorage`) | `"dark"` (`ThemeMode.Dark` \| `ThemeMode.Light`) | Сохраняется через `usePersistentState(..., { sync: true })`; синхронизируется с `ProjectorView`. |
| `isSidebarOpen` / `Console` | `OperatorApp.tsx` / `Console.tsx` | `true` / `defaultCollapsed = true` | Оперативное состояние текущей сессии (`logs[]` ограничен `500` записями). |

## 5. Техническая архитектура
```mermaid
flowchart TD
  Entry["main.tsx -> App.tsx"] --> Check{"?view=projector"}
  Check -->|"true (React.lazy)"| Proj["ProjectorApp -> ProjectorView"]
  Check -->|"false (React.lazy)"| Shell["OperatorApp (100dvh, overflow-hidden)"]
  Shell --> Top["IpadToolbar (Сайдбар, Пауза, Тестовый режим, EN/RU, Тема)"]
  Shell --> Left["Sidebar (w-80: USB/BLE, Проектор, Команды, Настройки)"]
  Shell --> Main["Область прокрутки (ModeSelector, RoundControlCenter, DeviceGrid)"]
  Shell --> Bottom["Панель Console (Живые логи Serial/BLE, до 500)"]
```

## 6. Локализация
- **Префиксы ключей (`src/i18n/`):** `questHub`, `appSubtitle`, `toggleSidebar`, `pauseGame`, `resumeGame`, `testMode`, `switchLanguage`, `switchToLightTheme`, `switchToDarkTheme`, `liveSerialConsole`, `verboseLogs`, `clearLogs`.

## 7. Ограничения и крайние случаи
- **Компактный стартовый размер окна на ПК (`800×600`):** При открытом `Sidebar` (`320 px`) под `DeviceGrid` остается `480 px` до расширения окна пользователем.

## 8. Чек-лист приемки
- [ ] Сочетание `⌘B` / `Ctrl+B` или кнопка в левом верхнем углу плавно сворачивает и разворачивает `Sidebar` на macOS и iPadOS.
- [ ] Нажатие переключателя темы Тёмная ↔ Светлая рядом с `EN`/`RU` в `IpadToolbar` мгновенно обновляет консоль оператора и экран проектора и сохраняется после перезагрузки без мерцания темы.
- [ ] Отступы safe area на iPadOS защищают `IpadToolbar` от наложения на статус-бар и `Console` от индикатора Home в горизонтальной ориентации и Split View.
- [ ] Нажатие красной кнопки закрытия окна на macOS скрывает `Hello Party Quest` в системный трей с сохранением связи USB/BLE, а пункт `Show Dashboard` возвращает окно.
- [ ] Разворачивание `Консоли последовательного порта` отображает системные события с метками времени и включает сырой поток `RX:` тумблером `Подробные логи`.
