# Mode 5 — Hot Potato

> **Status:** Implemented · **Code:** `host-app/src/modes/hotPotato/index.ts`, `host-app/src/components/modes/hotPotato/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md)

## 1. Overview

**Hot Potato** (`OperatingMode.HotPotato = 5`) is a Minesweeper / Russian-roulette style suspense mode rather than a countdown pass-the-bomb timer. At the start of each round, one connected **Button Box** is secretly armed as the "Hot Box" (`hotBoxId`); players take turns pressing physical buttons, locking in safe survivals one by one while trying to avoid detonating the hidden trap.

## 2. User Experience

- **Operator Console (iPad / Mac):** `HotPotatoAdminControls` mounts in an orange-accented (`border-orange-500/30`) **Round Control Center** with a pulsing `Flame` icon (`text-orange-400`). It displays **Start Game** (`startRound`, disabled when `boxes.length === 0`) in `Idle`, a secret `Current Hot Box` (`hotBoxHolder`) readout card showing `Box #<id>` once armed, and **Reset Round** (`resetRound`) while `Active` or `Finished`.
- **Spectator Projector:** During `Active`, `HotPotatoPresenterView` conceals `hotBoxId`, showing a pulsing orange `Flame` emblem, `Avoid the hot box — don't press it!`, and per-box status pills (`WAITING...` → emerald `SAFE` with `CheckCircle2`). On `Finished`, if detonated (`roundResult === "FAILED"`), it bounces an orange `Flame` badge (`You pressed the hot potato!`) and a `BOOM! <Box Name> exploded!` banner; if cleared (`"SUCCESS"`), it renders an emerald `Trophy` (`Safe players win!`).
- **Hardware Feedback:** All boxes unlock uniformly at round start (`UNLOCK_ALL`) with unchanged LEDs so the trapped box cannot be spotted visually. Safe presses lock individual boxes (`LOCK:<id>`) and play `SoundEffectType.Buzzer`; hitting `hotBoxId` sends `LOCK_ALL` with `SoundEffectType.Explosion`, while clearing the last safe box sends `LOCK_ALL` with `SoundEffectType.RoundWin`.

## 3. Rules & Behaviour

- **FSM Lifecycle:** Transitions `RoundStatus.Idle` → `RoundStatus.Active` → `RoundStatus.Finished` → `RoundStatus.Idle`.
- **Secret Trap Selection:** `startRound()` picks one uniform random ID from `boxes` (`activeBoxIds[Math.floor(Math.random() * activeBoxIds.length)]`, fallback `[1]`), stores it in `hotBoxId`, clears `pressedSafeBoxIds = []` and `roundResult = null`, and sends `UNLOCK_ALL`.
- **Press Resolution (`Active`):**
  - **Trap Hit (`payload.box_id === hotBoxId`):** plays `SoundEffectType.Explosion`, sets `roundResult = RoundResult.Failed` and `roundStatus = RoundStatus.Finished`, and sends `LOCK_ALL`.
  - **Safe Hit (`payload.box_id !== hotBoxId`):** sends `LOCK:<box_id>` and adds `box_id` to `pressedSafeBoxIds` (deduplicated via `Set`). Computes `allSafeIds = boxes.filter(b => b.id !== hotId).map(b => b.id)`:
    - If `allSafeIds.length > 0 && allSafeIds.every(id => updatedPressed.includes(id))`: plays `SoundEffectType.RoundWin`, sets `roundResult = RoundResult.Success` and `roundStatus = RoundStatus.Finished`, and sends `LOCK_ALL`.
    - Otherwise: plays `SoundEffectType.Buzzer` and stays in `RoundStatus.Active`.
- **Assignment Model:** `supportsTeamMode: true`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`, with `assignmentStrategy` mapped to `ButtonAssignmentMode.SoloIndividual` (`Player N`) for **both** `Solo` and `Team` formats.

```mermaid
stateDiagram-v2
    [*] --> Idle: Mode selected / resetRound (UNLOCK_ALL)
    Idle --> Active: startRound (pick random hotBoxId, UNLOCK_ALL)
    Active --> Active: Safe press and safe boxes remain (LOCK boxId + Buzzer SFX)
    Active --> FinishedFailed: Press == hotBoxId (Explosion SFX + LOCK_ALL)
    Active --> FinishedSuccess: Final safe box pressed, allSafeIds > 0 (RoundWin SFX + LOCK_ALL)
    FinishedFailed --> Idle: resetRound (clear hotBoxId, UNLOCK_ALL)
    FinishedSuccess --> Idle: resetRound (clear hotBoxId, UNLOCK_ALL)
