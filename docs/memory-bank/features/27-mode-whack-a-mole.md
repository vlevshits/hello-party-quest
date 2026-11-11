# Mode 7 — Whack-a-Mole — Implementation Memory

**Docs:** [EN](../../en/features/27-mode-whack-a-mole.md) · [RU](../../en/features/27-mode-whack-a-mole.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md), [05](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary

Whack-a-Mole (`OperatingMode.WhackMole = 7`, UI: "Whack-a-Mole" / "Удар по кроту") is an arcade reflex mode where all hardware button LEDs are extinguished (`RGB(0,0,0)`) and single random buttons light up in vibrant orange (`RGB(255, 100, 0)`) as "moles". Players race to hit `moleScoreLimit` (default `10`) before `moleTimeLimit` (default `60s`) expires, while unhit moles vanish after `moleInterval` (default `2.0s`) and count as misses. Notable deviations from `docs/en/02_gameplay_mechanics.md`: moles light in pure orange `RGB(255, 100, 0)` (not "orange-green"), and hitting a mole waits a random `0.5s–5.0s` delay (`scheduleNextMole`) rather than spawning the next mole immediately.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/whackMole/index.ts`, `host-app/src/modes/config.ts` | `useWhackMoleMode` (`roundStatus`, `moleBoxId`, `moleScore`, `moleMisses`, `moleScoreLimit`, `moleTimeLimit`, `moleRemainingSec`, `moleInterval`, `roundResult`), `MODE_CONFIGS[OperatingMode.WhackMole]` |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `setColor` (`RGB(0,0,0)` dark, `RGB(255,100,0)` mole, `RGB(0,255,0)` 300ms hit flash), `setHexColor`, `unlockBox`, `lockAll`, `unlockAll`, `SoundEffectType.Correct`, `SoundEffectType.RoundWin` |
| Components | `host-app/src/components/modes/whackMole/admin-controls.tsx`, `host-app/src/components/modes/whackMole/presenter-view.tsx`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | `WhackMoleAdminControls` (emerald accent, 3 `Stepper` controls), `WhackMolePresenterView`, `TeamTurnBanner` (`SharedTeamRotation`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.WhackMole`, `RoundStatus` (`Idle`, `Active`, `Finished`), `RoundResult` (`Success`, `Failed`), `BoxAssignmentStrategy` (`SoloIndividual`, `SharedTeamRotation`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeWhackMole`, `modeWhackMoleDesc`, `targetScore`, `timeLimit`, `moleStayTime`, `moleActiveTarget`, `moleWaitingSpawn`, `moleGoalReached`, `moleTimeOut`, `moleWatchButtons`, `moleScoreLabel`, `moleMissesLabel`, `moleTimeLeft`, `hitMoleTarget`, `awaitingNextMole` |
| Persistence | `localStorage` | `quest_hub_auto_advance_turns` (`TeamTurnBanner` in Team format); standby colors restored from `box.color` |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Session Start & Darkened Field (`Idle` -> `Active`):**
   - Host configures `moleScoreLimit` (`Stepper` `1–50`, step `1`, default `10`), `moleTimeLimit` (`Stepper` `5–300s`, step `5s`, default `60s`), and `moleInterval` (`Stepper` `0.5–5.0s`, step `0.5s`, default `2.0s`).
   - `startRound()` clears score/misses, sets all boxes to black (`setColor(b.id, 0, 0, 0)` + `unlockBox(b.id)`), starts a `1000ms` countdown interval on `moleRemainingSec`, sets `roundStatus = RoundStatus.Active`, and calls `scheduleNextMole()`.
2. **Spawn, Hit & Escape Cycle (`Active`):**
   - `scheduleNextMole()` waits `500 + Math.random() * 4500` ms (`0.5s–5.0s`), picks a uniform random box from `boxesRef.current`, lights it orange (`setColor(targetBox.id, 255, 100, 0)`), sets `moleBoxId`, and starts `moleEscapeTimeoutRef` (`moleInterval * 1000` ms).
   - **Mole Hit (`payload.box_id === activeMoleId`):** cancels `moleEscapeTimeoutRef`, clears `moleBoxId`, increments `moleScore`, plays `SoundEffectType.Correct`, flashes the hit box Green (`setColor(id, 0, 255, 0)`) for `300ms` before turning it back off (`RGB(0, 0, 0)`). If `nextScore >= moleScoreLimit`, plays `SoundEffectType.RoundWin`, sends `LOCK_ALL`, and ends with `RoundStatus.Finished` + `RoundResult.Success`; otherwise calls `scheduleNextMole()`.
   - **Mole Escape (Timeout):** if unpressed after `moleInterval`, turns off `targetBox.id` (`RGB(0, 0, 0)`), increments `moleMisses`, clears `moleBoxId`, and calls `scheduleNextMole()`.
   - **Wrong Button Press (`payload.box_id !== activeMoleId`):** completely ignored (no miss penalty, no sound, no lockout).
3. **Timer Expiry & Reset (`Active` -> `Finished` / `Idle`):**
   - When `moleRemainingSec` reaches `1 -> 0`, clears mole timers, sends `LOCK_ALL`, and transitions to `RoundStatus.Finished` + `RoundResult.Failed`.
   - `resetRound()` clears all timers, restores `b.color` via `setHexColor`, sends `UNLOCK_ALL`, and returns to `RoundStatus.Idle`.

## 4. Invariants & Business Rules

- **Timings & Defaults:** `moleScoreLimit = 10` (`1–50`), `moleTimeLimit = 60s` (`5–300s`), `moleInterval = 2.0s` (`0.5–5.0s`), random spawn delay = `500–5000ms`, green hit flash = `300ms`.
- **Zero Penalty on Non-Mole Presses:** Spamming dark buttons incurs no score deduction or `moleMisses` increment; `moleMisses` tracks escaped moles only.
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; `SoloIndividual` in Solo and `SharedTeamRotation` in Team.

## 5. Decisions

- **Randomized Inter-Mole Pause (`0.5s–5.0s`):** Unpredictable spawn delays prevent rhythm memorization, though long `4–5s` rolls can make tight time limits (`moleTimeLimit <= 20s` with `moleScoreLimit >= 10`) mathematically impossible.

## 6. Gotchas & Known Limitations

- **Active Mole LED Stays Lit on Time Expiry:** When the `1000ms` session countdown expires (`prev <= 1`), `useWhackMoleMode` clears `moleBoxId` in React state and calls `lockAll()`, **without** sending `setColor(activeMoleId, 0, 0, 0)`. Any mole lit at `t = 0` remains orange on hardware until `resetRound()`.
- **300ms Hit-Flash Timeout Untracked:** The `setTimeout` turning a green hit flash back to `RGB(0, 0, 0)` after `300ms` is not stored in a ref; hitting the winning mole and clicking `resetRound()` within `300ms` overwrites that box's restored standby color back to black.
- **Offline Boxes Can Spawn Moles:** `scheduleNextMole` picks from all `boxesRef.current` without filtering `!b.isOffline`, wasting `moleInterval` seconds and adding an unavoidable miss whenever an offline box is selected.
- **Impossible Config Combinations Unchecked:** `WhackMoleAdminControls` allows `moleTimeLimit = 5s` with `moleScoreLimit = 50` even though average spawn interval alone is `2.75s` per mole.

## 7. Extension Points

- **Wrong-Hit Penalty & Spawn Pacing:** Optionally penalize pressing dark boxes (`moleMisses + 1` + `SoundEffectType.Incorrect`), shorten post-hit spawn delay (`150–600ms`), and filter `!b.isOffline` when selecting `targetBox`.

_Last curated: 2026-11-11 (memory bank bootstrap)_
