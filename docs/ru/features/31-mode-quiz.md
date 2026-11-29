# Режим 11: Квиз (Quiz)

> **Статус:** Реализовано · **Код:** `host-app/src/modes/quiz/`, `host-app/src/components/modes/quiz/`, `host-app/src/components/QuizManager/`, `host-app/src/services/quizStorage.ts`, `host-app/src/services/quizMedia.ts`, `host-app/src/services/quizBundle.ts`, `host-app/src/lib/quizHardwareSync.ts`, `host-app/src-tauri/src/quiz_media/`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager+WebViewBridge.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizMediaSchemeHandler.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizBundlePicker.swift` · **Связанные разделы:** [02 Игровые механики](../02_gameplay_mechanics.md), [03 Протокол связи](../03_serial_protocol.md), [05 Конфигурация](../05_configuration.md), [07 Экран проектора](07-projector-display.md)

## 1. Обзор

**Квиз** (`OperatingMode.Quiz = 11`, EN: `Quiz` / RU: `Квиз`) — настраиваемый слайдовый режим викторин и вечериночных игр, объединяющий беспроводные светодиодные пульты ESP32-C3 (через хаб-приёмник), экран проектора `ProjectorView` и консоль ведущего на macOS, iPadOS и Web.

В отличие от фиксированных по формату режимов `9` (`GuessMovie`) и `10` (`GuessPicture`), **режим 11** воспроизводит авторские **программы квиза** (`QuizProgram`), состоящие из упорядоченных **инфо-слайдов** (`QuizInfoSlide`) и **слайдов с вопросами** (`QuizQuestionSlide`). Каждая программа задаёт:

- **Формат ответа (`QuizInputMode`):**
  - **`BuzzerRun` (`"buzzer_run"`, *На скорость (устный ответ)*):** Соревновательные раунды на скорость реакции, в которых привязанные команды или одиночные игроки соревнуются за первое нажатие с аппаратными блокировками, опциональным таймером и судейством ведущего (`Верно` / `Неверно` / `Открыть снова`).
  - **`Choice` (`"choice"`, *Выбор варианта (A–F)*):** Раунды с вариантами ответа (`2–6` цветных карточек, по умолчанию `4`), где активные онлайн-пульты детерминированно привязываются по возрастанию `box.id` к вариантам на экране, поддерживая одиночный выбор, точный мультивыбор и победу при выборе любого верного варианта.
- **Переключатели очков и таймера (`pointsEnabled`, `QuizScoringMode`, `timerEnabled`):**
  - Программы могут вести зачёт по глобальным командам (`QuizScoringMode.Teams`), копить общий кооперативный счёт (`QuizScoringMode.SharedScore`) либо работать без подсчёта очков (`pointsEnabled: false`) и/или без таймера (`timerEnabled: false`), не теряя сохранённых числовых значений по умолчанию и настроек слайдов.
- **Локальное медиа, макеты слайдов, типографика и переносимые пакеты:**
  - Поддерживает **исключительно локальные** изображения, аудио и видео (`QuizMediaSource.Local` через собственный протокол `qhmedia://` или IndexedDB-блобы), `6` настраиваемых макетов `QuizSlideLayout`, **`28` встроенных офлайн-шрифтов `QuizFontFamily`** в `7` визуальных категориях (`QuizFontCategory`), фоновые изображения программы и слайдов, импорт/экспорт переносимых ZIP-пакетов `.qhquiz`, мгновенный оверлей **Лидерборд на экран** и автоматический экран завершения (**Итоговый пьедестал**, **Итоговый счёт** или **Квиз завершён!** в зависимости от настроек подсчёта).

## 2. Пользовательский опыт

