# Режим 6: Быстрый палец (Fastest Finger)

> **Статус:** Реализовано · **Код:** `host-app/src/modes/fastestFinger/index.ts`, `host-app/src/components/modes/fastestFinger/` · **Связанные разделы:** [02 Игровые механики](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор

**Быстрый палец** (`OperatingMode.FastestFinger = 6`) — многораундовый чемпионат на чистую скорость реакции со строгим контролем фальстартов. Игроки или команды ждут на взведенном **Красном** сигнале случайное время (`1.5–5.0 с`); преждевременное нажатие приводит к мгновенной дисквалификации в текущем раунде, а первое нажатие после **Зеленого сигнала («ГО!»)** приносит `+1` победу в раунде. Остальные допущенные пульты остаются разблокированными после нажатия лидера, чтобы каждый участник зафиксировал персональный миллисекундный сплит.

## 2. Пользовательский опыт

- **Консоль ведущего (iPad / Mac):** Панель `FastestFingerAdminControls` с желтым акцентом в `RoundControlCenter` содержит `Stepper` для `roundsLimit` (`1–50`, по умолчанию `5`), кнопки старта, перехода к следующему раунду, пропуска и сброса, индикаторы фальстартов, живые сплит-таймеры в мс и таблицу зачета (`Побед` + `Лучшая реакция`).
- **Экран проектора:** `FastestFingerPresenterView` выводит контрастный красный экран ожидания `«Приготовьтесь...»`, при старте заливает экран изумрудным оверлеем `«ГО!»`, а затем показывает сплиты раунда и итоговый пьедестал при `currentRound >= roundsLimit`.
- **Аппаратная индикация:** Кольца WS2812 светятся красным (`RGB(255, 0, 0)`) в разблокированном состоянии на фазе `Waiting`, переключаются на зеленый (`RGB(0, 255, 0)`) по сигналу `ГО!` и индивидуально блокируются (`LOCK:<id>`) при фальстарте или зачетном нажатии. Web Audio воспроизводит `SoundEffectType.FalseStart` при фальстарте, `SoundEffectType.Buzzer` для победителя и `SoundEffectType.RoundWin` после нажатия всех допущенных кнопок или завершения матча.

## 3. Правила и логика работы

- **Модель распределения кнопок:** Поддерживает `GameFormat.Solo` (`ButtonAssignmentMode.SoloIndividual`) и `GameFormat.Team` (`ButtonAssignmentMode.DedicatedPerTeam`, по умолчанию).
- **Жизненный цикл фаз (`FastestFingerPhase` и `RoundStatus`):**
  1. `Idle`: Матч не запущен; активна фоновая палитра ожидания.
  2. `Waiting`: `runRound(roundNum)` выставляет на все пульты `RGB(255, 0, 0)` и **разблокирует** их (`UNLOCK:<id>`), планируя сигнал старта через `delay = 1500 + Math.random() * 3500` мс (`1.5–5.0 с`). Любое событие `PRESSED` добавляет `box_id` в `ffDisqualified` на текущий раунд, проигрывает `SoundEffectType.FalseStart` и отправляет `LOCK:<id>`.
  3. `Active`: Фиксирует `ffGoStartRef = Date.now()`, включает зеленый свет (`RGB(0, 255, 0)`) на недисквалифицированных пультах и запускает `setInterval` с шагом `30 мс` для обновления `timers[boxId]`.
  4. `Finished`: Первое валидное нажатие задает `winnerId`, сохраняет `ffReactionMs = Date.now() - ffGoStartRef`, начисляет `+1` в `scores[box_id]`, обновляет `bestReactions[box_id]`, блокирует `box_id` и переводит статус в `RoundStatus.Finished`. Оставшиеся пульты могут нажать один раз для записи сплита в `stoppedTimersRef[box_id]` и рекорда в `bestReactions[box_id]`. Когда нажали все допущенные пульты, таймер `30 мс` останавливается, звучит `SoundEffectType.RoundWin` и уходит `LOCK_ALL`.
- **Тай-брейк в таблице:** Сортировка по убыванию побед `scores[id]`, а при равенстве — по возрастанию лучшего времени `bestReactions[id]` (мс).

## 4. Конфигурация и хранение данных

| Параметр | Идентификатор | По умолч. | Диапазон / Опции | Хранение |
| :--- | :--- | :---: | :---: | :--- |
| Лимит раундов | `roundsLimit` | `5` | `1` – `50` (шаг `1`) | Эфемерный стейт React |
| Случайная задержка ГО | `delay` (`runRound`) | Случайно | `1500 мс` – `5000 мс` | Константа в коде |
| Шаг сплит-таймера | `tickerIntervalRef` | `30 мс` | Фиксированный интервал | Эфемерный ref |

Цвета ожидания восстанавливаются из `ButtonBox.color` командами `SET_COLOR` + `UNLOCK_ALL` при вызове `resetRound()`.

## 5. Техническая архитектура

- **Ключевые модули и компоненты:** `useFastestFingerMode` (`host-app/src/modes/fastestFinger/index.ts`), `MODE_CONFIGS[OperatingMode.FastestFinger]` (`host-app/src/modes/config.ts`), `FastestFingerAdminControls` (`admin-controls.tsx`) и `FastestFingerPresenterView` (`presenter-view.tsx`).
- **Синхронизация проектора (`useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`)):** Передает `roundStatus`, `ffPhase`, `winnerId`, `ffReactionMs`, `ffDisqualified`, `timers`, `scores`, `bestReactions`, `currentRound` и `roundsLimit` через `BroadcastChannel` (macOS) или `ExternalDisplayManager` (`WKScriptMessageHandler` на iPadOS).
- **Tauri IPC и события:** Подписывается на `button-event` (`BoxEventStatus.Pressed`) через `serialReceiver.onButtonEvent` и отправляет команды через `send_serial_cmd` / `send_ble_cmd`.
- **Используемые Serial-команды:** `SET_COLOR:<id>:255,0,0`, `SET_COLOR:<id>:0,255,0`, `UNLOCK:<id>`, `LOCK:<id>`, `LOCK_ALL`, `UNLOCK_ALL`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Waiting: startRound() / nextRound() [Красный 255,0,0 + UNLOCK]
    Waiting --> Waiting: Раннее PRESSED -> ffDisqualified + LOCK:<id>
    Waiting --> Active: Таймер 1.5–5.0 с [Зеленый 0,255,0 + тикер 30 мс]
    Active --> Finished: Первое валидное PRESSED -> winnerId (+1 победа) + LOCK:<id>
    Finished --> Finished: Остальные PRESSED -> запись сплита + LOCK:<id>
    Finished --> Waiting: nextRound() (currentRound < roundsLimit)
    Finished --> Idle: resetRound() [Возврат палитры + UNLOCK_ALL]
