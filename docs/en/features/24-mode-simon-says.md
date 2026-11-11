# Mode 4 — Simon Says

> **Status:** Implemented · **Code:** `host-app/src/modes/simon/index.ts`, `host-app/src/components/modes/simon/`, `host-app/src/services/soundEngine.ts` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md)

## 1. Overview

**Simon Says** (`OperatingMode.Simon = 4`) is a progressive memory-sequence mode with synthesized pentatonic musical tones. Each round demonstrates a sequence of **Button Box** IDs during a host-paced **Playback** phase (`SimonPhase.Playback`), then unlocks the buttons so players can replicate the exact order from memory during the **Player Turn** phase (`SimonPhase.Player`).

## 2. User Experience

- **Operator Console (iPad / Mac):** `SimonAdminControls` renders inside a violet-accented (`border-violet-500/30`) **Round Control Center** (`BrainCircuit` icon `text-violet-400`). It includes a violet `Stepper` (**Starting Steps** `1–10`) and `Switch` (**Grow Each Round**, disabled when `simonPhase !== "idle"`), `Round #N` and `Sequence M / L` readouts, a horizontal **Expected Sequence** strip highlighting the active `#boxId` chip, and phase buttons: **Start Game** / **Next Stage** (`startSimonRound`), **Next Step** (`simonAdvance`), **Start Player Turn** (`startPlayerPhase`), and **Restart** (`resetSimonRound`).
- **Spectator Projector:** `SimonPresenterView` masks unrevealed future steps as `?` badges during `Playback`, glowing the active step chip and `#boxId` tile in its palette color alongside a violet-to-fuchsia progress bar. In `Player` phase, completed steps turn emerald (`#10b981`) while remaining steps stay masked (`?`). On `Finished`, it shows an emerald `SUCCESS` or red `FAILED` screen (`Round N COMPLETED! / FAILED`).
- **Hardware & Audio Feedback:** Each step in `Playback` and each valid press in `Player` triggers `soundEngine.playSimonTone(boxId)` (pentatonic major scale `C4–E5`, `0.35 s` sine + octave-up triangle decay). Completing the final step plays `SoundEffectType.RoundWin`; pressing a wrong box plays `SoundEffectType.Incorrect` and flashes that box red `RGB(255,0,0)` for `600 ms`.

## 3. Rules & Behaviour

- **Composite FSM:** Combines `RoundStatus` (`Idle | Active | Finished`) with `SimonPhase` (`Idle = "idle" | Playback = "playback" | Player = "player"`). Button presses are accepted strictly when `roundStatus === Active && simonPhase === Player && Date.now() >= playerPhaseStartTimestampRef` (`50 ms` debounce guard).
- **Sequence Generation & Growth:** Target length is `simonStartSteps + (simonRound - 1)` when `simonGrowSteps` is `true`, else `simonStartSteps`. Round `1` (or restart after `Failed`) builds a fresh random sequence from connected box IDs (fallback `[1, 2, 3, 4]`); advancing after `RoundResult.Success` (`simonRound + 1`) preserves the previous sequence and appends random box IDs.
- **Host-Stepped Playback:** `startSimonRound()` sends `LOCK_ALL`, sets `simonCurrentStep = 0`, colors boxes from `quest_hub_selected_palette`, and plays step `0`. Clicking **Next Step** (`simonAdvance`) plays each subsequent step; clicking **Next Step** on the final step (or **Start Player Turn** early) invokes `startPlayerPhase()`, resetting `simonCurrentStep = 0` and sending `UNLOCK_ALL`.
- **Player Validation:** Matching `simonSequence[simonCurrentStep]` plays `playSimonTone(box_id)` and advances `simonCurrentStep`; matching the final step sets `RoundResult.Success`, `RoundStatus.Finished`, and `SimonPhase.Idle` with `RoundWin` SFX. Any mismatch sets `RoundResult.Failed`, `RoundStatus.Finished`, and `SimonPhase.Idle`, flashing `SET_COLOR:<wrongId>:255,0,0` for `600 ms` before restoring `boxColors`.
- **Pentatonic Pitch Mapping:** `Math.abs(boxId - 1) % 8` indexes `[261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]` Hz (`C4, D4, E4, G4, A4, C5, D5, E5`).
- **Assignment & Turn Queue:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; uses `SoloIndividual` in `Solo` and `SharedTeamRotation` (`TeamTurnBanner`) in `Team`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Mode selected / resetRound
    Idle --> Playback: startSimonRound (Round 1, LOCK_ALL, play step 0)
    Playback --> Playback: simonAdvance (step < length - 1, playSimonTone)
    Playback --> Player: simonAdvance (last step) or startPlayerPhase (UNLOCK_ALL + 50 ms guard)
    Player --> Playback: resetSimonRound (replay same sequence from step 0)
    Player --> Player: Correct intermediate press (playSimonTone, step + 1)
    Player --> FinishedSuccess: Correct final press (RoundWin SFX, SimonPhase.Idle)
    Player --> FinishedFailed: Wrong press (Incorrect SFX, 600 ms red flash on box)
    FinishedSuccess --> Playback: startSimonRound (Next Stage, simonRound + 1)
    FinishedFailed --> Playback: startSimonRound (restart at Round 1)
