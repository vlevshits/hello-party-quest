# Quest Hub UI Design Guidelines

These guidelines define the visual rules, typography, grid spacing, and interactive states for the **Quest Hub** Tauri application to ensure design consistency, tactile feedback, and high visual appeal.

---

## 1. Palette & Materiality

* **Base Palette**: We lock the theme to **Dark Mode** (`bg-zinc-950` base, `#09090b` for HTML body) to match the dark-tech / esports aesthetic.
* **Component Cards**: Frosted glass texture using glassmorphism borders (`bg-zinc-900/30 backdrop-blur-md border border-zinc-800/80`). Avoid opaque light backgrounds.
* **Mode Accent Colors**: Each game/operating mode has a distinct semantic color mapping:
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
* **Contrast Compliance**: Ensure sufficient text contrast against backgrounds (minimum WCAG AA of 4.5:1 for body and 3:1 for headers). Banned state: White text on a transparent button against a light color.

---

## 5. Layout & Grid Standards

* **Bento Grid Rhythms**: Bento grid configurations must prevent orphan cells. For example, 9 mode items must be arranged in a 3x3 layout on large screens (`grid-cols-3`), rather than a 4-column layout which leaves the 9th item floating alone.
* **Viewport Stability**: Never use `h-screen` for content viewports; use `min-h-[100dvh]` to avoid iOS layout shifts, and wrap layouts in `overflow-hidden` for full-screen Tauri app shells.
