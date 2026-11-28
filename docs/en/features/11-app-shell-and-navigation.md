# App Shell & Navigation

> **Status:** Implemented · **Code:** `host-app/src/App.tsx`, `host-app/src/components/App/{OperatorApp,ProjectorApp}.tsx`, `host-app/src/components/IpadToolbar.tsx`, `host-app/src/contexts/ThemeContext.tsx`, `host-app/src/components/Sidebar.tsx`, `host-app/src/components/Console.tsx`, `host-app/src-tauri/src/lib.rs` · **Related:** [01 Architecture](../01_architecture.md), [04 Setup & Build](../04_setup_and_build.md)

## 1. Overview
Single-bundle React 19 + Tauri v2 application shell lazy-splitting the **Operator Console** (`OperatorApp.tsx` on macOS desktop and iPadOS primary scene) from the **Spectator Projector** (`ProjectorApp.tsx` at `?view=projector`). Combines a unified safe-area top bar (`IpadToolbar`), a collapsible `320 px` (`w-80`) left hardware/management drawer (`Sidebar`), a scrollable main operator canvas (`DeviceGrid`), a collapsible bottom telemetry drawer (`Console`), global keyboard shortcuts, and a macOS system tray lifecycle.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - **Unified Top Bar (`IpadToolbar`):** Houses the sidebar drawer toggle (`⌘B` / `Ctrl+B`), app title, connection status pill, **Master Pause / Resume** button (`Space` / `Escape`), **Test Mode** toggle, `EN`/`RU` language switcher, and a two-state **Dark ↔ Light theme switcher** (`ThemeMode.Dark` default) placed immediately next to the language switcher (`Sun`/`Moon` icon, `44×44 pt` touch target, localized `switchToLightTheme` / `switchToDarkTheme` tooltip and `aria-label`).
  - **Left Drawer (`Sidebar`):** Contains `SidebarPortSection` (USB/BLE transport controls, `Open Projector Screen` launcher, and iPadOS external display hint) plus quick-launch buttons for **Teams** (`TeamManagerModal`) and **Settings** (`GeneralSettingsModal`).
  - **Central Workspace:** Renders `AccessibilityPermissionBanner` (macOS), `ModeSelector`, `RoundControlCenter`, `QuickAssignmentToolbar` / `TeamTurnBanner`, and the 3-column `DeviceCard` grid inside the single vertical scroll region.
  - **Bottom Dock (`Console`):** Collapsible `Live Serial Console` (`defaultCollapsed = true`) with message count badge, `Verbose Logs` (`showRawLogs`) toggle, and `Clear` button.
- **Spectator Projector:** Routed via `index.html?view=projector`, bypassing the entire operator chrome to mount `<ProjectorView />`.
- **Hardware Feedback:** Master Pause from the toolbar or `Space` immediately sends `PAUSE_ALL` / `RESUME_ALL` to the Receiver Hub.

## 3. Rules & Behaviour
- **Viewport & Safe-Area Locking:** Root shell locks `h-screen min-h-[100dvh] w-screen overflow-hidden` with `env(safe-area-inset-top)` on `IpadToolbar`, `env(safe-area-inset-left/right)` on the main body, and `env(safe-area-inset-bottom)` on `Console` to prevent iPadOS rubber-banding and clear the status bar / Home indicator.
- **Theme Initialization & Switching (`ThemeContext.tsx` / `main.tsx`):** `applyInitialTheme()` runs synchronously in `main.tsx` before React mounts (CSP-safe, preventing flash of wrong theme) to toggle `.dark` and `data-theme="dark" | "light"` on `<html>`. `ThemeProvider` persists selection to `localStorage` under `StorageKey.Theme` (`"quest_hub_theme"`) via `usePersistentState(..., { sync: true })`, drives Tailwind v4 `@custom-variant dark` tokens in `host-app/src/index.css` (`:root` light frosted-glass palette vs `.dark` / `[data-theme="dark"]` dark palette, `color-scheme`, `--glass-*`, `--scrollbar-thumb*`), and propagates the active `theme` to `ProjectorView` via `ProjectorSyncPayload.theme`.
- **Global Keyboard Shortcuts (`App.tsx`):**
  - `⌘B` / `Ctrl+B`: Toggles `isSidebarOpen` from anywhere.
  - `Space` (ignored inside `INPUT`, `TEXTAREA`, and `isContentEditable`): Toggles `isMasterPaused`.
  - `Escape` (outside inputs when `isMasterPaused === true`): Resumes gameplay.