```

## 4. Configuration & Persistence

| Parameter / Store | Default | Range / Values | Persistence Key / Location |
| :--- | :--- | :--- | :--- |
| Starting Steps (`simonStartSteps`) | `3` | `1–10` (step `1`) | Ephemeral React state (`useSimonMode`) |
| Grow Each Round (`simonGrowSteps`) | `true` | `true`, `false` (`+1` step/round) | Ephemeral React state (`useSimonMode`) |
| Global Color Palette | `"VIBRANT_NEON"` | 8-color presets, `MONO_*`, `"off"` | `localStorage["quest_hub_selected_palette"]` |
| Auto-Advance Team Queue | `false` | `true`, `false` (`3 s` countdown) | `localStorage["quest_hub_auto_advance_turns"]` |

## 5. Technical Architecture

| Layer | Module / Path | Responsibility |
| :--- | :--- | :--- |
| Mode Hook | `host-app/src/modes/simon/index.ts` | `useSimonMode` composite FSM (`RoundStatus` × `SimonPhase`), sequence builder, `50 ms` guard |
| Operator UI | `host-app/src/components/modes/simon/admin-controls.tsx` | Violet `SimonAdminControls`, `Stepper`/`Switch`, expected sequence strip, manual step controls |
| Projector UI | `host-app/src/components/modes/simon/presenter-view.tsx` | `SimonPresenterView` masked `?` sequence track, progress bar, glowing `#boxId` tiles |
| Audio Synth | `host-app/src/services/soundEngine.ts` | `playSimonTone(boxIndex, 0.35)` pentatonic major (`C4–E5`), `RoundWin` & `Incorrect` SFX |
| Services & ASCII | `host-app/src/services/serialReceiver.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `LOCK_ALL`, `UNLOCK_ALL`, `SET_COLOR:<id>:<r>,<g>,<b>` |

- **Projector Sync (`GameStateSync`):** Syncs `{ roundStatus, roundResult, simonSequence, simonCurrentStep, simonPhase, simonRound, boxColors }`.
- **Navigation Guard:** Reports `isRoundActive = (simonPhase !== "idle" && roundStatus === RoundStatus.Active)`.

## 6. Localization

| Key (`useI18n.ts`) | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeSimon` | Simon Says | Саймон говорит |
| `modeSimonDesc` | Memorize and repeat the light sequence shown on the boxes! | Запомни и повтори последовательность световых сигналов! |
| `simonStartSteps` / `simonGrowSteps` | Starting Steps / Grow Each Round | Начальных шагов / Рост каждый раунд |
| `simonAdvance` / `startPlayerTurn` | Next Step / Start Player Turn | Следующий шаг / Ход игрока |
| `simonPlaybackLabel` / `simonPlayerLabel` | Replaying Sequence... / Your Turn! Replicate the Sequence | Воспроизведение... / Ваша очередь! Повторите последовательность |

## 7. Limitations & Edge Cases

- **Hardware LEDs During Playback ([TD-001](../../technical-debt.md)):** `startSimonRound` sends `LOCK_ALL`, which forces physical boxes to solid red `(255,0,0)` under `TD-001`; furthermore, `simonAdvance` re-sends `setHexColor` without dimming non-step boxes (`SOLO_ACTIVE` is unused), so players must follow the **Projector Screen** and audio tones rather than physical LED blinks.
- **No `LOCK_ALL` on Round Finish & Untracked `600 ms` Timer:** Transitioning to `RoundStatus.Finished` (both `Success` and `Failed`) blocks software input via `SimonPhase.Idle` without calling `serialReceiver.lockAll()`, and the `600 ms` error-flash `setTimeout` is not cleared if a new round starts immediately.
- **No Full Reset Button After `Success` & Offline Sampling:** `SimonAdminControls` does not wire `resetRound` to a button, so after `RoundResult.Success` the primary button always advances to `Next Stage` (`simonRound + 1`) unless the mode is switched; offline boxes are also not excluded from random sequence generation.
- **Ungated Desktop Keystrokes ([TD-003](../../technical-debt.md)):** Desktop presses synthesize `enigo` hotkeys during `Player` turns.

## 8. Acceptance Checklist

- [ ] Starting Round 1 locks boxes (`LOCK_ALL`), generates a sequence of `simonStartSteps`, highlights step `1 / N` on **Projector Screen**, and plays its pentatonic tone.
- [ ] Clicking **Next Step** steps through the sequence and transitions to `SimonPhase.Player` (`UNLOCK_ALL`) after the final step.
- [ ] Clicking **Restart** (`resetSimonRound`) during `Player` returns to step `1 / N` of the *same* sequence in `SimonPhase.Playback`.
- [ ] Pressing every expected box in order plays `SoundEffectType.RoundWin`, marks `RoundResult.Success`, and enables **Next Stage** (`+1` length when **Grow Each Round** is on).
- [ ] Pressing an incorrect box plays `SoundEffectType.Incorrect`, flashes that box red `(255,0,0)` for `600 ms`, ends the round as `FAILED`, and resets the next run to Round 1.
