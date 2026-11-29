# Configuration, Balance Tuning & Device Profiles

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.7  
> **Target Audience**: Game Operators, Event Hosts, Developers, System Administrators

---

## 1. Game Balance Parameters & Timing Configuration

All gameplay modes expose configurable timing, round count, and difficulty parameters stored in the client state and synchronized with the spectator projector display.

### 1.1. Gameplay Tuning Matrix

| Mode | Parameter Name | State Variable | Default Value | Tuning Range | Description & Impact |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Color Match** | Rounds Limit | `roundsLimit` | `5` | $1$ – $50$ | Number of color matching trials per game session. |
| **Color Match** | Auto Next Delay | `autoNextDelay` | `1.5s` | $0.5\text{s}$ – $5.0\text{s}$ | Delay after a hit before generating the next target color. |
| **Simon Says** | Start Steps | `simonStartSteps` | `3` | $1$ – $10$ | Initial memory sequence length in round 1 (playback is operator-stepped via **Next Step** / **Start Player Turn**). |
| **Simon Says** | Sequence Growth | `simonGrowSteps` | `true` | `true` / `false` | When enabled, adds +1 step to sequence upon each successful round. |
| **Fastest Finger** | Rounds Limit | `roundsLimit` | `5` | $1$ – $50$ | Total rounds in the reaction championship series. |
| **Fastest Finger** | Min GO Jitter | `delay` (code) | `1.5s` | $1.0\text{s}$ – $3.0\text{s}$ | Minimum randomized waiting period before turning green. |
| **Fastest Finger** | Max GO Jitter | `delay` (code) | `5.0s` | $3.5\text{s}$ – $8.0\text{s}$ | Maximum randomized waiting period before turning green. |
| **Whack-a-Mole** | Mole Interval | `moleInterval` | `2.0s` | $0.5\text{s}$ – $5.0\text{s}$ | Window of time an orange `(255, 100, 0)` mole box stays lit before a miss occurs. |
| **Whack-a-Mole** | Spawn Delay | `randomDelay` (code) | `0.5–5.0s` | $500$ – $5000\text{ ms}$ | Randomized dark delay before the next mole illuminates. |
| **Whack-a-Mole** | Score Limit | `moleScoreLimit` | `10` | $1$ – $50$ | Target whacks required for immediate victory. |
| **Whack-a-Mole** | Time Limit | `moleTimeLimit` | `60s` | $5\text{s}$ – $300\text{s}$ | Global countdown timer for the entire session. |
| **Guess the Movie** | Total Rounds | `totalRounds` | `10` | $1$ – $50$ | Number of movies queued per game session (`+3 / +2 / +1` pts across Stages 1–3; no verbal buzz timer). |
| **Guess the Picture** | Reveal Mode | `revealMode` | `Zoom` | `Zoom` / `Blur` / `Random` | Progressive visual deduction filter technique (`+3 / +2 / +1` pts across Stages 1–3; no verbal buzz timer). |
| **Quiz** | Answer Format | `inputMode` | `BuzzerRun` / `Choice` | `buzzer_run` / `choice` | Built-in demo programs seed both `BuzzerRun` and `Choice` decks (`2–6` options in `Choice`). |
| **Quiz** | Scoring & Toggles | `scoringMode`, `pointsEnabled` | `Teams`, `true` | `teams` / `shared_score`, `boolean` | `defaultPoints` (`100`, `0–10000` step `25`), `defaultPenalty` (`0`, `0–5000` step `25`), or score-free `pointsEnabled: false`. |
| **Quiz** | Countdown Timer | `timerEnabled`, `defaultTimerSeconds` | `false` (`20s` in demos) | `1s` – `300s` (step `5s`) | Program-level toggle + per-slide optional timer override (`OptionalTimerCard`); `0` disables slide timer. |
| **Quiz** | Slide Layout | `defaultLayout` / `slide.layout` | `ClassicTop` | `6` `QuizSlideLayout` presets | `ClassicTop`, `TopSingleRow`, `SplitLeft`, `SplitMediaLeft`, `StackedList`, `MediaHero`. |
| **Quiz** | Slide Typography | `defaultFont` / `slide.font` | `QuizFontFamily.System` | `28` `QuizFontFamily` presets | Offline Latin+Cyrillic typography (`slide.font ?? program.defaultFont ?? System`) across `7` `QuizFontCategory` groups. |

