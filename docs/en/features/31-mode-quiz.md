# Mode 11: Quiz

> **Status:** Implemented · **Code:** `host-app/src/modes/quiz/`, `host-app/src/components/modes/quiz/`, `host-app/src/components/QuizManager/`, `host-app/src/services/quizStorage.ts`, `host-app/src/services/quizMedia.ts`, `host-app/src/services/quizBundle.ts`, `host-app/src/lib/quizHardwareSync.ts`, `host-app/src-tauri/src/quiz_media/`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager+WebViewBridge.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizMediaSchemeHandler.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizBundlePicker.swift` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md), [05 Configuration](../05_configuration.md), [07 Projector Display](07-projector-display.md)

## 1. Overview

**Quiz** (`OperatingMode.Quiz = 11`, EN: `Quiz` / RU: `Квиз`) is a configurable, slide-deck trivia and party-game mode uniting wireless ESP32-C3 LED button boxes (via the Receiver Hub), the spectator `ProjectorView`, and the operator console on macOS, iPadOS, and Web.

Unlike fixed-format Modes `9` (`GuessMovie`) and `10` (`GuessPicture`), **Mode 11** executes operator-authored **Quiz Programs** (`QuizProgram`) containing ordered **Info Slides** (`QuizInfoSlide`) and **Question Slides** (`QuizQuestionSlide`). Each program configures:

- **Input Mode (`QuizInputMode`):**
  - **`BuzzerRun` (`"buzzer_run"`, *First to Buzz (Verbal)*):** Competitive buzzer rounds where assigned teams or solo players race to press first, with hardware lockouts, optional countdowns, and host adjudication (`Correct` / `Incorrect` / `Reopen Input`).
  - **`Choice` (`"choice"`, *Choose Option (A–F)*):** Multiple-choice rounds (`2–6` color-coded options, default `4`) where active online boxes map deterministically by ascending `box.id` to on-screen options, supporting single-answer, exact multi-select, and any-correct-win rules.
- **Scoring & Timer Toggles (`pointsEnabled`, `QuizScoringMode`, `timerEnabled`):**
  - Programs can score against global tournament teams (`QuizScoringMode.Teams`), accumulate a cooperative single-team score (`QuizScoringMode.SharedScore`), or run score-free (`pointsEnabled: false`) and/or timer-free (`timerEnabled: false`) without losing stored numeric defaults or slide values.
- **Rich Local Media, Slide Layouts, Typography & Portable Packs:**
  - Supports **local-only** image, audio, and video assets (`QuizMediaSource.Local` via `qhmedia://` custom protocol or IndexedDB blobs), `6` configurable `QuizSlideLayout` templates, **`28` offline-bundled `QuizFontFamily` typography presets** across `7` visual categories (`QuizFontCategory`), program/slide background images, portable `.qhquiz` ZIP bundle import/export, a one-click **Project Leaderboard** overlay, and an automatic **End-of-Quiz Podium** (or **Final Score** / **Quiz complete!** screen depending on scoring settings).

## 2. User Experience

