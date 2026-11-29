# Gameplay Mechanics & Game Modes Specification

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.7  
> **Platforms**: iPadOS (iOS 17+), macOS, ESP32-WROOM-32 (Hub), ESP32-C3 SuperMini (Button Boxes)

---

## 1. Core Game Loop & Finite State Machine (FSM)

The Hello Party Quest engine operates as a deterministic, event-driven finite state machine. All 12 game modes transition across standardized round states (`RoundStatus` or mode-specific enums such as `QuizStatus`), handling user input, physical hardware lockouts, timers, and scoring in real time.

```mermaid
stateDiagram-v2
    [*] --> Idle: Host App Launch / Reset
    
    Idle --> Waiting: Start Round (FastestFinger / Elimination)
    Idle --> Active: Start Round (FirstWin / Simon / ColorMatch / WhackMole)
    Idle --> Guessing: Start Stage (GuessMovie / GuessPicture)
    
    state Waiting {
        [*] --> RedLight
        RedLight --> FalseStartDetected: Button Press
        FalseStartDetected --> Disqualified: Lock Hardware & Play Penalty SFX
        RedLight --> GreenLight: Random Delay (1.5s - 5.0s)
    }
    
    Waiting --> Active: GreenLight (GO Signal Fired)
    
    state Active {
        [*] --> TimerRunning
        TimerRunning --> Checking: First Player Buzz (FirstWin)
        TimerRunning --> StepEvaluated: Memory Input (Simon) / Color Hit (ColorMatch)
        TimerRunning --> MoleWhacked: Target Hit (WhackMole)
        TimerRunning --> SafeOrBoom: Press Registered (HotPotato)
        TimerRunning --> AllPressed: Final Player Locks In (PressAll)
        TimerRunning --> TimeExpired: Countdown Reaches Zero
    }
    
    state Guessing {
        [*] --> ClueRevealed
        ClueRevealed --> Buzzed: Team Press Buzzer
    }
    
    state Buzzed {
        [*] --> OperatorDecision
        OperatorDecision --> RoundSuccess: Host Confirms Correct (+Pts)
        OperatorDecision --> LockoutPenalty: Host Confirms Incorrect
    }
    
    LockoutPenalty --> Guessing: Advance Stage & Lockout Team
    LockoutPenalty --> RoundFailed: All Teams Failed / Max Stage Reached
    
    Checking --> Finished: Lock Other Boxes & Confirm Winner
    MoleWhacked --> Active: Spawn Next Mole (Target < Limit)
    MoleWhacked --> Finished: Score Limit Reached
    StepEvaluated --> Finished: Sequence Completed or Failed
    SafeOrBoom --> Finished: Bomb Triggered or All Safe Pressed
    AllPressed --> Finished: All Active Devices Recorded
    TimeExpired --> Finished: Timeout Registered
    RoundSuccess --> Finished: Reveal Full Poster / Image
    RoundFailed --> Finished: Reveal Solution
    
    Finished --> Leaderboard: Compute Grand Prix Tiers / Update Scores
    Leaderboard --> Idle: Reset / Select Next Format
```

---

## 2. Summary Table of All 12 Game Modes

