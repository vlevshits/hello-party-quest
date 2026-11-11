# Mode 1 — Buzzer Duel

> **Status:** Implemented · **Code:** `host-app/src/modes/firstWin/index.ts`, `host-app/src/components/modes/firstWin/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md)

## 1. Overview

**Buzzer Duel** (`OperatingMode.FirstWin = 1`) is a classic quiz-show lockout mode for Jeopardy / Brain-Ring style rounds. As soon as the host opens the round, all **Button Boxes** race to buzz in; the first valid press captures the floor, freezes its reaction latency, plays the buzzer cue, and immediately locks out every rival button in both hardware and software.

## 2. User Experience

- **Operator Console (iPad / Mac):** `FirstWinAdminControls` mounts in a green-accented (`border-green-500/30`) **Round Control Center** with a `Trophy` icon (`text-green-400`). It shows **Start Game** (`startRound`, disabled when `boxes.length === 0`) in `Idle`, a pulsing green `Waiting for first button press...` (`waitingFirstPress`) banner in `Active`, and **Reset Round** (`resetRound`) in `Checking`. In `Team` format, `DeviceGrid` also mounts `QuickAssignmentToolbar` for 1:1 box-to-team binding.
- **Spectator Projector:** `FirstWinPresenterView` shows a pulsing red `Target` icon, participant chips, and `Awaiting round start...` (`Idle`) or `Active` (`Active`). Once a buzz lands (`Checking`), it zooms in a `Trophy` medallion tinted with `assignedTeam?.color || winnerBox?.color || "#10b981"`, the winner's resolved team/player title, and a `Reaction Time: 0.00s` pill.
- **Hardware Feedback:** `UNLOCK_ALL` opens all boxes at round start; on first press, `LOCK_OTHERS:<winnerId>` locks every non-winning box while `soundEngine.playSfx(SoundEffectType.Buzzer)` plays on the host.

## 3. Rules & Behaviour

- **FSM Lifecycle:** Transitions strictly `RoundStatus.Idle` → `RoundStatus.Active` → `RoundStatus.Checking` → `RoundStatus.Idle` (never enters `RoundStatus.Finished`).
- **Stopwatch & Latency Capture:** `startRound()` stores `startTimeRef.current = Date.now()` and starts a `50 ms` `setInterval` updating `timers[box.id]` for unpressed boxes. On the first `BoxEventStatus.Pressed` while `roundStatus === RoundStatus.Active`, `pressTime = Date.now() - startTimeRef.current` is frozen into `timers[box_id]`, `winnerId` is set, and the interval clears as status moves to `RoundStatus.Checking`.
- **Single-Winner Lockout:** Hardware `LOCK_OTHERS:<winnerId>` blocks late physical presses at the **Receiver Hub**, while `prevStatus === RoundStatus.Active` rejects subsequent software/Test Mode events.
- **Scoring & Assignment:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Team`. Uses `ButtonAssignmentMode.DedicatedPerTeam` (`1 Box = 1 Team`) in `Team` format and `ButtonAssignmentMode.SoloIndividual` (`Player N`) in `Solo`. No automatic tournament points are awarded; the host adjudicates verbal answers externally.

```mermaid
stateDiagram-v2
    [*] --> Idle: Mode selected / resetRound (UNLOCK_ALL)
    Idle --> Active: startRound (UNLOCK_ALL, start 50 ms timer)
    Active --> Checking: First BoxEventStatus.Pressed (Buzzer SFX + LOCK_OTHERS winnerId)
    Checking --> Checking: Subsequent presses ignored
    Checking --> Idle: resetRound (clear winnerId and timers, UNLOCK_ALL)
```

## 4. Configuration & Persistence

| Parameter / Store | Default | Range / Values | Persistence Key / Location |
| :--- | :--- | :--- | :--- |
| Game Format | `GameFormat.Team` (`"team"`) | `solo`, `team` | Managed by `useTeamManager` (`localStorage` session) |
| Live Stopwatch Tick | `50 ms` | Hardcoded constant | Ephemeral React state (`timers` in `useFirstWinMode`) |
| Winner Default Color | `"#10b981"` | Team hex → Box hex → `#10b981` | Derived in `FirstWinPresenterView` |

