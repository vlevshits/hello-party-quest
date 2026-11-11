# Режим 2 — Нажатие всех

> **Статус:** Реализовано · **Код:** `host-app/src/modes/pressAll/index.ts`, `host-app/src/components/modes/pressAll/` · **Связанные разделы:** [02 Игровая механика](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md)

## 1. Обзор

**Нажатие всех** (`OperatingMode.PressAll = 2`) — кооперативный режим синхронизации и проверки готовности, в котором для завершения раунда необходимо один раз нажать каждый активный **кнопочный пульт**. Каждый нажатый пульт индивидуально блокируется с фиксацией своего сплит-времени, а ведущий может исключать отсутствующие или неисправные пульты прямо по ходу раунда без сброса прогресса команды.

## 2. Пользовательский опыт

- **Консоль оператора (iPad / Mac):** `PressAllAdminControls` отображается в **Центре управления раундами** с небесно-голубым акцентом (`border-sky-500/30`) и иконкой `CheckSquare` (`text-sky-400`). В фазе `Active` выводится пульсирующий счётчик `Ожидание нажатия всех кнопок... (M/N)` и плашки пультов `#id` с кнопкой `UserX` (**Исключить из раунда**) для ещё не нажатых устройств. В командном формате `DeviceGrid` монтирует `TeamTurnBanner` для модели **Общее поле (Эстафета)**.
- **Экран проектора:** `PressAllPresenterView` показывает бейдж `Прогресс: M / N` и сетку на 1/2/3 колонки со статусами `ОЖИДАНИЕ...` или `НАЖАТО` и живыми сплит-таймерами `0.00s`. Когда все активные пульты нажаты (`RoundStatus.AllPressed`), появляется изумрудная эмблема `CheckCircle2` (`Все нажали` / `УСПЕХ`) с итоговым временем каждого пульта.
- **Аппаратная индикация:** На старте `UNLOCK_ALL` разблокирует все пульты; каждое нажатие отправляет `LOCK:<box_id>` и проигрывает `SoundEffectType.Buzzer`, а финальное завершающее нажатие воспроизводит фанфару `SoundEffectType.RoundWin`.

## 3. Правила и поведение

- **Жизненный цикл FSM:** Переходит по состояниям `RoundStatus.Idle` → `RoundStatus.Active` → `RoundStatus.AllPressed` → `RoundStatus.Idle`.
- **Индивидуальная блокировка и сплит-таймеры:** `startRound()` очищает `pressedBoxesRef` и `excludedBoxIds`, отправляет `UNLOCK_ALL` и запускает `setInterval` (`50 ms`), обновляющий `timers[b.id]` для ненажатых пультов. Каждое событие `BoxEventStatus.Pressed` в фазе `Active` фиксирует `timers[box_id]`, добавляет `box_id` в `pressedBoxesRef` и отправляет `LOCK:<box_id>`.
- **Условие завершения:** После нажатия вычисляется список `remainingUnpressed` по фильтру `b.id !== payload.box_id && !b.isOffline && !excludedBoxIdsRef.has(b.id) && !b.isLocked && !pressedBoxesRef.has(b.id)`. При `remainingUnpressed.length === 0` статус переключается в `RoundStatus.AllPressed`.
- **Исключение и обрыв связи в ходе раунда:** Вызов `excludeBoxFromRound(boxId)` (или переход пульта в `isOffline`) повторно проверяет оставшиеся активные пульты; если `pressedBoxesRef.size > 0` и активных ненажатых пультов больше нет, раунд автоматически завершается с `SoundEffectType.RoundWin`.
- **Привязка и очередь команд:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`. Использует `SoloIndividual` в `Solo` и `SharedTeamRotation` (`Кнопка #N`) в `Team`, где `TeamTurnBanner` опционально переключает ход следующей команде через `3 s` после `AllPressed`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Выбор режима / resetRound (UNLOCK_ALL)
    Idle --> Active: startRound (очистка исключений, UNLOCK_ALL, таймер 50 ms)
    Active --> Active: Нажатие при remaining > 0 (LOCK boxId + SFX Buzzer)
    Active --> Active: excludeBoxFromRound (remaining > 0 или pressed == 0)
    Active --> AllPressed: Нажат или исключён/отключён последний пульт (SFX RoundWin)
    AllPressed --> Idle: resetRound (UNLOCK_ALL)