### 1.2. Tournament Scoring & Projector Zoom Presets

| Subsystem | Configuration / Enum | Values | Description |
| :--- | :--- | :--- | :--- |
| **Trivia Stage Points** | `STAGE_POINTS` (`GuessMovie`, `GuessPicture`) | Stage 1: **`+3`**, Stage 2: **`+2`**, Stage 3: **`+1`** | Awarded to the winning team in `ScoringMode.Raw`. |
| **Grand Prix Tiers** | `GRAND_PRIX_POINTS` / `calculateGrandPrixPoints(rank)` | 1st: **`+100`**, 2nd: **`+60`**, 3rd: **`+30`**, 4th+: **`+10`** | Awarded when the host finalizes a `SharedTeamRotation` stage (`finalizeStageRankings`). |
| **Projector Zoom** | `ProjectorZoomPreset` (`quest_hub_projector_zoom`) | `Fit = 1.0` (`1.0×`), `Normal = 1.5` (`1.5×`), `Fill = 2.0` (`2.0×`, default); stepper `1.0×`–`3.0×` (`0.25×` step) | Scales root `html` `font-size` (`100%`–`300%`) inside `<ProjectorApp />` without CSS transform compounding. |

### 1.3. Quiz Typography & Offline Font Presets (`QuizFontFamily`)

Quiz Mode bundles **`27` Latin+Cyrillic `@fontsource*` packages** (`20` `@fontsource-variable/*` + `7` `@fontsource/*` imported in `host-app/src/index.css`) plus the native **`System`** OS stack (`28` total presets in `QUIZ_FONT_ORDER`, `host-app/src/modes/quiz/fonts.ts`), requiring **zero external Google Fonts requests** and remaining fully compatible with `tauri.conf.json` CSP (`font-src 'self' data:;`).

`SlideFontPicker` (`host-app/src/components/QuizManager/SlideFontPicker.tsx`) provides an active font summary pill rendered in its own typeface, bilingual EN/RU keyword search (`searchKeywords`), `8` `QuizFontCategory` filter tabs (`All` + `7` categories), a scrollable `max-h-64` `2`/`3`-column `"Aa Бб"` specimen grid (`text-xs` on `PressStart2P`), and an optional `"Default"` inherit card on slides (`slide.font ?? program.defaultFont ?? QuizFontFamily.System`).

| `QuizFontCategory` | Count | `QuizFontFamily` Enum Presets (Wire Value) | Bundled Package(s) (`host-app/src/index.css`) |
| :--- | :---: | :--- | :--- |
| **`Sans`** | `6` | `System` (`"system"`), `Inter` (`"inter"`), `Rubik` (`"rubik"`), `OpenSans` (`"open_sans"`), `Raleway` (`"raleway"`), `Exo2` (`"exo_2"`) | Native OS UI sans + `@fontsource-variable/{inter,rubik,open-sans,raleway,exo-2}` |
| **`Display`** | `6` | `GameShow` (`"game_show"`), `Unbounded` (`"unbounded"`), `Oswald` (`"oswald"`), `RussoOne` (`"russo_one"`), `PressStart2P` (`"press_start_2p"`), `YesevaOne` (`"yeseva_one"`) | `@fontsource-variable/{montserrat,unbounded,oswald}` + `@fontsource/{russo-one,press-start-2p,yeseva-one}` |
| **`Serif`** | `5` | `EditorialSerif` (`"serif"`), `PlayfairDisplay` (`"playfair_display"`), `EBGaramond` (`"eb_garamond"`), `Cormorant` (`"cormorant"`), `Literata` (`"literata"`) | `@fontsource-variable/{lora,playfair-display,eb-garamond,cormorant-garamond,literata}` |
| **`Slab`** | `3` | `PubSlab` (`"slab"`), `Vollkorn` (`"vollkorn"`), `KellySlab` (`"kelly_slab"`) | `@fontsource-variable/{roboto-slab,vollkorn}` + `@fontsource/kelly-slab` |
| **`Rounded`** | `3` | `PartyRounded` (`"rounded"`), `Nunito` (`"nunito"`), `Neucha` (`"neucha"`) | `@fontsource-variable/{comfortaa,nunito}` + `@fontsource/neucha` |
| **`Handwritten`** | `3` | `Caveat` (`"caveat"`), `Pacifico` (`"pacifico"`), `Lobster` (`"lobster"`) | `@fontsource-variable/caveat` + `@fontsource/{pacifico,lobster}` |
| **`Mono`** | `2` | `TechMono` (`"mono"`), `FiraCode` (`"fira_code"`) | `@fontsource-variable/{jetbrains-mono,fira-code}` |