| ID | System Enum | Mode Name (EN) | Assignment Strategy | Team Support | Win Condition / Rule | Default Limit |
| :-: | :--- | :--- | :--- | :---: | :--- | :--- |
| **0** | `OperatingMode.Simple` | **Direct Emulation** | `DIRECT_EMULATION` | ❌ | Standalone macro triggers without lockouts | Infinite |
| **1** | `OperatingMode.FirstWin` | **Buzzer Duel** | `DEDICATED_PER_TEAM` / `SOLO` | ✔️ | First player to buzz locks out all opponents | 1 Round |
| **2** | `OperatingMode.PressAll` | **All-Press Challenge** | `SHARED_TEAM_ROTATION` / `SOLO` | ✔️ | Every participant must press once to complete round | 1 Round |
| **3** | `OperatingMode.ColorMatch` | **Color Match** | `SHARED_TEAM_ROTATION` / `SOLO` | ✔️ | Match screen target color to physical LED buttons | 5 Rounds (1–50) |
| **4** | `OperatingMode.Simon` | **Simon Says** | `SHARED_TEAM_ROTATION` / `SOLO` | ✔️ | Memorize and repeat progressive light sequences | Step Growth (+1/rnd) |
| **5** | `OperatingMode.HotPotato` | **Hot Potato** | `SOLO_INDIVIDUAL` | ✔️ | Press safe boxes; avoid the hidden "bomb" box | 1 Round |
| **6** | `OperatingMode.FastestFinger` | **Fastest Finger** | `DEDICATED_PER_TEAM` / `SOLO` | ✔️ | Wait for random GO; false starts disqualify | 5 Rounds (1–50) |
| **7** | `OperatingMode.WhackMole` | **Whack-a-Mole** | `SHARED_TEAM_ROTATION` / `SOLO` | ✔️ | Tap the randomly illuminated box before timeout | 10 Hits / 60s |
| **8** | `OperatingMode.Elimination` | **Elimination** | `DEDICATED_PER_TEAM` / `SOLO` | ✔️ | Battle Royale: slowest player eliminated each round | Last Surviving Player |
| **9** | `OperatingMode.GuessMovie` | **Guess the Movie** | `DEDICATED_PER_TEAM` | ✔️ | 3-stage emoji quiz with progressive clues & lockouts | 10 Rounds (1–50) |
| **10** | `OperatingMode.GuessPicture` | **Guess the Picture** | `DEDICATED_PER_TEAM` | ✔️ | Progressive visual reveal (Zoom, Blur, Random) | 10 Rounds (1–50) |
| **11** | `OperatingMode.Quiz` | **Quiz** | `DEDICATED_PER_TEAM` / `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` | ✔️ | Slide-deck trivia (`BuzzerRun` & `Choice`), local media, `.qhquiz` packs | Custom Slide Deck |

---

## 3. Team Assignment & Button Distribution Models

The system supports four distinct operational assignment strategies (`ButtonAssignmentMode`):

1. **`DIRECT_EMULATION` (Standalone OS Macros)**:
   * Buttons trigger OS-level keystrokes (e.g., `Cmd+Space`, `F5`, `1`–`9`).
   * Used for third-party software integration (OBS, PowerPoint, Keynote, vMix).
2. **`DEDICATED_PER_TEAM` (1 Button per Team)**:
   * Each team has exactly one physical wireless remote illuminated in their team palette color.
   * Applied in *Buzzer Duel*, *Fastest Finger*, *Elimination*, *Guess the Movie*, *Guess the Picture*, and *Quiz* (`BuzzerRun` when not in `SharedScore`).
3. **`SHARED_TEAM_ROTATION` (Shared Arena Rotation)**:
   * A shared pool of $N$ physical buttons is placed on a table or across the room.
   * Teams take turns playing rounds according to the `TeamTurnBanner` schedule.
   * Applied in *Simon Says*, *All-Press Challenge*, *Color Match*, *Whack-a-Mole*, and *Quiz* (`Choice` with `pointsEnabled && Teams`).
4. **`SOLO_INDIVIDUAL` (Individual Free-for-All)**:
   * Every physical button represents an individual contestant (also used in *Quiz* when `SharedScore` or `!pointsEnabled` in `Choice`).

---

## 4. Comprehensive Game Mode Specifications

---

### Mode 0: Direct Emulation (`OperatingMode.Simple = 0`)
* **Objective**: Universal macro trigger for streaming tools, presentation slides, or raw hardware testing.
* **Mechanics**:
  1. All active wireless boxes remain unlocked (`unlockAll`).
  2. Entering `OperatingMode.Simple` enables the Rust backend macro gate (`set_macros_enabled(true)` when unpaused and not in buzz-to-assign capture); switching to any other game mode (`1`–`11`), activating Master Pause, or capturing a buzz-to-assign button immediately sets `set_macros_enabled(false)`.
  3. Button clicks dispatch `PRESSED` events to the host and fire configured OS virtual keycodes (`set_hotkey` / `update_hotkey_map`, defaulting to `"1"`–`"9"` for Boxes `1`–`9` and `"0"` for Box `10`) via Enigo.
  4. No automatic lockout or scoring evaluation is enforced.

---

