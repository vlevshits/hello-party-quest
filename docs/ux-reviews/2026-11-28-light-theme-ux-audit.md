# UX Review — Light Theme & Dark Theme Regression Audit — 2026-11-28

## Verdict: NEEDS FIXES
- **Screens & Viewports Reviewed:** Live Playwright inspection of Quest Hub (`http://localhost:1420` & `?view=projector`, Test Mode enabled with 4 mock button boxes) across Mac desktop (`1280×800`), iPad Landscape (`1024×768`), iPad Portrait (`768×1024`), and Spectator Projector (`1280×720` 16:9), in both **Light Theme** and **Dark Theme**, and in both **EN** and **RU** locales. Inspected `IpadToolbar`, `Sidebar`, `ModeSelector` (all 11 modes), `DeviceCard`s, `RoundControlCenter`, `Console` (collapsed & expanded), `TeamManagerModal`, `GeneralSettingsModal` (Projector, Lighting, Audio tabs), `MovieManager`, `PictureManager`, active game modes (`FirstWin`, `ColorMatch`, `GuessMovie`, `GuessPicture`), and `ProjectorView` (including Master Pause overlay & theme sync).
- **Overall Assessment:** The Light Theme visual hierarchy, glass/card separation, toolbar theme switcher (`44×44` pt, crisp `Sun`/`Moon`, localized tooltip/`aria-label`), modals, and Projector View theme sync are well-crafted. However, one **Critical Dark Theme regression** (`destructive`/`danger` buttons dropping to `1.82:1` contrast) and two **Major Light Theme contrast gaps** (neon team-colored ordinal badges on light tints and `-600` emerald/sky/cyan accents below `4.5:1`) must be fixed before release.

## Status of Previous Tasks
| ID | Title | Status (fixed / still open / obsolete) |
| :- | :--- | :--- |
| UX-001..UX-009 | Post-Refactoring UI/UX, iPadOS HIG & Accessibility Audit ([2026-11-13-ui-refactoring-ux-audit.md](2026-11-13-ui-refactoring-ux-audit.md)) | fixed (verified; no regressions in touch target sizing, `ConfirmDialog` guards, or reduced-motion CSS) |

## Tasks for `frontend-developer`

### UX-010 [critical] Fix `destructive` / `danger` button & badge contrast regression in Dark Theme (`1.82:1`) and Light Theme (`3.77:1`)
- **Screen / Viewport / Locale:** `DeviceCard` (`Lock Macro` / `Заблокировать`), `ConfirmDialog` (`Danger`), `Alert` (`destructive`), `Badge` (`destructive`), delete icon hovers (`DeviceCardHeader`, `MovieRow`, `ListsTab`, `SetsTab`) / All viewports / EN & RU
- **Problem:** `index.css` keeps `.dark { --destructive: #7f1d1d }` (a dark fill color meant for solid red backgrounds with light text) and `:root { --destructive: #dc2626 }`, while `button.tsx`, `alert.tsx`, `badge.tsx`, and trash-icon hovers were migrated to `bg-destructive/15 text-destructive`. In **Dark Theme**, `Lock Macro` and other destructive buttons render `#7f1d1d` text on `rgb(32,17,19)` — a **1.82:1** contrast ratio (nearly unreadable dark-red-on-black regression, failing WCAG 2.2 SC 1.4.3 AA `4.5:1`). In **Light Theme**, `#dc2626` on `rgb(248,221,221)` measures **3.77:1**, also below `4.5:1`.
- **Evidence:**
  - `host-app/src/index.css:47,77` (`--destructive: #dc2626` in `:root`; `--destructive: #7f1d1d` in `.dark`)
  - `host-app/src/components/ui/primitives/button.tsx:21-24` (`destructive` and `danger` variants)
  - `host-app/src/components/ui/primitives/alert.tsx:12` (`destructive` alert)
  - `host-app/src/components/ui/primitives/badge.tsx:15` (`destructive` badge)
  - `host-app/src/components/DeviceCard/device-card-header.tsx:226`, `host-app/src/components/MovieManager/MovieRow.tsx:78`, `host-app/src/components/MovieManager/ListsTab.tsx:165`, `host-app/src/components/PictureManager/SetsTab.tsx:111` (`hover:text-destructive`)
- **Proposed Fix:** Use explicit dual-theme high-contrast red tokens on tinted destructive surfaces: `bg-red-500/10 text-red-700 border-red-500/30 hover:bg-red-500/20 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30 dark:hover:bg-red-500/25` in `button.tsx`, `alert.tsx`, and `badge.tsx` (yielding `~6.2:1` in Light and `~6.8:1` in Dark), and `hover:text-red-700 dark:hover:text-red-400` on trash icons (or redefine `--destructive` if never used as a solid button fill behind white text).
- **Acceptance Criteria:**
  - [ ] `Lock Macro` / `Заблокировать` and `ConfirmDialog` danger buttons measure ≥ `4.5:1` contrast in both Dark Theme and Light Theme.
  - [ ] `Alert` (`destructive`), `Badge` (`destructive`), and delete icon hover states measure ≥ `4.5:1` in both themes.