- **Консоль ведущего (iPad / Mac):**
  - **Цветовой акцент и оболочка:** Оформлена с **индиго**-акцентом (`indigo-500` для рамок и свечения — не используется в режимах `0`–`10`) внутри `RoundControlCenter`.
  - **Селектор программ и полноэкранный `QuizProgramManagerModal`:**
    - Использует `<ModalShell size="fullscreen" tone="indigo">` (без плавающего крестика `<X />` в правом верхнем углу; закрытие через кнопку `Закрыть` в футере или `Esc`/фон с подтверждением `ConfirmDialog` при несохранённых изменениях при закрытии или переключении программы, что также очищает неподтверждённые загрузки медиа).
    - В шапке доступны **Экспорт `.qhquiz`** и **Импорт `.qhquiz`**; панель управления программами содержит выбор программы, **Новая программа**, **Дублировать**, **Восстановить демо-квизы** (`2` встроенных демо: *Классический баззер-квиз* и *Выбор варианта*) и **Удалить программу**.
    - **Вкладка «Настройки» (`ProgramSettingsForm`):** Название программы, форматированное описание (`RichTextEditor`), локальный **Фон презентации по умолчанию** (только изображения), **Макет слайдов по умолчанию** (`QuizSlideLayout`), **Шрифт слайдов по умолчанию** (`defaultFont` через категоризированный и поддерживающий поиск `SlideFontPicker` из `28` пресетов `QuizFontFamily`), **Формат ответа** (`BuzzerRun` vs `Choice`), **Включить очки и подсчёт** (`pointsEnabled`, скрывающий/открывающий `ScoringMode`, `Очки по умолчанию` и `Штраф за ошибку`), **Включить таймер обратного отсчёта** (`timerEnabled`, скрывающий/открывающий `Таймер по умолчанию (сек)`), а также переключатели **Автооткрытие приёма на вопросах** (`autoOpenInput`), **Скрывать варианты до открытия приёма** (`hideOptionsUntilInputOpen`, отображается только для `Choice`) и **Автораскрытие при верном ответе** (`autoRevealOnCorrect`).
    - **Вкладка «Слайды» (3-панельное рабочее пространство на `xl+`):** `SlideListPanel` (`Добавить инфо-слайд`, `Добавить вопрос`, сортировка вверх/вниз, удаление с подтверждением, скрытие бейджей очков/таймера при их отключении) | `SlideEditorForm` (форматированный текст слайда/пояснения, выбор локального медиа вопроса и ответа, фоновое изображение слайда с наследованием фона программы, `SlideLayoutPicker` с пунктом `По умолчанию`, `SlideFontPicker` с карточкой наследования `По умолчанию`, плашкой выбранного шрифта в его собственном начертании, двуязычным EN/RU поиском по ключевым словам, `8` фильтрами категорий `QuizFontCategory` и прокручиваемой сеткой `max-h-64` в 2/3 колонки с образцом `"Aa Бб"` и `text-xs` для `PressStart2P`, `OptionBuilder` на `2–6` вариантов с картинками и условными полями очков/таймера) | уменьшенный живой предпросмотр `aspect-[4/3]` `1280×960` `SlidePreviewStage` (с переключателем этапов `Вопрос показан` / `Приём ответов` / `Ответ раскрыт`). На экранах меньше `xl` в `SlideEditorForm` доступен переключатель `SegmentedControl` (`min-h-11`): **Редактор** / **Предпросмотр**.
  - **Управление этапом раунда (`QuizStagePanel`):**
    - В командном режиме `BuzzerRun` блокирует кнопку **Запустить квиз** и выводит предупреждение `Alert` со встроенными кнопками **Авто-привязка 1:1** или **Настроить команды**, если команды не созданы или подключённым/тестовым пультам не назначены команды (`isBuzzerMappingIncomplete`).
    - Отображает бейдж формата ответа, статус `QuizStatus`, счётчик слайдов для ведущего (`Слайд N / M`), основные действия (`Открыть приём ответов`, `Показать ответ` / `Зафиксировать и показать ответ`, `Следующий слайд` / `Завершить квиз`, `Предыдущий слайд`), подтверждение **Сбросить квиз** и прокручиваемую полосу **Навигатор слайдов**.
  - **Управление медиа (`QuizMediaBar`):** Кнопка Play/Pause, полоса перемотки с текущим/общим временем, `Сначала`, переключатель дорожки вопроса/ответа и кнопка выключения звука превью (**по умолчанию выключен** через `StorageKey.QuizOperatorPreviewMuted`, чтобы основным источником звука в зале выступал `QuizPresenterView`).
  - **Управление таймером (`QuizTimerPanel`):** Отображается только когда `timerEnabled` включён и длительность/остаток `> 0` (либо в `TimeUp`); предоставляет `Пауза таймера` / `Продолжить таймер`, `Сброс таймера`, `+5с` и `Открыть снова` по истечении времени.
  - **Судейство и ручная коррекция (`QuizAdjudicationPanel`):**
    - В `BuzzerRun`: показывает подсказку `Правильный ответ` для ведущего, плашку нажавшей команды/пульта с кнопками `Верно` / `Неверно` / `Открыть снова`, резервные кнопки нажатия за участников и ручную коррекцию счёта `-50 / +50 / +100` (при `pointsEnabled`).
    - В `Choice`: отображает кликабельные кнопки вариантов (клавиши `1`–`6` активны при `InputOpen`), бейджи привязанных пультов `Пульт №N`, отметки верных вариантов, бейджи `Мультивыбор (точное совпадение)` / `Любой верный побеждает` и ручную коррекцию очков (при `pointsEnabled`).
  - **Управление лидербордом:** Кнопки `Лидерборд на экран` и `Таблица` (`ModalId.Leaderboard`) отображаются в `QuizAdminControls` только при `pointsEnabled && scoringMode === QuizScoringMode.Teams`.
  - **Работа без кнопок и резервное управление:** Полностью работоспособен при `0` физических пультов через кнопки в интерфейсе ведущего, горячие клавиши `1`–`6` и виртуальные пульты тестового режима (`emulate_button_press`).

- **Экран проектора (`QuizPresenterView`):**
  - Исключён из пустого состояния `awaitingConnections` в `ProjectorView.tsx` наравне с режимами `GuessMovie` и `GuessPicture`.
  - **Типографика и наследование в Tailwind v4 (`QuizPresenterView`):** Вычисляет `slide.font ?? program.defaultFont ?? QuizFontFamily.System` (`slideFont` в `QuizSyncState`) и задаёт `data-slide-font={activeFont}` вместе со `style={{ fontFamily: getQuizFontFamilyCss(activeFont) }}` на корневом контейнере презентера. Заголовки слайдов, тексты вопросов, форматированные описания/пояснения `FormattedText`, подписи вариантов и финальные заголовки не используют `font-sans`, чтобы наследовать `activeFontCss`, тогда как служебные бейджи HUD, буквы вариантов (`A`–`F`), метки `Пульт №N` и счётчики таймера сохраняют `font-mono tabular-nums` для ровного выравнивания.
  - **Разрешение фона:** Использует `slide.background ?? program.defaultBackground`, а при отсутствии — глобальный фон проектора `StorageKey.ProjectorBg` (`projectorBgImage`), с полупрозрачной подложкой для читаемости (`bg-background/70 dark:bg-black/60 backdrop-blur-[2px]`).
  - **Экран ожидания (`Idle`):** Показывает название программы и подсказку `quizAwaitingStartHint`.
  - **Просмотр `InfoSlide`:** Отображает без спойлеров бейдж `Слайд N · Инфо`, заголовок, форматированный текст `FormattedText` и опциональный блок `QuizMediaStage` в выбранном `QuizSlideLayout`.
  - **Просмотр `QuestionSlide`:**
    - Верхняя панель выводит `Слайд N` без спойлера общего числа `/ M`, бейдж стоимости вопроса (при `pointsEnabled`), бейдж общего счёта (при `pointsEnabled && SharedScore`) и плавный прогресс-бар таймера (при `timerEnabled && timerDurationMs > 0`).
    - Выводит текст вопроса, `QuizMediaStage` (изображение, анимацию эквалайзера для аудио или встроенное видео), статусные плашки (`Отвечает!`, `Ответ зафиксирован` в состоянии `QuizStatus.LockedIn`, `Время вышло`), сетку вариантов `QuizOptionGrid` (`2–6` карточек или заглушку `Варианты скрыты до открытия приёма ответов`) и блок раскрытия ответа (`Верно!` / `Неверно`, `acceptedAnswer`, `FormattedText` `explanation` и опциональное `revealMedia`).
  - **Оверлей лидерборда (`QuizLeaderboardOverlay`):** Полноэкранный рейтинг команд по кнопке ведущего (автоматически скрыт при `!pointsEnabled` или `SharedScore`).
  - **Экран завершения (`QuizStatus.Finished`):**
    - `!pointsEnabled`: лаконичная карточка **«Квиз завершён!»** (`quizCompleteTitle` / `quizCompleteSubtitle`).
    - `pointsEnabled && SharedScore`: карточка **Итоговый счёт** со значением `sharedScore`.
    - `pointsEnabled && Teams`: **Итоговый пьедестал** (`QuizPodiumView`) с колонками 1–3 мест (`2-е` слева, `1-е` по центру, `3-е` справа по индексу массива при равенстве очков) и прокручиваемым списком для 4+ мест.

