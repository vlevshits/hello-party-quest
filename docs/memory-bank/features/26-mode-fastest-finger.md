# Mode 6 — Fastest Finger — Implementation Memory

**Docs:** [EN](../../en/features/26-mode-fastest-finger.md) · [RU](../../en/features/26-mode-fastest-finger.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md), [05](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary

Fastest Finger (`OperatingMode.FastestFinger = 6`, UI: "Fastest Finger" / "Быстрый палец") is a multi-round reflex benchmark (`roundsLimit`, default `5`). Each round starts with a Red wait phase (`1.5s–5.0s` random delay) that penalizes premature presses with false-start disqualification, then flashes Green ("GO!") and measures millisecond reaction times. Even after the first valid press claims `+1` point and sets `RoundStatus.Finished`, remaining non-disqualified boxes stay unlocked so every participant can record a personal reaction split before `LOCK_ALL` fires.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/fastestFinger/index.ts`, `host-app/src/modes/config.ts` | `useFastestFingerMode` (`roundStatus`, `ffPhase`, `winnerId`, `ffReactionMs`, `ffDisqualified`, `timers`, `scores`, `bestReactions`, `roundsLimit`, `currentRound`, `isMatchFinished`, `nextRound`), `MODE_CONFIGS[OperatingMode.FastestFinger]` |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `setColor` (`RGB(255,0,0)` / `RGB(0,255,0)`), `setHexColor`, `lockBox`, `unlockBox`, `lockAll`, `unlockAll`, `SoundEffectType.FalseStart`, `SoundEffectType.Buzzer`, `SoundEffectType.RoundWin` |
| Components | `host-app/src/components/modes/fastestFinger/admin-controls.tsx`, `host-app/src/components/modes/fastestFinger/presenter-view.tsx` | `FastestFingerAdminControls` (yellow accent, `Stepper` + live/final standings), `FastestFingerPresenterView` (full-screen Red/Green reflex cues + podium) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.FastestFinger`, `FastestFingerPhase` (`Idle`, `Waiting`, `Active`, `Finished`), `RoundStatus` (`Idle`, `Waiting`, `Active`, `Finished`), `BoxAssignmentStrategy` (`SoloIndividual`, `DedicatedPerTeam`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeFastestFinger`, `modeFastestFingerDesc`, `ffWaitSignal`, `ffPressNow`, `ffFalseStart`, `ffDisqualified`, `ffReactionTime`, `ffNextRoundBtn`, `ffStandingsTitle`, `ffMatchWinner`, `ffBestReaction`, `ffNoValidPresses` |
| Persistence | None (ephemeral match state) | Standby colors restored from `box.color` on `resetRound()` |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Red Wait & False-Start Trap (`Idle` -> `Waiting`):**
   - Host configures `roundsLimit` (`Stepper` `1–50`, default `5`) and clicks `startRound` (`currentRound = 1`, clears `scores` and `bestReactions`).
   - `runRound()` sets `ffPhase = FastestFingerPhase.Waiting` and `roundStatus = RoundStatus.Waiting`, clears `ffDisqualified` and `stoppedTimersRef`, sets all boxes Red (`setColor(id, 255, 0, 0)` + `unlockBox(id)`), and schedules GO after `1500 + Math.random() * 3500` ms (`1.5s–5.0s`).
   - Any `BoxEventStatus.Pressed` during `Waiting` plays `SoundEffectType.FalseStart`, appends `box_id` to `ffDisqualified` (for the **current round only**), and locks that box (`LOCK:<id>`).
2. **Green GO! & Split-Timer Collection (`Waiting` -> `Active` -> `Finished`):**
   - When the random wait timer fires, `goTimestampRef.current = Date.now()`, `ffPhase = FastestFingerPhase.Active`, `roundStatus = RoundStatus.Active`, non-disqualified boxes turn Green (`setColor(id, 0, 255, 0)`), and a `30ms` `setInterval` ticks `timers[b.id]` for active unpressed boxes.
   - **First valid press (`winnerId === null`):** records `reaction = Math.max(0, Date.now() - goTimestampRef.current)`, plays `SoundEffectType.Buzzer`, sets `winnerId`, `ffReactionMs = reaction`, `scores[box_id] += 1`, `ffPhase = FastestFingerPhase.Finished`, `roundStatus = RoundStatus.Finished`, updates `bestReactions[box_id]`, and locks `box_id` (`LOCK:<id>`).
   - **Late finishers (`roundStatus === Finished`):** remaining non-disqualified boxes can still press once to freeze `stoppedTimersRef[box_id]` and update `bestReactions[box_id]`, locking individually (`LOCK:<id>`). When every online non-disqualified box has pressed, clears the `30ms` ticker, plays `SoundEffectType.RoundWin`, and sends `LOCK_ALL`.
3. **Multi-Round Progression & Standings:**
   - Host clicks `ffNextRoundBtn` (`nextRound()`) while `currentRound < roundsLimit` to run the next round; when `currentRound >= roundsLimit` and `ffPhase === Finished`, `isMatchFinished` becomes `true` and `FastestFingerPresenterView` renders the final championship leaderboard.

## 4. Invariants & Business Rules

- **Timings & Scoring:** Random wait = `1500–5000ms`; live ticker = `30ms`; round win = `+1` point (`scores[id]`); leaderboard sort = descending `scores`, tie-broken by ascending `bestReactions[id]` (`ms`).
- **Per-Round Disqualification:** `ffDisqualified` is cleared inside `runRound()` at the beginning of each round; a false start only forfeits the current round.
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Team`; `SoloIndividual` in Solo and `DedicatedPerTeam` in Team.

## 5. Decisions

- **Post-Winner Split Capture:** Keeping non-winner boxes unlocked after `ffPhase` transitions to `Finished` lets every player see their exact millisecond reaction split on the round leaderboard without changing who won the point.

## 6. Gotchas & Known Limitations

- **Full-Screen Green Overlay Covers Projector Master Pause:** In `FastestFingerPresenterView`, `ffPhase === "active"` renders a `fixed inset-0 z-[100] bg-emerald-500` overlay, sitting *above* the global Master Pause overlay (`z-50` in `host-app/src/components/ProjectorView.tsx`).
- **Misleading EN Localization Copy:** `modeFastestFingerDesc` in `host-app/src/hooks/useI18n.ts` says *"Pressing on RED results in permanent disqualification!"* whereas RU (`"фальстарт и дисквалификация"`) and `useFastestFingerMode` only disqualify the player for the single round.
- **All-Players False Start Deadlock:** If every active player false-starts during `Waiting`, the random timeout still transitions to `Active` ("GO!" green screen) with zero eligible boxes and never auto-completes until the host clicks `resetRound`.
- **No Sound on GO Signal:** Unlike Elimination, Fastest Finger plays no audio cue when transitioning from Red (`Waiting`) to Green (`Active`), relying purely on screen and hardware LED color change.

## 7. Extension Points

- **Auto-End Round When All Disqualified:** Cancel `waitTimeoutRef` and transition straight to `Finished` (`winnerId = null`) as soon as `disqualifiedRef.current.length >= activeOnlineBoxes.length`.

_Last curated: 2026-11-11 (memory bank bootstrap)_
