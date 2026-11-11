# Режим 1 — Дуэль кнопок

> **Статус:** Реализовано · **Код:** `host-app/src/modes/firstWin/index.ts`, `host-app/src/components/modes/firstWin/` · **Связанные разделы:** [02 Игровая механика](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md)

## 1. Обзор

**Дуэль кнопок** (`OperatingMode.FirstWin = 1`) — классический режим квиз-блокировки в формате «Своей игры» и «Брейн-ринга». Как только ведущий запускает раунд, все **кнопочные пульты** соревнуются за право ответа: первое валидное нажатие захватывает ход, фиксирует время реакции, воспроизводит сигнал бузера и мгновенно блокирует все остальные кнопки аппаратно и программно.

## 2. Пользовательский опыт

- **Консоль оператора (iPad / Mac):** `FirstWinAdminControls` монтируется в карточке **Центра управления раундами** с зелёным акцентом (`border-green-500/30`) и иконкой `Trophy` (`text-green-400`). Отображает кнопку **Начать игру** (`startRound`, неактивна при `boxes.length === 0`) в состоянии `Idle`, пульсирующий зелёный баннер `Ожидание первого нажатия...` (`waitingFirstPress`) в `Active` и кнопку **Сброс раунда** (`resetRound`) в `Checking`. В командном формате `DeviceGrid` также отображает панель `QuickAssignmentToolbar` для привязки пультов 1:1 к командам.
- **Экран проектора:** `FirstWinPresenterView` показывает пульсирующую красную иконку `Target`, плашки участников и заголовок `Ожидание начала раунда...` (`Idle`) или `Активен` (`Active`). При захвате кнопки (`Checking`) на экране появляется медальон `Trophy` в цвете `assignedTeam?.color || winnerBox?.color || "#10b981"`, имя победившей команды/игрока и плашка `Время реакции: 0.00s`.
- **Аппаратная индикация:** Команда `UNLOCK_ALL` открывает все пульты на старте; при первом нажатии `LOCK_OTHERS:<winnerId>` блокирует все остальные пульты, а на хосте звучит `soundEngine.playSfx(SoundEffectType.Buzzer)`.

## 3. Правила и поведение

- **Жизненный цикл FSM:** Строго переходит по цепочке `RoundStatus.Idle` → `RoundStatus.Active` → `RoundStatus.Checking` → `RoundStatus.Idle` (состояние `RoundStatus.Finished` не используется).
- **Секундомер и фиксация задержки:** `startRound()` сохраняет `startTimeRef.current = Date.now()` и запускает `setInterval` с шагом `50 ms`, обновляющий `timers[box.id]` для ненажатых пультов. При первом событии `BoxEventStatus.Pressed` в статусе `RoundStatus.Active` значение `pressTime = Date.now() - startTimeRef.current` фиксируется в `timers[box_id]`, устанавливается `winnerId`, а интервал останавливается при переходе в `RoundStatus.Checking`.
- **Блокировка единственного победителя:** Аппаратная команда `LOCK_OTHERS:<winnerId>` отсекает опоздавшие физические нажатия на **приемнике**, а проверка `prevStatus === RoundStatus.Active` отбрасывает повторные события в ПО и **Тестовом режиме**.
- **Подсчёт очков и привязка:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Team`. Использует `ButtonAssignmentMode.DedicatedPerTeam` (`1 Пульт = 1 Команда`) в формате `Team` и `ButtonAssignmentMode.SoloIndividual` (`Игрок N`) в `Solo`. Автоматическое начисление турнирных очков не производится — устный ответ оценивается ведущим вручную.

```mermaid
stateDiagram-v2
    [*] --> Idle: Выбор режима / resetRound (UNLOCK_ALL)
    Idle --> Active: startRound (UNLOCK_ALL, старт таймера 50 ms)
    Active --> Checking: Первое BoxEventStatus.Pressed (SFX Buzzer + LOCK_OTHERS winnerId)
    Checking --> Checking: Повторные нажатия игнорируются
    Checking --> Idle: resetRound (очистка winnerId и timers, UNLOCK_ALL)
```

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | По умолчанию | Диапазон / Значения | Ключ / Место хранения |
| :--- | :--- | :--- | :--- |
| Формат игры | `GameFormat.Team` (`"team"`) | `solo`, `team` | Управляется `useTeamManager` (`localStorage` сессии) |
| Шаг секундомера | `50 ms` | Константа в коде | Эфемерный стейт React (`timers` в `useFirstWinMode`) |
| Цвет победителя по умолчанию | `"#10b981"` | Цвет команды → Цвет пульта → `#10b981` | Вычисляется в `FirstWinPresenterView` |

