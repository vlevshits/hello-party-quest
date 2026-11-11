# App Shell & Navigation

> **Status:** Implemented · **Code:** `host-app/src/App.tsx`, `host-app/src/components/IpadToolbar.tsx`, `host-app/src/components/Sidebar.tsx`, `host-app/src/components/Console.tsx`, `host-app/src-tauri/src/lib.rs` · **Related:** [01 Architecture](../01_architecture.md), [04 Setup & Build](../04_setup_and_build.md)

## 1. Overview
Single-bundle React 19 + Tauri v2 application shell serving both the **Operator Console** (macOS desktop and iPadOS) and the **Spectator Projector** (`?view=projector`). Combines a unified safe-area top bar (`IpadToolbar`), a collapsible `320 px` (`w-80`) left hardware/management drawer (`Sidebar`), a scrollable main operator canvas (`DeviceGrid`), a collapsible bottom telemetry drawer (`Console`), global keyboard shortcuts, and a macOS system tray lifecycle.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - **Unified Top Bar (`IpadToolbar`):** Houses the sidebar drawer toggle (`⌘B` / `Ctrl+B`), app title, connection status pill, **Master Pause / Resume** button (`Space` / `Escape`), **Test Mode** toggle, and `EN`/`RU` switcher.
  - **Left Drawer (`Sidebar`):** Contains `SidebarPortSection` (USB/BLE transport controls, `Open Projector Screen` launcher, and iPadOS external display hint) plus quick-launch buttons for **Teams** (`TeamManagerModal`) and **Settings** (`GeneralSettingsModal`).
  - **Central Workspace:** Renders `AccessibilityPermissionBanner` (macOS), `ModeSelector`, `RoundControlCenter`, `QuickAssignmentToolbar` / `TeamTurnBanner`, and the 3-column `DeviceCard` grid inside the single vertical scroll region.
  - **Bottom Dock (`Console`):** Collapsible `Live Serial Console` (`defaultCollapsed = true`) with message count badge, `Verbose Logs` (`showRawLogs`) toggle, and `Clear` button.
- **Spectator Projector:** Routed via `index.html?view=projector`, bypassing the entire operator chrome to mount `<ProjectorView />`.
- **Hardware Feedback:** Master Pause from the toolbar or `Space` immediately sends `PAUSE_ALL` / `RESUME_ALL` to the Receiver Hub.

## 3. Rules & Behaviour
- **Viewport & Safe-Area Locking:** Root shell locks `h-screen min-h-[100dvh] w-screen overflow-hidden` with `env(safe-area-inset-top)` on `IpadToolbar`, `env(safe-area-inset-left/right)` on the main body, and `env(safe-area-inset-bottom)` on `Console` to prevent iPadOS rubber-banding and clear the status bar / Home indicator.
- **Global Keyboard Shortcuts (`App.tsx`):**
  - `⌘B` / `Ctrl+B`: Toggles `isSidebarOpen` from anywhere.
  - `Space` (ignored inside `INPUT`, `TEXTAREA`, and `isContentEditable`): Toggles `isMasterPaused`.
  - `Escape` (outside inputs when `isMasterPaused === true`): Resumes gameplay.
- **Desktop System Tray & Close Intercept (`src-tauri/src/lib.rs`):** On non-iOS targets, `TrayIconBuilder` registers a menu-bar icon with `Show Dashboard` (`unminimize`, `show`, `set_focus`) and `Quit Hello Party Quest` (`app.exit(0)`). `on_window_event` intercepts `WindowEvent::CloseRequested` on all windows (`main` and `projector`), calling `window.hide()` and `api.prevent_close()` so closing the window never drops live USB/BLE connections.

## 4. Configuration & Persistence
| Setting / Config | Location | Value / Default | Notes |
| :--- | :--- | :--- | :--- |
| Bundle Identifier | `tauri.conf.json` / `project.yml` | `com.levshitsvv.quest-hub` | Product name: `Hello Party Quest` (`v0.1.7`). |
| Default Window Size | `tauri.conf.json` | `800×600` (`main`), `1024×768` (`projector`) | Resizable desktop `WebviewWindow`s. |
| `isSidebarOpen` / `Console` | `App.tsx` / `Console.tsx` | `true` / `defaultCollapsed = true` | Ephemeral session UI state. |

## 5. Technical Architecture
```mermaid
flowchart TD
  Entry["main.tsx -> App.tsx"] --> Check{"?view=projector"}
  Check -->|"true"| Proj["ProjectorView"]
  Check -->|"false"| Shell["Operator Shell (100dvh, overflow-hidden)"]
  Shell --> Top["IpadToolbar (Sidebar, Pause, Test Mode, EN/RU)"]
  Shell --> Left["Sidebar (w-80: Port/BLE, Projector, Teams, Settings)"]
  Shell --> Main["Main Scroll Area (ModeSelector, RoundControlCenter, DeviceGrid)"]
  Shell --> Bottom["Console Drawer (Live Serial/BLE Logs)"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `questHub`, `appSubtitle`, `toggleSidebar`, `pauseGame`, `resumeGame`, `testMode`, `liveSerialConsole`, `verboseLogs`, `clearLogs`.

## 7. Limitations & Edge Cases
- **Projector Runs Operator Hooks ([TD-010](../../technical-debt.md)):** Because `if (isProjector)` returns *after* `useSerialConnection`, `useTeamManager`, `useButtonBox`, and `useAccessibilityPermission` run in `App.tsx`, opening the projector window also mounts operator polling hooks.
- **Touch Target Sizes, Uncapped Logs & Residual Raw Strings ([TD-013](../../technical-debt.md)):** Several compact icon buttons fall below Apple's `44×44 pt` iPadOS HIG minimum, `logs[]` in `useSerialConnection` grows uncapped during long verbose sessions, `sidebar-header.tsx` / `sidebar-info-section.tsx` remain on disk as unused legacy files, and a few attributes (`title="Switch Language"`, `aria-label="Expand Console"`, `"ago"`/`"назад"`) are hardcoded.
- **Compact Default Desktop Window (`800×600`):** With `Sidebar` (`320 px`) open, the initial `800 px` desktop window leaves `480 px` for `DeviceGrid` until resized.

## 8. Acceptance Checklist
- [ ] Pressing `⌘B` / `Ctrl+B` or tapping the top-left button smoothly collapses and expands `Sidebar` on both macOS and iPadOS.
- [ ] Respecting iPadOS safe areas keeps `IpadToolbar` clear of the top status bar and `Console` clear of the bottom Home indicator in landscape and Split View.
- [ ] Clicking the macOS red window close button hides `Hello Party Quest` to the menu-bar tray while keeping USB/BLE connections alive; choosing `Show Dashboard` restores it.
- [ ] Expanding `Live Serial Console` displays timestamped system events and toggles raw `RX:` lines via `Verbose Logs`.