- **Аппаратная и звуковая индикация:**
  - **Хореография светодиодов (`createQuizHardwareSync` в `host-app/src/lib/quizHardwareSync.ts`):** Использует существующие ASCII-команды хаба-приёмника v2 (`CONFIG_BOX`, `CONFIG_ALL`, `SET_COLOR`, `HIGHLIGHT_WINNER`, `LOCK_ALL`, `RESTORE_STANDBY` — **изменения прошивки не требуются**) с поблочным кэшированием состояния и монотонным токеном отмены `syncEpoch`:

| Этап / Событие | Состояние пультов в `BuzzerRun` | Состояние пультов в `Choice` |
| :--- | :--- | :--- |
| **`InfoSlide`** | `CONFIG_ALL` индиго `(30, 41, 82)` `BREATHING`, заблокирован (`true`) | `CONFIG_ALL` индиго `(30, 41, 82)` `BREATHING`, заблокирован (`true`) |
| **`ShowQuestion`** | Допущенные пульты заблокированы `STILL` в цвете команды/пульта; забаненные/непривязанные/офлайн — `(0,0,0)` | Назначенные `options[0..N-1]` пульты заблокированы `STILL` в цветах вариантов; лишние/офлайн — `(0,0,0)` |
| **`InputOpen`** | Допущенные пульты разблокированы `BREATHING` в цвете команды/пульта; `lockedOutIds` заблокированы `(0,0,0)` | Пульты вариантов разблокированы `BREATHING` (или `STILL`, если уже выбраны) в цветах вариантов; лишние — `(0,0,0)` |
| **`Buzzed` / `LockedIn`** | `HIGHLIGHT_WINNER:<box_id>:<team_rgb>` (или `LOCK_ALL` при нажатии ведущим без пульта) | Одиночный выбор / `allowSingleCorrectWin`: `HIGHLIGHT_WINNER:<box_id>:<opt_rgb>`; Мультивыбор (`correctCount >= 2`): `SET_COLOR:<id>:<rgb>:STILL` (выбран) / `BREATHING` (снят) без блокировки |
| **`TimeUp`** | `LOCK_ALL` | `LOCK_ALL` (сохраняет выбранные варианты для раскрытия) |
| **`RevealAnswer`** | Победивший пульт `PULSE` зелёным `(0,255,0)` при верном или `STILL` красным `(255,0,0)` при неверном, заблокирован; остальные — `(0,0,0)` | Верные варианты `PULSE` зелёным `(0,255,0)` заблокированы; ошибочно выбранные — `STILL` красным `(255,0,0)` заблокированы; остальные — `(0,0,0)` |
| **Финиш / Сброс / Выход** | `RESTORE_STANDBY` + `reapplyStandbyColors()` | `RESTORE_STANDBY` + `reapplyStandbyColors()` |

  - **Звуковые сигналы Web Audio (`soundEngine.playSfx`):** `SoundEffectType.RoundStart` при `Открыть приём ответов` (или `autoOpenInput`), `SoundEffectType.Buzzer` при нажатии баззера или фиксации в `Choice`, `SoundEffectType.Correct` при верном ответе/раскрытии, `SoundEffectType.Incorrect` при неверном ответе/раскрытии, `SoundEffectType.TimerTick` при истечении таймера и `SoundEffectType.RoundWin` при переходе с последнего слайда в `Finished`.

## 3. Правила и логика работы