- **Operator Console (iPad / Mac):**
  - **Accent Token & Shell Integration:** Styled with an **Indigo** accent (`indigo-500` border/glow classes — unused by Modes `0`–`10`) inside `RoundControlCenter`.
  - **Program Selector & Fullscreen `QuizProgramManagerModal`:**
    - Uses `<ModalShell size="fullscreen" tone="indigo">` (no floating top-right `<X />` cross; closed via footer `Close` button or `Esc`/backdrop with a `ConfirmDialog` unsaved-changes guard on close or program switch that cleans up unconfirmed media uploads).
    - Header actions provide **Export `.qhquiz`** and **Import `.qhquiz`**; the program toolbar provides program selection, **New Program**, **Duplicate**, **Restore Demo Quizzes** (`2` built-in demos: *Classic Buzzer Quiz* and *Multiple Choice Challenge*), and **Delete Program**.
    - **Program Settings Tab (`ProgramSettingsForm`):** Program title, rich-text description (`RichTextEditor`), local-only **Default Presentation Background** (image only), **Default Slide Layout** (`QuizSlideLayout`), **Default Slide Font** (`defaultFont` via categorized & searchable `SlideFontPicker` covering `28` `QuizFontFamily` presets), **Answer Format** (`BuzzerRun` vs `Choice`), **Enable points & scoring** (`pointsEnabled` gating `ScoringMode`, `Default Points`, and `Wrong-Answer Penalty`), **Enable countdown timer** (`timerEnabled` gating `Default Timer (sec)`), plus **Auto-open Input on Question** (`autoOpenInput`), **Hide options until Open Input** (`hideOptionsUntilInputOpen`, shown in `Choice` only), and **Auto-reveal on Correct** (`autoRevealOnCorrect`).
    - **Slides Tab (3-Pane `xl+` Workspace):** `SlideListPanel` (`Add Info Slide`, `Add Question`, up/down reorder, delete confirmation, hidden point/timer badges when disabled) | `SlideEditorForm` (rich-text body/explanation, local question/reveal media pickers, slide background image inheriting program default, `SlideLayoutPicker` with `Default` inheritance, `SlideFontPicker` with `"Default"` inherit card, active font summary pill rendered in its own typeface, bilingual EN/RU keyword search, `8` `QuizFontCategory` filter pills, and a `max-h-64` 2/3-column `"Aa Бб"` specimen grid using `text-xs` on `PressStart2P`, `OptionBuilder` `2–6` options with images, and gated points/timer controls) | live zoomed-out `aspect-[4/3]` `1280×960` `SlidePreviewStage` (with `Question Shown` / `Input Open` / `Reveal Answer` stage preview switcher). Below `xl`, `SlideEditorForm` provides an **Edit** / **In-Game Preview** `SegmentedControl` (`min-h-11`).
  - **Live Stage Control (`QuizStagePanel`):**
    - In Team `BuzzerRun` mode, disables **Start Quiz** and shows a warning `Alert` with inline **Auto-Assign 1:1** or **Configure Teams** actions whenever teams are empty or connected/mock boxes lack team assignments (`isBuzzerMappingIncomplete`).
    - Displays active input mode badge, `QuizStatus` badge, operator slide counter (`Slide N / M`), primary progression controls (`Open Input`, `Reveal Answer` / `Lock & Reveal`, `Next Slide` / `Finish Quiz`, `Previous Slide`), **Reset Quiz** confirmation, and a scrollable **Slide Navigator** jump strip.
  - **Media Playback (`QuizMediaBar`):** Inline Play/Pause, seek slider with elapsed/duration readout, `Replay`, Question/Reveal track switcher, and preview mute toggle (**muted by default** via `StorageKey.QuizOperatorPreviewMuted` so `QuizPresenterView` serves as the authoritative venue audio output).
  - **Timer Overrides (`QuizTimerPanel`):** Shown only when `timerEnabled` is on and slide/remaining duration `> 0` (or `TimeUp`), providing `Pause Timer` / `Resume Timer`, `Reset Timer`, `+5s`, and `Reopen Input` on timeout.
  - **Adjudication & Overrides (`QuizAdjudicationPanel`):**
    - In `BuzzerRun`: shows `Accepted Answer` host hint, buzzed team/box spotlight with `Correct` / `Incorrect` / `Reopen Input`, clickable fallback responder buttons, and manual `-50 / +50 / +100` score buttons (when `pointsEnabled`).
    - In `Choice`: shows clickable option buttons (`1`–`6` keyboard shortcuts active during `InputOpen`), mapped `Box #N` badges, correct markers, multi-select / `Any Correct Wins` indicator badges, and manual score adjustment (when `pointsEnabled`).
  - **Leaderboard Controls:** `Project Leaderboard` toggle and `Standings` (`ModalId.Leaderboard`) button appear in `QuizAdminControls` only when `pointsEnabled && scoringMode === QuizScoringMode.Teams`.
  - **Hardware-Free & Fallback Control:** Fully playable with `0` physical boxes via host UI buttons, `1`–`6` keyboard shortcuts, and Test Mode mock boxes (`emulate_button_press`).

- **Spectator Projector (`QuizPresenterView`):**
  - Exempt from the `awaitingConnections` empty state in `ProjectorView.tsx` alongside `GuessMovie` and `GuessPicture`.
  - **Typography & Tailwind v4 Inheritance (`QuizPresenterView`):** Resolves `slide.font ?? program.defaultFont ?? QuizFontFamily.System` (`slideFont` in `QuizSyncState`) and applies `data-slide-font={activeFont}` with `style={{ fontFamily: getQuizFontFamilyCss(activeFont) }}` on the presenter root container. Slide titles, prompts, `FormattedText` bodies/explanations, option labels, and finish headings omit `font-sans` so they inherit `activeFontCss`, whereas HUD badges, option letters (`A`–`F`), `Box #N` pills, and timer readouts explicitly retain `font-mono tabular-nums` for crisp alignment.
  - **Background Resolution:** Resolves `slide.background ?? program.defaultBackground` first, falling back to global `StorageKey.ProjectorBg` (`projectorBgImage`), overlaid with a translucent readability scrim (`bg-background/70 dark:bg-black/60 backdrop-blur-[2px]`).
  - **Idle Screen:** Displays program title and `quizAwaitingStartHint`.
  - **`InfoSlide` View:** Renders spoiler-free `Slide N · Info` badge, title, formatted `RichTextEditor` body (`FormattedText`), and optional `QuizMediaStage` across the selected `QuizSlideLayout`.
  - **`QuestionSlide` View:**
    - Header strip displays spoiler-free `Slide N` (intentionally omits total `/ M`), optional point value badge (`pointsEnabled`), shared score badge (`pointsEnabled && SharedScore`), and animated countdown bar (`timerEnabled && timerDurationMs > 0`).
    - Renders question prompt, `QuizMediaStage` (image, animated audio equalizer, or inline video), status callouts (`Buzzed In!` spotlight, `Answer Locked In` badge for `QuizStatus.LockedIn`, `Time Up` badge), `QuizOptionGrid` (`2–6` options or `Options hidden until Input Open` placeholder), and `RevealAnswer` callout (`Correct!` / `Incorrect` badge, `acceptedAnswer`, `FormattedText` `explanation`, and optional `revealMedia`).
  - **Project Leaderboard Overlay (`QuizLeaderboardOverlay`):** Full-screen standings overlay toggled by the host (hidden automatically if `!pointsEnabled` or `SharedScore`).
  - **End-of-Quiz Screens (`QuizStatus.Finished`):**
    - `!pointsEnabled`: clean **"Quiz complete!"** (`quizCompleteTitle` / `quizCompleteSubtitle`) card.
    - `pointsEnabled && SharedScore`: **Final Score** card displaying `sharedScore`.
    - `pointsEnabled && Teams`: **Final Podium** (`QuizPodiumView`) showing `1st`, `2nd`, `3rd` placed columns (`2nd` left, `1st` center, `3rd` right keyed by index on ties) plus a scrollable rank list for 4th+.

