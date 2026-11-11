# Mode 8: Elimination

> **Status:** Implemented · **Code:** `host-app/src/modes/elimination/index.ts`, `host-app/src/components/modes/elimination/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md)

## 1. Overview

**Elimination** (`OperatingMode.Elimination = 8`) is a Battle Royale survival tournament across `N - 1` reaction rounds. All active survivors hold on an armed **Red** signal (`1.5s–5.0s`) and press after **Green ("GO!")**. Once every survivor presses (or commits a `999999 ms` false-start penalty), the slowest participant is eliminated and locked in Red until a single last-standing champion (`elimWinnerId`) remains.

## 2. User Experience

- **Operator Console (iPad / Mac):** Red-accented `EliminationAdminControls` displays the current round number (`elimRound`), surviving vs. eliminated counts, live split order (`elimPressTimestamps`), manual `Eliminate Slowest` (`elimEvaluate`), `Next Round` (`elimStartNextRound`), per-box round exclusion (`excludeBoxFromRound`), and `Reset Round`.
- **Spectator Projector:** `EliminationPresenterView` shows the Red `"Get Ready..."` hold screen, flashes a full-screen emerald `"GO!"` prompt, lists live split times and `"SLOWEST!"` / `"ELIMINATED"` badges each round, and crowns the final `"Last Standing!"` champion.
- **Hardware Feedback:** Eliminated and excluded boxes lock on solid Red (`LOCK:<id>` + `RGB(255, 0, 0)`). Surviving boxes start each round unlocked on Red (`RGB(255, 0, 0)`), turn Green (`RGB(0, 255, 0)`) on `GO!`, lock individually as players press, and lock the slowest loser on Red (`SoundEffectType.Incorrect`). Crowning the sole survivor unlocks their box on Green (`RGB(0, 255, 0)`) and plays `SoundEffectType.RoundWin`.

## 3. Rules & Behaviour

- **Assignment Model:** Supports `GameFormat.Solo` (`ButtonAssignmentMode.SoloIndividual`) and `GameFormat.Team` (`ButtonAssignmentMode.DedicatedPerTeam`, default). Requires `>= 2` online non-excluded boxes (`!b.isOffline && !excludedBoxIds.includes(b.id)`) to start.
- **Tournament Lifecycle (`FastestFingerPhase` & `RoundStatus`):**
  1. `Idle` → `Waiting` (`elimStartNextRound`): Increments `elimRound`, sets eliminated/excluded boxes to `LOCK` + Red (`255, 0, 0`) and active survivors to Red (`255, 0, 0`) + `UNLOCK`, and arms a random delay of `1500 + Math.random() * 3500` ms (`1.5s–5.0s`).
  2. **Early Press Penalty (`Waiting`):** Pressing before `GO!` assigns `stoppedTimersRef[box_id] = 999999` ms and sends `LOCK:<id>`. If all active survivors false-start during `Waiting`, the round immediately evaluates without waiting for `GO!`.
  3. `Active`: Starts `30 ms` live `timers` updates and lights active boxes Green (`0, 255, 0`). Each valid `PRESSED` event plays `SoundEffectType.Buzzer`, records `Date.now() - elimGoStartRef`, and sends `LOCK:<id>`.
  4. **Knockout Evaluation (`evaluateSlowestAndEliminate`):** Once every active online survivor has a recorded timestamp (or if the host clicks `Eliminate Slowest`, defaulting unpressed boxes to `999999 ms`), entries sort descending by `ms`. The highest-time box (`pressEntries[0].id`) is appended to `elimEliminatedIds` and locked on Red.
  5. **Victory Check:** If `remainingActive.length === 1`, sets `elimWinnerId`, plays `SoundEffectType.RoundWin`, and unlocks the champion box in Green (`0, 255, 0`). Otherwise, the host clicks `Next Round` to run the next knockout stage.

## 4. Configuration & Persistence

| Parameter | Identifier | Default | Range / Value | Persistence |
| :--- | :--- | :---: | :---: | :--- |
| Minimum Active Players | `activeBoxes.length` | `>= 2` | `2` – `10` boxes | Dynamic check |
| Random GO Delay | `delay` (`elimStartNextRound`) | Random | `1500 ms` – `5000 ms` | Hardcoded constant |
| False-Start Penalty | `penaltyMs` | `999999 ms` | Sentinel timestamp | Ephemeral ref |
| Excluded Boxes | `excludedBoxIds` | `[]` | Box ID list | Ephemeral React state |

## 5. Technical Architecture

- **Core Hook & Views:** `useEliminationMode` (`host-app/src/modes/elimination/index.ts`), `MODE_CONFIGS[OperatingMode.Elimination]` (`host-app/src/modes/config.ts`), `EliminationAdminControls` (`admin-controls.tsx`), and `EliminationPresenterView` (`presenter-view.tsx`).
- **Projector Sync Payload (`useProjectorSync`):** Streams `roundStatus`, `ffPhase`, `elimRound`, `elimPressTimestamps`, `elimEliminatedIds`, `elimWinnerId`, and `timers` to `ProjectorView`.
- **Tauri IPC & Events:** Consumes `button-event` (`BoxEventStatus.Pressed`) via `serialReceiver.onButtonEvent` and issues per-box lock/color commands via `send_serial_cmd` / `send_ble_cmd`.
- **Serial Commands Used:** `SET_COLOR:<id>:255,0,0`, `SET_COLOR:<id>:0,255,0`, `LOCK:<id>`, `UNLOCK:<id>`, `UNLOCK_ALL`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Waiting: startRound() [>= 2 active boxes, Red 255,0,0 + UNLOCK]
    Waiting --> Finished: All survivors false-start (999999ms) -> evaluateSlowest
    Waiting --> Active: 1.5s–5.0s timer [Survivors Green 0,255,0 + 30ms ticker]
    Active --> Finished: All survivors pressed (or elimEvaluate) -> slowest eliminated
    Finished --> Waiting: elimStartNextRound() (remainingActive > 1)
    Finished --> Champion: remainingActive == 1 [elimWinnerId + Green 0,255,0]
    Champion --> Idle: resetRound()
```

