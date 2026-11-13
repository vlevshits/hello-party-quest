# Mode 7: Whack-a-Mole

> **Status:** Implemented · **Code:** `host-app/src/modes/whackMole/index.ts`, `host-app/src/components/modes/whackMole/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md), [05 Configuration](../05_configuration.md)

## 1. Overview

**Whack-a-Mole** (`OperatingMode.WhackMole = 7`) is a high-energy physical arcade mode where all wireless button boxes go dark (`RGB(0, 0, 0)`) and single random boxes pop up in vibrant orange (`RGB(255, 100, 0)`) one at a time. Contestants or rotating teams race around the table or room to hit `moleScoreLimit` targets before the `moleTimeLimit` session countdown reaches zero.

## 2. User Experience

- **Operator Console (iPad / Mac):** Emerald-accented `WhackMoleAdminControls` provides three `Stepper` inputs (`Score Limit`, `Time Limit`, `Mole Duration`), live `Score`, `Misses`, and `Time Left` counters, an active mole target indicator, and `TeamTurnBanner` integration when running in `GameFormat.Team`.
- **Spectator Projector:** `WhackMolePresenterView` renders a live arcade HUD with remaining seconds, score progress toward `moleScoreLimit`, miss counter, active target callout (`ACTIVE MOLE!`), and victory/timeout banners.
- **Hardware Feedback:** All boxes start unlocked and unlit (`RGB(0, 0, 0)`). The active mole box lights in orange (`RGB(255, 100, 0)`). Striking the mole triggers `SoundEffectType.Correct` and flashes the box Green (`RGB(0, 255, 0)`) for `300 ms` before returning to black; reaching the target score plays `SoundEffectType.RoundWin`.

## 3. Rules & Behaviour

- **Assignment Model:** Supports `GameFormat.Solo` (`ButtonAssignmentMode.SoloIndividual`, default) and `GameFormat.Team` (`ButtonAssignmentMode.SharedTeamRotation`).
- **Spawn, Hit & Escape Loop (`RoundStatus`):**
  1. **Session Start (`Idle` → `Active`):** `startWhackMole()` zeroes `moleScore` and `moleMisses`, sets `moleTimeRemaining = moleTimeLimit`, turns every box dark (`SET_COLOR:<id>:0,0,0` + `UNLOCK:<id>`), starts a `1000 ms` session countdown (when `moleTimeLimit > 0`), and calls `scheduleNextMole()`.
  2. **Inter-Mole Delay:** `scheduleNextMole()` waits a randomized `500 + Math.random() * 4500` ms (`0.5s–5.0s`) before calling `spawnMole()`.
  3. **Mole Spawn:** `spawnMole()` picks a uniform random online unlocked box (`!b.isLocked && !b.isOffline`), sets `moleBoxId`, lights it orange (`RGB(255, 100, 0)`), and starts an escape timeout of `moleInterval * 1000` ms.
  4. **Valid Whack (`payload.box_id === moleBoxId`):** Cancels the escape timeout, increments `moleScore` (`moleScoreRef`) synchronously by `+1`, clears `moleBoxId`, plays `SoundEffectType.Correct`, and flashes `RGB(0, 255, 0)` for `300 ms` (`flashTimerRef`) before restoring `RGB(0, 0, 0)`. If `nextScore >= moleScoreLimit`, timers clear immediately, `SoundEffectType.RoundWin` plays, and the round ends with `RoundStatus.Finished` + `RoundResult.Success`; otherwise `scheduleNextMole()` queues the next mole.
  5. **Mole Escape & Session Expiry:** If unhit after `moleInterval` seconds, `moleMisses` increments by `+1`, the box turns dark (`RGB(0, 0, 0)`), and `scheduleNextMole()` runs. Toggling Master Pause freezes the countdown and clears any active mole timeout cleanly until resumed.
  6. **Dark Button Presses:** Pressing any box other than `moleBoxId` is ignored with zero score deduction or miss penalty.

## 4. Configuration & Persistence

| Parameter | Identifier | Default | Range / Step | Persistence |
| :--- | :--- | :---: | :---: | :--- |
| Score Limit | `moleScoreLimit` | `10` | `1` – `50` (step `1`) | Ephemeral React state |
| Time Limit | `moleTimeLimit` | `60 s` | `5 s` – `300 s` (step `5 s`) | Ephemeral React state |
| Mole Duration | `moleInterval` | `2.0 s` | `0.5 s` – `5.0 s` (step `0.5 s`) | Ephemeral React state |
| Spawn Delay | `scheduleNextMole` | Random | `0.5 s` – `5.0 s` | Hardcoded constant |
| Auto-Advance Turns | `TeamTurnBanner` | `false` | `boolean` | `localStorage` (`quest_hub_auto_advance_turns`) |

## 5. Technical Architecture

- **Core Hook & Views:** `useWhackMoleMode` (`host-app/src/modes/whackMole/index.ts`), `MODE_CONFIGS[OperatingMode.WhackMole]` (`host-app/src/modes/config.ts`), `WhackMoleAdminControls` (`admin-controls.tsx`), and `WhackMolePresenterView` (`presenter-view.tsx`).
- **Projector Sync Payload (`useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`)):** Streams `roundStatus`, `roundResult`, `moleBoxId`, `moleScore`, `moleMisses`, `moleScoreLimit`, `moleTimeLimit`, `moleInterval`, and `moleTimeRemaining` to the spectator display.
- **Tauri IPC & Events:** Listens for `button-event` (`BoxEventStatus.Pressed`) via `serialReceiver.onButtonEvent` and dispatches RGB/unlock commands over `send_serial_cmd` / `send_ble_cmd`.
- **Serial Commands Used:** `SET_COLOR:<id>:0,0,0`, `SET_COLOR:<id>:255,100,0`, `SET_COLOR:<id>:0,255,0`, `UNLOCK:<id>`, `UNLOCK_ALL`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> WaitingSpawn: startWhackMole() [All boxes RGB 0,0,0 + UNLOCK]
    WaitingSpawn --> MoleLit: 0.5s–5.0s random delay [Target RGB 255,100,0]
    MoleLit --> WaitingSpawn: Hit (< moleScoreLimit) [+1 score, 300ms green flash]
    MoleLit --> WaitingSpawn: Escape after moleInterval [+1 miss, RGB 0,0,0]
    MoleLit --> Finished: Hit (>= moleScoreLimit) [RoundResult.Success]
    WaitingSpawn --> Finished: moleTimeRemaining == 0
    MoleLit --> Finished: moleTimeRemaining == 0
    Finished --> Idle: resetRound() [Restore palette + UNLOCK_ALL]
```

