# Active Context — Quest Hub

## 1. Current Release & Version
- **Current Version:** `0.1.8` (synchronized across all 6 manifests: `host-app/package.json`, `host-app/package-lock.json`, `host-app/src-tauri/tauri.conf.json`, `host-app/src-tauri/Cargo.toml`, `host-app/src-tauri/gen/apple/project.yml`, `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`).
- **Branch:** `main` (`HEAD` at `fb01cb2`).

## 2. Recent Committed Milestones (`git log`)
- `fb01cb2` — Layout & interaction polish across device control and assignment components: `TeamTurnBanner.tsx` replaces the team-button carousel with a `<Select>` team queue dropdown + `aria-label` controls, `QuickAssignmentToolbar.tsx` wraps Buzz-to-Assign `<Select>` + toggle `<Button>` in a flush segmented control, `device-card-header.tsx` stacks a full-width team `<Select>` below the header row in `DedicatedPerTeam`, and `mode-header.tsx` enforces `min-h-11` uniform height.
- `105b36a` — Phase 6 UI refactoring (`UI-T-060`–`UI-T-063`), `UX-001`–`UX-004` remediation, `defaultMovies.ts` ID deduplication (`9` duplicate IDs renumbered `m-45`..`m-53`, `defaultMovies.test.ts`), and `2026-11-13-ui-refactoring-ux-audit.md` (`UX-001`–`UX-009` initial audit).
- `0d23175` — Phase 5 modularization (`UI-T-050`–`UI-T-053`): split `TeamManagerModal`, `movie-manager-modal`, `picture-manager-modal`, `useI18n.ts` (`7`L barrel over `src/i18n/{en,ru}/*.ts`), `useTeamManager.ts`, `useButtonBox.ts`, and `guessMovie`/`guessPicture` admin panels (`TriviaTeamLockoutPanel`).
- `31af59f` & `323dd5d` — Phases 3 & 4 (`UI-T-030`–`UI-T-042`): extracted `I18nContext`, `SettingsContext`, `ConnectionContext`, `DevicesContext`, `TeamsContext`, `GameSessionContext`, `ShellUiContext`, `useStageTurnRecorder.ts`, `MODE_REGISTRY` (`11` lazy `Admin`/`Presenter` pairs), `modes/shared/` UI kit, and `GameStateSync` `v: 2`, shrinking `OperatorApp.tsx` (`114`L) and `ProjectorView.tsx` (`137`L).
- `5ba6c44`, `61f29fb`, `5e4df68` — Phases 0–2 (`UI-T-001`–`UI-T-023`) & governance: Vitest + RTL (`17` files, `113` tests), ESLint + `jsx-a11y`, `./scripts/check-ui-gates.sh` (`scripts/ui-gates-baseline.txt`), `ErrorBoundary` + `ToastViewport`, typed `storage.ts`/`usePersistentState`, shared `hooks/infra/*`, `hooks/projector/*`, and `ui/{primitives,composite,layout}/` consolidation.
- `0c57441` — Split `<OperatorApp />` / `<ProjectorApp />`, added iPad `ExternalDisplaySceneDelegate` / `ExternalDisplayView` external-display scene routing, explicit `tauri.conf.json` CSP + `jsonValidators.ts`, `set_hotkey` / `macros_enabled` gating, `BoxCustomNames` persistence, single-layer projector `fontSize` scaling + slim `GuessPictureSyncState` (`TD-005` fixed), `SoundEngine` pack modularization (`356`L) + `GeneralSettingsModal` tabs + `firmware-receiver/src/main.cpp` module split (`TD-011` fixed).
- `1d4ccf5` — Full 25-feature + shared-file memory bank curation (`docs/memory-bank/`), role subfolders (`.agents/agents/`), workflow rules, and `scripts/check-memory-bank.sh`.
- `ef1e3e0` & `f784287` — Bumped project version to `0.1.7`, added 6 FastLED animations, compound/macro hub opcodes, and `PROBE` / `UNPROBE`.

