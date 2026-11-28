# Code Review — Technical Debt Remediation & Register Reconciliation (`2026-11-28`)

## Verdict: APPROVE WITH COMMENTS

Cross-tier review of the `TD-001` / `TD-008` firmware updates, `TD-010` / `TD-015` frontend + Playwright E2E changes, and full spot-check reconciliation of `TD-002`, `TD-003`, `TD-004`, `TD-006`, `TD-007`, `TD-009`, `TD-012`, and `TD-013` against `HEAD` + working tree.

---

## Findings

| # | Severity | Location | Issue | Recommended fix |
| :- | :--- | :--- | :--- | :--- |
| 1 | Minor | [`firmware-button-box/include/main.h:78`](../../firmware-button-box/include/main.h) | `#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)` appears in `main.h` while `#include <esp_arduino_version.h>` is only in [`firmware-button-box/src/main.cpp:7`](../../firmware-button-box/src/main.cpp) (after `#include "main.h"`). If a toolchain core header does not transitively include `esp_arduino_version.h` from `<Arduino.h>`, `main.h` fails preprocessing. | Add `#include <esp_arduino_version.h>` in [`firmware-button-box/include/main.h`](../../firmware-button-box/include/main.h) (matching [`firmware-receiver/src/espnow_transport.h:6`](../../firmware-receiver/src/espnow_transport.h)). |
| 2 | Minor | [`firmware-button-box/src/main.cpp:107-110,220`](../../firmware-button-box/src/main.cpp) | Periodic `sendAnnounce()` unconditionally sets `expectingResponse = false` every `5000 ms`. If the timer fires in the ~3–5 ms window between `sendPressEvent()` and the Hub's `CMD_UNLOCK` reply, the reply sees `expectingResponse == false`, leaving `STATE_PRESSED` to time out into `STATE_FAILED` after `1500 ms`. | Skip periodic `sendAnnounce()` while `expectingResponse` is `true` (or `currentLedState == STATE_PRESSED`). |
| 3 | Minor | [`host-app/src/modes/guessMovie/index.ts:163,171,180`](../../host-app/src/modes/guessMovie/index.ts) | `addMovie`, `updateMovie`, and `removeMovie` still execute `localStorage.setItem(StorageKey.GuessMovies, ...)` inside `setAllMoviesState((prev) => ...)` updaters (remaining `TD-010` impure updater). | Mirror [`useSessionTeams.ts`](../../host-app/src/hooks/teams/useSessionTeams.ts) (`useLatest` ref + synchronous storage write outside `setAllMoviesState`). |
| 4 | Minor | [`host-app/src/modes/guessMovie/index.ts`](../../host-app/src/modes/guessMovie/index.ts), [`host-app/src/modes/guessPicture/index.ts`](../../host-app/src/modes/guessPicture/index.ts) | While `handleCorrect` now includes `[teamsRef, statusRef]`, other callbacks/effects in both files still omit `useLatest` refs (`teamsRef`, `statusRef`, `boxesRef`, `isMasterPausedRef`), leaving 21 `react-hooks/exhaustive-deps` warnings (`GOT-022`). | Include `useLatest` ref objects in the remaining `useCallback`/`useEffect` dependency arrays. |
| 5 | Minor | [`docs/en/03_serial_protocol.md:39,86-103`](../en/03_serial_protocol.md) | Protocol doc and [`docs/memory-bank/features/02-receiver-hub-firmware.md`](../memory-bank/features/02-receiver-hub-firmware.md) still describe the legacy Hub-side `CMD_UNLOCK` soft-lock workaround (`processSoftLockTimers()`, `350 ms` timer) instead of `CMD_LOCK` Custom-RGB Lock (`TD-001`). | Update `docs/en/03_serial_protocol.md` (and `docs/ru/` at Close) and curate memory bank after `TD-001` closes. |
| 6 | Nit | [`host-app/e2e/game-modes.spec.ts:56-59`](../../host-app/e2e/game-modes.spec.ts) | `WhackMole` test locates `.ring-orange-500` and clicks `"Click"`; on a heavily loaded CI runner, a short mole interval could despawn before click (`retries: 2` mitigates). | Keep as-is or assert mole interval tolerance if CI flakes are observed. |