---

## 2. Team Roster Templates & Color Palettes

The host application includes 4 built-in team roster templates (`TeamRosterTemplate`) and supports unlimited custom rosters persisted in `localStorage` (`quest_hub_roster_templates_v2`).

### 2.1. Preset Rosters (`src/data/defaultRosters.ts`)

| Template ID & Name | Team Count | Teams & Associated Palette Colors | Recommended Use Case |
| :--- | :---: | :--- | :--- |
| `template-standard-4`<br>**Стандартный квиз (4 команды)** | 4 | 🐅 Синие Тигры (`#38bdf8`)<br>🦊 Фиолетовые Лисы (`#a855f7`)<br>🐉 Изумрудные Драконы (`#10b981`)<br>🦅 Золотые Соколы (`#f59e0b`) | Classic 4-team pub trivia and game shows. |
| `template-duel-2`<br>**Дуэль (2 команды)** | 2 | 🐺 Красные Волки (`#ef4444`)<br>🐻 Синие Медведи (`#06b6d4`) | 1-on-1 head-to-head duels and finals. |
| `template-party-8`<br>**Корпоратив (8 команд)** | 8 | 🐆 Неоновые Барсы (`#38bdf8`), 🐆 Алые Пантеры (`#ef4444`), 🐱 Изумрудные Рыси (`#10b981`), 🦁 Янтарные Львы (`#f59e0b`), 🦬 Сиреневые Зубры (`#a855f7`), 🦝 Розовые Еноты (`#ec4899`), 🐬 Бирюзовые Дельфины (`#14b8a6`), 🦅 Солнечные Орлы (`#eab308`) | Large corporate team-building events. |
| `template-kids-4`<br>**Детский праздник (4 команды)** | 4 | 🐧 Веселые Пингвины (`#3b82f6`)<br>🦫 Храбрые Сурикаты (`#f97316`)<br>🐱 Звездные Котята (`#8b5cf6`)<br>🐼 Радужные Панды (`#10b981`) | Birthday celebrations and youth parties. |

---

## 3. Audio Presets & Procedural Sound Engine

The Web Audio procedural sound engine (`host-app/src/services/soundEngine.ts` + `host-app/src/services/sound/packs/{tvQuiz,classicArcade,minimalDigital,cartoonFun}.ts`) supports 5 selectable sound packs across **8 `SoundEffectType` cues** (32 built-in procedural synthesis routines plus Simon pentatonic tones):

### 3.1. Sound Pack Profiles (`SoundPackId`)

