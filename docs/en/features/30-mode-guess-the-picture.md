# Mode 10: Guess the Picture

> **Status:** Implemented · **Code:** `host-app/src/modes/guessPicture/index.ts`, `host-app/src/lib/quizHardwareSync.ts`, `host-app/src/components/modes/guessPicture/`, `host-app/src/components/PictureManager/`, `host-app/src/services/pictureStorage.ts`, `host-app/src/lib/imageOptimizer.ts` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [05 Configuration](../05_configuration.md)

## 1. Overview

**Guess the Picture** (`OperatingMode.GuessPicture = 10`) is a 3-stage visual deduction trivia mode for teams. Operators build custom image categories (`PictureSet`) persisted in `IndexedDB`, mix two sets in a `"VS"` matchup pool, and challenge teams to identify obscured photos across three progressive CSS reveal stages (`Zoom`, `Blur`, or `Random`) for `+3 / +2 / +1` points.

## 2. User Experience

- **Operator Console (iPad / Mac):** Cyan-accented `GuessPictureAdminControls` provides a dual-category `"VS"` selector (`primarySetId`, `secondarySetId`), `Total Rounds` stepper, `Reveal Effect Mode` selector (`Zoom`, `Blur`, `Random`), an unmasked thumbnail/title preview for the host, `Next Stage`, `Correct` / `Incorrect` buzz adjudication, and the fullscreen `PictureManagerModal` library workspace (`ModalShell size="fullscreen"`, no floating top-right `<X />` cross, footer `Close`, responsive `< lg` stacked scroll layout, accessible cyan styling, batch image upload with optimization progress bar, category CRUD, and JSON pack import/export).
- **Spectator Projector:** `GuessPicturePresenterView` renders even with `0` connected hardware boxes via slim `GuessPictureSyncState` payloads (`currentPicture`, stage anchor timestamps, and reveal parameters rather than full base64 set libraries), applying hardware-accelerated CSS `transform: scale(...)` or `filter: blur(...)` masks per stage, displaying team buzz banners (`BUZZED IN!`) and lockouts, and revealing the full crisp `1.0x` image + title on `PictureSuccess` or `PictureFailed`.
- **Hardware & Audio Feedback:** Synchronizes physical WS2812 button states via `quizHardwareSync.ts` (`HIGHLIGHT_WINNER` on buzz, per-team `LOCK` on lockout, `UNLOCK` + team RGB on active teams, `RESTORE_STANDBY` on round end/reset) while accepting both wireless Button Box `PRESSED` events and desktop keyboard shortcuts (`team.buttonKey`); Web Audio fires `SoundEffectType.Buzzer`, `SoundEffectType.Correct`, and `SoundEffectType.Incorrect`.

## 3. Rules & Behaviour

- **Assignment Model:** Team-only mode (`supportsTeamMode: true`, `supportsSoloMode: false`, `ButtonAssignmentMode.DedicatedPerTeam`).
- **3-Stage Reveal & Scoring Matrix (`PictureRevealMode` & `GuessPictureStage`):**
  - `PictureRevealMode.Random` alternates deterministically by item index: `currentItemIndex % 2 === 0` uses `Zoom`; odd indices use `Blur`.

| Stage | `Zoom` Transform (around `zoomPoint`, default `50% 50%`) | `Blur` Filter | Points Awarded |
| :---: | :--- | :--- | :---: |
| `Stage1` (`1`) | `scale(8.5)` | `blur(45px)` + `scale(1.05)` | **`+3` pts** |
| `Stage2` (`2`) | `scale(4.8)` | `blur(24px)` + `scale(1.05)` | **`+2` pts** |
| `Stage3` (`3`) | `scale(2.2)` | `blur(10px)` + `scale(1.05)` | **`+1` pt** |
| Resolution | `scale(1.0)` (full uncropped frame) | `blur(0px)` + `scale(1.0)` | — |

- **Same-Stage Rebound Lockout (`handleIncorrect`):**
  - No automatic answer countdown timer is enforced on buzz (stopwatch pauses during `Buzzed` and Master Pause).
  - **Correct (`handleCorrect`):** Awards `+3 / +2 / +1` points to `teams[activeTeamId]` and `teamManager.updateTeamScore`, restores standby LEDs, and sets `GuessPictureStatus.PictureSuccess`.
  - **Incorrect (`handleIncorrect`):** Sets `isLockedOut = true` on `activeTeamId` and locks that team's physical box. If unlocked teams remain (`remainingActiveTeams.length > 0`), the round **stays on the current stage** and returns to `Guessing` so other teams can buzz. When all teams miss (`remainingActiveTeams.length === 0`), advances via `nextStage()` (clearing `isLockedOut` for the new stage if `< 3`) or ends with `PictureFailed` (on `Stage 3`).

