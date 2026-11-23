# Design System & UI Primitives — Implementation Memory

**Rules:** [UI & Design Guidelines](../../../.agents/rules/ui-design-guidelines.md) · [iPadOS HIG](../../../.agents/rules/ipados-hig.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · **Status:** implemented

## 1. Summary
Dark-mode-locked Zinc + Frosted Glass design system built on **Tailwind CSS v4** (`@import "tailwindcss"` + `@theme inline`), **shadcn/ui** (`Radix UI` + `class-variance-authority` + `lucide-react`), and domain-specific game show UI wrappers under `host-app/src/components/ui/`. Consolidated in Phase 1 (`UI-T-010`..`UI-T-012`) into three flat layers — `primitives/` (14), `composite/` (21), and `layout/` (3) — all re-exported via `host-app/src/components/ui/index.ts`, with `ConfirmDialog` (`ConfirmVariant.Danger`) guarding destructive actions in `TeamManager`, `PictureManager`, and `MovieManager`, and `ColorSwatchPicker` (`color-swatch-picker.tsx`) providing modal `44×44` swatch picking + native custom color input in `TeamForm` and `TeamRow`. Phase 6 (`UI-T-061`, `UX-001`–`UX-009` — all `APPROVED` in [2026-11-13-ui-refactoring-ux-audit.md](../../ux-reviews/2026-11-13-ui-refactoring-ux-audit.md)) hardened `min-h-11 min-w-11` hit areas on `Switch`, semantic `<button type="button">` on `BentoItem`, safe-area insets on `SheetContent` and `ToastViewport`, `role="alert"` / `aria-live="assertive"` + focus ring on `ToastViewport`, `@media (prefers-reduced-motion: reduce)` CSS utility disabling, secondary contrast (`text-zinc-400`/`text-zinc-300`), inline form `flex-wrap` + `min-h-11` + `aria-label` ergonomics, `ModeHeader` `min-h-11` height uniformity, mobile margins (`w-[calc(100%-2rem)] rounded-2xl`) on `DialogContent`, `useOptionalT()` localized `"close"` fallbacks, and `"error"`-level `jsx-a11y` lint rules on hardened primitives/components.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Theme & CSS tokens | `host-app/src/index.css`, `host-app/components.json`, `host-app/src/lib/utils.ts` | `@theme inline` token bridge, forced dark zinc palette (`#09090b` / `#0d0d11`), `.glass`, `.custom-scrollbar`, `.projector-view` scaling rules, `@media (prefers-reduced-motion: reduce)` utility overrides (`UX-005`), `cn()` (`clsx` + `tailwind-merge`) |
| Dead stylesheet (deleted) | `host-app/src/index.css` (active) | Legacy Vite template `App.css` removed; modern Tailwind tokens live in `index.css` |
| Barrel & Radix/base primitives (`primitives/`) | `host-app/src/components/ui/index.ts`, `host-app/src/components/ui/primitives/{alert,badge,button,card,checkbox,dialog,dropdown-menu,input,select,separator,sheet,switch,tabs,tooltip}.tsx` | 14 base primitives (`Button`, `Card`, `Dialog`/`DialogContent`, `Sheet`/`SheetContent`, `Input`, `Select`, `Checkbox`, `Switch`, `Tabs`, `DropdownMenu`, etc.) re-exported through `ui/index.ts`; `no-restricted-imports` (`warn`) in `host-app/eslint.config.js` enforces barrel imports |
| Composite game-show & resilience widgets (`composite/`) | `host-app/src/components/ui/composite/{alert-banner,color-picker,color-swatch-picker,confirm-dialog,console-viewer,error-boundary,feedback-badge,field,glass-card,icon-tile,keybinding-input,modal-shell,monospace-readout,progress,scoreboard,segmented-control,settings-row,sidebar-action-button,status-badge,stepper,toast}.tsx`, `host-app/src/contexts/ToastContext.tsx` | 21 composite components (`ColorSwatchPicker` modal Radix `DropdownMenu` with `min-h-11` trigger, 4-col `44×44` swatch grid, in-use/luminance contrast markers, and persistently mounted `sr-only` `<input type="color">` outside the portal; `ConfirmDialog` requiring `confirmLabel`/`cancelLabel`, `ModalShell`, `SegmentedControl`, `SidebarActionButton`, `GlassCard`, `Stepper`, `KeybindingInput`, `ConsoleViewer`, `ErrorBoundary`, `ToastViewport` with safe-area bottom/right insets, error `role="alert"`/`aria-live="assertive"`, and dismiss `focus-visible:ring-2`) + `ToastProvider`/`useToast` |
| Layout primitives (`layout/`) | `host-app/src/components/ui/layout/{bento-grid,empty-state,grid}.tsx` | `BentoGrid` (`BentoGridProps = React.HTMLAttributes<HTMLDivElement>`) / `BentoItem`, `EmptyState`, `Grid` |
| Mode accent consumers | `host-app/src/components/ModeSelector.tsx`, `host-app/src/components/RoundControlCenter.tsx`, `host-app/src/components/ProjectorView/projector-header.tsx` | Per-`OperatingMode` icon, badge, border, and glow color maps |
| Tests | `host-app/src/test/errorBoundary.test.tsx`, `host-app/src/test/uiComposites.test.tsx`, `host-app/src/test/teamColorPicker.test.tsx` | Vitest + RTL tests for `ErrorBoundary`, `ConfirmDialog`, `ModalShell`, `SegmentedControl`, `FeedbackBadge`, `SettingsRow`, and `ColorSwatchPicker` (grid swatches, in-use label, custom `<input type="color">`, `TeamManagerModal` flows) |

## 3. Key Flows & Token Architecture

### 3.1. Tailwind v4 Dark Zinc & Glass Token System (`host-app/src/index.css`)
1. `@theme inline` maps semantic Tailwind utilities (`bg-background`, `bg-card`, `bg-popover`, `border-border`, `text-muted-foreground`) to CSS custom properties.
2. Selector `.dark, :root[class~="dark"], [data-theme="dark"], body` locks the app into dark mode regardless of OS light-mode preference: `--background: #09090b` (`zinc-950`), `--card: #0d0d11`, `--popover: #121216`, `--secondary: #27272a` (`zinc-800`), `--border: rgba(255, 255, 255, 0.1)`.
3. `.glass` applies `background: rgba(24, 24, 27, 0.6); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.08)`, complemented by `GlassCard` (`bg-zinc-900/60 backdrop-blur-md`).

### 3.2. Complete 11-Mode Accent Palette Map
| `OperatingMode` | Mode | Accent Tokens (`ModeSelector` / `RoundControlCenter` / `ProjectorHeader`) |
| :--- | :--- | :--- |
| `0` (`Simple`) | Classic Controller | `zinc-400` / `bg-zinc-500/20` / `border-zinc-500/30` |
| `1` (`FirstWin`) | Buzzer Duel | `amber-400` / `bg-amber-500/20` / `border-amber-500/50` |
| `2` (`PressAll`) | Co-op Sync | `emerald-400` / `bg-emerald-500/20` / `border-emerald-500/50` |
| `3` (`ColorMatch`) | Color Reflex | `purple-400` / `bg-purple-500/20` / `border-purple-500/50` |
| `4` (`Simon`) | Simon Says | `blue-400` / `bg-blue-500/20` / `border-blue-500/50` |
| `5` (`HotPotato`) | Hot Potato | `red-400` / `bg-red-500/20` / `border-red-500/50` |
| `6` (`FastestFinger`) | Reaction Sprint | `sky-400` / `bg-sky-500/20` / `border-sky-500/50` |
| `7` (`WhackMole`) | Whack-a-Mole | `lime-400` / `bg-lime-500/20` / `border-lime-500/50` |
| `8` (`Elimination`) | Musical Chairs | `orange-400` / `bg-orange-500/20` / `border-orange-500/50` |
| `9` (`GuessMovie`) | Guess the Movie | `rose-400` / `bg-rose-500/20` / `border-rose-500/50` |
| `10` (`GuessPicture`) | Guess the Picture | `cyan-400` / `bg-cyan-500/20` / `border-cyan-500/50` |

## 4. Invariants & Design Rules
- **Corner radii hierarchy:** Major containers/modals/cards use `rounded-2xl` (`16px`), controls/buttons/inputs use `rounded-xl` (`12px`), and status pills/kbd tags/avatars use `rounded-full`.
- **Tactile micro-interactions, reduced motion & 44pt iPad touch targets:** `buttonVariants` in `host-app/src/components/ui/primitives/button.tsx` applies `hover:scale-[1.02] active:scale-[0.98]` on actionable variants and enforces `min-h-11` (`44px`) on `default`, `sm`, `md`, and `icon` (`min-h-12` on `lg`, `min-h-9` only on explicit `xs`). `Switch` (`host-app/src/components/ui/primitives/switch.tsx`) wraps its `h-6 w-11` track in a `min-h-11 min-w-11` hit area; `Select`, `Input`, `Checkbox`, `SegmentedControl` (`size="md"`), `ColorSwatchPicker` (`min-h-11` trigger + `min-h-11 min-w-11` `44×44` swatches in `host-app/src/components/ui/composite/color-swatch-picker.tsx`), `DialogContent`/`SheetContent` close buttons, `ModalShell` tabs, `Stepper` buttons, `KeybindingInput` buttons, `SidebarActionButton`, `ModeHeader` (`host-app/src/components/modes/shared/mode-header.tsx`), `TeamForm`/`TeamRow` inputs (`h-11`), and `SessionTab` preset input also enforce `min-h-11`. `BentoItem` (`host-app/src/components/ui/layout/bento-grid.tsx`) renders `<button type="button">` when `onClick` or `as="button"` is passed. `host-app/src/index.css` disables `.animate-pulse`, `.animate-ping`, `.animate-spin`, and `.animate-bounce` under `@media (prefers-reduced-motion: reduce)` (`UX-005`).
- **Barrel import & a11y lint discipline:** Consumers outside `host-app/src/components/ui/**` must import UI components from `@/components/ui` (`host-app/src/components/ui/index.ts`), enforced by ESLint `no-restricted-imports` (`warn`) in `host-app/eslint.config.js`. Hardened primitives/components (`IpadToolbar.tsx`, `ModeSelector.tsx`, `PictureManager/**`, `MovieManager/**`, `switch.tsx`, `dialog.tsx`, `sheet.tsx`, `toast.tsx`, `bento-grid.tsx`) enforce `jsx-a11y` recommended rules at `"error"` severity.
- **Localization-safe primitive props & destructive guards:** `DialogContent` (`host-app/src/components/ui/primitives/dialog.tsx`, `w-[calc(100%-2rem)] rounded-2xl`) and `SheetContent` (`host-app/src/components/ui/primitives/sheet.tsx`, `env(safe-area-inset-*)`) resolve `closeLabel || t?.("close") || "Close"` via `useOptionalT()` (`host-app/src/contexts/I18nContext.tsx`). `ConfirmDialog` (`ConfirmVariant.Danger`, requiring `confirmLabel` and `cancelLabel`) guards destructive delete/score-reset actions in `TeamManager`, `PictureManager`, and `MovieManager`.
- **Typography split:** `font-sans` (`Inter` / system UI) for labels and headers; `font-mono` (`JetBrains Mono` / `SF Mono` / `Fira Code`) strictly for timers, millisecond deltas, MACs, scores, hotkeys, and serial logs (`MonospaceReadout`).

## 5. Decisions
- **Three-tier `components/ui/` structure (`primitives/` · `composite/` · `layout/`):** Standard Radix/shadcn primitives live in `host-app/src/components/ui/primitives/`, domain/composite widgets live in `host-app/src/components/ui/composite/`, and layout grids live in `host-app/src/components/ui/layout/`, all re-exported through `host-app/src/components/ui/index.ts` (`ADR-015`).

## 6. Gotchas & Conformance Gaps
- **Rule doc & `Stepper` missing newer mode accents:** `.agents/rules/ui-design-guidelines.md` §1 only lists Modes 0–8 (missing `rose` for `GuessMovie` and `cyan` for `GuessPicture`), and `StepperProps.variant` in `host-app/src/components/ui/composite/stepper.tsx` (`"sky" | "amber" | "green" | "pink" | "violet" | "orange" | "yellow" | "emerald" | "red" | "rose"`) lacks `"cyan"`, `"purple"`, and `"blue"`.
- **11-item Bento grid orphans:** `BentoGrid` (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6`) renders 11 mode cards (prime number), leaving trailing empty grid cells across multi-column breakpoints despite `.agents/rules/ui-design-guidelines.md` §5.
- **UX audit resolved (`UX-001`–`UX-009`):** [2026-11-13-ui-refactoring-ux-audit.md](../../ux-reviews/2026-11-13-ui-refactoring-ux-audit.md) is **APPROVED** (`TD-016`–`TD-020` marked **Resolved** in [docs/technical-debt.md](../../technical-debt.md)): `UX-005` reduced-motion CSS in `index.css`, `UX-006` projector/presenter secondary contrast & `w-full`, `UX-007` inline form wrapping/`aria-label`/`min-h-11` in `SetsTab`/`MovieForm`/`SessionTab`, `UX-008` `ToastViewport` error `role="alert"` + safe-area insets + dismiss focus ring, and `UX-009` unused `cols` prop removed from `BentoGridProps`.
- **Residual domain-level default labels:** `console-viewer.tsx` (`title = "LIVE SERIAL CONSOLE"`, `verboseLabel = "Verbose Logs"`) retains optional English prop defaults when callers omit them.

## 7. Extension Points
- **Extend `Stepper` & rule docs for all 11 modes:** Add `"cyan"`, `"purple"`, `"blue"` variants to `Stepper` (`host-app/src/components/ui/composite/stepper.tsx`) and document Modes 9–10 in `.agents/rules/ui-design-guidelines.md`.

_Last curated: 2026-11-21 (ColorSwatchPicker composite widget added; 21 composite components)_
