# Projector Display

> **Status:** Implemented · **Code:** `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/hooks/projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts`, `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`, `host-app/src-tauri/gen/apple/Sources/quest-hub/{main.mm,ExternalDisplaySceneDelegate.swift,ExternalDisplayView.swift,ExternalDisplayManager.swift}` · **Related:** [01 Architecture](../01_architecture.md), [04 Setup & Build](../04_setup_and_build.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Spectator-only companion presentation view (`index.html?view=projector`) tailored for TVs, stage projectors, USB-C/Thunderbolt/HDMI monitors, and AirPlay receivers. On **macOS/desktop**, Tauri opens a secondary `1024×768` `"projector"` `WebviewWindow`; on **iPadOS**, a dedicated multi-scene `UIWindowScene` pipeline (`ExternalDisplaySceneDelegate` + SwiftUI `ExternalDisplayView`) renders `<ProjectorApp />` strictly on external displays without ever covering the operator's built-in iPad screen.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - On **macOS/desktop**, clicking **Open Projector Screen** (`openProjector`) in `SidebarPortSection` opens or focuses the secondary `"projector"` `WebviewWindow` (which can be closed cleanly at any time without quitting or hiding the main operator window).
  - On **iPadOS**, connecting a USB-C/Thunderbolt/HDMI display or starting AirPlay Screen Mirroring automatically spawns the external `UIWindowScene` and updates the sidebar indicator via `external_display_changed`. When no external display is connected (`!hasExternalDisplay`), the **Open Projector Screen** button is disabled and displays `externalDisplayRequired` (`"External display required (USB-C / AirPlay)"`) — there is intentionally **no** single-screen modal `UIViewController` fallback on the primary iPad display.
  - The **Projector** tab (`ProjectorTab.tsx`) in `GeneralSettingsModal` adjusts root zoom (`1.0×`–`3.0×` in `0.25×` increments plus `Fit 1.0×`, `1.5× (Standard)`, and `Fill 2.0×` presets), edits the spectator header title, toggles header/footer visibility, and uploads custom wallpapers.
- **Spectator Projector:** Mounts `<ProjectorApp />` → `<ProjectorView />` with optional `ProjectorHeader` (event title, mode badge, active team spotlight), the centered `.projector-canvas` hosting the active mode's `PresenterView`, optional status footer, edge-to-edge full-bleed framing (`overscanCompensation = .none`), and a full-screen blur overlay (`z-[120]`) during Master Pause.
- **Hardware Feedback:** None directly; renders synchronized `boxes` state, slim trivia media state, and round winners in real time.

## 3. Rules & Behaviour
- **Lazy Entrypoint Split (`App.tsx`):** `App.tsx` inspects `isProjectorView()` (`src/lib/appView.ts`, checking `new URLSearchParams(window.location.search).get("view") === "projector"`) before mounting hooks and lazy-loads `<ProjectorApp />` (`components/App/ProjectorApp.tsx`) vs `<OperatorApp />` (`components/App/OperatorApp.tsx`). `<ProjectorApp />` mounts **only** `SettingsProvider`, `useI18n`, `useTheme`, and `useProjectorReceiver` — zero serial/BLE, accessibility, or game-mode operator hooks run inside the projector WebView.
- **Single Root `html` `font-size` Zoom Scaling:** `<ProjectorApp />` sets `document.documentElement.classList.add("projector-view")`, `data-view="projector"`, and `document.documentElement.style.fontSize = "${(projectorZoom || 2) * 100}%"` (`100%`–`300%`), resetting to `""` on unmount. `.projector-canvas` applies **no** CSS `transform: scale(...)`, eliminating double-zoom compounding.
- **iPadOS Dedicated `UIWindowScene` Lifecycle (`gen/apple/`):**
  1. **`Info.plist` (`UIApplicationSceneManifest`):** Sets `UIApplicationSupportsMultipleScenes = true`, mapping `UIWindowSceneSessionRoleApplication` (`"Default Configuration"`) to `TaoSceneDelegate` and `UIWindowSceneSessionRoleExternalDisplayNonInteractive` (`"External Display Configuration"`) to `ExternalDisplaySceneDelegate`.
  2. **`main.mm` (`QuestHubInstallAppDelegateHook`):** Swizzles `UIApplication.setDelegate:` prior to `ffi::start_app()` to attach `application:configurationForConnectingSceneSession:options:` onto Tao's `AppDelegate`, routing external display scene sessions (`UIWindowSceneSessionRoleExternalDisplayNonInteractive` and `"UIWindowSceneSessionRoleExternalDisplay"`) to `ExternalDisplaySceneDelegate` and primary application scenes to `TaoSceneDelegate`.
  3. **`ExternalDisplaySceneDelegate.swift`:** Verifies `isNonMainScreen(windowScene)` so it never attaches to the built-in iPad display, sets `windowScene.screen.overscanCompensation = .none`, hosts `ExternalDisplayView(manager: ExternalDisplayManager.shared)` inside a `UIHostingController` (`safeAreaRegions = []`) on a `NonInteractiveExternalWindow` (`canBecomeKey == false` so hardware keyboard focus stays on the operator iPad), and notifies `ExternalDisplayManager.shared` on connect, coordinate-space change, and disconnect.
  4. **`ExternalDisplayView.swift`:** SwiftUI `ZStack` (`.ignoresSafeArea()`) wrapping `ProjectorWebViewRepresentable` (`UIViewRepresentable` over `WKWebView`), injecting `projector-view` class + `data-view="projector"` at `.atDocumentStart`, and loading `?view=projector` from the dev server or bundled `dist/index.html`.
  5. **`ExternalDisplayManager.swift`:** `@MainActor @Observable` singleton tracking `isExternalDisplayConnected: Bool`, `externalScreenBounds: CGRect`, `activeUrlString`, and `lastStateJson`, marshaling C FFI calls (`open_ios_projector_view`, `is_external_screen_connected`) onto `DispatchQueue.main`, attaching `WeakScriptMessageHandler` (`projectorSync`, `requestProjectorSync`) to the operator `WKWebView` with retry, Base64-injecting `STATE_SYNC` frames into the external `WKWebView`, and dispatching `window.dispatchEvent(new CustomEvent('external_display_changed', { detail: { connected, width, height } }))`.
- **Multi-Transport State Sync & Slim `GuessPictureSyncState` (`src/hooks/projector/`):**
  - `useProjectorBroadcaster` (`ProjectorSyncBridge` in `OperatorApp.tsx`) and `useProjectorReceiver` (`ProjectorApp.tsx`) synchronize `ProjectorSyncPayload` (including `language`, `theme`, projector display settings, `mode`, `boxes`, connection flags, and versioned `GameStateSync` `v: 2`) via Tauri `emit`/`listen("projector-sync")`, a single long-lived `BroadcastChannel("quest-hub-sync")` (`<= 10 Hz` / `100 ms` trailing throttle), `localStorage` `storage` events, and iOS `window.webkit.messageHandlers.projectorSync` / `requestProjectorSync`, validated by `parseStateSyncMessage` (`syncChannel.ts`).
  - Strips multi-megabyte `GuessPicture` base64 set libraries and `10 Hz` elapsed-time ticks from IPC payloads by sending slim `GuessPictureSyncState` (`currentPicture`, `currentItemIndex`, `totalCount`, `currentStage`, `revealMode`, `effectiveRevealMode`, category titles, `teams`, `stageStartedAt`, `pausedElapsedMs`).

## 4. Configuration & Persistence
| `localStorage` Key | Type / Range | Default | Notes |
| :--- | :--- | :--- | :--- |
| `quest_hub_theme` | `"dark" \| "light"` (`ThemeMode`) | `"dark"` | Synced alongside `language` via `ProjectorSyncPayload.theme` and `storage` events. |
| `quest_hub_projector_zoom` | `float` (`1.0`–`3.0`, step `0.25`) | `2` (`2.0×`) | `ProjectorZoomPreset`: `Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`. |
| `quest_hub_projector_title` | `string` | `"QUEST SPECTATOR"` | Shown in `ProjectorHeader`. |
| `quest_hub_projector_bg` | `string \| null` (Data URI) | `null` | Optimized via `optimizeImageFile(file, 1920, 0.85)`. |
| `quest_hub_projector_show_header` | `"true" \| "false"` | `"true"` | Toggles top `ProjectorHeader` bar. |
| `quest_hub_projector_show_footer` | `"true" \| "false"` | `"true"` | Toggles bottom status footer. |

## 5. Technical Architecture
```mermaid
flowchart LR
  Op["OperatorApp.tsx"] -->|"Tauri emit + BroadcastChannel"| DeskProj["Desktop WebviewWindow ('projector' -> ProjectorApp)"]
  Op -->|"webkit.messageHandlers.projectorSync"| Mgr["@MainActor ExternalDisplayManager.swift"]
  Scene["iPadOS UIWindowSceneSessionRoleExternalDisplayNonInteractive"] --> Del["ExternalDisplaySceneDelegate (overscanCompensation = .none)"]
  Del --> View["ExternalDisplayView -> ProjectorWebViewRepresentable"]
  Mgr -->|"Base64 evaluateJavaScript -> postMessage"| View
  Mgr -->|"CustomEvent('external_display_changed')"| Op
```

## 6. Localization
- **Key Prefixes (`src/i18n/`):** `openProjector*`, `projector*`, `presetFit`, `presetNormal`, `preset100`, `presetFill`, `externalDisplay*`, `awaitingConnections`, `gamePaused*`.

## 7. Limitations & Edge Cases
- **External Display Required on iPadOS:** Because single-screen modal preview on the built-in iPad display has been intentionally removed, viewing the projector output on iPadOS requires a physical USB-C/Thunderbolt/HDMI display, AirPlay receiver, or an Xcode Simulator external display window.
- **`xcodegen` Regeneration Care:** Running `xcodegen generate` in `host-app/src-tauri/gen/apple/` must preserve `UIApplicationSceneManifest` in `Info.plist` and the `QuestHubInstallAppDelegateHook()` call in `main.mm`.

## 8. Acceptance Checklist
- [ ] Clicking `Open Projector Screen` on macOS opens (or focuses) `index.html?view=projector` (`<ProjectorApp />`) with zero operator controls or hardware polling hooks mounted, and closes cleanly when dismissed.
- [ ] Connecting a USB-C/HDMI or AirPlay display on iPadOS automatically activates `ExternalDisplaySceneDelegate` + `ExternalDisplayView` full-bleed (`overscanCompensation = .none`) while keeping the built-in iPad screen strictly on `<OperatorApp />`; disconnecting disables the launcher with `externalDisplayRequired`.
- [ ] Adjusting Projector Zoom (`1.0×`–`3.0×`) scales root `html` `font-size` linearly (`100%`–`300%`) without double-scaling `rem` elements.
- [ ] Toggling Dark ↔ Light theme in `IpadToolbar` immediately synchronizes `ProjectorView` via `ProjectorSyncPayload.theme` on both desktop and iPadOS external displays.
- [ ] Activating Master Pause immediately covers `ProjectorView` (including `FastestFinger` / `Elimination` overlays) with the `z-[120]` pause screen until resumed.