### Mode 1: Buzzer Duel / First Win (`OperatingMode.FirstWin = 1`)
* **Objective**: Classic Jeopardy / Brain Ring lockout duel to determine who buzzes in first.
* **Mechanics**:
  1. **Idle Phase**: Boxes are unlocked and illuminated in team palette colors.
  2. **Active Phase**: Host triggers "Start Round". Live 50ms stopwatch starts.
  3. **Lockout Trigger**: The microsecond the first button press is received:
     - The winner ID is locked (`winnerId`).
     - Host immediately issues `LOCK_OTHERS:<winner_id>` over Serial/BLE.
     - Buzzer sound effect (`SoundEffectType.Buzzer`) fires.
     - Projector displays the winning team card and reaction time in milliseconds.

---

### Mode 2: All-Press Challenge / Press All (`OperatingMode.PressAll = 2`)
* **Objective**: Team relay race or readiness check requiring every participant to press their button once.
* **Mechanics**:
  1. **Start**: Host starts round; all active boxes unlock and global timer starts.
  2. **Execution**:
     - When a box is pressed, its individual timestamp is captured.
     - The box is individually locked (`LOCK:<box_id>`) and switches to `SUCCESS` status.
  3. **Completion**: When all non-offline, non-excluded boxes have locked in, the state switches to `RoundStatus.AllPressed` and victory fanfare plays.

---

### Mode 3: Color Match (`OperatingMode.ColorMatch = 3`)
* **Objective**: Fast-paced cognitive reaction game matching visual screen colors with illuminated hardware buttons.
* **Mechanics**:
  1. **Round Generation**:
     - 8 vibrant colors from the active palette are shuffled and assigned to physical boxes (`SET_COLOR:<id>:<r>,<g>,<b>`).
     - The engine picks one random `targetBoxId`.
  2. **Player Action**:
     - The screen displays the target color name and color swatch.
     - Players locate and hit the button glowing with that color.
  3. **Resolution**:
     - Correct Hit: +1 Score (`score`), green flash, `SoundEffectType.Correct`.
     - Incorrect Hit: +1 Miss (`misses`), red flash, `SoundEffectType.Incorrect`.
     - All boxes lock; after `autoNextDelay` (default 1.5s), next round begins automatically.

---

### Mode 4: Simon Says (`OperatingMode.Simon = 4`)
* **Objective**: Progressive memory pattern repetition.
* **Mechanics**:
  1. **Playback Phase (`SimonPhase.Playback`)**:
     - The engine generates a random sequence of button IDs (e.g., `1 -> 3 -> 2`).
     - All physical inputs are hardware-locked (`LOCK_ALL`), while Hub soft-lock color overrides allow the active sequence button to illuminate in its assigned palette color.
     - Playback is **operator-stepped**: step 1 illuminates its target button with a synthesized musical pitch (`playSimonTone`), and the host clicks **Next Step** (`simonAdvance`) to step through the sequence before clicking **Start Player Turn** (`startPlayerPhase`).
  2. **Player Phase (`SimonPhase.Player`)**:
     - Hardware unlocks (`UNLOCK_ALL`). The player must press buttons in exact sequence from memory.
     - Correct button: musical tone plays, advances step index.
     - Full sequence completed: +1 round progression, sequence length increases by +1 when `simonGrowSteps` is enabled (`RoundResult.Success` on round completion).
     - Wrong button: all boxes lock (`LOCK_ALL`) and restore colors, `SoundEffectType.Incorrect` plays, and the round terminates (`RoundResult.Failed`).

---

### Mode 5: Hot Potato (`OperatingMode.HotPotato = 5`)
* **Objective**: Russian roulette intuition game where players avoid pressing the secret "bomb" box.
* **Mechanics**:
  1. **Start**: The engine secretly picks one active box as `hotBoxId`.
  2. **Play**:
     - Players press buttons one by one.
     - **Safe Press**: Box locks safely (`LOCK:<box_id>`), chime plays.
     - **Bomb Press**: Instant detonation! `SoundEffectType.Explosion`, screen shakes with "BOOM!", round ends in defeat (`RoundResult.Failed`).
     - **Survivor Win**: If all safe boxes are pressed without hitting the bomb, survivors win (`RoundResult.Success`).

---

