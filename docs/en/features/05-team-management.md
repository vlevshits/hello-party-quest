# Team Management

> **Status:** Partial · **Code:** `host-app/src/hooks/useTeamManager.ts`, `host-app/src/modes/config.ts`, `host-app/src/components/TeamManager/TeamManagerModal.tsx`, `host-app/src/components/BoxAssignment/QuickAssignmentToolbar.tsx` · **Related:** [02 Gameplay](../02_gameplay_mechanics.md), [05 Configuration](../05_configuration.md)

## 1. Overview
Three-tier tournament and roster subsystem managing reusable **Roster Templates**, live **Active Match Session** teams (`sessionTeams: Team[]`) with cumulative scores, and **Dynamic Box Assignments** (`boxId -> teamId`) with hardware WS2812 color synchronization, interactive **Buzz-to-Assign**, and turn rotation queues. Marked `Partial` because `applyStageRankingPoints` and `recordTeamStats` exist in `useTeamManager` and render in `StageLeaderboardModal`, while automatic end-of-round score wiring currently runs only in `GuessMovie` and `GuessPicture`.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - **`TeamManagerModal`:** Switches between `GameFormat.Team` and `GameFormat.Solo`, selects `ScoringMode` (`RAW` vs `GRAND_PRIX_TIERS`), manages saved presets (`2`, `4`, `8` teams or custom), generates unique random names, adjusts scores manually, and imports/exports JSON rosters.
  - **`QuickAssignmentToolbar`:** Appears in `DedicatedPerTeam` modes to run `Auto-Assign 1:1`, clear bindings, or arm **Buzz-to-Assign** so players bind a physical button by pressing it.
  - **`TeamTurnBanner` & `StageLeaderboardModal`:** Appears in `SharedTeamRotation` modes to highlight the active team, advance turns (manually or via an optional 3-second auto-advance countdown), and inspect tournament standings.
- **Spectator Projector:** `ProjectorHeader` spotlights the active team in `SharedTeamRotation` modes, while `DedicatedPerTeam` modes render team names, colors, and scores directly on cards/leaderboards.
- **Hardware Feedback:** Binding a box to a team sends `SET_COLOR:<id>:<r>,<g>,<b>` (`serialReceiver.setHexColor`) so the physical button glows in its team color.

## 3. Rules & Behaviour
- **Four Assignment Models (`getAssignmentMode(mode, gameFormat)` in `src/modes/config.ts`):**

| Assignment Model (`ButtonAssignmentMode`) | Active In (`Team` Format) | Active In (`Solo` Format) | Card Display Label |
| :--- | :--- | :--- | :--- |
| `DIRECT_EMULATION` | `Simple` (`0`) | `Simple` (`0`) | Custom `box.name` or `Button #N` |
| `DEDICATED_PER_TEAM` | `FirstWin`, `FastestFinger`, `Elimination`, `GuessMovie`, `GuessPicture` | `GuessMovie`, `GuessPicture` *(always team)* | Bound `team.name` or `Unassigned` |
| `SHARED_TEAM_ROTATION` | `PressAll`, `ColorMatch`, `Simon`, `WhackMole` | — | Neutral `Button #N` (`activeTeam` plays) |
| `SOLO_INDIVIDUAL` | `HotPotato` | `FirstWin`, `PressAll`, `ColorMatch`, `Simon`, `HotPotato`, `FastestFinger`, `WhackMole`, `Elimination` | `Player N` |

- **1:1 Unique Binding & Smart Last-Pair Auto-Bind:** Assigning `teamId` to `boxId` removes `teamId` from any previously bound box. When `connectedBoxes.length > 1` and `sessionTeams.length > 1`, if an assignment leaves **exactly 1 unassigned box and 1 unassigned team**, `assignBoxToTeam` automatically binds and colors that final pair.
- **Scoring Formulas (`useTeamManager.ts`):** All scores clamp at `>= 0` (`Math.max(0, ...)`). `ScoringMode.Raw` adds raw game points directly; `ScoringMode.GrandPrixTiers` (`calculateGrandPrixPoints`) awards `+100` (1st), `+60` (2nd), `+30` (3rd), and `+10` (4th+).

