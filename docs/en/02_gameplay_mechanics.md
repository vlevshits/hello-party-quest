# Gameplay Mechanics & Game Modes Specification

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.5  
> **Platforms**: iPadOS (iOS 17+), macOS, ESP32-WROOM-32 (Hub), ESP32-C3 SuperMini (Button Boxes)

---

## 1. Core Game Loop & Finite State Machine (FSM)

The Hello Party Quest engine operates as a deterministic, event-driven finite state machine. All 11 game modes transition across standardized round states (`RoundStatus`), handling user input, physical hardware lockouts, timers, and scoring in real time.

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

## 2. Summary Table of All 11 Game Modes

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
| **10** | `OperatingMode.GuessPicture` | **Guess the Picture** | `DEDICATED_PER_TEAM` | ✔️ | Progressive visual reveal (Zoom, Blur, Tiles) | 10 Rounds (1–50) |

---

## 3. Team Assignment & Button Distribution Models

The system supports four distinct operational assignment strategies (`ButtonAssignmentMode`):

1. **`DIRECT_EMULATION` (Standalone OS Macros)**:
   * Buttons trigger OS-level keystrokes (e.g., `Cmd+Space`, `F5`, `1`–`9`).
   * Used for third-party software integration (OBS, PowerPoint, Keynote, vMix).
2. **`DEDICATED_PER_TEAM` (1 Button per Team)**:
   * Each team has exactly one physical wireless remote illuminated in their team palette color.
   * Applied in *Buzzer Duel*, *Fastest Finger*, *Elimination*, *Guess the Movie*, and *Guess the Picture*.
3. **`SHARED_TEAM_ROTATION` (Shared Arena Rotation)**:
   * A shared pool of $N$ physical buttons is placed on a table or across the room.
   * Teams take turns playing rounds according to the `TeamTurnBanner` schedule.
   * Applied in *Simon Says*, *All-Press Challenge*, *Color Match*, and *Whack-a-Mole*.
4. **`SOLO_INDIVIDUAL` (Individual Free-for-All)**:
   * Every physical button represents an individual contestant.

---

## 4. Comprehensive Game Mode Specifications

---

### Mode 0: Direct Emulation (`OperatingMode.Simple = 0`)
* **Objective**: Universal macro trigger for streaming tools, presentation slides, or raw hardware testing.
* **Mechanics**:
  1. All active wireless boxes are permanently unlocked (`unlockAll`).
  2. Button clicks dispatch `PRESSED` events to the host and fire configured OS virtual keycodes via Enigo.
  3. No automatic lockout or scoring evaluation is enforced.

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
     - All physical inputs are hardware-locked.
     - Buttons illuminate sequentially with corresponding synthesized musical pitch frequencies (`playSimonTone`).
  2. **Player Phase (`SimonPhase.Player`)**:
     - Hardware unlocks. The player must press buttons in exact sequence from memory.
     - Correct button: musical tone plays, advances step index.
     - Full sequence completed: +1 round progression, sequence length increases by +1 (`simonGrowSteps`).
     - Wrong button: red flash on error box, `SoundEffectType.Incorrect`, round terminates (`RoundResult.Failed`).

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
     - Boxes illuminate **RED** ("Get Ready...").
     - Any press during this phase triggers immediate round disqualification (`ffDisqualified`) and hardware lock.
  2. **GO Phase (`FastestFingerPhase.Active`)**:
     - After a random jitter of **1.5 to 5.0 seconds**, boxes turn **GREEN**, projector flashes **"GO!"**, and precision 30ms tickers start.
  3. **Scoring**:
     - Fastest responder earns +1 win and records their reaction time in milliseconds (`bestReactions`).
     - Subsequent presses record individual split times.

---

### Mode 7: Whack-a-Mole (`OperatingMode.WhackMole = 7`)
* **Objective**: High-energy physical reaction game across the room.
* **Mechanics**:
  1. **Spawn**: One random unpressed box illuminates in vibrant orange-green.
  2. **Whack**:
     - Player must strike the active box before `moleInterval` (default 2.0s) expires.
     - Hit: +1 point (`moleScore`), brief green flash, next mole spawns immediately.
     - Miss (Timeout): +1 miss (`moleMisses`), mole moves to another box.
  3. **Win Condition**: Reaching `moleScoreLimit` (default 10) or session timer reaching 0.

---

### Mode 8: Elimination (`OperatingMode.Elimination = 8`)
* **Objective**: Battle Royale tournament where the slowest player is eliminated every round.
* **Mechanics**:
  1. All active survivors start in Waiting (Red) -> Active (Green).
  2. All players press their buttons; precision split times are captured.
  3. The player with the highest reaction time is eliminated (`elimEliminatedIds`), their box is locked in red.
  4. Rounds repeat until exactly 1 player remains, crowned as the Champion.