### Mode 6: Fastest Finger (`OperatingMode.FastestFinger = 6`)
* **Objective**: Strict reaction trial with false-start detection and multi-round championship standings.
* **Mechanics**:
  1. **Waiting Phase (`FastestFingerPhase.Waiting`)**:
     - Boxes illuminate **RED** (`RGB(255, 0, 0)`) while remaining **unlocked** (`STAGE_READY` / `UNLOCK:<id>` semantics) so premature presses are transmitted to the host.
     - Any press during this phase triggers immediate single-round disqualification (`ffDisqualified`), `SoundEffectType.FalseStart`, and hardware lock (`LOCK:<id>`).
  2. **GO Phase (`FastestFingerPhase.Active`)**:
     - After a random jitter of **1.5 to 5.0 seconds**, non-disqualified boxes turn **GREEN** (`RGB(0, 255, 0)`), `SoundEffectType.RoundStart` fires, the projector flashes **"GO!"**, and precision 30ms tickers start.
  3. **Scoring**:
     - Fastest responder earns +1 win and records their reaction time in milliseconds (`bestReactions`).
     - Remaining eligible boxes stay unlocked to record individual split times before `LOCK_ALL` fires.

---

### Mode 7: Whack-a-Mole (`OperatingMode.WhackMole = 7`)
* **Objective**: High-energy physical reaction game across the room.
* **Mechanics**:
  1. **Spawn**: All active online boxes turn off (`RGB(0, 0, 0)`) unlocked; after a random **0.5 to 5.0 second** delay (`500–5000 ms`), one random unlocked box illuminates in vibrant **orange** (`RGB(255, 100, 0)`).
  2. **Whack**:
     - Player must strike the active box before `moleInterval` (default 2.0s) expires.
     - Hit: +1 point (`moleScore`), 300ms green flash (`RGB(0, 255, 0)`), followed by a random **0.5–5.0s** delay before the next mole spawns.
     - Miss (Timeout): +1 miss (`moleMisses`), box goes dark, and the next mole is scheduled after **0.5–5.0s**.
  3. **Win Condition**: Reaching `moleScoreLimit` (default 10) or session timer (`moleTimeLimit`, default 60s; paused cleanly during Master Pause) reaching 0.

---

### Mode 8: Elimination (`OperatingMode.Elimination = 8`)
* **Objective**: Battle Royale tournament where the slowest player is eliminated every round.
* **Mechanics**:
  1. All active survivors start unlocked in Waiting (**Red** `255, 0, 0`, `1.5–5.0s` random hold; early press plays `SoundEffectType.FalseStart`, assigns a `999999 ms` false-start penalty, and locks the box) -> Active (**Green** `0, 255, 0`, firing `SoundEffectType.RoundStart`).
  2. All players press their buttons; precision 30ms split times are captured.
  3. The player with the highest reaction time is eliminated (`elimEliminatedIds`), and their box is locked in red.
  4. Rounds repeat until exactly 1 player remains, crowned as the Champion (`elimWinnerId`).

---

### Mode 9: Guess the Movie (`OperatingMode.GuessMovie = 9`)
* **Objective**: 3-stage multimedia quiz guessing films, series, and animations from emoji clues.
* **Stage & Point Matrix**:

| Stage | Emoji Count | Clues Shown During Stage | Points Awarded |
| :-: | :-: | :--- | :-: |
| **Stage 1** | First 3 Emojis | Emoji clues only | **`+3 Points`** |
| **Stage 2** | First 4 Emojis | Emoji clues only | **`+2 Points`** |
| **Stage 3** | First 5 Emojis | Emoji clues only (Full emojis, Title, Year, Genre & Synopsis shown on summary) | **`+1 Point`** |

