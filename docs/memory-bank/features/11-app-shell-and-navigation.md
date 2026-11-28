# App Shell & Navigation — Implementation Memory

**Docs:** [EN](../../en/features/11-app-shell-and-navigation.md) · [RU](../../ru/features/11-app-shell-and-navigation.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Single-bundle React 19 + Tauri v2 host shell (`main.tsx` → `App.tsx`) serving both the operator dashboard and the spectator projector view via URL query routing (`?view=projector`), across macOS desktop and iPadOS. The operator shell combines a safe-area-aware top toolbar (`IpadToolbar`), a collapsible `320px` (`w-80`) left hardware/settings drawer (`Sidebar` toggled via `⌘B`/`Ctrl+B`), a central scrollable workspace (`AccessibilityPermissionBanner` + `DeviceGrid`), and a collapsible bottom live serial/BLE log dock (`Console` → `ConsoleViewer`). On desktop, `src-tauri/src/lib.rs` adds a native system tray icon and intercepts window close requests to hide windows to the tray rather than quitting.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Native (Rust — window & tray) | `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/tauri.conf.json` | `set_macos_dock_icon`, `TrayIconBuilder` (`show` / `quit` menu), `on_window_event` (`CloseRequested` → `prevent_close` + `hide`), `open_projector_window` |
| Entrypoint & root state | `host-app/src/main.tsx`, `host-app/src/App.tsx`, `host-app/src/components/App/OperatorApp.tsx`, `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/lib/appView.ts` | CSP-safe synchronous `applyInitialTheme()` before `ReactDOM.createRoot` + `ThemeProvider` → `I18nProvider` → `ToastProvider` → `App` in `main.tsx`; `isProjectorView()` routes to lazy `OperatorApp` (`116` lines, 0 `useState`, `AppProviders` + `ProjectorSyncBridge` + `ModalHost` + `OperatorShell`) or `ProjectorApp` inside `ErrorBoundary` + `Suspense` |
| Contexts & session hooks | `host-app/src/contexts/{ThemeContext,ConnectionContext,DevicesContext,TeamsContext,GameSessionContext,ShellUiContext,SettingsContext,I18nContext}.tsx`, `host-app/src/hooks/session/{useMacroGate,useMasterPause,useModeSwitch,useStageTurnRecorder}.ts` | `ThemeProvider`/`useTheme` (`StorageKey.Theme`, `sync: true`), frequency-separated state/actions contexts, `GameStateStore` (`v: 2`, merges `common`) + `useGameState(selector)`, `useStageTurnRecorder` (extracted from `RoundControlCenter`), `ShellUiContext` (`isSidebarOpen`, `openModal: ModalId \| null`), global `Space` / `⌘B` / `Escape` hotkeys via `useGlobalHotkeys` |
| Top navigation bar | `host-app/src/components/IpadToolbar.tsx` | Unified prop-free top bar on BOTH Mac and iPad: sidebar toggle, app title, connection status pill, Master Pause (`Space`), Test Mode toggle, EN/RU Language switcher, and Theme Switcher (`Sun`/`Moon`, `min-h-11 min-w-11`, dynamic `aria-label`, no `aria-pressed`) immediately next to the Language switcher |
| Left collapsible rail | `host-app/src/components/Sidebar.tsx`, `host-app/src/components/Sidebar/sidebar-port-section.tsx`, `host-app/src/components/ProjectorView/projector-zoom-control.tsx` | Prop-free `w-80` hardware connection panel (USB Serial / BLE tabs, port/device selector, rescan, connect, ping age, desktop-only Open Projector button, iOS external display `StatusBadge` + hint, compact `ProjectorZoomControl`) + quick modal triggers (Teams, Settings) |
| Legacy unused sidebar files | `host-app/src/components/Sidebar/sidebar-header.tsx`, `host-app/src/components/Sidebar/sidebar-info-section.tsx` | Unreferenced leftovers on disk after header/controls moved into `IpadToolbar` |
| Central workspace | `host-app/src/components/AccessibilityPermissionBanner.tsx`, `host-app/src/components/DeviceGrid.tsx`, `host-app/src/components/ModeSelector.tsx`, `host-app/src/components/RoundControlCenter.tsx` | Prop-free scrollable operator canvas (`ModeSelector`, `RoundControlCenter` 82 lines via `MODE_REGISTRY` + `useStageTurnRecorder`, `TeamTurnBanner` / `QuickAssignmentToolbar`, responsive `DeviceCard` grid) |
| Bottom console dock | `host-app/src/components/Console.tsx`, `host-app/src/components/ui/composite/console-viewer.tsx` | Collapsible terminal log (`defaultCollapsed = true`), `min-h-11 min-w-11` toggle with `aria-expanded`, log count badge, `Verbose Logs` filter (`showRawLogs`), Clear action |
| Modals | `host-app/src/components/TeamManager/TeamManagerModal.tsx`, `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/components/RoundControlCenter/StageLeaderboardModal.tsx` | Lazy-rendered via `ModalHost` (`ShellUiContext` `openModal`) |
| i18n | `host-app/src/i18n/en/common.ts`, `host-app/src/i18n/ru/common.ts`, `host-app/src/hooks/useI18n.ts` | `questHub`, `appSubtitle`, `toggleSidebar`, `pauseGame`/`resumeGame`, `testMode`, `switchLanguage`, `switchToLightTheme`, `switchToDarkTheme`, `usbSerial`, `bluetoothLe`, `liveSerialConsole`, `verboseLogs` |
| Tests | `host-app/src/test/themeContext.test.tsx`, `host-app/src/test/gameSessionShellContext.test.tsx`, `host-app/src/test/settingsContext.test.tsx`, `host-app/src/test/i18nContext.test.tsx`, `host-app/src/test/sidebarPortSection.test.tsx` | Unit tests for `ThemeProvider`/`applyInitialTheme` (`4` tests), `GameSessionProvider` (`useGameState` selector), `ShellUiProvider`, `SettingsProvider`, `I18nProvider`, and `SidebarPortSection` (`4` tests) |

## 3. Key Flows

### 3.1. Dual-Window Entrypoint Routing (`?view=projector`) & Theme Bootstrap
1. `host-app/src/main.tsx` calls `applyInitialTheme()` synchronously before React mounts (reading `StorageKey.Theme` with `ThemeMode.Dark` fallback and setting `html.dark` / `data-theme`, avoiding inline `<script>` under Tauri's CSP — see `ADR-022`), checks `isProjectorView()` to add `projector-view` / `data-view={AppView.Projector}`, and mounts `<ThemeProvider><I18nProvider><ToastProvider><App /></ToastProvider></I18nProvider></ThemeProvider>` inside `<React.StrictMode>`.
2. `App.tsx` calls `isProjectorView()` (`host-app/src/lib/appView.ts`) and renders either lazy `<ProjectorApp />` or `<OperatorApp />` inside `<ErrorBoundary>` + `<Suspense>`.
3. Operator-only hooks (`useSerialConnection`, `useTeamManager`, `useButtonBox`, `useAccessibilityPermission`) live inside `OperatorApp.tsx`, so projector WebViews never poll desktop/BLE IPCs.

### 3.2. Mac vs iPad Layout & Transport Adaptation
1. **Viewport & safe areas:** Root container uses `h-screen min-h-[100dvh] w-screen overflow-hidden` with `env(safe-area-inset-left/right)` on `App.tsx`, `env(safe-area-inset-top)` on `IpadToolbar.tsx`, and `env(safe-area-inset-bottom)` on `Console.tsx` for iPad status bar and Home indicator clearance.
2. **Transport selector, Projector launcher & Zoom control:** `SidebarPortSection` (`host-app/src/components/Sidebar/sidebar-port-section.tsx`) checks `usePlatform().isIos` and `useExternalDisplay()`, hiding the USB Serial / Bluetooth segmented switcher on iPadOS/iOS (locking `useSerialConnection` to BLE mode) and hiding the **Open Projector Screen** button on iOS (where iPadOS auto-presents the external display scene). On iOS it displays the external display `StatusBadge` and an inline `{t("externalDisplayRequired")}` hint when `!hasExternalDisplay`; on all platforms it embeds `<ProjectorZoomControl compact />` (`host-app/src/components/ProjectorView/projector-zoom-control.tsx`) wired to `SettingsContext`.
3. **Global keyboard shortcuts (`App.tsx`):** `keydown` listener ignores `INPUT`, `TEXTAREA`, and `isContentEditable` targets; `⌘B` / `Ctrl+B` toggles `isSidebarOpen`, `Space` (`e.code === "Space" || e.key === " "`, without checking `!e.repeat` or active round state) calls `toggleMasterPause()`, and `Escape` calls `toggleMasterPause()` to resume when `isMasterPaused` is true.

### 3.3. Desktop Tray & Window Close Intercept
1. On non-iOS targets, `host-app/src-tauri/src/lib.rs` builds a `TrayIconBuilder` menu with `"show"` (`Show Dashboard` → `unminimize`, `show`, `set_focus` on `"main"`) and `"quit"` (`std::process::exit(0)`).
2. `on_window_event` intercepts `tauri::WindowEvent::CloseRequested` for **every** window, calling `window.hide()` and `api.prevent_close()` so clicking the macOS red close button hides the window to the menu bar instead of terminating active USB/BLE sessions.

## 4. Invariants & Business Rules
- **Single scroll container:** `body` and root shell lock `overflow: hidden`; only the central `DeviceGrid` wrapper (`flex-1 overflow-y-auto`) and internal modal/console scroll regions scroll, preventing rubber-band viewport bounce on iPadOS.
- **Pause propagation:** `isMasterPaused` in `GameSessionContext` (`useMasterPause`) simultaneously dims/pulses the toolbar Resume button, feeds `useMacroGate`, and broadcasts `isPaused` via `ProjectorSyncBridge` to `ProjectorView` for the full-screen pause overlay.

## 5. Decisions
- **Unified `IpadToolbar` across Mac and iPad:** Despite its filename, `IpadToolbar` serves as the single top navigation bar on all platforms, replacing the older `SidebarHeader` and `SidebarInfoSection` components so sidebar collapse (`⌘B`) never hides Master Pause, Test Mode, or connection status (see [`decisions.md`](../decisions.md)).
- **Query-parameter routing (`?view=projector`) over a router library:** With only two top-level views, `URLSearchParams` avoids adding `react-router` while working identically in Tauri desktop windows and iOS external `WKWebView` scenes.

## 6. Gotchas & Known Limitations
- **Default desktop window size (`800×600`):** `host-app/src-tauri/tauri.conf.json` opens `"main"` at `800×600`, leaving only `480px` for `DeviceGrid` when the `320px` (`w-80`) `Sidebar` is expanded until the user resizes the window (see also minor `UX-015` in [2026-11-28-light-theme-ux-audit.md](../../ux-reviews/2026-11-28-light-theme-ux-audit.md)).
- **Dead sidebar subcomponents:** `sidebar-header.tsx` and `sidebar-info-section.tsx` are unreferenced dead code left on disk.

## 7. Extension Points
- **Clean up dead sidebar files & raise default desktop window dimensions:** Remove `sidebar-header.tsx` / `sidebar-info-section.tsx` and bump `tauri.conf.json` `"main"` default size (e.g., `1280×820`, `minWidth: 960`).

_Last curated: 2026-11-28 (ThemeProvider + applyInitialTheme in main.tsx, Theme Switcher in IpadToolbar)_