- **Hardware & Audio Feedback:**
  - **LED Choreography (`createQuizHardwareSync` in `host-app/src/lib/quizHardwareSync.ts`):** Uses existing Receiver Hub v2 ASCII commands (`CONFIG_BOX`, `CONFIG_ALL`, `SET_COLOR`, `HIGHLIGHT_WINNER`, `LOCK_ALL`, `RESTORE_STANDBY` — **zero firmware changes required**) with per-box diff caching and monotonic `syncEpoch` cancellation:

| Stage / Event | `BuzzerRun` Hardware State | `Choice` Hardware State |
| :--- | :--- | :--- |
| **`InfoSlide`** | `CONFIG_ALL` indigo ambient `(30, 41, 82)` `BREATHING`, locked (`true`) | `CONFIG_ALL` indigo ambient `(30, 41, 82)` `BREATHING`, locked (`true`) |
| **`ShowQuestion`** | Eligible assigned/solo boxes locked `STILL` in team/box RGB; locked-out/unassigned/offline boxes locked `(0,0,0)` | `options[0..N-1]` mapped boxes locked `STILL` in option colors; extra/offline boxes locked `(0,0,0)` |
| **`InputOpen`** | Eligible boxes unlocked `BREATHING` in team/box RGB; `lockedOutIds` locked `(0,0,0)` | Mapped boxes unlocked `BREATHING` (or `STILL` if already toggled) in option colors; extra boxes locked `(0,0,0)` |
| **`Buzzed` / `LockedIn`** | `HIGHLIGHT_WINNER:<box_id>:<team_rgb>` (or `LOCK_ALL` if host-clicked with no box) | Single-pick / `allowSingleCorrectWin`: `HIGHLIGHT_WINNER:<box_id>:<opt_rgb>`; Multi-select (`correctCount >= 2`): `SET_COLOR:<id>:<rgb>:STILL` (selected) / `BREATHING` (deselected) while staying unlocked |
| **`TimeUp`** | `LOCK_ALL` | `LOCK_ALL` (preserves recorded selections for Reveal) |
| **`RevealAnswer`** | Winning box `PULSE` green `(0,255,0)` if correct or `STILL` red `(255,0,0)` if incorrect, locked; others locked `(0,0,0)` | Correct option box(es) `PULSE` green `(0,255,0)` locked; wrong chosen option box(es) `STILL` red `(255,0,0)` locked; others locked `(0,0,0)` |
| **Finish / Reset / Exit** | `RESTORE_STANDBY` + `reapplyStandbyColors()` | `RESTORE_STANDBY` + `reapplyStandbyColors()` |

  - **Web Audio Cues (`soundEngine.playSfx`):** `SoundEffectType.RoundStart` on `Open Input` (or `autoOpenInput`), `SoundEffectType.Buzzer` on buzz or `Choice` lock-in, `SoundEffectType.Correct` on correct adjudication/reveal, `SoundEffectType.Incorrect` on incorrect adjudication/reveal, `SoundEffectType.TimerTick` on timer expiration, and `SoundEffectType.RoundWin` when advancing past the last slide into `Finished`.

## 3. Rules & Behaviour

