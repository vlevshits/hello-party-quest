# Projector Display

> **Status:** Implemented · **Code:** `host-app/src/components/ProjectorView.tsx`, `host-app/src/hooks/useProjectorSync.ts`, `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift` · **Related:** [01 Architecture](../01_architecture.md), [04 Setup & Build](../04_setup_and_build.md)

## 1. Overview
Spectator-only companion presentation view (`index.html?view=projector`) tailored for TVs, stage projectors, and AirPlay/HDMI displays. Renders live game mode state, team spotlights, custom event branding, background wallpapers, zoom scaling (`1.0x`–`3.0x`), and Master Pause overlays while keeping operator clues, movie answers, and hardware controls strictly hidden.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - Clicking **Open Projector Screen** (`openProjector`) in `SidebarPortSection` opens or focuses the secondary `1024×768` `"projector"` window on macOS/desktop, or activates `ExternalDisplayManager` on iPadOS (driving a connected USB-C/HDMI/AirPlay `UIScreen`, or opening a full-screen modal preview with a `"✕ Close Projector"` button when no external display is attached).
  - The **Projector** tab in `GeneralSettingsModal` adjusts zoom (`1.0x`–`3.0x` in `0.25x` steps plus `Fit 1.0x`, `100% 1.5x`, `Fill 2.0x` presets), edits the header title, toggles header/footer visibility, and uploads custom wallpapers.
- **Spectator Projector:** Displays optional `ProjectorHeader` (event title, mode badge, active team spotlight), the centered `.projector-canvas` hosting the active mode's `PresenterView`, optional footer status bar, safe-area/overscan padding (`max(2rem, env(safe-area-inset-*))`), and a full-screen blur overlay when Master Pause is active.
- **Hardware Feedback:** None directly; renders synchronized `boxes` state and round winners in real time.

## 3. Rules & Behaviour
- **Single-Bundle Query Routing:** `App.tsx` checks `new URLSearchParams(window.location.search).get("view") === "projector"`. When `true`, it renders `<ProjectorView />` exclusively without `IpadToolbar`, `Sidebar`, `Console`, or admin modals.
- **Dual-Transport State Sync (`useProjectorSync`):**
  - **Desktop (`BroadcastChannel`):** Host posts `{ type: "STATE_SYNC", state }` on `BroadcastChannel("quest-hub-sync")`; newly opened projector windows send `{ type: "REQUEST_SYNC" }` on mount for immediate hydration.
  - **iPadOS (`WKScriptMessageHandler` + Base64 JS Bridge):** Because separate `WKWebView` instances on `file://` cannot share `BroadcastChannel`, the host caches `window.__PROJECTOR_LAST_STATE__` and posts JSON to `window.webkit.messageHandlers.projectorSync`. `ExternalDisplayManager.swift` base64-encodes the UTF-8 payload and evaluates JS on `externalWebView` to decode and dispatch `window.postMessage({ type: "STATE_SYNC", state }, "*")`.
- **Hot-Plug Screen Detection (iPadOS):** `ExternalDisplayManager` observes `UIScreen.didConnectNotification` / `didDisconnectNotification`, attaching or tearing down the external `UIWindow` and dispatching `CustomEvent("external_display_changed", { detail: { connected } })` to update `SidebarPortSection`.

## 4. Configuration & Persistence
| `localStorage` Key | Type / Range | Default | Notes |
| :--- | :--- | :--- | :--- |
| `quest_hub_projector_zoom` | `float` (`1.0`–`3.0`, step `0.25`) | `2` (`2.0x`) | Presets: `Fit = 1.0`, `Normal = 1.5`, `Fill = 2.0`. |
| `quest_hub_projector_title` | `string` | `"QUEST SPECTATOR"` | Shown in `ProjectorHeader`. |
| `quest_hub_projector_bg` | `string \| null` (Data URI) | `null` | Optimized via `optimizeImageFile(file, 1920, 0.85)`. |
| `quest_hub_projector_show_header` | `"true" \| "false"` | `"true"` | Toggles top `ProjectorHeader` bar. |
| `quest_hub_projector_show_footer` | `"true" \| "false"` | `"true"` | Toggles bottom status footer. |

## 5. Technical Architecture
```mermaid
flowchart LR
  Host["Host App (isProjector=false)"] -->|"BroadcastChannel('quest-hub-sync')"| DeskProj["Desktop WebviewWindow ('projector')"]
  Host -->|"webkit.messageHandlers.projectorSync"| Swift["ExternalDisplayManager.swift"]
  Swift -->|"Base64 evaluateJavaScript -> postMessage"| IosProj["iPad External UIScreen / Modal WKWebView"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `openProjector*`, `projector*`, `presetFit`, `preset100`, `presetFill`, `externalDisplay*`, `awaitingConnections`, `gamePaused*`.

## 7. Limitations & Edge Cases
- **Compounded `4.0x` Double-Zoom ([TD-005](../../technical-debt.md)):** In projector mode, `App.tsx` currently sets both root `font-size: ${projectorZoom * 100}%` and `.projector-canvas { transform: scale(var(--projector-scale)) }`, compounding `2.0x` zoom into `4.0x` on `rem`-sized elements.
- **iOS Main-Thread UIKit & Hot-Plug Safety ([TD-009](../../technical-debt.md)):** `is_external_screen_connected()` accesses `UIScreen.screens` without `DispatchQueue.main`, and hot-plugging an external screen before tapping Open Projector needs `attachBridgeToMainWebView()`.
- **Projector Mounts Operator Hooks ([TD-010](../../technical-debt.md)):** `App.tsx` runs `useSerialConnection`, `useButtonBox`, and `useAccessibilityPermission` before `if (isProjector)` instead of splitting `<ProjectorApp />` from `<OperatorApp />`.
- **Missing Pause Key & Payload Size ([TD-013](../../technical-debt.md)):** `ProjectorView.tsx` calls `t("gamePausedTitle")` (defined key: `gamePaused`), the iOS modal button hardcodes `"✕ Close Projector"`, and `useProjectorSync` currently serializes full base64 `GuessPicture` sets on timer ticks.

## 8. Acceptance Checklist
- [ ] Clicking `Open Projector Screen` on macOS opens (or focuses) `index.html?view=projector` with zero operator controls visible.
- [ ] On iPadOS, connecting a USB-C/HDMI or AirPlay display routes `ProjectorView` to the external `UIScreen`; without an external screen, it opens a dismissible full-screen modal preview.
- [ ] Changing modes, pressing buttons, updating team scores, or toggling header/footer/wallpaper updates the projector view in real time.
- [ ] Activating Master Pause immediately covers `ProjectorView` with the pause overlay until resumed.