## 6. Localization

Defined in `host-app/src/hooks/useI18n.ts` under the `modeElimination*`, `elim*`, and `projector*` keys:

| Key | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeElimination` | `Elimination` | `Выбывание` |
| `elimEvaluateBtn` | `Eliminate Slowest` | `Устранить медленнейшего` |
| `elimWinnerLabel` | `Last Standing!` | `Последний оставшийся!` |
| `projectorSlowest` | `SLOWEST!` | `САМЫЙ МЕДЛЕННЫЙ!` |
| `projectorEliminated` | `ELIMINATED` | `ВЫБЫЛ` |
| `elimNextRoundBtn` | `Next Round` | `Следующий раунд` |
| `elimWaitingPress` | `Waiting for all players to press...` | `Ожидаем нажатия всех игроков...` |
| `pressedThisRound` / `eliminatedTotal` | `Pressed This Round` / `Eliminated Total` | `Нажали в раунде` / `Всего выбыло` |
| `excludeFromRound` | `Exclude from Round` | `Исключить из раунда` |

## 7. Limitations & Edge Cases

- **Inverted False-Start Audio Cue (`TD-010`):** `elimStartNextRound` currently triggers `SoundEffectType.FalseStart` when transitioning to `Active` (`GO!`), whereas actual early presses during `Waiting` play no audio cue.
- **Multiple Simultaneous False Starts:** Because `evaluateSlowestAndEliminate` eliminates only `pressEntries[0].id`, if two or more players false-start (`999999 ms`) in the same round, only the first box in array order is eliminated while other false-starters advance.
- **Missing Key & Projector Exclusion Sync (`TD-013`, `TD-010`):** `EliminationAdminControls` calls missing key `t("buttons")`, omits `excludedBoxIds` from projector state sync, and `EliminationPresenterView` renders `GO!` at `z-[100]` above Master Pause (`z-50`).

## 8. Acceptance Checklist

- [ ] Starting with `< 2` active online boxes prevents knockout progression; with `>= 2` boxes, survivors arm in Red (`255, 0, 0`) unlocked and turn Green (`0, 255, 0`) after `1.5s–5.0s`.
- [ ] Pressing during `Waiting` locks the box and assigns the `999999 ms` false-start penalty.
- [ ] Once all survivors press, the highest-time box is added to `elimEliminatedIds`, locked on Red (`255, 0, 0`), and excluded from subsequent rounds.
- [ ] When exactly `1` active box remains, `elimWinnerId` is crowned, `RoundWin` plays, and the champion's box lights Green (`0, 255, 0`).