### 3.1. Finite State Machine (`QuizStatus`)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> InfoSlide: startQuiz() [slide.type == info]
    Idle --> ShowQuestion: startQuiz() [slide.type == question && !autoOpenInput]
    Idle --> InputOpen: startQuiz() [slide.type == question && autoOpenInput]

    InfoSlide --> InfoSlide: nextSlide() / prevSlide() [info]
    InfoSlide --> ShowQuestion: nextSlide() / prevSlide() [question]
    InfoSlide --> Finished: nextSlide() [last slide]

    ShowQuestion --> InputOpen: openInput()
    ShowQuestion --> RevealAnswer: revealAnswer() [host skip]

    InputOpen --> Buzzed: Box PRESSED or Host Click [BuzzerRun]
    InputOpen --> LockedIn: Option Pick [Choice single or allowSingleCorrectWin]
    InputOpen --> RevealAnswer: lockAndReveal() [Choice multi-select]
    InputOpen --> TimeUp: countdown == 0s [LOCK_ALL]

    Buzzed --> RevealAnswer: handleCorrect() [autoRevealOnCorrect] or revealAnswer()
    Buzzed --> InputOpen: handleIncorrect() -> reopenInput() [unlocked remain]
    Buzzed --> RevealAnswer: handleIncorrect() [none unlocked]

    LockedIn --> RevealAnswer: revealAnswer()
    TimeUp --> InputOpen: +5s & reopenInput()
    TimeUp --> RevealAnswer: revealAnswer()

    RevealAnswer --> InfoSlide: nextSlide() [info]
    RevealAnswer --> ShowQuestion: nextSlide() [question]
    RevealAnswer --> Finished: nextSlide() [last slide]

    Finished --> Idle: resetQuiz()

    note right of ShowQuestion
        LeaderboardOverlay toggles independently
        when pointsEnabled && Teams.
        MasterPause freezes timer and media in any state.
    end note
