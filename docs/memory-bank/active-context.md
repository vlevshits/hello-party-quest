# Active Context — Quest Hub

## 1. Current Release & Version
- **Current Version:** `0.1.8` (synchronized across all 6 manifests: `host-app/package.json`, `host-app/package-lock.json`, `host-app/src-tauri/tauri.conf.json`, `host-app/src-tauri/Cargo.toml`, `host-app/src-tauri/gen/apple/project.yml`, `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`).
- **Branch:** `main` (`HEAD` at `ef1e3e0`).

## 2. Recent Committed Milestones (`git log`)
- `ef1e3e0` — Bumped project version to `0.1.7`.
- `f784287` — Added 6 hardware FastLED animation modes (`BREATHING`, `STILL`, `CIRCLE`, `RAINBOW`, `SPARKLE`, `PULSE`), compound/macro hub opcodes (`CONFIG_BOX`, `CONFIG_ALL`, `SET_ANIM*`, `PAUSE_ALL`, `RESUME_ALL`, `STAGE_READY`, `STAGE_GO`, `RESTORE_STANDBY`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE`), and physical device probing (`PROBE:<id>` / `UNPROBE`).
- `1d0549c` — Upgraded frontend toolchain to React `^19.3.0`, Vite `^8.3.0`, TypeScript `~7.0.2`, Tailwind CSS `^4.3.3`.
- `bc90949` & `6ba8a55` — Authored bilingual documentation chapters `01`–`06` under `docs/en/` and `docs/ru/`; bumped to `0.1.6`.
- `c935dcd`, `76a520b`, `1f51c37` — Shipped centralized `SoundEngine` (4 synth packs + custom audio IndexedDB store), `GeneralSettingsModal` (Projector, Backlight, Audio tabs), and projector header/footer chrome toggles.
- `90992c1`, `bea7f39`, `3c7f613` — Added hardware-free `Test Mode` mock boxes, `useTeamManager` tournament rosters, 1:1 unique team assignments, and `Buzz-to-Assign`.

## 3. Uncommitted Working-Tree & Governance Milestones (`2026-11-11`..`2026-11-13`)
1. **UI Layer Refactoring — Phase 0 (`UI-T-001`..`UI-T-004`) & `UI-T-020` ([2026-11-13-ui-refactoring-plan.md](../reviews/2026-11-13-ui-refactoring-plan.md))**:
   - **Vitest + RTL (`UI-T-001`):** Configured `vitest` (`jsdom`, `@` alias) in `host-app/vite.config.ts` and `host-app/package.json` (`test`, `test:watch`), with `host-app/src/test/{setup.ts,useI18n.test.ts,modeConfig.test.ts,errorBoundary.test.tsx,usePersistentState.test.ts}` (`4` files, `41` tests).
   - **ESLint (`UI-T-002`):** Added `host-app/eslint.config.js` using `@babel/eslint-parser` (`@babel/preset-react` + `@babel/preset-typescript`), `react-hooks`, `jsx-a11y`, and `no-restricted-syntax` (`ADR-018`; baseline `0` errors, `89` warnings after `UI-T-020`).
   - **Error Boundaries & Toast Surface (`UI-T-003`):** Added `ErrorBoundary` (`host-app/src/components/ui/composite/error-boundary.tsx`) wired at root (`App.tsx`), projector presenter (`ProjectorView.tsx`), and mode admin (`RoundControlCenter.tsx`), plus `ToastViewport` (`host-app/src/components/ui/composite/toast.tsx`) and `ToastProvider`/`useToast` (`host-app/src/contexts/ToastContext.tsx`).
   - **Enums & Constants Registry (`UI-T-004`):** Added `StorageKey`, `ModalId`, `ManagerTabId`, `TeamManagerTabId`, `DeviceFlashType`, `ConfirmVariant`, `SyncMessageType`, `TauriEventName`, `AppView` in `host-app/src/types/enums.ts`; `SYNC_CHANNEL_NAME`, `PALETTE_OFF_ID`, `DEFAULT_PALETTE_ID`, `PROJECTOR_VIEW_QUERY` in `host-app/src/constants/index.ts` (re-exported via `host-app/src/lib/constants.ts`); and `isProjectorView()` in `host-app/src/lib/appView.ts`. Lowered `G4_magic_keys` in `scripts/ui-gates-baseline.txt` from `88` to `0`.
   - **Typed Persistence & Projector Settings (`UI-T-020`):** Added `host-app/src/lib/storage.ts` (`readStorage`, `writeStorage`, `StorageCodec<T>`, `booleanCodec`, `clampedNumberCodec`, `stringCodec`, `nullableStringCodec`, `enumCodec`, `jsonCodec`), `host-app/src/hooks/infra/usePersistentState.ts` (pure state updater, ref-backed codec, opt-in cross-window `storage` sync), and `host-app/src/hooks/useProjectorSettings.ts` (composing all 5 `StorageKey.Projector*` settings with `{ sync: true }`). Migrated `OperatorApp.tsx` (`TestMode` + `useProjectorSettings`), `ProjectorApp.tsx` (`useProjectorSettings`), `useSerialConnection.ts` (`ConnectionMode`), `useI18n.ts` (`Lang`), and `useButtonBox.ts` (`SelectedPalette`, `SelectedAnimation`). Added `host-app/src/test/usePersistentState.test.ts` (10 tests) and lowered `G3_direct_storage` in `scripts/ui-gates-baseline.txt` from `79` to `53`.
   - **Pre-existing Structural Updates Verified:** `App.tsx` (55 lines) is split into `OperatorApp.tsx` (385 lines) and `ProjectorApp.tsx` (83 lines); `GeneralSettingsModal.tsx` is 183 lines (split into `Settings/tabs/*`); `soundEngine.ts` is 356 lines (packs in `services/sound/packs/`); `TranslateFn` is strict `(key: TranslationKey) => string` with 0 `any` escapes.
2. **Full-Codebase Architecture Review & Technical Debt Register**:
   - Completed 3-tier audit in [docs/reviews/2026-11-11-full-codebase-review.md](../reviews/2026-11-11-full-codebase-review.md) (`5` Blockers, `15` Majors, `14` Minors, `6` Nits across ESP32 firmware, Rust/Swift native layer, React 19 frontend, and docs).
   - Maintained living register [docs/technical-debt.md](../technical-debt.md) (`TD-001`..`TD-015`; `TD-014` **Resolved**) cross-linked to `GOT-001`..`GOT-021` in [gotchas.md](gotchas.md).
2. **Bilingual Documentation & Feature-Spec Close Pass (`TD-014` Resolved)**:
   - Authored all **48 bilingual feature specification files** (`00`–`11` platform, `20`–`30` game modes, plus `README.md` indexes; see [docs/en/features/README.md](../en/features/README.md) and [docs/ru/features/README.md](../ru/features/README.md)) with 1:1 EN↔RU parity.
   - Synchronized `docs/en/01_architecture.md`..`docs/en/06_troubleshooting.md`, `docs/ru/01_architecture.md`..`docs/ru/06_troubleshooting.md`, `README.md`, and `README.ru.md` with `v0.1.7` code constants (`100/60/30/10` Grand Prix points, `3/2/1` trivia stage points, `Zoom`/`Blur`/`Random` reveal modes, manual Simon playback, 6-byte `ConfigPacket`, `com.levshitsvv.quest-hub` bundle ID).
3. **Multi-Agent Subfolder Restructure, Workflow Rules & Memory Bank**:
   - Restructured all 8 custom subagents into compact entrypoints (`.agents/agents/<name>.md`) paired with dedicated reference subfolders (`.agents/agents/<name>/README.md`, checklists, templates, writing rules).
   - Added `.agents/rules/documentation-language-workflow.md` (enforcing English-only docs during active development, Russian translation only at Close, and strictly relative paths in all `.md` files), glob-scoped `.agents/rules/ipados-hig.md`, `.agents/rules/memory-bank.md`, `.agents/rules/subagent-delegation.md`, `.agents/rules/modular-architecture-and-file-size.md`, and `scripts/check-memory-bank.sh` (checking inline paths, relative links, and zero `file://` or `/Users/...` violations across the repo).
   - Completed full 25-feature + shared-file memory bank curation under `docs/memory-bank/`, folding all `architect-reviewer` and `spec-writer` memory notes.
4. **In-Flight iPadOS Projector Modal Fallback & Zoom Presets (Uncommitted Code)**:
   - `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift` & `host-app/src/components/Sidebar/sidebar-port-section.tsx`: Added `setupModalProjector()` single-screen iPad preview fallback when no external `UIScreen` is attached.
   - `host-app/src/App.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/index.css`, `host-app/src/types/enums.ts`, `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/hooks/useI18n.ts`: Added `ProjectorZoomPreset` (`Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`) and `.projector-canvas` scaling — **blocked on `TD-005`** (`4.0x` compounded double-zoom) and **`TD-009`** (UIKit main-thread & hot-plug bridge fixes) before commit.
   - `.agents/skills/release-ipad/SKILL.md` & `.agents/skills/release-ipad/scripts/release-ipad.sh`: Added pre-flight build/memory-bank checks and `--ignore-version-mismatches`.

## 4. Next Steps & Priority Remediation Queue
1. **Resolve Top 5 Blockers ([docs/technical-debt.md](../technical-debt.md))**:
   - `TD-001` (`firmware-button-box` / `firmware-receiver`): Honor `r,g,b,anim_mode` on `cmd = 2` (`LOCK`) instead of forcing solid red `(255,0,0)`.
   - `TD-002` (`firmware-receiver`): Fix off-by-zero `box_id = 0` assignment on first paired Button Box in `registerDevice()`.
   - `TD-003` (`serial.rs` / `useButtonBox.ts` / `macros.rs`): Fix `set_hotkey` vs `update_hotkey_map` IPC mismatch, normalize arrow/space tokens (`GOT-019`), and gate Enigo keystrokes strictly to `OperatingMode.Simple`.
   - `TD-004` (`guessPicture/index.ts` / `pictureStorage.ts`): Wire debounced `savePictureSets()` persistence, remove duplicate `activeItems` `useEffect`, and use Tauri `save_json_file` for exports.
   - `TD-005` (`App.tsx` / `ProjectorView.tsx` / `index.css`): Eliminate compounded `4.0x` double-zoom (`fontSize` × `transform: scale`) on `ProjectorView`.
2. **Follow-Up Major Quality Passes**: Address `TD-006`..`TD-013` (including `GOT-020` unwired `applyStageRankingPoints`) and bootstrap Vitest + Playwright E2E coverage (`TD-015`).

_Last curated: 2026-11-13 (UI-T-020 persistent state & projector settings)_