* **Buzz, Hardware Sync & Lockout Rule**:
  - Physical button LEDs stay synchronized with quiz state via `quizHardwareSync.ts`: unlocked eligible teams glow in their team palette color (`UNLOCK` + `SET_COLOR`), buzzing fires `HIGHLIGHT_WINNER:<box_id>:<team_rgb>` (winner pulses in team color while opponents dim-lock), and locked-out teams receive `LOCK:<box_id>`.
  - When an unlocked team buzzes (via Button Box or keyboard shortcut), the game enters `GuessMovieStatus.Buzzed` with **no automatic verbal countdown timer** (the stopwatch pauses until the host adjudicates).
  - **Correct**: `+3 / +2 / +1` points awarded to `teamManager`, hardware resets to standby (`RESTORE_STANDBY`), and the full movie summary card (all emojis, localized title, year, genre, synopsis) reveals on the projector (`MovieSuccess`).
  - **Incorrect**: Marks the erring team `isLockedOut = true` and locks their physical box while keeping the **current stage** active if other unlocked teams remain. Only when all active teams have missed does the round advance to `currentStage + 1` (resetting team lockouts for the new stage), or conclude with `MovieFailed` after Stage 3.

---

### Mode 10: Guess the Picture (`OperatingMode.GuessPicture = 10`)
* **Objective**: Visual deduction game with progressive 3-stage image reveals (`+3 / +2 / +1` points).
* **Reveal Effects (`PictureRevealMode`)**:
  * **Zoom (`zoom`)**: Stage 1 zooms to `scale(8.5)` around `zoomPoint` (default `50% 50%`), Stage 2 to `scale(4.8)`, Stage 3 to `scale(2.2)`, and `scale(1.0)` full frame on round completion.
  * **Blur (`blur`)**: Stage 1 applies `blur(45px)` + `scale(1.05)`, Stage 2 applies `blur(24px)` + `scale(1.05)`, Stage 3 applies `blur(10px)` + `scale(1.05)`, and `blur(0px)` crisp image on round completion.
  * **Random (`random`)**: Alternates deterministically between `Zoom` (even picture index) and `Blur` (odd picture index).
* **Buzz, Hardware Sync & Lockout Rule**:
  * Uses the shared `quizHardwareSync.ts` LED lifecycle (`HIGHLIGHT_WINNER` on buzz, per-team `LOCK` on lockout, `RESTORE_STANDBY` on round end/reset) and slim `GuessPictureSyncState` projector payloads.
  * No automatic answer countdown timer is enforced on buzz. A wrong answer locks out the erring team (`isLockedOut = true`) while keeping the **current stage** active if other unlocked teams remain, advancing to the next stage only when all teams miss.

---

### Mode 11: Quiz (`OperatingMode.Quiz = 11`)
* **Objective**: Authorable slide-deck trivia and party-game mode supporting both **Buzzer** (`QuizInputMode.BuzzerRun`) and **Multiple-Choice** (`QuizInputMode.Choice`) formats, `InfoSlide` + `QuestionSlide` items, local rich media (`qhmedia://` / IndexedDB), `6` `QuizSlideLayout` options, and `.qhquiz` ZIP packs.
* **Dynamic Assignment & Setup Guard**:
  * **`BuzzerRun`:** Resolves `DedicatedPerTeam` whenever `!(pointsEnabled && SharedScore)` (with `<QuickAssignmentToolbar />` and a `Start Quiz` setup guard requiring team-to-box assignments) or `SoloIndividual` in `SharedScore`.
  * **`Choice`:** Maps active online boxes in ascending `box.id` order to `options[0..N-1]` (`2–6` options), using `SharedTeamRotation` (`TeamTurnBanner` with `hideAutoAdvance` and `hideLeaderboardButton`) in `Teams` mode or `SoloIndividual` otherwise.
* **Scoring, Timer & Resolution**:
  * Program toggles `pointsEnabled` (`Teams` vs `SharedScore` vs score-free) and `timerEnabled` (`0–300s` per slide) control scoring, countdowns, `QuizLeaderboardOverlay`, and the finish screen (`QuizPodiumView`, `Final Score`, or `Quiz complete!`).
  * See [Mode 11: Quiz](features/31-mode-quiz.md) for the complete `QuizStatus` FSM, LED choreography, and `.qhquiz` specification.

---

## 5. Scoring & Leaderboard Evaluation Algorithms

### 5.1. Raw Score vs Grand Prix Tier Scoring

The engine supports two distinct tournament scoring models (`ScoringMode`):

1. **Raw Points Mode (`ScoringMode.Raw`)**:
   $$\text{Total Score} = \sum \text{Round Points}$$
   * Trivia modes (Guess Movie / Guess Picture): **3 / 2 / 1 pts** per stage (`Stage 1 = +3`, `Stage 2 = +2`, `Stage 3 = +1`).
   * Arcade modes (Whack-a-Mole / Color Match / Fastest Finger): **1 pt** per hit or round win.