### 3.1. Конечный автомат (`QuizStatus`)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> InfoSlide: startQuiz() [slide.type == info]
    Idle --> ShowQuestion: startQuiz() [slide.type == question && !autoOpenInput]
    Idle --> InputOpen: startQuiz() [slide.type == question && autoOpenInput]

    InfoSlide --> InfoSlide: nextSlide() / prevSlide() [info]
    InfoSlide --> ShowQuestion: nextSlide() / prevSlide() [question]
    InfoSlide --> Finished: nextSlide() [последний слайд]

    ShowQuestion --> InputOpen: openInput()
    ShowQuestion --> RevealAnswer: revealAnswer() [пропуск ведущим]

    InputOpen --> Buzzed: Пульт PRESSED или клик ведущего [BuzzerRun]
    InputOpen --> LockedIn: Выбор варианта [Choice одиночный или allowSingleCorrectWin]
    InputOpen --> RevealAnswer: lockAndReveal() [Choice мультивыбор]
    InputOpen --> TimeUp: таймер == 0с [LOCK_ALL]

    Buzzed --> RevealAnswer: handleCorrect() [autoRevealOnCorrect] или revealAnswer()
    Buzzed --> InputOpen: handleIncorrect() -> reopenInput() [есть незаблокированные]
    Buzzed --> RevealAnswer: handleIncorrect() [никого не осталось]

    LockedIn --> RevealAnswer: revealAnswer()
    TimeUp --> InputOpen: +5с и reopenInput()
    TimeUp --> RevealAnswer: revealAnswer()

    RevealAnswer --> InfoSlide: nextSlide() [info]
    RevealAnswer --> ShowQuestion: nextSlide() [question]
    RevealAnswer --> Finished: nextSlide() [последний слайд]

    Finished --> Idle: resetQuiz()

    note right of ShowQuestion
        LeaderboardOverlay переключается независимо
        при pointsEnabled && Teams.
        MasterPause замораживает таймер и медиа в любом состоянии.
    end note
