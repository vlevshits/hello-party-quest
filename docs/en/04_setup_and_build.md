# Setup, Compilation & Build Guide

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.7  
> **Target Platforms**: iPadOS (iOS 17+), macOS, ESP32-WROOM-32 (Hub), ESP32-C3 SuperMini (Remotes)

---

## 1. Prerequisites & Toolchains

To compile the firmware, build the host applications, and run test suites, your development workstation must have the following toolchains installed:

### 1.1. Hardware & Embedded Toolchains
* **PlatformIO Core (CLI) or PlatformIO IDE (VS Code extension)**:
  * Python 3.10+
  * Espressif 32 platform package (`platform = espressif32@^6.5.0` or later)
  * Arduino framework for ESP32

### 1.2. Host Software Development Toolchains
* **Node.js**: `v18.0.0` or higher (Node 20 LTS recommended) + `npm` (frontend stack: **React 19** `^19.3.0`, **Vite 8** `^8.3.0`, **Tailwind CSS v4** `^4.3.3`)
* **Rust**: `1.75.0` or higher with `cargo` and `rustup` (`tauri 2`, `btleplug 0.13`, `serialport 4.10`, `enigo 0.6`, `rfd 0.17`)
* **Tauri v2 CLI**: Installed via npm or cargo (`@tauri-apps/cli`), bundle identifier **`com.levshitsvv.quest-hub`** (`version: "0.1.7"`)
* **Xcode (for macOS & iPadOS builds)**:
  * Xcode 15.0+ with Command Line Tools (`xcode-select --install`)
  * iOS 17.0+ SDK and simulators
  * `xcodegen` (`brew install xcodegen`) for declarative Xcode project generation (`host-app/src-tauri/gen/apple/project.yml`)

---

## 2. Compiling & Flashing Hardware Firmware

### 2.1. Receiver Hub Firmware (`firmware-receiver`)
The Receiver Hub uses a standard **ESP32-WROOM-32** development board with a CP2102 or CH340 USB-UART bridge. Its firmware is organized into five modular compilation units under `firmware-receiver/src/` (`main.cpp`, `espnow_transport.cpp`, `ble_nus.cpp`, `device_registry.cpp`, `serial_protocol.cpp`) plus `firmware-receiver/include/main.h`.

1. Connect the ESP32-WROOM-32 board to your computer via USB.
2. Navigate to the project directory and build/upload:
   ```bash
   cd firmware-receiver
   
   # Build the firmware binary
   pio run
   
   # Upload firmware to ESP32 over USB Serial
   pio run -t upload
   
   # Open the serial monitor to inspect boot messages (115200 Baud)
   pio device monitor -b 115200
   ```
3. **Expected Serial Output on Boot**:
   ```text
   SYSTEM_MSG:WiFi MAC set to DE:AD:BE:EF:32:01 (Channel 1 locked)
   SYSTEM_MSG:ESP-NOW Initialized Successfully
   SYSTEM_MSG:BLE Initialized. Advertising as 'QuestHub-Receiver'
   ```

---

### 2.2. Button Box Remote Firmware (`firmware-button-box`)
The wireless remotes utilize the compact **ESP32-C3 SuperMini** board.

1. Connect the ESP32-C3 SuperMini board via USB-C.
   > **Note for ESP32-C3**: If the board does not enter download mode automatically, hold the **BOOT** button, press and release **RESET**, then release **BOOT**.
2. Build and flash the firmware:
   ```bash
   cd firmware-button-box
   
   # Build binary
   pio run
   
   # Flash to ESP32-C3
   pio run -t upload
   
   # Monitor serial output
   pio device monitor -b 115200
   ```
3. **Expected Serial Output on Boot**:
   ```text
   ====================================
   Button Box Firmware Initializing...
   Button Pin: 3
   LED Pin: 4
   Number of LEDs: 32
   FastLED initialized. LEDs are now glowing.
   Wi-Fi initialized.
   ESP-NOW initialized.
   Normal boot detected. Sending registration announce packet...
   ====================================
   ```

---

## 3. Host Application Setup & Execution

### 3.1. Desktop macOS Application (Development & Production)

1. Install frontend dependencies:
   ```bash
   cd host-app
   npm install
   ```

2. Run in Development Mode with Hot Reload:
   ```bash
   npm run tauri dev
   ```
   This launches the Tauri v2 desktop application, starts the Vite development server on `http://localhost:1420`, and opens the main operator window with the system tray icon.

