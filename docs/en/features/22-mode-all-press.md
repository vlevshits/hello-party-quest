# Mode 2 — All-Press Challenge

> **Status:** Implemented · **Code:** `host-app/src/modes/pressAll/index.ts`, `host-app/src/components/modes/pressAll/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md)

## 1. Overview

**All-Press Challenge** (`OperatingMode.PressAll = 2`) is a cooperative synchronization and readiness mode where every active **Button Box** must be pressed once to finish the round. Each pressed box locks individually with its split time frozen, while the host can exclude absent or faulty boxes mid-round without aborting team progress.

## 2. User Experience

- **Operator Console (iPad / Mac):** `PressAllAdminControls` renders inside a sky-accented (`border-sky-500/30`) **Round Control Center** with a `CheckSquare` icon (`text-sky-400`). During `Active`, it shows a pulsing `Waiting for all buttons to press... (M/N)` counter plus per-box `#id` status chips with an inline `UserX` (**Exclude from Round**) button on unpressed boxes. In `Team` format, `DeviceGrid` mounts `TeamTurnBanner` for **Shared Board (Team Rotation)**.
- **Spectator Projector:** `PressAllPresenterView` displays a `Progress: M / N` header badge and a 1/2/3-column grid of button cards showing `WAITING...` or `PRESSED` alongside live `0.00s` split timers. When all active boxes finish (`RoundStatus.AllPressed`), it zooms in an emerald `CheckCircle2` emblem (`All Pressed` / `SUCCESS`) with final per-box split times.
- **Hardware Feedback:** `UNLOCK_ALL` opens all boxes on start; each valid press sends `LOCK:<box_id>` and plays `SoundEffectType.Buzzer`, except the final required press which plays `SoundEffectType.RoundWin`.

## 3. Rules & Behaviour

- **FSM Lifecycle:** Transitions `RoundStatus.Idle` → `RoundStatus.Active` → `RoundStatus.AllPressed` → `RoundStatus.Idle`.
- **Individual Lock & Split Timers:** `startRound()` clears `pressedBoxesRef` and `excludedBoxIds`, sends `UNLOCK_ALL`, and runs a `50 ms` `setInterval` updating `timers[b.id]` for unpressed boxes. Each `BoxEventStatus.Pressed` in `Active` records `timers[box_id]`, adds `box_id` to `pressedBoxesRef`, and sends `LOCK:<box_id>`.
- **Completion Predicate:** After a press, `remainingUnpressed` filters `boxes` where `b.id !== payload.box_id && !b.isOffline && !excludedBoxIdsRef.has(b.id) && !b.isLocked && !pressedBoxesRef.has(b.id)`. When `remainingUnpressed.length === 0`, status switches to `RoundStatus.AllPressed`.
- **Mid-Round Exclusion & Offline Recovery:** Calling `excludeBoxFromRound(boxId)` (or a box turning `isOffline`) re-checks remaining active boxes; if `pressedBoxesRef.size > 0` and zero active unpressed boxes remain, the round auto-completes with `SoundEffectType.RoundWin`.
- **Assignment & Turn Queue:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`. Uses `SoloIndividual` in `Solo` and `SharedTeamRotation` (`Button #N`) in `Team`, where `TeamTurnBanner` optionally auto-advances to the next team `3 s` after `AllPressed`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Mode selected / resetRound (UNLOCK_ALL)
    Idle --> Active: startRound (clear exclusions, UNLOCK_ALL, 50 ms timer)
    Active --> Active: Press with remaining > 0 (LOCK boxId + Buzzer SFX)
    Active --> Active: excludeBoxFromRound (remaining > 0 or pressed == 0)
    Active --> AllPressed: Last active box pressed or excluded/offline (RoundWin SFX)
    AllPressed --> Idle: resetRound (UNLOCK_ALL)
