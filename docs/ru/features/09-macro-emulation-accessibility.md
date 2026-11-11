# Эмуляция макросов и доступность

> **Статус:** Частично · **Код:** `host-app/src-tauri/src/macros.rs`, `host-app/src-tauri/src/serial.rs`, `host-app/src/hooks/useAccessibilityPermission.ts`, `host-app/src/components/AccessibilityPermissionBanner.tsx` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [04 Сборка и настройка](../04_setup_and_build.md), [06 Диагностика](../06_troubleshooting.md)

## 1. Обзор
Подсистема синтеза системных нажатий клавиш (`enigo`) в Rust-бэкенде Tauri, преобразующая события `PRESSED` от беспроводных пультов в горячие клавиши ОС для внешних презентаций, викторин и трансляций (PowerPoint, Keynote, OBS, Kahoot), с предварительной проверкой и опросом разрешений macOS `AXIsProcessTrusted()`. Имеет статус `Частично` из-за открытых дефектов IPC и фильтрации режимов в [TD-003](../../technical-debt.md).

## 2. Пользовательский опыт
- **Консоль оператора (Mac vs iPad):**
  - **Баннер разрешений на macOS (`AccessibilityPermissionBanner`):** При отсутствии прав Универсального доступа вверху экрана появляется предупреждающий баннер с кнопкой **Предоставить доступ**, открывающей `Системные настройки -> Конфиденциальность и безопасность -> Универсальный доступ`. После выдачи прав фоновый опрос (`3000 мс`) автоматически скрывает баннер без перезапуска приложения.
  - **Поле записи клавиши (`DeviceCardConfig`):** Каждая карточка `DeviceCard` содержит поле `KeybindingInput`, отображающее назначенное сочетание (или цифру по умолчанию).
  - **Поведение на iPadOS:** Песочница iOS не позволяет эмулировать глобальные нажатия клавиш; `trigger_macro` компилируется в пустую заглушку, а `has_accessibility_permission` возвращает `true`, поэтому баннер на iPad не отображается.
- **Экран проектора для зрителей:** Не затрагивается; синтезированные нажатия направляются в активное окно на хост-компьютере Mac.
- **Аппаратная индикация:** Пульт штатно подтверждает нажатие вспышкой от хаба; если на macOS не выданы права доступности, Rust выводит предупреждение `ERROR:` в `Консоль последовательного порта`.

## 3. Правила и поведение
- **Цифровые клавиши по умолчанию:** Если для `box_id` (`0`–`9`) нет записи в `AppState.hotkeys`, `serial::handle_serial_line` подставляет цифру `"0"`–`"9"`. Пульты с ID `>= 10` без явной привязки клавиши не эмулируют нажатие.
- **Разбор модификаторов и спецклавиш (`macros::trigger_macro`):**
  - Делит строку `macro_str` по символу `'+'`, зажимает модификаторы (`ctrl`/`control`, `shift`, `alt`/`option`, `meta`/`cmd`/`command`/`super`/`win`), нажимает целевые клавиши (`space`, `enter`/`return`, `tab`, `backspace`, `escape`/`esc`, `up`/`uparrow`, `down`/`downarrow`, `left`/`leftarrow`, `right`/`rightarrow`, `f1`–`f12` или одиночные символы `[a-z0-9]`) и отпускает модификаторы в обратном порядке.
- **Потокобезопасность и защита от сбоев на macOS:**
  - `handle_serial_line` проверяет `has_accessibility_permission()` (`AXIsProcessTrusted()`) перед вызовом `trigger_macro` и оборачивает вызов в `std::panic::catch_unwind`.
  - Функция `char_to_key` переводит символы `[a-z0-9]` в аппаратные виртуальные коды Carbon (`Key::Raw(0x00..0x1D)`) вместо `Key::Layout`, исключая аварийное завершение `SIGTRAP` при обращении к `TISCopyCurrentKeyboardInputSource` из фонового потока.

## 4. Конфигурация и хранение данных
| Состояние / Таймер | Расположение | Значение / По умолчанию | Хранение |
| :--- | :--- | :--- | :--- |
| `AppState.hotkeys` | `src-tauri/src/serial.rs` | `HashMap<u8, String>` (резерв `"0"`–`"9"` для ID `0..9`) | Оперативная память Rust (сбрасывается при выходе). |
| Интервал опроса прав | `useAccessibilityPermission.ts` | `3000 мс` `setInterval` | Вызывает `invoke("has_accessibility_permission")`. |

## 5. Техническая архитектура
```mermaid
flowchart LR
  Press["BOX_ID:<id>:STATUS:PRESSED"] --> Handler["serial::handle_serial_line"]
  Handler -->|"emit('button-event')"| UI["React UI и игровые режимы"]
  Handler -->|"has_accessibility_permission()"| Guard{"AXIsProcessTrusted?"}
  Guard -->|"true (macOS/Win/Linux)"| Enigo["catch_unwind -> macros::trigger_macro (Carbon Key::Raw)"]
  Guard -->|"false (macOS)"| Log["emit('serial-rx', 'ERROR: Accessibility...')"]
```

## 6. Локализация
- **Префиксы ключей (`useI18n.ts`):** `accessibilityTitle`, `accessibilityDesc`, `grantPermission`, `macroAction`, `pressHotkey`, `recordKey`, `save`.

## 7. Ограничения и крайние случаи
- **Несовпадение IPC-команды `set_hotkey` и отправка клавиш во всех режимах ([TD-003](../../technical-debt.md)):**
  1. `useButtonBox.saveHotkey` вызывает `invoke("set_hotkey", ...)`, тогда как в Rust зарегистрирована команда `update_hotkey_map`, поэтому пользовательские клавиши не сохраняются.
  2. `handle_serial_line` отправляет нажатия клавиш `enigo` на каждый сигнал `PRESSED` (включая `emulate_button_press` в Тестовом режиме) во **всех 11 режимах**, а не только в `OperatingMode.Simple` (`0`).
- **Токены клавиш-стрелок и отсутствие ПЗУ-хранения ([TD-003](../../technical-debt.md)):** `KeybindingInput` записывает `"ARROWUP"`/`"ARROWDOWN"`/`"ARROWLEFT"`/`"ARROWRIGHT"`, тогда как `parse_special_key` ожидает `"up"`/`"uparrow"` (и т.д.), а карта `AppState.hotkeys` не сохраняется в `localStorage`.

## 8. Чек-лист приемки
- [ ] Запуск на macOS без прав Универсального доступа показывает `AccessibilityPermissionBanner` и пропускает вызов `enigo` без падения приложения при нажатии кнопок.
- [ ] Кнопка `Предоставить доступ` открывает раздел «Универсальный доступ» настроек macOS, и после включения тумблера баннер исчезает в течение `3 с`.
- [ ] Нажатие пульта (`1`–`9`) на доверенном хосте macOS синтезирует клавишу из фонового потока чтения без ошибки `SIGTRAP`.
- [ ] Сборка на iPadOS компилируется без `enigo` и никогда не показывает `AccessibilityPermissionBanner`.