---

## Scope Audit

### 1. Firmware (`TD-001`, `TD-008`)
- **Packet Compatibility:** `button_box_packet_t` (`2 B`, `__attribute__((packed))`, `static_assert == 2`) and `receiver_packet_t` (`6 B`, `__attribute__((packed))`, `static_assert == 6`) match byte-for-byte between [`firmware-button-box/include/main.h`](../../firmware-button-box/include/main.h) and [`firmware-receiver/include/main.h`](../../firmware-receiver/include/main.h). Opcodes `1..5` (`CMD_SET_COLOR`..`CMD_SET_CONFIG`) align cleanly.
- **`CMD_LOCK` & Standby Separation (`TD-001`):** [`sendConfigToBox`](../../firmware-receiver/src/device_registry.cpp) emits `CMD_UNLOCK` with `(r, g, b, anim_mode)` when unlocked, `CMD_LOCK` with `(255, 0, 0, ANIM_STILL)` for Hard Red Lock (`locked && !soft_locked`), and `CMD_LOCK` with `(dev.r, dev.g, dev.b, dev.anim_mode)` for Custom-RGB Lock (`locked && soft_locked`), while `saveDevice()` writes only `standby_*` so `LOCK`, `PAUSE_ALL`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE`, `PROBE`, and `SET_COLOR` never clobber NVS standby colors. Legacy `processSoftLockTimers()` / `box_hw_locked` scaffolding was cleanly removed.
- **`expectingResponse` Gating (`TD-001`):** [`processEspNowEvents()`](../../firmware-button-box/src/main.cpp) applies `(r, g, b, anim_mode)` on `CMD_LOCK` as well as `1,3,4,5`, enters `STATE_IDLE` immediately when `expectingResponse == false` (no spurious red flash on proactive locks), and enters transient `500 ms` `STATE_LOCKED` red flash when `expectingResponse == true` (locked press / rejection) before returning to `STATE_IDLE` with the configured `(ledR, ledG, ledB, animMode)`.
- **GPIO Wake, Debounce & FreeRTOS Queues (`TD-008`):** `setup()` reads `esp_sleep_get_wakeup_cause()` first and skips `delay(500)` on `ESP_SLEEP_WAKEUP_GPIO`; GPIO wake seeds `lastRawButtonState = LOW` and `debouncedButtonState = LOW` to prevent release/hold double-triggers in `loop()`; `onDataSent`/`onDataRecv` push into `espNowTxAckQueue`/`espNowRxQueue` (`xQueueSend(..., 0)`) drained on `loop()` with `ESP_ARDUINO_VERSION` v2/v3 guards preserved.

### 2. Frontend (`TD-010`) & Playwright E2E (`TD-015`)
- [`useSessionTeams.ts`](../../host-app/src/hooks/teams/useSessionTeams.ts): Uses `sessionTeamsRef = useLatest(sessionTeams)` and updates `sessionTeamsRef.current`, `setSessionTeamsState(next)`, and `writeStorage(...)` synchronously outside any `setState` updater (`0` ESLint warnings).
- [`guessMovie/index.ts`](../../host-app/src/modes/guessMovie/index.ts) & [`guessPicture/index.ts`](../../host-app/src/modes/guessPicture/index.ts): `handleCorrect` computes `next` from `teamsRef.current`, updates state cleanly outside updaters, and includes `[teamsRef, statusRef]` in dependencies.
- **Playwright E2E (`TD-015`):** [`playwright.config.ts`](../../host-app/playwright.config.ts) and 4 specs in [`host-app/e2e/`](../../host-app/e2e) cover shell boot/errors, Test Mode, Light/Dark theme + EN/RU i18n, Team Manager + Grand Prix + Auto-Assign 1:1, FirstWin/PressAll/WhackMole/GuessPicture IndexedDB persistence, and dual-page Operator ↔ Projector sync across `desktop` (`1280×800`) and `ipad` (`1024×768`) viewports with per-test isolated browser contexts.
- **UI Gates:** `./scripts/check-ui-gates.sh` passes cleanly with unchanged baseline (`G3=30`, `G11=2`, `G12=5`, all other gates `0`).

### 3. Technical Debt Register Reconciliation Spot-Check
| ID | Verdict in `HEAD` + Working Tree | Evidence & Residual Notes |
| :--- | :--- | :--- |
| **TD-001** | **Implemented** (working tree) | `firmware-button-box/src/main.cpp`, `firmware-receiver/src/{device_registry,serial_protocol,main}.cpp`; pending `pio run` outside sandbox + protocol doc update. |
| **TD-002** | **Implemented** (`HEAD`) | `device_registry.cpp:141-144,388-411` cleans legacy `act_0` keys and allocates `1..MAX_DEVICES`. |
| **TD-003** | **Implemented** (`HEAD`) | `serial.rs:250-320`, `macros.rs:104-174`, `lib.rs:133-172`, `useHotkeys.ts:44`, `useMacroGate.ts:25-33`, `keybinding-input.tsx:16-50`. |
| **TD-004** | **Implemented** (`HEAD`) | `guessPicture/index.ts:124-130,214-218,451-467`, `usePictureCatalogActions.ts:152-168`, `lib/exportJson.ts`. |
| **TD-006** | **Implemented** (`HEAD`) | `ble_nus.cpp:67-124,185-247`, `espnow_transport.cpp:30-56,132-149`, `main.cpp:24-40`. |
| **TD-007** | **Implemented** (`HEAD`) | `device_registry.cpp:196-238,335-364,422-424`, `espnow_transport.cpp:87-94`. |
| **TD-008** | **Implemented** (working tree) | `firmware-button-box/src/main.cpp:46-51,81-82,235-290`; pending `pio run` outside sandbox. |
| **TD-009** | **Implemented** (`HEAD`) | `ExternalDisplayManager.swift:509-540`, `ble.rs:108-299`, `serial.rs:99-215`. |
| **TD-010** | **Mostly Implemented** | Gameplay FSMs + `ProjectorApp` split + `useModeSwitch` + `Elimination` SFX + `GuessMovie` lockout/stopwatch + `SharedTeamRotation` Grand Prix (`useStageTurnRecorder`) fixed. Remaining: `guessMovie/index.ts:163,171,180` impure `localStorage.setItem` in `setAllMoviesState`, and `DedicatedPerTeam` / `recordTeamStats` wiring (`GOT-020`). |
| **TD-012** | **Implemented** (`HEAD`) | `tauri.conf.json:21` explicit CSP + `jsonValidators.ts:43-306`. |
| **TD-013** | **Implemented** (`HEAD`) | Strict `TranslateFn` (`i18n/index.ts:38`), EN/RU `GuessPicture` defaults (`defaults.ts`), `>= 44pt` `PictureGrid` buttons, `IDBDatabase.close()` (`pictureStorage.ts`, `customSoundStorage.ts`), `MAX_SERIAL_LOGS = 300`, slim `GuessPictureSyncState` (`v: 2`). |
| **TD-015** | **Implemented** (working tree) | `22` Vitest files (`150` tests) + `4` Playwright E2E specs (`host-app/e2e/`); pending `npm run test:e2e` outside sandbox. |

---

## Verification Run
- `cd host-app && npm run build` → PASS (`tsc && vite build` clean)
- `cd host-app && npm test` → PASS (`22` test files / `150` tests passed)
- `cd host-app && npm run lint` → PASS (`0` errors, `123` warnings; `0` warnings on `useSessionTeams.ts`)
- `cd host-app/src-tauri && cargo check && cargo clippy --all-targets` → PASS (`0` errors, `0` warnings)
- `./scripts/check-ui-gates.sh` → PASS (`UI gates passed.`)
- `./scripts/check-memory-bank.sh` → PASS (`1274 refs checked, 0 missing, 0 absolute-path violations`)
- `cd firmware-button-box && pio run` / `cd firmware-receiver && pio run` → **NOT RUN (blocked by sandbox):** PlatformIO CLI failed on `~/.platformio` telemetry/state write (`FileExistsError`).
- `cd host-app && npm run test:e2e` → **NOT RUN:** dev server port binding (`:1420`) not executed in sandbox.

---

## Memory Notes
- **New/changed terms:** Custom-RGB Lock (`locked = true, soft_locked = true` via `CMD_LOCK` with custom `(r, g, b, anim_mode)` directly on Button Box, replacing the receiver-side `CMD_UNLOCK` + `350 ms` `SOFT_LOCK_PRESS_REJECT_MS` workaround).
- **Decisions:** `TD-001` removes `processSoftLockTimers()`, `box_hw_locked`, `lastPressMs`, and `softLockRestoreAtMs` from `firmware-receiver` in favor of native `CMD_LOCK` RGB/anim handling gated by `expectingResponse` in `firmware-button-box`.
- **Gotchas:**
  - `GOT-002`, `GOT-006` (500 ms wake delay), `GOT-007`, `GOT-008`, `GOT-001`, `GOT-004`, `GOT-011`, `GOT-013`, `GOT-015`, `GOT-016`, `GOT-017`, `GOT-021` are resolved (except `guessMovie/index.ts:163,171,180` impure `localStorage.setItem` inside `setAllMoviesState`, and `GOT-020` `DedicatedPerTeam`/`recordTeamStats` wiring).
  - In `firmware-button-box/include/main.h`, `#if ESP_ARDUINO_VERSION` precedes `#include <esp_arduino_version.h>` in `main.cpp` (minor header-order fragility).