## 5. Technical Architecture

| Layer | Module / Path | Responsibility |
| :--- | :--- | :--- |
| Mode Hook | `host-app/src/modes/firstWin/index.ts` | `useFirstWinMode` FSM (`Idle` → `Active` → `Checking`), `50 ms` ticker, `winnerId` lock |
| Operator UI | `host-app/src/components/modes/firstWin/admin-controls.tsx` | Green `FirstWinAdminControls`, **Start Game** / **Reset Round**, `QuickAssignmentToolbar` |
| Projector UI | `host-app/src/components/modes/firstWin/presenter-view.tsx` | `FirstWinPresenterView` `Trophy` reveal, team color glow, `0.00s` reaction pill |
| Mode Config | `host-app/src/modes/config.ts` | `MODE_METADATA_CONFIG[OperatingMode.FirstWin]`, `getButtonDisplayLabel` |
| Services & ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `UNLOCK_ALL`, `LOCK_OTHERS:<id>`; `SoundEffectType.Buzzer` |

- **Projector Sync (`GameStateSync`):** Pushes `{ roundStatus, winnerId, timers }` on every state or `50 ms` timer update.
- **Navigation Guard:** Reports `isRoundActive = true` while `roundStatus` is `Active` or `Checking`, prompting confirmation before switching modes.

## 6. Localization

| Key (`useI18n.ts`) | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeFirstWin` | Buzzer Duel | Дуэль кнопок |
| `modeFirstWinDesc` | First press locks out all other buttons. | Первое нажатие блокирует все остальные пульты. |
| `waitingFirstPress` | Waiting for first button press... | Ожидание первого нажатия... |
| `winnerLabel` / `reactionTime` | Winner / Reaction Time | Победитель / Время реакции |
| `startRound` / `resetRound` | Start Game / Reset Round | Начать игру / Сброс раунда |

## 7. Limitations & Edge Cases

- **Impure React 19 State Updater ([TD-010](../../technical-debt.md)):** `useFirstWinMode` fires `soundEngine.playSfx`, `setWinnerId`, `setTimers`, and `serialReceiver.lockOthers` inside the `setRoundStatus` updater callback.
- **Locked Loser Boxes Turn Solid Red ([TD-001](../../technical-debt.md)):** `LOCK_OTHERS:<id>` issues `cmd = 2` (`LOCK`) to losing boxes, forcing their WS2812 rings to solid red `(255,0,0)` instead of dimming or keeping team colors; winning box LEDs are not switched to `HIGHLIGHT_WINNER`.
- **Ungated Desktop Keystrokes ([TD-003](../../technical-debt.md)):** On macOS/Windows/Linux, buzzing in also synthesizes the fallback/mapped OS keystroke via `enigo`.
- **UI & Timing Nuances:** `FirstWinAdminControls` does not display the winner's name inside **Round Control Center** during `Checking`; `FirstWinPresenterView` formats time in seconds (`0.00s`) and hides the reaction badge if `timers[winnerBox.id]` is `0`; offline boxes still tick in `timers` during `Active`.

## 8. Acceptance Checklist

- [ ] **Start Game** is disabled with `0` boxes and unlocks all boxes (`UNLOCK_ALL`) when clicked with `>= 1` box.
- [ ] Pressing a box in `Active` plays `SoundEffectType.Buzzer`, transitions to `RoundStatus.Checking`, and sends `LOCK_OTHERS:<winnerId>`.
- [ ] Pressing any other box during `Checking` does not overwrite `winnerId` or reaction time.
- [ ] **Projector Screen** displays the winning team name (in `Team` format) or `Player N` (in `Solo` format) with reaction time formatted as `0.00s`.
- [ ] Clicking **Reset Round** clears `winnerId` and `timers`, returns to `RoundStatus.Idle`, and broadcasts `UNLOCK_ALL`.
