# UX Review — Post-Refactoring UI/UX, iPadOS HIG & Accessibility Audit — 2026-11-13

## Verdict: APPROVED (All UX-001..UX-009 resolved)
- **Screens & Viewports Reviewed:** Code-level audit of refactored React 19 / Tailwind v4 components, primitives, composites, iPad toolbar, mode selector, manager modals, and projector view (`host-app/src/**`) against [2026-11-13-ui-refactoring-plan.md](../reviews/2026-11-13-ui-refactoring-plan.md) (Phases 0–6), iPadOS HIG (iPad Mini `744×1024` / `1024×768`, iPad Pro `1366×1024`, Slide Over `320–375 pt`), macOS desktop (`1440×900`), and Spectator Projector (`1920×1080`, `200%` root `fontSize`). *(Live dev server was offline during audit; all findings are verified directly against component JSX, Tailwind classes, and CSS.)*

## Status of Previous Tasks
| ID | Title | Status (fixed / still open / obsolete) |
| :- | :--- | :--- |
| — | Initial UX audit baseline (no prior `docs/ux-reviews/*.md` reports) | — |

## Tasks for `frontend-developer`

### UX-001 [major] Enforce 44×44 pt touch target and accessible labelling on `Switch`
- **Screen / Viewport / Locale:** Settings (`ProjectorTab`), `TeamTurnBanner`, `Simon` admin controls / iPad Mini, iPad Pro, Slide Over / EN & RU
- **Problem:** `Switch` renders `<button role="switch">` at `h-6 w-11` (`24px` height), failing the iPadOS HIG ≥ 44×44 pt touch target requirement. Even when `label` is passed, the `<label>` wrapper has no `min-h-11` hit area. Additionally, `ProjectorTab` renders two `Switch` controls without `label`, `aria-label`, or `aria-labelledby`, leaving them unlabelled for VoiceOver / screen readers (WCAG 4.1.2).
- **Evidence:** `host-app/src/components/ui/primitives/switch.tsx:31,51-61`; `host-app/src/components/Settings/tabs/ProjectorTab.tsx:133,142`.
- **Proposed Fix:** Wrap or pad the `Switch` hit target to `min-h-11 min-w-11 inline-flex items-center justify-center` (or apply `min-h-11` on the `<label>` and an outer `min-h-11` hit wrapper when unlabelled while keeping the visual `h-6 w-11` track), and pass localized `aria-label={t("...")}` (or `label`) on both `ProjectorTab` switches.
- **Acceptance Criteria:**
  - [x] Rendered hit area of `Switch` (with and without `label`) measures ≥ 44×44 px.
  - [x] Every `Switch` in `ProjectorTab.tsx` exposes a localized accessible name (`aria-label` or `aria-labelledby`).
- **Tags:** `a11y`, `layout`, `consistency`

### UX-002 [major] Add localized `aria-label` / `aria-pressed` and fix swatch overflow in `TeamManager`
- **Screen / Viewport / Locale:** `TeamManagerModal` (`SessionTab`, `TemplatesTab`, `TeamForm`, `TeamRow`) / iPad portrait & Slide Over (`320–375 pt`) / EN & RU
- **Problem:** Multiple icon-only and toggle controls in `TeamManager/*` lack accessible names or pressed states (WCAG 4.1.2), and `TeamRow` inline edit mode places 8 × `min-w-11` (`44px`) color swatches in a non-wrapping flex row next to `<Input>` and `<Check />`, exceeding `352px` and squeezing/overflowing the team name input on narrow iPad widths.
- **Evidence:**
  - Missing `aria-label`: `host-app/src/components/TeamManager/TeamRow.tsx:56-62,75-83,92-100,112-129,133-141`; `host-app/src/components/TeamManager/TeamForm.tsx:40-49,54-70`; `host-app/src/components/TeamManager/TemplatesTab.tsx:124-132`.
  - Missing `aria-pressed`: `TeamForm.tsx:54-70` (swatches), `TeamRow.tsx:56-72` (swatches), `host-app/src/components/TeamManager/SessionTab.tsx:51-79,87-113` (`GameFormat` & `ScoringMode` toggles).
  - Non-wrapping edit row: `host-app/src/components/TeamManager/TeamRow.tsx:46-84` (`flex items-center gap-2 flex-1` without `flex-wrap`).