```

### 3.2. Ввод, подсчёт и привязка кнопок (`getAssignmentMode`)

Для `OperatingMode.Quiz` функция `getAssignmentMode` (`host-app/src/modes/config.ts`) вычисляет стратегию привязки напрямую из `inputMode`, `scoringMode` и `pointsEnabled` активной программы — игнорируя глобальный переключатель `GameFormat`:

| `QuizInputMode` | Условие (`pointsEnabled`, `QuizScoringMode`) | Итоговый `ButtonAssignmentMode` | Привязка и управление ходом у ведущего |
| :--- | :--- | :--- | :--- |
| **`BuzzerRun`** | `!(pointsEnabled && SharedScore)` *(Команды или очки выкл.)* | **`DedicatedPerTeam`** | Как в `GuessMovie`/`GuessPicture`: `DeviceGrid` показывает `<QuickAssignmentToolbar />` и выпадающие списки команд в `<DeviceCardHeader />`; `QuizStagePanel` блокирует `Запустить квиз` при `isBuzzerMappingIncomplete`. |
| **`BuzzerRun`** | `pointsEnabled && SharedScore` | **`SoloIndividual`** | Каждый допущенный пульт отвечает независимо (`box-<id>`), пополняя единый счёт `sharedScore`. |
| **`Choice`** | `pointsEnabled && Teams` | **`SharedTeamRotation`** | Активные онлайн-пульты назначаются по возрастанию `box.id` на `options[0..N-1]`. `DeviceGrid` показывает стандартный `<TeamTurnBanner hideAutoAdvance hideLeaderboardButton />` (без кастомного выбора команды). |
| **`Choice`** | `!pointsEnabled` или `SharedScore` | **`SoloIndividual`** | Пульты привязываются по возрастанию `box.id` к `options[0..N-1]` без очереди команд. |

- **Различимые цвета вариантов:** `buildOptionColors` последовательно берёт цвета из `getDistinctPaletteColors(selectedPaletteId)` (`host-app/src/data/palettes.ts`).
- **Корректное отключение очков или таймера:** Выключение `pointsEnabled` или `timerEnabled` сохраняет `defaultPoints`, `defaultPenalty`, `defaultTimerSeconds` и числовые значения слайдов в хранилище, но обнуляет расчёты (`getSlidePoints`/`getSlidePenalty` возвращают `0`, `getSlideTimerMs` — `0`) и скрывает соответствующие элементы интерфейса.

### 3.3. Механика `BuzzerRun`

1. При `Открыть приём ответов` (или сразу при переходе на слайд при `autoOpenInput: true`) все допущенные незаблокированные пульты разблокируются в режиме `BREATHING` цветом команды/пульта, проигрывается `SoundEffectType.RoundStart` и запускается таймер (если `timerEnabled` и длительность `> 0`).
2. Первое событие `BoxEventStatus.Pressed` (или клик ведущего) ставит таймер и медиа на паузу, проигрывает `SoundEffectType.Buzzer`, отправляет `HIGHLIGHT_WINNER` и переводит статус в `QuizStatus.Buzzed`.
3. **Судейство ведущего (`hasAdjudicatedSlideRef` предотвращает повторное начисление):**
   - **`Верно`:** Начисляет `getSlidePoints(slide, program)` (`0` при `!pointsEnabled`, счёт не ниже `0` в `useQuizScoring`), проигрывает `SoundEffectType.Correct` и переходит в `RevealAnswer` при `autoRevealOnCorrect: true` (или обновляет светодиоды, оставаясь в `Buzzed`, при `false`).
   - **`Неверно`:** Вычитает `getSlidePenalty(slide, program)` (ограничивая счёт снизу нулём), добавляет ответившего в `lockedOutIds`, проигрывает `SoundEffectType.Incorrect` и либо предлагает `Открыть снова` (если `areAnyUnlockedRespondersRemaining` истинно), либо переходит в `RevealAnswer` (`isLastSlideCorrect: false`), когда свободных участников не осталось.

### 3.4. Механика `Choice` и правила мультивыбора

Пусть `correctCount = (slide.options ?? []).filter(o => o.isCorrect).length`:

- **Одиночная фиксация (`correctCount <= 1 || slide.allowSingleCorrectWin === true`):** Первое нажатие на вариант (пультом, кликом или клавишами `1`–`6`) ставит таймер и медиа на паузу, проигрывает `SoundEffectType.Buzzer`, подсвечивает выбранный пульт и переводит раунд в `QuizStatus.LockedIn` до нажатия ведущим **Показать ответ**.
- **Мультивыбор (`correctCount >= 2 && !slide.allowSingleCorrectWin`):** Нажатие на вариант переключает его ID в `selectedOptionIds` и обновляет светодиод этого пульта (`STILL` при выборе, `BREATHING` при снятии) без блокировки остальных пультов, пока ведущий не нажмёт **Зафиксировать и показать ответ** или не истечёт таймер (`TimeUp`).
- **Оценка ответа (`evaluateChoiceSelection`):** При `revealAnswer()`, если `allowSingleCorrectWin === true`, выбор **любого** верного варианта засчитывается как победа; иначе требуется точное совпадение множеств (`selectedSet == correctSet`). При `pointsEnabled: true` очки начисляются на `QUIZ_SHARED_SCORE_ID` (`SharedScore`) либо на `activeTeamTurnId ?? sessionTeams[0]?.id` (`Teams`).

### 3.5. Видимость вариантов, таймер и жизненный цикл медиа

- **`hideOptionsUntilInputOpen`:** По умолчанию `false`. При `true` в режиме `Choice` поле `optionsVisible` равно `false` на этапе `QuizStatus.ShowQuestion` и раскрывается при `InputOpen` (и при переключении этапа в `SlidePreviewStage`).
- **Якорный таймер (`useQuizTimer`):** Вычисляет остаток от `(timerRemainingMs, timerAnchorAt, Date.now())`, не добавляя `displayRemainingMs` в зависимости эффектов. Поддерживает `pause`, `start`, `reset` и `addTime(+5s)`. Достижение `0` в состоянии `InputOpen` вызывает `LOCK_ALL`, `SoundEffectType.TimerTick` и статус `QuizStatus.TimeUp`.
- **Авторитетная синхронизация медиа (`useQuizPlayback`):** Публикует `QuizPlaybackSync` только при явных переходах (`setTrackAndAsset`, `play`, `pause`, `seek`, `replay`, `freezeForMasterPause`, `resumeFromMasterPause`) с монотонным счётчиком `commandSeq`. Оба компонента (`QuizMediaBar` и `QuizMediaStage`) синхронизируются с `positionSec + (now - anchorEpochMs) * playbackRate` (порог дрейфа `0.35 с`, проверка каждые `1000 мс` в `QuizMediaStage`).
- **Инвариант `MasterPause`:** Переключение `isMasterPaused` замораживает и `useQuizTimer` (запоминая, был ли он запущен), и `useQuizPlayback` (`freezeForMasterPause`), корректно возобновляя оба после снятия паузы.

## 4. Конфигурация и хранение данных

### 4.1. Модель данных и пакеты синхронизации

| Тип / Хранилище | Идентификатор / Ключ | Поля / Структура | Хранилище / Область действия |
| :--- | :--- | :--- | :--- |
| **`QuizProgram`** | `programs[]` | `id`, `title`, `description?` (санитизированный HTML), `defaultBackground?`, `defaultLayout?`, `defaultFont?`, `inputMode`, `scoringMode`, `pointsEnabled`, `timerEnabled`, `defaultPoints` (`100`), `defaultPenalty` (`0`), `defaultTimerSeconds` (`20`), `hideOptionsUntilInputOpen` (`false`), `autoRevealOnCorrect` (`true`/`false`), `autoOpenInput` (`false`), `slides: QuizSlide[]`, `createdAt`, `updatedAt`, `isBuiltIn?` | `IndexedDB` (`quest_hub_quiz_db`, store `programs`) + фолбэк в `localStorage` |
| **`QuizInfoSlide`** | `type === "info"` | `id`, `type: "info"`, `title`, `body?` (санитизированный HTML), `media?`, `background?`, `layout?` (`QuizSlideLayout`), `font?` (`QuizFontFamily`) | Внутри `QuizProgram.slides` |
| **`QuizQuestionSlide`** | `type === "question"` | `id`, `type: "question"`, `prompt`, `media?`, `background?`, `layout?`, `font?`, `options?: QuizOption[]` (`2..6` в `Choice`), `acceptedAnswer?`, `explanation?` (санитизированный HTML), `revealMedia?`, `points?`, `penaltyPoints?`, `timerSeconds?`, `allowSingleCorrectWin?: boolean` | Внутри `QuizProgram.slides` |
| **`QuizOption`** | `slide.options[]` | `id`, `label?`, `image?: QuizMediaAsset`, `isCorrect: boolean` | Внутри `QuizQuestionSlide` |
| **`QuizMediaAsset`** | `media` / `revealMedia` / `background` / `image` | `id`, `kind` (`"image"` \| `"audio"` \| `"video"`), `source` (`QuizMediaSource.Local` = `"local"` **только**), `url` (`qhmedia://localhost/<programId>/<assetId>.<ext>`), `mimeType`, `fileName`, `byteSize`, `durationSec?` | Метаданные в `QuizProgram`; байты в `$APP_DATA/quiz-media/<programId>/` (Tauri) или IndexedDB `media_blobs` (Web) |
| **`QuizPlaybackSync`** | `syncState.playback` | `track` (`"question"` \| `"reveal"`), `assetId`, `isPlaying`, `positionSec`, `anchorEpochMs`, `playbackRate`, `commandSeq` | Эфемерно в `QuizSyncState` (`v: 2`) |
| **`QuizSyncState`** | `GameStateSync.quiz` | `programId`, `programTitle`, `inputMode`, `scoringMode`, `pointsEnabled`, `timerEnabled`, `sharedScore`, `status`, `slideIndex`, `totalSlides`, `currentSlide` (только активный слайд), `backgroundAsset`, `slideLayout`, `slideFont`, `optionsVisible`, `mappedOptionBoxes`, `optionColors`, `selectedOptionIds`, `buzzedTeamId`, `lockedOutIds`, `timerDurationMs`, `timerRemainingMs`, `timerAnchorAt`, `playback`, `showLeaderboard`, `isLastSlideCorrect`, `podiumEntries` | `GameStateSync` (`v: 2`) через `BroadcastChannel` + Tauri + iOS `WKScriptMessageHandler` |
| **Ключи хранения** | Перечисление `StorageKey` | `QuizDbName = "quest_hub_quiz_db"`, `QuizProgramsFallback = "quest_hub_quiz_programs_v1"`, `QuizActiveProgramId = "quest_hub_quiz_active_program_v1"`, `QuizActiveInputMode = "quest_hub_quiz_active_input_mode_v1"`, `QuizOperatorPreviewMuted = "quest_hub_quiz_operator_muted_v1"` | `host-app/src/types/enums.ts` |

