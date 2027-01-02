# Modular Architecture & File Size Limits

## 1. File Size Ceilings
- **Recommended:** 200–500 lines. **Soft warning:** 600 lines. **Hard ceiling:** 800 lines.
- Applies to source files in `driver-app/crates/*/src/` (`.rs`), `firmware/libs/*/src/` (`.h`, `.cpp`),
  `firmware/receiver/src/` (`.h`, `.cpp`), `firmware/devices/*/src/` (`.h`, `.cpp`), and `examples/boop-bash/src/` (`.ts`).
- Known oversized files are tracked in `docs/memory-bank/codebase-map.md` (Hotspots) and
  `docs/technical-debt.md`; do not grow them further — split when touching them.

## 2. Directory-Module Refactoring Pattern
- **Rust:** convert `module.rs` into `module/mod.rs` + submodules; re-export with `pub use`.
- **Firmware:** keep shared wire structs and OTA logic in `firmware/libs/quest_link/` and shared
  FastLED animations in `firmware/libs/quest_led_fx/`. Split device `main.cpp` files into
  `src/<concern>.cpp` + `src/<concern>.h`, keeping `setup()`/`loop()` thin.
- **TypeScript examples:** keep driver client/protocol code cleanly separated from game logic.

## 3. Cohesion & Protocol Rules
- **Wire structs** live once in `firmware/libs/quest_link/src/quest_wire.h` with `static_assert` size checks.
- **Driver protocol types** live once in `driver-app/crates/quest-driver-protocol/` and drive `/schema` and `/llms.txt`.
- **Device safety limits** (e.g., solenoid thermal pulse max, cooldown, limit switches) stay enforced in device firmware.