```

## 6. Локализация

Ключи определены в `host-app/src/i18n/` с префиксами `modeFastestFinger*` и `ff*`:

| Ключ | English (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeFastestFinger` | `Fastest Finger` | `Быстрый палец` |
| `ffGetReady` / `ffGo` | `Get Ready...` / `GO!` | `Приготовьтесь...` / `ГО!` |
| `ffWinnerLabel` | `First Finger!` | `Быстрый палец!` |
| `ffBestReaction` | `Best Reaction` | `Лучшая реакция` |
| `ffMatchWinner` | `Match Winner!` | `Победитель матча!` |
| `ffDisqualifiedLabel` | `Disqualified` | `Дисквалифицировано` |
| `ffReactionLabel` | `Reaction Time` | `Время реакции` |
| `ffWins` | `Wins` | `Побед` |
| `ffWaitDesc` | `Wait for the GO signal! Pressing early will disqualify you.` | `Ждите сигнала ГО! Преждевременное нажатие дисквалифицирует.` |

## 7. Ограничения и граничные случаи

- **Дисквалификация на один раунд и текст описания EN:** Список `ffDisqualified` очищается перед каждым новым раундом (`runRound`), хотя английская строка `modeFastestFingerDesc` упоминает *«permanent disqualification»*.
- **Фальстарт всех участников:** Если все активные пульты совершили фальстарт на фазе `Waiting`, таймер всё равно переводит раунд в `Active` (`ГО!`) без доступных игроков до нажатия ведущим `Пропустить` или `Сброс раунда`.
- **Перекрытие паузы на проекторе и side-effects в `setState` (`TD-010`):** Зеленый экран `FastestFingerPresenterView` рендерится с `z-[100]` (поверх оверлея Мастер-паузы `z-50`), а побочные эффекты нажатий вызываются внутри апдейтера `setRoundStatus` (`TD-001` также принудительно зажигает заблокированные пульты красным).

## 8. Чек-лист приемки

- [ ] Старт матча переводит все активные пульты в разблокированный красный цвет (`255, 0, 0`) и выдерживает паузу `1.5–5.0 с` до зеленого сигнала (`0, 255, 0`).
- [ ] Нажатие во время `Waiting` проигрывает `FalseStart`, заносит пульт в `ffDisqualified` только на текущий раунд и блокирует его аппаратно.
- [ ] Первое валидное нажатие после `ГО!` начисляет `+1` победу и сохраняет `ffReactionMs`, позволяя остальным допущенным пультам зафиксировать личные сплиты.
- [ ] По завершении `roundsLimit` раундов отображается итоговый зачет с сортировкой по победам и лучшей реакции, а `Сброс раунда` возвращает палитру ожидания.
