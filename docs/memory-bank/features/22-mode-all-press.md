# Mode 2 — All-Press Challenge — Implementation Memory

**Docs:** [EN](../../en/features/22-mode-all-press.md) · [RU](../../en/features/22-mode-all-press.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md) · **Status:** implemented

## 1. Summary

All-Press Challenge (`OperatingMode.PressAll = 2`, UI: "All-Press Challenge" / "Нажатие всех") is a cooperative synchronization mode where every active button box must be pressed once to complete the round (`RoundStatus.AllPressed`). Individual buttons lock upon pressing (`LOCK:<id>`), and hosts can dynamically exclude non-participating or faulty boxes mid-round without aborting progress. Notable bugs/deviations: in disconnected Test Mode, `PressAllPresenterView` stays at `0 / N` during `Active` because it checks `b.isLocked` instead of `timers` or `PRESSED`, and `admin-controls.tsx` references a missing `t("buttons")` i18n key.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/pressAll/index.ts`, `host-app/src/modes/config.ts` | `usePressAllMode` (`roundStatus`, `timers`, `excludedBoxIds`, `startRound`, `resetRound`, `excludeBoxFromRound`), `MODE_CONFIGS[OperatingMode.PressAll]` |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `serialReceiver.lockBox`, `serialReceiver.unlockAll`, `SoundEffectType.Buzzer`, `SoundEffectType.RoundWin` |
| Components | `host-app/src/components/modes/pressAll/admin-controls.tsx`, `host-app/src/components/modes/pressAll/presenter-view.tsx`, `host-app/src/components/DeviceGrid.tsx`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | `PressAllAdminControls` (sky accent), `PressAllPresenterView`, per-card exclude action in `DeviceCard`, `TeamTurnBanner` (`SharedTeamRotation`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.PressAll`, `RoundStatus` (`Idle`, `Active`, `AllPressed`), `BoxAssignmentStrategy` (`SoloIndividual`, `SharedTeamRotation`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modePressAll`, `modePressAllDesc`, `allPressed`, `waitingForOthers`, `pressEveryButton`, `teamSynchronization`, `awaitingTeam`, `synchronized`, `totalTime` |
| Persistence | `localStorage` | `quest_hub_auto_advance_turns` (`TeamTurnBanner` 3s auto-rotation toggle when in Team format) |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Round Start (`Idle` -> `Active`):**
   - `startRound()` clears `timers`, `excludedBoxIds`, and `pressedBoxesRef`, sends `UNLOCK_ALL`, records `startTimeRef.current = Date.now()`, and transitions to `RoundStatus.Active`.
   - A `50ms` `setInterval` updates `timers[box.id]` for every box that is online (`!box.isOffline`), not excluded, not `isLocked`, and not in `pressedBoxesRef`.
2. **Individual Press & Completion Check (`Active` -> `AllPressed`):**
   - On `BoxEventStatus.Pressed`, if `box_id` is not already in `pressedBoxesRef`:
   - Adds `box_id` to `pressedBoxesRef`, freezes `timers[box_id] = Math.max(0, Date.now() - startTimeRef.current)`, and sends `serialReceiver.lockBox(box_id)` (`LOCK:<id>`).
   - Computes `remainingUnpressed` across `boxesRef.current` (`!b.isOffline && !excluded && !b.isLocked && !pressedBoxesRef.has(b.id)`).
   - If `remainingUnpressed.length === 0`, plays `SoundEffectType.RoundWin` and sets `roundStatus = RoundStatus.AllPressed`; otherwise plays `SoundEffectType.Buzzer`.
3. **Mid-Round Exclusion / Offline Recovery:**
   - Calling `excludeBoxFromRound(boxId)` in `host-app/src/modes/pressAll/index.ts` appends `boxId` to `excludedBoxIds` and `excludedBoxIdsRef.current` in React state only (it does **not** send `LOCK:<boxId>` to hardware).
   - Both `excludeBoxFromRound` and a `useEffect` watching `[boxes, roundStatus]` re-evaluate `activeUnpressed` whenever `pressedBoxesRef.current.size > 0`; if the last unpressed box goes `isOffline` or is excluded, the round immediately completes (`RoundStatus.AllPressed` + `SoundEffectType.RoundWin`).

## 4. Invariants & Business Rules

- **FSM States:** `RoundStatus.Idle` -> `RoundStatus.Active` -> `RoundStatus.AllPressed` -> `RoundStatus.Idle` (or restarts `Active`).
- **Minimum 1 Press Before Auto-Complete:** Excluding or disconnecting all boxes before anyone presses does not trigger `RoundStatus.AllPressed` because completion checks require `pressedBoxesRef.current.size > 0`.
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`. Strategy is `SoloIndividual` in Solo and `SharedTeamRotation` in Team (`TeamTurnBanner` in `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` defaults `quest_hub_auto_advance_turns` to `false` via `=== "true"`, auto-advancing 3s after `RoundStatus.AllPressed` only when enabled).
- **Per-Box Split Times on Projector:** In `RoundStatus.AllPressed`, `PressAllPresenterView` (`host-app/src/components/modes/pressAll/presenter-view.tsx`) renders per-box split timers (`((timers[box.id] || 0) / 1000).toFixed(2) + "s"`) in a 2/3-column grid rather than a single aggregate `Math.max` total.

## 5. Decisions

- **Non-Destructive Per-Round Exclusion (`excludedBoxIds`):** Excluded boxes are stored only for the current round and cleared automatically in both `startRound()` and `resetRound()`, preventing forgotten exclusions in subsequent rounds.

## 6. Gotchas & Known Limitations

- **Projector Progress Stuck at `0 / N` in Disconnected Test Mode:** `PressAllPresenterView` determines `pressed` via `b.isLocked || b.lastEvent === "SUCCESS"`. When no serial port is connected, `serialReceiver.lockBox` is a no-op so `b.isLocked` stays `false`, and Test Mode emits `PRESSED` (never `SUCCESS`), leaving the projector counter at `0 / N` until `AllPressed` completes.
- **`PressAllPresenterView` Ignores Synced `excludedBoxIds`:** `PressAllAdminControls` passes `{ roundStatus, timers, excludedBoxIds }` in `onGameStateChange`, but `PressAllPresenterView` ignores `excludedBoxIds` and counts all `boxes.length` in `pressedPlayers / totalPlayers`.
- **Missing `t("buttons")` Localization Key:** `PressAllAdminControls` renders `{t("buttons")}:`, which is absent from `host-app/src/hooks/useI18n.ts` ([`TD-013`](../../technical-debt.md)), displaying the raw key `"buttons"` in both EN and RU.
- **Excluded Box Not Locked or Ignored on Press:** `excludeBoxFromRound` does not call `serialReceiver.lockBox(boxId)`, and `onButtonEvent` in `usePressAllMode` does not check `excludedBoxIdsRef.current.has(payload.box_id)` before recording a press.

## 7. Extension Points

- **Filter `excludedBoxIds` & Sync `pressedBoxIds` in `PressAllPresenterView`:** Consuming `excludedBoxIds` (already in `GameStateSync`) and syncing `pressedBoxIds` fixes Test Mode progress and keeps the projector denominator accurate during mid-round exclusions.

_Last curated: 2026-11-11 (spec-writer memory notes sync)_
