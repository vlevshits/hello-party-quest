# Mode 3 — Color Match Game

> **Status:** Implemented · **Code:** `host-app/src/modes/colorMatch/index.ts`, `host-app/src/components/modes/colorMatch/`, `host-app/src/data/palettes.ts` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md), [05 Configuration](../05_configuration.md)

## 1. Overview

**Color Match Game** (`OperatingMode.ColorMatch = 3`) is a multi-round visual reflex challenge. At the start of each sub-round, colors from the active **Global Color Palette** are shuffled across all connected **Button Boxes**, and one target color is displayed on the operator and **Projector Screen**; players race to hit the physical button illuminated in that target color across a configurable series (`roundsLimit`).

## 2. User Experience

- **Operator Console (iPad / Mac):** `ColorMatchAdminControls` mounts inside a pink-accented (`border-pink-500/30`) **Round Control Center** (`Palette` icon `text-pink-400`). It provides two pink `Stepper` inputs (**Rounds Limit** `1–50`, **Next Delay** `0.5–5.0s`, disabled outside `Idle`), a glowing target color swatch + label, **Start Game** / **Skip** (`skipRound`) / **Reset** (`resetRound`) controls, and a bottom **Scoreboard** card showing `MonospaceReadout` counters (`Rounds`, `Score`, `Misses`) plus a progress bar.
- **Spectator Projector:** `ColorMatchPresenterView` displays a pulsing `w-48/w-56` glowing color orb, `Rounds X / Y` pill, and `Target Color` heading during `Active`. After a press (`Finished`), it flashes an emerald `CheckCircle2` (`SUCCESS`) or red `XCircle` (`FAILED`) result card before advancing; after the final round (`isGameCompleted`), it renders a bouncing pink `Trophy` (`GAME COMPLETED`) with final `Rounds`, `Score`, and `Misses` totals.
- **Hardware Feedback:** Every round shuffle sends `SET_COLOR:<id>:<r>,<g>,<b>` (`setHexColor`) per box followed by `UNLOCK_ALL`. On press, `LOCK_ALL` freezes inputs while `SoundEffectType.Correct` or `SoundEffectType.Incorrect` plays; `resetRound()` restores each box's standby `b.color` and sends `UNLOCK_ALL`.

## 3. Rules & Behaviour

- **FSM Lifecycle:** Transitions `RoundStatus.Idle` → `RoundStatus.Active` ↔ `RoundStatus.Finished` across `1..roundsLimit` rounds. Series completion is derived via `isGameCompleted = roundStatus === RoundStatus.Finished && currentRound >= roundsLimit`.
- **Palette Shuffle & Target Pick:** `assignPaletteAndPickTarget()` reads `localStorage["quest_hub_selected_palette"]`, resolves 8 colors via `getActivePaletteColors()`, shuffles them (`sort(() => 0.5 - Math.random())`), assigns `shuffled[i % shuffled.length]` to each box, and picks a uniform random `targetBoxId` from connected boxes (fallback `boxId = 1`, `#ef4444` if `boxes.length === 0`).
- **Hit Evaluation & Auto-Advance:** First `BoxEventStatus.Pressed` in `Active` checks `payload.box_id === targetBoxId`:
  - **Hit (`true`):** increments `score` (`+1`), sets `roundResult = RoundResult.Success`, plays `SoundEffectType.Correct`.
  - **Miss (`false`):** increments `misses` (`+1`), sets `roundResult = RoundResult.Failed`, plays `SoundEffectType.Incorrect`.
  - Sends `LOCK_ALL` and enters `RoundStatus.Finished`. When `currentRound < roundsLimit`, `autoNextTimerRef` triggers `proceedToNextRound()` after `autoNextDelay * 1000` ms.
- **Assignment & Turn Queue:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`; uses `SoloIndividual` in `Solo` and `SharedTeamRotation` (`TeamTurnBanner`) in `Team`.

```mermaid
stateDiagram-v2
    [*] --> Idle: Mode selected / resetRound (restore standby colors, UNLOCK_ALL)
    Idle --> Active: startRound (currentRound = 1, shuffle palette, UNLOCK_ALL)
    Active --> Finished: Press evaluated (Hit score+1 or Miss misses+1, LOCK_ALL)
    Active --> Active: skipRound (currentRound < roundsLimit)
    Active --> Finished: skipRound (currentRound >= roundsLimit)
    Finished --> Active: autoNextDelay (0.5-5.0s) or nextRound (currentRound < roundsLimit)
    Finished --> Idle: resetRound
    Finished --> Active: startRound (restart from Round 1 when isGameCompleted)
