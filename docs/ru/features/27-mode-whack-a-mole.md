# Режим 7: Удар по кроту (Whack-a-Mole)

> **Статус:** Реализовано · **Код:** `host-app/src/modes/whackMole/index.ts`, `host-app/src/components/modes/whackMole/` · **Связанные разделы:** [02 Игровые механики](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор

**Удар по кроту** (`OperatingMode.WhackMole = 7`) — динамичный аркадный режим на скорость реакции и перемещение, в котором подсветка всех беспроводных пультов гаснет (`RGB(0, 0, 0)`), а случайные одиночные кнопки по очереди загораются ярким оранжевым цветом (`RGB(255, 100, 0)`). Участники или сменяющие друг друга команды стремятся выбить `moleScoreLimit` целей до истечения таймера сессии `moleTimeLimit`.

## 2. Пользовательский опыт

- **Консоль ведущего (iPad / Mac):** Панель `WhackMoleAdminControls` с изумрудным акцентом предоставляет три регулятора `Stepper` (`Лимит очков`, `Лимит времени`, `Длительность крота`), счетчики `Счёт`, `Промахи` и `Осталось времени`, индикатор активной цели и интеграцию с `TeamTurnBanner` в командном формате `GameFormat.Team`.
- **Экран проектора:** `WhackMolePresenterView` отображает аркадный HUD с обратным отсчетом секунд, прогрессом очков до `moleScoreLimit`, числом промахов, плашкой активного пульта (`КРОТ ЗДЕСЬ!`) и финальным экраном победы или таймаута.
- **Аппаратная индикация:** В начале раунда все пульты разблокированы и погашены (`RGB(0, 0, 0)`). Активный «крот» загорается оранжевым (`RGB(255, 100, 0)`). Попадание запускает `SoundEffectType.Correct` и зеленую вспышку (`RGB(0, 255, 0)`) на `300 мс` с последующим гашением; достижение лимита очков воспроизводит `SoundEffectType.RoundWin`.

## 3. Правила и логика работы

- **Модель распределения кнопок:** Поддерживает `GameFormat.Solo` (`ButtonAssignmentMode.SoloIndividual`, по умолчанию) и `GameFormat.Team` (`ButtonAssignmentMode.SharedTeamRotation`).
- **Цикл появления, попадания и побега крота (`RoundStatus`):**
  1. **Старт сессии (`Idle` → `Active`):** `startWhackMole()` обнуляет `moleScore` и `moleMisses`, задает `moleTimeRemaining = moleTimeLimit`, гасит все пульты (`SET_COLOR:<id>:0,0,0` + `UNLOCK:<id>`), запускает секундный интервал `1000 мс` (если `moleTimeLimit > 0`) и вызывает `scheduleNextMole()`.
  2. **Пауза между кротами:** `scheduleNextMole()` выдерживает случайную задержку `500 + Math.random() * 4500` мс (`0.5–5.0 с`) перед вызовом `spawnMole()`.
  3. **Появление крота:** `spawnMole()` случайно выбирает незаблокированный пульт (`!b.isLocked`), записывает `moleBoxId`, зажигает его оранжевым (`RGB(255, 100, 0)`) и взводит таймер побега на `moleInterval * 1000` мс.
  4. **Попадание (`payload.box_id === moleBoxId`):** Отменяет таймер побега, увеличивает `moleScore` на `+1`, очищает `moleBoxId`, проигрывает `SoundEffectType.Correct` и зажигает `RGB(0, 255, 0)` на `300 мс` с возвратом в `RGB(0, 0, 0)`. При достижении `moleScoreLimit` таймеры очищаются, звучит `SoundEffectType.RoundWin` и раунд завершается (`RoundStatus.Finished` + `RoundResult.Success`), иначе вызывается `scheduleNextMole()`.
  5. **Побег крота:** Если за `moleInterval` секунд нажатия не было, `moleMisses` увеличивается на `+1`, пульт гаснет (`RGB(0, 0, 0)`) и запускается `scheduleNextMole()`.
  6. **Нажатие темных кнопок:** Нажатие любого пульта, кроме `moleBoxId`, полностью игнорируется без штрафа и без начисления промаха.

## 4. Конфигурация и хранение данных

| Параметр | Идентификатор | По умолч. | Диапазон / Шаг | Хранение |
| :--- | :--- | :---: | :---: | :--- |
| Лимит очков | `moleScoreLimit` | `10` | `1` – `50` (шаг `1`) | Эфемерный стейт React |
| Лимит времени | `moleTimeLimit` | `60 с` | `5 с` – `300 с` (шаг `5 с`) | Эфемерный стейт React |
| Длительность крота | `moleInterval` | `2.0 с` | `0.5 с` – `5.0 с` (шаг `0.5 с`) | Эфемерный стейт React |
| Задержка появления | `scheduleNextMole` | Случайно | `0.5 с` – `5.0 с` | Константа в коде |
| Авто-смена хода | `TeamTurnBanner` | `false` | `boolean` | `localStorage` (`quest_hub_auto_advance_turns`) |

## 5. Техническая архитектура

- **Ключевые модули и компоненты:** `useWhackMoleMode` (`host-app/src/modes/whackMole/index.ts`), `MODE_CONFIGS[OperatingMode.WhackMole]` (`host-app/src/modes/config.ts`), `WhackMoleAdminControls` (`admin-controls.tsx`) и `WhackMolePresenterView` (`presenter-view.tsx`).
- **Синхронизация проектора (`useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`)):** Передает на экран зрителей `roundStatus`, `roundResult`, `moleBoxId`, `moleScore`, `moleMisses`, `moleScoreLimit`, `moleTimeLimit`, `moleInterval` и `moleTimeRemaining`.
- **Tauri IPC и события:** Принимает события `button-event` (`BoxEventStatus.Pressed`) через `serialReceiver.onButtonEvent` и отправляет команды подсветки через `send_serial_cmd` / `send_ble_cmd`.
- **Используемые Serial-команды:** `SET_COLOR:<id>:0,0,0`, `SET_COLOR:<id>:255,100,0`, `SET_COLOR:<id>:0,255,0`, `UNLOCK:<id>`, `UNLOCK_ALL`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> WaitingSpawn: startWhackMole() [Все пульты RGB 0,0,0 + UNLOCK]
    WaitingSpawn --> MoleLit: Задержка 0.5–5.0 с [Цель RGB 255,100,0]
    MoleLit --> WaitingSpawn: Попадание (< moleScoreLimit) [+1 очко, 300 мс зеленый]
    MoleLit --> WaitingSpawn: Побег через moleInterval [+1 промах, RGB 0,0,0]
    MoleLit --> Finished: Попадание (>= moleScoreLimit) [RoundResult.Success]
    WaitingSpawn --> Finished: moleTimeRemaining == 0
    MoleLit --> Finished: moleTimeRemaining == 0
    Finished --> Idle: resetRound() [Возврат палитры + UNLOCK_ALL]
