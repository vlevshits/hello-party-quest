# Mode 5 — Hot Potato — Implementation Memory

**Docs:** [EN](../../en/features/25-mode-hot-potato.md) · [RU](../../en/features/25-mode-hot-potato.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md) · **Status:** implemented

## 1. Summary

Hot Potato (`OperatingMode.HotPotato = 5`, UI: "Hot Potato" / "Горячая картошка") is a Russian-roulette / Minesweeper-style tension mode (rather than a ticking pass-the-bomb timer): at round start, one connected button box is secretly chosen as the "Hot Box" (`hotBoxId`). Pressing any safe box locks that box (`LOCK:<id>`) and advances survival progress; pressing `hotBoxId` triggers an immediate explosion (`RoundResult.Failed`), while pressing every safe box without touching `hotBoxId` wins the round (`RoundResult.Success`). Notable issues: `HotPotatoAdminControls` leaks `hotBoxId` with a hardcoded English `"Box #N"` string, and offline boxes are not filtered out of `hotBoxId` or safe-box calculations.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/hotPotato/index.ts`, `host-app/src/modes/config.ts` | `useHotPotatoMode` (`roundStatus`, `hotBoxId`, `roundResult`, `pressedSafeBoxIds`, `startRound`, `resetRound`), `MODE_CONFIGS[OperatingMode.HotPotato]` |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | `serialReceiver.unlockAll`, `serialReceiver.lockBox`, `serialReceiver.lockAll`, `SoundEffectType.Explosion`, `SoundEffectType.RoundWin`, `SoundEffectType.Buzzer` |
| Components | `host-app/src/components/modes/hotPotato/admin-controls.tsx`, `host-app/src/components/modes/hotPotato/presenter-view.tsx` | `HotPotatoAdminControls` (orange accent), `HotPotatoPresenterView` |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.HotPotato`, `RoundStatus` (`Idle`, `Active`, `Finished`), `RoundResult` (`Success`, `Failed`), `BoxAssignmentStrategy.SoloIndividual` |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeHotPotato`, `modeHotPotatoDesc`, `hotBoxHolder`, `hotPotatoSafeClear`, `hotPotatoExploded`, `hotPotatoAvoidPrompt`, `hotPotatoSafeProgress`, `boom`, `explodedSuffix` |
| Persistence | None (ephemeral round state) | No `localStorage` or IndexedDB keys |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Secret Trap Selection (`Idle` -> `Active`):**
   - Host clicks `startRound` in `HotPotatoAdminControls` (requires `boxes.length > 0`).
   - `useHotPotatoMode.startRound()` picks a uniform random box from `boxesRef.current`, stores `hotBoxId` (both state and `hotBoxIdRef`), clears `pressedSafeBoxIds` and `roundResult`, sends `UNLOCK_ALL`, and sets `roundStatus = RoundStatus.Active`.
   - Hardware LEDs remain uniform across all boxes so players cannot visually distinguish the trapped button.
2. **Press Resolution (`Active` -> `Active` or `Finished`):**
   - On `BoxEventStatus.Pressed` while `roundStatus === RoundStatus.Active`:
   - **Trap Hit (`payload.box_id === hotBoxId`):** plays `SoundEffectType.Explosion`, sets `roundResult = RoundResult.Failed` and `roundStatus = RoundStatus.Finished`, and broadcasts `LOCK_ALL`.
   - **Safe Hit (`payload.box_id !== hotBoxId`):** ignores duplicate presses already in `pressedSafeRef`, adds `box_id` to `pressedSafeBoxIds`, and sends `serialReceiver.lockBox(box_id)` (`LOCK:<id>`).
   - **All Safe Boxes Cleared:** checks whether `allSafeIds.length > 0 && allSafeIds.every(id => pressedSafeRef.has(id))` (where `allSafeIds` = every box in `boxesRef.current` except `hotBoxId`). If true, plays `SoundEffectType.RoundWin`, sets `roundResult = RoundResult.Success` and `roundStatus = RoundStatus.Finished`, and sends `LOCK_ALL`; otherwise plays `SoundEffectType.Buzzer`.
3. **Projector Display & Reset:**
   - During `RoundStatus.Active`, `HotPotatoPresenterView` (`host-app/src/components/modes/hotPotato/presenter-view.tsx`) hides `hotBoxId`, rendering a pulsing `Flame` header and per-box status pills (`{box.name}: {pressed ? t("projectorSafe") : t("projectorWaitingLabel")}`, where `pressed = box.lastEvent === "PRESSED" || box.isLocked`) rather than a numeric safe-count fraction.
   - On `RoundStatus.Finished`, `HotPotatoPresenterView` checks `roundResult === "FAILED"`: when exploded, it renders `{explodedBox.name || \`Box #${explodedBox.id}\`} {t("explodedSuffix")}` directly (without calling `getButtonDisplayLabel`); otherwise it renders `Trophy` + `t("hotPotatoWin")`.
   - `resetRound()` clears `hotBoxId`, `roundResult`, and `pressedSafeBoxIds`, sends `UNLOCK_ALL`, and returns to `RoundStatus.Idle`.

## 4. Invariants & Business Rules

- **FSM States:** `RoundStatus.Idle` -> `RoundStatus.Active` -> `RoundStatus.Finished` -> `RoundStatus.Idle`.
- **Always Individual Labels:** Although `MODE_CONFIGS[OperatingMode.HotPotato]` sets `supportsTeamMode: true`, its `boxAssignmentStrategy` maps **both** `solo` and `team` to `BoxAssignmentStrategy.SoloIndividual`, so victim labels always resolve to individual players/custom box names rather than team names.
- **At Least 2 Boxes Required for Victory:** With only 1 connected box (`boxes.length === 1`), `allSafeIds.length === 0`, so the sole box is always `hotBoxId` and `RoundResult.Success` is unreachable.

## 5. Decisions

- **Host-Only Trap Visibility:** `HotPotatoAdminControls` intentionally omits `hotBoxId` from `onGameStateChange` during `Active`? Note: `HotPotatoAdminControls` *does* pass `hotBoxId` in `onGameStateChange` at all times, relying on `HotPotatoPresenterView` only rendering `hotBoxId` when `roundStatus === RoundStatus.Finished && roundResult === RoundResult.Failed`.

## 6. Gotchas & Known Limitations

- **Hardcoded English String & Spoiler on Host Screen:** `HotPotatoAdminControls` renders `` `Box #${hotBoxId}` `` directly during `Active` (violating the zero-raw-string i18n rule and spoiling `hotBoxId` if players can see the iPad/Mac host screen).
- **Offline Boxes Break Trap/Completion Math:** Neither `startRound()` nor `allSafeIds` filters out `box.isOffline`. If an offline box is chosen as `hotBoxId`, nobody can explode; if an offline box is one of the safe boxes, `allSafeIds.every(...)` can never become `true`, stranding the round 1 press short of victory.
- **Hardware LEDs Do Not Highlight Exploded Box:** Neither `RoundResult.Failed` nor `RoundResult.Success` sends `SET_COLOR` commands; physical boxes simply lock in their standby colors while the explosion/clear result is shown on screen and via Web Audio.

## 7. Extension Points

- **Spoiler Toggle & Offline Filtering:** Mask `hotBoxId` behind a tap-to-reveal badge in `HotPotatoAdminControls` (localized via `useI18n.ts`), filter `!b.isOffline` when sampling `hotBoxId` and `allSafeIds`, and flash the exploded box Red (`RGB(255,0,0)`) on failure.

_Last curated: 2026-11-11 (spec-writer memory notes sync)_
