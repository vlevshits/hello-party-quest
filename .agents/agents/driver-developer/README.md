# Driver Developer — Reference Guide

## 1. Crate Map (`driver-app/`)
- `crates/quest-driver-protocol/` — Shared JSON `v1` protocol types, `ClientMessage`/`ServerMessage`, JSON Schema generation (`schemars`).
- `crates/quest-driver-core/` — USB Serial & BLE NUS transports, ASCII codec, lease state machine, virtual simulator, Phone Remote AP integration, GitHub Releases & SoftAP OTA manager, Axum HTTP/WS server, MCP server.
- `crates/quest-driver-app/` — GPUI operator UI, system tray icon, always-on-top mini widget, MCP stdio bridge (`quest-driver-mcp`).
- `packaging/` — macOS DMG & Windows MSI packaging scripts.
- `skill/quest-driver/` — Portable AI agent integration skill.

## 2. Reading Order
1. `docs/memory-bank/README.md` and `docs/memory-bank/active-context.md`
2. `docs/en/07_driver_protocol.md`
3. Relevant files in `driver-app/crates/`

## 3. Verification Commands
```bash
cargo clippy --all-targets --workspace --manifest-path driver-app/Cargo.toml -- -D warnings
cargo test --workspace --manifest-path driver-app/Cargo.toml
```
