# Режим 8: Выбывание (Elimination)

> **Статус:** Реализовано · **Код:** `host-app/src/modes/elimination/index.ts`, `host-app/src/components/modes/elimination/` · **Связанные разделы:** [02 Игровые механики](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md)

## 1. Обзор

**Выбывание** (`OperatingMode.Elimination = 8`) — турнир на выживание в формате «Королевской битвы» из `N - 1` раундов на скорость реакции. Все оставшиеся участники ждут на взведенном **Красном** сигнале (`1.5–5.0 с`) и нажимают кнопку после **Зеленого сигнала («ГО!»)**. Когда нажали все выжившие (или получили штраф `999999 мс` за фальстарт), самый медленный участник выбывает и блокируется красным цветом, пока не останется единственный чемпион (`elimWinnerId`).

## 2. Пользовательский опыт

- **Консоль ведущего (iPad / Mac):** Панель `EliminationAdminControls` с красным акцентом показывает номер раунда (`elimRound`), счетчики активных и выбывших пультов, порядок нажатий (`elimPressTimestamps`), кнопки принудительного отсева `Устранить медленнейшего` (`elimEvaluate`), `Следующий раунд` (`elimStartNextRound`), исключения пульта (`excludeBoxFromRound`) и `Сброс раунда`.
- **Экран проектора:** `EliminationPresenterView` выводит красный экран `«Приготовьтесь...»`, заливает экран зеленой вспышкой `«ГО!»`, в каждом раунде отображает сплит-таймы с бейджами `«САМЫЙ МЕДЛЕННЫЙ!»` / `«ВЫБЫЛ»` и чествует победителя плашкой `«Последний оставшийся!»`.
- **Аппаратная индикация:** Выбывшие и исключенные пульты заблокированы с красным свечением (`LOCK:<id>` + `RGB(255, 0, 0)`). Выжившие начинают раунд разблокированными на красном (`RGB(255, 0, 0)`), переключаются на зеленый (`RGB(0, 255, 0)`) при `ГО!`, индивидуально блокируются по мере нажатий, а проигравший пульт запирается красным под `SoundEffectType.Incorrect`. Пульт чемпиона разблокируется зеленым (`RGB(0, 255, 0)`) под фанфару `SoundEffectType.RoundWin`.

## 3. Правила и логика работы

- **Модель распределения кнопок:** Поддерживает `GameFormat.Solo` (`ButtonAssignmentMode.SoloIndividual`) и `GameFormat.Team` (`ButtonAssignmentMode.DedicatedPerTeam`, по умолчанию). Для старта требуется `>= 2` активных онлайн-пультов (`!b.isOffline && !excludedBoxIds.includes(b.id)`).
- **Жизненный цикл турнира (`FastestFingerPhase` и `RoundStatus`):**
  1. `Idle` → `Waiting` (`elimStartNextRound`): Увеличивает `elimRound`, переводит выбывшие/исключенные пульты в `LOCK` + красный (`255, 0, 0`), а выживших — в красный (`255, 0, 0`) + `UNLOCK`, взводя случайный таймер `1500 + Math.random() * 3500` мс (`1.5–5.0 с`).
  2. **Штраф за фальстарт (`Waiting`):** Нажатие до `ГО!` записывает `stoppedTimersRef[box_id] = 999999` мс и отправляет `LOCK:<id>`. Если фальстарт допустили все выжившие, итог раунда подводится мгновенно без ожидания `ГО!`.
  3. `Active`: Запускает тикер `timers` с шагом `30 мс` и зажигает выжившие пульты зеленым (`0, 255, 0`). Каждое нажатие `PRESSED` проигрывает `SoundEffectType.Buzzer`, фиксирует `Date.now() - elimGoStartRef` и блокирует пульт (`LOCK:<id>`).
  4. **Отсев самого медленного (`evaluateSlowestAndEliminate`):** Когда все активные онлайн-пульты зафиксировали время (или ведущий нажал `Устранить медленнейшего`, где ненажавшие получают `999999 мс`), записи сортируются по убыванию `ms`. Пульт с худшим временем (`pressEntries[0].id`) добавляется в `elimEliminatedIds` и запирается красным.
  5. **Проверка чемпиона:** Если `remainingActive.length === 1`, назначается `elimWinnerId`, звучит `SoundEffectType.RoundWin`, а пульт победителя разблокируется зеленым (`0, 255, 0`). Иначе ведущий нажимает `Следующий раунд`.

## 4. Конфигурация и хранение данных

| Параметр | Идентификатор | По умолч. | Диапазон / Значение | Хранение |
| :--- | :--- | :---: | :---: | :--- |
| Минимум активных пультов | `activeBoxes.length` | `>= 2` | `2` – `10` пультов | Динамическая проверка |
| Случайная задержка ГО | `delay` (`elimStartNextRound`) | Случайно | `1500 мс` – `5000 мс` | Константа в коде |
| Штраф фальстарта | `penaltyMs` | `999999 мс` | Маркерное время | Эфемерный ref |
| Исключенные пульты | `excludedBoxIds` | `[]` | Массив ID пультов | Эфемерный стейт React |