- **Desktop System Tray & Selective Close Intercept (`src-tauri/src/lib.rs`):** On non-iOS targets, `TrayIconBuilder` registers a menu-bar icon with `Show Dashboard` (`unminimize`, `show`, `set_focus`) and `Quit Hello Party Quest` (`app.exit(0)`). `on_window_event` intercepts `WindowEvent::CloseRequested` **only on `"main"`** (`window.label() == "main"`), calling `window.hide()` and `api.prevent_close()` so closing the main operator window keeps live USB/BLE connections running while closing the secondary `"projector"` window cleanly destroys/unmounts it.

## 4. Configuration & Persistence
| Setting / Config | Location | Value / Default | Notes |
| :--- | :--- | :--- | :--- |
| Bundle Identifier | `tauri.conf.json` / `project.yml` | `com.levshitsvv.quest-hub` | Product name: `Hello Party Quest` (`v0.1.7`), explicit CSP enabled. |
| Default Window Size | `tauri.conf.json` | `800×600` (`main`), `1024×768` (`projector`) | Resizable desktop `WebviewWindow`s. |
| `StorageKey.Theme` (`quest_hub_theme`) | `ThemeContext.tsx` (`localStorage`) | `"dark"` (`ThemeMode.Dark` \| `ThemeMode.Light`) | Persisted via `usePersistentState(..., { sync: true })`; synced to `ProjectorView`. |
| `isSidebarOpen` / `Console` | `OperatorApp.tsx` / `Console.tsx` | `true` / `defaultCollapsed = true` | Ephemeral session UI state (`logs[]` capped at `500` entries). |

## 5. Technical Architecture
```mermaid
flowchart TD
  Entry["main.tsx -> App.tsx"] --> Check{"?view=projector"}
  Check -->|"true (React.lazy)"| Proj["ProjectorApp -> ProjectorView"]
  Check -->|"false (React.lazy)"| Shell["OperatorApp (100dvh, overflow-hidden)"]
  Shell --> Top["IpadToolbar (Sidebar, Pause, Test Mode, EN/RU, Theme)"]
  Shell --> Left["Sidebar (w-80: Port/BLE, Projector, Teams, Settings)"]
  Shell --> Main["Main Scroll Area (ModeSelector, RoundControlCenter, DeviceGrid)"]
  Shell --> Bottom["Console Drawer (Live Serial/BLE Logs, max 500)"]
```

## 6. Localization
- **Key Prefixes (`src/i18n/`):** `questHub`, `appSubtitle`, `toggleSidebar`, `pauseGame`, `resumeGame`, `testMode`, `switchLanguage`, `switchToLightTheme`, `switchToDarkTheme`, `liveSerialConsole`, `verboseLogs`, `clearLogs`.

## 7. Limitations & Edge Cases
- **Compact Default Desktop Window (`800×600`):** With `Sidebar` (`320 px`) open, the initial `800 px` desktop window leaves `480 px` for `DeviceGrid` until resized.

## 8. Acceptance Checklist
- [ ] Pressing `⌘B` / `Ctrl+B` or tapping the top-left button smoothly collapses and expands `Sidebar` on both macOS and iPadOS.
- [ ] Tapping the Dark ↔ Light theme switcher next to `EN`/`RU` in `IpadToolbar` updates both the Operator Console and Projector View immediately and persists across reloads without theme flicker.
- [ ] Respecting iPadOS safe areas keeps `IpadToolbar` clear of the top status bar and `Console` clear of the bottom Home indicator in landscape and Split View.
- [ ] Clicking the macOS red window close button hides `Hello Party Quest` to the menu-bar tray while keeping USB/BLE connections alive; choosing `Show Dashboard` restores it.
- [ ] Expanding `Live Serial Console` displays timestamped system events and toggles raw `RX:` lines via `Verbose Logs`.
