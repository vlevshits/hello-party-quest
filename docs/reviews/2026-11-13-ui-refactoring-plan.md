# UI Layer Refactoring Plan — Quest Hub Host App (`host-app/src/`)

**Date:** 2026-11-13 · **Reviewer:** architect-reviewer (Mode 2 — Code Review + Mode 1 — Design for the refactor) · **Version reviewed:** `0.1.8`
**Audience:** `frontend-developer` (implementer), `qa-analyst` (verification), `memory-bank-curator` (Close).
**Scope:** `App.tsx`, `main.tsx`, `components/App/*`, `components/**`, `components/ui/**`, `components/Sidebar/**`, `components/Settings/**`, `components/modes/**`, `hooks/**`, `services/**` (UI-facing parts), `modes/**` (UI-coupled parts only).
**Rules consulted:** [`code-standards.md`](../../.agents/rules/code-standards.md), [`ui-design-guidelines.md`](../../.agents/rules/ui-design-guidelines.md), [`modular-architecture-and-file-size.md`](../../.agents/rules/modular-architecture-and-file-size.md), `ADR-010`/`ADR-011` in [`decisions.md`](../memory-bank/decisions.md), [`xx-design-system.md`](../memory-bank/features/xx-design-system.md), [`technical-debt.md`](../technical-debt.md).

> No source code was modified. All line ranges were measured on the working tree on 2026-11-13. Where the memory bank disagrees with the code it is listed under *Stale memory* at the end. Line ranges prefixed with `~` are approximate (±5 lines).

---

## 1. Summary & Scorecard

The UI is functionally healthy (strict TS, zero `any`, enums mostly respected, `t()` almost everywhere, `OperatorApp`/`ProjectorApp` split already landed — TD-010 partially done). The structural debt is concentrated in **five root causes**:

1. **No shared state layer.** `OperatorApp` (425 lines) owns ~40 hook calls, hand-rolls five `localStorage`-backed settings, and then hand-wires everything into children via props (`DeviceGrid` 29 props → `DeviceCard` 30 props; `Sidebar` 17; `GeneralSettingsModal` 19; `ProjectorView` ~55). `t: TranslateFn` is declared in **49 files / 50 interfaces**, `language` in 19, `teamManager` (a ~45-member object) in 10.
2. **Duplicate primitives and a shadowed `ui/` tree.** Two `Switch`, two `Input`, two `Button` paths, two overlapping dialog abstractions; "design-system" primitives (`Select`, `Checkbox`, `SegmentedButton`, `Input` with label) have **0 consumers** while **14 raw `<select>`**, 9 raw `<button>` and 8 raw `<input>` live in feature components.
3. **Hook boilerplate that wants to be custom hooks.** 29 `localStorage.*` call sites in `OperatorApp`/`ProjectorApp`/`useTeamManager`/`useButtonBox`; 10 mode hooks each re-implement `onButtonEvent` + `unlisten` + 9–35 "mirror state into ref" assignments; 5 hand-rolled `setTimeout` feedback toasts; 2 copies of iOS detection.
4. **Mode plugin system is a hand-written if-ladder.** 11 `{mode === X && <XControls …/>}` blocks in `RoundControlCenter.tsx`, 9 in `ProjectorView.tsx`, a flat ~55-field `GameStateSync` "god object", and an identical `useEffect` pair copy-pasted into each of the 11 `admin-controls.tsx`.
5. **No safety net.** 0 error boundaries, 0 `React.memo`, no ESLint / `react-hooks/exhaustive-deps`, no Vitest (TD-015), 159 `console.*` + 108 swallowed `.catch(console.error)` / `.catch(() => {})`, only 7 `aria-*`/`role=` attributes in all `.tsx` files.

| Dimension | Grade | Evidence (short) |
| :--- | :---: | :--- |
| Component reuse / DRY | **D+** | UI-RF-001…006 |
| Custom-hook abstraction | **C−** | UI-RF-007…012 |
| Prop drilling / state placement | **D** | UI-RF-013…018 |
| Component size / cohesion | **C** | 3 modals 682–685 lines, 1 function each; `useI18n.ts` 1 318; `useTeamManager.ts` 781; `useButtonBox.ts` 499 |
| Effect hygiene / render performance | **C** | UI-RF-019…023 (BroadcastChannel re-created on every tick, 0 memo) |
| Type safety / enums / i18n | **B** | `strict`, 0 `any`; leftovers UI-RF-026/027 |
| a11y | **D+** | UI-RF-025 |
| Testability | **F** | TD-015 (no test runner at all) |
| Error resilience | **D** | UI-RF-024 |

### Findings index