- **Tags:** `a11y`, `consistency`

### UX-011 [major] Fix Light Theme contrast on `DeviceCard` team-colored ordinal badges (`1.98:1–3.52:1`)
- **Screen / Viewport / Locale:** `DeviceCardHeader` (`#1`–`#4` / `№1`–`№4` badges in Test Mode & assigned-team sessions) / All viewports / EN & RU
- **Problem:** `DeviceCardHeader` applies `assignedTeam.color` directly as inline `color: assignedTeam.color` over `backgroundColor: ${assignedTeam.color}15`. Because default team palette hexes (`#38bdf8` sky, `#f59e0b` amber, `#10b981` emerald, `#a855f7` purple) are bright neon tones designed for dark surfaces, they severely fail WCAG 2.2 SC 1.4.3 AA (`4.5:1`) in Light Theme: `№1` (`1.98:1`), `№4` (`1.98:1`), `№3` (`2.31:1`), and `№2` (`3.52:1`).
- **Evidence:** `host-app/src/components/DeviceCard/device-card-header.tsx:75-92`.
- **Proposed Fix:** Avoid rendering bright team hexes directly as foreground text on pale light tints. Instead, either (a) render the badge text in `text-foreground` paired with a `w-2 h-2 rounded-full` solid `assignedTeam.color` dot and `borderColor: ${assignedTeam.color}80`, or (b) render a solid `assignedTeam.color` badge pill with luminance-adaptive foreground text (`text-zinc-950` vs `text-white`, reusing the luminance helper from `host-app/src/components/ui/composite/color-swatch-picker.tsx`).
- **Acceptance Criteria:**
  - [ ] All 4 default team ordinal badges (`#1`–`#4`) measure ≥ `4.5:1` contrast in both Light Theme and Dark Theme.
- **Tags:** `a11y`, `consistency`

### UX-012 [major] Upgrade Light Theme `-600` emerald, sky, and cyan accent text to `-700` for WCAG AA (`≥ 4.5:1`)
- **Screen / Viewport / Locale:** `DeviceCardStatus`, `Sidebar` (`SegmentedControl`), `ProjectorZoomControl`, `AudioTab`, `PictureManager`, `ProjectorHeader`, `ProjectorView` footer / Desktop, iPad, and Projector / EN & RU
- **Problem:** Multiple Light Theme status/accent text classes use Tailwind `-600` (`text-emerald-600`, `text-sky-600`, `text-cyan-600`) over light gray/tinted surfaces (`#f4f4f5`, `#eeeeef`, `#e4e4e7`), falling below WCAG 2.2 SC 1.4.3 AA (`4.5:1`):
  - `DeviceCardStatus` `"Enabled"` / `"Активен"` (`text-emerald-600` on `bg-muted/60`): **3.15:1**
  - `SegmentedControl` & `ProjectorZoomControl` active option (`text-sky-600` on `bg-background`): **3.66:1**
  - `PictureManager` count badge, `Add Picture` button, and set subtitles (`text-cyan-600` `#0891b2` on light card/secondary): **~3.4–3.8:1**
  - `ProjectorHeader` `"Projector Screen"` & `ProjectorView` footer `"RECEIVER CONNECTED"` (`text-emerald-600` on `#f4f4f5`): **~3.4:1**, reducing room-distance legibility on projectors.
- **Evidence:**
  - `host-app/src/components/DeviceCard/device-card-status.tsx:111`
  - `host-app/src/components/ui/composite/segmented-control.tsx:44`
  - `host-app/src/components/ProjectorView/projector-zoom-control.tsx`
  - `host-app/src/components/ProjectorView/projector-header.tsx:47,75`
  - `host-app/src/components/ProjectorView.tsx:127`
  - `host-app/src/components/Settings/tabs/AudioTab.tsx` (`80%` readout)
  - `host-app/src/components/PictureManager/picture-manager-modal.tsx` & `host-app/src/components/PictureManager/PictureGrid.tsx`
- **Proposed Fix:** Replace Light Theme foreground tokens `text-emerald-600` → `text-emerald-700`, `text-sky-600` → `text-sky-700`, and `text-cyan-600` → `text-cyan-700` while preserving `dark:text-*-400` in Dark Theme.
- **Acceptance Criteria:**
  - [ ] Computed contrast of `Enabled`, active `SegmentedControl` / zoom options, `PictureManager` cyan labels, and `ProjectorView` header/footer status labels is ≥ `4.5:1` in Light Theme.
- **Tags:** `a11y`, `projector`, `consistency`

