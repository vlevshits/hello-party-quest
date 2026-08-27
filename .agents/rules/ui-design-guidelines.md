# UI & Design Guidelines

Visual rules, palette definitions, corner radii, typography, tactile feedback, and bento grid standards for the Quest Hub application.

---

## 1. Palette & Materiality

* **Base Palette**: Lock theme to **Dark Mode** (`bg-zinc-950` base, `#09090b` for HTML body) to match the dark-tech / esports aesthetic.
* **Component Cards**: Frosted glass texture using glassmorphism borders (`bg-zinc-900/30 backdrop-blur-md border border-zinc-800/80`). Avoid opaque light backgrounds.
* **Mode Accent Colors**:
  * **Simple (Direct Emulation)**: Amber (`text-amber-400`, `border-amber-500/85`)
  * **FirstWin (Buzzer Duel)**: Green (`text-green-400`, `border-green-500/85`)
  * **PressAll (All-Press Challenge)**: Sky (`text-sky-400`, `border-sky-500/85`)
  * **ColorMatch**: Pink/Yellow (`text-pink-400`, `border-pink-500/85`)
  * **Simon Says**: Violet (`text-violet-400`, `border-violet-500/85`)
  * **Hot Potato**: Orange (`text-orange-400`, `border-orange-500/85`)
  * **Fastest Finger**: Yellow (`text-yellow-400`, `border-yellow-500/85`)
  * **Whack-a-Mole**: Emerald (`text-emerald-400`, `border-emerald-500/85`)
  * **Elimination**: Red (`text-red-400`, `border-red-500/85`)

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