## 4. Configuration & Persistence
| `localStorage` Key | Type / Default | Purpose |
| :--- | :--- | :--- |
| `quest_hub_roster_templates_v2` | `TeamRosterTemplate[]` | Saved team presets (seeded from `DEFAULT_ROSTER_TEMPLATES`). |
| `quest_hub_active_template_id_v2` | `string` (`"template-standard-4"`) | Currently selected roster template ID. |
| `quest_hub_session_teams_v2` | `Team[]` | Active match teams, colors, cumulative scores, and stats. |
| `quest_hub_box_assignments_v2` | `Record<number, string>` | Hardware `boxId -> teamId` bindings. |
| `quest_hub_game_format_v2` | `"team" \| "solo"` (`"team"`) | Session `GameFormat`. |
| `quest_hub_scoring_mode_v2` | `"RAW" \| "GRAND_PRIX_TIERS"` (`"RAW"`) | Tournament scoring rule. |
| `quest_hub_auto_advance_turns` | `"true" \| "false"` (`"false"`) | Enables 3-second auto-advance between team turns in `TeamTurnBanner`. |

## 5. Technical Architecture
```mermaid
flowchart LR
  Modal["TeamManagerModal"] -->|"sessionTeams & format"| TM["useTeamManager()"]
  Press["Physical / Mock Press"] -->|"onPhysicalPress(boxId)"| TM
  TM -->|"assignBoxToTeam"| Color["serialReceiver.setHexColor()"]
  Config["getAssignmentMode(mode, format)"] --> Grid["DeviceGrid / QuickAssignmentToolbar / TeamTurnBanner"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `teams*`, `teamGame`, `singleGame`, `activeRoster`, `rosterTemplates`, `regenerateNames`, `autoAssign*`, `buzzToAssign*`, `scoringMode*`, `grandPrix*`, `nowPlaying`, `stageLeaderboard*`.

## 7. Limitations & Edge Cases
- **Manual Stage Scoring Outside Trivia Modes ([TD-014](../../technical-debt.md)):** Only `GuessMovie` and `GuessPicture` receive `teamManager` in `RoundControlCenter.tsx` and call `updateTeamScore`; arcade and shared-rotation modes require manual score edits in `TeamManagerModal` until wired to `applyStageRankingPoints`.
- **Buzz-to-Assign During Active Rounds ([TD-010](../../technical-debt.md)):** Returning `true` from `handleBoxPressedForAssignment` skips `useButtonBox` card updates, but an actively running mode's own `onButtonEvent` listener still hears the press if Buzz-to-Assign is armed mid-round.
- **Built-in Roster Localization & Web Blob Export ([TD-013](../../technical-debt.md)):** `DEFAULT_ROSTER_TEMPLATES` (`src/data/defaultRosters.ts`) uses Russian strings regardless of locale, and `exportRostersToJson` uses `<a download>` `Blob` URLs rather than Tauri `save_json_file`.

## 8. Acceptance Checklist
- [ ] `Auto-Assign 1:1` binds connected boxes sorted by ascending `box.id` to `sessionTeams` and updates physical LED colors.
- [ ] Arming `Buzz-to-Assign` for a team and pressing a button binds that box, enforces 1:1 uniqueness, and auto-binds the last remaining pair when 1 box and 1 team remain.
- [ ] Switching `GameFormat` between `Teams` and `Solo` updates `DeviceGrid` labels and mounts either `QuickAssignmentToolbar`, `TeamTurnBanner`, or solo labels per the mode matrix.
- [ ] Enabling `Auto-advance` in `TeamTurnBanner` rotates `activeTeam` 3 seconds after a shared-rotation round finishes.