## 4. Configuration & Persistence

| Parameter / Store | Identifier / Key | Default | Details | Storage Backend |
| :--- | :--- | :---: | :--- | :--- |
| Reveal Effect Mode | `revealMode` | `PictureRevealMode.Zoom` | `zoom` / `blur` / `random` | Ephemeral React state |
| Dual Category Pool | `primarySetId` / `secondarySetId` | `"set-movies"` / `"set-bday"` | Deduplicated Fisher-Yates shuffle | Ephemeral React state |
| Image Compression | `optimizeImageFiles` | `<= 1920px`, JPEG `0.85` | Batch size `3` (`SVGs` kept raw) | Client `<canvas>` Data URL |
| Picture Database | `quest_hub_picture_db` | `2` demo SVG sets | Store `picture_store`, key `picture_sets_v1` | IndexedDB (migrates `quest_hub_guess_picture_sets_v1`) |
| Portable Pack File | `quest_hub_pictures_pack_<ts>.json` | — | `PictureSet[]` JSON | Tauri `save_json_file` / Web fallback |

## 5. Technical Architecture

- **Core Modules:** `useGuessPictureMode` (`host-app/src/modes/guessPicture/index.ts`), `pictureStorage.ts` (IndexedDB wrapper), `imageOptimizer.ts` (client-side `<canvas>` downscaler), `GuessPictureAdminControls`, `GuessPicturePresenterView`, and `PictureManagerModal`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Guessing: startPictureSession() [Stage 1: 8.5x Zoom or 45px Blur, +3 pts]
    Guessing --> Buzzed: Box PRESSED or KeyDown (!team.isLockedOut)
    Buzzed --> PictureSuccess: handleCorrect() [+3/+2/+1 pts -> 1.0x crisp reveal]
    Buzzed --> Guessing: handleIncorrect() & unlocked teams remain [Same stage]
    Buzzed --> Guessing: handleIncorrect() & all missed & Stage < 3 [nextStage()]
    Buzzed --> PictureFailed: handleIncorrect() & all missed & Stage == 3
    PictureSuccess --> Guessing: nextPicture()
    PictureFailed --> Guessing: nextPicture()
```

## 6. Localization

Defined in `host-app/src/i18n/`:

| Key | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeGuessPicture` | `Guess the Picture` | `Угадай картинку` |
| `revealEffectMode` | `Reveal Effect Mode` | `Эффект проявления` |
| `zoomMode` / `blurMode` / `randomMode` | `Zoom` / `Blur` / `Random` | `Зум` / `Размытие` / `Случайный` |
| `pictureSuccess` / `pictureFailed` | `PICTURE GUESSED!` / `OUT OF ATTEMPTS` | `КАРТИНКА УГАДАНА!` / `ПОПЫТКИ ИСЧЕРПАНЫ` |
| `manageSets` | `Manage Categories & Images` | `Категории и картинки` |

## 7. Limitations & Edge Cases

- **Import URL & Size Validation:** `importSetsFromJson` validates `imageUrl` schemes (`data:image/` or `https:` only, rejecting `javascript:` or arbitrary schemes) and enforces caps of `50 MB` file size, `50` sets, and `500` items per set.
- **Built-in Demo Set Titles:** `DEFAULT_PICTURE_SETS` seeds initial demo category titles in Russian until edited or replaced by the operator in `PictureManagerModal` (all CRUD and import mutations auto-persist via debounced `savePictureSets` to `IndexedDB`).

## 8. Acceptance Checklist

- [ ] Uploading raster images in `PictureManagerModal` downscales dimensions to `<= 1920 px` (`JPEG 0.85`) in batches of `3`.
- [ ] `Zoom` stages render at `8.5x` → `4.8x` → `2.2x`, `Blur` stages render at `45px` → `24px` → `10px`, and `Random` alternates between them per picture.
- [ ] A wrong buzz locks out only the answering team while keeping the current stage active for remaining unlocked teams; a correct buzz awards `+3 / +2 / +1` points and reveals the full `1.0x` unblurred image.
- [ ] JSON export writes a `quest_hub_pictures_pack_<ts>.json` archive via Tauri `save_json_file` or browser download fallback.
