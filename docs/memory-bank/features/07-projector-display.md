# Projector Display — Implementation Memory

**Docs:** [EN](../../en/features/07-projector-display.md) · [RU](../../ru/features/07-projector-display.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Spectator-only companion screen (`index.html?view=projector`) rendering live mode state, active team spotlight, custom event branding, wallpaper, zoom scaling (`1.0x`–`3.0x`), and Master Pause overlays without exposing operator controls. On desktop (macOS/Windows/Linux), Tauri opens a secondary `WebviewWindow` (`projector`) synchronized via same-origin `BroadcastChannel("quest-hub-sync")`. On iPadOS, Rust FFI delegates to `ExternalDisplayManager.swift`, which attaches a dedicated `UIWindow` + `WKWebView` to an external USB-C/HDMI/AirPlay `UIScreen` (or falls back to a full-screen modal preview on the iPad) and bridges state across isolated `WKWebView` instances via `WKScriptMessageHandler` + base64 `evaluateJavaScript` → `window.postMessage`.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | None |
| Native (Rust) | `host-app/src-tauri/src/lib.rs` | `open_projector_window`, `has_external_display`, `is_ios`; FFI imports `open_ios_projector_view`, `is_external_screen_connected` |
| Native (Swift/ObjC++) | `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/main.mm`, `host-app/src-tauri/gen/apple/Sources/quest-hub/bindings/bindings.h` | `ExternalDisplayManager`, `WeakScriptMessageHandler`, `@_cdecl("open_ios_projector_view")`, `@_cdecl("is_external_screen_connected")` (note: there is no separate `AirPlayManager.swift`; AirPlay & HDMI screens both go through `ExternalDisplayManager`) |
| Hooks / services | `host-app/src/hooks/projector/syncChannel.ts`, `host-app/src/hooks/projector/useProjectorBroadcaster.ts`, `host-app/src/hooks/projector/useProjectorReceiver.ts`, `host-app/src/hooks/useProjectorSettings.ts`, `host-app/src/hooks/infra/useExternalDisplay.ts` | `ProjectorSyncPayload`, `useProjectorBroadcaster` (stamps `v: 2`), `useProjectorReceiver`, `parseStateSyncMessage` (rejects `gameState` with `v !== 2`), `createSyncChannel`, `postWebKitProjectorSync`, `postWebKitRequestSync`, `useProjectorSettings` (5 synced `StorageKey.Projector*` settings), `useExternalDisplay`, `window.webkit.messageHandlers.projectorSync` / `requestProjectorSync`, `window.__PROJECTOR_LAST_STATE__` |
| Components & registry | `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/components/ProjectorView/projector-header.tsx`, `host-app/src/components/Sidebar/sidebar-port-section.tsx`, `host-app/src/modes/registry.ts`, `host-app/src/components/modes/*/presenter-view.tsx` | Spectator root & thin `ProjectorView` (`137` lines, 2 props: `snapshot`, `display`) delegating to `MODE_REGISTRY[mode] ?? MODE_REGISTRY[OperatingMode.Simple]` (`Presenter` + `selectProjectorSlice(snapshot)`), header banner, launcher button & external display status check, `11` lazy `presenter-view` chunks (`ProjectorApp` does not bundle `admin-controls` or `defaultMovies`) |
| Styling | `host-app/src/index.css` | `html.projector-view` / `html[data-view="projector"]` (`font-size: 200%`), `.projector-canvas` (`transform: scale(var(--projector-scale, 1))`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `ProjectorZoomPreset` (`Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`), `ProjectorTauriEvent`, `CommonGameStateSync`, per-mode `*SyncState`, `GameStateSync` (`v: 2`), `ProjectorSnapshot` |
| i18n | `host-app/src/hooks/useI18n.ts` | `openProjector*`, `projector*`, `presetFit`, `preset100`, `presetFill`, `externalDisplay*`, `gamePaused*` |
| Persistence | `localStorage` (`useProjectorSettings`) | `StorageKey.ProjectorZoom`, `StorageKey.ProjectorTitle`, `StorageKey.ProjectorBg`, `StorageKey.ProjectorShowHeader`, `StorageKey.ProjectorShowFooter` |
| Tests | `host-app/src/test/usePersistentState.test.ts`, `host-app/src/test/useProjectorSync.test.tsx`, `host-app/src/test/useInfraUi.test.tsx` | `useProjectorSettings` persistence/legacy tests, broadcaster/receiver `BroadcastChannel` + throttle + WebKit bridge tests, `useExternalDisplay` tests |

## 3. Key Flows

### 3.1. Opening the Projector Window (Desktop vs iPadOS)
1. Operator clicks **Open Projector Screen** in `host-app/src/components/Sidebar/sidebar-port-section.tsx` → `invoke("open_projector_window")`.
2. **Desktop (`#[cfg(not(target_os = "ios"))]`)**: `lib.rs` focuses existing `"projector"` `WebviewWindow` or builds a new `1024×768` window loading `index.html?view=projector`.
3. **iPadOS (`#[cfg(target_os = "ios")]`)**: `lib.rs` calls C FFI `open_ios_projector_view("index.html?view=projector")` → `ExternalDisplayManager.shared.openProjectorView`:
   - Attaches `WeakScriptMessageHandler` (`projectorSync`, `requestProjectorSync`) to the main Tauri `WKWebView`.
   - Checks `UIScreen.screens` and connected `UIWindowScene`s for a screen `!= UIScreen.main`.
   - **External HDMI/AirPlay found:** Creates a borderless `UIWindow` bound to the external `UIWindowScene`/`UIScreen` and loads `index.html?view=projector` (via dev HTTP URL in dev mode or `loadFileURL` on bundled `dist/index.html` in release).
   - **No external screen:** Presents a `.fullScreen` modal `UIViewController` on the iPad with a floating native `"✕ Close Projector"` button.

### 3.2. Cross-Window State Synchronization (`useProjectorBroadcaster` / `useProjectorReceiver`)
1. **Desktop path:** `OperatorApp.tsx` calls `useProjectorBroadcaster(syncPayload)` (`host-app/src/hooks/projector/useProjectorBroadcaster.ts`), which opens one long-lived `BroadcastChannel("quest-hub-sync")` (`createSyncChannel` in `host-app/src/hooks/projector/syncChannel.ts`) on mount and posts `{ type: SyncMessageType.StateSync, state: payload }` whenever mode, boxes, connection, language, projector settings, or `gameState` changes — throttled to `<= 10 Hz` (`100 ms` trailing edge). When `ProjectorApp.tsx` mounts `useProjectorReceiver`, it posts `{ type: SyncMessageType.RequestSync }` and `useProjectorBroadcaster` replies immediately with `latestPayloadRef.current` (`useLatest`), updating receiver state via `useReducer`.
2. **iPadOS native bridge path:** Separate `WKWebView` instances (especially under `file://` in release builds) cannot rely on `BroadcastChannel`. `postWebKitProjectorSync` (`host-app/src/hooks/projector/syncChannel.ts`) caches `window.__PROJECTOR_LAST_STATE__ = payload` and calls `window.webkit.messageHandlers.projectorSync.postMessage(JSON.stringify(payload))`, while `useProjectorReceiver` calls `postWebKitRequestSync()` and listens on `window.addEventListener("message", ...)`.
3. `ExternalDisplayManager` caches `lastStateJson`, base64-encodes the UTF-8 JSON, and evaluates JS inside `externalWebView` that decodes it (`decodeURIComponent(escape(window.atob(...)))`) and dispatches `window.postMessage({ type: 'STATE_SYNC', state }, '*')`.
4. On initial projector load (`didFinish navigation` or `requestProjectorSync`), `ExternalDisplayManager` replays `lastStateJson` (or pulls `window.__PROJECTOR_LAST_STATE__` from the main `WKWebView`).

### 3.3. Dynamic External Screen Hot-Plug (iPadOS)
1. `ExternalDisplayManager` observes `UIScreen.didConnectNotification` and `UIScreen.didDisconnectNotification`.
2. Connect attaches the external window automatically; disconnect tears down `externalWebView`/`externalWindow`.
3. Both events dispatch `window.dispatchEvent(new CustomEvent('external_display_changed', { detail: { connected } }))` into the main `WKWebView`, updating `hasExternalDisplay` in `SidebarPortSection`.

## 4. Invariants & Business Rules
- **Single bundle, URL-switched root:** `App.tsx` checks `new URLSearchParams(window.location.search).get("view") === "projector"`. When `true`, it renders `<ProjectorView />` exclusively (no `IpadToolbar`, `Sidebar`, `Console`, or operator modals) while still running hooks in receiver mode.
- **Dual-layer zoom scaling:** In projector mode, `App.tsx` sets both `document.documentElement.style.fontSize = "${projectorZoom * 100}%"` (scaling `rem` units; default `projectorZoom = 2` → `200%`) **and** `--projector-scale: ${projectorZoom}` on `.projector-canvas` (`transform: scale(...)`), compounding layout and `rem` scale!
- **Safe-area & overscan padding:** `ProjectorView` pads all four edges with `max(2rem, env(safe-area-inset-*, 0px))`.
- **Capabilities Note:** Tauri ACL `host-app/src-tauri/capabilities/default.json` scopes permissions to `"windows": ["main"]`; the projector window therefore must not invoke privileged Tauri commands directly and receives all state passively via `useProjectorReceiver`.

## 5. Decisions
- **`WeakScriptMessageHandler` wrapper in Swift:** `WKUserContentController.add(_:name:)` strongly retains its handler; wrapping `ExternalDisplayManager` in `WeakScriptMessageHandler` prevents retain cycles and removes duplicate handlers cleanly on re-open (see [`decisions.md`](../decisions.md)).
- **Base64 transport into `evaluateJavaScript`:** Encoding JSON as base64 before injecting into `externalWebView` prevents quote/newline escaping corruption from arbitrary team names, movie synopses, or base64 background wallpapers.

## 6. Gotchas & Known Limitations
- **Broken Master Pause title i18n key (`gamePausedTitle`):** `ProjectorView.tsx` calls `t("gamePausedTitle")`, which does not exist in `useI18n.ts` (the defined key is `gamePaused`), rendering literal `"gamePausedTitle"` on the spectator screen when paused (see [`gotchas.md`](../gotchas.md)).
- **Compounded zoom math (`fontSize` × `transform: scale`):** Setting `projectorZoom` (e.g. `2.0`) sets root `font-size: 200%` AND `.projector-canvas { transform: scale(2) }`, resulting in an effective `4x` scale on `rem`-sized elements inside `.projector-canvas` (and `preset100` maps to `ProjectorZoomPreset.Normal = 1.5` despite its `"100%"` label).
- **Unused `ProjectorTauriEvent.ExternalScreenChanged` enum:** `enums.ts` defines `ExternalScreenChanged = "external-screen-changed"`, whereas `ExternalDisplayManager.swift` and `sidebar-port-section.tsx` actually use a DOM `CustomEvent` named `"external_display_changed"`.
- **Projector window still mounts host polling hooks:** Because `App()` calls `useSerialConnection()`, `useButtonBox()`, and `useAccessibilityPermission()` unconditionally before `if (isProjector)`, opening the desktop projector window also triggers port scans and Tauri IPC calls (which fail silently if capability-restricted to `"main"`).
- **Unlocalized Swift close button:** `ExternalDisplayManager.swift` hardcodes `"✕ Close Projector"` on the iPad modal fallback button.

## 7. Extension Points
- **Adding mode-specific projector state:** Add fields to `CommonGameStateSync` or a per-mode `*SyncState` slice on `GameStateSync` (`v: 2`, `host-app/src/modes/types.ts`), emit them via `useModeBridge` in the mode's `AdminControls`, expose them in `selectProjectorSlice(snap)` (`host-app/src/modes/registry.ts`), and render them in `host-app/src/components/modes/<slug>/presenter-view.tsx` (no changes needed in `ProjectorView.tsx`, `host-app/src/hooks/projector/syncChannel.ts`, or `ExternalDisplayManager.swift` since `gameState` is serialized as a single `v: 2` object).

_Last curated: 2026-11-13 (Phase 4 UI-T-040..042 mode kit, registry & GameStateSync v2)_
