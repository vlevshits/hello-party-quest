# Режим 5 — Горячая картошка

> **Статус:** Реализовано · **Код:** `host-app/src/modes/hotPotato/index.ts`, `host-app/src/components/modes/hotPotato/` · **Связанные разделы:** [02 Игровая механика](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md)

## 1. Обзор

**Горячая картошка** (`OperatingMode.HotPotato = 5`) — режим интуиции и саспенса по принципу «Сапёра» / «русской рулетки», а не перекидывания таймера-бомбы. В начале раунда один из подключённых **кнопочных пультов** тайно назначается «горячим пультом» (`hotBoxId`); участники по очереди нажимают физические кнопки, фиксируя безопасные ходы один за другим и стараясь не подорваться на скрытой ловушке.

## 2. Пользовательский опыт

- **Консоль оператора (iPad / Mac):** `HotPotatoAdminControls` монтируется в **Центре управления раундами** с оранжевым акцентом (`border-orange-500/30`) и пульсирующей иконкой `Flame` (`text-orange-400`). В фазе `Idle` отображает кнопку **Начать игру** (`startRound`, заблокирована при `boxes.length === 0`), после старта выводит плашку `Горячий пульт` (`hotBoxHolder`) со значением `Box #<id>` и кнопку **Сброс раунда** (`resetRound`) в состояниях `Active` и `Finished`.
- **Экран проектора:** Во время `Active` `HotPotatoPresenterView` скрывает `hotBoxId`, показывая пульсирующую оранжевую эмблему `Flame`, подсказку `Не нажимай горячую кнопку!` и статусные плашки пультов (`ОЖИДАНИЕ...` → изумрудная `В БЕЗОПАСНОСТИ` с иконкой `CheckCircle2`). В статусе `Finished` при подрыве (`roundResult === "FAILED"`) появляется подпрыгивающий значок `Flame` (`Вы нажали горячую картошку!`) и баннер `БУМ! <Имя пульта> взрывается!`; при успешной зачистке (`"SUCCESS"`) выводится изумрудный кубок `Trophy` (`Победа!`).
- **Аппаратная индикация:** На старте все пульты равномерно разблокируются (`UNLOCK_ALL`) без изменения подсветки, чтобы ловушку нельзя было вычислить визуально. Безопасные нажатия индивидуально блокируют пульты (`LOCK:<id>`) со звуком `SoundEffectType.Buzzer`; нажатие `hotBoxId` отправляет `LOCK_ALL` со взрывом `SoundEffectType.Explosion`, а нажатие последнего безопасного пульта отправляет `LOCK_ALL` с фанфарой `SoundEffectType.RoundWin`.

## 3. Правила и поведение

- **Жизненный цикл FSM:** Переходит по цепочке `RoundStatus.Idle` → `RoundStatus.Active` → `RoundStatus.Finished` → `RoundStatus.Idle`.
- **Тайный выбор ловушки:** `startRound()` равновероятно выбирает один случайный ID из `boxes` (`activeBoxIds[Math.floor(Math.random() * activeBoxIds.length)]`, резерв `[1]`), сохраняет его в `hotBoxId`, сбрасывает `pressedSafeBoxIds = []` и `roundResult = null`, затем отправляет `UNLOCK_ALL`.
- **Обработка нажатий (`Active`):**
  - **Попадание в ловушку (`payload.box_id === hotBoxId`):** проигрывает `SoundEffectType.Explosion`, выставляет `roundResult = RoundResult.Failed` и `roundStatus = RoundStatus.Finished`, отправляет `LOCK_ALL`.
  - **Безопасное нажатие (`payload.box_id !== hotBoxId`):** отправляет `LOCK:<box_id>` и добавляет `box_id` в `pressedSafeBoxIds` (без дубликатов через `Set`). Вычисляет `allSafeIds = boxes.filter(b => b.id !== hotId).map(b => b.id)`:
    - Если `allSafeIds.length > 0 && allSafeIds.every(id => updatedPressed.includes(id))`: проигрывает `SoundEffectType.RoundWin`, выставляет `roundResult = RoundResult.Success` и `roundStatus = RoundStatus.Finished`, отправляет `LOCK_ALL`.
    - Иначе: проигрывает `SoundEffectType.Buzzer` и остаётся в `RoundStatus.Active`.
- **Модель привязки:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`, при этом `assignmentStrategy` назначает `ButtonAssignmentMode.SoloIndividual` (`Игрок N`) **как** для `Solo`, **так и** для `Team`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Выбор режима / resetRound (UNLOCK_ALL)
    Idle --> Active: startRound (случайный выбор hotBoxId, UNLOCK_ALL)
    Active --> Active: Безопасное нажатие и остались безопасные пульты (LOCK boxId + SFX Buzzer)
    Active --> FinishedFailed: Нажатие == hotBoxId (SFX Explosion + LOCK_ALL)
    Active --> FinishedSuccess: Нажат последний безопасный пульт, allSafeIds > 0 (SFX RoundWin + LOCK_ALL)
    FinishedFailed --> Idle: resetRound (очистка hotBoxId, UNLOCK_ALL)
    FinishedSuccess --> Idle: resetRound (очистка hotBoxId, UNLOCK_ALL)
```

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | По умолчанию | Диапазон / Значения | Ключ / Место хранения |
| :--- | :--- | :--- | :--- |
| Формат игры | `GameFormat.Solo` (`"solo"`) | `solo`, `team` (оба используют `SoloIndividual`) | Управляется `useTeamManager` (`localStorage` сессии) |
| Заминированный пульт (`hotBoxId`) | `null` | Равновероятный `box.id` из подключённых | Эфемерный стейт React (`useHotPotatoMode`) |
| Безопасные нажатия (`pressedSafeBoxIds`) | `[]` | Уникальный список безопасных `box.id` | Эфемерный стейт React (`useHotPotatoMode`) |