```

### 3.2. Input, Scoring & Button Assignment (`getAssignmentMode`)

For `OperatingMode.Quiz`, `getAssignmentMode` (`host-app/src/modes/config.ts`) resolves button assignment directly from the active program's `inputMode`, `scoringMode`, and `pointsEnabled` — ignoring the global `GameFormat` selector:

| `QuizInputMode` | Condition (`pointsEnabled`, `QuizScoringMode`) | Effective `ButtonAssignmentMode` | Operator Mapping & Turn Controls |
| :--- | :--- | :--- | :--- |
| **`BuzzerRun`** | `!(pointsEnabled && SharedScore)` *(Teams or Points OFF)* | **`DedicatedPerTeam`** | Matches `GuessMovie`/`GuessPicture`: `DeviceGrid` renders `<QuickAssignmentToolbar />` and `<DeviceCardHeader />` team `<Select>` dropdowns; `QuizStagePanel` gates `Start Quiz` on `isBuzzerMappingIncomplete`. |
| **`BuzzerRun`** | `pointsEnabled && SharedScore` | **`SoloIndividual`** | Each eligible box acts as an independent responder (`box-<id>`) feeding the single `sharedScore` counter. |
| **`Choice`** | `pointsEnabled && Teams` | **`SharedTeamRotation`** | Active online non-excluded boxes map by ascending `box.id` to `options[0..N-1]`. `DeviceGrid` renders Quest Hub's standard `<TeamTurnBanner hideAutoAdvance hideLeaderboardButton />` (no custom target selector). |
| **`Choice`** | `!pointsEnabled` or `SharedScore` | **`SoloIndividual`** | Boxes map by ascending `box.id` to `options[0..N-1]` without team rotation. |

- **Distinct Option Colors:** `buildOptionColors` draws sequentially from `getDistinctPaletteColors(selectedPaletteId)` (`host-app/src/data/palettes.ts`).
- **Disabling Points or Timer Cleanly:** Setting `pointsEnabled: false` or `timerEnabled: false` keeps `defaultPoints`, `defaultPenalty`, `defaultTimerSeconds`, and per-slide numeric values intact in storage while suppressing scoring mutations (`getSlidePoints`/`getSlidePenalty` return `0`), timer activation (`getSlideTimerMs` returns `0`), and score/timer UI surfaces.

### 3.3. `BuzzerRun` Mechanics

1. On `Open Input` (or immediately on slide entry when `autoOpenInput: true`), eligible non-locked-out boxes unlock in `BREATHING` team/box colors, `SoundEffectType.RoundStart` plays, and the countdown timer starts (if `timerEnabled` and duration `> 0`).
2. First `BoxEventStatus.Pressed` (or host fallback click) pauses the timer and media, plays `SoundEffectType.Buzzer`, fires `HIGHLIGHT_WINNER`, and enters `QuizStatus.Buzzed`.
3. **Host Adjudication (`hasAdjudicatedSlideRef` prevents double-scoring):**
   - **`Correct`:** Awards `getSlidePoints(slide, program)` (`0` if `!pointsEnabled`, clamped `>= 0` in `useQuizScoring`), plays `SoundEffectType.Correct`, and transitions to `RevealAnswer` when `autoRevealOnCorrect` is `true` (or updates LEDs to reveal state while staying in `Buzzed` if `false`).
   - **`Incorrect`:** Deducts `getSlidePenalty(slide, program)` (clamped so score never drops below `0`), appends the responder to `lockedOutIds`, plays `SoundEffectType.Incorrect`, and either exposes `Reopen Input` (if `areAnyUnlockedRespondersRemaining` is `true`) or enters `RevealAnswer` (`isLastSlideCorrect: false`) when no unlocked responders remain.

### 3.4. `Choice` Mechanics & Multi-Correct Rules

Let `correctCount = (slide.options ?? []).filter(o => o.isCorrect).length`:

- **Single Lock-In (`correctCount <= 1 || slide.allowSingleCorrectWin === true`):** First option press (box, UI click, or `1`–`6` key) pauses timer and media, plays `SoundEffectType.Buzzer`, highlights the picked box, and transitions to `QuizStatus.LockedIn` until the host clicks **Reveal Answer**.
- **Multi-Select (`correctCount >= 2 && !slide.allowSingleCorrectWin`):** Pressing an option toggles its ID in `selectedOptionIds` and updates that box's LED (`STILL` when selected, `BREATHING` when deselected) without locking any option box until the host clicks **Lock & Reveal** or the timer expires (`TimeUp`).
- **Evaluation (`evaluateChoiceSelection`):** On `revealAnswer()`, if `allowSingleCorrectWin === true`, selecting **any** `isCorrect` option counts as correct; otherwise requires an exact set match (`selectedSet == correctSet`). Scores apply to `QUIZ_SHARED_SCORE_ID` (`SharedScore`) or `activeTeamTurnId ?? sessionTeams[0]?.id` (`Teams`) when `pointsEnabled` is `true`.

### 3.5. Option Visibility, Countdown Timer & Media Lifecycle

- **`hideOptionsUntilInputOpen`:** Defaults to `false`. When `true` in `Choice` mode, `optionsVisible` is `false` during `QuizStatus.ShowQuestion` and reveals on `InputOpen` (and on `SlidePreviewStage` when switching preview stage).
- **Anchor-Based Timer (`useQuizTimer`):** Computes remaining time from `(timerRemainingMs, timerAnchorAt, Date.now())` without putting `displayRemainingMs` in effect dependencies. Supports `pause`, `start`, `reset`, and `addTime(+5s)`. Reaching `0` during `InputOpen` fires `LOCK_ALL`, `SoundEffectType.TimerTick`, and `QuizStatus.TimeUp`.
- **Authoritative Media Playback (`useQuizPlayback`):** Emits `QuizPlaybackSync` only on explicit transitions (`setTrackAndAsset`, `play`, `pause`, `seek`, `replay`, `freezeForMasterPause`, `resumeFromMasterPause`) with monotonic `commandSeq`. Both `QuizMediaBar` and `QuizMediaStage` sync to `positionSec + (now - anchorEpochMs) * playbackRate` (`0.35 s` drift tolerance checked every `1000 ms` on `QuizMediaStage`).
- **`MasterPause` Invariant:** Toggling `isMasterPaused` pauses both `useQuizTimer` (remembering whether it was running) and `useQuizPlayback` (`freezeForMasterPause`), resuming cleanly when cleared.

## 4. Configuration & Persistence

### 4.1. Data Model & Sync Payloads

| Type / Store | Identifier / Key | Fields / Structure | Storage / Scope |
| :--- | :--- | :--- | :--- |
| **`QuizProgram`** | `programs[]` | `id`, `title`, `description?` (sanitized HTML), `defaultBackground?`, `defaultLayout?`, `defaultFont?`, `inputMode`, `scoringMode`, `pointsEnabled`, `timerEnabled`, `defaultPoints` (`100`), `defaultPenalty` (`0`), `defaultTimerSeconds` (`20`), `hideOptionsUntilInputOpen` (`false`), `autoRevealOnCorrect` (`true`/`false`), `autoOpenInput` (`false`), `slides: QuizSlide[]`, `createdAt`, `updatedAt`, `isBuiltIn?` | `IndexedDB` (`quest_hub_quiz_db`, store `programs`) + `localStorage` fallback |
| **`QuizInfoSlide`** | `type === "info"` | `id`, `type: "info"`, `title`, `body?` (sanitized HTML), `media?`, `background?`, `layout?` (`QuizSlideLayout`), `font?` (`QuizFontFamily`) | Nested inside `QuizProgram.slides` |
| **`QuizQuestionSlide`** | `type === "question"` | `id`, `type: "question"`, `prompt`, `media?`, `background?`, `layout?`, `font?`, `options?: QuizOption[]` (`2..6` in `Choice`), `acceptedAnswer?`, `explanation?` (sanitized HTML), `revealMedia?`, `points?`, `penaltyPoints?`, `timerSeconds?`, `allowSingleCorrectWin?: boolean` | Nested inside `QuizProgram.slides` |
| **`QuizOption`** | `slide.options[]` | `id`, `label?`, `image?: QuizMediaAsset`, `isCorrect: boolean` | Nested inside `QuizQuestionSlide` |
| **`QuizMediaAsset`** | `media` / `revealMedia` / `background` / `image` | `id`, `kind` (`"image"` \| `"audio"` \| `"video"`), `source` (`QuizMediaSource.Local` = `"local"` **only**), `url` (`qhmedia://localhost/<programId>/<assetId>.<ext>`), `mimeType`, `fileName`, `byteSize`, `durationSec?` | Metadata in `QuizProgram`; bytes in `$APP_DATA/quiz-media/<programId>/` (Tauri) or IndexedDB `media_blobs` (Web) |
| **`QuizPlaybackSync`** | `syncState.playback` | `track` (`"question"` \| `"reveal"`), `assetId`, `isPlaying`, `positionSec`, `anchorEpochMs`, `playbackRate`, `commandSeq` | Ephemeral in `QuizSyncState` (`v: 2`) |
| **`QuizSyncState`** | `GameStateSync.quiz` | `programId`, `programTitle`, `inputMode`, `scoringMode`, `pointsEnabled`, `timerEnabled`, `sharedScore`, `status`, `slideIndex`, `totalSlides`, `currentSlide` (slim active slide only), `backgroundAsset`, `slideLayout`, `slideFont`, `optionsVisible`, `mappedOptionBoxes`, `optionColors`, `selectedOptionIds`, `buzzedTeamId`, `lockedOutIds`, `timerDurationMs`, `timerRemainingMs`, `timerAnchorAt`, `playback`, `showLeaderboard`, `isLastSlideCorrect`, `podiumEntries` | `GameStateSync` (`v: 2`) via `BroadcastChannel` + Tauri + iOS `WKScriptMessageHandler` |
| **Storage Keys** | `StorageKey` enum | `QuizDbName = "quest_hub_quiz_db"`, `QuizProgramsFallback = "quest_hub_quiz_programs_v1"`, `QuizActiveProgramId = "quest_hub_quiz_active_program_v1"`, `QuizActiveInputMode = "quest_hub_quiz_active_input_mode_v1"`, `QuizOperatorPreviewMuted = "quest_hub_quiz_operator_muted_v1"` | `host-app/src/types/enums.ts` |

