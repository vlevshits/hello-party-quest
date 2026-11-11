# Режим 3 — Угадай цвет

> **Статус:** Реализовано · **Код:** `host-app/src/modes/colorMatch/index.ts`, `host-app/src/components/modes/colorMatch/`, `host-app/src/data/palettes.ts` · **Связанные разделы:** [02 Игровая механика](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор

**Угадай цвет** (`OperatingMode.ColorMatch = 3`) — многораундовое испытание на зрительную реакцию. В начале каждого подраунда цвета активной **глобальной цветовой палитры** случайно перемешиваются и назначаются подключённым **кнопочным пультам**, а на консоли оператора и **экране проектора** загорается один целевой цвет; игроки соревнуются, кто быстрее нажмёт пульт с этим цветом на дистанции заданной серии (`roundsLimit`).

## 2. Пользовательский опыт

- **Консоль оператора (iPad / Mac):** `ColorMatchAdminControls` монтируется в **Центре управления раундами** с розовым акцентом (`border-pink-500/30`, иконка `Palette` `text-pink-400`). Содержит два розовых степпера `Stepper` (**Количество раундов** `1–50`, **Задержка переключения** `0.5–5.0s`, заблокированы вне `Idle`), индикатор целевого цвета с названием, кнопки **Начать игру** / **Пропустить** (`skipRound`) / **Сброс** (`resetRound`) и нижнюю карточку **Таблица очков** со счётчиками `MonospaceReadout` (`Раундов`, `Очки`, `Промахи`) и полосой прогресса.
- **Экран проектора:** В фазе `Active` `ColorMatchPresenterView` выводит пульсирующую светящуюся сферу (`w-48/w-56`), плашку `Раундов X / Y` и заголовок `Целевой цвет`. После нажатия (`Finished`) показывается изумрудный экран `CheckCircle2` (`УСПЕХ`) или красный `XCircle` (`НЕУДАЧА`); по завершении финального раунда (`isGameCompleted`) отображается подпрыгивающий розовый кубок `Trophy` (`ИГРА ЗАВЕРШЕНА`) с итогами `Раундов`, `Очки` и `Промахи`.
- **Аппаратная индикация:** При каждом перемешивании отправляется `SET_COLOR:<id>:<r>,<g>,<b>` (`setHexColor`) на каждый пульт и затем `UNLOCK_ALL`. При нажатии `LOCK_ALL` фиксирует ввод и звучит `SoundEffectType.Correct` или `SoundEffectType.Incorrect`; `resetRound()` возвращает пультам цвета ожидания `b.color` и отправляет `UNLOCK_ALL`.

## 3. Правила и поведение

- **Жизненный цикл FSM:** Переходит по цепочке `RoundStatus.Idle` → `RoundStatus.Active` ↔ `RoundStatus.Finished` на протяжении `1..roundsLimit` раундов. Завершение серии вычисляется как `isGameCompleted = roundStatus === RoundStatus.Finished && currentRound >= roundsLimit`.
- **Перемешивание палитры и выбор цели:** `assignPaletteAndPickTarget()` читает `localStorage["quest_hub_selected_palette"]`, получает 8 цветов через `getActivePaletteColors()`, перемешивает их (`sort(() => 0.5 - Math.random())`), назначает `shuffled[i % shuffled.length]` каждому пульту и случайно выбирает `targetBoxId` среди подключённых устройств (резерв `boxId = 1`, `#ef4444` при `boxes.length === 0`).
- **Проверка попадания и автопереход:** Первое событие `BoxEventStatus.Pressed` в `Active` проверяет `payload.box_id === targetBoxId`:
  - **Попадание (`true`):** увеличивает `score` (`+1`), ставит `roundResult = RoundResult.Success`, проигрывает `SoundEffectType.Correct`.
  - **Промах (`false`):** увеличивает `misses` (`+1`), ставит `roundResult = RoundResult.Failed`, проигрывает `SoundEffectType.Incorrect`.
  - Отправляет `LOCK_ALL` и переходит в `RoundStatus.Finished`. При `currentRound < roundsLimit` таймер `autoNextTimerRef` вызывает `proceedToNextRound()` через `autoNextDelay * 1000` мс.
- **Привязка и очередь команд:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; использует `SoloIndividual` в `Solo` и `SharedTeamRotation` (`TeamTurnBanner`) в `Team`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Выбор режима / resetRound (возврат цветов ожидания, UNLOCK_ALL)
    Idle --> Active: startRound (currentRound = 1, перемешивание палитры, UNLOCK_ALL)
    Active --> Finished: Нажатие проверено (Попадание score+1 или Промах misses+1, LOCK_ALL)
    Active --> Active: skipRound (currentRound < roundsLimit)
    Active --> Finished: skipRound (currentRound >= roundsLimit)
    Finished --> Active: autoNextDelay (0.5-5.0s) или nextRound (currentRound < roundsLimit)
    Finished --> Idle: resetRound
    Finished --> Active: startRound (рестарт с Раунда 1 при isGameCompleted)
```

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | По умолчанию | Диапазон / Шаг | Ключ / Место хранения |
| :--- | :--- | :--- | :--- |
| Количество раундов (`roundsLimit`) | `5` | `1–50` (шаг `1`) | Эфемерный стейт React (`useColorMatchMode`) |
| Задержка переключения (`autoNextDelay`) | `1.5 s` | `0.5–5.0 s` (шаг `0.5 s`) | Эфемерный стейт React (`useColorMatchMode`) |
| Глобальная цветовая палитра | `"VIBRANT_NEON"` | `VIBRANT_NEON`, `HIGH_CONTRAST`, `RETRO_ARCADE`, `MONO_*`, `"off"` | `localStorage["quest_hub_selected_palette"]` |
| Авто-смена очереди команд | `false` | `true`, `false` (отсчёт `3 s`) | `localStorage["quest_hub_auto_advance_turns"]` |

## 5. Техническая архитектура

| Слой | Модуль / Путь | Назначение |
| :--- | :--- | :--- |
| Хук режима | `host-app/src/modes/colorMatch/index.ts` | Серийный FSM `useColorMatchMode`, перемешивание палитры, автопереход `autoNextTimerRef` |
| UI оператора | `host-app/src/components/modes/colorMatch/admin-controls.tsx` | Розовый `ColorMatchAdminControls`, поля `Stepper`, образец цвета, табло `MonospaceReadout` |
| UI проектора | `host-app/src/components/modes/colorMatch/presenter-view.tsx` | Целевая сфера `ColorMatchPresenterView`, экран попадания/промаха, итоги `ИГРА ЗАВЕРШЕНА` |
| Данные палитр | `host-app/src/data/palettes.ts` | `getActivePaletteColors`, `COLOR_PALETTE_PRESETS` (`VIBRANT_NEON`, `HIGH_CONTRAST`, `RETRO_ARCADE`, `MONO_*`, `"off"`) |
| Сервисы и ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `SET_COLOR:<id>:<r>,<g>,<b>`, `UNLOCK_ALL`, `LOCK_ALL`; SFX `Correct` / `Incorrect` |

- **Синхронизация проектора (`GameStateSync`):** Синхронизирует `{ roundStatus, targetBoxId, roundResult, winnerId, boxColors, colorMatchCurrentRound, colorMatchRoundsLimit, colorMatchScore, colorMatchMisses, colorMatchAutoDelay }`.
- **Защита навигации:** Передаёт `isRoundActive = (roundStatus === RoundStatus.Active)`.

## 6. Локализация

| Ключ (`useI18n.ts`) | Английский (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeColorMatch` | Color Match Game | Угадай цвет |
| `modeColorMatchDesc` | Match the chosen target color displayed on screen! | Нажми кнопку с цветом, который отображается на экране! |
| `roundsLimit` / `autoNextDelay` | Rounds Limit / Next Delay | Количество раундов / Задержка переключения |
| `targetColor` / `gameCompleted` | Target Color / GAME COMPLETED | Целевой цвет / ИГРА ЗАВЕРШЕНА |
| `correctButtonPressed` / `wrongButtonPressed` | Correct button pressed! Winner! / Wrong button pressed! Failure. | Правильная кнопка нажата! Победитель! / Неправильная кнопка! Неудача. |

## 7. Ограничения и граничные случаи

- **Отображение сырого HEX `#RRGGBB` вместо названия цвета:** Локальная функция `getColorName()` в обоих UI-компонентах содержит только 9 чистых RGB-кодов (`#ff0000`, `#00ff00`, `#0000ff`, `#ffff00`, `#ff00ff`, `#00ffff`, `#ff8000`, `#8000ff`, `#ff0080`), тогда как `COLOR_PALETTE_PRESETS` использует кастомные неоновые оттенки (`#00f5ff`, `#ffe600`, `#0044ff` и др.), из-за чего на экране выводится HEX-строка.
- **Монохромные палитры / `"off"` и дубликаты цветов:** Проверка сверяет `payload.box_id === targetBoxId`, а не совпадение HEX-цвета; при выборе `MONO_*`, `"off"` (`#18181b`) или при `boxes.length > 8` несколько пультов получают одинаковый цвет, но засчитывается только `targetBoxId`.
- **Гонка с `TeamTurnBanner` и выбор офлайн-пультов:** Поскольку между подраундами выставляется `RoundStatus.Finished`, включённая опция `quest_hub_auto_advance_turns` при `autoNextDelay >= 3.0 s` вызывает смену команды (`3 s`) посреди серии. Кроме того, при выборе `targetBoxId` не отфильтровываются пульты `isOffline`.
- **Красный цвет при `LOCK_ALL` и хоткеи на ПК ([TD-001](../../technical-debt.md), [TD-003](../../technical-debt.md)):** Команда `LOCK_ALL` окрашивает все физические пульты в красный `(255,0,0)` между подраундами (`TD-001`), а нажатия на ПК отправляют клавиши `enigo` (`TD-003`).

## 8. Чек-лист приёмки

- [ ] Старт серии перемешивает цвета палитры на пультах (`SET_COLOR`), выбирает `targetBoxId`, разблокирует ввод (`UNLOCK_ALL`) и выводит целевой шар на **экран проектора**.
- [ ] Нажатие `targetBoxId` увеличивает `Очки`, проигрывает `SoundEffectType.Correct`, блокирует пульты (`LOCK_ALL`) и автоматически запускает следующий раунд через `autoNextDelay` секунд.
- [ ] Нажатие нецелевого пульта увеличивает `Промахи` и проигрывает `SoundEffectType.Incorrect`.
- [ ] Нажатие **Пропустить** сразу переводит на следующий раунд (или завершает серию на последнем раунде) без изменения `Очки` и `Промахи`.
- [ ] Завершение раунда `roundsLimit` открывает итоговый экран `ИГРА ЗАВЕРШЕНА` без лишнего раунда, а **Сброс** возвращает цвета ожидания.
