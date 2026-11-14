# Projector Display — Implementation Memory

**Docs:** [EN](../../en/features/07-projector-display.md) · [RU](../../ru/features/07-projector-display.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Spectator-only companion screen (`index.html?view=projector`) rendering live mode state, active team spotlight, custom event branding, wallpaper, zoom scaling (`1.0x`–`3.0x`), and Master Pause overlays without exposing operator controls. On desktop (macOS/Windows/Linux), Tauri opens a secondary `WebviewWindow` (`projector`) synchronized via same-origin `BroadcastChannel("quest-hub-sync")`. On iPadOS, `ExternalDisplaySceneDelegate` / `ExternalDisplayView` / `ExternalDisplayManager.swift` drive an external USB-C/HDMI/AirPlay `UIWindowScene` + `WKWebView` (strictly never presenting on the built-in iPad screen) and bridge state across isolated `WKWebView` instances via `WKScriptMessageHandler` + base64 `evaluateJavaScript` → `window.postMessage`.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | None |
| Native (Rust) | `host-app/src-tauri/src/lib.rs` | `open_projector_window`, `has_external_display`, `is_ios`; FFI imports `open_ios_projector_view`, `is_external_screen_connected` |
| Native (Swift/ObjC++) | `host-app/src-tauri/gen/apple/Sources/quest-hub/{ExternalDisplayManager,ExternalDisplaySceneDelegate,ExternalDisplayView}.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/main.mm`, `host-app/src-tauri/gen/apple/Sources/quest-hub/bindings/bindings.h` | `ExternalDisplayManager`, `ExternalDisplaySceneDelegate`, `ExternalDisplayView`, `WeakScriptMessageHandler`, `attachBridgeToMainWebViewWithRetry()`, `@_cdecl("open_ios_projector_view")`, `@_cdecl("is_external_screen_connected")` (AirPlay & HDMI screens go through external `UIWindowScene`; strictly never presents on built-in iPad screen) |
| Hooks / services | `host-app/src/hooks/projector/syncChannel.ts`, `host-app/src/hooks/projector/useProjectorBroadcaster.ts`, `host-app/src/hooks/projector/useProjectorReceiver.ts`, `host-app/src/hooks/useProjectorSettings.ts`, `host-app/src/hooks/infra/useExternalDisplay.ts` | `ProjectorSyncPayload`, `useProjectorBroadcaster` (stamps `v: 2`), `useProjectorReceiver`, `parseStateSyncMessage` (rejects `gameState` with `v !== 2`), `createSyncChannel`, `postWebKitProjectorSync`, `postWebKitRequestSync`, `useProjectorSettings` (5 synced `StorageKey.Projector*` settings), `useExternalDisplay`, `window.webkit.messageHandlers.projectorSync` / `requestProjectorSync`, `window.__PROJECTOR_LAST_STATE__` |
| Components & registry | `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/components/ProjectorView/projector-header.tsx`, `host-app/src/components/Sidebar/sidebar-port-section.tsx`, `host-app/src/modes/registry.ts`, `host-app/src/components/modes/*/presenter-view.tsx` | Spectator root & thin `ProjectorView` (`137` lines, 2 props: `snapshot`, `display`; `w-full` layout & `text-zinc-400` footer for `UX-006`) delegating to `MODE_REGISTRY[mode] ?? MODE_REGISTRY[OperatingMode.Simple]` (`Presenter` + `selectProjectorSlice(snapshot)`), header banner, launcher button & external display status check, `11` lazy `presenter-view` chunks (`ProjectorApp` does not bundle `admin-controls` or `defaultMovies`) |
| Styling | `host-app/src/index.css` | `html.projector-view` / `html[data-view="projector"]` (`font-size: 200%`), `@media (prefers-reduced-motion: reduce)` CSS utility disabling (`UX-005`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `ProjectorZoomPreset` (`Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`), `ProjectorTauriEvent`, `CommonGameStateSync`, per-mode `*SyncState`, `GameStateSync` (`v: 2`), `ProjectorSnapshot` |
| i18n | `host-app/src/hooks/useI18n.ts` | `openProjector*`, `projector*`, `presetFit`, `preset100`, `presetFill`, `externalDisplay*`, `gamePaused*` |
| Persistence | `localStorage` (`useProjectorSettings`) | `StorageKey.ProjectorZoom`, `StorageKey.ProjectorTitle`, `StorageKey.ProjectorBg`, `StorageKey.ProjectorShowHeader`, `StorageKey.ProjectorShowFooter` |
| Tests | `host-app/src/test/usePersistentState.test.ts`, `host-app/src/test/useProjectorSync.test.tsx`, `host-app/src/test/useInfraUi.test.tsx` | `useProjectorSettings` persistence/legacy tests, broadcaster/receiver `BroadcastChannel` + throttle + WebKit bridge tests, `useExternalDisplay` tests |

## 3. Key Flows

### 3.1. Opening the Projector Window (Desktop vs iPadOS)
1. Operator clicks **Open Projector Screen** in `host-app/src/components/Sidebar/sidebar-port-section.tsx` → `invoke("open_projector_window")`.
2. **Desktop (`#[cfg(not(target_os = "ios"))]`)**: `lib.rs` focuses existing `"projector"` `WebviewWindow` or builds a new `1024×768` window loading `index.html?view=projector`.
3. **iPadOS (`#[cfg(target_os = "ios")]`)**: `lib.rs` calls C FFI `open_ios_projector_view("index.html?view=projector")` → `ExternalDisplayManager.shared.openProjectorView`:
   - Attaches `WeakScriptMessageHandler` (`projectorSync`, `requestProjectorSync`) via `attachBridgeToMainWebViewWithRetry()` to the main Tauri `WKWebView`.
   - Uses `ExternalDisplaySceneDelegate` / `ExternalDisplayView` bound to an external USB-C/HDMI/AirPlay `UIWindowScene` (`!= UIScreen.main`), strictly never presenting on the built-in iPad screen.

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
- **Single bundle, view-split root:** `App.tsx` checks `isProjectorView()` (`?view=projector`) and renders `<ProjectorApp />` exclusively (receiving state passively via `useProjectorReceiver` without mounting `OperatorApp` serial/BLE/macro/hotkey hooks or bundling `admin-controls` / `defaultMovies`).
- **Single-layer root `fontSize` zoom (`TD-005` Resolved):** `ProjectorApp.tsx` sets `document.documentElement.style.fontSize = "${(synced.projectorZoom || 2) * 100}%"` (scaling `rem` units once without `.projector-canvas` `transform: scale` compounding), and `ProjectorView.tsx` uses `w-full` (`UX-006`).
- **Safe-area & overscan padding:** `ProjectorView` pads all four edges with `max(2rem, env(safe-area-inset-*, 0px))`.
- **Capabilities Note:** Tauri ACL `host-app/src-tauri/capabilities/default.json` scopes permissions to `"windows": ["main"]`; the projector window therefore must not invoke privileged Tauri commands directly and receives all state passively via `useProjectorReceiver`.

## 5. Decisions
- **`WeakScriptMessageHandler` wrapper in Swift:** `WKUserContentController.add(_:name:)` strongly retains its handler; wrapping `ExternalDisplayManager` in `WeakScriptMessageHandler` prevents retain cycles and removes duplicate handlers cleanly on re-open (see [`decisions.md`](../decisions.md)).
- **Base64 transport into `evaluateJavaScript`:** Encoding JSON as base64 before injecting into `externalWebView` prevents quote/newline escaping corruption from arbitrary team names, movie synopses, or base64 background wallpapers.

## 6. Gotchas & Known Limitations
- **Resolved items:** `TD-005` compounded zoom (`ProjectorApp.tsx` now scales via root `fontSize` only), `gamePausedTitle` missing i18n key (`ProjectorView.tsx` uses `t("gamePaused")`), `UX-005` reduced-motion CSS (`index.css`), `UX-006` `w-full` & `text-zinc-400` contrast, and projector-window host polling (eliminated by `<ProjectorApp />` split) are resolved.
- **Unused `ProjectorTauriEvent.ExternalScreenChanged` enum:** `enums.ts` defines `ExternalScreenChanged = "external-screen-changed"`, whereas `ExternalDisplayManager.swift` and `sidebar-port-section.tsx` actually use a DOM `CustomEvent` named `"external_display_changed"`.
- **`preset100` maps to `1.5`:** `ProjectorZoomPreset.Normal = 1.5` corresponds to the `"100%"` zoom preset key (`preset100`).

## 7. Extension Points
- **Adding mode-specific projector state:** Add fields to `CommonGameStateSync` or a per-mode `*SyncState` slice on `GameStateSync` (`v: 2`, `host-app/src/modes/types.ts`), emit them via `useModeBridge` in the mode's `AdminControls`, expose them in `selectProjectorSlice(snap)` (`host-app/src/modes/registry.ts`), and render them in `host-app/src/components/modes/<slug>/presenter-view.tsx` (no changes needed in `ProjectorView.tsx`, `host-app/src/hooks/projector/syncChannel.ts`, or `ExternalDisplayManager.swift` since `gameState` is serialized as a single `v: 2` object).

_Last curated: 2026-11-14 (TD-005 resolved, UX-005/006 projector polish & ExternalDisplaySceneDelegate sync)_