3. Build Production macOS Bundle (`.dmg` / `.app`):
   ```bash
   npm run tauri build
   ```
   The built binary will be located in `host-app/src-tauri/target/release/bundle/macos/`.

---

### 3.2. iPadOS Deployment & Multi-Scene External Display Configuration

#### iPadOS Multi-Scene Architecture (`gen/apple/`):
The iPadOS target (`com.levshitsvv.quest-hub`) uses dedicated `UIWindowScene` routing so the spectator projector renders strictly on external **USB-C / Thunderbolt / HDMI** monitors and **AirPlay** receivers without ever covering the operator's built-in iPad display:
* `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`: Configures `UIApplicationSceneManifest` with `UIApplicationSupportsMultipleScenes = true`, binding `UIWindowSceneSessionRoleApplication` to `TaoSceneDelegate` and `UIWindowSceneSessionRoleExternalDisplayNonInteractive` to `ExternalDisplaySceneDelegate`.
* `host-app/src-tauri/gen/apple/Sources/quest-hub/main.mm`: Installs a runtime `UIApplicationDelegate` scene-configuration selector hook (`QuestHubInstallAppDelegateHook`) before `ffi::start_app()` so iOS routes external display sessions to `ExternalDisplaySceneDelegate`.
* `ExternalDisplaySceneDelegate.swift`, `ExternalDisplayView.swift` & `ExternalDisplayManager.swift`: Host the secondary `WKWebView` (`?view=projector`) inside a SwiftUI `ExternalDisplayView` (`ProjectorWebViewRepresentable` + `NonInteractiveExternalWindow`, `overscanCompensation = .none`) and publish connection state (`isExternalDisplayConnected`, `externalScreenBounds`, `external_display_changed` DOM events) to the main operator WebView.
* Whenever Swift/ObjC++ files or `project.yml` under `host-app/src-tauri/gen/apple/` are added or modified, regenerate the Xcode project via `xcodegen generate` inside `host-app/src-tauri/gen/apple/` while preserving the `UIApplicationSceneManifest` keys in `Info.plist`.

#### Running on iPad Simulator:
```bash
cd host-app

# List available iOS simulators
xcrun simctl list devices

# Launch on iPad Pro simulator
npx tauri ios dev "iPad Pro 13-inch (M5)"
```
*(In Xcode Simulator, attach a virtual external display via **I/O -> External Displays** to exercise `ExternalDisplaySceneDelegate`.)*

#### Deploying to Physical iPad via `devicectl`:
1. Connect your physical iPad to your Mac via USB-C.
2. Enable Developer Mode on the iPad (`Settings -> Privacy & Security -> Developer Mode`).
3. Build the signed release archive and deploy:
   ```bash
   cd host-app
   
   # Build signed iOS release IPA
   npm run build
   npx tauri ios build
   
   # Deploy and launch on target device using Apple devicectl
   xcrun devicectl device install app --device <TARGET_DEVICE_UDID> <PATH_TO_APP_BUNDLE>
   xcrun devicectl device process launch --device <TARGET_DEVICE_UDID> com.levshitsvv.quest-hub
   ```

---

### 3.3. Automated Frontend Testing (Vitest & Playwright E2E)

The `host-app` workspace includes both unit/component tests (**Vitest** + React Testing Library) and browser end-to-end tests (**Playwright**):

```bash
cd host-app

# Run Vitest unit & component tests (jsdom, src/test/*.test.{ts,tsx})
npm test

# Watch mode during development
npm run test:watch

# First-time Playwright setup: install Chromium browser binaries
npx playwright install chromium

# Run Playwright E2E suite against Vite dev server (http://localhost:1420)
npm run test:e2e
```

* **`npm test` (`vitest run`)**: Runs all `src/**/*.test.{ts,tsx}` and `tests/**/*.test.{ts,tsx}` suites in `jsdom` (setup in `host-app/src/test/setup.ts`).
* **`npm run test:e2e` (`playwright test`)**: Automatically starts `npm run dev` on `http://localhost:1420` (reusing a running server outside CI) and executes `host-app/e2e/*.spec.ts` across two Chromium viewport projects defined in `host-app/playwright.config.ts`: `desktop` (`1280×800`) and `ipad` (`1024×768`).

---

## 4. Documentation Site Deployment (Cloudflare Pages)

The public marketing and documentation portal located in `pages/` can be previewed locally and deployed directly to Cloudflare Pages:

```bash
cd pages

# Deploy to Cloudflare Pages
npx wrangler pages deploy . --project-name=hello-party-quest
```
Live URL: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)
