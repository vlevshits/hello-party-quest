# Settings & Persistence

> **Status:** Implemented · **Code:** `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/components/Settings/tabs/{ProjectorTab,LightingTab,AudioTab}.tsx`, `host-app/src/contexts/ThemeContext.tsx`, `host-app/src/lib/imageOptimizer.ts`, `host-app/src/services/pictureStorage.ts`, `host-app/src/services/customSoundStorage.ts` · **Related:** [01 Architecture](../01_architecture.md), [05 Configuration](../05_configuration.md)

## 1. Overview
Centralized configuration dialog (`GeneralSettingsModal` + modular `ProjectorTab`, `LightingTab`, and `AudioTab`) and offline-first persistence architecture spanning **25 `localStorage` keys**, **2 `IndexedDB` binary/media databases**, ESP32 **Flash NVS** (`"receiver-hub"`), Content Security Policy (`tauri.conf.json`), and desktop/web JSON export (`exportJsonFile` / `save_json_file`). Zero cloud accounts or external servers are required.

## 2. User Experience
- **Operator Console (iPad / Mac):** Opening **Settings** from `Sidebar` launches `GeneralSettingsModal` with three tabs:
  1. **Projector (`ProjectorTab.tsx`):** Zoom stepper (`1.0×`–`3.0×`, `0.25×` step) + quick presets (`Fit 1.0×`, `1.5× (Standard)`, `Fill 2.0×`), custom spectator title input, `Show Header` / `Show Footer` switches, and wallpaper upload (downscaled client-side to `1920 px` JPEG `0.85`).
  2. **Button Backlights (`LightingTab.tsx`):** 6 `ButtonAnimationMode` tiles (`Breathing`, `Solid Glow`, `Circle Orbit`, `Rainbow Flow`, `Sparkle Twinkle`, `Heartbeat Pulse`) and 10 `COLOR_PALETTE_PRESETS` (including `Turn Off LEDs` / `"off"`).
  3. **Audio & Sound FX (`AudioTab.tsx`):** Master volume, mute switch, 5 `SoundPackId` cards, and **8 per-event preview/custom upload rows** (`SoundEffectType`).
- **Spectator Projector:** Receives updated zoom, title, header/footer toggles, and optimized wallpaper immediately via `useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`).
- **Hardware Feedback:** Changing backlight settings broadcasts `SET_ANIM_ALL:<anim>` (`selectAnimationMode`) or per-box `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]` (`selectPalette`) to connected Button Boxes and persists in Hub NVS.

## 3. Rules & Behaviour
- **Key Naming & Versioning:** All WebView `localStorage` keys use the `quest_hub_` prefix; structured JSON schemas append `_v1` or `_v2` suffixes.
- **Tiered Quota Resilience:** Small scalar preferences and JSON rosters live in synchronous `localStorage` for instant first-render hydration, whereas multi-megabyte custom audio Data URIs and `GuessPicture` image sets live in `IndexedDB`, wrapping optional `localStorage` mirror writes in `try / catch` to survive WebKit's ~5 MB `QuotaExceededError`.
- **Image Optimization (`optimizeImageFile`):** Raster uploads (`Projector` wallpaper and `GuessPicture` batches of `3`) are drawn onto an HTML5 `<canvas>` capped at `1920 px` longest edge and encoded as `image/jpeg` at quality `0.85` (`image/svg+xml` files pass through untouched).

## 4. Configuration & Persistence
### 4.1 `localStorage` Inventory (25 Keys)
| Category | Keys (`quest_hub_*`) | Default / Format |
| :--- | :--- | :--- |
| Shell & Transport (4) | `lang`, `theme` (`StorageKey.Theme`), `connection_mode`, `test_mode` | Auto `"en"\|"ru"`, `"dark"` (`"dark"\|"light"` via `ThemeContext`), `"serial"\|"ble"`, `"false"` |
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
| ESP32 Flash NVS | `Preferences` `"receiver-hub"` | `firmware-receiver` | `act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_` (`1..10`, storing `standby_*` colors & animations) |

## 5. Technical Architecture
```mermaid
flowchart TD
  Modal["GeneralSettingsModal (ProjectorTab / LightingTab / AudioTab)"] --> LS["localStorage (25 quest_hub_* keys)"]
  Modal -->|"Upload Audio / Images"| Opt["optimizeImageFile / FileReader"]
  Opt --> IDB["IndexedDB (quest_hub_sound_db & quest_hub_picture_db)"]
  Modal -->|"selectPalette / selectAnimationMode"| Hub["Receiver Hub NVS ('receiver-hub' standby_*)"]
```

## 6. Localization
- **Key Prefixes (`src/i18n/`):** `appearanceSettingsTitle`, `projectorSettingsTab`, `backlightSettingsTab`, `soundSettingsTab`, `buttonAnimationTitle`, `globalColorPalette`, `turnOffLeds`.

## 7. Limitations & Edge Cases
- **iOS JSON Export Fallback:** `save_json_file` in `src-tauri/src/lib.rs` opens a native `rfd::AsyncFileDialog` on desktop and returns `Ok(false)` on iOS, where `exportJsonFile` falls back to Web Share / `<a download>` Blob export.
- **JSON Pack Size Caps:** Media and roster JSON imports validate schema, item counts, and safe `imageUrl` schemes (`data:image/` or `https:`), rejecting malformed or oversized files (`> 50 MB` for picture packs, `> 10 MB` for movie packs).

## 8. Acceptance Checklist
- [ ] Reloading the host app restores language, theme (`quest_hub_theme`), transport mode, projector settings, team rosters, backlight palette/animation, and audio settings from `localStorage`.
- [ ] Uploading a high-resolution projector wallpaper downscales it to `<= 1920 px` JPEG (`0.85`) and syncs it to `ProjectorView`.
- [ ] Selecting any of the 10 palettes or 6 animations updates connected Button Boxes immediately and persists across restarts.
- [ ] Large custom sound uploads store cleanly in `IndexedDB` without throwing unhandled `QuotaExceededError` exceptions.
