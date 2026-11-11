# Режим 0 — Прямая эмуляция

> **Статус:** Реализовано · **Код:** `host-app/src/modes/simple/index.ts`, `host-app/src/components/modes/simple/`, `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/macros.rs` · **Связанные разделы:** [02 Игровая механика](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md)

## 1. Обзор

**Прямая эмуляция** (`OperatingMode.Simple = 0`) превращает беспроводные **кнопочные пульты** в контроллеры горячих клавиш ОС с минимальной задержкой — без таймеров раунда, подсчёта очков и соревновательных блокировок. Ведущие и стримеры используют режим для управления внешними приложениями (Keynote, PowerPoint, OBS, Kahoot) с физических кнопок, а зрители видят мгновенную индикацию нажатий на **экране проектора**.

## 2. Пользовательский опыт

- **Консоль оператора (iPad / Mac):** Отображает `SimpleAdminControls` в карточке **Центра управления раундами** с янтарным акцентом (`border-amber-500/30`), иконкой `Zap` (`text-amber-400`) и единственной кнопкой **Сброс раунда** (`resetRound`). Навигация, выбор палитры и элементы **Горячая клавиша** / **Заблокировать** на карточках устройств всегда остаются разблокированными (`onRoundActiveChange(false)`).
- **Экран проектора:** `SimplePresenterView` рендерит адаптивную сетку на 2/3/4 колонки (`grid-cols-2 md:grid-cols-3 lg:grid-cols-4`). В ожидании карточки имеют `opacity-80` (бейдж `#1f1f23`); при нажатии карточка увеличивается (`scale-105`), подсвечивает рамку и свечение цветом `box.color`, пульсирует иконкой `Zap` и переключает подпись с `Ожидание` (`statusIdle`) на `НАЖАТО` (`statusPressed`) на `1000 ms`.
- **Аппаратная индикация:** Переключение в Режим 0 вызывает `reapplyStandbyColors()`, отправляя активную **глобальную цветовую палитру** и **режим анимации кнопок** (`SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]`). Звуковые эффекты Web Audio при нажатии не воспроизводятся.

## 3. Правила и поведение

- **Постоянно активное состояние:** При монтировании `SimpleAdminControls` передаёт `{ roundStatus: RoundStatus.Active }` в `ProjectorView` и не использует отдельный хук `useSimpleMode`.
- **Отсутствие автоблокировки:** Нажатие кнопки не блокирует ни её саму, ни соседние пульты. Повторные нажатия сразу повторно вызывают макрос и перезапускают таймер визуальной вспышки на `1000 ms` (`resetTimersRef` в `useButtonBox.ts`).
- **Отправка клавиш ОС:** При получении `BOX_ID:<id>:STATUS:PRESSED` функция Rust `handle_serial_line` ищет `box_id` в `AppState.hotkeys`; если привязка не задана и `box_id <= 9`, подставляется цифра `"0"`–`"9"`. На macOS перед вызовом `trigger_macro` (`enigo`) проверяется `AXIsProcessTrusted()`.
- **Ручная блокировка и общий сброс:** Переключение блокировки на `DeviceCard` отправляет `LOCK:<id>` или `UNLOCK:<id>`. Нажатие **Сброс раунда** вызывает `clearAllPressedStates()`, сбрасывая `lastEvent` всех пультов в `BoxEventStatus.Idle`, `isLocked = false` и отправляя `UNLOCK_ALL`.
- **Привязка и именование:** `supportsTeamMode: false`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`, стратегия `ButtonAssignmentMode.DirectEmulation` (`DIRECT_EMULATION`). `getButtonDisplayLabel` выбирает пользовательское имя, затем `Кнопка #N (<hotkey>)`, иначе `Кнопка #N` (`SimplePresenterView` выводит `box.name` напрямую).

```mermaid
stateDiagram-v2
    [*] --> Active: Монтирование SimpleAdminControls (reapplyStandbyColors)
    Active --> FlashPressed: BOX_ID boxId STATUS PRESSED -> trigger_macro
    FlashPressed --> Active: Автосброс через 1000 ms (BoxEventStatus.Idle)
    Active --> BoxLocked: Оператор нажал Заблокировать (LOCK boxId)
    BoxLocked --> Active: Разблокировать (UNLOCK boxId) или Сброс раунда (UNLOCK_ALL)
```

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | По умолчанию | Диапазон / Значения | Ключ / Место хранения |
| :--- | :--- | :--- | :--- |
| Глобальная цветовая палитра | `"VIBRANT_NEON"` | 8-цветные пресеты, `MONO_*`, `"off"` | `localStorage["quest_hub_selected_palette"]` |
| Режим анимации кнопок | `"BREATHING"` | `BREATHING`, `STILL`, `CIRCLE`, `RAINBOW`, `SPARKLE`, `PULSE` | `localStorage["quest_hub_selected_animation"]` |
| Карта горячих клавиш | Цифра `"1"`–`"9"` по умолчанию | Клавиша или комбинация на `box_id` (`u8`) | Rust `AppState.hotkeys` (в памяти `HashMap<u8, String>`) |