```

## 4. Configuration & Persistence

| Parameter / Store | Default | Range / Values | Persistence Key / Location |
| :--- | :--- | :--- | :--- |
| Game Format | `GameFormat.Solo` (`"solo"`) | `solo`, `team` (both use `SoloIndividual`) | Managed by `useTeamManager` (`localStorage` session) |
| Trapped Box (`hotBoxId`) | `null` | Uniform random connected `box.id` | Ephemeral React state (`useHotPotatoMode`) |
| Safe Presses (`pressedSafeBoxIds`) | `[]` | Unique safe `box.id` list | Ephemeral React state (`useHotPotatoMode`) |

## 5. Technical Architecture

| Layer | Module / Path | Responsibility |
| :--- | :--- | :--- |
| Mode Hook | `host-app/src/modes/hotPotato/index.ts` | `useHotPotatoMode` FSM, random `hotBoxId` selection, `pressedSafeBoxIds` completion check |
| Operator UI | `host-app/src/components/modes/hotPotato/admin-controls.tsx` | Orange `HotPotatoAdminControls`, `hotBoxHolder` readout, **Start Game** / **Reset Round** |
| Projector UI | `host-app/src/components/modes/hotPotato/presenter-view.tsx` | `HotPotatoPresenterView` suspense screen, per-box `SAFE` pills, `BOOM!` / `Trophy` reveal |
| Mode Config | `host-app/src/modes/config.ts` | `MODE_METADATA_CONFIG[OperatingMode.HotPotato]` (`SoloIndividual` across formats) |
| Services & ASCII | `host-app/src/services/serialReceiver.ts`, `soundEngine.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `UNLOCK_ALL`, `LOCK:<id>`, `LOCK_ALL`; `Explosion`, `RoundWin`, `Buzzer` SFX |

- **Projector Sync (`GameStateSync`):** Syncs `{ roundStatus, hotBoxId, winnerId, roundResult }` (`HotPotatoPresenterView` conceals `hotBoxId` until `Finished` + `FAILED`).
- **Navigation Guard:** Reports `isRoundActive = (roundStatus === RoundStatus.Active)`.

## 6. Localization

| Key (`useI18n.ts`) | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeHotPotato` | Hot Potato | Горячая картошка |
| `modeHotPotatoDesc` | Avoid pressing the secretly "hot" box. Safe presses survive, hot press loses! | Не нажимай "горячую" кнопку! Остальные нажми — и ты в безопасности! |
| `hotBoxHolder` / `hotPotatoInfo` | Current Hot Box / Avoid the hot box — don't press it! | Горячий пульт / Не нажимай горячую кнопку! |
| `hotPotatoWin` / `hotPotatoLose` | Safe players win! / You pressed the hot potato! | Победа! / Вы нажали горячую картошку! |
| `boom` / `explodedSuffix` / `projectorSafe` | BOOM! / exploded! / SAFE | БУМ! / взрывается! / В БЕЗОПАСНОСТИ |

## 7. Limitations & Edge Cases

- **Impure React 19 State Updater ([TD-010](../../technical-debt.md)):** `useHotPotatoMode` triggers audio playback, `setRoundResult`, `setPressedSafeBoxIds`, and `serialReceiver` lock commands inside `setRoundStatus`.
- **Hardcoded String & Host Screen Spoiler ([TD-013](../../technical-debt.md)):** `HotPotatoAdminControls` renders unlocalized `` `Box #${hotBoxId}` `` openly during `Active` (spoiling the trap if players can see the iPad/Mac operator screen), and `HotPotatoPresenterView` falls back to `` `Box #${explodedBox.id}` ``.
- **Hardware Lock Red LEDs ([TD-001](../../technical-debt.md)) & Desktop Hotkeys ([TD-003](../../technical-debt.md)):** Safe-locked boxes turn solid red `(255,0,0)` on hardware (`TD-001`, paradoxically looking "exploded"), the detonated box does not receive a distinct LED animation, and desktop presses trigger `enigo` keystrokes (`TD-003`).
- **Single-Box & Offline Edge Cases:** With `1` connected box, `allSafeIds.length === 0`, making `RoundResult.Success` unreachable. Offline boxes (`b.isOffline`) are not filtered out of `hotBoxId` selection or `allSafeIds`, which can prevent detonation or block safe-clear victory.

## 8. Acceptance Checklist

- [ ] Starting a round with `>= 2` boxes selects one `hotBoxId` shown on the operator console while keeping `hotBoxId` hidden on **Projector Screen**.
- [ ] Pressing a non-hot box locks that box (`LOCK:<id>`), marks it `SAFE` on **Projector Screen**, and plays `SoundEffectType.Buzzer`.
- [ ] Pressing `hotBoxId` immediately plays `SoundEffectType.Explosion`, sends `LOCK_ALL`, and reveals `BOOM! <Box> exploded!` (`RoundResult.Failed`).
- [ ] Pressing every box except `hotBoxId` plays `SoundEffectType.RoundWin`, sends `LOCK_ALL`, and displays `Safe players win!` (`RoundResult.Success`).
- [ ] Clicking **Reset Round** clears `hotBoxId` and safe states, returns to `RoundStatus.Idle`, and broadcasts `UNLOCK_ALL`.
