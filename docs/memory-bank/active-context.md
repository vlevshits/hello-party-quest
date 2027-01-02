# Active Context — Quest Hub Multi-Device Platform

## 1. Current Versions
- **Driver App (`driver-app/Cargo.toml`):** `0.1.5`
- **Receiver Hub (`firmware/receiver/include/main.h`):** `v2.4`
- **Button Box (`firmware/devices/button-box/include/main.h`):** `v2.1`
- **ToyBomb (`firmware/devices/toy-bomb/include/EspNowProtocol.h`):** `v1.0`
- **QuestBox (`firmware/devices/quest-box/include/config.h`):** `v1.0`

## 2. Phase 1 Reorganization (2027-01-02)
- Removed the legacy Tauri/React/iOS host app, marketing site, Russian doc mirrors, UX reviews, host-app-only reviews/docs/memory-bank features, Tauri release workflow, UI ratchet scripts, iPad skills/rules, frontend/UX agents, and root clutter (Playwright logs, Impeccable cache, empty screenshots folder, empty root lockfile).
- Reorganized repository into a clean, English-only, **`driver-app`-centered monorepo**:
  - `firmware/receiver/` (from `firmware-receiver/`)
  - `firmware/devices/button-box/` (from `firmware-button-box/`)
  - `firmware/devices/toy-bomb/` (copied from sibling `ToyBomb` repo; original untouched)
  - `firmware/devices/quest-box/` (copied from sibling `QuestBox-ESP32` repo without `ui/`/`WebPortal`; original untouched)
  - `examples/boop-bash/` (from `demo-game/`)
- Created shared PlatformIO infrastructure:
  - `firmware/platformio_common.ini` (shared `pioarduino` `55.03.39` pin, Arduino framework, `115200` baud, `min_spiffs.csv`)
  - `firmware/libs/quest_link/` (`quest_wire.h` consolidating v1 Button Box structs + Phase 2 v2 `0x51` multi-device envelope; `quest_ota.{h,cpp}` shared SoftAP HTTP OTA server + rollback verification across all 4 firmwares)
  - `firmware/libs/quest_led_fx/` (shared FastLED 11-animation renderer)
- Added `scripts/build-all-firmware.sh`, updated `scripts/gen-phone-ui-header.py`, `scripts/check-memory-bank.sh`, and `.github/workflows/firmware-release.yml` (4-firmware build & OTA validation).
- Refocused `.agents/` around `driver-developer` (replacing `native-developer`), `firmware-developer`, `architect-reviewer`, `qa-analyst`, `spec-writer`, and `memory-bank-curator`.

## 3. Next Steps
- **Phase 2 — Multi-Device Protocol `v2` & Dynamic Discovery:**
  - Implement `quest_link` v2 (`0x51`) envelope, real factory MAC on Receiver Hub, dynamic Wi-Fi channel selection + channel-hopping discovery, and thin Hub forwarding (`QL_RX` / `QL_TX`).
  - Wire `button-box`, `toy-bomb`, and `quest-box` onto `quest_link` v2 with remote `ENTER_OTA` support.
- **Phase 3 — Multi-Device `driver-app`:**
  - Extend `quest-driver-protocol`, `quest-driver-core` (codecs, simulators, MCP, per-kind OTA matching in `ota.rs`), and `quest-driver-app` (GPUI cards for ToyBomb and QuestBox).

_Last curated: 2027-01-02 (Phase 1 monorepo cleanup & shared firmware libraries)_
