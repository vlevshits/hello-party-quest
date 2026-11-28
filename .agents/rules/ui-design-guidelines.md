# UI & Design Guidelines

Visual rules, palette definitions, corner radii, typography, tactile feedback, and bento grid standards for the Quest Hub application.

---

## 1. Palette & Materiality

* **Dual Theme (Dark & Light)**: Support both **Dark Mode** (default: `--background: #09090b`, `--card: #0d0d11`, `.dark` / `[data-theme="dark"]` via Tailwind v4 `@custom-variant dark`) and **Light Mode** (`--background: #f4f4f5`, `--card: #ffffff`, `:root` tokens). Prefer semantic tokens (`bg-background`, `bg-card`, `bg-popover`, `bg-secondary`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`) over hardcoded `zinc-*` dark utilities.
* **Component Cards**: Frosted glass texture using theme-aware glassmorphism (`bg-white/75 border-zinc-200/80 dark:bg-zinc-900/40 dark:border-zinc-800/80` or `.glass` via `--glass-bg` / `--glass-border`).
* **Destructive Tinted Surfaces**: Never use `text-destructive` on tinted backgrounds in Dark Mode (`.dark { --destructive: #7f1d1d }` is a dark fill token). Use `bg-red-500/10 text-red-700 border-red-500/30 dark:bg-red-500/15 dark:text-red-400`.
* **Mode Accent Colors (Dual-Theme WCAG AA ≥ 4.5:1)**: Use `-700` (for emerald/sky/cyan/amber/yellow/lime) or `-600` in Light Mode paired with `dark:text-*-400` in Dark Mode:
  * **Simple (Direct Emulation)**: Zinc (`text-zinc-600 dark:text-zinc-400`, `border-zinc-500/40`)
  * **FirstWin (Buzzer Duel)**: Amber (`text-amber-700 dark:text-amber-400`, `border-amber-500/50`)
  * **PressAll (All-Press Challenge)**: Emerald (`text-emerald-700 dark:text-emerald-400`, `border-emerald-500/50`)
  * **ColorMatch**: Purple (`text-purple-700 dark:text-purple-400`, `border-purple-500/50`)
  * **Simon Says**: Blue (`text-blue-700 dark:text-blue-400`, `border-blue-500/50`)
  * **Hot Potato**: Red (`text-red-700 dark:text-red-400`, `border-red-500/50`)
  * **Fastest Finger**: Sky (`text-sky-700 dark:text-sky-400`, `border-sky-500/50`)
  * **Whack-a-Mole**: Lime (`text-lime-700 dark:text-lime-400`, `border-lime-500/50`)
  * **Elimination**: Orange (`text-orange-700 dark:text-orange-400`, `border-orange-500/50`)
  * **Guess the Movie**: Rose (`text-rose-700 dark:text-rose-400`, `border-rose-500/50`)
  * **Guess the Picture**: Cyan (`text-cyan-700 dark:text-cyan-400`, `border-cyan-500/50`)

---

## 2. Corner Radii Consistency

* **Primary Cards & Panels**: Use `rounded-2xl` or `rounded-3xl` for high-end widget card aesthetics.
* **Sub-Containers & Inputs**: Use `rounded-xl` for internal list items, console logger box, settings panels, and text/dropdown inputs.
* **Buttons**: Use `rounded-xl` for interactive control buttons and `rounded-full` for status indicators / badges.

---

## 3. Typography & Text Hierarchy

* **Sans Serif (Default)**: Standard system sans-serif (`font-sans`) for headers, descriptions, and descriptive text.
* **Monospace (Data & Tech)**: System monospace (`font-mono`) for GPIO configurations, MAC addresses, timers, logs, and numerical readouts.
* **Capitalization**: Eyebrows/section labels must use `uppercase tracking-wider text-[10px] text-zinc-500` to establish hierarchy.

---

## 4. Tactile Feedback & Interaction States

* **Tactile Pushes**: All buttons must exhibit physical feedback on active push:
  * `:hover`: `hover:scale-[1.02] hover:bg-zinc-800/90 transition-all duration-200`
  * `:active`: `active:scale-[0.98] transition-all duration-150`
* **Contrast Compliance**: Minimum WCAG AA contrast of 4.5:1 for body and 3:1 for headers. Never use white text on transparent buttons against light backgrounds.

---

## 5. Layout & Grid Standards

* **Bento Grid Rhythms**: Bento grid configurations must prevent orphan cells (e.g. 9 items in 3x3 layout `grid-cols-3`).
* **Viewport Stability**: Use `min-h-[100dvh]` to avoid iOS layout shifts, and wrap layouts in `overflow-hidden` for full-screen application shells.

---

## 6. shadcn/ui Component Standards

* **Component First**: Always prioritize using official shadcn/ui components (`@/components/ui/*`) instead of building raw HTML or custom ad-hoc styled elements from scratch.
* **Component Scaffolding**: When new primitive UI elements are needed, scaffold them via standard shadcn patterns composing with Radix UI primitives under the hood.
* **Design Aesthetic**: Maintain a cohesive Linear/Raycast-inspired aesthetic with clean 1px borders (`border-border`), subtle muted backgrounds (`bg-muted/50`), consistent 8pt spacing grid, and polished hover/active states.
* **Iconography**: Exclusively use `lucide-react` for all icons across components to ensure uniform stroke width, scale, and accessibility.