### 4.2. Portable `.qhquiz` ZIP Bundle Format & Limits

Exporting a `QuizProgram` produces `<slug>.qhquiz` (standard ZIP):

```text
my-quiz-pack.qhquiz (ZIP)
├── manifest.json          # Schema version ("1.0"), QuizProgram metadata + slides (local media rewritten to media/<assetId>.<ext>)
└── media/
    ├── <assetId-1>.jpg
    ├── <assetId-2>.mp3
    └── <assetId-3>.mp4
```

- **Security Limits & Sanitization (`quiz_media/mod.rs`, `quiz_media/bundle.rs`, `jsonValidators.ts`, `quizBundle.ts`):**
  - `manifest.json` max **`10 MiB`**, single media entry max **`250 MiB`**, total uncompressed archive max **`1 GiB`**, max **`500`** archive entries.
  - Rejects symlinks, `..` traversal, `\` separators, NUL bytes, leading `/`, Windows drive prefixes, non-allowlisted file extensions, and unexpected archive paths outside `manifest.json` / `media/<assetId>.<ext>`.
  - Rewrites `media/<assetId>.<ext>` to a freshly generated `qhmedia://localhost/<newProgramId>/<assetId>.<ext>` and runs `validate_manifest_qhmedia_refs` + `stripForeignLocalMedia` so crafted manifests cannot reference assets belonging to another program.
  - `validateQuizProgram` and `validateQuizSlide` (`host-app/src/lib/jsonValidators.ts`) validate `defaultFont` and per-slide `font` against `VALID_QUIZ_FONT_FAMILIES` (`Object.values(QuizFontFamily)`), rejecting `.qhquiz` manifests or stored payloads containing unknown font strings while preserving omitted (`undefined`) values cleanly.

## 5. Technical Architecture