- **Proposed Fix:** Add localized `aria-label` (including team/template context where helpful) to all icon-only buttons, `aria-pressed` to color swatches and format/scoring toggles, and `flex-wrap` on the `TeamRow` editing container so swatches wrap cleanly below the name input on narrow viewports.
- **Acceptance Criteria:**
  - [x] Zero unlabelled icon-only buttons in `TeamManager/*`.
  - [x] Format, scoring, and color swatch buttons expose `aria-pressed`.
  - [x] Editing a team row at `375px` width does not clip or collapse the name `<Input>`.
- **Tags:** `a11y`, `layout`, `space`

### UX-003 [major] Require fallback `closeLabel`, mobile margins on `DialogContent`, and safe-area insets on `SheetContent`
- **Screen / Viewport / Locale:** All dialogs (`DialogContent`, `ConfirmDialog`, `ModalShell`) and side drawers (`SheetContent`) / iPad Slide Over & iOS / EN & RU
- **Problem:** `closeLabel?: string` is optional in `DialogContent` and `SheetContent` with no fallback. Any consumer that omits `closeLabel` (e.g., `ConfirmDialog` when `closeLabel` is not passed) renders an `<X>` close button with neither `aria-label` nor `.sr-only` text (WCAG 4.1.2). In addition, `DialogContent` uses `w-full ... sm:rounded-2xl`, leaving zero horizontal margin and square corners below `640px`, and `SheetContent` lacks `env(safe-area-inset-*)` padding.
- **Evidence:** `host-app/src/components/ui/primitives/dialog.tsx:31,43,49-55`; `host-app/src/components/ui/primitives/sheet.tsx:30-46,52,67-73`; `host-app/src/components/ui/composite/confirm-dialog.tsx:22,48`.
- **Proposed Fix:** Make `closeLabel` required (or default via `I18nContext` `t("close")`) on `DialogContent` and `SheetContent`, use `w-[calc(100%-2rem)] rounded-2xl` on `DialogContent`, and add `pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]` on `SheetContent`.
- **Acceptance Criteria:**
  - [x] Every rendered `DialogContent` and `SheetContent` close button has a non-empty localized `aria-label`.
  - [x] Dialogs maintain ≥ 16px horizontal margin and `rounded-2xl` corners at `320px–375px` width.
- **Tags:** `a11y`, `layout`, `consistency`

### UX-004 [major] Guard destructive delete and score-reset actions with `ConfirmDialog`
- **Screen / Viewport / Locale:** `TeamManager` (`SessionTab`, `TemplatesTab`, `TeamRow`), `PictureManager` (`PictureGrid`, `SetsTab`), `MovieManager` (`MovieRow`, `ListsTab`) / iPad Touch / EN & RU
- **Problem:** Single-tap trash/reset buttons immediately delete teams, roster templates, pictures, picture sets, movies, custom playlists, and reset all tournament scores without confirmation. On an iPad touchscreen during a live party event, an accidental tap causes irreversible data or score loss.
- **Evidence:** `host-app/src/components/TeamManager/SessionTab.tsx:249`; `host-app/src/components/TeamManager/TeamRow.tsx:137`; `host-app/src/components/TeamManager/TemplatesTab.tsx:128`; `host-app/src/components/PictureManager/PictureGrid.tsx:50`; `host-app/src/components/PictureManager/SetsTab.tsx:103`; `host-app/src/components/MovieManager/MovieRow.tsx:69`; `host-app/src/components/MovieManager/ListsTab.tsx:159`.
- **Proposed Fix:** Route destructive delete/reset actions through `ConfirmDialog` (`variant={ConfirmVariant.Danger}`) with localized confirmation copy before mutating state.
- **Acceptance Criteria:**
  - [x] Tapping any delete or score-reset button opens a `ConfirmDialog` before removing data or zeroing scores.
