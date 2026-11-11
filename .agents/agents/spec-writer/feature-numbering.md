# Canonical Feature Numbering

Shared 1:1 between `docs/en/features/NN-<slug>.md`, `docs/ru/features/NN-<slug>.md`, and `docs/memory-bank/features/NN-<slug>.md`.

## Platform & Hardware Features (`00`–`19`)

| # | Slug | Scope |
| :- | :--- | :--- |
| `00` | `internationalization` | Bilingual EN/RU dictionary (`useI18n.ts`), locale switching & persistence |
| `01` | `serial-ble-transport` | USB Serial (115200 8N1) & BLE NUS transport, ASCII command framing, Tauri events |
| `02` | `receiver-hub-firmware` | ESP32-WROOM-32 gateway hub: ESP-NOW Channel 1, BLE GATT server, USB bridge, NVS registry |
| `03` | `button-box-firmware` | ESP32-C3 SuperMini remote: arcade input, FastLED WS2812 animations, ESP-NOW, probing, deep sleep |
| `04` | `device-registry-and-test-mode` | Connected box cards, naming/probing, LED animation control, mock button boxes / test mode |
| `05` | `team-management` | Rosters, palettes, 4 box assignment models, unique-team rules, auto-assign, stage leaderboard |
| `06` | `game-mode-framework` | Pluggable mode interface, `ModeSelector`, `RoundControlCenter`, shared press/scoring lifecycle |
| `07` | `projector-display` | Spectator `ProjectorView`, desktop secondary window, iPad external screen (`ExternalDisplayManager.swift`) |
| `08` | `sound-engine` | Polyphonic Web Audio synthesizer, sound packs, custom IndexedDB audio uploads |
| `09` | `macro-emulation-accessibility` | `enigo` OS keystroke injection & macOS Accessibility permission checks |
| `10` | `settings-and-persistence` | `GeneralSettingsModal`, backlight/projector config, `localStorage` / `IndexedDB` / JSON export |
| `11` | `app-shell-and-navigation` | Responsive Mac sidebar / `IpadToolbar` layout, `Console` log drawer, window routing |

## Game Modes (`20`–`30` → Mode Enum Index `0`–`10`)

| # | Slug | Mode Key | Display Name (EN / RU) |
| :- | :--- | :--- | :--- |
| `20` | `mode-direct-emulation` | `simple` (0) | Direct Emulation / Прямая эмуляция |
| `21` | `mode-buzzer-duel` | `firstWin` (1) | Buzzer Duel / Дуэль на кнопках |
| `22` | `mode-all-press` | `pressAll` (2) | All-Press Challenge / Нажми все |
| `23` | `mode-color-match` | `colorMatch` (3) | Color Match / Цветовой матч |
| `24` | `mode-simon-says` | `simon` (4) | Simon Says / Саймон говорит |
| `25` | `mode-hot-potato` | `hotPotato` (5) | Hot Potato / Горячая картошка |
| `26` | `mode-fastest-finger` | `fastestFinger` (6) | Fastest Finger / Самый быстрый палец |
| `27` | `mode-whack-a-mole` | `whackMole` (7) | Whack-a-Mole / Поймай крота |
| `28` | `mode-elimination` | `elimination` (8) | Elimination / На выбывание |
| `29` | `mode-guess-the-movie` | `guessMovie` (9) | Guess the Movie / Угадай фильм |
| `30` | `mode-guess-the-picture` | `guessPicture` (10) | Guess the Picture / Угадай картинку |

New platform features take `12`–`19`; new game modes take `31+`. Never renumber existing files.

