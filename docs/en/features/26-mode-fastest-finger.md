# Mode 6: Fastest Finger

> **Status:** Implemented · **Code:** `host-app/src/modes/fastestFinger/index.ts`, `host-app/src/components/modes/fastestFinger/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md), [05 Configuration](../05_configuration.md)

## 1. Overview

**Fastest Finger** (`OperatingMode.FastestFinger = 6`) is a multi-round reflex championship designed to measure pure reaction speed while penalizing premature button presses. Players or teams wait on an armed **Red** signal for an unpredictable delay (`1.5s–5.0s`); pressing early results in immediate single-round false-start disqualification, whereas pressing first after the **Green ("GO!")** signal awards `+1` round win. Remaining eligible boxes stay unlocked after the winner buzzes so every participant records a millisecond split time.

## 2. User Experience

- **Operator Console (iPad / Mac):** Yellow-accented `FastestFingerAdminControls` inside `RoundControlCenter` exposes a `Stepper` for `roundsLimit` (`1–50`, default `5`), `Start Game` / `Next Round` / `Skip` / `Reset Round` controls, false-start badges, live millisecond split timers, and cumulative standings (`Wins` + `Best Reaction`).
- **Spectator Projector:** `FastestFingerPresenterView` displays a high-contrast Red `"Get Ready..."` hold screen, flashes a full-bleed emerald `"GO!"` overlay when active, and transitions to round split times and the final championship podium once `currentRound >= roundsLimit`.
- **Hardware Feedback:** Active WS2812 rings turn solid Red (`RGB(255, 0, 0)`) while unlocked during `Waiting`, switch to solid Green (`RGB(0, 255, 0)`) on `GO!`, and lock individually (`LOCK:<id>`) upon a false start or valid press. Web Audio fires `SoundEffectType.FalseStart` on early presses, `SoundEffectType.Buzzer` on the winning press, and `SoundEffectType.RoundWin` when all eligible boxes finish or the match concludes.

## 3. Rules & Behaviour

- **Assignment Model:** Supports both `GameFormat.Solo` (`ButtonAssignmentMode.SoloIndividual`) and `GameFormat.Team` (`ButtonAssignmentMode.DedicatedPerTeam`, default).
- **Phase Lifecycle (`FastestFingerPhase` & `RoundStatus`):**
  1. `Idle`: Match unstarted; standby palette colors active.
  2. `Waiting`: `runRound(roundNum)` sets all boxes to `RGB(255, 0, 0)` and **unlocked** (`UNLOCK:<id>`), then schedules the GO trigger with `delay = 1500 + Math.random() * 3500` ms (`1.5s–5.0s`). Any `PRESSED` event appends `box_id` to `ffDisqualified` for the current round, plays `SoundEffectType.FalseStart`, and sends `LOCK:<id>`.
  3. `Active`: Records `ffGoStartRef = Date.now()`, turns non-disqualified boxes Green (`RGB(0, 255, 0)`), and starts a `30 ms` `setInterval` updating `timers[boxId]`.
  4. `Finished`: First valid press sets `winnerId`, records `ffReactionMs = Date.now() - ffGoStartRef`, increments `scores[box_id]` by `+1`, updates `bestReactions[box_id]`, locks `box_id`, and sets `RoundStatus.Finished`. Remaining non-disqualified boxes can still press once to freeze `stoppedTimersRef[box_id]` and update `bestReactions[box_id]`. Once all eligible boxes press, the `30 ms` ticker stops, `SoundEffectType.RoundWin` plays, and `LOCK_ALL` is sent.
- **Standings Tie-Breaker:** Participants sort by descending `scores[id]` (round wins), then ascending `bestReactions[id]` (fastest personal millisecond split).

## 4. Configuration & Persistence

| Parameter | Identifier | Default | Range / Options | Persistence |
| :--- | :--- | :---: | :---: | :--- |
| Rounds Limit | `roundsLimit` | `5` | `1` – `50` (step `1`) | Ephemeral React state |
| Random GO Delay | `delay` (`runRound`) | Random | `1500 ms` – `5000 ms` | Hardcoded constant |
| Live Split Ticker | `tickerIntervalRef` | `30 ms` | Fixed interval | Ephemeral ref |

Standby hardware colors are restored from each `ButtonBox.color` via `SET_COLOR` + `UNLOCK_ALL` on `resetRound()`.

## 5. Technical Architecture

- **Core Hook & Views:** `useFastestFingerMode` (`host-app/src/modes/fastestFinger/index.ts`), `MODE_CONFIGS[OperatingMode.FastestFinger]` (`host-app/src/modes/config.ts`), `FastestFingerAdminControls` (`admin-controls.tsx`), and `FastestFingerPresenterView` (`presenter-view.tsx`).
- **Projector Sync Payload (`useProjectorSync`):** Streams `roundStatus`, `ffPhase`, `winnerId`, `ffReactionMs`, `ffDisqualified`, `timers`, `scores`, `bestReactions`, `currentRound`, and `roundsLimit` over `BroadcastChannel` (desktop) or `ExternalDisplayManager` (`WKScriptMessageHandler` on iPadOS).
- **Tauri IPC & Events:** Subscribes to `button-event` (`BoxEventStatus.Pressed`) via `serialReceiver.onButtonEvent` and sends Serial/BLE commands via `send_serial_cmd` / `send_ble_cmd`.
- **Serial Commands Used:** `SET_COLOR:<id>:255,0,0`, `SET_COLOR:<id>:0,255,0`, `UNLOCK:<id>`, `LOCK:<id>`, `LOCK_ALL`, `UNLOCK_ALL`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Waiting: startRound() / nextRound() [Red 255,0,0 + UNLOCK]
    Waiting --> Waiting: Early PRESSED -> ffDisqualified + LOCK:<id>
    Waiting --> Active: 1.5s–5.0s timer [Green 0,255,0 + 30ms ticker]
    Active --> Finished: First valid PRESSED -> winnerId (+1 win) + LOCK:<id>
    Finished --> Finished: Remaining boxes PRESSED -> record split + LOCK:<id>
    Finished --> Waiting: nextRound() (currentRound < roundsLimit)
    Finished --> Idle: resetRound() [Restore palette + UNLOCK_ALL]
```

