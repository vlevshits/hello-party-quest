# Mode 10: Guess the Picture

> **Status:** Partial (Persistence Defect `TD-004`) · **Code:** `host-app/src/modes/guessPicture/index.ts`, `host-app/src/components/modes/guessPicture/`, `host-app/src/components/PictureManager/`, `host-app/src/services/pictureStorage.ts`, `host-app/src/lib/imageOptimizer.ts` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [05 Configuration](../05_configuration.md)

## 1. Overview

**Guess the Picture** (`OperatingMode.GuessPicture = 10`) is a 3-stage visual deduction trivia mode for teams. Operators build custom image categories (`PictureSet`), mix two sets in a `"VS"` matchup pool, and challenge teams to identify obscured photos across three progressive CSS reveal stages (`Zoom`, `Blur`, or `Random`) for `+3 / +2 / +1` points.

## 2. User Experience

- **Operator Console (iPad / Mac):** Cyan-accented `GuessPictureAdminControls` provides a dual-category `"VS"` selector (`primarySetId`, `secondarySetId`), `Total Rounds` stepper, `Reveal Effect Mode` selector (`Zoom`, `Blur`, `Random`), an unmasked thumbnail/title preview for the host, `Next Stage`, `Correct` / `Incorrect` buzz adjudication, and `PictureManagerModal` (batch image upload with optimization progress bar, category CRUD, and JSON pack import/export).
- **Spectator Projector:** `GuessPicturePresenterView` renders even with `0` connected hardware boxes, applying hardware-accelerated CSS `transform: scale(...)` or `filter: blur(...)` masks per stage, displaying team buzz banners (`BUZZED IN!`) and lockouts, and revealing the full crisp `1.0x` image on `PictureSuccess` or `PictureFailed`.
- **Hardware & Audio Feedback:** Software-only buzz lockouts (`teams[id].isLockedOut`) accepting both wireless Button Box `PRESSED` events and desktop keyboard shortcuts (`team.buttonKey`); Web Audio fires `SoundEffectType.Buzzer`, `SoundEffectType.Correct`, and `SoundEffectType.Incorrect`.

## 3. Rules & Behaviour

- **Assignment Model:** Team-only mode (`supportsTeamMode: true`, `supportsSoloMode: false`, `ButtonAssignmentMode.DedicatedPerTeam`).
- **3-Stage Reveal & Scoring Matrix (`PictureRevealMode` & `GuessPictureStage`):**
  - `PictureRevealMode.Random` alternates deterministically by item index: `currentItemIndex % 2 === 0` uses `Zoom`; odd indices use `Blur` (`Tiles` is not implemented).

| Stage | `Zoom` Transform (around `zoomPoint`, default `50% 50%`) | `Blur` Filter | Points Awarded |
| :---: | :--- | :--- | :---: |
| `Stage1` (`1`) | `scale(8.5)` | `blur(45px)` + `scale(1.05)` | **`+3` pts** |
| `Stage2` (`2`) | `scale(4.8)` | `blur(24px)` + `scale(1.05)` | **`+2` pts** |
| `Stage3` (`3`) | `scale(2.2)` | `blur(10px)` + `scale(1.05)` | **`+1` pt** |
| Resolution | `scale(1.0)` (full uncropped frame) | `blur(0px)` + `scale(1.0)` | — |

- **Same-Stage Rebound Lockout (`handleIncorrect`):**
  - **Correct (`handleCorrect`):** Awards `+3 / +2 / +1` points to `teams[activeTeamId]` and `teamManager.updateTeamScore`, setting `GuessPictureStatus.PictureSuccess`.
  - **Incorrect (`handleIncorrect`):** Sets `isLockedOut = true` on `activeTeamId`. If unlocked teams remain (`remainingActiveTeams.length > 0`), the round **stays on the current stage** and returns to `Guessing` so other teams can buzz. When all teams miss (`remainingActiveTeams.length === 0`), advances via `nextStage()` (if `< 3`) or ends with `PictureFailed` (on `Stage 3`).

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

Defined in `host-app/src/hooks/useI18n.ts`:

| Key | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeGuessPicture` | `Guess the Picture` | `Угадай картинку` |
| `revealEffectMode` | `Reveal Effect Mode` | `Эффект проявления` |
| `zoomMode` / `blurMode` / `randomMode` | `Zoom` / `Blur` / `Random` | `Зум` / `Размытие` / `Случайный` |
| `pictureSuccess` / `pictureFailed` | `PICTURE GUESSED!` / `OUT OF ATTEMPTS` | `КАРТИНКА УГАДАНА!` / `ПОПЫТКИ ИСЧЕРПАНЫ` |
| `manageSets` | `Manage Categories & Images` | `Категории и картинки` |

## 7. Limitations & Edge Cases

- **Blocker — Missing `savePictureSets` Calls on CRUD/Import (`TD-004`):** `guessPicture/index.ts` loads from `pictureStorage.ts` on mount but never calls `savePictureSets()` when categories or images are added, edited, deleted, or imported, losing custom sets on app reload.
- **Blocker — Lockout Not Cleared on Auto Stage Advance (`TD-004`):** When all teams miss on Stage 1 or 2, `handleIncorrect` calls `nextStage()` without resetting `isLockedOut = false`, leaving every team locked out on the next clue stage; a competing `useEffect` also overwrites `activeItems` preview before `startPictureSession()`.
- **IPC Payload, CSP & Default Demo Names (`TD-012`, `TD-013`):** Base64 `sets` are broadcast at `10 Hz` in `useProjectorSync`, imported `imageUrl` schemes are unvalidated, `DEFAULT_PICTURE_SETS` titles are hardcoded in Russian, and `PictureFailed` omits the `currentItem.title` caption on the Projector.

## 8. Acceptance Checklist

- [ ] Uploading raster images in `PictureManagerModal` downscales dimensions to `<= 1920 px` (`JPEG 0.85`) in batches of `3`.
- [ ] `Zoom` stages render at `8.5x` → `4.8x` → `2.2x`, `Blur` stages render at `45px` → `24px` → `10px`, and `Random` alternates between them per picture.
- [ ] A wrong buzz locks out only the answering team while keeping the current stage active for remaining unlocked teams; a correct buzz awards `+3 / +2 / +1` points and reveals the full `1.0x` unblurred image.
- [ ] JSON export writes a `quest_hub_pictures_pack_<ts>.json` archive via Tauri `save_json_file` or browser download fallback.
