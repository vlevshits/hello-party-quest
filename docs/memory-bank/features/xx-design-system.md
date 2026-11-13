# Design System & UI Primitives — Implementation Memory

**Rules:** [UI & Design Guidelines](../../../.agents/rules/ui-design-guidelines.md) · [iPadOS HIG](../../../.agents/rules/ipados-hig.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · **Status:** partial

## 1. Summary
Dark-mode-locked Zinc + Frosted Glass design system built on **Tailwind CSS v4** (`@import "tailwindcss"` + `@theme inline`), **shadcn/ui** (`Radix UI` + `class-variance-authority` + `lucide-react`), and domain-specific game show UI wrappers under `host-app/src/components/ui/`. Provides tactile micro-interaction scaling, 11 per-mode neon accent tokens, Bento grid selectors, monospace telemetry readouts, and high-visibility projector typography. Marked `partial` due to coexisting duplicate UI primitives (`ui/switch.tsx` vs `ui/input/switch.tsx`, `ui/input.tsx` vs `ui/input/input.tsx`), standard button heights (`36px`/`32px`) below the `44×44 pt` iPadOS touch target minimum, unlocalized `aria-label`/`sr-only` strings in primitives, and doc drift in `.agents/rules/ui-design-guidelines.md` (which lists 9 mode accents instead of 11).

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Theme & CSS tokens | `host-app/src/index.css`, `host-app/components.json`, `host-app/src/lib/utils.ts` | `@theme inline` token bridge, forced dark zinc palette (`#09090b` / `#0d0d11`), `.glass`, `.custom-scrollbar`, `.projector-view` scaling rules, `cn()` (`clsx` + `tailwind-merge`) |
| Dead stylesheet (deleted) | `host-app/src/index.css` (active) | Legacy Vite template `App.css` removed; modern Tailwind tokens live in `index.css` |
| Barrel & core shadcn primitives | `host-app/src/components/ui/index.ts`, `button.tsx`, `card.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `input.tsx`, `badge.tsx`, `tabs.tsx`, `sheet.tsx`, `tooltip.tsx`, `separator.tsx`, `alert.tsx`, `switch.tsx` | Radix-backed base primitives (`switch.tsx` is not re-exported in `ui/index.ts`) |
| Composite resilience & feedback | `host-app/src/components/ui/composite/error-boundary.tsx`, `host-app/src/components/ui/composite/toast.tsx`, `host-app/src/contexts/ToastContext.tsx` | `ErrorBoundary` (re-exported via `ui/index.ts`), `ToastViewport`, `ToastProvider`, `useToast` |
| Grouped button & card wrappers | `host-app/src/components/ui/button/button.tsx`, `button/segmented-button.tsx`, `button/stepper.tsx`, `card/glass-card.tsx` | `SegmentedButton<T>`, numeric `Stepper` (6 accent variants), `GlassCard` (`default`/`active`/`danger`/`success`/`warning`) |
| Grouped display primitives | `host-app/src/components/ui/display/alert-banner.tsx`, `display/console-viewer.tsx`, `display/modal.tsx`, `display/monospace-readout.tsx`, `display/progress.tsx`, `display/scoreboard.tsx`, `display/status-badge.tsx` | `AlertBanner`, `ConsoleViewer`, custom `Modal`, `MonospaceReadout`, `Progress`, `Scoreboard`, `StatusBadge` |
| Grouped input & layout primitives | `host-app/src/components/ui/input/checkbox.tsx`, `input/color-picker.tsx`, `input/input.tsx`, `input/keybinding-input.tsx`, `input/select.tsx`, `input/switch.tsx`, `layout/bento-grid.tsx`, `layout/empty-state.tsx`, `layout/grid.tsx` | Labeled form controls, `ColorPicker`, `KeybindingInput`, `BentoGrid` / `BentoCard`, `EmptyState`, `Grid` |
| Mode accent consumers | `host-app/src/components/ModeSelector.tsx`, `host-app/src/components/RoundControlCenter.tsx`, `host-app/src/components/ProjectorView/projector-header.tsx` | Per-`OperatingMode` icon, badge, border, and glow color maps |
| Tests | `host-app/src/test/errorBoundary.test.tsx` | Vitest + RTL test for `ErrorBoundary` fallback, `onError`, and retry reset |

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
- **Tactile micro-interactions:** `buttonVariants` in `host-app/src/components/ui/button.tsx` applies `hover:scale-[1.02] active:scale-[0.98]` on actionable variants (`default`, `primary`, `secondary`, `outline`, `destructive`, `danger`) and `active:scale-95` on `ghost` / `icon`.
- **Typography split:** `font-sans` (`Inter` / system UI) for labels and headers; `font-mono` (`JetBrains Mono` / `SF Mono` / `Fira Code`) strictly for timers, millisecond deltas, MACs, scores, hotkeys, and serial logs (`MonospaceReadout`).

## 5. Decisions
- **Two-tier `components/ui/` structure:** Standard Radix/shadcn primitives live at the top of `host-app/src/components/ui/` (re-exported via `ui/index.ts`), while higher-level game-show widgets (`GlassCard`, `SegmentedButton`, `Stepper`, `Scoreboard`, `BentoGrid`, `KeybindingInput`) live in categorized subfolders (`button/`, `card/`, `display/`, `input/`, `layout/`) so domain screens compose concise props without repeating Tailwind glass/glow boilerplate.

## 6. Gotchas & Conformance Gaps
- **Touch targets below `44×44 pt` (`ipados-hig.md` §2):** `Button` sizes in `host-app/src/components/ui/button.tsx` define `default` as `h-9` (`36px`), `sm` as `h-8` (`32px`), `xs` as `h-6` (`24px`), and `icon` as `h-8 w-8` (`32px`); only `size="lg"` (`h-11` = `44px`) meets Apple's 44pt minimum. Inline controls like `TeamManagerModal` color swatches (`w-5 h-5`) and score +/- buttons (`h-6 w-6`) also fall below 44pt (see [`gotchas.md`](../gotchas.md)).
- **Duplicate primitives with incompatible prop APIs:**
  - `components/ui/switch.tsx` expects `checked` + `onCheckedChange` (`GeneralSettingsModal`), whereas `components/ui/input/switch.tsx` expects `checked` + `onChange` + `label` (`TeamTurnBanner`).
  - `components/ui/input.tsx` (shadcn bare `<input>`) coexists with `components/ui/input/input.tsx` (labeled wrapper with `leftIcon`/`error`), and `components/ui/dialog.tsx` (Radix `Dialog`) coexists with `components/ui/display/modal.tsx` (custom fixed overlay without Radix focus trap).
- **Rule doc & `Stepper` missing newer mode accents:** `.agents/rules/ui-design-guidelines.md` §1 only lists Modes 0–8 (missing `rose` for `GuessMovie` and `cyan` for `GuessPicture`), and `StepperProps.variant` in `host-app/src/components/ui/button/stepper.tsx` (`"amber" | "purple" | "blue" | "red" | "sky" | "lime"`) lacks `"cyan"`, `"rose"`, `"emerald"`, and `"orange"`.
- **11-item Bento grid orphans:** `BentoGrid` (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6`) renders 11 mode cards (prime number), leaving trailing empty grid cells across multi-column breakpoints despite `.agents/rules/ui-design-guidelines.md` §5.
- **Unlocalized accessibility strings & dead CSS:** `dialog.tsx` & `sheet.tsx` (`<span className="sr-only">Close</span>`), `stepper.tsx` (`aria-label="Decrement"` / `"Increment"`), and `console-viewer.tsx` (`"Expand Console"` / `"Collapse Console"`) hardcode English strings; legacy `App.css` was removed.

## 7. Extension Points
- **Consolidate duplicate UI primitives & touch sizing:** Unify `Switch`, `Input`, and `Dialog`/`Modal` onto single Radix-accessible implementations, add touch-safe sizing (`min-h-11 min-w-11` on `pointer: coarse` or `lg` defaults on toolbar/card actions).
- **Extend `Stepper` & rule docs for all 11 modes:** Add `"cyan"`, `"rose"`, `"emerald"`, `"orange"` variants to `Stepper` and document Modes 9–10 in `.agents/rules/ui-design-guidelines.md`.

_Last curated: 2026-11-13 (Phase 0 UI refactoring guardrails)_