## 6. Localization

Defined in `host-app/src/hooks/useI18n.ts` under the `modeFastestFinger*` and `ff*` keys:

| Key | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeFastestFinger` | `Fastest Finger` | `Быстрый палец` |
| `ffGetReady` / `ffGo` | `Get Ready...` / `GO!` | `Приготовьтесь...` / `ГО!` |
| `ffWinnerLabel` | `First Finger!` | `Быстрый палец!` |
| `ffBestReaction` | `Best Reaction` | `Лучшая реакция` |
| `ffMatchWinner` | `Match Winner!` | `Победитель матча!` |
| `ffDisqualifiedLabel` | `Disqualified` | `Дисквалифицировано` |
| `ffReactionLabel` | `Reaction Time` | `Время реакции` |
| `ffWins` | `Wins` | `Побед` |
| `ffWaitDesc` | `Wait for the GO signal! Pressing early will disqualify you.` | `Ждите сигнала ГО! Преждевременное нажатие дисквалифицирует.` |

## 7. Limitations & Edge Cases

- **Single-Round Disqualification vs. EN Description Copy:** `ffDisqualified` is cleared at the start of every round (`runRound`), whereas English `modeFastestFingerDesc` says *"permanent disqualification"*.
- **All-Players False Start:** If every connected box false-starts during `Waiting`, the timeout still transitions to `Active` (`GO!`) with zero eligible boxes until the host clicks `Skip` or `Reset Round`.
- **Projector Overlay Stacking & Impure `setState` (`TD-010`):** `FastestFingerPresenterView` renders the active green flash at `z-[100]` (above the `z-50` Master Pause overlay), and button-press side effects currently execute inside `setRoundStatus` updater callbacks (`TD-001` also forces locked boxes red on hardware).

## 8. Acceptance Checklist

- [ ] Starting a match sets all active boxes to Red (`255, 0, 0`) unlocked and waits between `1.5 s` and `5.0 s` before turning Green (`0, 255, 0`).
- [ ] Pressing during `Waiting` plays `FalseStart`, marks the box in `ffDisqualified` for that round only, and locks its hardware input.
- [ ] The first valid press after `GO!` awards `+1` score, records millisecond `ffReactionMs`, and allows remaining non-disqualified boxes to capture personal split times.
- [ ] Completing `roundsLimit` rounds displays the final standings sorted by wins and best reaction time, and `Reset Round` restores standby colors.
