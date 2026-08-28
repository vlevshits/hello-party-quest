# Diagnostics & Troubleshooting Guide

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.5  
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

## 2. macOS Accessibility Permissions (Macro Keystrokes)

* **Symptom**: Physical button presses register in the UI, but external hotkeys (e.g., triggering PowerPoint slides or OBS macros) do not fire.
* **Diagnostic Check**:
  * macOS blocks synthetic keystroke injection via `enigo` unless the app is granted Accessibility permissions.
  * In the Host console, check the top warning banner.
* **Resolution**:
  1. Open **System Settings $\to$ Privacy & Security $\to$ Accessibility**.
  2. Locate **Hello Party Quest** and toggle the permission switch **ON**.
  3. Restart the application if prompt was not triggered automatically.

---

## 3. Radio Link & ESP-NOW Diagnostics

### 3.1. Button Box Presses Not Registering on Hub
* **Symptom**: Pressing the arcade button causes the box LED to flash yellow for 1.5 seconds, then flash red (`STATE_FAILED`).
* **Root Causes & Solutions**:
  1. **Wi-Fi Channel Mismatch**:
     * Both the Receiver Hub and Button Box **must be locked to Wi-Fi Channel 1**.
     * Verify `esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE)` is present in both `initWiFi()` implementations.
  2. **Receiver MAC Override**:
     * The button boxes send packets strictly to `DE:AD:BE:EF:32:01`.
     * Verify that the Receiver Hub successfully applied its custom MAC address on startup.
  3. **2.4 GHz RF Interference**:
     * Strong 2.4 GHz Wi-Fi routers or USB 3.0 unshielded hubs located within 10 cm of the Receiver Hub can cause packet drop. Move the Hub 50 cm away from high-power routers.

---

## 4. Hardware Power & Deep Sleep Diagnostics

### 4.1. Button Box Not Waking from Sleep
* **Symptom**: After 10 minutes of inactivity, pressing the button does not turn the LEDs back on.
* **Root Causes & Solutions**:
  1. **Pin Mapping Configuration**:
     * ESP32-C3 requires `esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW)`.
     * Verify that `BUTTON_PIN` is set to **GPIO 3** (or the exact GPIO wired to your arcade button).
  2. **Battery Undervoltage / Brownout**:
     * 32 WS2812 Smart LEDs at full brightness can draw over 1.5A peak current. If using a 3.7V LiPo battery, ensure a low-dropout 3.3V/5V regulator or power supply capacitor (1000 µF) is installed to prevent brownout resets.

---

## 5. Built-in Mock Test Mode (Headless Testing)

To test the entire game suite, animations, sound engine, and projector display without physical hardware:

1. Launch the Host Application on macOS or iPad.
2. In the bottom-right or top settings toolbar, locate the **Mock Simulation / Emulate Button** panel.
3. Click any simulated button card (e.g. `Box #1`) or press numeric keys `1`–`9` on your physical keyboard.
4. The system executes `emulate_button_press(box_id)` in Rust, simulating a hardware click with zero hardware connected.