| Preset Enum | Preset Name | Aesthetic & Synthesis Characteristics |
| :--- | :--- | :--- |
| `SoundPackId.TvQuiz` | **TV Game Show** (Default) | Rich orchestral chords, punchy buzzers, and celebratory brass fanfare (`packs/tvQuiz.ts`). |
| `SoundPackId.ClassicArcade` | **Classic 8-Bit Arcade** | Square and triangle wave chiptune arpeggios, vintage 80s coin and explosion sounds (`packs/classicArcade.ts`). |
| `SoundPackId.MinimalDigital` | **Modern Minimal** | Clean sine-wave pings, subtle tactile clicks, and modern ambient cues (`packs/minimalDigital.ts`). |
| `SoundPackId.CartoonFun` | **Cartoon & Party** | Slide whistles, comical boings, spring bounces, and playful party horns (`packs/cartoonFun.ts`). |
| `SoundPackId.Custom` | **Custom User Audio** | Per-cue user-uploaded audio files (`.mp3`, `.wav`, `.ogg`) stored in browser IndexedDB (`QuestHubAudioDB`), falling back to `TvQuiz` for unconfigured cues. |

### 3.2. Sound Effect Cues (`SoundEffectType`)

| Enum Member | Wire Value | Primary Trigger Contexts |
| :--- | :--- | :--- |
| `SoundEffectType.Buzzer` | `"BUZZER"` | FirstWin duel buzz, quiz team buzz (`GuessMovie`, `GuessPicture`), Fastest Finger hit. |
| `SoundEffectType.Correct` | `"CORRECT"` | Color Match hit, Whack-a-Mole whack, Hot Potato safe press, quiz correct answer. |
| `SoundEffectType.Incorrect` | `"INCORRECT"` | Color Match miss, Simon wrong button, quiz wrong answer, Elimination cutoff. |
| `SoundEffectType.FalseStart` | `"FALSE_START"` | Premature button press during red Waiting phase in Fastest Finger and Elimination. |
| `SoundEffectType.RoundStart` | `"ROUND_START"` | Green **GO!** transition in Fastest Finger and Elimination (`STAGE_GO`). |
| `SoundEffectType.RoundWin` | `"ROUND_WIN"` | All-Press completion, Simon round/sequence victory, Whack-a-Mole win, Elimination champion. |
| `SoundEffectType.TimerTick` | `"TIMER_TICK"` | Countdown tick cue and audio preview testing. |
| `SoundEffectType.Explosion` | `"EXPLOSION"` | Armed bomb detonation in Hot Potato. |

---

## 4. Hardware Parameters & Timing Profiles

```c
// firmware-button-box/include/main.h
#define BUTTON_PIN 3            // Active LOW arcade pushbutton
#define LED_PIN 4               // WS2812B data line
#define NUM_LEDS 32             // 4 blocks of 8 LEDs = 32 LEDs total
#define SERIAL_BAUD 115200      // Serial monitor speed
#define INACTIVITY_TIMEOUT 600000 // 10 minutes -> Deep Sleep (<15 µA)
```

| Parameter | Location | Value | Description |
| :--- | :--- | :---: | :--- |
| **Button Debounce Delay** | `firmware-button-box/src/main.cpp` | `50ms` | Hardware contact bounce rejection threshold. |
| **Announce Ping Period** | `firmware-button-box/src/main.cpp` | `5000ms` | Heartbeat announce rate (`failedPingCount >= 3` marks `connectionEstablished = false` internally). |
| **LED Idle Breathing Rate** | `firmware-button-box/src/main.cpp` | `16 bpm` | FastLED sine breathing frequency (`beatsin8(16, 18, 100)`). |
| **Receiver Heartbeat Rate** | `firmware-receiver/src/main.cpp` | `3000ms` | Serial/BLE diagnostic broadcast interval. |
| **Command Line Buffer** | `firmware-receiver/include/main.h` | `128 bytes` | `CMD_LINE_MAX_LEN` ceiling for USB Serial and BLE NUS line accumulators. |
| **BLE TX Pacing & MTU** | `firmware-receiver/src/ble_nus.cpp` | `4ms` / `MTU 247` | Non-blocking `bleTxQueue` drain interval (`180`-byte host write chunking in `ble.rs`). |
| **Soft-Lock Reject Flash** | `firmware-receiver/src/device_registry.cpp` | `350ms` | `CMD_LOCK` red rejection pulse before restoring custom soft-lock RGB (`30ms` init clear if pressed < `1.5s` ago). |
