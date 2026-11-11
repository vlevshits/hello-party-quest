# Mode 8 — Elimination — Implementation Memory

**Docs:** [EN](../../en/features/28-mode-elimination.md) · [RU](../../en/features/28-mode-elimination.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md) · **Status:** implemented

## 1. Summary

Elimination (`OperatingMode.Elimination = 8`, UI: "Elimination" / "Выбывание") is a last-player-standing survival tournament across `N - 1` reflex rounds. Each round holds surviving boxes on Red (`1.5s–5.0s` random delay) before switching to Green ("GO!"). Once all surviving boxes press (or false-start with a `999999ms` penalty), the slowest player is eliminated and locked on Red for the rest of the match until a single champion (`elimWinnerId`) remains. Notable bugs: `useEliminationMode` plays `SoundEffectType.FalseStart` on the **GO!** transition while playing no sound on an actual false start, and only eliminates one player per round even when multiple players false-start.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/elimination/index.ts`, `host-app/src/modes/config.ts` | `useEliminationMode` (`roundStatus`, `ffPhase`, `eliminatedIds`, `lastEliminatedId`, `elimWinnerId`, `timers`, `currentRound`, `excludedBoxIds`, `nextRound`, `excludeBoxFromRound`), `MODE_CONFIGS[OperatingMode.Elimination]` |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `setColor` (`RGB(255,0,0)` wait/eliminated, `RGB(0,255,0)` active/winner), `setHexColor`, `lockBox`, `unlockBox`, `unlockAll`, `SoundEffectType` (`FalseStart`, `Buzzer`, `Incorrect`, `RoundWin`) |
| Components | `host-app/src/components/modes/elimination/admin-controls.tsx`, `host-app/src/components/modes/elimination/presenter-view.tsx` | `EliminationAdminControls` (red accent), `EliminationPresenterView` (survival counter, live splits, knockout & champion banners) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.Elimination`, `FastestFingerPhase` (`Idle`, `Waiting`, `Active`, `Finished`), `RoundStatus` (`Idle`, `Waiting`, `Active`, `Finished`), `BoxAssignmentStrategy` (`SoloIndividual`, `DedicatedPerTeam`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeElimination`, `modeEliminationDesc`, `elimActivePlayers`, `elimEliminatedThisRound`, `elimChampion`, `elimNextRoundBtn`, `elimMinTwoPlayers`, `elimEliminatedBadge`, `elimSlowestPress`, `elimLastStanding` |
| Persistence | None (ephemeral tournament state) | Standby colors restored from `box.color` on `resetRound()` |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Tournament Start & Red Wait (`Idle` -> `Waiting`):**
   - Requires `activeBoxesCount >= 2` (`!b.isOffline && !excludedBoxIds.includes(b.id)`). `startRound()` resets `eliminatedIds = []`, `elimWinnerId = null`, `currentRound = 1`, and calls `runRound([])`.
   - `runRound(currentEliminated)` sets `ffPhase = FastestFingerPhase.Waiting` and `roundStatus = RoundStatus.Waiting`. Eliminated/excluded boxes receive `LOCK:<id>` + Red `RGB(255, 0, 0)`; active survivors receive Red `RGB(255, 0, 0)` + `UNLOCK:<id>`. Schedules GO after `1500 + Math.random() * 3500` ms (`1.5s–5.0s`).
   - **False Start (`Waiting`):** pressing early assigns `stoppedTimersRef[box_id] = 999999` ms and sends `LOCK:<id>`. If every active survivor false-starts during `Waiting`, cancels `waitTimeoutRef` and immediately runs `evaluateSlowestAndEliminate()`.
2. **Green GO! & Slowest Knockout (`Waiting` -> `Active` -> `Finished`):**
   - When `waitTimeoutRef` fires, sets `ffPhase = FastestFingerPhase.Active`, `roundStatus = RoundStatus.Active`, plays `SoundEffectType.FalseStart` (see Gotchas), lights surviving unpressed boxes Green (`RGB(0, 255, 0)`), and starts a `30ms` live `timers` ticker.
   - Each valid press plays `SoundEffectType.Buzzer`, freezes `stoppedTimersRef[box_id] = Math.max(0, Date.now() - goTimestampRef.current)`, and sends `LOCK:<id>`.
   - Once all active (`!isOffline && !eliminated && !excluded`) boxes have an entry in `stoppedTimersRef`, `evaluateSlowestAndEliminate()` sorts `pressEntries` descending by `ms`, picks `slowestId = pressEntries[0].id`, appends it to `eliminatedIds`, sets `lastEliminatedId = slowestId`, locks `slowestId` on Red (`RGB(255, 0, 0)`), and sets `ffPhase = FastestFingerPhase.Finished`, `roundStatus = RoundStatus.Finished`.
3. **Champion Crown or Next Round:**
   - If `remainingActive.length === 1`, sets `elimWinnerId = champion.id`, plays `SoundEffectType.RoundWin`, unlocks the champion (`UNLOCK:<id>`), and lights its box Green (`RGB(0, 255, 0)`).
   - Otherwise plays `SoundEffectType.Incorrect` and waits for the host to click `elimNextRoundBtn` (`nextRound()` -> increments `currentRound` and calls `runRound(eliminatedRef.current)`).

## 4. Invariants & Business Rules

- **Timings & Penalties:** Random wait = `1500–5000ms`; live ticker = `30ms`; false-start sentinel = `999999ms` (displayed on UI via `ms >= 999999 ? t("ffFalseStart") : "${ms} ms"`).
- **Mid-Round Disconnect / Exclusion Safety:** A `useEffect` watching `[boxes, excludedBoxIds, roundStatus]` auto-triggers `evaluateSlowestAndEliminate()` if the last unpressed survivor disconnects or is excluded via `excludeBoxFromRound(boxId)` (provided `>= 1` press was already recorded).
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Team`; `SoloIndividual` in Solo and `DedicatedPerTeam` in Team.

## 5. Decisions

- **Sentinel Penalty (`999999ms`) Over Instant Elimination:** Recording `999999ms` for false starts unifies early presses and slow presses into a single `evaluateSlowestAndEliminate` pass at the end of the round.

## 6. Gotchas & Known Limitations

- **Inverted Audio Cues on False Start vs GO:** `useEliminationMode` plays `SoundEffectType.FalseStart` when **GO!** fires (`Waiting -> Active`) and plays **zero audio** when a player actually false-starts during `Waiting`!
- **Multiple False Starts Only Eliminate One Player:** Because `evaluateSlowestAndEliminate` sorts `[id, ms]` descending and takes `pressEntries[0]`, if two or more players false-start (`999999ms`), only the first entry in object insertion order is eliminated—the other false-starters survive into the next round!
- **Full-Screen Green Overlay Covers Projector Master Pause:** Like Fastest Finger, `EliminationPresenterView` renders `ffPhase === "active"` at `fixed inset-0 z-[100] bg-emerald-500`, masking `ProjectorView` Master Pause (`z-50`).
- **`excludedBoxIds` Not Synced to Projector & Missing `t("buttons")`:** `EliminationAdminControls` renders raw `"buttons"` via missing `t("buttons")` and omits `excludedBoxIds` from `onGameStateChange`, skewing `activeCount` and `isAllPressed` on `EliminationPresenterView` when a box is excluded.

## 7. Extension Points

- **Eliminate All False-Starters Option:** Eliminate all `999999ms` entries simultaneously (preserving at least 1 champion if everyone false-starts) and swap the GO cue to a clean start whistle/beep while restoring `SoundEffectType.FalseStart` on early presses.

_Last curated: 2026-11-11 (memory bank bootstrap)_