2. **Grand Prix Tier Scoring (`ScoringMode.GrandPrixTiers`)**:
   In multi-team `SHARED_TEAM_ROTATION` tournaments, `RoundControlCenter` records each active team's turn metric via `recordStageTurnResult`, and when the operator confirms **Award Stage Points** (`finalizeStageRankings` in `TeamTurnBanner` / `StageLeaderboardModal`), `calculateGrandPrixPoints(rank)` awards normalized tier points (`GRAND_PRIX_POINTS = [100, 60, 30, 10]`):
   $$\text{Points}(\text{Rank}) = \begin{cases} 
   100, & \text{Rank } 1 \\
   60, & \text{Rank } 2 \\
   30, & \text{Rank } 3 \\
   10, & \text{Rank } \ge 4
   \end{cases}$$

---

## 6. Hardware LED Presentation, Animation Models & Device Identification

### 6.1. Hardware Backlight Animation Modes (`ButtonAnimationMode`)

Each wireless button box features a 32-LED circular WS2812B NeoPixel ring beneath translucent diffusers. The host app allows live configuration of LED animation styles per box or across all boxes:

| Mode ID | Enum Name | Animation Style | Visual Dynamics & Frequency | Use Case |
| :-: | :--- | :--- | :--- | :--- |
| **0** | `BREATHING` | **Breathing** | Smooth sine brightness oscillation (`beatsin8(16, 18, 100)`, 16 BPM) | Default ambient state; soft, organic pulsing |
| **1** | `STILL` | **Still (Solid)** | Fixed constant brightness without intensity variation | Minimal distraction; steady stage presence |
| **2** | `CIRCLE` | **Circle Chaser** | 6-LED sequential orbital comet around 32-LED ring (~1 rev/sec) | Dynamic waiting cue; `STAGE_GO` & `PROBE` |
| **3** | `RAINBOW` | **Rainbow Flow** | Continuous chromatic HSV spectrum wave rolling around perimeter | Celebration, party attract loops, idle showcase |
| **4** | `SPARKLE` | **Sparkle Twinkle** | Subtle shimmer with pseudo-random LEDs flaring to white over base hue | High-stakes tension, mystery rounds, cosmic vibes |
| **5** | `PULSE` | **Pulse (Heartbeat)**| Double lub-dub rhythmic heartbeat pulse (`1000 ms` period / 60 BPM) | `STAGE_READY`, `HIGHLIGHT_WINNER`, hurry-up phases |

### 6.2. Monochromatic Team Palettes

In addition to dynamic multi-color palettes (Vibrant, Neon, Pastel, Cyberpunk, Forest, Sunset, Oceanic), the host provides single-color monochromatic schemes:
* **Monochrome White** (`#ffffff`): Neutral studio/broadcast aesthetic.
* **Monochrome Blue** (`#3b82f6`): High-contrast tech blue.
* **Monochrome Cyan** (`#06b6d4`): Vibrant electric aqua.
* **Monochrome Yellow** (`#eab308`): High-visibility competition amber.
* **Monochrome Purple** (`#a855f7`): Deep ultraviolet violet.
* **Monochrome Orange** (`#f97316`): Warm high-energy citrus.

> [!NOTE]
> Monochromatic palettes intentionally exclude pure Red (`#ef4444`) and Green (`#22c55e`), reserving them strictly for system-level lockout/penalty states and winning/success confirmations.

### 6.3. Physical Button Identification & Probing (`PROBE`)

To locate which physical box on the table corresponds to an on-screen device card:
1. Operator taps **Identify** on a box card or invokes `PROBE:<box_id>`.
2. Receiver Hub backs up current states (`saveBackupStates`) and soft-locks all other active boxes in black (`RGB(0, 0, 0)`, `ANIM_STILL`).
3. The targeted box unlocks in bright white (`RGB(255, 255, 255)`) running `ANIM_CIRCLE` orbital chaser flashes.
4. Tapping **Done** or sending `UNPROBE` instantly restores all boxes to their backed-up pre-probe colors, lock states, and animations.