- **Code map changes:**
  - `firmware-button-box/include/main.h`: removed `BOX_HARDWARE_ID`, added `static_assert` size checks, `ReceiverPacketCmd` enum (`CMD_SET_COLOR=1..CMD_SET_CONFIG=5`), `processEspNowEvents()` declaration.
  - `firmware-button-box/src/main.cpp`: FreeRTOS queues (`espNowRxQueue`, `espNowTxAckQueue`) + `processEspNowEvents()`, GPIO wake `delay(500)` skip + debounce seeding (`lastRawButtonState = LOW; debouncedButtonState = LOW`), `expectingResponse` gating on `CMD_LOCK`/`CMD_UNLOCK`, `STATE_LOCKED` timeout reduced to `500 ms`.
  - `firmware-receiver/src/{device_registry.{h,cpp},serial_protocol.cpp,main.cpp}`: removed `processSoftLockTimers()`, `box_hw_locked`, `lastPressMs`, `softLockRestoreAtMs`; `sendConfigToBox` now emits `CMD_LOCK` directly for both Hard Red Lock and Custom-RGB Lock.
  - `host-app/playwright.config.ts` & `host-app/e2e/{helpers.ts,game-modes.spec.ts,projector-sync.spec.ts,shell-and-settings.spec.ts,teams-and-assignments.spec.ts}`: added Playwright E2E suite (`desktop` + `ipad` projects).
- **Stale memory:** `docs/memory-bank/features/02-receiver-hub-firmware.md`, `docs/memory-bank/features/03-button-box-firmware.md`, `docs/memory-bank/gotchas.md`, `docs/memory-bank/active-context.md`, and `docs/en/03_serial_protocol.md` need updates to reflect `TD-001`–`TD-004`, `TD-006`–`TD-010`, `TD-012`, `TD-013`, `TD-015` closure and the removal of `processSoftLockTimers()`.
