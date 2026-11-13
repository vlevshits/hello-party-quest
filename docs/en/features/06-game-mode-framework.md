# Game Mode Framework

> **Status:** Implemented · **Code:** `host-app/src/modes/{config,registry,types}.ts`, `host-app/src/contexts/GameSessionContext.tsx`, `host-app/src/components/ModeSelector.tsx`, `host-app/src/components/RoundControlCenter.tsx` · **Related:** [01 Architecture](../01_architecture.md), [02 Gameplay](../02_gameplay_mechanics.md)

## 1. Overview
Modular plugin-style architecture hosting all **11 interactive game modes** (`OperatingMode` enum indices `0`–`10`). Each mode isolates headless FSM, scoring, audio, and hardware LED logic (`src/modes/<mode>/index.ts`) from operator controls (`src/components/modes/<mode>/admin-controls.tsx`) and spectator rendering (`src/components/modes/<mode>/presenter-view.tsx`), coordinated by `ModeSelector`, `RoundControlCenter`, `App.tsx`, and `ProjectorView`.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - **`ModeSelector`:** Collapsible Bento picker displaying all 11 modes with distinct accent colors. Auto-collapses into a compact active-mode header pill when a round starts, and opens a confirmation modal (`confirmModeChangeTitle`) if the operator switches modes mid-round.
  - **`RoundControlCenter`:** Accent-bordered control deck above the device grid mounting only the active mode's `AdminControls` (and showing a `connectDevicesToStart` banner when `boxes.length === 0 && mode !== OperatingMode.Simple`).
  - **Master Pause (`Space` / Toolbar Button):** Freezes hardware buttons via `PAUSE_ALL` and resumes via `RESUME_ALL` (`Space` or `Escape`).
- **Spectator Projector:** `ProjectorView` dispatches `OperatingMode` to the matching `PresenterView` component, or displays an `awaitingConnections` screen when `boxes.length === 0` (except in `GuessMovie` and `GuessPicture`) and a full-screen blur overlay during Master Pause.
- **Hardware Feedback:** Active mode hooks drive LEDs and lockouts (`UNLOCK_ALL`, `LOCK_OTHERS`, `SET_COLOR`, `LOCK_ALL`) while `soundEngine` plays synchronized Web Audio cues.

## 3. Rules & Behaviour
- **11 Canonical Modes & Accent Tokens:**

| Index | `OperatingMode` | Feature Spec | Accent Hue | Default Assignment (`Team` / `Solo`) |
| :-: | :--- | :--- | :--- | :--- |
| `0` | `Simple` | [20 Direct Emulation](20-mode-direct-emulation.md) | Amber | `DIRECT_EMULATION` / `DIRECT_EMULATION` |
| `1` | `FirstWin` | [21 Buzzer Duel](21-mode-buzzer-duel.md) | Green | `DEDICATED_PER_TEAM` / `SOLO_INDIVIDUAL` |
| `2` | `PressAll` | [22 All-Press Challenge](22-mode-all-press.md) | Sky | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `3` | `ColorMatch` | [23 Color Match](23-mode-color-match.md) | Pink | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `4` | `Simon` | [24 Simon Says](24-mode-simon-says.md) | Violet | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `5` | `HotPotato` | [25 Hot Potato](25-mode-hot-potato.md) | Orange | `SOLO_INDIVIDUAL` / `SOLO_INDIVIDUAL` |
| `6` | `FastestFinger` | [26 Fastest Finger](26-mode-fastest-finger.md) | Yellow | `DEDICATED_PER_TEAM` / `SOLO_INDIVIDUAL` |
| `7` | `WhackMole` | [27 Whack-a-Mole](27-mode-whack-a-mole.md) | Emerald | `SHARED_TEAM_ROTATION` / `SOLO_INDIVIDUAL` |
| `8` | `Elimination` | [28 Elimination](28-mode-elimination.md) | Red | `DEDICATED_PER_TEAM` / `SOLO_INDIVIDUAL` |
| `9` | `GuessMovie` | [29 Guess the Movie](29-mode-guess-the-movie.md) | Rose | `DEDICATED_PER_TEAM` / `DEDICATED_PER_TEAM` |
| `10` | `GuessPicture` | [30 Guess the Picture](30-mode-guess-the-picture.md) | Cyan | `DEDICATED_PER_TEAM` / `DEDICATED_PER_TEAM` |

- **Mount-Scoped Lifecycle & Hardware Cleanup:** Only the currently selected mode's `AdminControls` is mounted in `RoundControlCenter`. Switching modes unmounts the previous mode hook (disposing its intervals and `serialReceiver.onButtonEvent` listener), resets `gameState` to `{}`, calls `clearStageResults()`, issues `serialReceiver.restoreStandby()`, and re-applies standby palette colors (`reapplyStandbyColors()`) or bound team colors (`DedicatedPerTeam`).

## 4. Configuration & Persistence
- **Active `mode`:** Ephemeral React state in `useButtonBox` defaulting to `OperatingMode.Simple` (`0`) on launch.
- **Mode-Specific Storage:** Individual modes manage their own round settings in hook state; `GuessMovie` and `GuessPicture` persist media libraries in `localStorage` / `IndexedDB` (see [10 Settings & Persistence](10-settings-and-persistence.md)).

## 5. Technical Architecture
```mermaid
flowchart TD
  Event["Tauri 'button-event'"] --> BoxHook["useButtonBox()"]
  Event --> ModeHook["use<Mode>Mode() (mounted in AdminControls)"]
  ModeHook -->|"serialReceiver.* & soundEngine.*"| HW["Hardware LEDs & Web Audio"]
  ModeHook -->|"onGameStateChange(partial)"| App["OperatorApp.tsx (GameStateSync)"]
  App --> Grid["DeviceGrid (Card Badges & Timers)"]
  App -->|"useProjectorBroadcaster -> useProjectorReceiver"| Proj["ProjectorApp -> ProjectorView -> <Mode>PresenterView"]
```

## 6. Localization
- **Key Prefixes (`src/i18n/`):** `operatingMode`, `availableModes`, `modeSimple`..`modeGuessPicture`, `mode*Desc`, `roundControl`, `startRound`, `resetRound`, `confirmModeChange*`, `connectDevicesToStart`.

## 7. Limitations & Edge Cases
- **Ephemeral Round Parameters:** Per-mode round limits and timing steppers (`roundsLimit`, `moleInterval`, `simonStartSteps`) reset to mode defaults when switching modes, whereas media libraries (`GuessMovie`, `GuessPicture`) and team scores persist across mode switches.

## 8. Acceptance Checklist
- [ ] Selecting any mode when idle switches `RoundControlCenter`, accent borders, and `ProjectorView` immediately without leaked timers.
- [ ] Attempting to switch modes while `isGameActive === true` prompts for confirmation before resetting `gameState`.
- [ ] Pressing `Space` (outside text inputs) toggles Master Pause, sends `PAUSE_ALL` / `RESUME_ALL`, and toggles the projector pause overlay.
- [ ] Every mode separates headless state (`src/modes/<mode>/index.ts`), `AdminControls`, and `PresenterView` cleanly.
