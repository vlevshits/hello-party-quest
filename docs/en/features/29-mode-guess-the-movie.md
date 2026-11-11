# Mode 9: Guess the Movie

> **Status:** Implemented · **Code:** `host-app/src/modes/guessMovie/index.ts`, `host-app/src/components/modes/guessMovie/`, `host-app/src/components/MovieManager/` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [05 Configuration](../05_configuration.md)

## 1. Overview

**Guess the Movie** (`OperatingMode.GuessMovie = 9`) is a 3-stage progressive emoji trivia mode for teams. Built around a 95-title bilingual catalog (`DEFAULT_MOVIES` across movies, TV series, and cartoons) and 7 curated playlists (`DEFAULT_MOVIE_LISTS`), teams buzz in via wireless Button Boxes or keyboard hotkeys to identify titles from 3, 4, or 5 emoji clues for `+3 / +2 / +1` points.

## 2. User Experience

- **Operator Console (iPad / Mac):** Rose-accented `GuessMovieAdminControls` shows the secret answer (`title_en` / `title_ru`, year, genre, synopsis) exclusively to the host, alongside playlist/subset filters, `Total Rounds` (`1–50`), `Next Stage` clue escalation, `Correct` / `Incorrect` adjudication buttons when a team buzzes, `Skip` / `Next Movie`, and the `MovieManagerModal` library editor (CRUD, playlist builder, JSON import/export).
- **Spectator Projector:** `GuessMoviePresenterView` renders even with `0` hardware boxes connected, displaying animated emoji cards (`3` → `4` → `5` emojis), current stage point value, team buzz banner (`BUZZED IN!`), lockout badges, and a full post-round summary card revealing all emojis, localized title, release year, genre, and synopsis on `MovieSuccess` / `MovieFailed`.
- **Hardware & Audio Feedback:** Software-managed team buzz lockouts (`teams[id].isLockedOut`) with zero hardware `LOCK`/`SET_COLOR` traffic; Web Audio plays `SoundEffectType.Buzzer` on buzz, `SoundEffectType.Correct` on a right answer, and `SoundEffectType.Incorrect` on a wrong answer.

## 3. Rules & Behaviour

- **Assignment Model:** Team-only mode (`supportsTeamMode: true`, `supportsSoloMode: false`, `ButtonAssignmentMode.DedicatedPerTeam`). Accepts both physical `PRESSED` / `PRESSED_DOWN` events (mapped via `teamManager.boxAssignments[box_id]` or fallback `box-<id>`) and desktop keyboard shortcuts (`team.buttonKey`).
- **3-Stage Clue & Scoring Matrix (`getStagePoints`):**

| Stage (`GuessMovieStage`) | Emojis Shown on Projector | Points Awarded | Post-Answer Transition |
| :---: | :---: | :---: | :--- |
| `Stage1` (`1`) | First `3` emojis (`slice(0, 3)`) | **`+3` pts** | Correct → `MovieSuccess`; Wrong → `Stage2` |
| `Stage2` (`2`) | First `4` emojis (`slice(0, 4)`) | **`+2` pts** | Correct → `MovieSuccess`; Wrong → `Stage3` |
| `Stage3` (`3`) | First `5` emojis (`slice(0, 5)`) | **`+1` pt** | Correct → `MovieSuccess`; Wrong → `MovieFailed` |

- **Buzz & Lockout Mechanics (`GuessMovieStatus`):**
  - No countdown answer timer is enforced while `status === GuessMovieStatus.Buzzed` (the `50 ms` elapsed stopwatch pauses during `Buzzed`).
  - **Correct (`handleCorrect`):** Adds `stagePoints` to both mode `teams[activeTeamId]` and global `teamManager.updateTeamScore`, transitioning to `MovieSuccess`.
  - **Incorrect (`handleIncorrect`):** If `currentStage < 3`, **immediately increments `currentStage`**, sets `isLockedOut = true` on the erring team (clearing previous stage lockouts), and returns to `Guessing`. On `Stage 3`, transitions immediately to `MovieFailed`.

## 4. Configuration & Persistence