## 5. Техническая архитектура

| Слой | Модуль / Путь | Назначение |
| :--- | :--- | :--- |
| Хук режима | `host-app/src/modes/hotPotato/index.ts` | FSM `useHotPotatoMode`, случайный выбор `hotBoxId`, проверка зачистки `pressedSafeBoxIds` |
| UI оператора | `host-app/src/components/modes/hotPotato/admin-controls.tsx` | Оранжевый `HotPotatoAdminControls`, плашка `hotBoxHolder`, **Начать игру** / **Сброс раунда** |
| UI проектора | `host-app/src/components/modes/hotPotato/presenter-view.tsx` | Экран саспенса `HotPotatoPresenterView`, плашки `В БЕЗОПАСНОСТИ`, финал `БУМ!` / `Trophy` |
| Конфиг режима | `host-app/src/modes/config.ts` | `MODE_METADATA_CONFIG[OperatingMode.HotPotato]` (`SoloIndividual` в обоих форматах) |
| Сервисы и ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `UNLOCK_ALL`, `LOCK:<id>`, `LOCK_ALL`; SFX `Explosion`, `RoundWin`, `Buzzer` |

- **Синхронизация проектора (`GameStateSync`):** Синхронизирует `{ roundStatus, hotBoxId, winnerId, roundResult }` (`HotPotatoPresenterView` скрывает `hotBoxId` до `Finished` + `FAILED`).
- **Защита навигации:** Передаёт `isRoundActive = (roundStatus === RoundStatus.Active)`.

## 6. Локализация

| Ключ (`useI18n.ts`) | Английский (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeHotPotato` | Hot Potato | Горячая картошка |
| `modeHotPotatoDesc` | Avoid pressing the secretly "hot" box. Safe presses survive, hot press loses! | Не нажимай "горячую" кнопку! Остальные нажми — и ты в безопасности! |
| `hotBoxHolder` / `hotPotatoInfo` | Current Hot Box / Avoid the hot box — don't press it! | Горячий пульт / Не нажимай горячую кнопку! |
| `hotPotatoWin` / `hotPotatoLose` | Safe players win! / You pressed the hot potato! | Победа! / Вы нажали горячую картошку! |
| `boom` / `explodedSuffix` / `projectorSafe` | BOOM! / exploded! / SAFE | БУМ! / взрывается! / В БЕЗОПАСНОСТИ |

## 7. Ограничения и граничные случаи

- **Побочные эффекты в апдейтере React 19 ([TD-010](../../technical-debt.md)):** `useHotPotatoMode` запускает звук, `setRoundResult`, `setPressedSafeBoxIds` и команды блокировки `serialReceiver` внутри колбэка `setRoundStatus`.
- **Нелокализованная строка и спойлер на экране ведущего ([TD-013](../../technical-debt.md)):** `HotPotatoAdminControls` открыто выводит сырую английскую строку `` `Box #${hotBoxId}` `` во время `Active` (раскрывая ловушку, если игрокам виден экран iPad/Mac), а `HotPotatoPresenterView` использует резерв `` `Box #${explodedBox.id}` ``.
- **Красные светодиоды при `LOCK` ([TD-001](../../technical-debt.md)) и хоткеи на ПК ([TD-003](../../technical-debt.md)):** Безопасно нажатые пульты при блокировке загораются сплошным красным `(255,0,0)` (`TD-001`, визуально напоминая «взорванные»), взорвавшийся пульт не получает отдельной световой анимации, а нажатия на ПК отправляют клавиши `enigo` (`TD-003`).
- **Один пульт и офлайн-устройства:** При `1` подключённом пульте `allSafeIds.length === 0`, поэтому победа `RoundResult.Success` недостижима. Отключённые пульты (`b.isOffline`) не исключаются ни при выборе `hotBoxId`, ни из `allSafeIds`, что может сделать раунд непроходимым.

## 8. Чек-лист приёмки

- [ ] Старт раунда с `>= 2` пультами выбирает один `hotBoxId`, отображаемый на консоли оператора и скрытый на **экране проектора**.
- [ ] Нажатие безопасного пульта блокирует его (`LOCK:<id>`), отмечает статусом `В БЕЗОПАСНОСТИ` на **экране проектора** и воспроизводит `SoundEffectType.Buzzer`.
- [ ] Нажатие `hotBoxId` мгновенно проигрывает `SoundEffectType.Explosion`, отправляет `LOCK_ALL` и выводит `БУМ! <Пульт> взрывается!` (`RoundResult.Failed`).
- [ ] Нажатие всех пультов кроме `hotBoxId` проигрывает `SoundEffectType.RoundWin`, отправляет `LOCK_ALL` и показывает экран `Победа!` (`RoundResult.Success`).
- [ ] Нажатие **Сброс раунда** очищает `hotBoxId` и безопасные статусы, возвращает `RoundStatus.Idle` и отправляет `UNLOCK_ALL`.
