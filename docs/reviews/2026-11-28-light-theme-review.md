# Code Review — Light Theme Implementation (`host-app/src/`)

**Date:** 2026-11-28 · **Mode:** Mode 2 (Code Review — Re-review) · **Scope:** Light Theme (`ThemeMode`, `ThemeContext`, `index.css`, `IpadToolbar`, Projector theme sync, 103 modified + 2 new files in `host-app/src/`)

## Verdict: APPROVE

All 4 findings from the initial review (1 Major + 3 Minor) have been resolved and verified. The theme architecture (`ThemeMode`, `StorageKey.Theme`, CSP-safe `applyInitialTheme()`, Tailwind v4 `@custom-variant dark`, `:root` / `.dark` token split, desktop + iPadOS projector sync, and broad component migration across `components/ui/`, shell, modals, and all 11 modes) passes Vitest, ESLint, TypeScript + Vite production build, and all 12 UI ratchet gates cleanly.

---

## Findings (All Resolved)

| # | Severity | File:line | Issue | Resolution |
| :- | :--- | :--- | :--- | :--- |
| 1 | **Major** *(Resolved)* | `host-app/src/components/App/ProjectorApp.tsx:27-46` | **Desktop `StorageEvent` vs. `BroadcastChannel` 100 ms throttle race could silently revert theme (and language) toggles.** When `StorageEvent` updated `storedTheme` before the 100 ms trailing broadcast arrived, the old `useEffect([synced.theme, storedTheme, setTheme])` wrote stale `synced.theme` back to `localStorage`. | Fixed via `useLatest(storedTheme)` / `useLatest(storedLanguage)` + `lastAppliedThemeRef` / `lastAppliedLanguageRef` so `StorageEvent` updates never trigger a write-back of stale `synced.*` state, while still mirroring incoming `BroadcastChannel` / WebKit `STATE_SYNC` updates on iPadOS and late-joining projectors. Covered by a new regression test in `host-app/src/test/themeContext.test.tsx:91-117`. |
| 2 | **Minor** *(Resolved)* | `host-app/src/components/IpadToolbar.tsx:185-198` | **`aria-pressed` combined with dynamic action `aria-label`** caused contradictory screen reader announcements in light mode. | Removed `aria-pressed` on the theme switcher button, matching the neighboring language switcher. |
| 3 | **Minor** *(Resolved)* | `host-app/src/i18n/en/common.ts:70-71`, `host-app/src/i18n/ru/common.ts:70-71` | **3 unused i18n keys** (`switchTheme`, `themeDark`, `themeLight`). | Removed unused keys from both EN and RU dictionaries; `switchToLightTheme` and `switchToDarkTheme` remain in parity. |
| 4 | **Minor** *(Resolved)* | `host-app/src/test/themeContext.test.tsx:10-89` | **5 new `no-restricted-syntax` ESLint warnings** for direct `localStorage` calls in the new test file. | Replaced direct `localStorage` calls with `readStorage` / `writeStorage` from `@/lib/storage` (`0` warnings in `themeContext.test.tsx`; total lint warnings dropped `130` → `125`). |

---

## Doc / DoD Checklist

