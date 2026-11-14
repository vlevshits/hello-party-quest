# Mode 9 — Guess the Movie — Implementation Memory

**Docs:** [EN](../../en/features/29-mode-guess-the-movie.md) · [RU](../../en/features/29-mode-guess-the-movie.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [05](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary

Guess the Movie (`OperatingMode.GuessMovie = 9`, UI: "Guess the Movie" / "Угадай фильм") is a team-only progressive emoji trivia game backed by a 95-title bilingual library (`DEFAULT_MOVIES`) and 7 curated playlists (`DEFAULT_MOVIE_LISTS`), plus a CRUD/JSON import-export modal (`MovieManagerModal`). Teams buzz via hardware buttons or keyboard hotkeys across 3 clue stages. Major code deviations from `docs/en/02_gameplay_mechanics.md`: scoring is **`3 / 2 / 1` points** (not `150 / 100 / 50`), Stage 3 reveals only the **first 5 emojis** (Year/Genre/Synopsis appear only on post-round summary; no posters exist), there is **no 10-second answer timer**, and a wrong answer **immediately advances the stage** while locking out only the erring team for **one stage**.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Mode logic | `host-app/src/modes/guessMovie/index.ts`, `host-app/src/modes/config.ts`, `host-app/src/modes/registry.ts` | `useGuessMovieMode` (`status`, `currentStage`, `activeTeamId`, `teams`, `movies`, `lists`, `activeListId`, `randomizeOrder`, `elapsedSeconds`, `getStagePoints`, `buzzTeam`, `handleCorrect`, `handleIncorrect`, `skipMovie`), `MODE_METADATA_CONFIG[OperatingMode.GuessMovie]`, `MODE_REGISTRY[OperatingMode.GuessMovie]` |
| Built-in dataset | `host-app/src/data/defaultMovies.ts` | `MovieItem`, `MovieList`, `DEFAULT_MOVIES` (non-empty tuple `[MovieItem, ...MovieItem[]]`, `95` items: `53` `"movie"`, `20` `"series"`, `22` `"cartoon"`, deduplicated IDs `m-1`..`m-53`), `DEFAULT_MOVIE_LISTS` (`7` curated lists: `list-family`, `list-comedy`, `list-scifi`, `list-90s-00s`, `list-series`, `list-modern`, `list-horror`) |
| Hooks / services | `host-app/src/hooks/useTeamManager.ts`, `host-app/src/services/soundEngine.ts` | `teamManager.sessionTeams`, `teamManager.boxAssignments`, `teamManager.updateTeamScore`, `SoundEffectType` (`Buzzer`, `Correct`, `Incorrect`) |
| Components | `host-app/src/components/modes/guessMovie/{admin-controls,SetupPanel,RoundPanel,TeamPanel}.tsx`, `host-app/src/components/modes/shared/trivia-team-lockout-panel.tsx`, `host-app/src/components/modes/guessMovie/presenter-view.tsx`, `host-app/src/components/MovieManager/{movie-manager-modal,MoviesTab,ListsTab,MovieForm,MovieRow,useMovieManagerForm}.tsx/.ts` | `GuessMovieAdminControls` (`222`L, rose accent; composes `SetupPanel`, `RoundPanel`, `TeamPanel` → `TriviaTeamLockoutPanel`), `GuessMoviePresenterView` (`React.memo`, works with `0` hardware boxes; `text-zinc-400` standby contrast for `UX-006`), `MovieManagerModal` (`162`L; split into `MoviesTab`, `ListsTab`, `MovieForm` with wrapped `flex-wrap`/`min-w-[180px]` emoji submit row for `UX-007`, `MovieRow`, `useMovieManagerForm`; `ConfirmDialog` guards deletes in `MovieRow`/`ListsTab`) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.GuessMovie`, `GuessMovieStatus` (`Idle`, `Guessing`, `Buzzed`, `MovieSuccess`, `MovieFailed`), `GuessMovieStage` (`1 | 2 | 3`), `BoxAssignmentStrategy.DedicatedPerTeam` |
| i18n | `host-app/src/i18n/{en,ru}/trivia.ts` (re-exported via `host-app/src/hooks/useI18n.ts`) | `modeGuessMovie`, `modeGuessMovieDesc`, `manageMovies`, `movieCollection`, `allMoviesPool`, `stage1Hint`..`stage3Hint`, `revealNextEmoji`, `buzzAlert`, `correctAwardPts`, `wrongLockout`, `movieLibraryManager` |
| Persistence | `localStorage` & JSON file | `quest_hub_guess_movies_v2` (movie items), `quest_hub_movie_lists_v1` (playlists); Tauri `save_json_file` / `showSaveFilePicker` / Blob download (`quest_hub_movies_pack_<ts>.json`) |
| Tests | `host-app/src/test/defaultMovies.test.ts` | `3` Vitest tests verifying unique `DEFAULT_MOVIES` / `DEFAULT_MOVIE_LISTS` IDs and valid list references |

## 3. Key Flows

1. **Library & Playlist Preparation (`Idle`):**
   - `useGuessMovieMode` loads `quest_hub_guess_movies_v2` (falling back to `DEFAULT_MOVIES`) and `quest_hub_movie_lists_v1` (falling back to `DEFAULT_MOVIE_LISTS`).
   - Host selects `activeListId` (`"all"` or a playlist ID) and clicks `startMovieSession` in `GuessMovieAdminControls`, shuffling `sessionQueue`, resetting `currentMovieIndex = 0`, `currentStage = 1`, `elapsedSeconds = 0`, clearing team `isLockedOut`, and setting `status = GuessMovieStatus.Guessing`.
2. **Stage Clues & Dual-Input Buzz (`Guessing` <-> `Buzzed`):**
   - Stage emoji slices & points (`getStagePoints`): Stage 1 = **`3` emojis / `+3` pts**; Stage 2 = **`4` emojis / `+2` pts**; Stage 3 = **`5` emojis / `+1` pt**. A `50ms` interval increments `elapsedSeconds` strictly while `status === Guessing` (pausing during `Buzzed`).
   - **Buzz:** Either a hardware `box-event` (`PRESSED` / `PRESSED_DOWN`, mapped via `teamManager.boxAssignments[box_id]` or fallback `box-${box_id}`) or a desktop `keydown` matching `team.buttonKey` calls `buzzTeam(teamId)`. If `status === Guessing && !team.isLockedOut`, plays `SoundEffectType.Buzzer`, sets `activeTeamId = teamId`, and sets `status = GuessMovieStatus.Buzzed`.
3. **Host Adjudication (`Buzzed` -> `Guessing` | `MovieSuccess` | `MovieFailed`):**
   - **Correct (`handleCorrect`):** plays `SoundEffectType.Correct`, adds `stagePoints` to both local `teams[activeTeamId]` and global `teamManager.updateTeamScore(activeTeamId, points)`, and sets `status = GuessMovieStatus.MovieSuccess`.
   - **Wrong (`handleIncorrect`):** plays `SoundEffectType.Incorrect`. If `currentStage < 3`, **immediately increments `currentStage`**, sets `isLockedOut = true` **only** on `failedTeamId` while resetting `isLockedOut = false` on all other teams, and returns to `Guessing`. If `currentStage === 3`, sets `status = GuessMovieStatus.MovieFailed`.
   - On `MovieSuccess` / `MovieFailed`, `GuessMoviePresenterView` reveals all emojis, localized `title_ru`/`title_en`, `year`, `category_ru`/`category`, and `description_ru`/`description_en`. Host clicks `nextMovie` (or `finishGame` on the last movie).

## 4. Invariants & Business Rules

- **Team-Only Mode:** `supportsTeamMode: true`, `supportsSoloMode: false`, `defaultFormat: GameFormat.Team`, strategy `DedicatedPerTeam`. `ProjectorView` renders `GuessMoviePresenterView` even when `boxes.length === 0` (playable via keyboard or host UI).
- **`MovieItem` Schema:** `{ id, title, title_en?, title_ru?, category, category_ru?, type?: "movie" | "series" | "cartoon", year?, emojis: string[], description_en?, description_ru? }`.
- **Software-Only Buzz Lockout:** Guess the Movie sends **zero** `LOCK` / `UNLOCK` / `SET_COLOR` serial commands; lockout is tracked solely via `teams[id].isLockedOut` and `status === Guessing`.

## 5. Decisions

- **3-Tier JSON Export in `MovieManagerModal`:** Tries Tauri `invoke("save_json_file")` first, falls back to Chromium `window.showSaveFilePicker`, and finally triggers an `<a download>` Blob URL so pack sharing works across macOS Tauri, iPad WebView, and desktop browsers.

## 6. Gotchas & Known Limitations

- **`randomizeOrder` Toggle Ignored on Session Start:** `startMovieSession()` in `host-app/src/modes/guessMovie/index.ts` calls `prepareQueue(activeListId, true)` with hardcoded `true` instead of `randomizeOrder`, shuffling the queue even if randomization is toggled off.
- **1-Stage Temporary Lockout & Immediate Clue Escalation:** Unlike Guess the Picture (where remaining unlocked teams can buzz on the *same* stage), `handleIncorrect` in Guess the Movie immediately advances `currentStage + 1` and clears prior teams' `isLockedOut` flags—so a team locked out in Stage 1 becomes unlocked again if another team misses in Stage 2!
- **6th Emoji Hidden Until Summary:** Many `DEFAULT_MOVIES` items define `6` emojis, while `GuessMoviePresenterView` caps Stage 3 at `emojis.slice(0, 5)` (`visibleCount = 5`), revealing the 6th emoji only after `MovieSuccess` / `MovieFailed`.
- **Score Reset Desync with `teamManager`:** `startMovieSession()` and `resetGame()` zero local `teams[id].score` without resetting `teamManager.sessionTeams`, so the `[teamManager?.sessionTeams]` sync effect re-imports non-zero `teamManager` scores on the next roster update.

## 7. Extension Points

- **Same-Stage Rebound Toggle & Optional Buzz Timer:** Align `handleIncorrect` with Guess the Picture so other teams can attempt the current stage before revealing the next emoji, and wire `randomizeOrder` into `prepareQueue`.

_Last curated: 2026-11-14 (UX-006 & UX-007 GuessMovie presenter/form polish)_
