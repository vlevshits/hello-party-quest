# Фреймворк игровых режимов

> **Статус:** Реализовано · **Код:** `host-app/src/modes/{config,registry,types}.ts`, `host-app/src/contexts/GameSessionContext.tsx`, `host-app/src/components/ModeSelector.tsx`, `host-app/src/components/RoundControlCenter.tsx` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [02 Механики игры](../02_gameplay_mechanics.md)

## 1. Обзор
Модульная плагинная архитектура, объединяющая все **11 интерактивных игровых режимов** (индексы `OperatingMode` `0`–`10`). Каждый режим строго разделяет безголовую логику конечного автомата, подсчета очков, звука и LED-команд (`src/modes/<mode>/index.ts`), панель ведущего (`src/components/modes/<mode>/admin-controls.tsx`) и зрительское представление (`src/components/modes/<mode>/presenter-view.tsx`), координируемые через `ModeSelector`, `RoundControlCenter`, `App.tsx` и `ProjectorView`.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - **`ModeSelector`:** Сворачиваемая Bento-сетка выбора из 11 режимов с индивидуальными акцентными цветами. Автоматически сворачивается в компактную плашку при старте раунда и открывает окно подтверждения (`confirmModeChangeTitle`) при попытке сменить режим во время активной игры.
  - **`RoundControlCenter`:** Панель управления с акцентной рамкой над сеткой устройств, монтирующая `AdminControls` только текущего режима (и предупреждение `connectDevicesToStart`, когда `boxes.length === 0 && mode !== OperatingMode.Simple`).
  - **Глобальная пауза (`Space` / кнопка в тулбаре):** Блокирует физические кнопки командой `PAUSE_ALL` и снимает паузу через `RESUME_ALL` (`Space` или `Escape`).
- **Экран проектора для зрителей:** `ProjectorView` рендерит соответствующий `PresenterView`, экран ожидания `awaitingConnections` при `boxes.length === 0` (кроме `GuessMovie` и `GuessPicture`) и полноэкранный размытый оверлей при глобальной паузе.
- **Аппаратная индикация:** Хук активного режима управляет светодиодами и блокировками (`UNLOCK_ALL`, `LOCK_OTHERS`, `SET_COLOR`, `LOCK_ALL`), а `soundEngine` воспроизводит синхронные звуковые сигналы.

## 3. Правила и поведение
- **11 канонических режимов и акцентных палитр:**

| Индекс | `OperatingMode` | Спецификация | Акцентный цвет | Назначение пультов (`Team` / `Solo`) |
| :-: | :--- | :--- | :--- | :--- |
| `0` | `Simple` | [20 Прямая эмуляция](20-mode-direct-emulation.md) | Amber (Янтарный) | `DIRECT_EMULATION` / `DIRECT_EMULATION` |
| `1` | `FirstWin` | [21 Дуэль кнопок](21-mode-buzzer-duel.md) | Green (Зеленый) | `DEDICATED_PER_TEAM` / `SOLO_INDIVIDUAL` |
| `2` | `PressAll` | [22 Нажатие всех](22-mode-all-press.md) | Sky (Голубой) | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `3` | `ColorMatch` | [23 Угадай цвет](23-mode-color-match.md) | Pink (Розовый) | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `4` | `Simon` | [24 Саймон говорит](24-mode-simon-says.md) | Violet (Фиолетовый) | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `5` | `HotPotato` | [25 Горячая картошка](25-mode-hot-potato.md) | Orange (Оранжевый) | `SOLO_INDIVIDUAL` / `SOLO_INDIVIDUAL` |
| `6` | `FastestFinger` | [26 Быстрый палец](26-mode-fastest-finger.md) | Yellow (Желтый) | `DEDICATED_PER_TEAM` / `SOLO_INDIVIDUAL` |
| `7` | `WhackMole` | [27 Удар по кроту](27-mode-whack-a-mole.md) | Emerald (Изумрудный) | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `8` | `Elimination` | [28 Выбывание](28-mode-elimination.md) | Red (Красный) | `DEDICATED_PER_TEAM` / `SOLO_INDIVIDUAL` |
| `9` | `GuessMovie` | [29 Угадай фильм](29-mode-guess-the-movie.md) | Rose (Алый) | `DEDICATED_PER_TEAM` / `DEDICATED_PER_TEAM` |
| `10` | `GuessPicture` | [30 Угадай картинку](30-mode-guess-the-picture.md) | Cyan (Бирюзовый) | `DEDICATED_PER_TEAM` / `DEDICATED_PER_TEAM` |

