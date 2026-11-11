# Режим 4 — Саймон говорит

> **Статус:** Реализовано · **Код:** `host-app/src/modes/simon/index.ts`, `host-app/src/components/modes/simon/`, `host-app/src/services/soundEngine.ts` · **Связанные разделы:** [02 Игровая механика](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md)

## 1. Обзор

**Саймон говорит** (`OperatingMode.Simon = 4`) — прогрессивная игра на запоминание последовательностей с синтезом пентатонических музыкальных нот. В каждом раунде ведущий пошагово демонстрирует цепочку ID **кнопочных пультов** в фазе **Воспроизведение** (`SimonPhase.Playback`), после чего пульты разблокируются и игроки по памяти повторяют точный порядок в фазе **Ход игрока** (`SimonPhase.Player`).

## 2. Пользовательский опыт

- **Консоль оператора (iPad / Mac):** `SimonAdminControls` отображается в **Центре управления раундами** с фиолетовым акцентом (`border-violet-500/30`, иконка `BrainCircuit` `text-violet-400`). Включает фиолетовый `Stepper` (**Начальных шагов** `1–10`) и переключатель `Switch` (**Рост каждый раунд**, неактивны при `simonPhase !== "idle"`), индикаторы `Раунд #N` и `Последовательность M / L`, ленту **Ожидаемая последовательность** с подсветкой активного чипа `#boxId`, а также кнопки управления фазами: **Начать игру** / **Следующий этап** (`startSimonRound`), **Следующий шаг** (`simonAdvance`), **Ход игрока** (`startPlayerPhase`) и **Перезапуск** (`resetSimonRound`).
- **Экран проектора:** В фазе `Playback` `SimonPresenterView` скрывает будущие шаги за значками `?`, подсвечивая текущий шаг и плитку `#boxId` цветом палитры вместе с фиолетово-пурпурной полосой прогресса. В фазе `Player` пройденные шаги окрашиваются в изумрудный (`#10b981`), а оставшиеся остаются скрытыми (`?`). В статусе `Finished` выводится изумрудный экран `УСПЕХ` или красный `НЕУДАЧА` (`Раунд N ЗАВЕРШЕНО! / ОШИБКА`).
- **Аппаратная и звуковая индикация:** Каждый шаг в `Playback` и каждое верное нажатие в `Player` вызывают `soundEngine.playSimonTone(boxId)` (мажорная пентатоника `C4–E5`, затухание `0.35 s`, синус + треугольная гармоника октавой выше). Завершение последнего шага включает `SoundEffectType.RoundWin`; нажатие неверного пульта проигрывает `SoundEffectType.Incorrect` и мигает этим пультом красным `RGB(255,0,0)` на `600 ms`.

## 3. Правила и поведение

- **Составной FSM:** Объединяет `RoundStatus` (`Idle | Active | Finished`) и `SimonPhase` (`Idle = "idle" | Playback = "playback" | Player = "player"`). Нажатия принимаются строго при `roundStatus === Active && simonPhase === Player && Date.now() >= playerPhaseStartTimestampRef` (защитный интервал `50 ms`).
- **Генерация и рост последовательности:** Длина цепочки равна `simonStartSteps + (simonRound - 1)` при `simonGrowSteps === true`, иначе `simonStartSteps`. В Раунде `1` (или после `Failed`) генерируется новая случайная последовательность из ID подключённых пультов (резерв `[1, 2, 3, 4]`); переход после `RoundResult.Success` (`simonRound + 1`) сохраняет предыдущую цепочку и дописывает новые случайные ID в конец.
- **Пошаговый показ ведущим:** `startSimonRound()` отправляет `LOCK_ALL`, ставит `simonCurrentStep = 0`, окрашивает пульты по `quest_hub_selected_palette` и озвучивает шаг `0`. Кнопка **Следующий шаг** (`simonAdvance`) воспроизводит очередные шаги; нажатие **Следующий шаг** на последнем элементе (или досрочное нажатие **Ход игрока**) вызывает `startPlayerPhase()`, сбрасывая `simonCurrentStep = 0` и отправляя `UNLOCK_ALL`.
- **Проверка хода игрока:** Совпадение с `simonSequence[simonCurrentStep]` проигрывает `playSimonTone(box_id)` и сдвигает `simonCurrentStep`; совпадение на финальном шаге выставляет `RoundResult.Success`, `RoundStatus.Finished` и `SimonPhase.Idle` под фанфару `RoundWin`. Любая ошибка ставит `RoundResult.Failed`, `RoundStatus.Finished`, `SimonPhase.Idle` и отправляет `SET_COLOR:<wrongId>:255,0,0` на `600 ms` с последующим возвратом `boxColors`.
- **Пентатоническая шкала частот:** Индекс `Math.abs(boxId - 1) % 8` выбирает частоту из `[261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]` Гц (`C4, D4, E4, G4, A4, C5, D5, E5`).
- **Привязка и очередь команд:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; использует `SoloIndividual` в `Solo` и `SharedTeamRotation` (`TeamTurnBanner`) в `Team`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Выбор режима / resetRound
    Idle --> Playback: startSimonRound (Раунд 1, LOCK_ALL, шаг 0)
    Playback --> Playback: simonAdvance (step < length - 1, playSimonTone)
    Playback --> Player: simonAdvance (последний шаг) или startPlayerPhase (UNLOCK_ALL + защита 50 ms)
    Player --> Playback: resetSimonRound (повтор той же цепочки с шага 0)
    Player --> Player: Верное промежуточное нажатие (playSimonTone, step + 1)
    Player --> FinishedSuccess: Верное финальное нажатие (SFX RoundWin, SimonPhase.Idle)
    Player --> FinishedFailed: Неверное нажатие (SFX Incorrect, красная вспышка 600 ms)
    FinishedSuccess --> Playback: startSimonRound (Следующий этап, simonRound + 1)
    FinishedFailed --> Playback: startSimonRound (рестарт с Раунда 1)