---

### Mode 9: Guess the Movie (`OperatingMode.GuessMovie = 9`)
* **Objective**: 3-stage multimedia quiz guessing films, series, and animations from emoji clues.
* **Stage & Point Matrix**:

| Stage | Emoji Count | Clues Provided | Points Awarded |
| :-: | :-: | :--- | :-: |
| **Stage 1** | First 3 Emojis | No additional hints | **150 Points** (or 3 GP) |
| **Stage 2** | First 4 Emojis | No additional hints | **100 Points** (or 2 GP) |
| **Stage 3** | All 5+ Emojis | Year, Category/Genre, Full Synopsis | **50 Points** (or 1 GP) |

* **Lockout Rule**:
  - The first team to buzz gets 10 seconds to answer.
  - Correct: Points awarded, full movie poster and title revealed on projector.
  - Incorrect: Team receives a **Lockout** for the remainder of this movie; stage advances to Stage 2/3, remaining teams continue.

---

### Mode 10: Guess the Picture (`OperatingMode.GuessPicture = 10`)
* **Objective**: Visual deduction game with progressive image reveals.
* **Reveal Effects (`PictureRevealMode`)**:
  * **Zoom**: Stage 1 zooms deeply into focal point (`zoomPoint: {x, y}`), Stage 2 zooms to 50%, Stage 3 shows full image.
  * **Blur**: Stage 1 applies `blur(32px)`, Stage 2 applies `blur(16px)`, Stage 3 renders crystal clear `blur(0px)`.

---

## 5. Scoring & Leaderboard Evaluation Algorithms

### 5.1. Raw Score vs Grand Prix Tier Scoring

The engine supports two distinct tournament scoring models (`ScoringMode`):

1. **Raw Points Mode (`ScoringMode.Raw`)**:
   $$\text{Total Score} = \sum \text{Round Points}$$
   * Trivia modes (Guess Movie / Guess Picture): 150 / 100 / 50 pts per stage.
   * Arcade modes (Whack-a-Mole / Color Match): 1 pt per hit.

2. **Grand Prix Tier Scoring (`ScoringMode.GrandPrixTiers`)**:
   In multi-team tournaments, round finish rankings translate to Formula 1-style championship points:
   $$\text{Points}(\text{Rank}) = \begin{cases} 
   25, & \text{Rank } 1 \\
   18, & \text{Rank } 2 \\
   15, & \text{Rank } 3 \\
   12, & \text{Rank } 4 \\
   10, & \text{Rank } 5 \\
   8, & \text{Rank } 6 \\
   0, & \text{Rank } \ge 7
   \end{cases}$$

---

## 6. Hardware LED Presentation, Animation Models & Device Identification

### 6.1. Hardware Backlight Animation Modes (`ButtonAnimationMode`)

Each wireless button box features a 32-LED circular WS2812B NeoPixel ring beneath translucent diffusers. The host app allows live configuration of LED animation styles per box or across all boxes:

| Mode ID | Enum Name | Animation Style | Visual Dynamics & Frequency | Use Case |
| :-: | :--- | :--- | :--- | :--- |
| **0** | `BREATHING` | **Breathing** | Smooth sine brightness oscillation ($0.4\times$ to $1.0\times$) at 0.5 Hz | Default ambient state; soft, organic pulsing |
| **1** | `STILL` | **Still (Solid)** | Fixed constant brightness without intensity variation | Minimal distraction; steady stage presence |
| **2** | `CIRCLE` | **Circle Chaser** | 4-LED sequential rotating chaser around 32-LED ring (~2.5 rev/sec) | Dynamic waiting cue; rotating arcade countdown |
| **3** | `RAINBOW` | **Rainbow Flow** | Continuous chromatic HSV spectrum wave rolling around perimeter | Celebration, party attract loops, idle showcase |
| **4** | `SPARKLE` | **Sparkle Twinkle** | Subtle shimmer with pseudo-random LEDs flaring to white over base hue | High-stakes tension, mystery rounds, cosmic vibes |
| **5** | `PULSE` | **Pulse (Heartbeat)**| Double-strobe rhythmic heartbeat pulse (80 BPM) | Fast countdowns, hurry-up phases, panic rounds |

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
2. Receiver Hub immediately powers off LEDs on all other boxes (`dimmed/off`).
3. The targeted box pulses with high-intensity bright white strobe flashes.
4. Tapping **Done** or sending `UNPROBE` instantly restores all boxes to their pre-probe colors and animation states.