```

## 4. Configuration & Persistence

| Parameter / Store | Default | Range / Values | Persistence Key / Location |
| :--- | :--- | :--- | :--- |
| Game Format | `GameFormat.Solo` (`"solo"`) | `solo`, `team` | Managed by `useTeamManager` (`localStorage` session) |
| Auto-Advance Team Queue | `false` | `true`, `false` (`3 s` countdown) | `localStorage["quest_hub_auto_advance_turns"]` |
| Excluded Boxes (`excludedBoxIds`) | `[]` | Box IDs excluded for current round | Ephemeral React state (cleared on `startRound` / `resetRound`) |

## 5. Technical Architecture

| Layer | Module / Path | Responsibility |
| :--- | :--- | :--- |
| Mode Hook | `host-app/src/modes/pressAll/index.ts` | `usePressAllMode` FSM (`Idle` → `Active` → `AllPressed`), `50 ms` split timers, `excludeBoxFromRound` |
| Operator UI | `host-app/src/components/modes/pressAll/admin-controls.tsx` | Sky `PressAllAdminControls`, `(M/N)` counter, per-box `#id` chips with `UserX` exclusion |
| Projector UI | `host-app/src/components/modes/pressAll/presenter-view.tsx` | `PressAllPresenterView` progress header, per-box split cards, `AllPressed` completion view |
| Turn Queue | `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | `SharedTeamRotation` queue with optional `3 s` auto-advance on `RoundStatus.AllPressed` |
| Services & ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `UNLOCK_ALL`, `LOCK:<id>`; `Buzzer` & `RoundWin` SFX |

- **Projector Sync (`GameStateSync`):** Pushes `{ roundStatus, timers, excludedBoxIds }` on state and timer ticks.
- **Navigation Guard:** Reports `isRoundActive = true` while `roundStatus === RoundStatus.Active`.

## 6. Localization

| Key (`useI18n.ts`) | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modePressAll` | All-Press Challenge | Нажатие всех |
| `modePressAllDesc` | Each button must press once to lock. Reset when all finish. | Каждый пульт нажимается один раз и блокируется. |
| `waitingAllPresses` | Waiting for all buttons to press... | Ожидание нажатия всех кнопок... |
| `excludeFromRound` | Exclude from Round | Исключить из раунда |
| `statusAllPressed` / `progress` | All Pressed / Progress | Все нажали / Прогресс |

## 7. Limitations & Edge Cases

- **Missing `t("buttons")` Key ([TD-013](../../technical-debt.md)):** `PressAllAdminControls` calls `t("buttons")`, which is absent from `useI18n.ts`, rendering raw `"buttons:"` in both English and Russian.
- **Impure State Updater ([TD-010](../../technical-debt.md)):** `usePressAllMode` runs `setTimers`, `serialReceiver.lockBox`, and `soundEngine.playSfx` inside `setRoundStatus`.
- **Projector Progress in Test Mode & Exclusions:** `PressAllPresenterView` detects pressed boxes via `b.isLocked || b.lastEvent === "SUCCESS"`. In disconnected **Test Mode**, `b.isLocked` stays `false` and `lastEvent` is `"PRESSED"`, leaving projector progress at `0 / N` until `AllPressed`. `PressAllPresenterView` also ignores `excludedBoxIds` in its `totalPlayers` count.
- **Exclusion Without Hardware Lock & Red Lock LEDs ([TD-001](../../technical-debt.md), [TD-003](../../technical-debt.md)):** `excludeBoxFromRound` neither sends `LOCK:<id>` nor filters `excludedBoxIdsRef` on incoming presses; physically locked boxes glow solid red `(255,0,0)` (`TD-001`), and desktop presses trigger `enigo` hotkeys (`TD-003`).

## 8. Acceptance Checklist

- [ ] Pressing intermediate boxes in `Active` plays `SoundEffectType.Buzzer`, freezes each box's split timer, and sends `LOCK:<id>`.
- [ ] Pressing the final remaining active box plays `SoundEffectType.RoundWin` and transitions to `RoundStatus.AllPressed`.
- [ ] Excluding the last unpressed box via `UserX` (after `>= 1` box has already pressed) immediately completes the round (`AllPressed`).
- [ ] Excluding all boxes before any box has pressed keeps the round in `RoundStatus.Active` (`pressedBoxesRef.size === 0` guard).
- [ ] Starting or resetting a round clears all `excludedBoxIds` and unlocks every box (`UNLOCK_ALL`).
