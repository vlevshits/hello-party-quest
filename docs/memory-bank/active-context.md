# Active Context — Quest Hub Multi-Device Platform

## 1. Current Versions
- **Driver App (`driver-app/Cargo.toml`):** `0.1.5`
- **Receiver Hub (`firmware/receiver/include/main.h`):** `v3.0`
- **Button Box (`firmware/devices/button-box/include/main.h`):** `v3.0`
- **ToyBomb (`firmware/devices/toy-bomb/include/EspNowProtocol.h`):** `v2.0`
- **QuestBox (`firmware/devices/quest-box/include/config.h`):** `v2.0`

## 2. Phase 3 — Multi-Device `driver-app` (2027-01-02)
- Extended `quest-driver-protocol` (`MAX_DEVICES = 20`, `CMD_LINE_MAX_LEN = 256`, `DeviceKind`, `HubRadioInfo`, `ToyBombState`/`BombEventKind`/`BombWireKind`, `QuestBoxState`/`QuestBoxLedMode`/`QuestBoxRfidScan`, Hub v3.0 radio commands, ToyBomb & QuestBox commands/events).
- Extended `quest-driver-core` (`wire_v2.rs` packed LE codecs mirroring `quest_wire.h`, `codec.rs` v2 command/telemetry handling, `registry.rs` multi-device state & events, `simulator.rs` virtual Hub radio + ToyBomb/QuestBox + 1 s countdown tick, `engine.rs` `HUB_INFO` handshake + `spawn_virtual_prop`, `ota.rs` multi-kind `ReleaseCatalog` + per-kind `BulkOtaConfig`/SoftAP SSIDs, `mcp.rs` `include_toy_bomb`/`include_quest_box` on `set_test_mode`, `MAX_PHONE_SLOTS = 10` in `phone_remote.rs`).
- Extended `quest-driver-app` GPUI UI (`ui/prop_cards.rs` ToyBomb & QuestBox interactive cards, `ui/devices_view.rs` dispatch by `DeviceKind` + `+ ToyBomb` / `+ QuestBox` buttons in Test Mode, `ui/connection_view.rs` Hub Radio ESP-NOW card, `runtime.rs` & `ui/ota_card.rs` multi-kind GitHub release tracking, local `.bin` per kind, kind labels & `any_catalog_update_available`).
- Added Phase 3 tests covering multi-kind `ReleaseCatalog`, per-kind `BulkOtaConfig` SoftAP SSIDs, and E2E Virtual Test Mode ToyBomb/QuestBox flows.
- Updated `docs/en/07_driver_protocol.md` and `driver-app/skill/quest-driver/SKILL.md`.

## 3. Phase 2 — `quest_link` v2 Dynamic Discovery & Multi-Device Firmwares (2027-01-02)
- Eliminated hardcoded Hub MAC (`DE:AD:BE:EF:32:01`) and hardcoded Wi-Fi Channel `1` across the entire firmware ecosystem.
- Completed `firmware/libs/quest_link/src/quest_wire.h` (`0x51` v2 envelope, capability bitmask, system ops, and packed payloads for `ButtonBox`, `ToyBomb`, and `QuestBox` with `static_assert` checks).
- Added reusable non-blocking `QuestNode` (`firmware/libs/quest_link/src/quest_node.{h,cpp}`) with `RTC_DATA_ATTR` fast-wake cache, NVS `"quest_link"` persistence, priority channel-hopping discovery, `CHANNEL_MIGRATE` handling, and `SYS_CMD` callbacks (`IDENTIFY`, `ENTER_OTA`, `SLEEP`, `SET_SLEEP`, `UNPAIR`).
- Upgraded `firmware/receiver/` to `v3.0` (`MAX_DEVICES = 20`, `CMD_LINE_MAX_LEN = 256`, real factory MAC, auto clean-channel selection persisted in `"wifi_ch"`, `pairingOpen` lock, `QL_RX`/`QL_TX`/`QL_SYS`/`HUB_INFO`/`SET_CHANNEL`/`SCAN_CHANNEL`/`PAIR_MODE`, `isButtonBoxSlot()` scene guards, legacy `BOX_ID:*` bridge).
- Migrated `button-box` (`v3.0`), `toy-bomb` (`v2.0`), and `quest-box` (`v2.0`, incl. `rfidAutoUnlock` toggle and `QBOX_EVT`/`QBOX_CMD`) onto `QuestNode` with remote SoftAP `ENTER_OTA` and `IDENTIFY` support.

## 3. Phase 1 Reorganization (2027-01-02)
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

## 4. Next Steps
- Optional follow-up: hardware integration smoke testing with physical Receiver Hub `v3.0`, Button Box `v3.0`, ToyBomb `v2.0`, and QuestBox `v2.0`; commit Phase 3 changes once approved.

_Last curated: 2027-01-02 (Phase 3 multi-device driver-app complete)_
