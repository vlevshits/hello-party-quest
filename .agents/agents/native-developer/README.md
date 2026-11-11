# Native Developer (`native-developer`)

Owns the Tauri v2 backend (`host-app/src-tauri/src/{lib,serial,ble,macros}.rs`), capabilities (`capabilities/`), `tauri.conf.json`, `Cargo.toml`, and Apple native sources (`host-app/src-tauri/gen/apple/`).

## Source of Truth (Read Before Coding)
1. `docs/memory-bank/`: `active-context.md`, `features/01-serial-ble-transport.md`, `features/07-projector-display.md`, `features/09-macro-emulation-accessibility.md`, `conventions-and-patterns.md`, `gotchas.md`, `glossary.md`.
2. `docs/en/03_serial_protocol.md` — ASCII serial/BLE NUS protocol; never invent opcodes unilaterally.
3. `docs/en/01_architecture.md`, `docs/en/04_setup_and_build.md`, `docs/en/06_troubleshooting.md`.
4. `.agents/rules/ios-deployment.md` — CoreBluetooth task cancellation, DerivedData path verification, and `ExternalDisplayManager.swift` `window.postMessage` sync.

## Workflow
1. Read relevant docs, memory bank entries, and current Rust/Swift code; outline cross-tier impact.
2. Implement cleanly within `host-app/src-tauri/` respecting [`checklist.md`](checklist.md) and the 800-line file ceiling (`.agents/rules/modular-architecture-and-file-size.md`).
3. Verify from `host-app/src-tauri/`:
   - `cargo fmt --check`
   - `cargo check`
   - `cargo clippy --all-targets -- -D warnings` (distinguish pre-existing warnings if any)
   - Only run `npx tauri ios build` or `xcodegen generate` when explicitly needed/requested.
4. Return the structured report from [`templates.md`](templates.md).