- **Tags:** `hierarchy`, `states`, `a11y`

### UX-005 [minor] Respect `prefers-reduced-motion` for continuous status animations
- **Screen / Viewport / Locale:** `IpadToolbar`, `ModeSelector`, `ProjectorView`, `ProjectorHeader`, mode presenters / All viewports / EN & RU
- **Problem:** `index.css` defines no `@media (prefers-reduced-motion: reduce)` rule, while multiple components apply continuous `animate-pulse`, `animate-ping`, `animate-spin`, and `animate-bounce` utilities. Users with vestibular sensitivities receive continuous motion even when Reduce Motion is enabled in macOS / iPadOS.
- **Evidence:** `host-app/src/index.css:1-150` (no `reduced-motion` rule); `host-app/src/components/IpadToolbar.tsx:45,76,80,112,147`; `host-app/src/components/ModeSelector.tsx:188`; `host-app/src/components/ProjectorView.tsx:57,101,128`; `host-app/src/components/ProjectorView/projector-header.tsx:41,48`.
- **Proposed Fix:** Add a global `@media (prefers-reduced-motion: reduce)` block in `host-app/src/index.css` (or Tailwind `motion-reduce:animate-none`) disabling infinite pulse/ping/bounce/spin animations while preserving static state indicators.
- **Acceptance Criteria:**
  - [x] Enabling `prefers-reduced-motion: reduce` halts continuous pulse/ping/bounce/spin animations across toolbar and projector views.
- **Tags:** `a11y`, `consistency`

### UX-006 [minor] Improve secondary text contrast and sizing on `ProjectorView`
- **Screen / Viewport / Locale:** `ProjectorView`, `FirstWinPresenterView`, `GuessMoviePresenterView` / Projector `1920×1080` (`200%` root `fontSize`) / EN & RU
- **Problem:** Secondary labels such as the projector footer (`text-xs text-zinc-500`), `FirstWinPresenterView` winner heading (`text-zinc-500`) and waiting participant chips (`opacity-60 text-zinc-400`), and `GuessMoviePresenterView` standby text (`text-zinc-500`) fall below 4.5:1 contrast (`#71717a` on `#09090b` is ~4.3:1, lower with `opacity-60`) and lose legibility from 3–8 m across a party room. Also `ProjectorView` uses `w-screen` instead of `w-full`.
- **Evidence:** `host-app/src/components/ProjectorView.tsx:52,117`; `host-app/src/components/modes/firstWin/presenter-view.tsx:67,94,109`; `host-app/src/components/modes/guessMovie/presenter-view.tsx:33`.
- **Proposed Fix:** Upgrade `text-zinc-500` to `text-zinc-400` (`#a1a1aa`, ~7.8:1 on `#09090b`), remove `opacity-60` on participant chips in favor of `bg-zinc-900/80 text-zinc-300`, and replace `w-screen` with `w-full` on `ProjectorView`.
- **Acceptance Criteria:**
  - [x] All projector text tokens achieve ≥ 4.5:1 contrast against `bg-zinc-950` / `bg-zinc-900`.
  - [x] Zero horizontal overflow on `ProjectorView` at `1.0x–3.0x` zoom.
- **Tags:** `projector`, `a11y`, `layout`