```

## 4. Configuration & Persistence

| Parameter / Store | Default | Range / Step | Persistence Key / Location |
| :--- | :--- | :--- | :--- |
| Rounds Limit (`roundsLimit`) | `5` | `1–50` (step `1`) | Ephemeral React state (`useColorMatchMode`) |
| Auto-Next Delay (`autoNextDelay`) | `1.5 s` | `0.5–5.0 s` (step `0.5 s`) | Ephemeral React state (`useColorMatchMode`) |
| Global Color Palette | `"VIBRANT_NEON"` | `VIBRANT_NEON`, `HIGH_CONTRAST`, `RETRO_ARCADE`, `MONO_*`, `"off"` | `localStorage["quest_hub_selected_palette"]` |
| Auto-Advance Team Queue | `false` | `true`, `false` (`3 s` countdown) | `localStorage["quest_hub_auto_advance_turns"]` |

## 5. Technical Architecture

| Layer | Module / Path | Responsibility |
| :--- | :--- | :--- |
| Mode Hook | `host-app/src/modes/colorMatch/index.ts` | `useColorMatchMode` series FSM, palette shuffle, `autoNextTimerRef` progression |
| Operator UI | `host-app/src/components/modes/colorMatch/admin-controls.tsx` | Pink `ColorMatchAdminControls`, `Stepper` inputs, target swatch, `MonospaceReadout` scoreboard |
| Projector UI | `host-app/src/components/modes/colorMatch/presenter-view.tsx` | `ColorMatchPresenterView` target orb, hit/miss splash, `GAME COMPLETED` summary |
| Palette Data | `host-app/src/data/palettes.ts` | `getActivePaletteColors`, `COLOR_PALETTE_PRESETS` (`VIBRANT_NEON`, `HIGH_CONTRAST`, `RETRO_ARCADE`, `MONO_*`, `"off"`) |
| Services & ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `SET_COLOR:<id>:<r>,<g>,<b>`, `UNLOCK_ALL`, `LOCK_ALL`; `Correct` / `Incorrect` SFX |

- **Projector Sync (`GameStateSync`):** Syncs `{ roundStatus, targetBoxId, roundResult, winnerId, boxColors, colorMatchCurrentRound, colorMatchRoundsLimit, colorMatchScore, colorMatchMisses, colorMatchAutoDelay }`.
- **Navigation Guard:** Reports `isRoundActive = (roundStatus === RoundStatus.Active)`.

## 6. Localization

| Key (`useI18n.ts`) | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeColorMatch` | Color Match Game | Угадай цвет |
| `modeColorMatchDesc` | Match the chosen target color displayed on screen! | Нажми кнопку с цветом, который отображается на экране! |
| `roundsLimit` / `autoNextDelay` | Rounds Limit / Next Delay | Количество раундов / Задержка переключения |
| `targetColor` / `gameCompleted` | Target Color / GAME COMPLETED | Целевой цвет / ИГРА ЗАВЕРШЕНА |
| `correctButtonPressed` / `wrongButtonPressed` | Correct button pressed! Winner! / Wrong button pressed! Failure. | Правильная кнопка нажата! Победитель! / Неправильная кнопка! Неудача. |

## 7. Limitations & Edge Cases

- **Hex-to-Name Fallback to Raw `#RRGGBB`:** `getColorName()` in both UI components only maps 9 pure RGB hexes (`#ff0000`, `#00ff00`, `#0000ff`, `#ffff00`, `#ff00ff`, `#00ffff`, `#ff8000`, `#8000ff`, `#ff0080`), whereas `COLOR_PALETTE_PRESETS` uses custom neon/contrast hexes (`#00f5ff`, `#ffe600`, `#0044ff`, etc.), rendering raw hex codes as the color title.
- **Monochrome / `"off"` Palettes & Duplicate Colors:** Validation checks `payload.box_id === targetBoxId` rather than color equality; if a `MONO_*` or `"off"` (`#18181b`) palette is active (or `boxes.length > 8`), multiple boxes share the target color while only `targetBoxId` counts as a hit.
- **Sub-Round `TeamTurnBanner` Race & Offline Targets:** Because sub-rounds enter `RoundStatus.Finished` during `autoNextDelay`, enabling `quest_hub_auto_advance_turns` with `autoNextDelay >= 3.0 s` triggers `TeamTurnBanner`'s `3 s` team switch mid-series. Offline boxes are also not filtered when sampling `targetBoxId`.
- **Hardware Lock Red Override & Desktop Hotkeys ([TD-001](../../technical-debt.md), [TD-003](../../technical-debt.md)):** `LOCK_ALL` turns all physical boxes solid red `(255,0,0)` between sub-rounds (`TD-001`), and desktop presses emit `enigo` keystrokes (`TD-003`).

## 8. Acceptance Checklist

- [ ] Starting a series shuffles palette colors onto boxes (`SET_COLOR`), picks a `targetBoxId`, unlocks inputs (`UNLOCK_ALL`), and displays the target orb on **Projector Screen**.
- [ ] Pressing `targetBoxId` increments `Score`, plays `SoundEffectType.Correct`, locks boxes (`LOCK_ALL`), and auto-advances after `autoNextDelay` seconds.
- [ ] Pressing a non-target box increments `Misses` and plays `SoundEffectType.Incorrect`.
- [ ] Clicking **Skip** advances immediately to the next round (or ends the series on the final round) without altering `Score` or `Misses`.
- [ ] Completing round `roundsLimit` displays the `GAME COMPLETED` summary without starting an extra round, and **Reset** restores standby colors.