## 5. Техническая архитектура

- **Ключевые модули и компоненты:** `useEliminationMode` (`host-app/src/modes/elimination/index.ts`), `MODE_CONFIGS[OperatingMode.Elimination]` (`host-app/src/modes/config.ts`), `EliminationAdminControls` (`admin-controls.tsx`) и `EliminationPresenterView` (`presenter-view.tsx`).
- **Синхронизация проектора (`useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`)):** Передает в `ProjectorView` поля `roundStatus`, `ffPhase`, `elimRound`, `elimPressTimestamps`, `elimEliminatedIds`, `elimWinnerId` и `timers`.
- **Tauri IPC и события:** Подписывается на `button-event` (`BoxEventStatus.Pressed`) через `serialReceiver.onButtonEvent` и управляет блокировками/цветом пультов через `send_serial_cmd` / `send_ble_cmd`.
- **Используемые Serial-команды:** `SET_COLOR:<id>:255,0,0`, `SET_COLOR:<id>:0,255,0`, `LOCK:<id>`, `UNLOCK:<id>`, `UNLOCK_ALL`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Waiting: startRound() [>= 2 активных пультов, Красный 255,0,0 + UNLOCK]
    Waiting --> Finished: Фальстарт всех выживших (999999 мс) -> evaluateSlowest
    Waiting --> Active: Таймер 1.5–5.0 с [Выжившие Зеленый 0,255,0 + тикер 30 мс]
    Active --> Finished: Все выжившие нажали (или elimEvaluate) -> отсев худшего
    Finished --> Waiting: elimStartNextRound() (remainingActive > 1)
    Finished --> Champion: remainingActive == 1 [elimWinnerId + Зеленый 0,255,0]
    Champion --> Idle: resetRound()
```

## 6. Локализация

Ключи определены в `host-app/src/i18n/` с префиксами `modeElimination*`, `elim*` и `projector*`:

| Ключ | English (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeElimination` | `Elimination` | `Выбывание` |
| `elimEvaluateBtn` | `Eliminate Slowest` | `Устранить медленнейшего` |
| `elimWinnerLabel` | `Last Standing!` | `Последний оставшийся!` |
| `projectorSlowest` | `SLOWEST!` | `САМЫЙ МЕДЛЕННЫЙ!` |
| `projectorEliminated` | `ELIMINATED` | `ВЫБЫЛ` |
| `elimNextRoundBtn` | `Next Round` | `Следующий раунд` |
| `elimWaitingPress` | `Waiting for all players to press...` | `Ожидаем нажатия всех игроков...` |
| `pressedThisRound` / `eliminatedTotal` | `Pressed This Round` / `Eliminated Total` | `Нажали в раунде` / `Всего выбыло` |
| `excludeFromRound` | `Exclude from Round` | `Исключить из раунда` |

## 7. Ограничения и граничные случаи

- **Инверсия звукового сигнала фальстарта (`TD-010`):** `elimStartNextRound` ошибочно проигрывает `SoundEffectType.FalseStart` в момент включения зеленого сигнала `ГО!`, тогда как реальный фальстарт во время `Waiting` проходит без звука.
- **Одновременный фальстарт нескольких игроков:** Поскольку `evaluateSlowestAndEliminate` исключает только `pressEntries[0].id`, при фальстарте (`999999 мс`) двух и более участников выбывает лишь первый по порядку массива, а остальные проходят в следующий раунд.
- **Отсутствующий ключ перевода и синхронизация исключений (`TD-013`, `TD-010`):** `EliminationAdminControls` обращается к отсутствующему ключу `t("buttons")`, не передает `excludedBoxIds` на проектор, а оверлей `ГО!` (`z-[100]`) перекрывает Мастер-паузу (`z-50`).

## 8. Чек-лист приемки

- [ ] При `< 2` активных онлайн-пультов раунд на выбывание не запускается; при `>= 2` выжившие пульты загораются красным (`255, 0, 0`) в разблокированном режиме и зеленеют (`0, 255, 0`) через `1.5–5.0 с`.
- [ ] Нажатие на фазе `Waiting` блокирует пульт и назначает штрафное время `999999 мс`.
- [ ] После нажатия всех выживших участник с максимальным временем добавляется в `elimEliminatedIds`, блокируется красным (`255, 0, 0`) и не участвует в следующих раундах.
- [ ] Когда остается ровно `1` активный участник, объявляется `elimWinnerId`, звучит `RoundWin`, а его пульт загорается зеленым (`0, 255, 0`).
