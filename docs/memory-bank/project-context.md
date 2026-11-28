# Project Context — Quest Hub (Hello Party Quest)

**Product Name:** `Hello Party Quest` (internal workspace / Cargo / npm name: `quest-hub`, bundle identifier: `com.levshitsvv.quest-hub`, version: `0.1.10`)  
**Docs:** [Architecture](../en/01_architecture.md) · [Gameplay](../en/02_gameplay_mechanics.md) · [Protocol](../en/03_serial_protocol.md) · [Setup & Build](../en/04_setup_and_build.md)

## 1. Product Purpose

**Hello Party Quest** is a low-latency wireless party-game, live quiz buzzer, and desktop hotkey-emulation ecosystem. Up to **10 wireless physical button boxes** communicate over 2.4 GHz ESP-NOW with a central **ESP32 Receiver Hub**, which bridges events over **USB Serial** (macOS/desktop) or **Bluetooth Low Energy (Nordic UART Service)** (iPadOS/macOS) into a **Tauri v2 + React 19** host console with a synchronized **Projector / External Display** spectator screen and Web Audio / custom SFX engine. It also supports hardware-free **Test Mode** with 4 virtual button boxes.

## 2. Actors

| Actor | Role & Surface |
| :--- | :--- |
| **Host / Game Master** | Operates the primary console (`host-app/src/App.tsx`) on Mac or iPad: connects the receiver, configures teams/rosters, selects 1 of 11 operating modes, adjudicates answers, controls master pause (`Space`), and launches the projector view. |
| **Players / Teams** | Press physical wireless ESP32-C3 button boxes (32-LED WS2812 ring + arcade switch) in solo (`GameFormat.Solo`) or team (`GameFormat.Team`) formats across dedicated, shared-rotation, or solo-field assignments. |
| **Spectators** | Watch the non-interactive `ProjectorView` (`?view=projector` via `ProjectorApp.tsx`) on a secondary macOS window or iPad external USB-C/HDMI/AirPlay display (`ExternalDisplayManager.swift` + `ExternalDisplaySceneDelegate.swift`), showing timers, leaderboards, emoji/picture reveals, and winner animations. |
| **Hardware Builder / Maintainer** | Flashes `firmware-receiver/` and `firmware-button-box/` via PlatformIO, builds desktop bundles via GitHub Actions, or ships signed iPadOS `.ipa` builds via `.agents/skills/release-ipad/SKILL.md`. |

## 3. Three Hardware & Software Tiers

| Tier | Root | Hardware / Target | Core Responsibility |
| :--- | :--- | :--- | :--- |
| **1. Wireless Button Box** | `firmware-button-box/` | `esp32-c3-devkitm-1` (`min_spiffs.csv`) + GPIO 3 button + 32× WS2812 LEDs on GPIO 4 | Leading-edge press/release/long-press FSM (`50 ms` lockout), sends `6`-byte `button_box_packet_t` over ESP-NOW Ch. 1 to `DE:AD:BE:EF:32:01`, renders 11 FastLED animations + transient flashes, hosts on-demand SoftAP OTA (`QuestHub-Box-<id\|MAC>`), sleeps with `RTC_DATA_ATTR` retention. |
| **2. Receiver Hub** | `firmware-receiver/` | `esp32dev` (`huge_app.csv` partition, Wi-Fi/BLE software coexistence) | Locks Wi-Fi STA MAC `DE:AD:BE:EF:32:01` on Ch. 1, pairs up to 10 boxes in NVS (`Preferences` `"receiver-hub"`), translates `2`B/`6`B RX and `12`B TX ESP-NOW frames ↔ `\n`-delimited ASCII protocol over USB UART (`115200` baud) and BLE NUS (`QuestHub-Receiver`). |
| **3. Host Application** | `host-app/` | macOS desktop & iPadOS (`iOS 17.0+`, `TARGETED_DEVICE_FAMILY = "2"`) | Rust/Swift native shell (`host-app/src-tauri/`) for Serial, CoreBluetooth (`btleplug`), OS hotkeys (`enigo`), and iOS `UIScreen` breakout; React 19 UI (`host-app/src/`) for 11 game modes, team management, sound synthesis, and projector sync. |

*(Supporting static site: `pages/` — Cloudflare Pages landing, architecture, privacy, and support pages for App Store Connect).*

## 4. Technology Stack & Exact Versions

| Layer | Package / Toolchain | Exact Version | Source Manifest |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | `react` / `react-dom` | `^19.3.0` | `host-app/package.json` |
| **Language & Bundler** | `typescript` / `vite` / `@vitejs/plugin-react` | `~7.0.2` / `^8.3.0` / `^6.1.1` | `host-app/package.json` |
| **Styling & UI Kit** | `tailwindcss` / `@tailwindcss/vite` / Radix UI / `lucide-react` | `^4.3.3` / Radix `1.x–2.x` / `^1.47.0` | `host-app/package.json` |
| **Tauri JS Bridge** | `@tauri-apps/api`, `@tauri-apps/plugin-opener`, `@tauri-apps/cli` | `^2` | `host-app/package.json` |
| **Native Shell (Rust)** | `tauri` / `tauri-build` / `tauri-plugin-opener` (Rust 2021) | `2` | `host-app/src-tauri/Cargo.toml` |
| **BLE Transport** | `btleplug` + `tokio` + `futures` + `uuid` | `0.11` / `1` / `0.3` / `1` | `host-app/src-tauri/Cargo.toml` |
| **Desktop Serial / Input / Dialog** | `serialport` / `enigo` / `rfd` *(non-iOS `cfg`)* | `4.3.0` / `0.1.3` / `0.15` | `host-app/src-tauri/Cargo.toml` |
| **Apple Native FFI** | `objc2` / `objc2-foundation` / `objc2-app-kit` + Swift `UIKit`/`WebKit` | `0.6` / `0.3` / `0.3` (iOS target `17.0`) | `host-app/src-tauri/Cargo.toml`, `host-app/src-tauri/gen/apple/project.yml` |
| **Receiver Firmware** | PlatformIO `espressif32` (`esp32dev`, Arduino, `huge_app.csv`) | `115200` baud, `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` | `firmware-receiver/platformio.ini` |
| **Button Box Firmware** | PlatformIO `espressif32` (`esp32-c3-devkitm-1`, Arduino, ESP-IDF `>=5.1`, `min_spiffs.csv`) | `fastled/FastLED @ ^3.6.0`, USB CDC on boot | `firmware-button-box/platformio.ini`, `firmware-button-box/src/idf_component.yml` |

_Last curated: 2026-11-28 (v0.1.10, Button Box v2.0 + Receiver Hub v2)_