```

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | По умолчанию | Диапазон / Значения | Ключ / Место хранения |
| :--- | :--- | :--- | :--- |
| Начальных шагов (`simonStartSteps`) | `3` | `1–10` (шаг `1`) | Эфемерный стейт React (`useSimonMode`) |
| Рост каждый раунд (`simonGrowSteps`) | `true` | `true`, `false` (`+1` шаг/раунд) | Эфемерный стейт React (`useSimonMode`) |
| Глобальная цветовая палитра | `"VIBRANT_NEON"` | 8-цветные пресеты, `MONO_*`, `"off"` | `localStorage["quest_hub_selected_palette"]` |
| Авто-смена очереди команд | `false` | `true`, `false` (отсчёт `3 s`) | `localStorage["quest_hub_auto_advance_turns"]` |

## 5. Техническая архитектура

| Слой | Модуль / Путь | Назначение |
| :--- | :--- | :--- |
| Хук режима | `host-app/src/modes/simon/index.ts` | Составной FSM `useSimonMode` (`RoundStatus` × `SimonPhase`), генератор цепочки, защита `50 ms` |
| UI оператора | `host-app/src/components/modes/simon/admin-controls.tsx` | Фиолетовый `SimonAdminControls`, `Stepper`/`Switch`, лента ожидаемых шагов, пошаговые кнопки |
| UI проектора | `host-app/src/components/modes/simon/presenter-view.tsx` | Трек шагов `SimonPresenterView` со скрытыми `?`, полоса прогресса, плитки `#boxId` |
| Аудиосинтез | `host-app/src/services/soundEngine.ts` | `playSimonTone(boxIndex, 0.35)` мажорная пентатоника (`C4–E5`), SFX `RoundWin` и `Incorrect` |
| Сервисы и ASCII | `host-app/src/services/serialReceiver.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `LOCK_ALL`, `UNLOCK_ALL`, `SET_COLOR:<id>:<r>,<g>,<b>` |

- **Синхронизация проектора (`GameStateSync`):** Синхронизирует `{ roundStatus, roundResult, simonSequence, simonCurrentStep, simonPhase, simonRound, boxColors }`.
- **Защита навигации:** Передаёт `isRoundActive = (simonPhase !== "idle" && roundStatus === RoundStatus.Active)`.

## 6. Локализация

| Ключ (`useI18n.ts`) | Английский (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeSimon` | Simon Says | Саймон говорит |
| `modeSimonDesc` | Memorize and repeat the light sequence shown on the boxes! | Запомни и повтори последовательность световых сигналов! |
| `simonStartSteps` / `simonGrowSteps` | Starting Steps / Grow Each Round | Начальных шагов / Рост каждый раунд |
| `simonAdvance` / `startPlayerTurn` | Next Step / Start Player Turn | Следующий шаг / Ход игрока |
| `simonPlaybackLabel` / `simonPlayerLabel` | Replaying Sequence... / Your Turn! Replicate the Sequence | Воспроизведение... / Ваша очередь! Повторите последовательность |

## 7. Ограничения и граничные случаи

- **Светодиоды пультов во время показа ([TD-001](../../technical-debt.md)):** `startSimonRound` отправляет `LOCK_ALL`, что из-за `TD-001` зажигает физические пульты сплошным красным `(255,0,0)`; кроме того, `simonAdvance` повторно шлёт `setHexColor` без гашения остальных пультов (`SOLO_ACTIVE` не используется), поэтому игроки ориентируются по **экрану проектора** и звуковым тонам.
- **Отсутствие `LOCK_ALL` при завершении и неотслеживаемый таймер `600 ms`:** Переход в `RoundStatus.Finished` (и при `Success`, и при `Failed`) блокирует ввод только программно через `SimonPhase.Idle` без вызова `serialReceiver.lockAll()`, а `setTimeout` (`600 ms`) после ошибки не очищается при мгновенном старте нового раунда.
- **Нет полного сброса после `Success` и выбор офлайн-пультов:** В `SimonAdminControls` нет кнопки вызова `resetRound`, поэтому после `RoundResult.Success` основная кнопка всегда переводит на **Следующий этап** (`simonRound + 1`), пока не сменится режим; пульты `isOffline` также не исключаются при генерации последовательности.
- **Неограниченная эмуляция клавиш на ПК ([TD-003](../../technical-debt.md)):** Нажатия на ПК в фазе `Player` параллельно отправляют клавиши через `enigo`.

## 8. Чек-лист приёмки

- [ ] Старт Раунда 1 блокирует пульты (`LOCK_ALL`), создаёт цепочку длины `simonStartSteps`, подсвечивает шаг `1 / N` на **экране проектора** и воспроизводит пентатонический тон.
- [ ] Нажатие **Следующий шаг** последовательно проходит цепочку и переводит игру в `SimonPhase.Player` (`UNLOCK_ALL`) после последнего шага.
- [ ] Нажатие **Перезапуск** (`resetSimonRound`) во время `Player` возвращает к шагу `1 / N` *той же самой* последовательности в `SimonPhase.Playback`.
- [ ] Поочерёдное нажатие всех ожидаемых пультов проигрывает `SoundEffectType.RoundWin`, выставляет `RoundResult.Success` и активирует кнопку **Следующий этап** (`+1` шаг при включённом **Рост каждый раунд**).
- [ ] Нажатие неверного пульта проигрывает `SoundEffectType.Incorrect`, мигает этим пультом красным `(255,0,0)` на `600 ms`, завершает раунд со статусом `НЕУДАЧА` и сбрасывает следующий запуск к Раунду 1.