- **Жизненный цикл монтирования:** В `RoundControlCenter` монтируется `AdminControls` исключительно выбранного режима. При смене режима предыдущий хук размонтируется (очищая таймеры и подписку `serialReceiver.onButtonEvent`), `gameState` сбрасывается в `{}`, а на пульты отправляются цвета ожидания (`Simple`) или цвета привязанных команд (`DedicatedPerTeam`).

## 4. Конфигурация и хранение данных
- **Активный `mode`:** Оперативное состояние React в `useButtonBox`, стартующее со значения `OperatingMode.Simple` (`0`).
- **Хранение настроек режимов:** Параметры раундов хранятся в локальном состоянии хуков; `GuessMovie` и `GuessPicture` сохраняют медиабазы в `localStorage` / `IndexedDB` (см. [10 Настройки и хранение данных](10-settings-and-persistence.md)).

## 5. Техническая архитектура
```mermaid
flowchart TD
  Event["Событие Tauri 'button-event'"] --> BoxHook["useButtonBox()"]
  Event --> ModeHook["use<Mode>Mode() (внутри AdminControls)"]
  ModeHook -->|"serialReceiver.* и soundEngine.*"| HW["LED-подсветка и Web Audio"]
  ModeHook -->|"onGameStateChange(partial)"| App["App.tsx (GameStateSync)"]
  App --> Grid["DeviceGrid (Бейджи и таймеры карточек)"]
  App -->|"useProjectorBroadcaster -> useProjectorReceiver"| Proj["ProjectorApp -> ProjectorView -> <Mode>PresenterView"]
```

## 6. Локализация
- **Префиксы ключей (`src/i18n/`):** `operatingMode`, `availableModes`, `modeSimple`..`modeGuessPicture`, `mode*Desc`, `roundControl`, `startRound`, `resetRound`, `confirmModeChange*`, `connectDevicesToStart`.

## 7. Ограничения и крайние случаи
- **Побочные эффекты в `setState` React 19 и возврат подсветки ([TD-010](../../technical-debt.md)):** Шесть хуков режимов вызывают `serialReceiver` / `soundEngine` внутри апдейтеров `setState`, а переключение между игровыми режимами (кроме `Simple`) не вызывает `serialReceiver.restoreStandby()` автоматически.
- **Глобальная пауза не останавливает JS-таймеры ([TD-010](../../technical-debt.md)):** `toggleMasterPause` блокирует физические пульты (`PAUSE_ALL`) и включает оверлей паузы на проекторе, но клиентские таймеры `setInterval`/`setTimeout` внутри хуков режимов продолжают отсчет.
- **Браузерный превью-режим вне Tauri:** При недоступности `serialReceiver.emulateButtonPress` резервная ветка `catch` в `App.handleEmulateClick` обновляет массив `boxes` напрямую без отправки `button-event` в хуки режимов.

## 8. Чек-лист приемки
- [ ] Выбор любого режима в состоянии покоя мгновенно обновляет `RoundControlCenter`, акцентные рамки и `ProjectorView` без утечек таймеров.
- [ ] Попытка переключить режим при `isGameActive === true` открывает диалог подтверждения перед сбросом `gameState`.
- [ ] Нажатие `Space` (вне полей ввода) переключает глобальную паузу, отправляет `PAUSE_ALL` / `RESUME_ALL` и показывает оверлей на проекторе.
- [ ] Каждый режим изолирует логику (`src/modes/<mode>/index.ts`), `AdminControls` и `PresenterView` по разным модулям.
