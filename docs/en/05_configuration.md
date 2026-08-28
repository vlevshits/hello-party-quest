# Configuration, Balance Tuning & Device Profiles

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.5  
> **Target Audience**: Game Operators, Event Hosts, Developers, System Administrators

---

## 1. Game Balance Parameters & Timing Configuration

All gameplay modes expose configurable timing, round count, and difficulty parameters stored in the client state and synchronized with the spectator projector display.

### 1.1. Gameplay Tuning Matrix

| Mode | Parameter Name | State Variable | Default Value | Tuning Range | Description & Impact |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Color Match** | Rounds Limit | `roundsLimit` | `5` | $1$ – $50$ | Number of color matching trials per game session. |
| **Color Match** | Auto Next Delay | `autoNextDelay` | `1.5s` | $0.5\text{s}$ – $5.0\text{s}$ | Delay after a hit before generating the next target color. |
| **Simon Says** | Start Steps | `simonStartSteps` | `3` | $1$ – $10$ | Initial memory sequence length in round 1. |
| **Simon Says** | Sequence Growth | `simonGrowSteps` | `true` | `true` / `false` | When enabled, adds +1 step to sequence upon each successful round. |
| **Fastest Finger** | Rounds Limit | `roundsLimit` | `5` | $1$ – $50$ | Total rounds in the reaction championship series. |
| **Fastest Finger** | Min GO Jitter | `delay` (code) | `1.5s` | $1.0\text{s}$ – $3.0\text{s}$ | Minimum randomized waiting period before turning green. |
| **Fastest Finger** | Max GO Jitter | `delay` (code) | `5.0s` | $3.5\text{s}$ – $8.0\text{s}$ | Maximum randomized waiting period before turning green. |
| **Whack-a-Mole** | Mole Interval | `moleInterval` | `2.0s` | $0.8\text{s}$ – $5.0\text{s}$ | Window of time a lit mole box remains active before a miss occurs. |
| **Whack-a-Mole** | Score Limit | `moleScoreLimit` | `10` | $1$ – $50$ | Target whacks required for immediate victory. |
| **Whack-a-Mole** | Time Limit | `moleTimeLimit` | `60s` | $10\text{s}$ – $300\text{s}$ | Global countdown timer for the entire session. |
| **Guess the Movie** | Total Rounds | `totalRounds` | `10` | $1$ – $50$ | Number of movies queued per game session. |
| **Guess the Picture** | Reveal Mode | `revealMode` | `Zoom` | `Zoom` / `Blur` / `Random` | Progressive visual deduction filter technique. |

---

## 2. Team Roster Templates & Color Palettes

The host application includes 4 built-in team roster templates (`TeamRosterTemplate`) and supports unlimited custom rosters persisted in `localStorage`.

### 2.1. Preset Rosters (`src/data/defaultRosters.ts`)

| Preset Name | Team Count | Teams & Associated Palette Colors | Recommended Use Case |
| :--- | :---: | :--- | :--- |
| **Standard Quiz** | 4 | 🔴 Red Dragons (`#ef4444`)<br>🔵 Blue Falcons (`#3b82f6`)<br>🟢 Emerald Knights (`#10b981`)<br>🟡 Golden Lions (`#eab308`) | Classic 4-team pub trivia and game shows. |
| **Buzzer Duel** | 2 | 🔵 Team Alpha (`#3b82f6`)<br>🔴 Team Omega (`#ef4444`) | 1-on-1 head-to-head duels and finals. |
| **Corporate Arena** | 8 | Titans, Phoenix, Spartans, Vikings, Ninjas, Samurai, Wizards, Pirates | Large corporate team-building events. |
| **Kids Party** | 4 | Superstars, Champions, Heroes, Legends | Birthday celebrations and youth parties. |

---

## 3. Audio Presets & Procedural Sound Engine

The Web Audio procedural sound engine (`soundEngine.ts`) supports 5 distinct sound packs with polyphonic synthesis:

### 3.1. Sound Pack Profiles (`SoundPackId`)

| Preset Enum | Preset Name | Aesthetic & Synthesis Characteristics |
| :--- | :--- | :--- |
| `SoundPackId.TvQuiz` | **TV Game Show** (Default) | Rich orchestral chords, punchy buzzers, and celebratory brass fanfare. |
| `SoundPackId.ClassicArcade` | **Classic 8-Bit Arcade** | Square and triangle wave chiptune arpeggios, vintage 80s coin and explosion sounds. |
| `SoundPackId.MinimalDigital` | **Modern Minimal** | Clean sine-wave pings, subtle tactile clicks, and modern ambient cues. |
| `SoundPackId.CartoonFun` | **Cartoon & Party** | Slide whistles, comical boings, spring bounces, and playful party horns. |
| `SoundPackId.Custom` | **Custom User Audio** | User-uploaded audio files (`.mp3`, `.wav`, `.ogg`) stored in browser IndexedDB. |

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
| **Announce Ping Period** | `firmware-button-box/src/main.cpp` | `5000ms` | Heartbeat announce rate to maintain active registration. |
| **LED Idle Breathing Rate** | `firmware-button-box/src/main.cpp` | `15 bpm` | FastLED sine breathing frequency (`beatsin8(15, 15, 110)`). |
| **Receiver Heartbeat Rate** | `firmware-receiver/src/main.cpp` | `3000ms` | Serial/BLE diagnostic broadcast interval. |
