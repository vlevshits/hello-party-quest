# Mode 10 — Guess the Picture — Implementation Memory

**Docs:** [EN](../../en/features/30-mode-guess-the-picture.md) · [RU](../../en/features/30-mode-guess-the-picture.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [05](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary

Guess the Picture (`OperatingMode.GuessPicture = 10`, UI: "Guess the Picture" / "Угадай картинку") is a team-only visual trivia mode with progressive CSS reveal filters (`Zoom`, `Blur`, `Random`), a dual-category "VS" matchup builder, client-side `<canvas>` JPEG downscaling (`imageOptimizer.ts`), and an IndexedDB storage service (`pictureStorage.ts`). Major deviations from `docs/en/02_gameplay_mechanics.md` and critical bugs: **`Tiles` reveal mode does not exist**, scoring is **`3 / 2 / 1` points** (not `150 / 100 / 50`), Zoom/Blur scales are `8.5x -> 4.8x -> 2.2x` and `45px -> 24px -> 10px`, and **`savePictureSets` is never called on CRUD/import**, causing custom categories and uploaded pictures to vanish on reload!

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/guessPicture/index.ts`, `host-app/src/modes/guessPicture/usePictureCatalogActions.ts`, `host-app/src/modes/config.ts`, `host-app/src/modes/registry.ts` | `useGuessPictureMode` (`status`, `currentStage`, `revealMode`, `primarySetId`, `secondarySetId`, `totalRounds`, `activeItems`, `sets`, `DEFAULT_PICTURE_SETS`; emits slim `GuessPictureSyncState` with `currentItem`), `usePictureCatalogActions` (validates imports via `host-app/src/lib/jsonValidators.ts`), `MODE_METADATA_CONFIG[OperatingMode.GuessPicture]`, `MODE_REGISTRY[OperatingMode.GuessPicture]` |
| Storage & media | `host-app/src/services/pictureStorage.ts`, `host-app/src/lib/imageOptimizer.ts` | `loadPictureSets`, `savePictureSets` (IndexedDB `quest_hub_picture_db` / `picture_store` / `picture_sets_v1`), `optimizeImageFile` (`maxDimension = 1920`, JPEG `0.85`), `optimizeImageFiles` (`BATCH_SIZE = 3`) |
| Hooks / services | `host-app/src/hooks/useTeamManager.ts`, `host-app/src/services/soundEngine.ts` | `teamManager.sessionTeams`, `teamManager.boxAssignments`, `teamManager.updateTeamScore`, `SoundEffectType` (`Buzzer`, `Correct`, `Incorrect`) |
| Components | `host-app/src/components/modes/guessPicture/{admin-controls,SetupPanel,RoundPanel,TeamPanel}.tsx`, `host-app/src/components/modes/shared/trivia-team-lockout-panel.tsx`, `host-app/src/components/modes/guessPicture/presenter-view.tsx`, `host-app/src/components/PictureManager/{picture-manager-modal,SetsTab,PictureForm,PictureGrid,usePictureManagerForm}.tsx/.ts` | `GuessPictureAdminControls` (`223`L, cyan accent; composes `SetupPanel`, `RoundPanel`, `TeamPanel` → `TriviaTeamLockoutPanel`), `GuessPicturePresenterView` (`React.memo`, CSS transforms/filters), `PictureManagerModal` (`249`L; split into `SetsTab` with `flex-wrap`/`min-w-[180px]` + `aria-label` category form for `UX-007`, `PictureForm`, `PictureGrid`, `usePictureManagerForm`; `ConfirmDialog` guards deletes in `SetsTab`/`PictureGrid`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.GuessPicture`, `GuessPictureStatus` (`Idle`, `Guessing`, `Buzzed`, `PictureSuccess`, `PictureFailed`), `PictureRevealMode` (`Zoom`, `Blur`, `Random`), `GuessPictureStage` (`1 | 2 | 3`) |
| i18n | `host-app/src/i18n/{en,ru}/trivia.ts` (re-exported via `host-app/src/hooks/useI18n.ts`) | `modeGuessPicture`, `modeGuessPictureDesc`, `gpManagePictures`, `gpRevealMode`, `gpModeZoom`, `gpModeBlur`, `gpModeRandom`, `gpNextClue`, `gpManagerTitle`, `gpAddCategory`, `gpUploadImages` |
| Persistence | IndexedDB & `localStorage` | IndexedDB `quest_hub_picture_db` -> store `picture_store` -> key `picture_sets_v1`; legacy fallback `localStorage` key `quest_hub_guess_picture_sets_v1` (read/migrated on load, **not written on CRUD**—see Gotchas) |
| Tests | None yet | Manual / mock-box / keyboard verification |

## 3. Key Flows

1. **Image Optimization & Library Management (`PictureManagerModal`):**
   - Uploading files runs `optimizeImageFiles(files)` in batches of `3`: SVGs read directly as Data URLs; raster images scale proportionally to `<= 1920px` max side on an HTML5 `<canvas>` (`imageSmoothingQuality = "high"`) and encode as `image/jpeg` at `0.85` quality.
   - `DEFAULT_PICTURE_SETS` seeds 2 demo sets (`set-movies` "Скриншоты из фильмов" × 3 inline SVG Data URLs, `set-bday` "Фотографии именинника" × 3 inline SVG Data URLs). JSON packs export/import via Tauri `save_json_file` / `showSaveFilePicker` / Blob download (`quest_hub_pictures_pack_<ts>.json`).
2. **Matchup Queue & Progressive CSS Reveal (`Idle` -> `Guessing`):**
   - Host selects `primarySetId`, `secondarySetId` ("VS" dual-category pool, deduplicated when identical), `totalRounds` (`Stepper` `1..poolLength`), and `revealMode` (`Zoom`, `Blur`, or `Random` where `currentItemIndex % 2 === 0 ? Zoom : Blur`).
   - `startPictureSession()` Fisher-Yates shuffles the combined pool, slices `totalRounds` items into `activeItems`, resets `currentStage = 1`, and starts a `100ms` stopwatch (`elapsedSeconds` ticks during both `Guessing` and `Buzzed`).
   - **Stage CSS Transforms (`GuessPicturePresenterView` & admin preview):**
     - `PictureRevealMode.Zoom`: Stage 1 = `scale(8.5)`, Stage 2 = `scale(4.8)`, Stage 3 = `scale(2.2)` around `transformOrigin: ${zoomX}% ${zoomY}%` (default `50% 50%`); `1.0x` full frame only on `PictureSuccess` / `PictureFailed`.
     - `PictureRevealMode.Blur`: Stage 1 = `blur(45px)`, Stage 2 = `blur(24px)`, Stage 3 = `blur(10px)` with `scale(1.05)`; `blur(0px)` + `scale(1)` only on `PictureSuccess` / `PictureFailed`.
3. **Buzz & Adjudication (`Guessing` <-> `Buzzed` -> `PictureSuccess` | `PictureFailed`):**
   - Hardware `PRESSED` / `PRESSED_DOWN` or desktop `keydown` (`team.buttonKey`) calls `buzzTeam(teamId)` if `status === Guessing && !team.isLockedOut` (`SoundEffectType.Buzzer`, `status = Buzzed`).
   - **Correct (`handleCorrect`):** plays `SoundEffectType.Correct`, awards **`3 / 2 / 1` points** (`getStagePoints`) to local `teams` and `teamManager.updateTeamScore`, and sets `PictureSuccess`.
   - **Incorrect (`handleIncorrect`):** plays `SoundEffectType.Incorrect` and locks out `activeTeamId` (`isLockedOut = true`). If other unlocked teams remain, **stays on the current stage** and returns to `Guessing`; if `remainingActiveTeams.length === 0`, calls `nextStage()` (if `< 3`) or sets `PictureFailed` (if Stage 3).

## 4. Invariants & Business Rules

- **Team-Only & Zero-Box Support:** `supportsTeamMode: true`, `supportsSoloMode: false`, `defaultFormat: GameFormat.Team`, strategy `DedicatedPerTeam`. Renders on `ProjectorView` even with `0` connected boxes; sends zero hardware `LOCK`/`SET_COLOR` commands.
- **`PictureItem` Schema:** `{ id, title?, imageUrl, zoomPoint?: { x: number, y: number } }`.

## 5. Decisions

- **IndexedDB + Canvas Compression Pipeline:** Designed in `pictureStorage.ts` and `imageOptimizer.ts` to bypass the `~5MB` `localStorage` ceiling when hosts upload dozens of party photos as base64 Data URLs.

## 6. Gotchas & Known Limitations

- **CRITICAL — `savePictureSets` Never Called on CRUD or Import:** `host-app/src/modes/guessPicture/index.ts` imports only `loadPictureSets` (not `savePictureSets`). Every mutation (`addPictureSet`, `updatePictureSet`, `deletePictureSet`, `addPictureToSet`, `addPicturesToSet`, `updatePictureInSet`, `removePictureFromSet`, `importSetsFromJson`) updates React state only—reloading the app or switching modes wipes all uploaded images and custom sets!
- **All-Teams-Locked Bug on Auto Stage Advance:** When the last unlocked team misses on Stage 1 or 2 (`remainingActiveTeams.length === 0`), `handleIncorrect` calls `nextStage()` and returns to `Guessing` **without resetting `isLockedOut = false`**, leaving **all teams locked out** on the new stage (`reopenRound` exists in the hook but has no UI button in `GuessPictureAdminControls`).
- **Competing `useEffect` Overwrites `activeItems` Preview:** A `useEffect([sets, activeSetId])` flattens *all* sets (`sets.flatMap(s => s.items)`) over `activeItems` whenever `sets` loads, clobbering `rebuildActiveItems` (`primarySetId` / `secondarySetId` / `totalRounds`) until `startPictureSession()` is clicked.
- **No `Tiles` Reveal Mode, No Focal-Point Picker, No Answer Title on Failure:** `PictureRevealMode` has no `Tiles` variant; `PictureManagerModal` always saves `zoomPoint: { x: 50, y: 50 }` with no focal-point editor; and `GuessPicturePresenterView` renders the `currentItem.title` caption pill only on `PictureSuccess` (hiding the answer on `PictureFailed`).

## 7. Extension Points

- **Wire Persistence & Stage Unlock:** Persist `sets` to `savePictureSets(nextSets)` on every CRUD/import helper, clear `isLockedOut` inside `nextStage()`, expose a click-to-set `zoomPoint` picker in `PictureManagerModal`, and implement `PictureRevealMode.Tiles` if required by product specs.

_Last curated: 2026-11-14 (UX-007 SetsTab wrapping/aria-label, slim syncState & registry/validators sync)_
