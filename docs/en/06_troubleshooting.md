# Diagnostics & Troubleshooting Guide

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.7  
> **Target Audience**: Developers, Hardware Engineers, Live Event Operators

---

## 1. Serial & BLE Connection Troubleshooting

### 1.1. Serial Port Not Found or Permission Denied (macOS / Linux)
* **Symptom**: Host app shows no available serial ports or returns `"Failed to open port: Permission denied"`.
* **Root Causes & Solutions**:
  1. **Missing UART Bridge Driver**: Verify that the CP210x or CH340 USB driver is recognized by running:
     ```bash
     ls -l /dev/cu.usb*
     ```
  2. **Port Occupied by Another Process**: Ensure PlatformIO Serial Monitor, Arduino IDE, or another terminal session is closed before launching the host app.
  3. **Linux User Permissions**: On Linux, add your user to the `dialout` group:
     ```bash
     sudo usermod -a -G dialout $USER
     ```

### 1.2. Bluetooth Low Energy (BLE) Not Discovering `QuestHub-Receiver`
* **Symptom**: The BLE scan list in the host app remains empty.
* **Root Causes & Solutions**:
  1. **Bluetooth Disabled**: Verify that Bluetooth is enabled on the iPad / Mac.
  2. **Active BLE Connection Established**: The ESP32 BLE stack stops advertising once a client connects. If another device is connected, power cycle the Receiver Hub.
  3. **App Permissions**: Ensure Bluetooth permissions are granted to Hello Party Quest in macOS / iPadOS System Settings.

---

## 2. macOS Accessibility Permissions & Mode 0 Macro Gating

* **Symptom**: Physical button presses register in the UI, but external hotkeys (e.g., triggering PowerPoint slides or OBS macros) do not fire.
* **Diagnostic Checks**:
  1. **Check Active Game Mode**: By design, OS keystroke macros are gated strictly to **Mode 0 — Direct Emulation** (`OperatingMode.Simple`, via `set_macros_enabled(true)`). Switching to any game show mode (`1`–`10`), activating **Master Pause**, or entering **Buzz-to-Assign** disables OS macro injection so player buzzes never type stray characters into background apps.
  2. **Check macOS Accessibility Trust**: macOS blocks synthetic keystroke injection via `enigo` unless the app is granted Accessibility permissions (check the top warning banner in the Host console).
* **Resolution**:
  1. Switch to **Direct Emulation** mode in the left sidebar and verify Master Pause is off.
  2. Open **System Settings $\to$ Privacy & Security $\to$ Accessibility**.
  3. Locate **Hello Party Quest** and toggle the permission switch **ON**.
  4. Restart the application if the prompt was not triggered automatically.

---

## 3. iPadOS External Projector Display (`UIWindowScene`) Diagnostics

* **Symptom**: On iPad, the **Open Projector Screen** button in the sidebar is disabled and shows `"External display required (USB-C / AirPlay)"`, or the external TV mirrors the operator console instead of showing the clean spectator scoreboard.
* **Root Causes & Solutions**:
  1. **No External Display Scene Connected**: On iPadOS, `ExternalDisplayView` is strictly isolated to dedicated external `UIWindowScene` sessions (`UIWindowSceneSessionRoleExternalDisplayNonInteractive` -> `ExternalDisplaySceneDelegate`). There is intentionally **no** single-screen modal fallback on the built-in iPad display. Connect a USB-C / Thunderbolt / HDMI adapter or start **Screen Mirroring (AirPlay)** from iPadOS Control Center; `ExternalDisplayManager` will automatically detect the external screen, activate the projector `WKWebView`, and enable the sidebar status badge.
  2. **Black Border / TV Overscan**: `ExternalDisplaySceneDelegate` sets `windowScene.screen.overscanCompensation = .none`. If the TV still crops or letterboxes the image, set your TV's aspect ratio to **Just Scan / 1:1 Pixel / Fit to Screen**, and adjust **Projector Zoom** (`1.0× Fit`, `1.5× Normal`, `2.0× Fill`) under **General Settings $\to$ Projector**.
  3. **Custom Build Missing Scene Manifest**: If building after running `xcodegen`, verify `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist` retains `UIApplicationSceneManifest` (`UIApplicationSupportsMultipleScenes = true`, `TaoSceneDelegate`, and `ExternalDisplaySceneDelegate`) and `main.mm` includes `QuestHubInstallAppDelegateHook()`.

---

## 4. Radio Link & ESP-NOW Diagnostics

### 4.1. Button Box Presses Not Registering on Hub
* **Symptom**: Pressing the arcade button causes the box LED to flash yellow for 1.5 seconds, then flash red (`STATE_FAILED`).
* **Root Causes & Solutions**:
  1. **Wi-Fi Channel Mismatch**:
     * Both the Receiver Hub and Button Box **must be locked to Wi-Fi Channel 1**.
     * Verify `esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE)` is present in both Wi-Fi initialization routines (`firmware-receiver/src/espnow_transport.cpp` and `firmware-button-box/src/main.cpp`).
  2. **Receiver MAC Override**:
     * The button boxes send packets strictly to `DE:AD:BE:EF:32:01`.
     * Verify that the Receiver Hub successfully applied its custom MAC address on startup.
  3. **2.4 GHz RF Interference**:
     * Strong 2.4 GHz Wi-Fi routers or USB 3.0 unshielded hubs located within 10 cm of the Receiver Hub can cause packet drop. Move the Hub 50 cm away from high-power routers.

---

## 5. Hardware Power & Deep Sleep Diagnostics

### 5.1. Button Box Not Waking from Sleep
* **Symptom**: After 10 minutes of inactivity, pressing the button does not turn the LEDs back on.
* **Root Causes & Solutions**:
  1. **Pin Mapping Configuration**:
     * ESP32-C3 requires `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)`.
     * Verify that `BUTTON_PIN` is set to **GPIO 3** (or the exact GPIO wired to your arcade button).
  2. **Battery Undervoltage / Brownout**:
     * 32 WS2812 Smart LEDs at full brightness can draw over 1.5A peak current. If using a 3.7V LiPo battery, ensure a low-dropout 3.3V/5V regulator or power supply capacitor (1000 µF) is installed to prevent brownout resets.

---

## 6. Built-in Mock Test Mode (Headless Testing)

To test the entire game suite, animations, sound engine, and projector display without physical hardware:

1. Launch the Host Application on macOS or iPad.
2. In the top toolbar (`IpadToolbar`), toggle **Test Mode** ON to seed 4 virtual button boxes (`#1`–`#4`).
3. Click the **Click** button on any simulated `ButtonCard` (`#1`–`#4`) in the Devices grid (or use keyboard shortcuts `1`–`9` in quiz modes when no text input is focused).
4. In Tauri, `emulatePress` invokes `emulate_button_press(box_id)` in Rust (routing through `handle_serial_line`); in pure browser/Vite preview, it synthesizes the local state press directly.
