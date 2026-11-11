# Реестр устройств и тестовый режим

> **Статус:** Реализовано · **Код:** `host-app/src/hooks/useButtonBox.ts`, `host-app/src/components/DeviceGrid.tsx`, `host-app/src/components/DeviceCard.tsx`, `host-app/src/data/palettes.ts` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [05 Конфигурация](../05_configuration.md), [06 Диагностика](../06_troubleshooting.md)

## 1. Обзор
Управляет реестром беспроводных кнопочных пультов на стороне хоста (`boxes: ButtonBox[]`), отображает адаптивную 3-колоночную Bento-сетку `DeviceGrid` с карточками `DeviceCard`, автоматически синхронизирует глобальные цветовые палитры и анимации WS2812 с новыми и переподключающимися пультами, поддерживает 6-секундный аппаратный поиск кнопки (`PROBE`) и предоставляет автономный **Тестовый режим** (`isTestMode`) с 4 виртуальными пультами без физического железа.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - **Пустое состояние:** При `boxes.length === 0` отображается экран ожидания с подсказкой нажать любую физическую кнопку для радиосопряжения (или включить Тестовый режим).
  - **Карточки пультов (`DeviceCard`):** Каждая карточка содержит порядковый номер (`№1..№N`), аппаратный ID, поле переименования или выбора команды, кнопку блокировки/разблокировки, индикатор статуса (`IDLE` / `PRESSED` / `LOCKED` / `DISQUALIFIED`), время последнего сигнала или реакции, выбор цвета `ColorPicker` и поле `KeybindingInput`.
  - **Тестовый режим (`IpadToolbar`):** Переключатель с иконкой колбы (`Тестовый режим`) создает 4 виртуальных пульта (`Button #1`–`Button #4`) и открывает на карточках кнопки `Нажать` (`emulateClick`) и `Найти кнопку` (`probeButton`).
- **Экран проектора для зрителей:** Отражает актуальный массив `boxes` (цвета, блокировки, подсветку победителя и время реакции) через `useProjectorSync`.
- **Аппаратная индикация:** При обнаружении или переподключении пульта отправляется `CONFIG_BOX:<id>:<r>,<g>,<b>:<anim>[:<lock>]`; нажатие `Найти кнопку` отправляет `PROBE:<id>` (белый `CIRCLE` на целевом пульте и гашение остальных) на `6000 мс`.

## 3. Правила и поведение
- **Событийная модель присутствия (без таймаут-опроса):** Обнаруженный по `button-event` или `LIST_DEVICES` пульт остается в сети (`isOffline: false`) до явного удаления (`UNREGISTER:<id>`), полного сброса `Сбросить пульты` (`RESET_ALL`), обрыва порта (`serial-disconnected`) или вызова `toggleSimulatedDisconnect`.
- **Автосинхронизация сессии:**
  - При первом появлении пульта в сессии (`sessionSyncedBoxesRef`) вычисляется цвет `getColorForBoxIndex(ordinalIndex, selectedPaletteId)` и отправляется `serialReceiver.configBoxHex(box_id, color, selectedAnimationMode, isLocked)`.
  - При получении `BOX_ID:<id>:CONNECTED` (перезагрузка пульта или пробуждение спустя `> 8 с`) текущий цвет, анимация и блокировка отправляются повторно.
- **Автовозврат в режим ожидания:** В режиме `OperatingMode.Simple` (`0`) статус `PRESSED` на карточке автоматически сбрасывается в `BoxEventStatus.Idle` через `1000 мс`.
- **Приоритет привязки нажатием:** Если активен захват `teamManager.handleBoxPressedForAssignment(boxId)`, `useButtonBox` перехватывает нажатие до изменения игрового статуса карточки.
- **Маршрутизация нажатий в Тестовом режиме:** Кнопка `Нажать` вызывает Rust-команду `emulate_button_press(boxId)`, передающую строку `"BOX_ID:<id>:STATUS:PRESSED"` в `serial::handle_serial_line` — благодаря чему все подписчики `button-event` (игровые режимы, привязка команд, звуки) отрабатывают идентично физическому пульту; в чистом браузере вне Tauri срабатывает JS-резерв со звуком `SoundEffectType.Buzzer`.

