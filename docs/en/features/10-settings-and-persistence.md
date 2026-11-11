# Settings & Persistence

> **Status:** Implemented · **Code:** `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/lib/imageOptimizer.ts`, `host-app/src/services/pictureStorage.ts`, `host-app/src/services/customSoundStorage.ts` · **Related:** [01 Architecture](../01_architecture.md), [05 Configuration](../05_configuration.md)

## 1. Overview
Centralized configuration dialog (`GeneralSettingsModal`) and offline-first persistence architecture spanning **24 `localStorage` keys**, **2 `IndexedDB` binary/media databases**, ESP32 **Flash NVS** (`"receiver-hub"`), and desktop native file export (`save_json_file`). Zero cloud accounts or external servers are required.

## 2. User Experience
- **Operator Console (iPad / Mac):** Opening **Settings** from `Sidebar` launches `GeneralSettingsModal` with three tabs:
  1. **Projector:** Zoom slider (`1.0x`–`3.0x`, `0.25x` step) + quick presets (`Fit 1.0x`, `100% 1.5x`, `Fill 2.0x`), custom spectator title input, `Show Header` / `Show Footer` switches, and wallpaper upload (downscaled client-side to `1920 px` JPEG `0.85`).
  2. **Button Backlights:** 6 `ButtonAnimationMode` tiles (`Breathing`, `Solid Glow`, `Circle Orbit`, `Rainbow Flow`, `Sparkle Twinkle`, `Heartbeat Pulse`) and 10 `COLOR_PALETTE_PRESETS` (including `Turn Off LEDs` / `"off"`).
  3. **Audio & Sound FX:** Master volume, mute switch, 5 `SoundPackId` cards, and 7 per-event preview/custom upload rows.
- **Spectator Projector:** Receives updated zoom, title, header/footer toggles, and optimized wallpaper immediately via `useProjectorSync`.
- **Hardware Feedback:** Changing backlight settings broadcasts `SET_ANIM_ALL:<anim>` (`selectAnimationMode`) or per-box `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]` (`selectPalette`) to connected Button Boxes and persists in Hub NVS.

## 3. Rules & Behaviour
- **Key Naming & Versioning:** All WebView `localStorage` keys use the `quest_hub_` prefix; structured JSON schemas append `_v1` or `_v2` suffixes.
- **Tiered Quota Resilience:** Small scalar preferences and JSON rosters live in synchronous `localStorage` for instant first-render hydration, whereas multi-megabyte custom audio Data URIs and `GuessPicture` image sets live in `IndexedDB`, wrapping optional `localStorage` mirror writes in `try / catch` to survive WebKit's ~5 MB `QuotaExceededError`.
- **Image Optimization (`optimizeImageFile`):** Raster uploads (`Projector` wallpaper and `GuessPicture` batches of `3`) are drawn onto an HTML5 `<canvas>` capped at `1920 px` longest edge and encoded as `image/jpeg` at quality `0.85` (`image/svg+xml` files pass through untouched).

## 4. Configuration & Persistence
### 4.1 `localStorage` Inventory (24 Keys)
| Category | Keys (`quest_hub_*`) | Default / Format |
| :--- | :--- | :--- |
| Shell & Transport (3) | `lang`, `connection_mode`, `test_mode` | Auto `"en"\|"ru"`, `"serial"\|"ble"`, `"false"` |
| Backlights (2) | `selected_palette`, `selected_animation` | `"VIBRANT_NEON"` (or `"off"`), `"BREATHING"` |
| Projector (5) | `projector_zoom`, `projector_title`, `projector_bg`, `projector_show_header`, `projector_show_footer` | `"2"`, `"QUEST SPECTATOR"`, unset, `"true"`, `"true"` |
| Teams & Scoring (7) | `roster_templates_v2`, `active_template_id_v2`, `session_teams_v2`, `box_assignments_v2`, `game_format_v2`, `scoring_mode_v2`, `auto_advance_turns` | `"template-standard-4"`, `"team"`, `"RAW"`, `"false"` |
| Audio (4) | `sound_preset`, `sound_master_volume`, `sound_is_muted`, `custom_sound_files` | `"TV_QUIZ"`, `"0.8"`, `"false"`, `{}` backup |
| Media Trivia (3) | `guess_movies_v2`, `movie_lists_v1`, `guess_picture_sets_v1` | Seeded `DEFAULT_MOVIES` / `DEFAULT_MOVIE_LISTS` / fallback sets |

### 4.2 `IndexedDB` & Hardware NVS Stores
| Store | Namespace / Object Store | Owner | Contents |
| :--- | :--- | :--- | :--- |
| `IndexedDB` (`v1`) | `quest_hub_sound_db` → `custom_sound_store` | `customSoundStorage.ts` | `SoundEffectType` → audio Data URI |
| `IndexedDB` (`v1`) | `quest_hub_picture_db` → `picture_store` | `pictureStorage.ts` | `"picture_sets_v1"` → `PictureSet[]` |
| ESP32 Flash NVS | `Preferences` `"receiver-hub"` | `firmware-receiver` | `act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_` (`0..9`) |

## 5. Technical Architecture
```mermaid
flowchart TD
  Modal["GeneralSettingsModal (3 Tabs)"] --> LS["localStorage (24 quest_hub_* keys)"]
  Modal -->|"Upload Audio / Images"| Opt["optimizeImageFile / FileReader"]
  Opt --> IDB["IndexedDB (quest_hub_sound_db & quest_hub_picture_db)"]
  Modal -->|"selectPalette / selectAnimationMode"| Hub["Receiver Hub NVS ('receiver-hub')"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `appearanceSettingsTitle`, `projectorSettingsTab`, `backlightSettingsTab`, `soundSettingsTab`, `buttonAnimationTitle`, `globalColorPalette`, `turnOffLeds`.

## 7. Limitations & Edge Cases
- **`GuessPicture` Edits Not Persisted After Seed ([TD-004](../../technical-debt.md)):** `savePictureSets()` is currently called during initial seed/migration in `guessPicture/index.ts`, but omitted on subsequent category/image CRUD and JSON imports.
- **Oversized Modal File ([TD-011](../../technical-debt.md)):** `GeneralSettingsModal.tsx` is `819` lines (above the 800-line ceiling) and should be split into per-tab subcomponents.
- **Unvalidated JSON Media Imports ([TD-012](../../technical-debt.md)):** Importing `GuessMovie` / `GuessPicture` JSON packs requires schema and URL-scheme (`data:image/` or `https:`) validation, plus an explicit CSP in `tauri.conf.json`.
- **iOS JSON Export Stub:** `save_json_file` in `src-tauri/src/lib.rs` opens a native `rfd::AsyncFileDialog` on desktop but returns `Ok(false)` on iOS.

## 8. Acceptance Checklist
- [ ] Reloading the host app restores language, transport mode, projector settings, team rosters, backlight palette/animation, and audio settings from `localStorage`.
- [ ] Uploading a high-resolution projector wallpaper downscales it to `<= 1920 px` JPEG (`0.85`) and syncs it to `ProjectorView`.
- [ ] Selecting any of the 10 palettes or 6 animations updates connected Button Boxes immediately and persists across restarts.
- [ ] Large custom sound uploads store cleanly in `IndexedDB` without throwing unhandled `QuotaExceededError` exceptions.
