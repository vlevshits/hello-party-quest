# Quest Hub — Feature Specifications Index

> **Language:** English · [Русская версия](../../ru/features/README.md) · **Chapters:** [01 Architecture](../01_architecture.md) · [02 Gameplay](../02_gameplay_mechanics.md) · [03 Protocol](../03_serial_protocol.md) · [04 Setup & Build](../04_setup_and_build.md) · [05 Configuration](../05_configuration.md) · [06 Troubleshooting](../06_troubleshooting.md)

Canonical specification catalog for **Quest Hub (Hello Party Quest)** (`v0.1.7`). Feature numbers (`00`–`11` platform & hardware, `20`–`31` game modes mapped to `OperatingMode` indices `0`–`11`) are shared 1:1 across `docs/en/features/`, `docs/ru/features/`, and `docs/memory-bank/features/`.

## Platform & Hardware Features (`00`–`11`)

| # | Feature | Status | Primary Code Locations | Summary |
| :-: | :--- | :---: | :--- | :--- |
| `00` | [Internationalization (EN/RU)](00-internationalization.md) | Implemented | `host-app/src/i18n/`, `contexts/I18nContext.tsx`, `IpadToolbar.tsx` | Synchronous English/Russian UI dictionary (~600 keys across 6 domain modules), locale auto-detection, and cross-window projector sync. |
| `01` | [Serial & BLE Transport](01-serial-ble-transport.md) | Implemented | `src-tauri/src/{serial,ble}.rs`, `services/serialReceiver.ts` | Unified `115200` 8N1 USB UART and `180`-byte chunked BLE NUS (`6e400001-...`, MTU `247`) ASCII command/telemetry transport. |
| `02` | [Receiver Hub Firmware](02-receiver-hub-firmware.md) | Implemented | `firmware-receiver/{include/main.h,src/*.{h,cpp}}` | 5-module FreeRTOS ESP32 gateway hub (`DE:AD:BE:EF:32:01`) with `1..10` NVS registry, `standby_*` separation, and Hard Red vs Custom-RGB Soft Lock. |
| `03` | [Button Box Firmware](03-button-box-firmware.md) | Implemented | `firmware-button-box/{include/main.h,src/main.cpp}` | ESP32-C3 wireless player unit: active-LOW `GPIO 3` input, 32-LED WS2812 FastLED engine (6 animations), ESP-NOW, 10-min deep sleep. |
| `04` | [Device Registry & Test Mode](04-device-registry-and-test-mode.md) | Implemented | `hooks/{useButtonBox.ts,devices/*.ts}`, `contexts/DevicesContext.tsx`, `components/{DeviceGrid,DeviceCard}.tsx` | Dynamic box discovery, palette/animation sync, hardware `PROBE` strobe, `set_hotkey` mapping, custom box name persistence, and 4-box hardware-free Test Mode. |
| `05` | [Team Management](05-team-management.md) | Implemented | `hooks/{useTeamManager.ts,teams/*.ts}`, `contexts/TeamsContext.tsx`, `components/TeamManager/` | Roster templates, active match teams, 4 assignment models, 1:1 Buzz-to-Assign, turn rotation, and Raw/Grand Prix stage scoring. |
| `06` | [Game Mode Framework](06-game-mode-framework.md) | Implemented | `modes/{config,registry,types,index}.ts`, `contexts/GameSessionContext.tsx`, `RoundControlCenter.tsx` | Pluggable 3-layer mode architecture (headless hook + lazy `MODE_REGISTRY` `Admin`/`Presenter` pairs), active-round guard, and Master Pause timer freeze. |
| `07` | [Projector Display](07-projector-display.md) | Implemented | `components/App/ProjectorApp.tsx`, `ProjectorView.tsx`, `hooks/projector/*.ts`, `gen/apple/Sources/quest-hub/ExternalDisplay*.swift` | Dedicated iPadOS `UIWindowScene` external display (USB-C/HDMI/AirPlay, no modal fallback) and desktop secondary `WebviewWindow` with single `html` zoom scaling. |
| `08` | [Sound Engine](08-sound-engine.md) | Implemented | `services/soundEngine.ts`, `services/sound/packs/*.ts`, `services/customSoundStorage.ts` | Modular polyphonic Web Audio synthesizer (4 built-in packs × 8 `SoundEffectType` cues + Simon pentatonic scale) and IndexedDB custom audio overrides. |
| `09` | [Macro Emulation & Accessibility](09-macro-emulation-accessibility.md) | Implemented | `src-tauri/src/{macros,serial}.rs`, `hooks/useAccessibilityPermission.ts` | Mode-0-gated (`set_macros_enabled`) `enigo 0.6` OS keystroke synthesis with Carbon keycodes and macOS `AXIsProcessTrusted()` polling. |
| `10` | [Settings & Persistence](10-settings-and-persistence.md) | Implemented | `components/Settings/{GeneralSettingsModal.tsx,tabs/*.tsx}`, `lib/imageOptimizer.ts` | Modular 3-tab settings modal (Projector, Backlights, Audio) backed by 24 `localStorage` keys, 2 `IndexedDB` stores, CSP, and JSON export. |
| `11` | [App Shell & Navigation](11-app-shell-and-navigation.md) | Implemented | `App.tsx`, `components/App/{OperatorApp,ProjectorApp}.tsx`, `IpadToolbar.tsx`, `Sidebar.tsx`, `src-tauri/src/lib.rs` | Lazy-split `OperatorApp`/`ProjectorApp` shell, safe-area Mac/iPad layout, `Space`/`⌘B` shortcuts, log dock, and macOS menu-bar tray. |

