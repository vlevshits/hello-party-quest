# Team Management — Implementation Memory

**Docs:** [EN](../../en/features/05-team-management.md) · [RU](../../ru/features/05-team-management.md) ·
**Chapters:** [02 Gameplay](../../en/02_gameplay_mechanics.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** partial

## 1. Summary
Three-tier team and roster system in the React host app: persistent **Roster Templates** (`TeamRosterTemplate`), **Active Match Session** teams (`Team[]`) with cumulative scores and per-mode stats, and **Dynamic Box Assignments** (`boxId -> teamId`) with physical LED color sync and Buzz-to-Assign capture. Supports four `ButtonAssignmentMode` strategies derived from `(OperatingMode, GameFormat)` and two tournament `ScoringMode` options (`RAW` vs `GRAND_PRIX_TIERS`). Marked `partial` because `useStageTurnRecorder` (`RoundControlCenter`) calls `recordStageTurnResult` for `SharedTeamRotation` turns (finalized via `finalizeStageRankings` / `applyStageRankingPoints` in `StageLeaderboardModal`), whereas `DedicatedPerTeam` modes (`FirstWin`, `FastestFinger`, `Elimination`) and `recordTeamStats` remain unwired (while `GuessMovie` and `GuessPicture` call `updateTeamScore` directly).

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | Receives `SET_COLOR:<id>:<r>,<g>,<b>` when boxes are assigned to teams |
| Native (Rust/Swift) | — | Pure frontend state; JSON export uses browser `Blob` download |
| Mode logic | `host-app/src/modes/config.ts`, `host-app/src/hooks/session/useStageTurnRecorder.ts` | `MODE_METADATA_CONFIG`, `getAssignmentMode`, `getButtonDisplayLabel`, `useStageTurnRecorder` (calls `recordStageTurnResult` for `SharedTeamRotation` turns; `StageLeaderboardModal` triggers `finalizeStageRankings` → `applyStageRankingPoints`) |
| Hooks / services | `host-app/src/hooks/useTeamManager.ts`, `host-app/src/hooks/teams/{teamReducers,stageScoringReducers,useRosterTemplates,useSessionTeams,useBoxAssignments,useTurnQueue,useStageScoring}.ts`, `host-app/src/contexts/TeamsContext.tsx` | `useTeamManager` (`297`L facade) composing `teamReducers`, `stageScoringReducers`, `useRosterTemplates` (`createRosterTemplate` resolves `getDistinctPaletteColors`), `useSessionTeams` (`addSessionTeam` resolves `getDistinctPaletteColors` + `pickNextUnusedTeamColor`), `useBoxAssignments`, `useTurnQueue`, `useStageScoring`; `TeamsProvider` (sits inside `DevicesProvider`), `useTeamsState`, `useTeamsActions`, `useTeamsSelector`, `useBoxTeam`, `useTeam`, `useActiveTeam`, `useTeamSelectOptions` |
| Data / generators | `host-app/src/data/defaultRosters.ts`, `host-app/src/data/palettes.ts`, `host-app/src/lib/nameGenerator.ts` | `DEFAULT_ROSTER_TEMPLATES`, `PRESET_TEAM_COLORS`, `COLOR_PALETTE_PRESETS`, `getDistinctPaletteColors`, `pickNextUnusedTeamColor`, `normalizeHexColor`, `isLightHexColor`, `generateRandomTeamName` |
| Components | `host-app/src/components/TeamManager/{TeamManagerModal,SessionTab,TemplatesTab,TeamForm,TeamRow,useTeamForm}.tsx/.ts`, `host-app/src/components/ui/composite/color-swatch-picker.tsx`, `host-app/src/components/BoxAssignment/QuickAssignmentToolbar.tsx`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx`, `host-app/src/components/RoundControlCenter/StageLeaderboardModal.tsx` | Split roster/template CRUD modal (`TeamManagerModal` `53`L, `SessionTab` passing `usedTeamColors` & `activePaletteColors`, wrapped preset form `flex-wrap`/`min-w-[180px]`/`min-h-11` for `UX-007`, `TemplatesTab`, `TeamForm` & `TeamRow` edit mode using `<ColorSwatchPicker />` at uniform `min-h-11` height + `Enter` save, `useTeamForm` reading reactive `selectedPaletteId` from `useLightingSettings()` and deriving `newTeamColor = state.manualNewTeamColor ?? suggestedNextColor`), `QuickAssignmentToolbar` (flush segmented control for Buzz-to-Assign `<Select>` + `<Button>`), `TeamTurnBanner` (`<Select>` team queue dropdown + `hasScoreRecorded` checkmark + `aria-label` controls), `StageLeaderboardModal` |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/types/team.ts` | `ButtonAssignmentMode`, `GameFormat`, `AssignmentStrategy`, `ScoringMode`, `Team`, `TeamRosterTemplate`, `StageLeaderboardEntry` |
| i18n | `host-app/src/i18n/{en,ru}/teams.ts` (re-exported via `host-app/src/hooks/useI18n.ts`) | `teams*`, `teamColor`, `customColor`, `colorInUse`, `activeRoster`, `rosterTemplates`, `quick*Teams`, `autoAssign*`, `buzzToAssign*`, `scoringMode*`, `grandPrix*`, `nowPlaying`, `stageLeaderboard*` |
| Persistence | `localStorage` | `quest_hub_roster_templates_v2`, `quest_hub_active_template_id_v2`, `quest_hub_session_teams_v2`, `quest_hub_box_assignments_v2`, `quest_hub_game_format_v2`, `quest_hub_scoring_mode_v2`, `quest_hub_auto_advance_turns` |
| Tests | `host-app/src/test/teamsContext.test.tsx`, `host-app/src/test/teamReducers.test.ts`, `host-app/src/test/palettes.test.ts`, `host-app/src/test/teamColorPicker.test.tsx` | Unit tests for `TeamsProvider`, `useTeamsSelector`, `useBoxTeam`, `DevicesProvider` press interceptor, `12` `teamReducers` tests, `20` `palettes` helper tests (`getDistinctPaletteColors`, `pickNextUnusedTeamColor`, `normalizeHexColor`, `isLightHexColor`), and `3` `ColorSwatchPicker` + `TeamManagerModal` UI integration tests |

## 3. Key Flows

### 3.1. Buzz-to-Assign Physical Binding
1. Operator picks a target team in `QuickAssignmentToolbar` (`host-app/src/components/BoxAssignment/QuickAssignmentToolbar.tsx`, flush segmented `<Select>` + toggle `<Button>`) and activates **Buzz to Assign** → `setBuzzToAssignTeamId(teamId)`.
2. Player presses a physical button box (or clicks **Click** in Test Mode) → `DevicesContext` / `useButtonBox.ts` invokes the interceptor registered by `TeamsProvider` via `registerPhysicalPressInterceptor` (`teamManager.handleBoxPressedForAssignment(boxId)`).
3. `handleBoxPressedForAssignment` calls `assignBoxToTeam(boxId, buzzToAssignTeamId)`, clears `buzzToAssignTeamId`, and returns `true` so `useButtonBox` consumes the press before updating box card telemetry.
4. `assignBoxToTeam` enforces uniqueness, sends `serialReceiver.setHexColor(boxId, team.color)` to the hub, updates `boxes` idle color via `onBoxColorChangeRef`, runs smart last-pair auto-bind, and persists `quest_hub_box_assignments_v2`.

### 3.2. Shared Rotation Turn Queue & Auto-Advance
1. In `ButtonAssignmentMode.SharedTeamRotation` modes (`PressAll`, `ColorMatch`, `Simon`, `WhackMole` in `GameFormat.Team`), `host-app/src/components/DeviceGrid.tsx` mounts `TeamTurnBanner`.
2. `TeamTurnBanner` renders an accessible `<Select aria-label={t("nowPlaying")}>` team queue dropdown (indicating `✓` via `hasScoreRecorded` when `stageTurnResults` contains that team) plus previous/next step buttons when `sessionTeams.length > 1`. `activeTeam` is computed modulo `sessionTeams.length` from `activeTeamTurnIndex` and broadcast to `ProjectorHeader` via `useProjectorBroadcaster`.
3. When `autoAdvanceTurns` (`quest_hub_auto_advance_turns`) is enabled and `roundStatus` transitions from `Active`/`Checking`/`Waiting` to `Finished`/`AllPressed` with `> 1` team, `TeamTurnBanner` starts a cancellable 3-second countdown, then calls `nextTeamTurn()` and `onResetRound()`.

### 3.3. Sequential 1:1 Auto-Assign
1. `autoAssignBoxes(boxes)` in `host-app/src/hooks/useTeamManager.ts` sorts connected `boxes` ascending by hardware `id`.
2. Each `sortedBoxes[i]` for `i < sessionTeams.length` is bound to `sessionTeams[i].id` and receives `serialReceiver.setHexColor(box.id, team.color)`.

## 4. Invariants & Business Rules
- **Four assignment models** (`getAssignmentMode(mode, gameFormat)` in `host-app/src/modes/config.ts`):
  - `ButtonAssignmentMode.DirectEmulation` — Mode 0 (`Simple`) in both formats; labels show custom `box.name` or `Button #N (hotkey)`.
  - `ButtonAssignmentMode.DedicatedPerTeam` — `FirstWin`, `FastestFinger`, `Elimination` (in `Team` format), plus `GuessMovie` and `GuessPicture` (always `DedicatedPerTeam`, even if `gameFormat === GameFormat.Solo`). Labels show assigned `team.name` or `Unassigned`.
  - `ButtonAssignmentMode.SharedTeamRotation` — `PressAll`, `ColorMatch`, `Simon`, `WhackMole` in `Team` format; boxes act as neutral sensors labeled `Button #N` while one `activeTeam` plays at a time.
  - `ButtonAssignmentMode.SoloIndividual` — `HotPotato` (both formats) and `FirstWin`/`PressAll`/`ColorMatch`/`Simon`/`FastestFinger`/`WhackMole`/`Elimination` in `Solo` format; labels show `Player N`.
- **1:1 unique team constraint:** `assignBoxToTeam(boxId, teamId)` strips `teamId` from any other `boxId` before binding.
- **Smart last-pair auto-assignment:** Whenever `connectedBoxes.length > 1` and `sessionTeams.length > 1`, if assigning a box leaves **exactly 1 unassigned team and 1 unassigned box**, `assignBoxToTeam` automatically binds that final pair and pushes its LED color.
- **Non-negative scores:** `updateTeamScore`, `setTeamScore`, `recordTeamStats`, and `applyStageRankingPoints` clamp team scores with `Math.max(0, ...)`.
- **Grand Prix tier table:** `calculateGrandPrixPoints(rank)` awards `100` (1st), `60` (2nd), `30` (3rd), and `10` (4th+).
- **Random team name uniqueness:** `generateRandomTeamName(lang, existingNames)` in `host-app/src/lib/nameGenerator.ts` splits existing two-word names and filters out already-used plural adjectives and plural animals before falling back to the full pool. `useTeamForm` passes existing `sessionTeams` names on team add (`handleAddTeam`) and random-name generation (`handleGenerateRandomName`), and accumulates `usedNames` across `handleQuickPreset`.
- **Distinct team color selection & perceptual spacing (`host-app/src/data/palettes.ts`):** `getDistinctPaletteColors(id, customColors?)` normalizes (`normalizeHexColor`) and deduplicates valid hex colors, falling back to `COLOR_PALETTE_PRESETS[0].colors` (`VIBRANT_NEON`) when `PALETTE_OFF_ID` (`"off"`) or fewer than `2` distinct colors exist (e.g., `MONO_*`). `pickNextUnusedTeamColor(paletteColors, usedColors, excludeColor?)` runs Pass 1 (first unused candidate with Euclidean RGB distance `>= 110`, `MIN_DISTINCT_RGB_DISTANCE`) and Pass 2 (saturated fallback avoiding `excludeColor` while maximizing minimum RGB distance to `usedColors`).

## 5. Decisions
- **One-way `DevicesProvider` → `TeamsProvider` layering (`TeamsContext.tsx`):** `TeamsProvider` sits inside `DevicesProvider`, syncs `useBoxes()` and `handleColorChange` into `useTeamManager`, and registers Buzz-to-Assign press interception via `registerPhysicalPressInterceptor` (breaking the `Devices <-> Teams` cycle one-way without prop drilling in `OperatorApp.tsx`; see [`decisions.md`](../decisions.md#adr-014)).
- **Distinct palette-driven team colors & derived next suggestion:** Standby hardware lighting (`getActivePaletteColors`) is decoupled from distinct team selection (`getDistinctPaletteColors` + `pickNextUnusedTeamColor`). `useTeamForm` (`host-app/src/components/TeamManager/useTeamForm.ts`) reads reactive `selectedPaletteId` via `useLightingSettings()` and derives `newTeamColor = state.manualNewTeamColor ?? suggestedNextColor` instead of syncing via reducer/effect (`decisions.md#adr-021`); `TeamForm` and `TeamRow` (edit mode + `Enter` save) adopt `<ColorSwatchPicker />` (`host-app/src/components/ui/composite/color-swatch-picker.tsx`) at uniform `min-h-11` height.

## 6. Gotchas & Known Limitations
- **Partial Grand Prix & stage stats pipeline:** `useStageTurnRecorder` (`RoundControlCenter.tsx`) calls `recordStageTurnResult` for `SharedTeamRotation` modes (`PressAll`, `WhackMole`, `ColorMatch`, `Simon`), and `StageLeaderboardModal` invokes `finalizeStageRankings` (`applyStageRankingPoints` in `useStageScoring.ts`), populating `stageLeaderboard` and `TeamTurnBanner`'s `hasScoreRecorded` marker. `DedicatedPerTeam` modes (`FirstWin`, `FastestFinger`, `Elimination`) and `recordTeamStats` remain unwired; `GuessMovie` and `GuessPicture` call `updateTeamScore` directly (see [`gotchas.md`](../gotchas.md)).
- **Russian-only built-in roster names & doc drift:** `DEFAULT_ROSTER_TEMPLATES` in `host-app/src/data/defaultRosters.ts` hardcodes Russian names (`Стандартный квиз (4 команды)`, `Синие Тигры`, etc.) regardless of UI language, and differs completely from the English table in `docs/en/05_configuration.md`.
- **Web Blob roster export vs Tauri:** `exportRostersToJson` uses `<a download>` `Blob` URLs instead of Tauri `save_json_file`, which silently fails or opens in-place in some WKWebView configurations.
- **`AssignmentStrategy` enum unused at runtime:** Defined in `host-app/src/types/enums.ts` and `BoxAssignmentState`, but `useTeamManager` stores `Record<number, string>` directly.
- **`DevicesProvider` + `userEvent` in jsdom tests:** Component tests rendering `TeamManagerModal` inside `DevicesProvider` with `userEvent` pointer/keyboard events must mock `@/services/soundEngine` (`teamColorPicker.test.tsx`; see [`gotchas.md`](../gotchas.md#got-024)).

## 7. Extension Points
- **Wire mode completion into `applyStageRankingPoints` / `recordTeamStats`:** Pass `teamManager` into shared-rotation and dedicated mode `AdminControls` (like `GuessMovie` / `GuessPicture` already do in `RoundControlCenter.tsx`) to record per-turn metrics and award Grand Prix / raw points automatically.
- **Localize default templates:** Add `nameKey` or per-language defaults in `host-app/src/data/defaultRosters.ts` and sync `docs/en/05_configuration.md` + `docs/ru/05_configuration.md`.

_Last curated: 2026-11-21 (ColorSwatchPicker, distinct palette & reactive team color selection)_