## 5. Техническая архитектура

| Слой | Модуль / Путь | Назначение |
| :--- | :--- | :--- |
| Хук режима | `host-app/src/modes/firstWin/index.ts` | FSM `useFirstWinMode` (`Idle` → `Active` → `Checking`), таймер `50 ms`, фиксация `winnerId` |
| UI оператора | `host-app/src/components/modes/firstWin/admin-controls.tsx` | Зелёный `FirstWinAdminControls`, **Начать игру** / **Сброс раунда**, `QuickAssignmentToolbar` |
| UI проектора | `host-app/src/components/modes/firstWin/presenter-view.tsx` | Показ кубка `FirstWinPresenterView`, свечение цвета команды, плашка реакции `0.00s` |
| Конфиг режима | `host-app/src/modes/config.ts` | `MODE_METADATA_CONFIG[OperatingMode.FirstWin]`, `getButtonDisplayLabel` |
| Сервисы и ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `UNLOCK_ALL`, `LOCK_OTHERS:<id>`; `SoundEffectType.Buzzer` |

- **Синхронизация проектора (`GameStateSync`):** Передаёт `{ roundStatus, winnerId, timers }` при каждом изменении состояния или тике `50 ms`.
- **Защита навигации:** Передаёт `isRoundActive = true` в состояниях `Active` и `Checking`, запрашивая подтверждение перед сменой режима.

## 6. Локализация

| Ключ (`useI18n.ts`) | Английский (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeFirstWin` | Buzzer Duel | Дуэль кнопок |
| `modeFirstWinDesc` | First press locks out all other buttons. | Первое нажатие блокирует все остальные пульты. |
| `waitingFirstPress` | Waiting for first button press... | Ожидание первого нажатия... |
| `winnerLabel` / `reactionTime` | Winner / Reaction Time | Победитель / Время реакции |
| `startRound` / `resetRound` | Start Game / Reset Round | Начать игру / Сброс раунда |

## 7. Ограничения и граничные случаи

- **Побочные эффекты в апдейтере React 19 ([TD-010](../../technical-debt.md)):** `useFirstWinMode` вызывает `soundEngine.playSfx`, `setWinnerId`, `setTimers` и `serialReceiver.lockOthers` прямо внутри колбэка `setRoundStatus`.
- **Заблокированные пульты горят сплошным красным ([TD-001](../../technical-debt.md)):** Команда `LOCK_OTHERS:<id>` отправляет `cmd = 2` (`LOCK`) проигравшим пультам, окрашивая их кольца WS2812 в красный `(255,0,0)` вместо приглушения или сохранения цвета команды; на пульт победителя не отправляется `HIGHLIGHT_WINNER`.
- **Неограниченная эмуляция клавиш на ПК ([TD-003](../../technical-debt.md)):** На macOS/Windows/Linux нажатие кнопки параллельно эмулирует клавишу ОС через `enigo`.
- **Нюансы UI и таймингов:** `FirstWinAdminControls` не выводит имя победителя внутри **Центра управления раундами** в состоянии `Checking`; `FirstWinPresenterView` форматирует время в секундах (`0.00s`) и скрывает плашку реакции при `timers[winnerBox.id] === 0`; отключённые (`isOffline`) пульты продолжают обновлять `timers` во время `Active`.

## 8. Чек-лист приёмки

- [ ] Кнопка **Начать игру** заблокирована при `0` пультов и отправляет `UNLOCK_ALL` при запуске с `>= 1` пультом.
- [ ] Нажатие пульта в фазе `Active` воспроизводит `SoundEffectType.Buzzer`, переводит раунд в `RoundStatus.Checking` и отправляет `LOCK_OTHERS:<winnerId>`.
- [ ] Нажатие любого другого пульта в фазе `Checking` не перезаписывает `winnerId` и время реакции.
- [ ] **Экран проектора** отображает название команды-победителя (в формате `Team`) или `Игрок N` (в формате `Solo`) с временем реакции в формате `0.00s`.
- [ ] Нажатие **Сброс раунда** очищает `winnerId` и `timers`, возвращает `RoundStatus.Idle` и отправляет `UNLOCK_ALL`.