## 3. Uncommitted Working-Tree Changes & Audit Status (`2026-11-14`)
1. **UX Remediation (`UX-005`–`UX-009` / `TD-016`–`TD-020` Resolved) & Audit Approval:**
   - **`UX-005` (`TD-016` Resolved):** `host-app/src/index.css` adds `@media (prefers-reduced-motion: reduce)` disabling `.animate-pulse`, `.animate-ping`, `.animate-spin`, and `.animate-bounce`.
   - **`UX-006` (`TD-017` Resolved):** `ProjectorView.tsx` uses `w-full` and upgrades footer text to `text-zinc-400`; `firstWin/presenter-view.tsx` removes `opacity-60` and upgrades `text-zinc-500` → `text-zinc-400` and `text-zinc-400` → `text-zinc-300`; `guessMovie/presenter-view.tsx` upgrades standby null-state text/icon from `text-zinc-500`/`text-zinc-600` → `text-zinc-400`.
   - **`UX-007` (`TD-018` Resolved):** `SetsTab.tsx`, `MovieForm.tsx`, and `SessionTab.tsx` wrap inline form action rows (`flex-wrap`, `min-w-[180px]`); `SetsTab.tsx` adds `aria-label` on the category input; `SessionTab.tsx` raises the preset input height to `min-h-11`.
   - **`UX-008` (`TD-019` Resolved):** `ToastViewport` (`host-app/src/components/ui/composite/toast.tsx`) sets `role="alert"` and `aria-live="assertive"` on `variant === "error"` toasts, applies `env(safe-area-inset-bottom)` / `env(safe-area-inset-right)` offsets, and adds `focus-visible:ring-2 focus-visible:ring-ring` to the dismiss button.
   - **`UX-009` (`TD-020` Resolved):** Removed unused `cols` prop from `BentoGridProps` (`host-app/src/components/ui/layout/bento-grid.tsx`).
   - **Audit Verdict:** [docs/ux-reviews/2026-11-13-ui-refactoring-ux-audit.md](../ux-reviews/2026-11-13-ui-refactoring-ux-audit.md) marked **APPROVED (All UX-001..UX-009 resolved)** (`TD-005`, `TD-011`, `TD-014`, `TD-016`–`TD-020` **Resolved** in [docs/technical-debt.md](../technical-debt.md); `TD-015` notes Vitest `17` files / `113` tests active with Playwright E2E pending).
2. **Recent Architecture & Quality Baseline:**
   - **Strict TypeScript (`UI-T-063`), Memoisation (`UI-T-060`) & Error Handling (`UI-T-062`):** `"noUncheckedIndexedAccess": true` with `0` `as any`/`!` escapes (`G5_type_escape=0`), `React.memo` on all 11 `presenter-view.tsx` roots and `TeamRow.tsx`, `useAsyncAction` + `useToast().toast.error(...)` with EN/RU `error*` keys, and `ConfirmDialog` (`ConfirmVariant.Danger`) guarding destructive actions in `TeamManager`, `PictureManager`, and `MovieManager`.
   - **Verification baseline:** `tsc --noEmit` (`0` errors), `npm run build` clean, `npm test` (`17` files, `113` tests), `npm run lint` (`0` errors), `./scripts/check-ui-gates.sh` (all 12 gates pass), `cargo check` pass.
3. **Technical Debt Register & Documentation Close:**
   - [docs/technical-debt.md](../technical-debt.md) tracks `TD-001`..`TD-020` (`TD-005`, `TD-011`, `TD-014`, `TD-016`–`TD-020` **Resolved**), cross-linked to `GOT-001`..`GOT-023` in [gotchas.md](gotchas.md).
   - All 48 bilingual feature specs (`docs/en/features/*` ↔ `docs/ru/features/*`) and chapters `01`–`06` remain synchronized with shipped behavior (`TD-014` Resolved).

## 4. Next Steps & Priority Remediation Queue
1. **Verify & Reconcile Open Debt Register Items ([docs/technical-debt.md](../technical-debt.md))**:
   - `TD-001` (`firmware-button-box` / `firmware-receiver`): Honor `r,g,b,anim_mode` on `cmd = 2` (`LOCK`) instead of forcing solid red `(255,0,0)`.
   - `TD-002` (`firmware-receiver`): Fix off-by-zero `box_id = 0` assignment on first paired Button Box in `registerDevice()`.
   - `TD-003` (`serial.rs` / `useButtonBox.ts` / `macros.rs`) & `TD-004` (`guessPicture/index.ts` / `usePictureCatalogActions.ts`): Audit remaining gaps after `0c57441` (`set_hotkey` / `macros_enabled` gating shipped; `usePictureCatalogActions` CRUD persistence and `isLockedOut` auto-advance clear check).
   - **Follow-Up Quality Passes:** Audit `TD-006`..`TD-013` (note `GOT-020` now wires `SharedTeamRotation` turn recording via `useStageTurnRecorder` + `StageLeaderboardModal`, leaving `DedicatedPerTeam` modes and `recordTeamStats` unwired) and add Playwright E2E coverage (`TD-015` remainder).

_Last curated: 2026-11-14 (UX-005–UX-009 / TD-016–TD-020, TD-005/TD-011 status, fb01cb2 UI polish)_