## 6. Localization

Defined in `host-app/src/i18n/` under the `modeWhackMole*` and `mole*` keys:

| Key | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeWhackMole` | `Whack-a-Mole` | `Удар по кроту` |
| `moleScoreLimitLabel` | `Score Limit` | `Лимит очков` |
| `moleTimeLimitLabel` | `Time Limit (s)` | `Лимит времени (с)` |
| `moleIntervalLabel` | `Mole Duration (s)` | `Длительность крота (с)` |
| `moleTargetBadge` | `ACTIVE MOLE! 🎯` | `КРОТ ЗДЕСЬ! 🎯` |
| `moleScoreLabel` / `moleMissLabel` | `Score` / `Misses` | `Счёт` / `Промахи` |
| `moleTimeLabel` | `Time Left` | `Осталось времени` |
| `awaitingNextMole` | `Awaiting Next Mole...` | `Ожидание следующего крота...` |

## 7. Limitations & Edge Cases

- **Unconstrained Parameter Ratios:** Setting a very short `moleTimeLimit` (e.g., `5 s`) alongside a high `moleScoreLimit` can make victory unreachable within the session window due to the `0.5s–5.0s` random spawn delay.

## 8. Acceptance Checklist

- [ ] Starting a round turns all connected boxes off (`0, 0, 0`) unlocked and spawns one orange (`255, 100, 0`) mole after a `0.5s–5.0s` delay.
- [ ] Pressing the lit mole within `moleInterval` increments `moleScore`, plays `Correct`, and flashes green (`0, 255, 0`) for `300 ms` before going dark.
- [ ] Leaving a mole unpressed for `moleInterval` seconds increments `moleMisses`, turns the box dark, and schedules the next spawn; pressing dark boxes incurs no penalty.
- [ ] Expiring `moleTimeRemaining` ends the round (`RoundStatus.Finished`), and `Reset Round` restores team/palette colors.
