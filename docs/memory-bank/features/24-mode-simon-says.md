# Mode 4 — Simon Says — Implementation Memory

**Docs:** [EN](../../en/features/24-mode-simon-says.md) · [RU](../../en/features/24-mode-simon-says.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md) · **Status:** implemented

## 1. Summary

Simon Says (`OperatingMode.Simon = 4`, UI: "Simon Says" / "Саймон говорит") is a progressive memory-sequence mode with pentatonic Web Audio tones (`playSimonTone`), per-box palette colors, and configurable sequence growth (`simonStartSteps` default `3`, `simonGrowSteps` default `true`). Notable deviation from `docs/en/02_gameplay_mechanics.md`: sequence demonstration is **host-stepped manually** (`simonAdvance` / `startPlayerPhase`) rather than an automated timer-driven playback loop, and hardware LEDs stay continuously lit in their assigned palette colors during playback rather than blinking solo per step.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/simon/index.ts`, `host-app/src/modes/config.ts` | `useSimonMode` (`roundStatus`, `simonSequence`, `simonPhase`, `simonCurrentStep`, `simonRound`, `simonStartSteps`, `simonGrowSteps`, `boxColors`, `simonAdvance`, `startPlayerPhase`), `MODE_CONFIGS[OperatingMode.Simon]` |
| Data / audio | `host-app/src/data/palettes.ts`, `host-app/src/lib/storage.ts`, `host-app/src/services/soundEngine.ts` | `getDistinctPaletteColors`, `readStorage`, `soundEngine.playSimonTone` (8-note pentatonic major `C4–E5`), `SoundEffectType.RoundWin`, `SoundEffectType.Incorrect` |
| Hooks / services | `host-app/src/services/serialReceiver.ts` | `setHexColor`, `setColor` (`RGB(255,0,0)` single-box error flash), `lockAll`, `unlockAll` |
| Components | `host-app/src/components/modes/simon/admin-controls.tsx`, `host-app/src/components/modes/simon/presenter-view.tsx`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | `SimonAdminControls` (violet accent), `SimonPresenterView`, `TeamTurnBanner` (`SharedTeamRotation`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.Simon`, `SimonPhase` (`Idle`, `Playback`, `Player`), `RoundStatus` (`Idle`, `Active`, `Finished`), `RoundResult` (`Success`, `Failed`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeSimon`, `modeSimonDesc`, `simonStartSteps`, `simonGrowSteps`, `simonPlayback`, `simonPlayerTurn`, `simonStepProgress`, `simonNextStep`, `simonStartInput`, `simonSequenceComplete`, `simonWrongPress`, `simonRoundLabel`, `simonWatchClosely`, `simonRepeatSequence`, `simonFailedAtStep`, `simonNextLevelBtn` |
| Persistence | `localStorage` | Reads `quest_hub_selected_palette` via `readStorage(StorageKey.SelectedPalette)` on init/start; `quest_hub_auto_advance_turns` for `TeamTurnBanner` |
| Tests | None yet | Manual / mock-box verification via Test Mode (`palettes.test.ts` covers `getDistinctPaletteColors`) |

## 3. Key Flows

1. **Sequence Generation & Manual Playback (`Idle` -> `Active` / `SimonPhase.Playback`):**
   - Host configures `simonStartSteps` (`Stepper` `1–10`, default `3`) and `simonGrowSteps` (`Switch`, default `true`) in `SimonAdminControls`.
   - `startSimonRound()` computes `newRound` (`simonRound + 1` after `RoundResult.Success`, else `1`), resolves distinct box colors via `getDistinctPaletteColors(readStorage(StorageKey.SelectedPalette))` (falling back to `VIBRANT_NEON` on `MONO_*`/`"off"`), applies `boxColors` via `applyColorsToHardware` (per-box `setHexColor`, **without** sending `SET_ANIM`), generates or extends `seq` up to `simonGrowSteps ? simonStartSteps + (newRound - 1) : simonStartSteps`, transitions to `RoundStatus.Active` + `SimonPhase.Playback` at `simonCurrentStep = 0`, calls `serialReceiver.lockAll()`, and plays step `0` (`setHexColor(seq[0], stepColor)` + `soundEngine.playSimonTone(seq[0])`).
   - Host clicks `simonNextStep` (`simonAdvance()`) to play each subsequent step (`0 .. length - 1`); advancing past the final step (or clicking `simonStartInput` / `startPlayerPhase()` early) transitions to `SimonPhase.Player`.
2. **Player Input & Validation (`SimonPhase.Player` -> `RoundStatus.Finished`):**
   - `startPlayerPhase()` resets `simonCurrentStep = 0`, arms a `50ms` debounce guard (`playerPhaseStartTimestampRef = Date.now() + 50`), reapplies `boxColors`, and sends `UNLOCK_ALL`.
   - Each `BoxEventStatus.Pressed` (after `Date.now() >= playerPhaseStartTimestampRef`) compares `payload.box_id === simonSequence[simonCurrentStep]`:
     - **Correct intermediate step:** plays `playSimonTone(payload.box_id)`, increments `simonCurrentStep`.
     - **Correct final step:** plays `playSimonTone(payload.box_id)` and immediately plays `SoundEffectType.RoundWin` (no `250ms` delay), sets `roundResult = RoundResult.Success`, `roundStatus = RoundStatus.Finished`, `simonPhase = SimonPhase.Idle`, and restores `boxColors` via `applyColorsToHardware` (without calling `lockAll()`).
     - **Wrong button:** plays `SoundEffectType.Incorrect`, sets `roundResult = RoundResult.Failed`, `roundStatus = RoundStatus.Finished`, `simonPhase = SimonPhase.Idle`, and flashes Red (`serialReceiver.setColor(payload.box_id, 255, 0, 0)`) **only on the pressed wrong box** for `600ms` before restoring `boxColors` (next `startSimonRound()` restarts at round 1).

## 4. Invariants & Business Rules

- **FSM Product State:** `RoundStatus` (`Idle | Active | Finished`) × `SimonPhase` (`idle | playback | player`). Presses are processed strictly when `roundStatus === Active && simonPhase === Player`.
- **Pentatonic Audio Synthesis (`playSimonTone`):** Maps `Math.abs(boxIndex - 1) % 8` onto `[261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]` Hz (`C4, D4, E4, G4, A4, C5, D5, E5`), mixing a `sine` fundamental with an octave-up `triangle` harmonic over a `0.35s` exponential decay.
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; `SoloIndividual` in Solo and `SharedTeamRotation` in Team.

## 5. Decisions

- **Host-Paced Step Playback:** Manual `simonAdvance` / `startPlayerPhase` buttons let the host control pacing for younger players or noisy rooms without race conditions between Web Audio and BLE/serial latency.
- **50ms Transition Guard:** `playerPhaseStartTimestampRef = Date.now() + 50` discards buffered or accidental presses coinciding with `UNLOCK_ALL`.

## 6. Gotchas & Known Limitations

- **Hardware Boxes Do Not Blink Distinctly During Playback:** `applyColorsToHardware` lights all boxes with their static `boxColors` at round start, and `simonAdvance` re-sends `setHexColor(boxId, stepColor)` with the *same* color without dimming non-active boxes (`SOLO_ACTIVE` is unused). Players must watch the projector/host screen or listen to tones rather than watching hardware LEDs blink.
- **No Hardware `LOCK_ALL` on Round Completion:** Neither `RoundResult.Success` nor `RoundResult.Failed` calls `serialReceiver.lockAll()` when finishing the player phase (subsequent presses are ignored in software via `simonPhaseRef.current !== SimonPhase.Player`).
- **600ms Error-Flash Timer Not Tracked on Reset:** The `setTimeout(..., 600)` restoring `boxColors` after a wrong press is not stored in a ref; clicking `resetRound()` within `600ms` can overwrite restored standby colors.
- **Offline Boxes Can Enter Sequence:** `startSimonRound` samples from `boxesRef.current` without filtering `!b.isOffline`, making the sequence unbeatable if an offline box is chosen.

## 7. Extension Points

- **Auto-Playback Mode & `SOLO_ACTIVE` Hardware Blink:** Add an optional auto-step interval (`400–800ms`) and dim non-step boxes (`RGB(0,0,0)` or `SOLO_ACTIVE`) during `SimonPhase.Playback` so Simon Says is playable eyes-free on physical boxes alone.

_Last curated: 2026-11-21 (getDistinctPaletteColors + readStorage adoption in Simon)_
