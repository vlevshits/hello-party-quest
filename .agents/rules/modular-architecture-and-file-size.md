# Modular Architecture & File Size Limits

## 1. File Size Ceilings
- **Recommended:** 200–500 lines. **Soft warning:** 600 lines. **Hard ceiling:** 800 lines.
- Applies to source files in `host-app/src/` (`.ts`, `.tsx`), `host-app/src-tauri/src/` (`.rs`),
  `host-app/src-tauri/gen/apple/Sources/` (`.swift`, `.mm`) and firmware `src/` (`.cpp`, `.h`).
- **Exempt:** pure data tables (`host-app/src/data/*`) and translation dictionaries — but prefer
  splitting dictionaries per namespace when they grow. Known oversized files are tracked in
  `docs/memory-bank/codebase-map.md` (Hotspots) and `docs/technical-debt.md`; do not grow them
  further — split when touching them.

## 2. Directory-Module Refactoring Pattern
- **TypeScript:** convert `path/module.ts(x)` into a folder of cohesive submodules and re-export
  via a barrel (`index.ts` with `export * from './submodule'`) so existing imports keep working.
- **Rust:** convert `module.rs` into `module/mod.rs` + submodules; re-export with `pub use`.
- **Firmware:** split `main.cpp` into `src/<concern>.cpp` + `include/<concern>.h`
  (e.g. `espnow_link`, `ble_nus`, `serial_protocol`, `led_ring`, `power`), keeping `setup()`/`loop()` thin.

## 3. Cohesion & Layering Rules
- **Game modes:** pure logic/state machine in `host-app/src/modes/<mode>/index.ts`; UI in
  `host-app/src/components/modes/<mode>/{admin-controls,presenter-view}.tsx`; shared bits in
  `components/modes/shared/`. Mode metadata only in `modes/config.ts`.
- **Hooks** own side effects and device/state orchestration; components stay presentational.
- **Large modals/pages** delegate sections, rows and dialogs to sub-components in their domain folder.
- **Tauri commands** stay thin; transport logic lives in `serial.rs` / `ble.rs` / `macros.rs`.
- **Protocol constants** (opcodes, packet structs) must be defined once per tier and kept in sync
  with `docs/en/03_serial_protocol.md`.