- **Frontend (`host-app/src/`):**
  - `types/enums.ts`, `modes/types.ts`, `modes/config.ts`, `modes/registry.ts`: `OperatingMode.Quiz = 11`, Indigo accent tokens, `Quiz*` enums (`QuizFontFamily`, `QuizFontCategory`, `QuizSlideLayout`, etc.), `getAssignmentMode`, `getButtonDisplayLabel`.
  - `modes/quiz/`: `index.ts` (`useQuizMode`), `engine.ts` (pure box-to-option mapping, choice/buzzer resolution, scoring helpers, leaderboard), `fonts.ts` (`QUIZ_FONT_ORDER`, `QUIZ_FONT_CATEGORY_ORDER`, `QUIZ_FONT_META`, `QUIZ_FONT_FAMILIES`, `getQuizFontFamilyCss`), `defaults.ts` (2 seeded built-in demos), `useQuizPrograms.ts`, `useQuizRoundActions.ts`, `useQuizScoring.ts`, `useQuizTimer.ts`, `useQuizPlayback.ts`, `useQuizHardwareBridge.ts`, `useResolvedQuizMedia.ts`.
  - `components/modes/quiz/`: `admin-controls.tsx`, `QuizStagePanel.tsx`, `QuizTimerPanel.tsx`, `QuizMediaBar.tsx`, `QuizAdjudicationPanel.tsx`, `presenter-view.tsx`, `QuizMediaStage.tsx`, `QuizOptionGrid.tsx`, `QuizLeaderboardOverlay.tsx`, `QuizPodiumView.tsx`.
  - `components/QuizManager/`: `quiz-program-manager-modal.tsx`, `useQuizManagerState.ts`, `ProgramSettingsForm.tsx`, `SlideListPanel.tsx`, `SlideEditorForm.tsx`, `SlideLayoutPicker.tsx`, `SlideFontPicker.tsx`, `SlidePreviewStage.tsx`, `QuizMediaPicker.tsx`, `OptionBuilder.tsx`, `OptionalTimerCard.tsx`.
  - `index.css` & `tauri.conf.json`: Bundles `20` `@fontsource-variable/*` and `7` `@fontsource/*` Latin+Cyrillic offline font packages (`27` bundled + `System` fallback = `28` presets) directly in Vite assets with zero external Google Fonts requests, complying with `font-src 'self' data:;`.
  - `services/`: `quizStorage.ts` (`quest_hub_quiz_db` IndexedDB + `localStorage` fallback), `quizMedia.ts` (desktop native pick, `<= 1 MiB` raw IPC chunked upload, IndexedDB blob fallback, media lifecycle & pruning), `quizBundle.ts` (Tauri native + `fflate` web `.qhquiz` ZIP).
  - `components/ProjectorView.tsx` & `DeviceGrid.tsx`: Empty-state exemption + quiz background scrim in `ProjectorView`; `TeamTurnBanner` (`hideAutoAdvance`, `hideLeaderboardButton`) vs `QuickAssignmentToolbar` routing in `DeviceGrid`.

- **Native Rust Backend (`host-app/src-tauri/`):**
  - `src/quiz_media/mod.rs`: Managed `$APP_DATA/quiz-media/<program_id>/` lifecycle (`pick_and_import_quiz_media`, `begin_quiz_media_upload`, `write_quiz_media_chunk`, `finish_quiz_media_upload`, `delete_quiz_media`, `prune_quiz_media`, `reconcile_quiz_media_dirs`, `duplicate_quiz_media_dir`) + `init_quiz_media` calling `set_ios_quiz_media_root`.
  - `src/quiz_media/protocol.rs`: Asynchronous `qhmedia://` URI scheme handler (`handle_qhmedia_protocol`) with `GET`/`HEAD`/`OPTIONS`, MIME allowlist, canonical path-traversal checks, and HTTP `206 Partial Content` `Range` streaming capped at `256 KiB` (`PROTOCOL_CHUNK_BYTES`).
  - `src/quiz_media/bundle.rs`: Streaming ZIP export/import (`export_quiz_bundle`, `import_quiz_bundle`) using `rfd` on desktop and Swift FFI on iPadOS.
  - `src/lib.rs`: Registers `qhmedia` protocol and all 10 `quiz_media` commands in both `#[cfg(target_os = "ios")]` and `#[cfg(not(target_os = "ios"))]` handlers.
  - `tauri.conf.json`: CSP `img-src` and `media-src` include `qhmedia: http://qhmedia.localhost`.

- **Swift / iPadOS Bridge (`host-app/src-tauri/gen/apple/Sources/quest-hub/`):**
  - `ExternalDisplayManager+WebViewBridge.swift`: Configures `allowsInlineMediaPlayback = true`, `mediaTypesRequiringUserActionForPlayback = []`, and `setURLSchemeHandler(QuizMediaSchemeHandler.shared, forURLScheme: "qhmedia")` on the external projector `WKWebView`.
  - `QuizMediaSchemeHandler.swift`: Thread-safe `WKURLSchemeHandler` serving `$APP_DATA/quiz-media` on the external `WKWebView` with HTTP `206` `Range` support (`256 KiB` chunks) and task cancellation.
  - `QuizBundlePicker.swift`: `@_cdecl` FFI (`ios_present_quiz_bundle_picker`, `ios_present_quiz_bundle_share`) wrapping `UIDocumentPickerViewController` (`asCopy: true`) and `UIActivityViewController` popover share sheet.

```mermaid
flowchart LR
    Op["Operator Console (useQuizMode + QuizAdminControls)"] -->|"QuizSyncState + QuizPlaybackSync"| Sync["ProjectorSyncBridge / BroadcastChannel / WKScriptMessageHandler"]
    Sync -->|"postMessage + STATE_SYNC"| Proj["Spectator Projector (QuizPresenterView)"]
    Op -->|"invoke(quiz_media + bundle commands)"| Rust["Rust Backend (quiz_media/{mod,protocol,bundle}.rs)"]
    Rust -->|"AppData/quiz-media/ + .qhquiz ZIP"| Disk["Local AppData / Filesystem"]
    Rust -->|"qhmedia:// (206 Range)"| OpMedia["Operator Media Preview"]
    Swift["ExternalDisplayManager+WebViewBridge.swift + QuizMediaSchemeHandler.swift"] -->|"qhmedia:// (206 Range) + inline autoplay"| Proj
    Op -->|"CONFIG_BOX / CONFIG_ALL / HIGHLIGHT_WINNER / LOCK_ALL / RESTORE_STANDBY"| Hub["ESP32 Receiver Hub -> ESP32-C3 Boxes"]
```

