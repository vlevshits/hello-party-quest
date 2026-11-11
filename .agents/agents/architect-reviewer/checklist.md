# Cross-Tier Review Checklist

1. **Doc & Protocol Conformance**
   - Every opcode, ASCII command, and binary struct matches across `firmware-button-box/`, `firmware-receiver/`, `host-app/src-tauri/src/{serial,ble}.rs`, `host-app/src/services/serialReceiver.ts`, and `docs/en/03_serial_protocol.md`.
2. **Layering & Modularity**
   - Pure game state machines in `host-app/src/modes/<mode>/index.ts`; UI in `components/modes/<mode>/{admin-controls,presenter-view}.tsx`; side effects in `hooks/`; thin Tauri commands in `lib.rs`.
   - File sizes respect `.agents/rules/modular-architecture-and-file-size.md` (≤ 800 lines ceiling for code modules).
3. **Type Safety & Localization**
   - Zero magic strings in logic/props — domain values use `host-app/src/types/enums.ts`.
   - Zero hardcoded UI strings — all copy uses `t('key')` with matching EN and RU entries in `host-app/src/hooks/useI18n.ts`.
   - Strict TypeScript: no `any`, no `@ts-ignore`.
4. **Frontend & Game FSM Robustness**
   - Timers/intervals/subscriptions/AudioNodes cleaned up on unmount and mode switch.
   - No stale closures on rapid button-press callbacks (refs used on hot paths).
   - Projector state sync (`useProjectorSync`, `BroadcastChannel`, iOS `window.postMessage`) handles late-joining or reopened projector views.
5. **Rust & iOS Native Safety**
   - No `unwrap()`/`expect()` on runtime serial, BLE, or IPC paths; Mutexes not held across `.await`.
   - Blocking serial I/O isolated off the Tokio async runtime; BLE notification `task_handle.abort()` called prior to peripheral disconnect on iOS.
   - `#[cfg(target_os = "...")]` guards match between `lib.rs` FFI declarations and `ExternalDisplayManager.swift` `@_cdecl` symbols.
6. **Firmware Safety & Power**
   - `__attribute__((packed))` structs are byte-identical between hub and button box.
   - No blocking work or heavy `Serial` logging inside ISR or ESP-NOW callbacks; shared flags guarded (`volatile` / critical sections).
   - Buffer lengths and packet sizes bounds-checked before casting/copying.
   - Wi-Fi Channel 1 lock + `CONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` preserved on hub; deep-sleep wake pins/timers preserved on button box.
7. **Security & Capabilities**
   - Minimal Tauri v2 capabilities; `enigo` OS keystroke injection strictly gated to Direct Emulation / authorized triggers; safe JSON file export/import validation.
8. **Performance & Sub-5ms Latency**
   - Button-press hot path avoids unnecessary full-tree React re-renders, synchronous `localStorage` thrashing, or audio context stalls.
9. **UI Design Guidelines**
   - Dark zinc glass palette, mode accent tokens, shadcn/ui primitives, `lucide-react` icons, `min-h-[100dvh]`, ≥ 44pt iPad touch targets.
10. **Memory Bank & Tech Debt**
    - Adheres to `ADR-NNN` decisions and avoids `GOT-NNN` pitfalls; new shortcuts logged as `TD-NNN` candidates.