```

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | По умолчанию | Диапазон / Значения | Ключ / Место хранения |
| :--- | :--- | :--- | :--- |
| Формат игры | `GameFormat.Solo` (`"solo"`) | `solo`, `team` | Управляется `useTeamManager` (`localStorage` сессии) |
| Авто-смена очереди команд | `false` | `true`, `false` (отсчёт `3 s`) | `localStorage["quest_hub_auto_advance_turns"]` |
| Исключённые пульты (`excludedBoxIds`) | `[]` | ID пультов, исключённых в текущем раунде | Эфемерный стейт React (очищается в `startRound` / `resetRound`) |

## 5. Техническая архитектура

| Слой | Модуль / Путь | Назначение |
| :--- | :--- | :--- |
| Хук режима | `host-app/src/modes/pressAll/index.ts` | FSM `usePressAllMode` (`Idle` → `Active` → `AllPressed`), сплит-таймеры `50 ms`, `excludeBoxFromRound` |
| UI оператора | `host-app/src/components/modes/pressAll/admin-controls.tsx` | Голубой `PressAllAdminControls`, счётчик `(M/N)`, плашки `#id` с исключением `UserX` |
| UI проектора | `host-app/src/components/modes/pressAll/presenter-view.tsx` | Шапка прогресса `PressAllPresenterView`, сплит-карточки пультов, экран завершения `AllPressed` |
| Очередь команд | `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | Очередь `SharedTeamRotation` с опциональной автосменой через `3 s` при `RoundStatus.AllPressed` |
| Сервисы и ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `UNLOCK_ALL`, `LOCK:<id>`; SFX `Buzzer` и `RoundWin` |

- **Синхронизация проектора (`GameStateSync`):** Передаёт `{ roundStatus, timers, excludedBoxIds }` при обновлении состояния и таймеров.
- **Защита навигации:** Передаёт `isRoundActive = true` при `roundStatus === RoundStatus.Active`.

## 6. Локализация

| Ключ (`useI18n.ts`) | Английский (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modePressAll` | All-Press Challenge | Нажатие всех |
| `modePressAllDesc` | Each button must press once to lock. Reset when all finish. | Каждый пульт нажимается один раз и блокируется. |
| `waitingAllPresses` | Waiting for all buttons to press... | Ожидание нажатия всех кнопок... |
| `excludeFromRound` | Exclude from Round | Исключить из раунда |
| `statusAllPressed` / `progress` | All Pressed / Progress | Все нажали / Прогресс |

## 7. Ограничения и граничные случаи

- **Отсутствующий ключ `t("buttons")` ([TD-013](../../technical-debt.md)):** `PressAllAdminControls` вызывает `t("buttons")`, которого нет в `useI18n.ts`, из-за чего в английском и русском интерфейсе выводится сырая строка `"buttons:"`.
- **Побочные эффекты в апдейтере стейта ([TD-010](../../technical-debt.md)):** `usePressAllMode` вызывает `setTimers`, `serialReceiver.lockBox` и `soundEngine.playSfx` внутри колбэка `setRoundStatus`.
- **Прогресс проектора в Тестовом режиме и при исключениях:** `PressAllPresenterView` определяет нажатые пульты через `b.isLocked || b.lastEvent === "SUCCESS"`. В автономном **Тестовом режиме** `b.isLocked` остаётся `false`, а `lastEvent` равен `"PRESSED"`, поэтому счётчик проектора показывает `0 / N` вплоть до `AllPressed`. Кроме того, `PressAllPresenterView` не вычитает `excludedBoxIds` из `totalPlayers`.
- **Исключение без аппаратного `LOCK` и красные светодиоды ([TD-001](../../technical-debt.md), [TD-003](../../technical-debt.md)):** `excludeBoxFromRound` не отправляет `LOCK:<id>` и не фильтрует `excludedBoxIdsRef` при входящем нажатии; заблокированные пульты светятся сплошным красным `(255,0,0)` (`TD-001`), а нажатия на ПК вызывают хоткеи `enigo` (`TD-003`).

## 8. Чек-лист приёмки

- [ ] Нажатие промежуточных пультов в фазе `Active` воспроизводит `SoundEffectType.Buzzer`, фиксирует сплит-таймер пульта и отправляет `LOCK:<id>`.
- [ ] Нажатие последнего оставшегося активного пульта проигрывает `SoundEffectType.RoundWin` и переводит раунд в `RoundStatus.AllPressed`.
- [ ] Исключение последнего ненажатого пульта кнопкой `UserX` (после хотя бы `1` нажатого пульта) мгновенно завершает раунд (`AllPressed`).
- [ ] Исключение всех пультов до первого нажатия оставляет раунд в состоянии `RoundStatus.Active` (защита `pressedBoxesRef.size === 0`).
- [ ] Запуск или сброс раунда очищает список `excludedBoxIds` и разблокирует все пульты (`UNLOCK_ALL`).