## 6. Localization

All UI strings use `t("key")` via `useT()` with 1:1 EN/RU parity in `host-app/src/i18n/en/quiz.ts` and `host-app/src/i18n/ru/quiz.ts` (`modeQuiz` / `modeQuizDesc` in `modes.ts`):

| Key | English (`en`) | Russian (`ru`) |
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

## 7. Limitations & Edge Cases

- **Local-Only Media Policy:** Mode 11 exclusively stores and plays local media (`QuizMediaSource.Local`); external `https://` media URL entry is not supported. All uploads run through native `rfd` file copy (desktop Tauri), `<= 1 MiB` raw IPC chunked upload (`begin_quiz_media_upload` / `write_quiz_media_chunk` / `finish_quiz_media_upload` on iOS/Web file inputs), or IndexedDB `media_blobs` (pure browser fallback).
- **Fewer Physical Boxes Than Options (`Choice`):** When a question defines `N` options (`2–6`) and fewer than `N` active non-excluded boxes are online, `QuizStagePanel` shows `quizInsufficientBoxesWarning`, maps available boxes in ascending `box.id` order to `options[0..M-1]`, and keeps host click buttons + keyboard `1`–`6` shortcuts active for all `N` options.
- **Single-Output Audio Policy:** Operator preview in `QuizMediaBar` defaults to muted (`StorageKey.QuizOperatorPreviewMuted`) so `QuizPresenterView` provides unmuted venue playback without double-audio echo.
- **Video Codec Compatibility (`WKWebView`):** `.webm` streams lack universal hardware/WebKit decode on iPadOS; **MP4 (H.264/AAC)** or **MOV** are recommended, and selecting `.webm` displays `quizMediaWebmWarning`.
- **iPadOS External `WKWebView` Origin Isolation:** Release builds load `dist/index.html` via `loadFileURL`, so `blob:` URLs are origin-isolated and cannot play across WebViews. Registering `QuizMediaSchemeHandler` for `qhmedia://` on the external `WKWebView` alongside `allowsInlineMediaPlayback = true` and `mediaTypesRequiringUserActionForPlayback = []` ensures both WebViews stream identical `$APP_DATA/quiz-media/` files.

## 8. Acceptance Checklist

- [x] **Mode Registration & Indigo Accent:** `OperatingMode.Quiz = 11` appears in `ModeSelector`, `RoundControlCenter` renders with Indigo accent, and `ProjectorView` renders `QuizPresenterView` with `0` connected boxes (verified via Vitest + Playwright `quiz-mode.spec.ts`).
- [x] **Fullscreen `QuizProgramManagerModal` & 3-Pane Editor:** Uses `ModalShell size="fullscreen"` (no floating `<X />` cross, dirty-state `ConfirmDialog`, Settings & Slides tabs, 3-pane `xl+` `SlidePreviewStage`, `< xl` `Edit`/`In-Game Preview`, `6` `QuizSlideLayout` options, `28` `QuizFontFamily` presets in categorized/searchable `SlideFontPicker` with `slide.font ?? program.defaultFont ?? System` inheritance, and program/slide backgrounds) (verified via Vitest + Playwright).
- [x] **Scoring, Timer & Assignment Matrix:** `BuzzerRun` enforces `DedicatedPerTeam` + setup guard in Team mode (`!(pointsEnabled && SharedScore)`), `Choice` uses `SharedTeamRotation` (`TeamTurnBanner`) in `Teams` mode, and `pointsEnabled` / `timerEnabled` toggles cleanly hide/preserve settings and render `"Quiz complete!"` / `Final Score` / `QuizPodiumView` appropriately (verified via `quizEngine.test.ts`, `quizComponents.test.tsx`, Playwright).
- [x] **`BuzzerRun` & `Choice` Gameplay + `MasterPause`:** Single/multi-correct/any-correct-win `Choice` evaluation, `LockedIn` banner, `BuzzerRun` lockouts + `Reopen Input`, `+5s` timer & `TimeUp`, and `MasterPause` freeze of timer and media all operate as specified (verified via Vitest + Playwright mock boxes).
- [x] **Local-Only Media & `.qhquiz` ZIP Security:** `qhmedia://` HTTP `206` Range protocol (`protocol.rs`, `QuizMediaSchemeHandler.swift`), `<= 1 MiB` chunked IPC upload, iOS `QuizBundlePicker.swift`, and `.qhquiz` archive bounds/path-traversal/foreign-ref stripping pass automated tests (`quizValidators.test.ts`, `quizStorage.test.ts`, `bundle_tests.rs`, `protocol.rs`).
- [ ] **Physical ESP32 Hardware & iPad AirPlay Media Playback:** Manual on-device verification of physical ESP32-C3 LED choreography and external AirPlay/HDMI `WKWebView` video/audio playback on physical iPad hardware.
