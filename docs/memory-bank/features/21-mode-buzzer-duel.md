# Mode 1 — Buzzer Duel — Implementation Memory

**Docs:** [EN](../../en/features/21-mode-buzzer-duel.md) · [RU](../../en/features/21-mode-buzzer-duel.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md) · **Status:** implemented

## 1. Summary

Buzzer Duel (`OperatingMode.FirstWin = 1`, UI: "Buzzer Duel" / "Дуэль кнопок") is a classic quiz-show lockout mode where the first button pressed wins the right to answer and immediately locks out all other buttons (`LOCK_OTHERS:<id>`). Reaction latency is tracked live from round start and frozen at the winner's press instant. Notable deviations from `docs/en/02_gameplay_mechanics.md`: the FSM stays in `RoundStatus.Checking` after a buzz (never entering `RoundStatus.Finished`), does not alter hardware LED colors on buzz, and displays reaction time on the projector in seconds (`0.00s`) rather than milliseconds.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/firstWin/index.ts`, `host-app/src/modes/config.ts`, `host-app/src/modes/registry.ts` | `useFirstWinMode` (`roundStatus`, `winnerId`, `timers`, `startRound`, `resetRound`), `MODE_METADATA_CONFIG[OperatingMode.FirstWin]`, `MODE_REGISTRY[OperatingMode.FirstWin]` |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `serialReceiver.lockOthers`, `serialReceiver.unlockAll`, `soundEngine.play(SoundEffectType.Buzzer)` |
| Components | `host-app/src/components/modes/firstWin/admin-controls.tsx`, `host-app/src/components/modes/firstWin/presenter-view.tsx`, `host-app/src/components/modes/shared/` | `FirstWinAdminControls` (uses `useModeBridge`, `ModeHeader`, `RoundActions`; green accent in `MODE_METADATA_CONFIG`), `FirstWinPresenterView` (`React.memo`; winner label `text-zinc-400`, waiting chips `text-zinc-300` without `opacity-60`, `UX-006`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.FirstWin`, `RoundStatus` (`Idle`, `Active`, `Checking`), `BoxEventStatus.Pressed`, `BoxAssignmentStrategy` (`SoloIndividual`, `DedicatedPerTeam`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeFirstWin`, `modeFirstWinDesc`, `startRound`, `resetRound`, `waitingForPress`, `winner`, `firstToPressWins`, `pressYourButtons`, `awaitingFirstSignal` |
| Persistence | None (ephemeral round state) | Team names/colors read from `useTeamManager` (`quest_hub_team_presets_v2` if Team format is active) |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Start Round (`Idle` -> `Active`):**
   - Host clicks `startRound` in `FirstWinAdminControls`.
   - `useFirstWinMode.startRound()` clears `winnerId` and `timers`, calls `unlockAll()` (`UNLOCK_ALL`), records `startTimeRef.current = Date.now()`, and sets `roundStatus = RoundStatus.Active`.
   - A `50ms` `setInterval` updates `timers[box.id] = Date.now() - startTimeRef.current` for every connected box that has not pressed and is not `winnerId`.
2. **First Buzz & Lockout (`Active` -> `Checking`):**
   - On the first `box-event` (or Test Mode `test-box-event`) with `status === BoxEventStatus.Pressed` while `roundStatus === RoundStatus.Active` and `winnerId === null`:
   - `useFirstWinMode` computes `pressTime = Math.max(0, Date.now() - startTimeRef.current)`, plays `SoundEffectType.Buzzer`, sets `winnerId = payload.box_id`, freezes `timers[payload.box_id] = pressTime`, sends `serialReceiver.lockOthers(payload.box_id)` (`LOCK_OTHERS:<id>`), and transitions `roundStatus` to `RoundStatus.Checking`.
   - Stopping `roundStatus === Active` automatically clears the `50ms` timer interval.
3. **Projector Winner Reveal & Reset (`Checking` -> `Idle`):**
   - `FirstWinAdminControls` reads `{ roundStatus, winnerId, timers }` via `useModeBridge`, while `useFirstWinMode` publishes `{ mode: OperatingMode.FirstWin, roundStatus, winnerId, timers }` (`FirstWinSyncState`, `GameStateSync` `v: 2`) for `ProjectorView`.
   - `FirstWinPresenterView` resolves the winner's label via `getButtonDisplayLabel({ box, ordinal, mode, gameFormat, assignedTeam, t })` and team color (`assignedTeam?.color || winnerBox?.color || "#10b981"`), rendering a bouncing `Trophy` card, `(winnerTime / 1000).toFixed(2)s`, a `text-zinc-400` winner heading, and high-contrast `text-zinc-300` waiting chips (`UX-006`).
   - Host clicks `resetRound` to clear `winnerId` and `timers`, send `UNLOCK_ALL`, and return to `RoundStatus.Idle`.

## 4. Invariants & Business Rules

- **FSM States:** `RoundStatus.Idle` -> `RoundStatus.Active` -> `RoundStatus.Checking` -> `RoundStatus.Idle`.
- **Single-Winner Guard:** Both `roundStatus !== RoundStatus.Active` and `winnerId !== null` guard the event handler; subsequent presses in `Checking` are ignored in software as well as locked in hardware (`LOCK_OTHERS`).
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Team`. Uses `BoxAssignmentStrategy.SoloIndividual` in Solo (`Player N`) and `BoxAssignmentStrategy.DedicatedPerTeam` in Team (`1 box = 1 team`).
- **Timing Constants:** Live stopwatch tick = `50ms`; reaction time clamped to `>= 0ms` via `Math.max(0, ...)`.
- **No Built-In Scoring:** Buzzer Duel awards no automatic points (`RoundControlCenter` does not pass `teamManager` into `FirstWinAdminControls`); hosts judge verbal answers externally or adjust scores manually.

## 5. Decisions

- **Dual Hardware + Software Lockout:** Hardware `LOCK_OTHERS:<id>` stops late physical presses at the ESP32 receiver hub with sub-millisecond determinism, while the React `winnerId !== null` guard ensures identical single-winner behavior in browser/Test Mode when no serial port is open.

## 6. Gotchas & Known Limitations

- **FSM Never Reaches `RoundStatus.Finished`:** Although `FirstWinPresenterView` checks `roundStatus === RoundStatus.Checking || roundStatus === RoundStatus.Finished`, `useFirstWinMode` stays in `RoundStatus.Checking` until `resetRound()`. Anything watching strictly for `RoundStatus.Finished` (such as `TeamTurnBanner` auto-advance) will not trigger.
- **No Winner Identity in `FirstWinAdminControls`:** In `RoundStatus.Checking`, `FirstWinAdminControls` (`host-app/src/components/modes/firstWin/admin-controls.tsx`) renders **only** the `{t("resetRound")}` button without displaying `winnerId` or the winning team/player label — hosts must inspect `DeviceCard` status badges or `ProjectorView`.
- **Offline Boxes Tick in `timers`:** The `50ms` interval in `useFirstWinMode` iterates over all `boxes` without filtering `!box.isOffline`, updating elapsed ms on disconnected boxes until someone buzzes.
- **Seconds Display Precision:** `FirstWinPresenterView` formats reaction latency in seconds as `(winnerTime / 1000).toFixed(2)s` (`10ms` display precision) rather than raw milliseconds.

## 7. Extension Points

- **Host Adjudication Buttons (Correct / Wrong Re-Buzz):** Adding Correct/Incorrect buttons in `Checking` state could integrate directly with `teamManager.updateTeamScore` and optionally re-open the round (`LOCK:<failedId>` instead of `UNLOCK_ALL`) for rebound steals.

_Last curated: 2026-11-14 (UX-006 / TD-017 contrast fix & shared mode kit sync)_