### 4.2. Переносимый формат ZIP-пакета `.qhquiz` и ограничения

Экспорт `QuizProgram` формирует стандартный ZIP-архив `<slug>.qhquiz`:

```text
my-quiz-pack.qhquiz (ZIP)
├── manifest.json          # Версия схемы ("1.0"), метаданные QuizProgram + слайды (локальные медиа переписаны в media/<assetId>.<ext>)
└── media/
    ├── <assetId-1>.jpg
    ├── <assetId-2>.mp3
    └── <assetId-3>.mp4
```

- **Ограничения безопасности и санитизация (`quiz_media/mod.rs`, `quiz_media/bundle.rs`, `jsonValidators.ts`, `quizBundle.ts`):**
  - Макс. размер `manifest.json` — **`10 МиБ`**, одного медиафайла — **`250 МиБ`**, суммарный распакованный объём — **`1 ГиБ`**, макс. число записей в архиве — **`500`**.
  - Отклоняются симлинки, обход каталогов `..`, разделители `\`, NUL-байты, ведущий `/`, префиксы дисков Windows, неразрешённые расширения и любые пути вне `manifest.json` / `media/<assetId>.<ext>`.
  - Пути `media/<assetId>.<ext>` переписываются в свежесгенерированный `qhmedia://localhost/<newProgramId>/<assetId>.<ext>`, а `validate_manifest_qhmedia_refs` + `stripForeignLocalMedia` отклоняют/удаляют любые чужие ссылки `qhmedia://`, принадлежащие другим программам.
  - `validateQuizProgram` и `validateQuizSlide` (`host-app/src/lib/jsonValidators.ts`) проверяют `defaultFont` и `slide.font` по множеству `VALID_QUIZ_FONT_FAMILIES` (`Object.values(QuizFontFamily)`), отклоняя манифесты `.qhquiz` или сохранённые структуры с неизвестными идентификаторами шрифтов и сохраняя отсутствующие (`undefined`) значения.

## 5. Техническая архитектура

- **Фронтенд (`host-app/src/`):**
  - `types/enums.ts`, `modes/types.ts`, `modes/config.ts`, `modes/registry.ts`: `OperatingMode.Quiz = 11`, акценты индиго, перечисления `Quiz*` (`QuizFontFamily`, `QuizFontCategory`, `QuizSlideLayout` и др.), `getAssignmentMode`, `getButtonDisplayLabel`.
  - `modes/quiz/`: `index.ts` (`useQuizMode`), `engine.ts` (привязка пультов к вариантам, обработка нажатий, подсчёт очков и лидерборда), `fonts.ts` (`QUIZ_FONT_ORDER`, `QUIZ_FONT_CATEGORY_ORDER`, `QUIZ_FONT_META`, `QUIZ_FONT_FAMILIES`, `getQuizFontFamilyCss`), `defaults.ts` (2 встроенных демо), `useQuizPrograms.ts`, `useQuizRoundActions.ts`, `useQuizScoring.ts`, `useQuizTimer.ts`, `useQuizPlayback.ts`, `useQuizHardwareBridge.ts`, `useResolvedQuizMedia.ts`.
  - `components/modes/quiz/`: `admin-controls.tsx`, `QuizStagePanel.tsx`, `QuizTimerPanel.tsx`, `QuizMediaBar.tsx`, `QuizAdjudicationPanel.tsx`, `presenter-view.tsx`, `QuizMediaStage.tsx`, `QuizOptionGrid.tsx`, `QuizLeaderboardOverlay.tsx`, `QuizPodiumView.tsx`.
  - `components/QuizManager/`: `quiz-program-manager-modal.tsx`, `useQuizManagerState.ts`, `ProgramSettingsForm.tsx`, `SlideListPanel.tsx`, `SlideEditorForm.tsx`, `SlideLayoutPicker.tsx`, `SlideFontPicker.tsx`, `SlidePreviewStage.tsx`, `QuizMediaPicker.tsx`, `OptionBuilder.tsx`, `OptionalTimerCard.tsx`.
  - `index.css` и `tauri.conf.json`: включает `20` пакетов `@fontsource-variable/*` и `7` пакетов `@fontsource/*` с поддержкой Latin+Cyrillic (`27` встроенных + системный `System` = `28` пресетов) прямо в бандле Vite без внешних запросов Google Fonts, что соответствует CSP `font-src 'self' data:;`.
  - `services/`: `quizStorage.ts` (`quest_hub_quiz_db` IndexedDB + фолбэк в `localStorage`), `quizMedia.ts` (нативный пикер на десктопе, чанковая IPC-загрузка `<= 1 МиБ`, фолбэк IndexedDB `media_blobs`, очистка и дублирование), `quizBundle.ts` (нативный Tauri и веб-фолбэк `fflate` для `.qhquiz`).
  - `components/ProjectorView.tsx` и `DeviceGrid.tsx`: исключение из пустого состояния + подложка фона квиза в `ProjectorView`; маршрутизация `TeamTurnBanner` (`hideAutoAdvance`, `hideLeaderboardButton`) и `QuickAssignmentToolbar` в `DeviceGrid`.