## Game Modes (`20`–`31` → `OperatingMode` `0`–`11`)

| # | Mode (`OperatingMode`) | Status | Primary Code Locations | Summary |
| :-: | :--- | :---: | :--- | :--- |
| `20` | [Mode 0 — Direct Emulation](20-mode-direct-emulation.md) (`Simple = 0`) | Implemented | `modes/simple/index.ts`, `components/modes/simple/` | Instant OS hotkey trigger per press with `1000 ms` visual press flash and no round lockouts. |
| `21` | [Mode 1 — Buzzer Duel](21-mode-buzzer-duel.md) (`FirstWin = 1`) | Implemented | `modes/firstWin/index.ts`, `components/modes/firstWin/` | Classic quiz lockout: first buzz wins the floor, freezes reaction timer, and issues `LOCK_OTHERS`. |
| `22` | [Mode 2 — All-Press Challenge](22-mode-all-press.md) (`PressAll = 2`) | Implemented | `modes/pressAll/index.ts`, `components/modes/pressAll/` | Cooperative check-in where every non-excluded box must press once (`LOCK:<id>`) to complete the round. |
| `23` | [Mode 3 — Color Match](23-mode-color-match.md) (`ColorMatch = 3`) | Implemented | `modes/colorMatch/index.ts`, `components/modes/colorMatch/` | Shuffles palette colors across boxes and challenges players to hit the screen's target color over `N` rounds. |
| `24` | [Mode 4 — Simon Says](24-mode-simon-says.md) (`Simon = 4`) | Implemented | `modes/simon/index.ts`, `components/modes/simon/` | Host-stepped memory sequence mode with pentatonic tones and growing multi-step recall rounds. |
| `25` | [Mode 5 — Hot Potato](25-mode-hot-potato.md) (`HotPotato = 5`) | Implemented | `modes/hotPotato/index.ts`, `components/modes/hotPotato/` | Minesweeper-style tension round: one box is secretly armed (`hotBoxId`); safe presses lock out while hitting the hot box explodes. |
| `26` | [Mode 6 — Fastest Finger](26-mode-fastest-finger.md) (`FastestFinger = 6`) | Implemented | `modes/fastestFinger/index.ts`, `components/modes/fastestFinger/` | Red-to-green reflex sprint (`1.5–5.0 s` wait) with false-start disqualification and millisecond split tracking. |
| `27` | [Mode 7 — Whack-a-Mole](27-mode-whack-a-mole.md) (`WhackMole = 7`) | Implemented | `modes/whackMole/index.ts`, `components/modes/whackMole/` | Timed arcade reflex mode lighting random orange mole targets (`255,100,0`) against score and countdown limits. |
| `28` | [Mode 8 — Elimination](28-mode-elimination.md) (`Elimination = 8`) | Implemented | `modes/elimination/index.ts`, `components/modes/elimination/` | Last-player-standing survival across `N - 1` reflex rounds; slowest press (or false start) is eliminated each round. |
| `29` | [Mode 9 — Guess the Movie](29-mode-guess-the-movie.md) (`GuessMovie = 9`) | Implemented | `modes/guessMovie/index.ts`, `data/defaultMovies.ts`, `components/modes/guessMovie/` | 3-stage (`3/2/1` pts) emoji movie quiz with 95 built-in titles, 7 playlists, CRUD/JSON manager, hardware LED sync, and same-stage rebound lockouts. |
| `30` | [Mode 10 — Guess the Picture](30-mode-guess-the-picture.md) (`GuessPicture = 10`) | Implemented | `modes/guessPicture/index.ts`, `services/pictureStorage.ts`, `components/modes/guessPicture/` | 3-stage (`3/2/1` pts) Zoom/Blur/Random image reveal quiz with VS category matchups, hardware LED sync, and IndexedDB image sets. |
| `31` | [Mode 11 — Quiz](31-mode-quiz.md) (`Quiz = 11`) | Implemented | `modes/quiz/`, `components/modes/quiz/`, `components/QuizManager/`, `services/quiz{Storage,Media,Bundle}.ts`, `src-tauri/src/quiz_media/`, `gen/apple/Sources/quest-hub/{ExternalDisplayManager+WebViewBridge,QuizMediaSchemeHandler,QuizBundlePicker}.swift` | Fullscreen slide-deck quiz with `BuzzerRun` & `Choice`, `pointsEnabled`/`timerEnabled`, `6` layouts, local `qhmedia://` media, `.qhquiz` ZIP packs, leaderboard overlay, and podium. |

## Cross-Cutting References
- **Known Issues & Technical Debt:** [`docs/technical-debt.md`](../../technical-debt.md) (`TD-001`–`TD-015`)
- **Domain Glossary (EN/RU):** [`docs/memory-bank/glossary.md`](../../memory-bank/glossary.md)
