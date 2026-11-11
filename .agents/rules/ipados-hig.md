---
trigger: glob
globs: "**/host-app/src/**/*.tsx, **/host-app/src/**/*.css, **/gen/apple/**/*.swift"
---

# iPadOS Human Interface Guidelines (Quest Hub Tauri + WKWebView)

Compact, Quest Hub–adapted iPadOS rules distilled from Apple HIG. For deep code patterns, consult the on-demand skill [`.agents/skills/ipados-design-guidelines/SKILL.md`](../skills/ipados-design-guidelines/SKILL.md).

## 1. Adaptive Layout & Multitasking
- **Support all widths seamlessly:** Layouts must work from iPad Mini (`744–1024 pt`) through 13" iPad Pro (`1024–1366 pt`), plus Split View, Slide Over (~`320–375 pt` compact column), and Stage Manager resizable windows.
- **Zero hardcoded device dimensions:** Use fluid CSS Grid / Flexbox, `min-h-[100dvh]`, and `env(safe-area-inset-*)` padding instead of fixed pixel widths tied to one iPad model.
- **Navigation chrome:** Use sidebar (`Sidebar.tsx`) or top toolbar (`IpadToolbar.tsx`) in regular width — never iPhone-style bottom tab bars.

## 2. Touch, Trackpad & Keyboard Ergonomics
- **Touch targets ≥ 44×44 pt:** Every button, icon toggle, box card action, and modal close control must provide at least a `44×44` px/pt hit area with adequate spacing.
- **No hover-only actions:** Always keep primary/secondary actions reachable by tap while still providing smooth `:hover` and `:active` feedback (`hover:scale-[1.02]`, `active:scale-[0.98]`) for Magic Keyboard / trackpad pointer users.
- **Keyboard safety:** Ensure modals/dialogs close on `Escape`, maintain logical Tab focus order with visible `:focus-visible` rings, and never override iPadOS system shortcuts (`Cmd+H`, `Cmd+Tab`, `Cmd+Space`).
- **Popovers vs full-screen modals:** Prefer anchored dropdowns/popovers (`DropdownMenu`, `Sheet`) for quick per-device or per-team actions rather than full-screen blocking modals where practical.

## 3. External Display & Accessibility
- **Extended spectator screen (never mirror operator controls):** External HDMI / AirPlay screens managed by `ExternalDisplayManager.swift` + `ProjectorView.tsx` show spectator-only game state (`16:9` / `4:3` distance-legible typography) and handle connect/disconnect transitions cleanly without losing round state.
- **Assistive labels & contrast:** Every icon-only button requires a localized `aria-label={t('...')}`; maintain WCAG AA contrast (≥ `4.5:1` body, ≥ `3:1` large text) over dark glass surfaces and respect `prefers-reduced-motion`.