- **Нативный Rust-бэкенд (`host-app/src-tauri/`):**
  - `src/quiz_media/mod.rs`: управление каталогами `$APP_DATA/quiz-media/<program_id>/` (`pick_and_import_quiz_media`, `begin_quiz_media_upload`, `write_quiz_media_chunk`, `finish_quiz_media_upload`, `delete_quiz_media`, `prune_quiz_media`, `reconcile_quiz_media_dirs`, `duplicate_quiz_media_dir`) и `init_quiz_media` с вызовом `set_ios_quiz_media_root`.
  - `src/quiz_media/protocol.rs`: асинхронный обработчик схемы `qhmedia://` (`handle_qhmedia_protocol`) с поддержкой `GET`/`HEAD`/`OPTIONS`, белым списком MIME, проверкой канонических путей и потоковым HTTP `206 Partial Content` `Range` чанками по `256 КиБ` (`PROTOCOL_CHUNK_BYTES`).
  - `src/quiz_media/bundle.rs`: потоковый экспорт/импорт ZIP (`export_quiz_bundle`, `import_quiz_bundle`) через `rfd` на десктопе и Swift FFI на iPadOS.
  - `src/lib.rs`: регистрация протокола `qhmedia` и всех 10 команд `quiz_media` в обоих обработчиках (`#[cfg(target_os = "ios")]` и `#[cfg(not(target_os = "ios"))]`).
  - `tauri.conf.json`: директивы CSP `img-src` и `media-src` включают `qhmedia: http://qhmedia.localhost`.

- **Мост Swift / iPadOS (`host-app/src-tauri/gen/apple/Sources/quest-hub/`):**
  - `ExternalDisplayManager+WebViewBridge.swift`: настраивает `allowsInlineMediaPlayback = true`, `mediaTypesRequiringUserActionForPlayback = []` и `setURLSchemeHandler(QuizMediaSchemeHandler.shared, forURLScheme: "qhmedia")` на внешнем проекторном `WKWebView`.
  - `QuizMediaSchemeHandler.swift`: потокобезопасный `WKURLSchemeHandler` для раздачи `$APP_DATA/quiz-media` на внешнем `WKWebView` с поддержкой HTTP `206` `Range` (`256 КиБ`) и отменой задач.
  - `QuizBundlePicker.swift`: `@_cdecl` FFI (`ios_present_quiz_bundle_picker`, `ios_present_quiz_bundle_share`) поверх `UIDocumentPickerViewController` (`asCopy: true`) и `UIActivityViewController` (popover share sheet).

```mermaid
flowchart LR
    Op["Консоль ведущего (useQuizMode + QuizAdminControls)"] -->|"QuizSyncState + QuizPlaybackSync"| Sync["ProjectorSyncBridge / BroadcastChannel / WKScriptMessageHandler"]
    Sync -->|"postMessage + STATE_SYNC"| Proj["Экран проектора (QuizPresenterView)"]
    Op -->|"invoke(команды quiz_media + bundle)"| Rust["Rust-бэкенд (quiz_media/{mod,protocol,bundle}.rs)"]
    Rust -->|"AppData/quiz-media/ + ZIP .qhquiz"| Disk["Локальный AppData / Файловая система"]
    Rust -->|"qhmedia:// (206 Range)"| OpMedia["Предпросмотр медиа у ведущего"]
    Swift["ExternalDisplayManager+WebViewBridge.swift + QuizMediaSchemeHandler.swift"] -->|"qhmedia:// (206 Range) + встроенный автозапуск"| Proj
    Op -->|"CONFIG_BOX / CONFIG_ALL / HIGHLIGHT_WINNER / LOCK_ALL / RESTORE_STANDBY"| Hub["ESP32 Хаб-приёмник -> Пульты ESP32-C3"]
```

## 6. Локализация

Все строки интерфейса используют `t("key")` через `useT()` с полным соответствием ключей EN/RU в `host-app/src/i18n/en/quiz.ts` и `host-app/src/i18n/ru/quiz.ts` (`modeQuiz` / `modeQuizDesc` в `modes.ts`):