| Parameter / Store | Identifier / Key | Default | Range / Format | Storage Backend |
| :--- | :--- | :---: | :--- | :--- |
| Total Rounds | `totalRounds` | `10` | `1` – `50` movies | Ephemeral React state |
| Subset / Playlist | `categoryFilter` / `activeListId` | `"all"` | `movie` / `series` / `cartoon` / list ID | Ephemeral React state |
| Movie Catalog | `quest_hub_guess_movies_v2` | `95` items | `MovieItem[]` JSON | `localStorage` |
| Custom Playlists | `quest_hub_movie_lists_v1` | `7` lists | `MovieList[]` JSON | `localStorage` |
| Portable Pack File | `quest_hub_movies_pack_<ts>.json` | — | `{ movies, customLists }` | Tauri `save_json_file` / Web fallback |

## 5. Technical Architecture

- **Core Modules:** `useGuessMovieMode` (`host-app/src/modes/guessMovie/index.ts`), `DEFAULT_MOVIES` / `DEFAULT_MOVIE_LISTS` (`host-app/src/data/defaultMovies.ts`), `GuessMovieAdminControls`, `GuessMoviePresenterView`, and `MovieManagerModal` (`host-app/src/components/MovieManager/movie-manager-modal.tsx`).
- **3-Tier JSON Export:** Attempts Tauri IPC `invoke("save_json_file")`, falls back to `window.showSaveFilePicker`, and finally triggers a Blob `<a download>` anchor.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Guessing: startMovieSession() [Stage 1: 3 emojis, +3 pts]
    Guessing --> Buzzed: Box PRESSED or KeyDown (!team.isLockedOut)
    Buzzed --> MovieSuccess: handleCorrect() [+3/+2/+1 pts -> teamManager]
    Buzzed --> Guessing: handleIncorrect() & Stage < 3 [Stage + 1, lock erring team]
    Buzzed --> MovieFailed: handleIncorrect() & Stage == 3
    Guessing --> Guessing: nextStage() (Stage < 3)
    Guessing --> MovieFailed: nextStage() (Stage == 3)
    MovieSuccess --> Guessing: nextMovie()
    MovieFailed --> Guessing: nextMovie()
```

## 6. Localization

Defined in `host-app/src/hooks/useI18n.ts` alongside bilingual `MovieItem` fields (`title_en`/`title_ru`, `category`/`category_ru`, `description_en`/`description_ru`):

| Key | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeGuessMovie` | `Guess the Movie` | `Угадай фильм` |
| `secretAnswerLabel` | `Secret Movie` | `Загаданный фильм` |
| `buzzedIn` | `BUZZED IN!` | `КНОПКА НАЖАТА!` |
| `movieSuccess` / `movieFailed` | `MOVIE GUESSED!` / `OUT OF ATTEMPTS` | `ФИЛЬМ УГАДАН!` / `ПОПЫТКИ ИСЧЕРПАНЫ` |
| `manageMovies` | `Manage Library` | `Управление библиотекой` |

## 7. Limitations & Edge Cases

- **1-Stage Lockout Reset & Immediate Escalation (`TD-010`):** `handleIncorrect` advances `currentStage + 1` immediately (before other teams can guess on the current stage) and clears earlier teams' `isLockedOut` flags, unlocking a Stage 1 offender if another team misses in Stage 2.
- **6th Emoji & `randomizeOrder` Handling:** Items with `6` emojis show at most `5` emojis during `Stage 3` (revealing all emojis only on the summary screen), and `startMovieSession` always shuffles the queue regardless of the `randomizeOrder` toggle.
- **Unvalidated JSON Import (`TD-012`):** `importMoviesFromJson` parses arbitrary JSON arrays/objects without strict field schema validation.

## 8. Acceptance Checklist

- [ ] Starting a session queues movies from the selected playlist/subset and reveals `3` emojis on Stage 1 (`+3` pts), `4` on Stage 2 (`+2` pts), and `5` on Stage 3 (`+1` pt) while keeping the title visible only on the Operator Console.
- [ ] Pressing an assigned team Button Box or keyboard shortcut transitions `Guessing` → `Buzzed`, plays `Buzzer`, and highlights the active team.
- [ ] Confirming `Correct` awards `+3 / +2 / +1` points to `teamManager` and reveals the full movie summary (`title`, `year`, `genre`, `synopsis`) on the Projector.
- [ ] Adding, editing, importing, and exporting movies/playlists in `MovieManagerModal` persists changes across reloads in `localStorage`.