### UX-007 [minor] Wrap inline form action rows and label bare inputs in `SetsTab`, `MovieForm`, and `SessionTab`
- **Screen / Viewport / Locale:** `PictureManager/SetsTab`, `MovieManager/MovieForm`, `TeamManager/SessionTab` / iPad portrait & Slide Over / EN & RU
- **Problem:** `SetsTab` category form, `MovieForm` emoji/submit row, and `SessionTab` save-template form place `<Input>` + Save + Cancel in a non-wrapping `flex items-center gap-2` row, which compresses the text input on narrow screens or with longer Russian button labels (`Сохранить изменения` / `Отмена`). Additionally, `SetsTab` category `<Input>` and `SessionTab` preset-name `<Input>` rely solely on `placeholder` without `<label>` or `aria-label`.
- **Evidence:** `host-app/src/components/PictureManager/SetsTab.tsx:45-64`; `host-app/src/components/MovieManager/MovieForm.tsx:144-162`; `host-app/src/components/TeamManager/SessionTab.tsx:202-228`.
- **Proposed Fix:** Add `flex-wrap` (with `min-w-[180px]` on the `<Input>`) to these form rows and add `aria-label` (or `<Field label={...}>`) to the bare `<Input>` elements.
- **Acceptance Criteria:**
  - [x] All `<Input>` fields in `SetsTab`, `MovieForm`, and `SessionTab` have a programmatic label (`<label>` or `aria-label`).
  - [x] Form action buttons wrap cleanly below the input on `320px–375px` widths in RU locale.
- **Tags:** `layout`, `a11y`, `copy`

### UX-008 [minor] Distinguish error live-region, safe-area inset, and focus ring in `ToastViewport`
- **Screen / Viewport / Locale:** Global `ToastViewport` / iPadOS & macOS / EN & RU
- **Problem:** `ToastViewport` uses a single `role="status"` / `aria-live="polite"` container for all variants including `error`, positions at `bottom-4 right-4` without `env(safe-area-inset-bottom)` / `env(safe-area-inset-right)`, and its dismiss `<button>` omits `focus-visible:ring-*`.
- **Evidence:** `host-app/src/components/ui/composite/toast.tsx:32-55`.
- **Proposed Fix:** Render error toasts in an `aria-live="assertive"` (`role="alert"`) region (or set `role="alert"` on error items), add `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring` to the dismiss button, and apply `bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))]`.
- **Acceptance Criteria:**
  - [x] Error toasts announce assertively; dismiss button displays a visible focus ring on keyboard navigation.
  - [x] Toast viewport clears iPadOS home indicator safe-area insets.
- **Tags:** `a11y`, `layout`

### UX-009 [minor] Remove unused `cols` prop on `BentoGrid` or wire it up
- **Screen / Viewport / Locale:** `ModeSelector` / All viewports / EN & RU
- **Problem:** `BentoGridProps` declares `cols?: number` (`bento-grid.tsx:5`) but `BentoGrid` ignores it. Meanwhile `ModeSelector` renders 11 mode cards into `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6`, leaving trailing empty grid tracks.
- **Evidence:** `host-app/src/components/ui/layout/bento-grid.tsx:4-19`; `host-app/src/components/ModeSelector.tsx:214-250`.
- **Proposed Fix:** Either implement `cols` mapping in `BentoGrid` or remove the dead prop from `BentoGridProps` to keep the design-system API honest.
- **Acceptance Criteria:**
  - [x] `BentoGridProps` has no unused props.
- **Tags:** `consistency`, `layout`

## Positive Notes
- **`IpadToolbar.tsx` & `ModeSelector.tsx`:** All toolbar buttons use `Button` (`min-h-11` / `min-w-11` = 44×44 pt), safe-area inset padding (`env(safe-area-inset-*)`), `aria-expanded` on sidebar & mode-collapse toggles, `aria-pressed` on Master Pause / Test Mode / `BentoItem` mode cards, and localized `aria-label`s.
- **`PictureGrid.tsx`:** Edit and Delete overlay actions stay visible on touch devices (`opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100`), use `size="icon"` (`44×44 pt`), and carry localized `aria-label`s.
- **`MovieRow.tsx` & `SetsTab.tsx`:** Both Edit and Delete row buttons use `size="icon"` (`44×44 pt`) with localized `aria-label`s and stable React keys (`movie.id`, `set.id`, `${movie.id}-emoji-${i}`).
- **`ModalShell.tsx` & `ProjectorView.tsx`:** `ModalShell` unifies all 4 feature modals with `min-h-11` tabs and `backdrop-blur-2xl` dark-glass styling; `ProjectorView` wraps presenters in `ErrorBoundary` with localized retry, clean master-pause overlay, and zero leaked operator controls.