## 4. Конфигурация и хранение данных
| Ключ | Хранилище | Значения / По умолчанию | Примечания |
| :--- | :--- | :--- | :--- |
| `quest_hub_test_mode` | `localStorage` | `"true" \| "false"` (`"false"`) | Создает 4 виртуальных пульта при `boxes.length === 0`; для очистки используйте `Сбросить пульты`. |
| `quest_hub_selected_palette` | `localStorage` | `"VIBRANT_NEON"` (по умолчанию), `"HIGH_CONTRAST"`, `"RETRO_ARCADE"`, `"MONO_*"`, `"off"` | 10 пресетов в `COLOR_PALETTE_PRESETS` (`src/data/palettes.ts`). |
| `quest_hub_selected_animation` | `localStorage` | `ButtonAnimationMode` (`"BREATHING"` по умолчанию) | `"BREATHING"`, `"STILL"`, `"CIRCLE"`, `"RAINBOW"`, `"SPARKLE"`, `"PULSE"`. |

## 5. Техническая архитектура
```mermaid
flowchart TD
  Toolbar["IpadToolbar (Переключатель Тестового режима)"] -->|"isTestMode = true"| Seed["createMockBoxes(4)"]
  CardClick["Кнопка 'Нажать' на DeviceCard"] -->|"emulate_button_press"| Line["serial::handle_serial_line"]
  HubRx["Прием USB / BLE RX"] --> Line
  Line -->|"button-event"| Hook["useButtonBox()"]
  Hook -->|"Первое появление / CONNECTED"| Sync["serialReceiver.configBoxHex()"]
  Hook -->|"boxes[]"| Grid["DeviceGrid и ProjectorView"]
```

## 6. Локализация
- **Префиксы ключей (`useI18n.ts`):** `interactiveDevices`, `activeNodes`, `awaitingConnections`, `noBoxesRegistered`, `resetDevices`, `testMode`, `emulateClick`, `probeButton`, `probingActive`, `boxHardwareId`, `idleColor`, `palette*`, `anim*`.

## 7. Ограничения и крайние случаи
- **Кнопка `Найти кнопку` скрыта вне Тестового режима ([TD-013](../../technical-debt.md)):** В `DeviceCard.tsx` кнопка `probeButton` сейчас рендерится внутри условия `{isTestMode && onProbe && (...)}`, поэтому аппаратный строб `PROBE:<id>` не виден без включения Тестового режима.
- **Несовпадение имени IPC-команды горячих клавиш ([TD-003](../../technical-debt.md)):** `useButtonBox.saveHotkey` вызывает `"set_hotkey"` вместо `"update_hotkey_map"`, из-за чего пользовательские клавиши на карточках не сохраняются.
- **Отсутствующий ключ статуса блокировки ([TD-013](../../technical-debt.md)):** `device-card-status.tsx` вызывает `t("statusLocked")` вместо `t("locked")`, а пользовательские имена пультов (`renameBox`) живут только в памяти текущей сессии.

## 8. Чек-лист приемки
- [ ] Включение `Тестового режима` без подключенного оборудования сразу добавляет 4 цветных виртуальных пульта (`№1`–`№4`).
- [ ] Нажатие кнопки `Нажать` на виртуальной карточке полноценно продвигает игровой процесс в режимах «Дуэль кнопок», «Быстрый палец», «Удар по кроту» и викторинах.
- [ ] Подключение физического пульта автоматически окрашивает его кольцо WS2812 согласно `selectedPaletteId` и `selectedAnimationMode`.
- [ ] Вызов `probeBox(id)` отправляет `PROBE:<id>` и автоматически отправляет `UNPROBE` через `6000 мс` (или сразу при повторном нажатии).