| Ключ | English (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeQuiz` | `Quiz` | `Квиз` |
| `quizInputBuzzerRun` | `First to Buzz (Verbal)` | `На скорость (устный ответ)` |
| `quizInputChoice` | `Choose Option (A–F)` | `Выбор варианта (A–F)` |
| `quizManagePrograms` | `Manage Quiz Programs` | `Программы квиза` |
| `quizProgramManagerTitle` | `Quiz Program Manager` | `Менеджер программ квиза` |
| `quizOpenInput` | `Open Input` | `Открыть приём ответов` |
| `quizRevealAnswer` / `quizLockAndReveal` | `Reveal Answer` / `Lock & Reveal` | `Показать ответ` / `Зафиксировать и показать ответ` |
| `quizLockedInBadge` | `Answer Locked In` | `Ответ зафиксирован` |
| `quizCompleteTitle` | `Quiz complete!` | `Квиз завершён!` |
| `quizPodiumTitle` | `Final Podium` | `Итоговый пьедестал` |
| `quizExportBundle` / `quizImportBundle` | `Export .qhquiz` / `Import .qhquiz` | `Экспорт .qhquiz` / `Импорт .qhquiz` |
| `quizBuzzerAssignBoxesWarning` | `Map teams to button boxes below (or use Auto-Assign 1:1) before starting Buzzer mode.` | `Привяжите команды к кнопкам ниже (или нажмите Авто-распределение 1:1) перед запуском режима с кнопками.` |
| `quizInsufficientBoxesWarning` | `Fewer boxes connected than answer options — use host fallback for missing options.` | `Кнопок меньше, чем вариантов ответа — используйте кнопки ведущего для недостающих.` |
| `quizDefaultFontLabel` / `quizSlideFontLabel` | `Default Slide Font` / `Slide Font` | `Шрифт слайдов по умолчанию` / `Шрифт слайда` |
| `quizFontInheritDefault` / `quizFontActiveBadge` | `Default` / `Active` | `По умолчанию` / `Выбран` |
| `quizFontSearchPlaceholder` | `Search fonts...` | `Поиск шрифта...` |
| `quizFontCatAll` .. `quizFontCatMono` | `All`, `Sans`, `Display`, `Serif`, `Slab`, `Rounded`, `Handwritten`, `Mono` | `Все`, `Гротеск`, `Акцидентные`, `Антиква`, `Брусковые`, `Округлые`, `Рукописные`, `Моноширинные` |

## 7. Ограничения и граничные случаи

- **Политика только локальных медиа:** Режим 11 хранит и воспроизводит исключительно локальные медиафайлы (`QuizMediaSource.Local`); ввод внешних URL `https://` не поддерживается. Загрузка выполняется через нативный `rfd` (настольный Tauri), чанковую IPC-передачу `<= 1 МиБ` (`begin_quiz_media_upload` / `write_quiz_media_chunk` / `finish_quiz_media_upload` на iOS и при выборе через `<input type="file">`) или IndexedDB `media_blobs` (в чистом браузере).
- **Нехватка физических пультов в `Choice`:** Если на слайде задано `N` вариантов (`2–6`), а онлайн меньше `N` неисключённых пультов, `QuizStagePanel` выводит `quizInsufficientBoxesWarning`, привязывает доступные пульты по возрастанию `box.id` к `options[0..M-1]` и оставляет активными кнопки ведущего и горячие клавиши `1`–`6` для всех `N` вариантов.
- **Единый аудиовыход:** Предпросмотр у ведущего в `QuizMediaBar` по умолчанию без звука (`StorageKey.QuizOperatorPreviewMuted`), чтобы избежать эха между консолью ведущего и динамиками проектора `QuizPresenterView`.
- **Совместимость видеокодеков (`WKWebView`):** Видео `.webm` не имеет гарантированного аппаратного декодирования в WebKit на iPadOS; рекомендуются **MP4 (H.264/AAC)** или **MOV**, а при выборе `.webm` выводится предупреждение `quizMediaWebmWarning`.
- **Изоляция `origin` на внешнем `WKWebView` iPadOS:** Релизные сборки загружают `dist/index.html` через `loadFileURL`, поэтому `blob:`-URL изолированы по origin и не воспроизводятся в другом `WKWebView`. Регистрация `QuizMediaSchemeHandler` для `qhmedia://` на внешнем `WKWebView` наряду с `allowsInlineMediaPlayback = true` и `mediaTypesRequiringUserActionForPlayback = []` обеспечивает потоковое воспроизведение общих файлов из `$APP_DATA/quiz-media/` в обоих WebView.

## 8. Чек-лист приемки

- [x] **Регистрация режима и акцент индиго:** `OperatingMode.Quiz = 11` отображается в `ModeSelector`, `RoundControlCenter` оформлен в тонах индиго, а `ProjectorView` рендерит `QuizPresenterView` при `0` подключённых пультов (проверено тестами Vitest и Playwright `quiz-mode.spec.ts`).
- [x] **Полноэкранный `QuizProgramManagerModal` и 3-панельный редактор:** Использует `ModalShell size="fullscreen"` (без плавающего крестика `<X />`, `ConfirmDialog` при несохранённых изменениях, вкладки Настройки и Слайды, 3-панельный `xl+` `SlidePreviewStage`, переключатель `Редактор`/`Предпросмотр` на `< xl`, `6` макетов `QuizSlideLayout`, `28` пресетов `QuizFontFamily` в категоризированной галерее с поиском `SlideFontPicker` и наследованием `slide.font ?? program.defaultFont ?? System`, а также фоны программы/слайдов) (проверено Vitest и Playwright).
- [x] **Матрица очков, таймеров и привязок:** `BuzzerRun` включает `DedicatedPerTeam` + блокировку старта до привязки команд (`!(pointsEnabled && SharedScore)`), `Choice` использует `SharedTeamRotation` (`TeamTurnBanner`) в режиме `Teams`, а переключатели `pointsEnabled` / `timerEnabled` корректно скрывают/сохраняют настройки и показывают «Квиз завершён!» / Итоговый счёт / `QuizPodiumView` (проверено `quizEngine.test.ts`, `quizComponents.test.tsx`, Playwright).
- [x] **Игровой процесс `BuzzerRun`, `Choice` и `MasterPause`:** Оценка одиночного/точного мультивыбора/победы при любом верном в `Choice`, плашка `LockedIn`, блокировки и `Открыть снова` в `BuzzerRun`, `+5с` и `TimeUp`, а также заморозка таймера и медиа при `MasterPause` работают по спецификации (проверено Vitest и Playwright с виртуальными пультами).
- [x] **Локальные медиа и безопасность `.qhquiz` ZIP:** Обработчик `qhmedia://` с HTTP `206` Range (`protocol.rs`, `QuizMediaSchemeHandler.swift`), чанковая IPC-загрузка `<= 1 МиБ`, iOS `QuizBundlePicker.swift`, лимиты архива, защита от обхода путей и зачистка чужих ссылок проходят автотесты (`quizValidators.test.ts`, `quizStorage.test.ts`, `bundle_tests.rs`, `protocol.rs`).
- [ ] **Физические пульты ESP32 и AirPlay на iPad:** Ручная проверка на реальных пультах ESP32-C3 и воспроизведения видео/аудио на внешнем экране AirPlay/HDMI физического iPad.
