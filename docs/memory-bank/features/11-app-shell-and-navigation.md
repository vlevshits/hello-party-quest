# App Shell & Navigation — Implementation Memory

**Docs:** [EN](../../en/features/11-app-shell-and-navigation.md) · [RU](../../ru/features/11-app-shell-and-navigation.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Single-bundle React 19 + Tauri v2 host shell (`main.tsx` → `App.tsx`) serving both the operator dashboard and the spectator projector view via URL query routing (`?view=projector`), across macOS desktop and iPadOS. The operator shell combines a safe-area-aware top toolbar (`IpadToolbar`), a collapsible `320px` (`w-80`) left hardware/settings drawer (`Sidebar` toggled via `⌘B`/`Ctrl+B`), a central scrollable workspace (`AccessibilityPermissionBanner` + `DeviceGrid`), and a collapsible bottom live serial/BLE log dock (`Console` → `ConsoleViewer`). On desktop, `src-tauri/src/lib.rs` adds a native system tray icon and intercepts window close requests to hide windows to the tray rather than quitting.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Native (Rust — window & tray) | `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/tauri.conf.json` | `set_macos_dock_icon`, `TrayIconBuilder` (`show` / `quit` menu), `on_window_event` (`CloseRequested` → `prevent_close` + `hide`), `open_projector_window` |
| Entrypoint & root state | `host-app/src/main.tsx`, `host-app/src/App.tsx` | `?view=projector` query check; orchestrates `useSerialConnection`, `useTeamManager`, `useButtonBox`, `useAccessibilityPermission`, `useProjectorSync`, global `Space` & `⌘B` shortcuts |
| Top navigation bar | `host-app/src/components/IpadToolbar.tsx` | Unified top bar on BOTH Mac and iPad: sidebar toggle, app title, connection status pill, Master Pause (`Space`), Test Mode toggle, EN/RU toggle |
| Left collapsible rail | `host-app/src/components/Sidebar.tsx`, `host-app/src/components/Sidebar/sidebar-port-section.tsx` | `w-80` hardware connection panel (USB Serial / BLE tabs, port/device selector, rescan, connect, ping age, Open Projector) + quick modal triggers (Teams, Settings) |
| Legacy unused sidebar files | `host-app/src/components/Sidebar/sidebar-header.tsx`, `host-app/src/components/Sidebar/sidebar-info-section.tsx` | Unreferenced leftovers on disk after header/controls moved into `IpadToolbar` |
| Central workspace | `host-app/src/components/AccessibilityPermissionBanner.tsx`, `host-app/src/components/DeviceGrid.tsx` | Scrollable operator canvas (`ModeSelector`, `RoundControlCenter`, `TeamTurnBanner` / `QuickAssignmentToolbar`, 3-col `DeviceCard` grid) |
| Bottom console dock | `host-app/src/components/Console.tsx`, `host-app/src/components/ui/display/console-viewer.tsx` | Collapsible terminal log (`defaultCollapsed = true`), log count badge, `Verbose Logs` filter (`showRawLogs`), Clear action |
| Modals | `host-app/src/components/TeamManager/TeamManagerModal.tsx`, `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/components/RoundControlCenter/StageLeaderboardModal.tsx` | Portal/fixed overlays triggered from `Sidebar` and `RoundControlCenter` |
| i18n | `host-app/src/hooks/useI18n.ts` | `questHub`, `appSubtitle`, `toggleSidebar`, `pauseGame`/`resumeGame`, `testMode`, `usbSerial`, `bluetoothLe`, `liveSerialConsole`, `verboseLogs` |
| Tests | — | None yet |

## 3. Key Flows

### 3.1. Dual-Window Entrypoint Routing (`?view=projector`)
1. `host-app/src/main.tsx` mounts `<App />` inside `<React.StrictMode>` for every WebView instance.
2. `App.tsx` evaluates `new URLSearchParams(window.location.search).get("view") === "projector"` once on render.
3. Note: hooks in `App.tsx` (`useSerialConnection`, `useTeamManager`, `useButtonBox`, `useAccessibilityPermission`, `useProjectorSync(isProjectorMode, ...)`) still initialize above the `if (isProjectorMode)` branch, so `useProjectorSync` runs in receiver mode when `isProjectorMode === true` and returns `<ProjectorView />` before mounting the operator shell.

### 3.2. Mac vs iPad Layout & Transport Adaptation
1. **Viewport & safe areas:** Root container uses `h-screen min-h-[100dvh] w-screen overflow-hidden` with `env(safe-area-inset-left/right)` on `App.tsx`, `env(safe-area-inset-top)` on `IpadToolbar.tsx`, and `env(safe-area-inset-bottom)` on `Console.tsx` for iPad status bar and Home indicator clearance.
2. **Transport selector & Projector launcher:** `SidebarPortSection` (`host-app/src/components/Sidebar/sidebar-port-section.tsx`) detects iPadOS/iOS via user-agent + multi-touch Mac heuristic (`isIosDevice()`), hiding the USB Serial / Bluetooth segmented switcher and locking `useSerialConnection` to BLE mode (`"ble"`). It renders the `openProjector` button on **all** platforms (opening the secondary desktop window on macOS, or `ExternalDisplayManager` external screen / modal fallback on iPadOS) and shows an inline `{t("externalDisplayRequired")}` HDMI/AirPlay helper hint below it when `isIos && !hasExternalDisplay`.
3. **Global keyboard shortcuts (`App.tsx`):** `keydown` listener ignores `INPUT`, `TEXTAREA`, and `isContentEditable` targets; `⌘B` / `Ctrl+B` toggles `isSidebarOpen`, `Space` (`e.code === "Space" || e.key === " "`, without checking `!e.repeat` or active round state) calls `toggleMasterPause()`, and `Escape` calls `toggleMasterPause()` to resume when `isMasterPaused` is true.

### 3.3. Desktop Tray & Window Close Intercept
1. On non-iOS targets, `host-app/src-tauri/src/lib.rs` builds a `TrayIconBuilder` menu with `"show"` (`Show Dashboard` → `unminimize`, `show`, `set_focus` on `"main"`) and `"quit"` (`std::process::exit(0)`).
2. `on_window_event` intercepts `tauri::WindowEvent::CloseRequested` for **every** window, calling `window.hide()` and `api.prevent_close()` so clicking the macOS red close button hides the window to the menu bar instead of terminating active USB/BLE sessions.

## 4. Invariants & Business Rules
- **Single scroll container:** `body` and root shell lock `overflow: hidden`; only the central `DeviceGrid` wrapper (`flex-1 overflow-y-auto`) and internal modal/console scroll regions scroll, preventing rubber-band viewport bounce on iPadOS.
- **Pause propagation:** `isMasterPaused` in `App.tsx` simultaneously dims/pulses the toolbar Resume button, passes `isPaused` into `DeviceGrid` → `RoundControlCenter` / mode hooks, and broadcasts `isPaused` to `ProjectorView` for the full-screen pause overlay.

## 5. Decisions
- **Unified `IpadToolbar` across Mac and iPad:** Despite its filename, `IpadToolbar` serves as the single top navigation bar on all platforms, replacing the older `SidebarHeader` and `SidebarInfoSection` components so sidebar collapse (`⌘B`) never hides Master Pause, Test Mode, or connection status (see [`decisions.md`](../decisions.md)).
- **Query-parameter routing (`?view=projector`) over a router library:** With only two top-level views, `URLSearchParams` avoids adding `react-router` while working identically in Tauri desktop windows and iOS external `WKWebView` scenes.

## 6. Gotchas & Known Limitations
- **Projector window runs operator hooks in background:** Because `if (isProjectorMode) return <ProjectorView ... />` sits *after* `useSerialConnection`, `useTeamManager`, `useButtonBox`, and `useAccessibilityPermission` in `host-app/src/App.tsx`, the projector WebView also mounts those hooks (polling `list_ports`, `get_connected_boxes`, and `has_accessibility_permission` unnecessarily) even though its UI only renders `receiverState` from `useProjectorSync` (see [`gotchas.md`](../gotchas.md)).
- **Default desktop window size (`800×600`):** `host-app/src-tauri/tauri.conf.json` opens `"main"` at `800×600`, leaving only `480px` for `DeviceGrid` when the `320px` (`w-80`) `Sidebar` is expanded until the user resizes the window.
- **Dead sidebar subcomponents & raw strings:** `sidebar-header.tsx` and `sidebar-info-section.tsx` are dead code; `IpadToolbar.tsx` (`title="Switch Language"`), `console-viewer.tsx` (`aria-label="Expand Console"`), and `sidebar-port-section.tsx` (`language === "ru" ? "назад" : "ago"`) contain hardcoded strings bypassing `useI18n` dictionaries.

## 7. Extension Points
- **Split `<ProjectorApp />` from `<OperatorApp />` in `App.tsx`:** Check `?view=projector` in a lightweight wrapper component *before* calling operator-only hooks (`useSerialConnection`, `useButtonBox`, `useTeamManager`, `useAccessibilityPermission`) to eliminate duplicate Tauri IPC polling in spectator WebViews.
- **Clean up dead sidebar files & raise default desktop window dimensions:** Remove `sidebar-header.tsx` / `sidebar-info-section.tsx` and bump `tauri.conf.json` `"main"` default size (e.g., `1280×820`, `minWidth: 960`).

_Last curated: 2026-11-11 (spec-writer memory notes sync)_