```

## 6. Локализация

Ключи определены в `host-app/src/i18n/` с префиксами `modeWhackMole*` и `mole*`:

| Ключ | English (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeWhackMole` | `Whack-a-Mole` | `Удар по кроту` |
| `moleScoreLimitLabel` | `Score Limit` | `Лимит очков` |
| `moleTimeLimitLabel` | `Time Limit (s)` | `Лимит времени (с)` |
| `moleIntervalLabel` | `Mole Duration (s)` | `Длительность крота (с)` |
| `moleTargetBadge` | `ACTIVE MOLE! 🎯` | `КРОТ ЗДЕСЬ! 🎯` |
| `moleScoreLabel` / `moleMissLabel` | `Score` / `Misses` | `Счёт` / `Промахи` |
| `moleTimeLabel` | `Time Left` | `Осталось времени` |
| `awaitingNextMole` | `Awaiting Next Mole...` | `Ожидание следующего крота...` |

## 7. Ограничения и граничные случаи

- **Батчинг `reachedLimit` в React 19 (`TD-010`):** Флаг `reachedLimit` мутируется внутри колбэка `setMoleScore`; из-за автоматического батчинга React 19 внешний обработчик считывает `false` до выполнения апдейтера, поэтому раунд не завершается мгновенно на `moleScoreLimit`.
- **Выбор офлайн-пультов и гашение по таймеру:** `spawnMole()` фильтрует только `!b.isLocked` без проверки `!b.isOffline`, а истечение `moleTimeRemaining` (`prev <= 1`) не отправляет `RGB(0, 0, 0)` горящему кроту и не хранит `300 мс` таймер зеленой вспышки в `ref`.
- **Несовместимые комбинации лимитов:** При коротком `moleTimeLimit` (например, `5 с`) и высоком `moleScoreLimit` достичь цели математически невозможно из-за паузы спавна `0.5–5.0 с`.

## 8. Чек-лист приемки

- [ ] Старт раунда гасит и разблокирует все пульты (`0, 0, 0`), зажигая одного оранжевого (`255, 100, 0`) крота через `0.5–5.0 с`.
- [ ] Нажатие активного крота за время `moleInterval` начисляет `+1` к `moleScore`, проигрывает `Correct` и дает зеленую вспышку (`0, 255, 0`) на `300 мс`.
- [ ] Пропуск крота по истечении `moleInterval` увеличивает `moleMisses`, гасит кнопку и планирует новый спавн; нажатия по погашенным пультам не штрафуются.
- [ ] Истечение `moleTimeRemaining` переводит раунд в `RoundStatus.Finished`, а `Сброс раунда` возвращает командные цвета.
