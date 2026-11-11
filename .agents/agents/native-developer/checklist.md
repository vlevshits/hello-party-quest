# Rust & iOS Native Engineering Checklist

1. **Error Handling & Concurrency**
   - Zero `unwrap()` or `expect()` on runtime serial, BLE, IPC, or file paths; return `Result<T, String>` (or typed errors serialized cleanly to Tauri).
   - Never block Tokio worker threads: run blocking `serialport` reads on dedicated OS threads; run `btleplug` notification streams on spawned Tokio tasks.
   - Never hold `std::sync::Mutex` guards across `.await` points.
2. **BLE NUS & CoreBluetooth Lifecycle (`.agents/rules/ios-deployment.md`)**
   - Always abort background notification stream task handles (`task_handle.abort()`) **before** disconnecting a BLE peripheral so `CBPeripheral` references do not hang on iPadOS.
   - Handle line fragmentation across BLE MTU chunks cleanly (accumulate until `\n` before emitting lines).
3. **Target Gating & Apple FFI**
   - Gate desktop-only dependencies (`serialport`, `enigo`) with `#[cfg(not(target_os = "ios"))]` / `#[cfg(target_os = "macos")]` as appropriate.
   - Keep `extern "C"` FFI signatures in `lib.rs` byte-compatible with `@_cdecl` functions in `gen/apple/Sources/quest-hub/ExternalDisplayManager.swift`.
   - Keep `gen/apple/project.yml` and `Info.plist` compatible with `xcodegen generate`.
4. **Multi-Window & External Display Projector**
   - Desktop opens/manages Tauri window `projector`; iPadOS bridges external AirPlay/USB-C `UIScreen` via `ExternalDisplayManager.swift` (`WKWebView` + `window.postMessage` JSON escaping).
5. **Security & Capabilities**
   - Keep Tauri capabilities (`capabilities/*.json`) minimal; validate paths and payloads in `save_json_file` and `macros.rs`.