### UX-013 [minor] Darken `Add Team` sky CTA and active `Teams` format toggle in `TeamManagerModal` for Light Theme
- **Screen / Viewport / Locale:** `TeamManagerModal` (`TeamForm`, `SessionTab`) / Desktop & iPad / EN & RU
- **Problem:** In Light Theme, the `"Add Team"` / `"Добавить команду"` button renders `#ffffff` on `bg-sky-600` (`rgb(0,132,209)`), measuring **4.02:1** (`< 4.5:1` for `12px` text). The active `"Teams"` / `"Команды"` format button renders `text-sky-700` on `bg-sky-500/20` over `bg-secondary` (`rgb(199,224,239)`), measuring **4.29:1**.
- **Evidence:** `host-app/src/components/TeamManager/TeamForm.tsx`; `host-app/src/components/TeamManager/SessionTab.tsx`.
- **Proposed Fix:** Use `bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500` on the `Add Team` submit button (`~5.8:1`), and `text-sky-800 bg-sky-500/15 dark:text-sky-300 dark:bg-sky-500/20` on the active `Teams` format button (`> 5.5:1`).
- **Acceptance Criteria:**
  - [ ] Both controls measure ≥ `4.5:1` contrast in Light Theme with zero Dark Theme regression.
- **Tags:** `a11y`, `consistency`

### UX-014 [minor] Add localized `aria-label`, `aria-expanded`, and `min-h-11` hit area to `ConsoleViewer` toggle
- **Screen / Viewport / Locale:** `Console` (`ConsoleViewer`) / All viewports (iPad touch & VoiceOver) / EN & RU
- **Problem:** The expand/collapse chevron `<button>` inside `ConsoleViewer` has a hardcoded English `title={isCollapsed ? "Expand Console" : "Collapse Console"}`, lacks `aria-label` and `aria-expanded` (WCAG 2.2 SC 4.1.2), and uses `p-1` (`24×24` px button) rather than an iPadOS HIG `44×44` pt hit target.
- **Evidence:** `host-app/src/components/ui/composite/console-viewer.tsx:73-93`.
- **Proposed Fix:** Add localized `aria-label` (via `useOptionalT()`) and `aria-expanded={!isCollapsed}` to the toggle button and enforce `min-h-11 min-w-11` (or convert the header toggle bar into a semantic `<button type="button">` with `min-h-11`).
- **Acceptance Criteria:**
  - [ ] Console toggle exposes a localized accessible name (`EN` & `RU`), `aria-expanded`, and a ≥ `44×44` px touch target.
- **Tags:** `a11y`, `copy`

### UX-015 [minor] Prevent `DeviceCard` title & status clipping at `1280px` desktop with Sidebar open
- **Screen / Viewport / Locale:** `DeviceGrid` / `DeviceCard` / Mac desktop `1280×800` with Sidebar expanded / EN & RU
- **Problem:** At `1280×800` with the `320px` sidebar open (`896px` inner workspace), `DeviceGrid` renders 4 columns (`206px` per card), causing box titles to truncate to a single letter (`"К..."` / `"B..."`) and `"Последняя передача: ..."` to clip mid-character (`"Последняя передача: ("`).
- **Evidence:** `host-app/src/components/DeviceGrid.tsx`; `host-app/src/components/DeviceCard/device-card-header.tsx:148`; `host-app/src/components/DeviceCard/device-card-status.tsx:128-133`.
- **Proposed Fix:** Raise the 4-column breakpoint (e.g., `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4`) or use a CSS container query (`@container`) so `DeviceCard` columns maintain at least `~240px` width when the sidebar is expanded.
- **Acceptance Criteria:**
  - [ ] At `1280×800` with the sidebar open, box titles and `Last Broadcast` values remain readable without 1-letter truncation in both EN and RU.
- **Tags:** `layout`, `space`

## Positive Notes
- **Toolbar Theme Switcher (`IpadToolbar`):** Placed cleanly adjacent to the `EN`/`RU` switcher, measures `44×44` px (`min-h-11 min-w-11`), exposes localized `aria-label`, `aria-pressed`, and tooltip in both EN & RU, and renders crisp `Sun` (`amber-400` on Dark) / `Moon` (`indigo-600` on Light) icons with zero toolbar crowding even at `768px` iPad portrait width.
- **Light Theme Surface Hierarchy:** `#f4f4f5` canvas vs `#ffffff` cards + `rgba(24,24,27,0.12)` borders create clean card separation without muddy grays or white-on-white bleed across `Sidebar`, `ModeSelector` (all 11 modes), `RoundControlCenter`, `GeneralSettingsModal`, `TeamManagerModal`, `MovieManager`, `PictureManager`, `Console`, and `ErrorBoundary` / `ToastViewport`.
- **Projector View Theme Sync & Pause Overlay:** `?view=projector` dynamically syncs `theme` (`light` ↔ `dark`) over `StateSync` without page reload, and the Light Theme Master Pause card (`GAME PAUSED`) is bold, centered, and legible from across a room.
- **Thorough Migration Discipline:** Code-level scan across `host-app/src/components/` confirmed zero unguarded dark-only `bg-zinc-900`/`text-*-400` leaks in active components (only legacy unused `sidebar-header.tsx` / `sidebar-info-section.tsx` remain on disk).