## 5. Техническая архитектура

| Слой | Модуль / Путь | Назначение |
| :--- | :--- | :--- |
| UI оператора | `host-app/src/components/modes/simple/admin-controls.tsx` | Янтарный `SimpleAdminControls`, фиксирует `isRoundActive = false`, вызывает `onResetPressed` |
| UI проектора | `host-app/src/components/modes/simple/presenter-view.tsx` | Адаптивная сетка 2–4 колонки `SimplePresenterView` со вспышкой `PRESSED` на `1000 ms` |
| Стейт и хуки | `host-app/src/hooks/useButtonBox.ts`, `modes/config.ts` | `resetTimersRef` (`1000 ms`), `reapplyStandbyColors`, `clearAllPressedStates`, `toggleLock` |
| Нативный Rust | `host-app/src-tauri/src/serial.rs`, `src/macros.rs` | `AppState.hotkeys`, `AXIsProcessTrusted()`, `enigo` `trigger_macro`, отправка `button-event` |
| Протокол (ASCII) | `host-app/src/services/serialReceiver.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]`, `LOCK:<id>`, `UNLOCK:<id>`, `UNLOCK_ALL` |

- **Синхронизация проектора (`GameStateSync`):** При монтировании отправляет `{ roundStatus: RoundStatus.Active }`, а события `lastEvent` передаются через массив `boxes`.
- **Путь Тестового режима:** Нажатие `Нажать` на виртуальной карточке вызывает `emulate_button_press` (`serial.rs`), проходя через тот же парсер `handle_serial_line`, что и физическое оборудование.

## 6. Локализация

| Ключ (`useI18n.ts`) | Английский (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeSimple` | Direct Emulation | Прямая эмуляция |
| `modeSimpleDesc` | Macros trigger instantly. No automatic lockout. | Макросы срабатывают сразу. Автоблокировки нет. |
| `macroAction` / `lockMacro` | Hotkey Shortcut / Lock Macro | Горячая клавиша / Заблокировать |
| `statusPressed` / `statusIdle` | PRESSED / Idle | НАЖАТО / Ожидание |
| `resetRound` | Reset Round | Сброс раунда |

## 7. Ограничения и граничные случаи

- **Несовпадение IPC `set_hotkey` и глобальная отправка клавиш ([TD-003](../../technical-debt.md)):** `useButtonBox.saveHotkey` вызывает `"set_hotkey"`, тогда как в Rust зарегистрирована команда `"update_hotkey_map"`, из-за чего пользовательские хоткеи не сохраняются в Rust; кроме того, `handle_serial_line` отправляет нажатия `enigo` во всех 11 режимах, а не только в `OperatingMode.Simple`.
- **Аппаратная блокировка принудительно включает красный цвет ([TD-001](../../technical-debt.md)):** Команда `LOCK:<id>` (`cmd = 2`) зажигает кольцо WS2812 на физическом пульте сплошным красным `(255,0,0)`, игнорируя цвет и анимацию ожидания.
- **Песочница iPadOS:** Функция `trigger_macro` скомпилирована как пустая заглушка под `#[cfg(target_os = "ios")]`; на iPad Режим 0 работает исключительно как визуальный монитор нажатий.
- **Неиспользуемый хук и строковый литерал:** Хук `useSimpleMode` (`modes/simple/index.ts`) экспортируется, но не вызывается в `SimpleAdminControls`, а `SimplePresenterView` проверяет `box.lastEvent === "PRESSED"` строковым литералом.

## 8. Чек-лист приёмки

- [ ] Вход в режим **Прямая эмуляция** оставляет боковую панель и настройки доступными и синхронизирует `RoundStatus.Active` на **экран проектора**.
- [ ] Возврат в режим **Прямая эмуляция** повторно применяет цвета палитры ожидания (`reapplyStandbyColors`) к подключённым пультам.
- [ ] Нажатие разблокированного пульта (физического или в **Тестовом режиме**) подсвечивает карточки оператора и проектора цветом `box.color` на `1000 ms` без блокировки пультов.
- [ ] На macOS при выданных **разрешениях доступности** нажатие пульта `1`–`9` эмулирует назначенную клавишу (или цифру по умолчанию).
- [ ] Нажатие **Сброс раунда** очищает индикацию нажатий, разблокирует вручную заблокированные пульты и отправляет `UNLOCK_ALL`.
