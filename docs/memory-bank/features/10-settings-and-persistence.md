# Settings & Persistence — Implementation Memory

**Docs:** [EN](../../en/features/10-settings-and-persistence.md) · [RU](../../ru/features/10-settings-and-persistence.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary
Centralized operator configuration UI (`GeneralSettingsModal`) and client-side persistence layer across `localStorage`, `IndexedDB`, and desktop native file dialogs (`save_json_file`). `GeneralSettingsModal` groups settings into three tabs—**Projector** (zoom `1.0x`–`3.0x`, custom header title, header/footer toggles, optimized wallpaper upload), **Button Backlights** (6 `ButtonAnimationMode` idle patterns and 10 `COLOR_PALETTES` hardware diffuser presets including `off`), and **Audio & Sound Packs** (master volume, mute, 5 `SoundPackId` themes, and per-event custom audio overrides). All host app state is stored locally in the WebView without a cloud backend; hardware-level box IDs, RGB idle colors, animations, and lock states are additionally persisted on the ESP32 receiver hub in NVS (`receiver-hub` namespace).

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | `firmware-receiver/src/device_registry.cpp` | Persists paired box registry, idle RGB, animation mode, and lock state in ESP32 NVS (see [`02-receiver-hub-firmware.md`](02-receiver-hub-firmware.md)) |
| Native (Rust) | `host-app/src-tauri/src/lib.rs` | `save_json_file(filename, content)` (`rfd::AsyncFileDialog` on desktop; `Ok(false)` stub on iOS) |
| Contexts & state owners | `host-app/src/contexts/SettingsContext.tsx`, `host-app/src/hooks/infra/usePersistentState.ts`, `host-app/src/hooks/useProjectorSettings.ts`, `host-app/src/components/App/OperatorApp.tsx`, `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/hooks/useButtonBox.ts`, `host-app/src/hooks/useSerialConnection.ts`, `host-app/src/hooks/useTeamManager.ts`, `host-app/src/contexts/I18nContext.tsx` | `SettingsProvider` / `SettingsLightingProvider` (split state/actions contexts + `useEventCallback` actions), `useProjectorSettings`, `StorageKey.TestMode`, palettes/animations, transport, teams, and language |
| Storage services | `host-app/src/lib/storage.ts`, `host-app/src/services/soundEngine.ts`, `host-app/src/services/sound/packs/`, `host-app/src/services/customSoundStorage.ts`, `host-app/src/services/pictureStorage.ts`, `host-app/src/lib/imageOptimizer.ts` | `readStorage`/`writeStorage` + `StorageCodec<T>` (`booleanCodec`, `clampedNumberCodec`, `stringCodec`, `nullableStringCodec`, `enumCodec`, `jsonCodec`), audio prefs (`soundEngine` `356`L + 4 pack modules), `IndexedDB` stores, `optimizeImageFile` JPEG downscaler (`1920px`, quality `0.85`) |
| Mode storage | `host-app/src/modes/guessMovie/index.ts`, `host-app/src/modes/guessPicture/index.ts` | Movie packs, custom movie lists, picture quiz sets, and JSON pack import/export |
| Components | `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/components/Settings/tabs/{ProjectorTab,LightingTab,AudioTab}.tsx`, `host-app/src/components/IpadToolbar.tsx`, `host-app/src/components/DeviceGrid.tsx`, `host-app/src/data/palettes.ts` | `GeneralSettingsModal` (`94`L, `{ isOpen, onClose }`); `ProjectorTab`, `LightingTab`, `AudioTab`, `IpadToolbar`, `DeviceGrid` consume `SettingsContext`; `COLOR_PALETTES` (`10` presets) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/types/sound.ts` | `StorageKey`, `ButtonAnimationMode`, `ConnectionMode`, `GameFormat`, `ScoringMode`, `SoundPackId`, `SoundEffectType` |
| i18n | `host-app/src/hooks/useI18n.ts` | `appearanceSettingsTitle`, `projectorSettingsTab`, `backlightSettingsTab`, `soundSettingsTab`, `buttonAnimationTitle`, `globalColorPalette`, `soundPresetsTitle` |
| Tests | `host-app/src/test/usePersistentState.test.ts`, `host-app/src/test/settingsContext.test.tsx` | Unit tests covering `storage.ts` codecs, `usePersistentState`, `useProjectorSettings`, and `SettingsProvider` / `SettingsLightingProvider` |

## 3. Key Flows

### 3.1. Global Backlight Animation & Palette Application
1. In `GeneralSettingsModal` (**Button Backlights** tab), selecting an animation calls `selectAnimationMode(animMode)` in `host-app/src/hooks/useButtonBox.ts`, which writes the `ButtonAnimationMode` string enum value to `quest_hub_selected_animation` and broadcasts `SET_ANIM_ALL:<animMode>` via `serialReceiver.setAnimationAll`.
2. Selecting a palette calls `selectPalette(paletteId)` (also aliased as `applyPaletteToAllBoxes`), which writes canonical `quest_hub_selected_palette` (`"VIBRANT_NEON"`, `"HIGH_CONTRAST"`, ..., `"off"`).
3. If `canonicalId === "off"` (or via `turnOffAllStandbyColors`), `selectPalette` iterates connected `boxes` sending per-box `SET_COLOR:<id>:0,0,0` (`serialReceiver.setHexColor(box.id, "#000000")`) and sets each box's UI color to `#000000`; otherwise it cycles `palette.colors[index % palette.colors.length]` across connected `boxes` via per-box `SET_COLOR:<id>:<r>,<g>,<b>:<animMode>` (`serialReceiver.setHexColor(box.id, color, selectedAnimationModeRef.current)`), while `Simon`, `ColorMatch`, and `TeamManager` also read `quest_hub_selected_palette`.

### 3.2. Projector Wallpaper Optimization & Sync
1. Uploading an image in `GeneralSettingsModal` (**Projector** tab, `host-app/src/components/Settings/tabs/ProjectorTab.tsx`) passes the `File` through `optimizeImageFile(file, 1920, 0.85)` in `host-app/src/lib/imageOptimizer.ts` (preserving `image/svg+xml` as-is and downscaling raster images on an HTML5 `<canvas>` to JPEG).
2. `ProjectorTab` calls `setProjectorBgImage` from `useSettingsActions()` (`host-app/src/contexts/SettingsContext.tsx`), which updates `useProjectorSettings` (`quest_hub_projector_bg` in `localStorage`) and triggers `useProjectorBroadcaster` (`host-app/src/hooks/projector/useProjectorBroadcaster.ts`) → `useProjectorReceiver` (`host-app/src/hooks/projector/useProjectorReceiver.ts`) to sync companion displays.

### 3.3. Complete Persistence Inventory (`localStorage` & `IndexedDB`)

#### `localStorage` Keys (24 total across `host-app/src/`)
| Key | Owner / Reader | Stored format & default |
| :--- | :--- | :--- |
| `quest_hub_lang` | `host-app/src/contexts/I18nContext.tsx` | `"en" \| "ru"` via `usePersistentState` (`enumCodec`, `{ sync: true }`, auto-detected from `navigator.language`) |
| `quest_hub_connection_mode` | `host-app/src/hooks/useSerialConnection.ts` | `ConnectionMode` (`"serial" \| "ble"`) via `usePersistentState` (forced `"ble"` on iOS) |
| `quest_hub_test_mode` | `host-app/src/contexts/SettingsContext.tsx` (`SettingsProvider`) | `"true" \| "false"` via `usePersistentState` (`booleanCodec(false)`) |
| `quest_hub_selected_palette` | `host-app/src/hooks/devices/useStandbyLighting.ts`, `TeamManager/useTeamForm.ts` (via `useLightingSettings`), `hooks/teams/{useSessionTeams,useRosterTemplates}.ts`, `modes/{simon,colorMatch}/index.ts` | Canonical palette ID string via `usePersistentState` (default `"VIBRANT_NEON"`, or `"off"`; team/mode consumers resolve distinct colors via `getDistinctPaletteColors`) |
| `quest_hub_selected_animation` | `host-app/src/hooks/useButtonBox.ts` | `ButtonAnimationMode` string enum via `usePersistentState` (`"BREATHING"` \| `"STILL"` \| `"CIRCLE"` \| `"RAINBOW"` \| `"SPARKLE"` \| `"PULSE"`; default `"BREATHING"`) |
| `quest_hub_projector_zoom` | `host-app/src/contexts/SettingsContext.tsx` (`useProjectorSettings`) | Float string `"1"`..`"3"` via `usePersistentState` (`clampedNumberCodec(1, 3, 2)`, `{ sync: true }`) |
| `quest_hub_projector_title` | `host-app/src/contexts/SettingsContext.tsx` (`useProjectorSettings`) | Custom spectator header string via `usePersistentState` (`stringCodec("")`, `{ sync: true }`) |
| `quest_hub_projector_bg` | `host-app/src/contexts/SettingsContext.tsx` (`useProjectorSettings`) | Optimized JPEG/SVG Data URI via `usePersistentState` (`nullableStringCodec()`, `{ sync: true }`; removed when cleared) |
| `quest_hub_projector_show_header` | `host-app/src/contexts/SettingsContext.tsx` (`useProjectorSettings`) | `"true" \| "false"` via `usePersistentState` (`booleanCodec(true)`, `{ sync: true }`) |
| `quest_hub_projector_show_footer` | `host-app/src/contexts/SettingsContext.tsx` (`useProjectorSettings`) | `"true" \| "false"` via `usePersistentState` (`booleanCodec(true)`, `{ sync: true }`) |
| `quest_hub_roster_templates_v2` | `host-app/src/hooks/useTeamManager.ts` | JSON `TeamRosterTemplate[]` (seeded from `DEFAULT_ROSTER_TEMPLATES`) |
| `quest_hub_active_template_id_v2` | `host-app/src/hooks/useTeamManager.ts` | Template ID string (default `"template-standard-4"`) |
| `quest_hub_session_teams_v2` | `host-app/src/hooks/useTeamManager.ts` | JSON `Team[]` active match roster & scores |
| `quest_hub_box_assignments_v2` | `host-app/src/hooks/useTeamManager.ts` | JSON `Record<number, string>` (`boxId -> teamId`) |
| `quest_hub_game_format_v2` | `host-app/src/hooks/useTeamManager.ts` | `GameFormat` `"solo" \| "team"` (default `"team"`) |
| `quest_hub_scoring_mode_v2` | `host-app/src/hooks/useTeamManager.ts` | `ScoringMode` `"RAW" \| "GRAND_PRIX_TIERS"` (default `"RAW"`) |
| `quest_hub_auto_advance_turns` | `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx` | `"true" \| "false"` (default `"false"`) |
| `quest_hub_sound_preset` | `host-app/src/services/soundEngine.ts` | `SoundPackId` (default `"TV_QUIZ"`) |
| `quest_hub_sound_master_volume` | `host-app/src/services/soundEngine.ts` | Float string `"0"`..`"1"` (default `"0.8"`) |
| `quest_hub_sound_is_muted` | `host-app/src/services/soundEngine.ts` | `"true" \| "false"` (default `"false"`) |
| `quest_hub_custom_sound_files` | `host-app/src/services/customSoundStorage.ts` | Best-effort JSON `Partial<Record<SoundEffectType, string>>` backup |
| `quest_hub_guess_movies_v2` | `host-app/src/modes/guessMovie/index.ts` | JSON `MovieItem[]` |
| `quest_hub_movie_lists_v1` | `host-app/src/modes/guessMovie/index.ts` | JSON `MovieList[]` |
| `quest_hub_guess_picture_sets_v1` | `host-app/src/services/pictureStorage.ts`, `host-app/src/modes/guessPicture/index.ts` | Legacy/fallback JSON `PictureSet[]` mirror |

#### `IndexedDB` Databases (2 total across `host-app/src/`)
| Database (version) | Object store | Owner | Contents |
| :--- | :--- | :--- | :--- |
| `quest_hub_sound_db` (`v1`) | `custom_sound_store` | `host-app/src/services/customSoundStorage.ts` | Keyed by `SoundEffectType` → uploaded audio Data URI |
| `quest_hub_picture_db` (`v1`) | `picture_store` | `host-app/src/services/pictureStorage.ts` | Key `"picture_sets_v1"` → `PictureSet[]` with optimized images |

## 4. Invariants & Business Rules
- **Prefix convention:** Every host app `localStorage` key uses the `quest_hub_` prefix; schema-breaking structures append `_v1` / `_v2`.
- **Quota resilience:** Heavy binary assets (custom audio clips and picture sets) live in `IndexedDB`; any mirror write to `localStorage` (`quest_hub_custom_sound_files`, `quest_hub_guess_picture_sets_v1`, `quest_hub_projector_bg`) must be wrapped in `try / catch` so `QuotaExceededError` never crashes the UI.

## 5. Decisions
- **Dual `IndexedDB` + `localStorage` storage tiering:** Scalar preferences and small JSON rosters use synchronous `localStorage` for zero-flicker initial state hydration, while multi-megabyte media packs use `IndexedDB` to bypass the ~5 MB WebKit `localStorage` ceiling (see [`decisions.md`](../decisions.md)).

## 6. Gotchas & Known Limitations
- **`save_json_file` iOS stub returns `Ok(false)` instead of error:** On iOS, `save_json_file` in `host-app/src-tauri/src/lib.rs` returns `Ok(false)` with no dialog. Callers must inspect the boolean return (or trigger a share/Blob fallback) rather than relying solely on `catch`. Also `TeamManagerModal` and `GuessPicture` bypass `save_json_file` and use `<a download>` `Blob` links directly.
- **Unpersisted custom box names & hotkeys:** `useButtonBox.renameBox` and `saveHotkey` do not persist to `localStorage`; custom box labels and keybindings reset on reload.

## 7. Extension Points
- **Migrate remaining direct `localStorage` callers:** `TeamTurnBanner.tsx`, `soundEngine.ts`, `customSoundStorage.ts`, `pictureStorage.ts`, `guessMovie/index.ts`, and `guessPicture/index.ts` still contain direct `localStorage` reads/writes (`G3_direct_storage` baseline `30`) that can migrate to `usePersistentState` / `readStorage` + `writeStorage`.
- **Unified export helper:** Wrap `save_json_file` + iOS Web Share / Blob fallback in a shared `lib/fileExport.ts` utility used by Rosters, Guess the Movie, and Guess the Picture.

_Last curated: 2026-11-21 (G3_direct_storage=30, palette readers sync)_
