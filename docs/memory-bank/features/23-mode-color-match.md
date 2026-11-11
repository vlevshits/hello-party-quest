# Mode 3 — Color Match — Implementation Memory

**Docs:** [EN](../../en/features/23-mode-color-match.md) · [RU](../../en/features/23-mode-color-match.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md), [05](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary

Color Match (`OperatingMode.ColorMatch = 3`, UI: "Color Match Game" / "Угадай цвет") shuffles colors from the active hardware palette across connected button boxes, prompts players on the host/projector screen to press a randomly chosen target box's color, and runs a multi-round series (`roundsLimit`, default `5`) with automatic inter-round progression (`autoNextDelay`, default `1.5s`). Notable deviations and bugs: `getColorName` only maps 9 pure RGB hex strings while `palettes.ts` uses neon/custom hexes (causing raw `#rrggbb` codes to render on screen), monochrome/"off" global palettes assign identical colors to every box, and hardware LEDs lock without flashing green/red on hit or miss.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/colorMatch/index.ts`, `host-app/src/modes/config.ts` | `useColorMatchMode` (`roundStatus`, `score`, `misses`, `roundsLimit`, `currentRound`, `autoNextDelay`, `targetColorHex`, `roundResult`, `isGameCompleted`), `MODE_CONFIGS[OperatingMode.ColorMatch]` |
| Data / palettes | `host-app/src/data/palettes.ts` | `getActivePaletteColors`, `HARDWARE_PALETTES` (`VIBRANT_NEON`, `PASTEL_DREAM`, `OCEAN_ICE`, `WARM_SUNSET`, `MONO_*`, `"off"`) |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `serialReceiver.setHexColor`, `serialReceiver.unlockAll`, `serialReceiver.lockAll`, `SoundEffectType.Correct`, `SoundEffectType.Incorrect` |
| Components | `host-app/src/components/modes/colorMatch/admin-controls.tsx`, `host-app/src/components/modes/colorMatch/presenter-view.tsx`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | `ColorMatchAdminControls` (pink accent, `Stepper` controls), `ColorMatchPresenterView`, local `getColorName` helper in both UI files |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.ColorMatch`, `RoundStatus` (`Idle`, `Active`, `Finished`), `RoundResult` (`Success`, `Failed`), `BoxAssignmentStrategy` (`SoloIndividual`, `SharedTeamRotation`) |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeColorMatch`, `modeColorMatchDesc`, `roundsCount`, `autoNextDelay`, `findColorPrompt`, `roundProgress`, `hitsCount`, `missesCount`, `correctHit`, `wrongButton`, `gameCompleted`, `colorRed`..`colorRose` |
| Persistence | `localStorage` | Reads `quest_hub_selected_palette` on every round shuffle; `quest_hub_auto_advance_turns` for `TeamTurnBanner` |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Series Start & Palette Shuffle (`Idle` -> `Active`):**
   - Host configures `roundsLimit` (`Stepper` `1–50`, step `1`, default `5`) and `autoNextDelay` (`Stepper` `0.5–5.0s`, step `0.5s`, default `1.5s`) while `roundStatus === RoundStatus.Idle` or `isGameCompleted`.
   - `startRound()` resets `score = 0`, `misses = 0`, `currentRound = 1`, `roundResult = null`, and calls `assignPaletteAndPickTarget()`:
     - Reads `localStorage.getItem("quest_hub_selected_palette")`, calls `getActivePaletteColors(savedPaletteId)`, and shuffles via `[...palette].sort(() => 0.5 - Math.random())`.
     - Assigns `shuffled[index % shuffled.length]` to each box via `serialReceiver.setHexColor(b.id, hex)`.
     - Picks a uniform random box from `boxesRef.current`, stores `targetBoxId` and `targetColorHex`, calls `unlockAll()`, and sets `roundStatus = RoundStatus.Active`.
2. **Press Evaluation & Auto-Advance (`Active` -> `Finished` -> `Active` or Completed):**
   - First `BoxEventStatus.Pressed` compares `payload.box_id === targetBoxId`:
     - **Match:** plays `SoundEffectType.Correct`, increments `score`, sets `roundResult = RoundResult.Success`.
     - **Mismatch:** plays `SoundEffectType.Incorrect`, increments `misses`, sets `roundResult = RoundResult.Failed`.
   - Sends `serialReceiver.lockAll()` (`LOCK_ALL`) and sets `roundStatus = RoundStatus.Finished`.
   - If `currentRound < roundsLimit`, schedules `proceedToNextRound()` after `autoNextDelay * 1000` ms (`currentRound + 1`, re-shuffles palette, `UNLOCK_ALL`, `RoundStatus.Active`). Once `currentRound >= roundsLimit`, stays `RoundStatus.Finished` (`isGameCompleted === true`).
3. **Reset (`resetRound`):**
   - Clears pending `autoNextTimerRef`, resets counters/state to `RoundStatus.Idle`, restores each box's standby `b.color` via `serialReceiver.setHexColor(b.id, b.color)`, and sends `UNLOCK_ALL`.

## 4. Invariants & Business Rules

- **FSM States:** `RoundStatus.Idle` -> `RoundStatus.Active` <-> `RoundStatus.Finished` (loops `roundsLimit` times; `isGameCompleted = roundStatus === Finished && currentRound >= roundsLimit`).
- **Target Verification by Box ID, Not Color:** `handleEvent` checks `payload.box_id === targetBoxId` rather than comparing assigned hex colors. If `boxes.length > palette.length` (or a monochrome palette is active), two boxes can share the target color while only `targetBoxId` counts as a hit!
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; `SoloIndividual` in Solo and `SharedTeamRotation` in Team.

## 5. Decisions

- **Palette-Driven Hardware Colors:** Reuses `getActivePaletteColors` from `host-app/src/data/palettes.ts` rather than maintaining a separate mode-only color table, keeping hardware LED brightness/hue preferences consistent—at the cost of coupling gameplay solvability to the selected palette.

## 6. Gotchas & Known Limitations

- **Hex-to-Name Lookup Mismatch (`getColorName`):** Both `ColorMatchAdminControls` and `ColorMatchPresenterView` duplicate a 9-entry `getColorName` map (`#ff0000`, `#00ff00`, `#0000ff`, `#ffff00`, `#ff00ff`, `#00ffff`, `#ff8000`, `#8000ff`, `#ff0080`), whereas `HARDWARE_PALETTES` in `host-app/src/data/palettes.ts` uses custom neon/pastel hexes (`#00f5ff`, `#ffe600`, `#0044ff`, `#00ff22`, `#ff0099`, etc.). Nearly every target prompt falls back to displaying raw hex strings like `#00F5FF` on the projector!
- **Monochrome / `"off"` Palette Breaks Gameplay:** Selecting `MONO_*` or `"off"` (`#18181b`) in Settings gives every button box the exact same color while `targetBoxId` still demands one specific box, turning the round into a blind guess.
- **Offline Boxes Included in Target Selection:** `assignPaletteAndPickTarget` selects `targetBox` from all `boxesRef.current` without filtering `!b.isOffline`; picking an offline box stalls the round until `resetRound()`.
- **Team Turn Auto-Advance Fires on Sub-Round Completion:** `DeviceGrid` triggers `TeamTurnBanner` whenever `roundStatus === RoundStatus.Finished`. Because Color Match enters `RoundStatus.Finished` after *each* sub-round during `autoNextDelay` (default `1.5s`, configurable up to `5.0s`), setting `autoNextDelay >= 3.0s` causes `TeamTurnBanner` (`3s` timer) to rotate teams mid-series!

## 7. Extension Points

- **Distinct-Color Palette Guard & Nearest-Color Naming:** Force a multi-color distinct palette when `MONO_*`/`"off"` is active, validate `assignedColors[payload.box_id] === targetColorHex` instead of `box_id === targetBoxId`, and centralize color-name metadata on `HARDWARE_PALETTES`.

_Last curated: 2026-11-11 (memory bank bootstrap)_