| ID | Sev | Title | Related TD |
| :--- | :---: | :--- | :--- |
| UI-RF-001 | Major | Duplicate/shadowed primitives (`switch`, `input`, `button`, `card`, `alert`, `badge`) + directory/file name collisions | — |
| UI-RF-002 | Major | Design-system primitives unused; raw `<select>/<button>/<input>` in features | TD-013 (touch ≥ 44 pt) |
| UI-RF-003 | Major | `Modal` is a mis-named confirm dialog with hard-coded English defaults; 5 dialogs repeat the same header/tab/feedback shell | GOT-011 |
| UI-RF-004 | Minor | Repeated "icon tile", "settings row", "feedback badge" Tailwind blobs | — |
| UI-RF-005 | Major | Mode admin/presenter boilerplate duplicated ×11 (effect pair, header, props) | TD-010 |
| UI-RF-006 | Minor | Mode accent/colour data split between `modes/config.ts` and `RoundControlCenter.tsx` | ADR-007 |
| UI-RF-007 | Major | Hand-rolled `localStorage` state (29 sites in 5 files, ≥ 25 distinct `quest_hub_*` keys, no key registry) | TD-013 |
| UI-RF-008 | Major | `useButtonEvent` boilerplate ×10 mode hooks (+1 in `useButtonBox`) | TD-010 |
| UI-RF-009 | Minor | "Latest-value ref" mirror clusters (≈ 240 assignments) | TD-010 |
| UI-RF-010 | Minor | `useTransientMessage` — 5 copies of `setTimeout(() => setFeedback(null))` (no cleanup) | — |
| UI-RF-011 | Minor | Duplicated platform detection (`isIosDevice` ×2, `is_ios` invoke ×2, device listeners inside a view component) | TD-009 |
| UI-RF-012 | Major | Projector sync: 22-field hook object, setter fan-out, `ProjectorApp` duplicates settings init | TD-005, TD-013 |
| UI-RF-013 | Critical* | `OperatorApp` is a 425-line god-component / prop hub | TD-010 |
| UI-RF-014 | Major | `DeviceGrid` → `DeviceCard` 29/30-prop drilling | — |
| UI-RF-015 | Major | `t`/`language` drilled through 49 components; `useI18n()` not shared | TD-013 |
| UI-RF-016 | Major | `TeamManagerHook` (≈ 45 members) passed whole into 10 components → unrelated re-renders | TD-010 |
| UI-RF-017 | Major | Settings props (projector ×10, palette/animation ×5) drilled `OperatorApp → GeneralSettingsModal → tabs` | — |
| UI-RF-018 | Major | `ProjectorView` receives ~55 flat props via `{...gameState}` | TD-013 |
| UI-RF-019 | Major | `useProjectorSync` re-creates a `BroadcastChannel` on every state change (up to 10 Hz) | TD-013 |
| UI-RF-020 | Major | Render-storm risk: `gameState` → `fullSyncedState` → everything; 0 `memo` | — |
| UI-RF-021 | Minor | Effect/derived-state smells (ref written during render, effects that only copy state, inline arrows) | — |
| UI-RF-022 | Major | Oversized single-function components/hooks (modals 682–685, `useI18n` 1 318, `useTeamManager` 781) | TD-011 |
| UI-RF-023 | Minor | No code-splitting for mode controls/presenters; only 7 `lazy()` | — |
| UI-RF-024 | Major | No Error Boundary; swallowed errors | — |
| UI-RF-025 | Major | a11y gaps (7 aria attrs, hover-only actions, switch/tab semantics, sr-only "Close" not i18n'd) | TD-013 |
| UI-RF-026 | Minor | Magic strings that should be enums (tab ids, `"off"` palette, flash types, storage keys, sync message types) | — |
| UI-RF-027 | Minor | i18n leaks in primitives (`"Confirm"`, `"Cancel"`, `"Close"`) and `useSerialConnection(tProp?)` fallback | GOT-011 |
| UI-RF-028 | Major | No test infra; pure logic can't be verified | TD-015 |

\* Critical for *maintainability*, not runtime correctness.

---

## 2. Findings (detail)

### 2.1 Reuse & duplication

#### UI-RF-001 — Duplicate / shadowed primitives (**Major**)
Evidence:
- `host-app/src/components/ui/switch.tsx` (42 lines, `onCheckedChange`, forwardRef `<button>`) vs `host-app/src/components/ui/input/switch.tsx` (47 lines, `onChange`, `label`). Consumers are split: `ui/switch` → `Settings/tabs/ProjectorTab.tsx`; `ui/input/switch` → `components/modes/simon/admin-controls.tsx:7`, `RoundControlCenter/TeamTurnBanner.tsx:5`. Two incompatible APIs for the same control.
- `ui/input.tsx` (24 lines, shadcn style, 5 consumers via `@/components/ui/input`) vs `ui/input/input.tsx` (34 lines, `label` + `error`, **0 consumers**). Both the file `ui/input.tsx` **and** the folder `ui/input/` exist; `@/components/ui/input` silently resolves to the *file*, so deleting the file would flip every consumer to the other style. Same collision for `ui/button.tsx` vs `ui/button/` (the folder's `button/button.tsx` is a 1-line re-export of `../button`, consumed as `./ui/button/button` by `DeviceGrid.tsx`, `DeviceCard.tsx` and modes) and `ui/card.tsx` vs `ui/card/glass-card.tsx`.
- `ui/alert.tsx` (63) vs `ui/display/alert-banner.tsx` (52) — 1 consumer each; `ui/badge.tsx` (40, 10 imports) vs `ui/display/status-badge.tsx` (71) overlap; `ui/dialog.tsx` vs `ui/display/modal.tsx` (see UI-RF-003).
- `ui/index.ts` barrel exports only 11 of ~30 primitives and is effectively unused: imports target concrete files in ≥ 4 styles (`@/components/ui/button`, `./ui/button/button`, `../../ui/button/button`, `../../ui/input/switch`).

Why it matters: divergent APIs (`onCheckedChange` vs `onChange`), divergent visuals (`bg-muted/30` vs `bg-zinc-950`), and a latent import-resolution trap. Violates ADR-010 ("single design system").

#### UI-RF-002 — Design-system primitives unused; raw HTML in features (**Major**)
- 0 consumers: `ui/input/select.tsx` (`Select`), `ui/input/checkbox.tsx`, `ui/button/segmented-button.tsx`, `ui/input/input.tsx`.
- Raw `<select>` ×14 in `Sidebar/sidebar-port-section.tsx` (1), `MovieManager/movie-manager-modal.tsx` (1), `TeamManager/TeamManagerModal.tsx` (1), `modes/guessMovie/admin-controls.tsx` (3), `modes/guessPicture/admin-controls.tsx` (4), `BoxAssignment/QuickAssignmentToolbar.tsx` (1), `PictureManager/picture-manager-modal.tsx` (2), `DeviceCard/device-card-header.tsx` (1).
- Raw `<button>` ×9 (`TeamTurnBanner.tsx`, `AudioTab.tsx`, `LightingTab.tsx` ×2, `sidebar-header.tsx`, `TeamManagerModal.tsx` ×2, `elimination/admin-controls.tsx`, `pressAll/admin-controls.tsx`) and raw `<input>` ×8.
- Segmented/preset toggle groups are hand-rolled with `Button variant="ghost"` + conditional classes (e.g. `Settings/tabs/ProjectorTab.tsx:~60-110`, zoom presets) instead of `SegmentedButton`.

Why: these are exactly where iPad ≥ 44 pt targets (TD-013) and focus rings regress; each raw element re-declares its own classes.

#### UI-RF-003 — `Modal` mis-named; five dialogs repeat one shell (**Major**)
- `ui/display/modal.tsx` is a **confirm dialog** (props `onConfirm`, `confirmLabel = "Confirm"`, `cancelLabel = "Cancel"`, lines 30-31) — hard-coded English defaults (code-standards violation) and a name that collides with the generic concept. Only `ModeSelector.tsx:262` uses it.
- Five feature dialogs each re-implement: `<Dialog open onOpenChange={(o) => !o && onClose()}>` → `DialogContent` with a ~150-char className → `DialogHeader` with "10×10 tinted icon tile + title + description + feedback `Badge`" → `Tabs` + `TabsList` + `TabsTrigger min-h-11 …`. Files/lines: `Settings/GeneralSettingsModal.tsx:70-100`, `TeamManager/TeamManagerModal.tsx:146-176`, `MovieManager/movie-manager-modal.tsx:246-300`, `PictureManager/picture-manager-modal.tsx:236+`, `RoundControlCenter/StageLeaderboardModal.tsx:54+`.
- Same inline `{isOpen && <Suspense fallback={null}>…}` lazy wrapper at `OperatorApp.tsx:378-413`, `DeviceGrid.tsx` (leaderboard) and `components/modes/guessMovie|guessPicture/admin-controls.tsx` (`isManagerOpen`, e.g. guessMovie `:78`).

#### UI-RF-004 — Repeated Tailwind blobs (**Minor**)
- Icon tile `w-10 h-10 rounded-(xl|2xl) bg-<c>-500/10 border border-<c>-500/30 … text-<c>-400` ×5 (modals) + similar `w-7 h-7` in `ModeSelector.tsx`.
- Feedback badge (`bg-emerald-500/10 text-emerald-400 border-emerald-500/30 animate-in fade-in` + `Check` icon) ×4 (`GeneralSettingsModal`, `TeamManagerModal`, `MovieManager`, `PictureManager`); error variant in the last two.
- Sidebar row buttons (`w-full justify-between … rounded-xl px-3 group` + `ChevronRight`) ×2 in `components/Sidebar.tsx:~58-100`.
- Settings row (`p-4 flex flex-wrap items-center justify-between gap-4` + `<h4 text-sm font-semibold>` + `<p text-xs text-zinc-400>`) repeated across `ProjectorTab.tsx`, `LightingTab.tsx`, `AudioTab.tsx`.
- Dashed empty panel in `ProjectorView.tsx:~226-236` instead of `ui/layout/empty-state.tsx` (already used by `DeviceGrid.tsx`).
- 52 inline `"#rrggbb"` literals in `components/**` (palette/colour constants should live in `data/palettes.ts`).

#### UI-RF-005 — Mode admin/presenter boilerplate ×11 (**Major**)
Every `components/modes/<mode>/admin-controls.tsx` re-declares the same props (`boxes`, `t`, `isMasterPaused`, `onRoundActiveChange`, `onGameStateChange`, + optional `language`/`teamManager`) and the same effect pair, e.g. `components/modes/firstWin/admin-controls.tsx:28-34`:
```tsx
useEffect(() => { onRoundActiveChange?.(isActive); }, [isActive, onRoundActiveChange]);
useEffect(() => { onGameStateChange?.({ roundStatus, winnerId, timers }); }, [roundStatus, winnerId, timers, onGameStateChange]);
```
(`grep` confirms exactly one `onRoundActiveChange?.(` and one `onGameStateChange?.(` in each of the 11 files.) Each also repeats the header row (`<Icon/> <h4>{t("modeX")}</h4>`) and the `Idle → Start / Active → status pill / Finished → Reset` trio. `components/modes/shared/` exists but is **empty**. Presenter views take 4–17 props selected by hand in `ProjectorView.tsx:~236-330`.

#### UI-RF-006 — Mode accent data split (**Minor**)
`MODE_ACCENT_STYLES: Record<OperatingMode, {border, glow}>` in `components/RoundControlCenter.tsx:34-90` duplicates the colour identity already in `modes/config.ts` (`MODE_METADATA_CONFIG`, line 33; fields `color`, `iconBg`, `selectedClass` consumed by `ModeSelector.tsx`). ADR-007: "mode metadata only in `modes/config.ts`".

### 2.2 Hooks that should be custom hooks

#### UI-RF-007 — `localStorage`-backed state ×29 call sites (**Major**)
Pattern (`components/App/OperatorApp.tsx:29-37, 135-185`, six near-identical 6–9-line blocks):
```tsx
const [x, setXState] = useState(() => localStorage.getItem("quest_hub_…") …);
const setX = useCallback((v) => { setXState(v); localStorage.setItem("quest_hub_…", …); }, []);
```
`grep -c "localStorage\."`: `OperatorApp.tsx` 13, `ProjectorApp.tsx` 5 (reads the same 5 keys again, duplicating the zoom validation `parsed < 1 || parsed > 3`), `hooks/useTeamManager.ts` 18, `hooks/useButtonBox.ts` 7, `useSerialConnection.ts` 2, `useI18n.ts` 2; services/modes add 9 + 5 + 3 + 12. The string `quest_hub_selected_palette` appears **12×** (read directly inside `useTeamManager.ts:385,453` — hidden hook→hook coupling). There is no `StorageKey` enum (code-standards: "zero magic strings"), no shared parse guard (`useTeamManager.ts:94-200` has 6 bespoke parse blocks), and no cross-window sync except `useI18n`'s `storage` listener.

#### UI-RF-008 — `useButtonEvent` boilerplate ×10 (**Major**)
`modes/{colorMatch,elimination,fastestFinger,firstWin,guessMovie,guessPicture,hotPotato,pressAll,simon,whackMole}/index.ts` each contain one `useEffect(() => { let unlisten; serialReceiver.onButtonEvent(cb).then(u => { unlisten = u }); return () => { unlisten?.() } }, deps)` (e.g. `whackMole/index.ts:~241-296`, cleanup at `:291`). The async-unlisten pattern has a classic race: if the component unmounts before `.then` resolves the listener leaks (StrictMode double-mount in `main.tsx:11-15` makes this reachable in dev). `hooks/useButtonBox.ts:143` has an 11th copy.

#### UI-RF-009 — "Latest-value ref" mirror effects (**Minor**)
`grep -c "Ref.current = " modes/*/index.ts`: whackMole 35, simon 34, fastestFinger 33, guessPicture 30, guessMovie 27, elimination 25, colorMatch 22, pressAll 14, firstWin 12, hotPotato 9 (≈ 241 total). Each is a short `useEffect(() => { xRef.current = x }, [x])` or a direct assignment; `whackMole/index.ts:49-72` is the archetype. Needed because the button listener closes over state. A `useLatest(value)` / `useEventCallback` hook removes most of this and the stale-closure class of bugs behind TD-010.

#### UI-RF-010 — Transient feedback ×5 without cleanup (**Minor**)
`GeneralSettingsModal.tsx:62-67`, `TeamManagerModal.tsx:62-67`, `movie-manager-modal.tsx:~93`, `picture-manager-modal.tsx:~89`, `AudioTab.tsx:42`: `setFeedback(msg); setTimeout(() => setFeedback(null), 2500|3000|3500)` — three different durations, timers never cleared on unmount or re-trigger (an earlier timeout can clear a newer message).

#### UI-RF-011 — Platform/device detection duplicated (**Minor**)
`isIosDevice()` is defined identically in `hooks/useSerialConnection.ts:7-12` and `components/Sidebar/sidebar-port-section.tsx:28-33`; both also `invoke("is_ios")`. `SidebarPortSection` (a presentational section, 278 lines) additionally owns `has_external_display` polling + window `resize` + `ExternalDisplayEvent.Changed` listener (`:~62-100`) and a 1 s ping-age interval — view components doing device orchestration (violates "hooks own side effects"). Related to TD-009.

#### UI-RF-012 — Projector sync shape (**Major**)
- `hooks/useProjectorSync.ts:6-27,50-72`: a 22-field `ProjectorSyncState` (11 values + 11 setters) destructured into 22 locals; the projector-mode effect (`:76-117`) has a 12-entry dependency array of setters only to fan out one `STATE_SYNC` message with 11 `if (s.x !== undefined && setX) setX(s.x)` lines. It mixes two unrelated roles (broadcaster / receiver) selected by an `isProjector` boolean — a boolean-flag hook.
- `ProjectorApp.tsx:12-37` re-creates the 5 settings via `useState(() => localStorage…)` that the operator window also owns; the init code (zoom clamp) is duplicated.
- `ProjectorApp.tsx:39-50` mutates `document.documentElement` (class, attribute, `fontSize`) in an effect while `main.tsx:6-9` already does part of it before React. TD-005 (4× double zoom) lives in exactly this seam; the fix must keep one scaling mechanism.

### 2.3 Prop drilling & state placement

#### UI-RF-013 — `OperatorApp` god-component (**Critical for maintainability**)
`components/App/OperatorApp.tsx` (425 lines): ~40 hook calls (`useState` ×11, `useEffect` ×6, `useCallback` ×13, `useMemo` ×2 + 6 custom hooks). Mixed responsibilities: connection, boxes, teams, macro gate (`:75-90`), master pause (`:92-101`), global keyboard shortcuts (`:103-129`), sidebar/modal visibility (`:62-64`), 5 persisted settings (`:135-185`), mode-switch orchestration incl. LED restore (`:259-292`), projector sync payload assembly (`:197-248`), and ~130 lines of JSX prop wiring (`:294-424`).

#### UI-RF-014 — Prop counts (**Major**)
| Component | File | Props |
| :--- | :--- | :---: |
| `ProjectorView` | `components/ProjectorView.tsx:28-82` | ~55 |
| `DeviceCard` | `components/DeviceCard.tsx:19-50` | **30** |
| `DeviceGrid` | `components/DeviceGrid.tsx:30-60` | **29** |
| `GeneralSettingsModal` | `components/Settings/GeneralSettingsModal.tsx:19-38` | 19 |
| `Sidebar` | `components/Sidebar.tsx:8-26` | 17 |
| `MovieManagerModal` | `components/MovieManager/movie-manager-modal.tsx:31-46` | 14 |
| `SidebarPortSection` | `components/Sidebar/sidebar-port-section.tsx:~8-27` | 14 |
| `ProjectorTab` | `components/Settings/tabs/ProjectorTab.tsx:9-23` | 13 |
| `IpadToolbar` | `components/IpadToolbar.tsx:8-20` | 11 |

`DeviceGrid` is a pure pass-through for `onColorChange/onToggleLock/onSaveHotkey/onRenameBox/unregisterDevice/onProbe/probingBoxId/hotkeys/isTestMode/isConnected/mode/t/language` and for 8 game-state fields (`roundStatus, winnerId, timers, boxColors, roundResult, moleBoxId, targetBoxId, hotBoxId`), then recomputes `assignedTeam`/`isBuzzTarget` per card (`DeviceGrid.tsx:~125-130`). `DeviceCard` has 3 mode-specific props (`moleBoxId`, `targetBoxId`, `hotBoxId`) that only matter to 3 modes.

#### UI-RF-015 — `t`/`language` drilled through 49 files (**Major**)
`t: TranslateFn` → 50 occurrences in 49 `.tsx` files; `language` in 19. `useI18n()` is called only in the two root apps (`OperatorApp.tsx:28`, `ProjectorApp.tsx:8`); everything else receives props. Consequences: (a) every prop interface carries 1–2 noise props, (b) `useSerialConnection(tProp?)` must re-implement a fallback translator (`:14-18`), (c) `t` identity changes on language switch, blocking future `memo`, (d) code needing text deep in the tree uses ref hacks (`RoundControlCenter.tsx` `tRef`).

#### UI-RF-016 — `teamManager` passed whole (**Major**)
`TeamManagerHook` (`hooks/useTeamManager.ts:21-~100`, ≈ 45 members; hook body has 51 `useState/useRef/useEffect/useCallback` calls) is passed as a single prop into `Sidebar`, `DeviceGrid`, `RoundControlCenter`, `TeamTurnBanner`, `QuickAssignmentToolbar`, `StageLeaderboardModal`, `TeamManagerModal`, and both trivia `admin-controls` (10 files). Any change to *any* team field (a score tick) re-renders all of them. `RoundControlCenter.tsx:~96-100` works around this with `teamManagerRef.current = teamManager` **during render**.
Also `OperatorApp.tsx:50-58` pushes `buttonBox.boxes` and `handleColorChange` *into* `useTeamManager` via `setConnectedBoxes`/`setOnBoxColorChange` in an effect — inverse data flow.

#### UI-RF-017 — Settings drilled (**Major**)
`OperatorApp.tsx:392-410` passes 10 projector props + 5 lighting props into `GeneralSettingsModal`, which re-types them (`:19-38`) and forwards to `ProjectorTab` (13 props), `LightingTab`, `AudioTab`. `AudioTab` imports `soundEngine` directly (already global) — inconsistent with the other two tabs.

#### UI-RF-018 — `ProjectorView` flat props (**Major**)
`ProjectorApp.tsx:80-90` spreads `{...gameState}`; `ProjectorView.tsx:28-82` lists ≈ 55 optional props (`simon*`, `ff*`, `mole*`, `elim*`, `colorMatch*`, `guessMovieState`, …), then `:84-135` re-destructures 40+ defaults, then hand-maps each subset to the right presenter (`:236-330`). Adding a mode = editing `GameStateSync` (`modes/types.ts:188-~235`), `ProjectorView` props, defaults, and the JSX ladder (4 edits).

### 2.4 React best practices

#### UI-RF-019 — `BroadcastChannel` churn (**Major**, TD-013)
`hooks/useProjectorSync.ts:121-156` (host effect) lists 12 deps including `boxes` and `gameState`; the effect body does `new BroadcastChannel(...)` + `channel.close()` on **every** change (timers tick at ≤ 10 Hz → up to 10 channel create/close cycles per second; `channel.onmessage` for `REQUEST_SYNC` is momentarily unset between cycles → a projector boot request can be lost). Fix: create the channel once, keep latest payload in a ref, post from a separate effect, throttle/diff.

#### UI-RF-020 — Render storms & zero memoisation (**Major**)
`OperatorApp` re-renders on every `gameState` change (≤ 10 Hz during timed rounds) and re-evaluates the 130-line JSX, giving new inline closures to `Sidebar` (`onOpenTeamManager={() => …}`, `:~337`), `GeneralSettingsModal`/`TeamManagerModal` (`onClose={() => …}`). `React.memo` count: **0**. `DeviceCard` (248 lines + 3 sub-files) renders N× per tick. `fullSyncedState` (`:201-223`) has 9 deps.

#### UI-RF-021 — Effect / derived-state smells (**Minor**)
- `RoundControlCenter.tsx:~96-100` writes refs during render (`teamManagerRef.current = teamManager; tRef.current = t`).
- `OperatorApp.tsx:50-58`, `68-73`: effects that only forward/copy state (`setConnectedBoxes(buttonBox.boxes)`; reset `isMasterPaused` when disconnected) — derive, or push into the owning hook.
- `OperatorApp.tsx:259-292` `handleModeChange` is a 35-line imperative orchestrator in a component; belongs in a `useModeSwitch` hook (also the place to land TD-010's "call `restoreStandby()` on mode switches").
- `DeviceGrid.tsx:~90`: `isGameActive` is lifted into `DeviceGrid` only to feed `ModeSelector` from `RoundControlCenter` via `onRoundActiveChange`.
- `OperatorApp.tsx:103-129` re-binds the global key listener whenever `isMasterPaused` changes; use `useEventCallback` + `[]`.
- Keys are stable (`key={box.id}`, `m.id`) — no finding.

#### UI-RF-022 — Oversized single-function units (**Major**, TD-011)
Under the 800-line hard ceiling but over the 600 soft warning, each a single function: `TeamManagerModal.tsx` 685 lines (9 `useState`), `picture-manager-modal.tsx` 682 (13), `movie-manager-modal.tsx` 682 (18), `hooks/useTeamManager.ts` 781, `hooks/useButtonBox.ts` 499 (41 hook calls), `modes/guessPicture/index.ts` 753, `modes/guessMovie/index.ts` 701, `components/modes/{guessPicture,guessMovie}/admin-controls.tsx` 425/412. **`hooks/useI18n.ts` is 1 318 lines** — exempt as a dictionary (rule §1) but the rule says "prefer splitting dictionaries per namespace when they grow"; the hook logic itself is ~50 lines at `:1271-1318`. Mode hooks `modes/*/index.ts` total 3 574 lines.

#### UI-RF-023 — Code-splitting gaps (**Minor**)
Positive: `App.tsx:3-4` lazy-loads `ProjectorApp`/`OperatorApp`; settings/team modals are lazy. Gaps: all 11 `admin-controls` are statically imported in `RoundControlCenter.tsx:7-17` and all presenters in `ProjectorView.tsx:21-31` (each pulls in its mode hook; GuessMovie pulls `data/defaultMovies.ts`, 1 303 lines). Verify with a bundle analyzer whether the projector chunk contains operator-only code (see §6).

#### UI-RF-024 — No Error Boundary; swallowed errors (**Major**)
0 `ErrorBoundary`/`componentDidCatch`. A throw in any presenter blanks the **projector (spectator) screen** during a live game; a throw in a mode hook blanks the whole operator UI. 108 `.catch(console.error)` / `.catch(() => {})` + 159 `console.*` mean hardware command failures are invisible to the operator (no toast surface). `Suspense` fallbacks are `null` for modals and a blank `div` for apps (`App.tsx:11`).

#### UI-RF-025 — Accessibility (**Major**, TD-013, `ipados-hig.md`)
- Only 7 `aria-*`/`role=` occurrences across all `.tsx`; 38 files use `onClick`.
- Switch components (`ui/switch.tsx`, `ui/input/switch.tsx`): verify/add `role="switch"` + `aria-checked`; `ModeSelector` mode cards lack `aria-pressed`; collapse button lacks `aria-expanded`.
- Hover-only actions in picture/movie grids (TD-013).
- `ui/dialog.tsx:46`, `ui/sheet.tsx:67`: `<span className="sr-only">Close</span>` is not translated.
- Icon-only buttons in `IpadToolbar.tsx` rely on `Tooltip` — not reachable on touch; need `aria-label={t(...)}`.
- No live region for operator-side feedback badges.

#### UI-RF-026 — Magic strings (**Minor**)
`MovieManager…:66` `useState<string>("movies")` + `value="movies"` (`:327,344`); `TeamManagerModal.tsx` `"session" | "templates"` cast; `DeviceCard.tsx:~90-141` `flashType` `"pressed" | "danger"`; `LightingTab.tsx:49,126,129` `paletteId === "off"` and `useButtonBox.ts:374` `setItem(…, "off")`; `selectedPaletteId = "VIBRANT_NEON"` default in `GeneralSettingsModal.tsx`; `Modal` variants (`"danger"|"warning"|"primary"`); storage keys (UI-RF-007); `"quest-hub-sync"` channel name and `"STATE_SYNC"`/`"REQUEST_SYNC"` in `useProjectorSync.ts`; Tauri event names `"button-event"`/`"serial-rx"` in `services/serialReceiver.ts:343,361`; the `?view=projector` literal in `App.tsx:8` and `main.tsx:6` (twice). `SettingsTabId`, `ProjectorZoomPreset`, `ConnectionMode`, `ExternalDisplayEvent` already exist in `types/enums.ts` — the pattern is established, just incomplete.

#### UI-RF-027 — i18n leaks (**Minor**)
`ui/display/modal.tsx:30-31` English default labels; `ui/dialog.tsx:46`, `ui/sheet.tsx:67` `Close`; `useSerialConnection(tProp?)` fallback translator exists only because `t` isn't globally accessible (resolved by an I18nContext). TD-013/GOT-011 track `gamePausedTitle`/`statusLocked` — re-verify in Phase 0 (`TranslateFn` is now strict, `useI18n.ts:1271-1272`, so the compiler would already reject them).

#### UI-RF-028 — Testability (**Major**, TD-015)
No `vitest`, `@testing-library/*`, `eslint` or `jsdom` in `host-app/package.json`; scripts = `dev/build/preview/tauri/tauri:build`; `build` = `tsc && vite build`. Pure units (mode FSM reducers, `getAssignmentMode`, i18n key parity, storage parse/validate, scoring) are tangled with React effects. TypeScript is `~7.0.2` with `strict`, `noUnusedLocals/Parameters`, `noFallthroughCasesInSwitch` — a good baseline; consider `noUncheckedIndexedAccess` only after Phase 5 (high churn).

---

## 3. Proposed Target Architecture

### 3.1 Component library (single source of truth)

```
components/ui/                    # presentational, no app imports, no i18n literals
  primitives/                     # shadcn-style (forwardRef, cn, cva)
    button.tsx  input.tsx  select.tsx  checkbox.tsx  switch.tsx  badge.tsx
    alert.tsx  card.tsx  tabs.tsx  tooltip.tsx  separator.tsx  dropdown-menu.tsx  sheet.tsx
  composite/
    dialog.tsx            # Radix wrapper (existing)
    modal-shell.tsx       # <ModalShell icon tone title description feedback tabs …>
    confirm-dialog.tsx    # was display/modal.tsx — labels REQUIRED props, no defaults
    settings-row.tsx      # <SettingsRow title description control>
    icon-tile.tsx         # tone: sky|amber|rose|emerald|… (cva)
    feedback-badge.tsx    # tone: success|error
    field.tsx             # label + error wrapper around input/select (replaces input/input.tsx label logic)
    segmented-control.tsx # (renamed segmented-button) — adopt wherever presets are used
    error-boundary.tsx  toast.tsx
  layout/ …               # bento-grid, grid, empty-state (unchanged)
  index.ts                # barrel — the ONLY import path: `@/components/ui`
```
Rules: one name = one file; no `foo.tsx` next to `foo/`; imports only via `@/components/ui`; `Switch` API = `checked` + `onCheckedChange` (Radix-compatible) with `role="switch"` + `aria-checked`.

### 3.2 Infrastructure hooks (`hooks/infra/`)

```ts
// storage — StorageKey is a real enum in types/enums.ts: StorageKey.ProjectorZoom = "quest_hub_projector_zoom", …
export function usePersistentState<T>(
  key: StorageKey,
  codec: { parse: (raw: string | null) => T; serialize: (v: T) => string | null }, // null => removeItem
  opts?: { sync?: boolean }                       // 'storage' event + BroadcastChannel cross-window
): [T, (next: T | ((p: T) => T)) => void];
// ready-made codecs: booleanCodec(defaultTrue), clampedNumberCodec(min,max,def), stringCodec, jsonCodec(validator)

// tauri/serial events with race-safe unlisten
export function useButtonEvent(handler: (p: ButtonEventPayload) => void): void;
export function useTauriEvent<T>(name: TauriEventName, handler: (p: T) => void): void;
//   internally: handler via useLatest(); effect([name]) with `let disposed=false; listen().then(u => disposed ? u() : (un = u))`

export function useLatest<T>(value: T): React.RefObject<T>;      // replaces ~240 mirror assignments
export function useEventCallback<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R;

export function useTransientMessage(ms = 3000): { message: Msg | null; show: (m: Msg) => void; clear: () => void }; // clears timer on unmount/retrigger
export function useDisclosure(initial = false): { isOpen: boolean; open(): void; close(): void; toggle(): void };
export function useAsyncAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>, opts?: { onError?: (e: unknown) => void }): { run: (...a: A) => Promise<R | undefined>; isPending: boolean; error: unknown };
//   default onError → ToastContext.error(t('…')) instead of console.error

export function usePlatform(): { isIos: boolean; isTauri: boolean };               // cached; replaces 2× isIosDevice + 2× invoke('is_ios')
export function useExternalDisplay(): { hasExternalDisplay: boolean };             // owns invoke + ExternalDisplayEvent + resize
export function useGlobalHotkeys(map: Record<string, (e: KeyboardEvent) => void>): void; // input-field guard built in
```
Mode-specific:
```ts
export function useModeBridge(args: { isRoundActive: boolean; sync: GameStateSync } & Pick<ModeAdminProps, 'onRoundActiveChange' | 'onGameStateChange'>): void;
//   the exact two effects currently copied into 11 admin-controls; dedupes with shallow-equal
```

### 3.3 Context layer (value shape, placement, re-render strategy)

Strategy to avoid storms: **split by change-frequency and split state from actions.** Each domain exposes (a) a *state* context and (b) an *actions* context whose value is created once (members wrapped in `useEventCallback` → identity-stable). Consumers use narrow selector hooks. For the one truly hot domain (live `gameState` at ≤ 10 Hz) use a tiny external store with `useSyncExternalStore` + `useGameState(selector)`; everything else uses plain Context + `useMemo`. No new dependency (stays within ADR-010 stack).

| Context | Provider placement | Value (state) | Value (actions) | Replaces prop(s) |
| :--- | :--- | :--- | :--- | :--- |
| `I18nContext` | `main.tsx` around `<App/>` (both windows) | `{ language, t }` (`t` memoised on `language`) | `setLanguage` | `t` ×50, `language` ×19, `useSerialConnection(tProp)`, `useI18n()` in the two apps |
| `SettingsContext` | `OperatorApp` / `ProjectorApp` root (projector read-only) | `{ projector: { zoom, title, bgImage, showHeader, showFooter }, isTestMode, selectedPaletteId, animationMode }` backed by `usePersistentState` | `setProjector(partial)`, `setTestMode`, `selectPalette`, `selectAnimation`, `turnOffAll` | `projectorZoom…ShowFooter` ×10 (+ 10 setters) in `OperatorApp`, `GeneralSettingsModal`, `ProjectorTab`; `isTestMode` in `IpadToolbar`/`DeviceGrid`; palette/animation ×5 |
| `ConnectionContext` | `OperatorApp` | `{ connectionMode, ports, bleDevices, selectedPort, isConnected, isConnecting, isScanning, lastPingTime, logs, showRawLogs }` | `toggleConnection, scanPorts, setConnectionMode, setSelectedPort, setShowRawLogs` | `Sidebar` 14 props, `SidebarPortSection` 14, `IpadToolbar.isConnected/isConnecting`, `Console` 4 |
| `DevicesContext` | `OperatorApp` (below Settings, above Teams) | `{ boxes, hotkeys, probingBoxId }` | `colorChange, toggleLock, saveHotkey, renameBox, unregister, resetAll, probe, clearPressed, emulateClick` | 12 props of `DeviceGrid`/`DeviceCard`; `boxes` in all mode controls |
| `TeamsContext` (+ `TeamsActionsContext`) | `OperatorApp` | `{ sessionTeams, boxAssignments, activeTeam, activeTeamTurnId, gameFormat, scoringMode, buzzToAssignTeamId, stageLeaderboard, rosterTemplates }` | stable action bag (`assignBoxToTeam`, `recordStageTurnResult`, …) | `teamManager` ×10; `assignedTeam`/`sessionTeams`/`onAssignTeam` on `DeviceCard`; selector hooks `useTeam(id)`, `useActiveTeam()`, `useBoxTeam(boxId)` |
| `GameSessionContext` | `OperatorApp` | store-backed `useGameState(selector)`; `{ mode, isMasterPaused, isRoundActive }` | `switchMode`, `togglePause`, `publish(partial)` (= today's `handleGameStateChange`) | `mode`, `isMasterPaused`, 8 game-state fields on `DeviceGrid` (6 on `DeviceCard`), `onGameStateChange` ×11, `onRoundActiveChange` ×11 |
| `ShellUiContext` | `OperatorApp` | `{ isSidebarOpen, openModal: ModalId \| null }` | `toggleSidebar, openModal(ModalId.Teams \| Settings \| Leaderboard), closeModal` | `onOpenTeamManager`, `onOpenGeneralSettings`, `isOpen/onClose` of 3 modals, `onToggleSidebar` |
| `ToastContext` | `main.tsx` | queue | `toast.success/error/info(msgKey)` | `feedback`/`setTimeout` ×5, silent `.catch(console.error)` |
| `ProjectorStateContext` | `ProjectorApp` | `ProjectorSnapshot` (typed, grouped per mode) | — | ~55 `ProjectorView` props |

Memoisation rules: (1) value objects built in `useMemo` keyed on exact fields; (2) actions bag built once with `useEventCallback` members; (3) consumers never read the whole object — export narrow hooks; (4) `DeviceCard` wrapped in `React.memo`, receives only `boxId` (+ `ordinal`), pulling its slice via `useBox(boxId)`, `useBoxTeam(boxId)`, `useGameState(s => s.timers?.[boxId])`.
Provider nesting: `I18n → Toast → Settings → Connection → Devices → Teams → GameSession → ShellUi`. `Devices` and `Teams` currently depend on each other (`setConnectedBoxes`, `setOnBoxColorChange`, UI-RF-016) — break the cycle by having `Teams` read `useBoxes()` (one-way) and `Devices.colorChange` call `Teams.syncColor` through a `useEventCallback`/small emitter.

> `useProjectorBroadcaster` consumes Settings + Connection + Devices + GameSession (+ I18n, Teams) and builds the payload with one `useMemo` — no 22-field object.

### 3.4 Mode registry (kills the if-ladders)

```ts
// modes/registry.ts — the only place a new mode is wired
export interface ModeDefinition<S extends object = object> {
  id: OperatingMode;
  meta: ModeMetadata;                                  // existing MODE_METADATA_CONFIG entry (+ accent border/glow → UI-RF-006)
  Admin: React.LazyExoticComponent<React.ComponentType<ModeAdminProps>>;
  Presenter: React.LazyExoticComponent<React.ComponentType<S>>;
  selectProjectorSlice: (snap: ProjectorSnapshot) => S;  // replaces 55 flat props
}
export const MODE_REGISTRY: Record<OperatingMode, ModeDefinition>;
```
`RoundControlCenter` becomes `const { Admin } = MODE_REGISTRY[mode]; <Suspense><Admin/></Suspense>`; `ProjectorView` becomes `<Presenter {...selectProjectorSlice(snapshot)} />`. `GameStateSync` is regrouped:
```ts
interface GameStateSync { v: 2; common: {roundStatus?, winnerId?, timers?, boxColors?, roundResult?};
  simon?: {...}; fastestFinger?: {...}; whackMole?: {...}; elimination?: {...}; colorMatch?: {...};
  guessMovie?: GuessMovieSyncState; guessPicture?: GuessPictureSyncState; }
```
(Wire-format change on `BroadcastChannel` + WebKit bridge: both ends ship in the same bundle, so safe, but the iOS bridge forwards `JSON.stringify(payload)` — see risks.)

### 3.5 Target `OperatorApp`

```tsx
export default function OperatorApp() {
  return (
    <AppProviders>                       {/* Settings, Connection, Devices, Teams, GameSession, ShellUi */}
      <OperatorShell />                  {/* ≈ 60 lines: <IpadToolbar/> <Sidebar/> <DeviceGrid/> <ModalHost/> <Console/> */}
    </AppProviders>
  );
}
```
Side-effect-only hooks move out of the component: `useMacroGate()`, `useMasterPause()`, `useGlobalHotkeys(...)`, `useProjectorBroadcaster()`, `useModeSwitch()`.

---

## 4. Ordered Phased Task List

Conventions: every task keeps `cd host-app && npm run build` green and is independently mergeable; **no behaviour change** unless stated; each phase ends with a Test-Mode smoke. Size: S ≤ ½ day, M ≈ 1 day, L ≈ 2–3 days. Risk: L/M/H.

### Phase 0 — Safety net & guardrails (prerequisite, parallelisable)

**UI-T-001 · Bootstrap Vitest + RTL (TD-015 slice)** — Size M · Risk L · Deps: none
- Files: `host-app/package.json`, `host-app/vite.config.ts` (`test` block, `jsdom`, alias `@`), new `host-app/src/test/setup.ts`, `host-app/tests/…`.
- Steps: add `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `@vitest/coverage-v8`; scripts `test`, `test:watch`; mock `@tauri-apps/api/{core,event}`; first tests: `useI18n` key parity (`ru` keys ⊇/= `en` keys, no empty values), `getAssignmentMode` table, `getBilingualText`.
- Accept: `npm test` green; `npm run build` unchanged; parity test fails if a key is added to only one dictionary.

**UI-T-002 · ESLint + `react-hooks` + `jsx-a11y` (warn-only first)** — Size S · Risk L · Deps: none
- Files: `host-app/eslint.config.js`, `package.json` (`lint` script).
- Steps: `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`; `exhaustive-deps: warn`; `no-restricted-syntax` for `localStorage.` outside `lib/storage` and for string literals matching `quest_hub_`; `no-restricted-imports` for `**/components/ui/*/*` (after T-010). Do **not** fix everything — record baseline counts in the PR description.
- Accept: `npm run lint` runs; baseline recorded; `build` untouched.

**UI-T-003 · Error boundaries + toast surface** — Size M · Risk L · Deps: none (T-062 consumes toast)
- Files: new `components/ui/composite/error-boundary.tsx`, `toast.tsx` (+ `ToastContext`), `App.tsx`, `components/ProjectorView.tsx` (wrap presenter), `RoundControlCenter.tsx` (wrap mode admin).
- Steps: class `ErrorBoundary` with `fallback`, `onError` → `console.error` + toast; boundaries at (1) root `App`, (2) projector presenter region (fallback keeps header/footer, never blank), (3) per-mode admin panel with a "reset mode" button. Add i18n keys (`errorGeneric`, `errorRetry`) in both `en` and `ru`.
- Accept: throwing in a presenter does not blank projector chrome; unit test renders the boundary with a throwing child.

**UI-T-004 · Enums & constants registry** — Size S · Risk L · Deps: none
- Files: `types/enums.ts`, `lib/constants.ts` (new), `lib/appView.ts` (new).
- Steps: add `StorageKey`, `ModalId`, `ManagerTabId` (movies/lists), `TeamManagerTabId` (session/templates), `DeviceFlashType`, `ConfirmVariant`, `SyncMessageType` (`STATE_SYNC`, `REQUEST_SYNC`), `SYNC_CHANNEL_NAME`, `TauriEventName` (`button-event`, `serial-rx`), `PALETTE_OFF_ID`, `DEFAULT_PALETTE_ID`, `AppView`; `isProjectorView()` used by `App.tsx` and `main.tsx`. Replace literals mechanically (lists in UI-RF-026/007). Values equal today's strings.
- Accept: `grep -rn '"quest_hub_' host-app/src | grep -v enums.ts` → 0; build green.

### Phase 1 — Component library consolidation (UI-RF-001/002/003/004/027)

**UI-T-010 · Collapse primitive tree to one path per primitive** — Size L · Risk M · Deps: T-002 (lint guard optional)
- Files: all of `components/ui/**`; every importer (~40 files, mechanical).
- Steps: (1) canonical `Switch` = `checked/onCheckedChange` + `role="switch"`; migrate `simon/admin-controls.tsx:7` and `TeamTurnBanner.tsx:5`; delete `ui/input/switch.tsx`. (2) canonical `Input` = `ui/input.tsx` style; move label/error to new `Field` wrapper; delete `ui/input/input.tsx`. (3) delete 1-line `ui/button/button.tsx`; update imports to `@/components/ui`. (4) reconcile `Alert`/`AlertBanner`, `Badge`/`StatusBadge`, `Card`/`GlassCard` (keep the generic one; domain variants become thin wrappers). (5) remove file/folder name collisions (§3.1 layout). (6) make `components/ui/index.ts` complete; add lint guard.
- Accept: no two files export the same component name (`Switch`, `Input`, `Button`, `Card` → 1 hit each); all feature imports use `@/components/ui`; before/after screenshots of Settings → Projector tab, Simon controls, TeamTurnBanner unchanged.

**UI-T-011 · Adopt `Select`, `Checkbox`, `SegmentedControl`, `Field`** — Size M · Risk M · Deps: T-010
- Files: the 8 files holding the 14 raw `<select>` (UI-RF-002), `ProjectorTab.tsx` (zoom presets), `LightingTab.tsx`, `AudioTab.tsx`, `TeamManagerModal.tsx`, `sidebar-header.tsx`, `elimination|pressAll/admin-controls.tsx`.
- Steps: `Select` gets `options`, `aria-label`, `min-h-11`; replace each raw element; presets → `SegmentedControl` with enum values.
- Accept: `grep -rn "<select\|<button\|<input" components --include='*.tsx' | grep -v components/ui/` → 0 (exceptions annotated `// raw-ok: reason`); targets ≥ 44 px on iPad (spot-check).

**UI-T-012 · `ConfirmDialog`, `ModalShell`, `SettingsRow`, `IconTile`, `FeedbackBadge`, `useTransientMessage`** — Size L · Risk M · Deps: T-010, T-020/T-022 (hook may be introduced here first)
- Files: new composite components; refactor `ModeSelector.tsx:262`, `GeneralSettingsModal.tsx`, `TeamManagerModal.tsx`, `movie-manager-modal.tsx`, `picture-manager-modal.tsx`, `StageLeaderboardModal.tsx`, `Settings/tabs/*`, `Sidebar.tsx` (2 row buttons → `SidebarActionButton`).
- Steps: rename `display/modal.tsx` → `composite/confirm-dialog.tsx`, **required** `confirmLabel/cancelLabel` (callers pass `t(...)`); `ModalShell` props `{open,onClose,icon,tone,title,description,feedback,size,tabs?,children}` encapsulating header + className + translated close label; replace the 5 shells; `SettingsRow` for tab rows; `FeedbackBadge` + `useTransientMessage` replace the 5 timer copies.
- Accept: each of the 5 dialogs shrinks by ≥ 25 lines of shell markup; `grep -rn "setTimeout(() => setFeedback" components` → 0; `sr-only` "Close" takes a translated label.

### Phase 2 — Infrastructure hooks (UI-RF-007…012, 021, 026) — parallel to Phase 1 after T-004

**UI-T-020 · `usePersistentState` + codecs; migrate settings** — Size M · Risk M · Deps: T-004, T-001
- Files: new `hooks/infra/usePersistentState.ts`, `lib/storage.ts`, tests; migrate `OperatorApp.tsx:29-37,135-185`, `ProjectorApp.tsx:12-37`, `useSerialConnection.ts:25,75`, `useI18n.ts:1279-1303`, `useButtonBox.ts:32-50,305,330,374,381`.
- Steps: codecs with validation (`clampedNumberCodec(1,3,2)` replaces the duplicated zoom clamp); try/catch around storage; cross-window `storage` event opt-in; keep **identical key strings and value formats** (`"true"/"false"`, plain floats) so existing users' settings survive.
- Accept: round-trip unit tests per codec; seeded legacy values load unchanged; `OperatorApp.tsx` loses ≈ 55 lines.

**UI-T-021 · `useLatest`, `useEventCallback`, `useButtonEvent`, `useTauriEvent`; migrate modes** — Size L · Risk M · Deps: T-001
- Files: new hooks; then migrate **one mode per PR (2–3 small ones together)**: `hotPotato` → `firstWin` → `pressAll` → `colorMatch` → `elimination` → `fastestFinger` → `simon` → `whackMole` → `guessMovie` → `guessPicture`; plus `useButtonBox.ts:143`.
- Steps: race-safe `unlisten` (`disposed` flag); `useLatest` for mirror refs; keep behaviour 1:1 (TD-010 fixes in separate commits).
- Accept: per-mode Test-Mode smoke unchanged; `grep -c "Ref.current = " modes/*/index.ts` drops ≥ 70 %; no `let unlisten` left; under StrictMode a mocked `listen` shows exactly one live subscription.

**UI-T-022 · `usePlatform`, `useExternalDisplay`, `useGlobalHotkeys`, `useDisclosure`, `useAsyncAction`, `useTransientMessage`** — Size M · Risk L · Deps: T-021
- Files: `useSerialConnection.ts`, `Sidebar/sidebar-port-section.tsx` (becomes presentational; ping age via `useNow(1000)`), `OperatorApp.tsx:103-129`, modal flags in `DeviceGrid`/`ModeSelector`/admin-controls.
- Accept: a single `isIosDevice`; `SidebarPortSection` contains no `invoke`/`addEventListener`; hotkey effect has `[]` deps.

**UI-T-023 · Split `useProjectorSync` into `useProjectorBroadcaster` + `useProjectorReceiver`** — Size M · Risk M · Deps: T-004
- Files: `hooks/useProjectorSync.ts` → `hooks/projector/{useProjectorBroadcaster,useProjectorReceiver,syncChannel}.ts`; `OperatorApp.tsx:225-248`; `ProjectorApp.tsx:52-77`.
- Steps: one long-lived `BroadcastChannel` per hook (UI-RF-019); payload in a ref, `postMessage` from an effect keyed on a memoised snapshot, throttled ≤ 10 Hz; `REQUEST_SYNC` handler registered once; receiver reduces a single `STATE_SYNC` snapshot with `useReducer` (no 11 setters); keep WebKit bridge calls; TD-013 "strip base64 `sets` from ticks" only if agreed.
- Accept: DevTools shows 1 channel instance over a 60 s game; a projector window opened mid-round gets state within 1 tick; old `useProjectorSync` export removed.

### Phase 3 — Contexts & prop-drilling removal (UI-RF-013…018, 020, 021)

Each step ships on its own: providers are added first; components migrate incrementally while still accepting optional props (deprecate, then delete).

**UI-T-030 · `I18nProvider` + `useT()`** — Size M · Risk L · Deps: T-020
- Files: `hooks/useI18n.ts` (keep `useI18n` as thin context consumer), new `contexts/I18nContext.tsx`, `main.tsx`, `ProjectorApp.tsx`, `OperatorApp.tsx`, then **codemod** removing `t`/`language` props from 49/19 files (leaf-first batches).
- Accept: `grep -rn "t: TranslateFn" components | wc -l` → 0; `useSerialConnection` takes no `tProp`; switching language in the operator window still updates the projector; build green after each batch.

**UI-T-031 · `SettingsContext`** — Size M · Risk L · Deps: T-020, T-030
- Files: new `contexts/SettingsContext.tsx`; `OperatorApp.tsx`, `Settings/GeneralSettingsModal.tsx`, `tabs/*`, `ProjectorView`/`ProjectorApp`.
- Accept: `GeneralSettingsModal` props ≤ 2; tabs read from context; `OperatorApp` declares no `projector*` state.

**UI-T-032 · `ConnectionContext`, `DevicesContext`; memoised `DeviceCard`** — Size L · Risk M · Deps: T-022
- Files: `contexts/ConnectionContext.tsx`, `contexts/DevicesContext.tsx` wrapping `useSerialConnection`, `useButtonBox`; `Sidebar.tsx`, `SidebarPortSection`, `IpadToolbar`, `Console`, `DeviceGrid`, `DeviceCard`, `DeviceCard/*`.
- Steps: `DeviceCard` → `memo`, props `{ boxId, ordinal }`; hooks `useBox(id)`, `useBoxHotkey(id)`. `Sidebar` 17 → 0, `SidebarPortSection` 14 → 0, `IpadToolbar` 11 → ≤ 2, `DeviceGrid` 29 → ≤ 3, `DeviceCard` 30 → 2.
- Accept: React Profiler: pressing one box re-renders only that `DeviceCard`; timer ticks re-render only cards whose timer changed.

**UI-T-033 · `TeamsContext` (+ actions) and break the Devices↔Teams cycle** — Size L · Risk H · Deps: T-032, T-020
- Files: `hooks/useTeamManager.ts` (kept as implementation; wrapped), `contexts/TeamsContext.tsx`; consumers `Sidebar`, `DeviceGrid`, `RoundControlCenter`, `TeamTurnBanner`, `QuickAssignmentToolbar`, `StageLeaderboardModal`, `TeamManagerModal`, both trivia admin-controls; remove the `setConnectedBoxes`/`setOnBoxColorChange` effect (`OperatorApp.tsx:50-58`).
- Accept: `grep -rn "teamManager" components` → 0; a score change does not re-render `DeviceCard`s of unaffected teams; `TeamManagerHook` surface unchanged so TD-010's scoring fix can land independently.

**UI-T-034 · `GameSessionContext` (external store) + `ShellUiContext` + `useModeSwitch`/`useMasterPause`/`useMacroGate`** — Size L · Risk H · Deps: T-033
- Files: `contexts/GameSessionContext.tsx` (store: `getSnapshot/subscribe`, `useGameState(selector, eq?)`), `contexts/ShellUiContext.tsx`, `hooks/session/{useModeSwitch,useMasterPause,useMacroGate}.ts`, `OperatorApp.tsx` → ≤ 120 lines, `ModeSelector`, `RoundControlCenter`, `DeviceGrid`.
- Steps: move `handleModeChange` (`OperatorApp.tsx:259-292`) into `useModeSwitch` unchanged; `onRoundActiveChange` becomes `setRoundActive` on the store; `ModalHost` lazily renders `TeamManagerModal`/`GeneralSettingsModal`/`StageLeaderboardModal` from `ShellUi.openModal`.
- Accept: `OperatorApp.tsx` ≤ 120 lines, `useState` count ≤ 2; ≤ 10 Hz timer ticks do not re-render `Sidebar`, `IpadToolbar`, `Console` (Profiler evidence attached).

### Phase 4 — Mode registry & projector snapshot (UI-RF-005/006/018/023)

**UI-T-040 · `useModeBridge` + shared mode UI kit** — Size M · Risk L · Deps: T-034
- Files: new `components/modes/shared/{mode-header.tsx,round-actions.tsx,use-mode-bridge.ts}`; all 11 `admin-controls.tsx`.
- Steps: replace the effect pairs with `useModeBridge`; `ModeHeader({icon, titleKey, tone})`; `RoundActions({status, onStart, onReset, disabled})` where the Idle/Active/Finished trio is identical. Trivial modes first (`simple`, `firstWin`, `pressAll`, `hotPotato`).
- Accept: each migrated file ≥ 20 % shorter; exactly one `useModeBridge`, no raw effect pairs; `components/modes/shared/` non-empty.

**UI-T-041 · `MODE_REGISTRY` with lazy Admin/Presenter; fold `MODE_ACCENT_STYLES` into `modes/config.ts`** — Size M · Risk M · Deps: T-040
- Files: new `modes/registry.ts`; `RoundControlCenter.tsx` (324 → ≈ 120; turn-recording logic extracted to `hooks/session/useStageTurnRecorder.ts`), `ModeSelector.tsx`, `modes/config.ts`.
- Accept: adding a mode touches `OperatingMode`, `modes/config.ts`, `modes/registry.ts`, 2 component files — no JSX ladder; bundle analysis shows per-mode chunks; the projector chunk does not contain operator-only admin code.

**UI-T-042 · Grouped `GameStateSync` + `ProjectorSnapshot` + presenter slices** — Size L · Risk H · Deps: T-023, T-041
- Files: `modes/types.ts` (`GameStateSync`), `ProjectorView.tsx` (338 → ≈ 120), `ProjectorApp.tsx`, 11 presenters, `modes/*/index.ts` emit sites.
- Steps: namespace per mode (§3.4); add `v: 2` so a stale projector window ignores incompatible payloads instead of crashing; `ProjectorView` becomes thin layout (`ProjectorHeader`, canvas, footer) + `<Presenter/>`.
- Accept: `ProjectorView` props ≤ 6; projector smoke across all 11 modes in Test Mode; iOS external-display bridge verified on device (release checklist).

### Phase 5 — Size & cohesion (UI-RF-022)

**UI-T-050 · Split the three manager modals** — Size L · Risk M · Deps: T-012
- Files: `TeamManager/TeamManagerModal.tsx` (685) → `TeamManager/{index.tsx, SessionTab.tsx, TemplatesTab.tsx, TeamForm.tsx, TeamRow.tsx, useTeamForm.ts}`; `MovieManager/` and `PictureManager/` likewise; replace 9/13/18 independent `useState` form fields with `useReducer`/form hooks.
- Accept: every resulting file ≤ 300 lines; no behaviour change (CRUD walk-through + import/export JSON); barrel keeps existing imports valid.

**UI-T-051 · Split `useI18n.ts` dictionaries** — Size S · Risk L · Deps: T-001 (parity test)
- Files: `hooks/useI18n.ts` → `i18n/{index.ts, en/{common,settings,teams,modes,projector,trivia}.ts, ru/…}`; keep `hooks/useI18n.ts` re-exporting.
- Accept: parity test green; `TranslationKey` unchanged; each file < 400 lines.

**UI-T-052 · Decompose `useTeamManager` / `useButtonBox`** — Size L · Risk H · Deps: T-033, T-020
- Files: `hooks/useTeamManager.ts` (781) → `hooks/teams/{useRosterTemplates,useSessionTeams,useBoxAssignments,useTurnQueue,useStageScoring}.ts` + composing hook; `useButtonBox.ts` (499) → `hooks/devices/{useDeviceRegistry,useHotkeys,useStandbyLighting,useProbe}.ts`. Coordinate with TD-010 (scoring wiring).
- Accept: exported `TeamManagerHook` shape unchanged; each file ≤ 300 lines; reducers pure and unit-tested (assignment, turn queue, Grand Prix `100/60/30/10`).

**UI-T-053 · Trivia admin split** — Size M · Risk M · Deps: T-040, T-050
- Files: `components/modes/guessMovie/admin-controls.tsx` (412) and `guessPicture/admin-controls.tsx` (425) → `{Setup,RoundPanel,TeamPanel}.tsx`; extract shared `TriviaTeamLockoutPanel` (near-twins).
- Accept: files ≤ 300 lines; shared panel used by both.

### Phase 6 — Performance, a11y & polish (UI-RF-020/024/025)

**UI-T-060 · Memoisation pass** — Size S · Risk L · Deps: T-032..034
- `React.memo` on presenter roots, `TeamRow`; remove ref-during-render in `RoundControlCenter.tsx`. Verify with Profiler; no `useMemo` without a measured reason.

**UI-T-061 · a11y pass (iPadOS HIG)** — Size M · Risk L · Deps: T-010, T-011, T-030
- Files: `ui/switch`, `IpadToolbar.tsx`, `ModeSelector.tsx`, hover-only actions in `PictureManager`/`MovieManager` (ties to TD-013), `ui/dialog|sheet`.
- Steps: `role="switch"`/`aria-checked`; `aria-pressed` on mode cards; `aria-expanded` on collapse; `aria-label={t(...)}` on icon buttons; touch-reachable alternatives for hover actions; `jsx-a11y` → error on touched files; `role="status"` on the toast host.
- Accept: `jsx-a11y` warnings are 0 on touched files; VoiceOver spot-check on iPad (ux-reviewer).

**UI-T-062 · Error-handling policy** — Size M · Risk L · Deps: T-003, T-022
- Replace the user-visible `.catch(console.error|() => {})` call sites in `components/**`/`hooks/**` (serial/BLE command, import/export, image upload) with `useAsyncAction` (toast + log); keep silent catches only where annotated `// best-effort: reason`.
- Accept: bare `.catch(() => {})` in `components/**`, `hooks/**` ≤ 10, each annotated.

**UI-T-063 · Tighten TS (opt-in, last)** — Size S · Risk M · Deps: Phase 5
- Add `noUncheckedIndexedAccess`; fix `Record<number, …>` lookups. Abort if > 150 errors.

---

## 5. Sequencing & Parallelisation

```mermaid
flowchart LR
  P0["Phase 0: tests, lint, boundaries, enums"] --> P1["Phase 1: ui library"]
  P0 --> P2["Phase 2: infra hooks"]
  P2 --> P3["Phase 3: contexts"]
  P1 --> P3
  P3 --> P4["Phase 4: mode registry + snapshot"]
  P3 --> P5["Phase 5: size and cohesion"]
  P4 --> P6["Phase 6: perf, a11y, errors"]
  P5 --> P6
```

- **Parallel streams:** *Stream A* = Phase 1 (T-010→012) · *Stream B* = Phase 2 (T-020→023). They touch disjoint files except `ProjectorTab.tsx` and `OperatorApp.tsx` (merge conflicts expected — land T-020 first, rebase Stream A). `useTransientMessage` is needed by T-012; ship it in T-022 first or inline it in T-012 and move later.
- **Hot-file warning:** `components/App/OperatorApp.tsx` is touched by T-020, T-022, T-023, T-030…T-034. Serialise those PRs (merge order = ID order); keep each PR ≤ 400 changed lines excluding codemod batches.
- **Codemods:** T-030 (remove `t`/`language` props) and T-010 (imports) are mechanical: one commit per directory.
- **Do not combine with correctness work:** TD-010 (impure `setState` updaters), TD-005 (4× zoom), TD-013 (payload size, touch targets) are *behavioural*. Schedule them either **before** T-021 or **after** Phase 5; do not mix into refactor PRs. Exception: T-023 intentionally fixes UI-RF-019 (channel churn), since the receiver/broadcaster split cannot sensibly preserve the bug.
- **Releases:** cut a release candidate (`/release-ipad`) after Phase 3 and after Phase 4 (both change state wiring and the iOS external-display bridge).
- **Agents:** `frontend-developer` executes all tasks; `native-developer` is only consulted for T-023/T-042 if the WebKit `projectorSync` payload is versioned (Swift currently forwards the string opaquely — likely no change).

---

## 6. Verification Plan (for `qa-analyst`)

**Automated (every phase):**
1. `cd host-app && npm run build` green; from Phase 0 also `npm test` and `npm run lint` (no new warnings vs baseline).
2. `cd host-app/src-tauri && cargo check` (no Rust change expected — sanity only).
3. Bundle check after T-041/T-042 (local analyzer, not committed): projector entry chunk must not include `defaultMovies.ts` or operator-only hooks; per-mode chunks exist.
4. Unit suites (from T-001): i18n parity; codec round-trips; `useButtonEvent` single subscription under StrictMode; `useTransientMessage` clears on unmount; `usePersistentState` reads legacy values; team reducers (assignment, turn queue, Grand Prix `100/60/30/10`, trivia `3/2/1`).

**Manual / Playwright against Vite `:1420` with Test Mode mock boxes** (run after Phases 1, 3, 4, 5):

| Flow | Check |
| :--- | :--- |
| Connect/disconnect (mock), language EN↔RU | Sidebar, toolbar, console update; projector window follows language |
| Settings modal: Projector (zoom presets, title, bg upload, header/footer switches), Lighting (palette incl. "off", animation), Audio | Values persist after reload; projector reflects changes live; single zoom scaling (no 4×, TD-005) |
| All 11 modes: start → press mock boxes → finish → reset | Admin controls, projector presenter, LED restore on mode switch (confirm dialog when a round is active; labels localised) |
| Teams: create/edit/delete, templates, buzz-to-assign, shared-rotation banner, leaderboard modal | Scores/assignments persist; only affected cards re-render (Profiler) |
| Movie/Picture manager: add/edit/delete, import/export JSON, custom lists | Parity with pre-refactor behaviour |
| Master pause (Space/Esc), Cmd/Ctrl+B sidebar, shortcuts while typing in inputs | Shortcuts ignored inside inputs |
| Open projector mid-round | State arrives within ≤ 1 s (REQUEST_SYNC path) |
| Forced render error in a presenter (dev flag) | Projector shows boundary fallback; operator unaffected |

**Perf evidence (T-032, T-034, T-060):** React Profiler commit counts for a 30 s FastestFinger round with 6 mock boxes before vs after, attached to PRs.
**iPad/iOS (gate after Phase 3 & 4):** build via `/release-ipad`; verify BLE connect, external-display projector bridge (`projectorSync`/`requestProjectorSync`), 44 pt targets (ux-reviewer pass → `docs/ux-reviews/`).

---

## 7. Out of Scope / Risks

**Out of scope:** Rust/Swift/firmware changes; new features; visual redesign; adding a state library (Zustand/Redux) — the plan uses Context + one `useSyncExternalStore` store; routing libraries; Russian doc translation (Close step only); the behavioural fixes of TD-005/006/007/008/009/010/012 (referenced only for ordering).

| Risk | Mitigation |
| :--- | :--- |
| Context re-render storms recreate the original problem (one fat context) | Split state/actions; external store for `gameState`; Profiler acceptance criteria in T-032/T-034 |
| `GameStateSync` wire-format change breaks a stale projector window / iOS external-display WKWebView | Version field `v`, ignore unknown versions; same-bundle deployment; verify on device |
| localStorage key/format drift loses user data (rosters, palettes, custom packs) | `StorageKey` values = existing strings; legacy-value unit tests (T-020) |
| Mode-hook refactor (T-021) silently changes timing | One mode per PR; manual round in Test Mode; TD-010 fixes in separate commits |
| Hot-file merge conflicts in `OperatorApp.tsx` | Strict PR ordering (§5) |
| Primitive consolidation (T-010) changes pixels (two `Input` styles differ: `bg-muted/30` vs `bg-zinc-950`) | Pick canonical style per ADR-010 / `ui-design-guidelines.md`; screenshot comparison on Settings/Teams/Movie modals |
| ESLint introduction yields hundreds of warnings | Warn-only baseline (T-002); enforce only on touched files |
| Very new toolchain (`typescript ~7.0.2`, Vite 8, React 19.3) — plugin compatibility for `eslint-plugin-react-hooks`, `vitest` | Pin versions after a spike in T-001/T-002 |

**Existing TDs referenced:** TD-005 (zoom), TD-009 (iOS threading/reconnect), TD-010 (impure updaters; `ProjectorApp` split — done), TD-011 (oversize; see stale note), TD-013 (strict `TranslateFn` — done; touch targets, payload size — open), TD-015 (tests). **Proposed new TD entries** (to be added to `docs/technical-debt.md` by the owner at Close, not by this review): `TD-016` UI primitive duplication & context layer (UI-RF-001…018), `TD-017` error boundaries & swallowed errors (UI-RF-024), `TD-018` a11y baseline (UI-RF-025).

---

## 8. Stale memory / documentation notes

- `docs/memory-bank/active-context.md` and `TD-011` still describe `GeneralSettingsModal.tsx` as 819 lines and `soundEngine.ts` as 1 018 lines; measured today: `components/Settings/GeneralSettingsModal.tsx` = **182** (split into `Settings/tabs/*`), `services/soundEngine.ts` = **356** (packs under `services/sound/packs/`). TD-011 can be narrowed to `firmware-receiver/src/main.cpp` + the three 680+-line modals + `useI18n.ts`/`useTeamManager.ts`.
- `GOT-014` cites `host-app/src/App.tsx:45-102,163-175,286-302` — `App.tsx` is now 17 lines; the split lives in `components/App/{OperatorApp,ProjectorApp}.tsx` (TD-010 split item done; TD-005 still depends on `ProjectorApp.tsx:39-50` + `index.css`).
- `GOT-011` (`t: (key: any) => string`) is partially stale: `TranslateFn` is now `(key: TranslationKey) => string` (`hooks/useI18n.ts:1272`) and `grep` finds 0 `any` in `host-app/src`.
- `xx-design-system.md` should be re-checked against §3.1 after T-010 (two parallel primitive trees exist today).

## Memory Notes

- **New terms (propose for glossary):** `ModalShell`, `ConfirmDialog` (rename of `ui/display/modal.tsx` `Modal`), `SettingsRow`, `IconTile`, `usePersistentState`, `useLatest`/`useEventCallback`, `useButtonEvent`, `useModeBridge`, `MODE_REGISTRY` / `ModeDefinition`, `ProjectorSnapshot`, `StorageKey` enum.
- **Decisions to confirm with the user before implementation (each needs a new ADR):** (1) Context + one `useSyncExternalStore` store instead of adding Zustand; (2) canonical `Switch` API = `checked/onCheckedChange`, canonical `Input` visual = `ui/input.tsx` style; (3) versioned, per-mode-namespaced `GameStateSync` (`v: 2`) over BroadcastChannel/WebKit bridge; (4) lazy mode registry with `Admin`/`Presenter` (extends ADR-011).
- **Gotchas found:** (a) `components/ui/` has file/folder name collisions (`input.tsx` + `input/`, `button.tsx` + `button/`, `card.tsx` + `card/`, `switch.tsx` + `input/switch.tsx`) — `@/components/ui/input` resolves to the file; (b) `hooks/useProjectorSync.ts:121-156` recreates a `BroadcastChannel` on every state change, briefly dropping `REQUEST_SYNC` handling; (c) the async `serialReceiver.onButtonEvent(...).then(u => unlisten = u)` pattern in 10 mode hooks can leak a listener if unmounted before resolution (StrictMode double-mount); (d) `RoundControlCenter.tsx` writes refs during render (`teamManagerRef.current = …`).
- **Code map changes:** none (review only). Proposed: `components/ui/{primitives,composite,layout}`, `contexts/`, `hooks/infra/`, `hooks/session/`, `hooks/projector/`, `modes/registry.ts`, `components/modes/shared/`.
- **Stale memory:** `active-context.md` / `TD-011` (`GeneralSettingsModal` 819 → 182 lines, `soundEngine` 1 018 → 356), `GOT-011` (`TranslateFn` now strict, 0 `any`), `GOT-014` (`App.tsx` line refs obsolete; file is 17 lines), `xx-design-system.md` (verify primitive layout).
- **Proposed technical-debt entries:** `TD-016` (UI primitives + context layer), `TD-017` (error boundaries / swallowed errors), `TD-018` (a11y baseline) — for the task owner to add at Close.

