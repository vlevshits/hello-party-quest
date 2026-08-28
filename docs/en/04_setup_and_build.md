# Setup, Compilation & Build Guide

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.5  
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
* **Node.js**: `v18.0.0` or higher (Node 20 LTS recommended) + `npm`
* **Rust**: `1.75.0` or higher with `cargo` and `rustup`
* **Tauri v2 CLI**: Installed via npm or cargo (`@tauri-apps/cli`)
* **Xcode (for macOS & iPadOS builds)**:
  * Xcode 15.0+ with Command Line Tools (`xcode-select --install`)
  * iOS 17.0+ SDK and simulators
  * `xcodegen` (`brew install xcodegen`) for declarative Xcode project generation

---

## 2. Compiling & Flashing Hardware Firmware

### 2.1. Receiver Hub Firmware (`firmware-receiver`)
The Receiver Hub uses a standard **ESP32-WROOM-32** development board with a CP2102 or CH340 USB-UART bridge.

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

### 3.2. iPadOS Deployment (Simulator & Physical iPad)

#### Running on iPad Simulator:
```bash
cd host-app

# List available iOS simulators
xcrun simctl list devices

# Launch on iPad Pro simulator
npx tauri ios dev "iPad Pro 13-inch (M5)"
```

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
   xcrun devicectl device process launch --device <TARGET_DEVICE_UDID> pro.levshitsvv.hello-party-quest
   ```

---

## 4. Documentation Site Deployment (Cloudflare Pages)

The public marketing and documentation portal located in `/pages` can be previewed locally and deployed directly to Cloudflare Pages:

```bash
cd pages

# Deploy to Cloudflare Pages
npx wrangler pages deploy . --project-name=hello-party-quest
```
Live URL: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)