- [x] **Enums & Storage Keys (`host-app/src/types/enums.ts`)** — `ThemeMode` (`Dark = "dark"`, `Light = "light"`) and `StorageKey.Theme = "quest_hub_theme"` added cleanly; zero magic strings in `ThemeContext`, `IpadToolbar`, `OperatorApp`, `ProjectorApp`, or `useProjectorReceiver`.
- [x] **CSP-safe Theme Bootstrap & Context (`host-app/src/contexts/ThemeContext.tsx`, `host-app/src/main.tsx`, `host-app/index.html`)** — `applyInitialTheme()` runs synchronously before `ReactDOM.createRoot(...)` with zero inline `<script>` in `index.html`; `ThemeProvider` wraps `I18nProvider` → `ToastProvider` → `App`; raw `ThemeContext` is not exported; `useTheme()` throws outside provider; `setTheme` and `toggleTheme` use `useEventCallback` with memoized context value.
- [x] **CSS Tokens & Tailwind v4 (`host-app/src/index.css`)** — `@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));`, `:root` (`color-scheme: light`) vs `.dark, :root[class~="dark"], [data-theme="dark"]` (`color-scheme: dark`), `.glass` (`--glass-bg`/`--glass-border`), and scrollbar vars (`--scrollbar-thumb`/`--scrollbar-thumb-hover`) are consistent and high-contrast.
- [x] **Toolbar Switcher (`host-app/src/components/IpadToolbar.tsx`)** — Placed next to the language switcher, uses `min-h-11 min-w-11` (`44×44 pt` iPad target), `Sun`/`Moon` `lucide-react` icons, tooltip, dynamic `aria-label` without contradictory `aria-pressed`, and EN/RU `t()` strings.
- [x] **Projector Theme Sync (`syncChannel.ts`, `useProjectorReceiver.ts`, `OperatorApp.tsx`, `ProjectorApp.tsx`)** — `ProjectorSyncPayload.theme?: ThemeMode` flows over both `BroadcastChannel` and WebKit `postMessage` bridge (`postWebKitProjectorSync` / `window.addEventListener("message")`), and `ProjectorApp.tsx` guards both `theme` and `language` against desktop `StorageEvent` write-back races.
- [x] **Component Migration (`components/ui/`, shell, modals, 11 `components/modes/`)** — Repo-wide scan confirms zero unprefixed pastel `text-*-{200,300,400}` without `dark:text-`, zero unprefixed dark-only zinc card surfaces (remaining `bg-zinc-950/85` usages in `PictureGrid.tsx` and `guessPicture/presenter-view.tsx` are intentional photo overlay scrims; `sidebar-header.tsx` / `sidebar-info-section.tsx` are pre-existing dead files).
- [x] **Automated UI Gates (`./scripts/check-ui-gates.sh`)** — All 12 gates pass with zero baseline increases (`G1=0`, `G2=0`, `G3=30/30`, `G4=0`, `G5=0`, `G6=0`, `G7=0`, `G8=0`, `G9=0`, `G10=0`, `G11=2/2`, `G12=5/5`).

---

## Verification Run (Post-Fix)

- `cd host-app && npm test` → **PASS** (`22` test files, `150` tests passed, including `src/test/themeContext.test.tsx` `4/4` and `src/test/useProjectorSync.test.tsx` `6/6`)
- `cd host-app && npm run lint` → **PASS** (`0` errors, `125` warnings; `0` warnings in `src/test/themeContext.test.tsx`)
- `cd host-app && npm run build` → **PASS** (`tsc` + `vite build` succeeded in `1.21s`)
- `./scripts/check-ui-gates.sh` → **PASS** (`UI gates passed.`)

---

## Architectural Notes & Suggested Tech-Debt Entries

- **TD candidate (pre-existing, surfaced during theme review):** Dark-mode `--destructive` token contrast — `host-app/src/index.css:77`, `host-app/src/components/ui/primitives/button.tsx:21-24`, `host-app/src/components/ui/primitives/alert.tsx:11-12` — In `.dark`, `--destructive` is `#7f1d1d` (`red-900`), which yields ~1.8:1 contrast when rendered as `text-destructive` on `bg-destructive/15` over dark `#09090b`/`#0d0d11` surfaces (whereas `:root` light mode uses `#dc2626`). Proposed remedy: brighten `.dark` `--destructive` (e.g., `#ef4444` / `red-500`) or use `dark:text-red-400` in `destructive`/`danger` button & alert variants.

---

## Memory Notes

- New/changed terms: `ThemeMode` (`Dark = "dark"`, `Light = "light"`), `StorageKey.Theme` (`"quest_hub_theme"`), `ThemeProvider`, `useTheme`, `applyInitialTheme` (`host-app/src/contexts/ThemeContext.tsx`).
- Decisions: Light/Dark theming uses Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));`, CSP-safe synchronous `applyInitialTheme()` in `host-app/src/main.tsx` (no inline `<script>` in `index.html`), and CSS custom property overrides (`:root` light default, `.dark` / `[data-theme="dark"]` dark theme, defaulting to `ThemeMode.Dark`).
- Gotchas: `ProjectorApp.tsx` uses `useLatest(storedTheme)` / `useLatest(storedLanguage)` paired with `lastAppliedThemeRef` / `lastAppliedLanguageRef` so same-origin desktop `StorageEvent` updates never trigger a write-back of stale `synced.*` state during `useProjectorBroadcaster`'s 100 ms trailing throttle window.
- Code map changes: Added `host-app/src/contexts/ThemeContext.tsx` and `host-app/src/test/themeContext.test.tsx` (`4` tests); `main.tsx` provider stack is now `ThemeProvider` → `I18nProvider` → `ToastProvider` → `App`; `ProjectorSyncPayload` adds optional `theme?: ThemeMode`.
- Stale memory: `docs/memory-bank/features/xx-design-system.md` still describes the design system as "Dark-mode-locked" (update at Close); `docs/memory-bank/features/11-app-shell-and-navigation.md` `IpadToolbar` & `main.tsx` entries need `ThemeProvider` and the theme switcher added at Close.
