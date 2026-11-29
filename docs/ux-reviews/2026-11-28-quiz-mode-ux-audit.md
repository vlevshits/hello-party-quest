# UX Review — Mode 11: Quiz (`OperatingMode.Quiz = 11`) — 2026-11-28

## Verdict: APPROVED (Final Live Verification Passed — 2026-11-29)
- **Screens & Viewports Reviewed:**
  - **Initial Pass (Live Playwright / Chromium + Code Audit, 2026-11-28):** Operator console (`http://localhost:1420`) and Spectator Projector (`http://localhost:1420/?view=projector`, Test Mode with 4 mock button boxes) across Mac desktop (`1280×800`), iPad Landscape (`1024×768`), and Projector (`1280×720` at `1.0x`, `1.5x`, and `2.0x` zoom), in Light & Dark themes and EN & RU locales.
  - **Fullscreen Managers & Remediation Re-Audit (2026-11-28):** Verified remediation fixes for `UX-016`–`UX-024` and audited all three `ModalShell size="fullscreen"` managers (`QuizProgramManagerModal`, `PictureManagerModal`, `MovieManagerModal`), `ModalShell` / `DialogContent`, `ConfirmDialog` stacking, and program-level `pointsEnabled` / `timerEnabled` switches across `1024×768`, `700×1024`, `700×768`, `1280×800`, and `1920×1080` in EN + RU and Light + Dark themes.
  - **Final Live Verification & New Features Audit (2026-11-29):** Live Playwright / Chromium audit against `http://localhost:1420` and `http://localhost:1420/?view=projector` across **Desktop (`1440×900`)**, **iPad Landscape (`1024×768`)**, **iPad Split-View Landscape (`700×768`)**, and **Projector (`1280×720`)**, in **Dark & Light themes** and **EN & RU locales**, verifying all previously flagged items (`UX-016`–`UX-027`, `UX-029`–`UX-033`) and all newly shipped Quiz features (fullscreen headers without `<X />`, `BuzzerRun` setup gate, `Choice + Teams` `TeamTurnBanner`, local-only background pickers + scrim, 6 `QuizSlideLayout` templates, and scaled `4:3` `1280×960` `SlidePreviewStage`).
  - **Source & Token Coverage:** `host-app/src/components/modes/quiz/*.tsx`, `host-app/src/components/QuizManager/*.tsx`, `host-app/src/components/PictureManager/*.tsx`, `host-app/src/components/MovieManager/*.tsx`, `host-app/src/components/modes/shared/mode-header.tsx`, `host-app/src/{components/DeviceGrid,components/ProjectorView,components/RoundControlCenter/TeamTurnBanner,modes/config}.tsx`, `host-app/src/components/ui/composite/{modal-shell,confirm-dialog,rich-text-editor,segmented-control}.tsx`, `host-app/src/components/ui/primitives/{dialog,button}.tsx`, `host-app/src/data/palettes.ts`, `host-app/src/lib/jsonValidators.ts`, and `host-app/src/i18n/{en,ru}/quiz.ts`.
  - **Intentional Product Behavior (Not Flagged):** Hiding total slide counts (`Slide X` without `/ Y`) and omitting deck length from the `QuizPresenterView` `Idle` card are intentional spoiler-free design choices. Local-only media/background attachment without HTTPS URL attachment is an intentional product decision (`UX-026` HTTPS URL requirement marked obsolete).
- **Overall Assessment:** **Zero blockers, zero critical issues, and zero major issues remain.** Every critical and major finding (`UX-016`–`UX-021`, `UX-023`, `UX-024`, `UX-025`, `UX-027`, `UX-029`–`UX-033`) is resolved and verified live in Chromium. Only two minor non-blocking enhancements remain from prior minor tasks (`UX-022` secondary toolbar actions in `useQuizManagerState.ts` and `UX-026` slide numeric inheritance hint in `SlideEditorForm.tsx`), which are recorded below as minor follow-up candidates.

## Status of Previous Tasks
| ID | Title | Status (fixed / partial / obsolete / still open) |
| :- | :--- | :--- |
| UX-001..UX-009 | Post-Refactoring UI/UX, iPadOS HIG & Accessibility Audit ([2026-11-13-ui-refactoring-ux-audit.md](2026-11-13-ui-refactoring-ux-audit.md)) | fixed |
| UX-010..UX-014 | Light & Dark Theme Contrast & Console Hit-Area Fixes ([2026-11-28-light-theme-ux-audit.md](2026-11-28-light-theme-ux-audit.md)) | fixed |
| UX-015 | Prevent `DeviceCard` title & status clipping at `1280px` desktop with Sidebar open ([2026-11-28-light-theme-ux-audit.md](2026-11-28-light-theme-ux-audit.md)) | still open *(outside Quiz scope; `1027px` vs `1024px` 3px card overflow at `1024×768` RU)* |
| UX-016 | Allow `ModeHeader` `rightSlot` to wrap at `1024×768` | **fixed** |
| UX-017 | Luminance-adaptive foreground on option/podium badges (incl. `#ff0055` Option `A` `5.10:1`) | **fixed** |
| UX-018 | `Correct` & Indigo CTA contrast across Light and Dark themes (`5.36:1`–`6.46:1`) | **fixed** |
| UX-019 | Prevent vertical clipping on `ProjectorView` & fullscreen `QuizLeaderboardOverlay` | **fixed** |
| UX-020 | Align `QuizMediaBar` mute label/`aria-label` + add `onEnded` & slider bounds | **fixed** |
| UX-021 | Suppress duplicate team target controls and reduce `QuizAdminControls` vertical bloat | **fixed** |
| UX-022 | Confirm guards on `Reset Quiz`, `Delete Slide`, close/switch (`New`/`Dup`/`Reset Demos`/`Import` residual minor) | **partial (core fixed; minor residual)** |
| UX-023 | Show `LockedIn` projector badge & DOM `[1st, 2nd, 3rd]` podium order | **fixed** |
| UX-024 | Upgrade `< 44pt` touch targets in `RichTextEditor` (`44×44 px`) & `SegmentedControl size="md"` (`44–45 px`) | **fixed** |
| UX-025 | Symmetric `QuizOptionGrid` (`2–6` options) & `opacity-55` distractor dimming on `RevealAnswer` | **fixed** |
| UX-026 | HTTPS URL attachment in `QuizMediaPicker` **(obsolete — local files only per user decision)**; slide numeric inheritance hint in `SlideEditorForm` **(minor residual)** | **partial (HTTPS URL obsolete; minor residual)** |
| UX-027 | Add `aria-current` (`"step"` / `"true"`) and accessible slide context to `QuizStagePanel` & `SlideListPanel` | **fixed** |
| UX-028 | Legacy centered `QuizProgramManagerModal` layout | **superseded** (see `UX-029`–`UX-033`) |
| UX-029 | Fix `< lg` Split-View list collapse (`h: 0 px`) in `MovieManagerModal` and `PictureManagerModal` | **fixed** |
| UX-030 | Fix `3.62:1` cyan (`5.28:1` now) and borderline rose (`6.03:1` now) CTA contrast | **fixed** |
| UX-031 | Reconcile `pointsEnabled` / `timerEnabled` defaults across `ProgramSettingsForm`, `SlideEditorForm`, `SlideListPanel` | **fixed** |
| UX-032 | Fix `QuizPodiumView` placing `#1` winner in right column when 2nd place ties | **fixed** |
| UX-033 | Fullscreen header without `<X />` cross, footer `Close`, and hiding `Hide options until Open Input` in `BuzzerRun` | **fixed** |

---

## Final Verification & Live Browser Measurements (2026-11-29)

### 1. Verification of Previously Flagged Items (`UX-016`–`UX-027`, `UX-029`–`UX-033`)
- **`UX-016` (`ModeHeader` wrapping) — FIXED:** Verified live at `1024×768` RU with Sidebar expanded; `ModeHeader` wraps cleanly inside `RoundControlCenter` (`0` header overflow).
- **`UX-017` (`#ff0055` Option `A` luminance-adaptive foreground) — FIXED:**
  - `isLightHexColor` in `host-app/src/data/palettes.ts:257-265` computes true WCAG 2.2 relative luminance (`luminance > 0.1791`), classifying `#ff0055` (`L = 0.2145`) as light and applying `text-zinc-950` (`rgb(9, 9, 11)`).
  - **Live Chromium measurements (`RETRO_ARCADE`, Dark Theme):**
    - `QuizAdjudicationPanel` (`12px` bold): `A` (`rgb(255, 0, 85)` + `[9, 9, 11]`) = **`5.10:1`**, `B` (`rgb(0, 255, 102)` + `[9, 9, 11]`) = **`14.68:1`**, `C` (`rgb(255, 255, 0)` + `[9, 9, 11]`) = **`18.53:1`**, `D` (`rgb(16, 32, 255)` + `[255, 255, 255]`) = **`7.86:1`**.
    - `QuizOptionGrid` on `?view=projector`: `A` = **`5.10:1`**, `B` = **`14.68:1`**, `C` = **`18.53:1`**, `D` = **`7.86:1`**.
- **`UX-018` (`dark:text-white` on colored Indigo/Emerald CTAs) — FIXED:**
  - All custom-colored `variant="primary"` buttons in `QuizStagePanel.tsx`, `QuizTimerPanel.tsx`, `QuizAdjudicationPanel.tsx`, and `admin-controls.tsx` pass explicit `dark:text-white` alongside `text-white`.
  - **Live Chromium measurements (Dark Theme):** `Start Quiz` = **`6.46:1`** (`[255, 255, 255]` on `[79, 57, 246]`, `120×44 px`), `Next Slide` = **`6.46:1`**, active Slide Navigator pill `"1"` = **`6.46:1`**, active `Hide Leaderboard` = **`6.46:1`**, and `Correct` (`bg-emerald-700`) = **`5.36:1`** (`[255, 255, 255]` on `[0, 122, 85]`, `99×44 px`).
  - **Live Chromium measurement (Light Theme, RU):** `Запустить квиз` = **`6.46:1`**.
- **`UX-024` (`SegmentedControl size="md"` `>= 44 pt` touch targets) — FIXED:**
  - `SlideEditorForm.tsx:60` and `SlidePreviewStage.tsx:168` now use `SegmentedControl size="md"` (`min-h-11`), and `ProgramSettingsForm.tsx:69,93` also use `size="md"`.
  - **Live Chromium measurements:**
    - `1440×900` (`SlidePreviewStage`): `Question Shown` (`129×44 px`), `Input Open` (`102×44 px`), `Answer Revealed` (`136×44 px`).
    - `1024×768` (`SlideEditorForm` `< xl` toggle): `Edit` (`59×44 px`), `In-Game Preview` (`141×45 px`).
    - **Zero** `< 44 px` button/select/text-input targets across `QuizProgramManagerModal` in both EN (`1440×900`) and RU (`1024×768`). *(The 4 `16×16` `<input type="checkbox">` elements in `OptionBuilder` sit inside `44×67 px` `min-h-11` `<label>` targets.)*
- **`UX-025` (Symmetric `QuizOptionGrid` + `opacity-55` distractor dimming) — FIXED:**
  - `QuizOptionGrid.tsx:130-198` balances grids for `2`, `3`, `4`, `5` (`lg:grid-cols-6` with 3×`lg:col-span-2` + 2×`lg:col-span-3`), and `6` options across all layouts, and applies `opacity-55` to `isUnselectedDistractor`.
  - **Live Chromium measurement (`?view=projector`, `RevealAnswer` on Slide 2):** `A Atlantic Ocean` (`opacity: 0.55`), `B Pacific Ocean` (`opacity: 1`), `C Indian Ocean` (`opacity: 0.55`), `D Arctic Ocean` (`opacity: 0.55`).
- **`UX-026` (`QuizMediaPicker` HTTPS URL part OBSOLETE; `SlideEditorForm` numeric inheritance minor residual) — PARTIAL (HTTPS URL OBSOLETE):**
  - Per explicit product direction (**"We should ONLY allow local files, no attach https url"**), the HTTPS URL attachment sub-requirement in `UX-026` is **obsolete**. Live inspection confirms `QuizMediaPicker.tsx` renders a clean local-only upload control (`Upload Local File` / `Загрузить файл`) with zero HTTPS URL `<input>` fields (`hasHttpsUrlInput: false`).
  - *Minor non-blocking residual:* `SlideEditorForm.tsx:226-259` still uses `<Input type="number">` for per-slide `points` and `penaltyPoints` overrides without an explicit `"Default"` badge or `Stepper` toggle.
- **`UX-027` (`aria-current` & accessible slide context) — FIXED:**
  - **Live Chromium measurements:**
    - `QuizStagePanel` (`Slide Navigator`): buttons expose descriptive `aria-label="Slide 1: Welcome to Quiz Night!"` (`Слайд 1: ...` in RU) and active slide carries `aria-current="step"`.
    - `SlideListPanel`: selected slide button carries `aria-current="true"` (`selectedSlideAriaCurrent: "true"`).
- **`UX-029` (`< lg` Split-View list collapse in `PictureManagerModal` & `MovieManagerModal`) — FIXED:**
  - `MoviesTab.tsx:51`, `ListsTab.tsx:130`, `PictureGrid.tsx:24`, and `SetsTab.tsx:77` scope flex-locking to `lg:min-h-0 lg:flex-1 lg:overflow-y-auto`.
  - **Live Chromium measurements at `700×768` (iPad Split-View Landscape):**
    - `MovieManagerModal` (`Add Movie` form `h: 421 px`): `MovieList` `h: 7402 px` (`scrollHeight: 7402`) inside scrollable split parent (`clientHeight: 446`, `scrollHeight: 7855`, `overflowY: "auto"`).
    - `PictureManagerModal` (`Add Picture` form `h: 267 px`): `PictureGrid` `h: 502 px` (`scrollHeight: 502`) inside scrollable split parent (`clientHeight: 390`, `scrollHeight: 801`, `overflowY: "auto"`).
- **`UX-030` (Cyan & Rose CTA contrast) — FIXED:**
  - **Live Chromium measurements:**
    - `PictureForm.tsx:130` / `SetsTab.tsx:61` (`bg-cyan-700 text-white`): `fg: [255, 255, 255]`, `bg: [0, 117, 149]` = **`5.28:1`** (`h: 44 px`).
    - `MovieForm.tsx:157` / `ListsTab.tsx:114` (`bg-rose-700 text-white`): `fg: [255, 255, 255]`, `bg: [199, 0, 54]` = **`6.03:1`** (`h: 44 px`).
- **`UX-031` (`pointsEnabled` / `timerEnabled` normalization & `SlideListPanel` / `SlideEditorForm` sync) — FIXED:**
  - `jsonValidators.ts:620-625` and `ProgramSettingsForm.tsx:20-21` align on `pointsEnabled ?? true` and `timerEnabled ?? defaultTimerSeconds > 0`.
  - **Live verification:** Toggling `Enable points & scoring` and `Enable countdown timer` off immediately hides all `pts` and `s` badges in `SlideListPanel` and replaces slide numeric inputs in `SlideEditorForm` with `"Points are disabled for this program."` and `"Timer is disabled for this program."`.
- **`UX-032` (`QuizPodiumView` tie-rank column order) — FIXED:**
  - `QuizPodiumView.tsx:39-49` keys `md:order-*` off sorted `index` (`isFirst`, `isSecond`) rather than `entry.rank`.
  - **Live Chromium measurement on `?view=projector` (`1280×720`, scores `100, 0, 0, 0`):**
    - `#1 Фиолетовые Лисы 100 pts`: `order: 2`, **`x: 475` (Center)**, `h: 230 px`.
    - `#2 Золотые Соколы 0 pts`: `order: 1`, **`x: 128` (Left)**, `h: 222 px`.
    - `#2 Изумрудные Драконы 0 pts`: `order: 3`, **`x: 821` (Right)**, `h: 214 px`.
- **`UX-033` (Fullscreen modal header / footer & `BuzzerRun` switch) — FIXED:**
  - `DialogContent` (`dialog.tsx:47`) sets `shouldHideCloseButton = hideCloseButton ?? fullscreen`, eliminating the redundant top-right `<X />` cross in all three fullscreen managers (`hasHeaderCloseX: false` verified live in `QuizProgramManagerModal`, `MovieManagerModal`, and `PictureManagerModal`), keeping header `Export` / `Import` flush right and `Close` in the bottom footer (`44 px` height).
  - `ProgramSettingsForm.tsx:166` hides `"Hide options until Open Input"` when `inputMode === QuizInputMode.BuzzerRun` (verified live: `hideOptionsVisible: false`).

### 2. Audit of Newly Added Quiz Features (2026-11-29)
- **Fullscreen Modal Header & Footer Polish (`ModalShell size="fullscreen"`):**
  - **Verified Live:** Zero top-right `<X />` cross (`hasHeaderCloseX: false`) in all three managers. In `QuizProgramManagerModal` at `1440×900` EN, `Import .qhquiz` aligns flush right at `right: 1416 px` (`24 px` safe margin, `h: 44 px`), and at `1024×768` RU, `Экспорт .qhquiz` (`x: 686..841`, `top: 24`, `h: 44`) and `Импорт .qhquiz` (`x: 849..1000`, `top: 24`, `h: 44`) stay on row 1 with `dlgScrollWidth === dlgClientWidth === 1024` and footer `Close` (`44 px`) + `Save Program` (`44 px`) anchored at the bottom.
- **Forced `DedicatedPerTeam` Mapping & `Start Quiz` Setup Gate (`QuizAdminControls` + `QuizStagePanel`):**
  - **Verified Live:** Switching to `Demo: Classic Buzzer Quiz` (`BuzzerRun`) enforces `DedicatedPerTeam` (`Box Assignment` toolbar visible, `TeamTurnBanner` suppressed). Clicking `Clear Mappings` drops `Assigned: 0 / 4`, disables `Start Quiz`, and displays a localized warning alert (`"Map teams to button boxes below (or use Auto-Assign 1:1) before starting Buzzer mode."`) with a single-tap `"Auto-Assign 1:1"` CTA. Clicking inline `"Auto-Assign 1:1"` restores `Assigned: 4 / 4` and re-enables `Start Quiz`.
- **Standard `TeamTurnBanner` in `Choice + Teams` (`DeviceGrid.tsx` + `TeamTurnBanner.tsx`):**
  - **Verified Live:** Switching to `Demo: Multiple Choice Challenge` (`Choice + Teams`) displays the standard `TeamTurnBanner` (`"Now Playing"` / `"Сейчас играет"`, `1 / 4`, team dropdown, `Previous Team` / `Next Team`) with `hideAutoAdvance` and `hideLeaderboardButton` active, neutral `Button #1`–`Button #4` cards, and zero custom `Score Target Team` controls.
- **Background Image Pickers & Readability Scrim (`ProgramSettingsForm`, `SlideEditorForm`, `SlidePreviewStage`, `ProjectorView`):**
  - **Verified Live & Source:** `Default Presentation Background` (`ProgramSettingsForm.tsx:46-57`) and `Slide Background Image` (`SlideEditorForm.tsx:73-86`) both use local-only `QuizMediaPicker` (`allowedKinds={[QuizMediaKind.Image]}`) with localized inheritance hints (`"Shown behind every slide unless overridden on a specific slide."` / `"Inherits program default background when empty."`). Both `ProjectorView.tsx:78-79` and `SlidePreviewStage.tsx:194-195` apply `bg-background/70 dark:bg-black/60 backdrop-blur-[2px]` scrims over custom quiz backgrounds for dual-theme legibility.
- **6 Universal `QuizSlideLayout` Templates (`SlideLayoutPicker`, `PresenterView`, `QuizOptionGrid`):**
  - **Verified Live:** All 6 templates (`ClassicTop`, `TopSingleRow`, `SplitLeft`, `SplitMediaLeft`, `StackedList`, `MediaHero`) render cleanly with `layoutCount: 6` (`222×78 px` in EN at `1440×900`; uniform `92 px` height in RU at `1024×768`) plus `"Default"` inheritance option on individual slides (`SlideEditorForm.tsx:90-98`). `PresenterView` and `QuizOptionGrid` adapt layout structure cleanly (`data-slide-layout` verified live for `classic_top`, `top_single_row`, `split_left`).
- **Fixed `4:3` Scaled (`1280×960`) Live `SlidePreviewStage` & `< xl` iPad Toggle:**
  - **Verified Live at `1440×900` (3-Pane Desktop):** `SlideListPanel` + `SlideEditorForm` + right-rail `Live Slide Preview` (`xl:w-[460px] 2xl:w-[560px]`). `SlidePreviewStage` locks to `456×342 px` (`ratio: 1.333`, exact `4:3`) and scales its `1280×960` virtual canvas at `transform: scale(0.354687)`. Across `classic_top`, `top_single_row`, and `split_left`, option labels `"Red"`, `"Yellow"`, `"Green"`, `"Magenta"` all measure **`lineCount: 1`** (zero cramped `"Re / d"` wrapping).
  - **Verified Live at `1024×768` (iPad Landscape `< xl`):** Right-rail preview collapses and `Edit` (`59×44 px`) / `In-Game Preview` (`141×45 px`) `SegmentedControl size="md"` renders cleanly. Switching to `In-Game Preview` renders `SlidePreviewStage` at **`676×507 px`** (`ratio: 1.333`), scaling the `1280×960` canvas at `transform: scale(0.526563)` with all option labels on a single line (`lineCount: 1`).

---

## Remaining Minor / Non-Blocking Follow-Up Items

### UX-022 [minor] *(Residual)* Guard secondary manager actions (`New Program`, `Duplicate`, `Restore Demo Quizzes`, `Import`) against unsaved draft edits
- **Screen / Viewport / Locale:** `QuizProgramManagerModal` (`useQuizManagerState.ts`) / All viewports / EN & RU
- **Problem:** Core destructive flows (`Reset Quiz`, `Delete Slide`, and closing or switching programs with unsaved edits) are fixed and confirmed live (`"Unsaved Changes"` / `"Discard Changes"`). However, `handleCreateProgram`, `handleDuplicateProgram`, `handleResetDemos`, and `handleImportBundle` (`host-app/src/components/QuizManager/useQuizManagerState.ts:203-298`) still replace `draftProgram` without checking `hasUnsavedDraftChanges()`.
- **Proposed Fix:** Route those four toolbar actions through `pendingDiscardAction` when `hasUnsavedDraftChanges()` is true.
- **Acceptance Criteria:**
  - [x] `Reset Quiz`, `Delete Slide`, close modal, and switch program prompt before discarding edits.
  - [ ] Clicking `New Program`, `Duplicate`, `Restore Demo Quizzes`, or `Import .qhquiz` with unsaved edits also prompts before replacing `draftProgram`.
- **Tags:** `states`, `hierarchy`

### UX-026 [minor] *(HTTPS URL Obsolete; Numeric Inheritance Residual)* Clarify inherited vs overridden slide points/penalty in `SlideEditorForm`
- **Screen / Viewport / Locale:** `SlideEditorForm` / Desktop & iPad / EN & RU
- **Problem:** The HTTPS URL attachment part is **obsolete** per explicit product decision (*local files only*). As a minor authoring ergonomics enhancement, `SlideEditorForm.tsx:226-259` still uses raw `<Input type="number">` for slide `points` and `penaltyPoints` with bare numeric placeholders (`"100"`, `"0"`), rather than an explicit `"Default"` indicator or `Stepper` override toggle.
- **Proposed Fix:** Add an explicit `"Inherited default"` badge/hint when `slide.points === undefined` / `slide.penaltyPoints === undefined` or pair with an optional override toggle + `Stepper`.
- **Acceptance Criteria:**
  - [x] `QuizMediaPicker` is clean local-only upload with zero HTTPS URL inputs.
  - [ ] Slide point/penalty override inputs clearly distinguish inherited program defaults from explicit per-slide overrides.
- **Tags:** `states`, `consistency`, `copy`

---

## Original Task Archive (2026-11-28 — All Critical & Major Items Closed)

<details>
<summary>Archived details for closed tasks UX-016..UX-021, UX-023..UX-025, UX-027..UX-033</summary>

- **UX-016 [critical] — FIXED:** `host-app/src/components/modes/shared/mode-header.tsx:69` (`min-w-0 max-w-full flex-wrap`) and `host-app/src/components/modes/quiz/admin-controls.tsx:261` (`wrapperClassName="w-full sm:w-48 min-w-[160px]"`).
- **UX-017 [critical] — FIXED:** `host-app/src/data/palettes.ts:257-265` (`isLightHexColor` WCAG relative luminance `> 0.1791`), `QuizOptionGrid.tsx:78`, `QuizAdjudicationPanel.tsx:298`, `QuizPodiumView.tsx:50,76`.
- **UX-018 [major] — FIXED:** `dark:text-white` added on custom-colored `variant="primary"` buttons in `QuizStagePanel.tsx`, `QuizTimerPanel.tsx`, `QuizAdjudicationPanel.tsx`, and `admin-controls.tsx`.
- **UX-019 [major] — FIXED:** `ProjectorView.tsx:93`, `presenter-view.tsx`, `QuizMediaStage.tsx:20-25`, `QuizLeaderboardOverlay.tsx`, `QuizPodiumView.tsx:106`.
- **UX-020 [major] — FIXED:** `QuizMediaBar.tsx` and `QuizMediaStage.tsx:43,55-57,138,154`.
- **UX-021 [major] — FIXED:** `DeviceGrid.tsx:48-56` + `QuizAdminControls` `lg:grid-cols-2` timer/media layout.
- **UX-023 [major] — FIXED:** `presenter-view.tsx:175-183` (`QuizStatus.LockedIn` badge) & `QuizPodiumView.tsx:38-49` DOM order.
- **UX-024 [minor] — FIXED:** `rich-text-editor.tsx` (`min-h-11 min-w-11`), `SlideEditorForm.tsx:60` & `SlidePreviewStage.tsx:168` (`SegmentedControl size="md"`).
- **UX-025 [minor] — FIXED:** `QuizOptionGrid.tsx:50,72,130-198`.
- **UX-027 [minor] — FIXED:** `QuizStagePanel.tsx:311-312` (`aria-current="step"`) & `SlideListPanel.tsx:216` (`aria-current="true"`).
- **UX-028 [minor] — SUPERSEDED** by `UX-029`–`UX-033`.
- **UX-029 [major] — FIXED:** `MoviesTab.tsx:51`, `ListsTab.tsx:130`, `PictureGrid.tsx:24`, `SetsTab.tsx:77` (`lg:min-h-0 lg:flex-1 lg:overflow-y-auto`).
- **UX-030 [major] — FIXED:** `PictureForm.tsx:130`, `SetsTab.tsx:61` (`bg-cyan-700`) and `MovieForm.tsx:157`, `ListsTab.tsx:114` (`bg-rose-700`).
- **UX-031 [major] — FIXED:** `ProgramSettingsForm.tsx:20-21`, `jsonValidators.ts:620-625`, `SlideListPanel.tsx:123-130`, `SlideEditorForm.tsx:223-284`.
- **UX-032 [minor] — FIXED:** `QuizPodiumView.tsx:39-49` index-based `md:order-*`.
- **UX-033 [minor] — FIXED:** `dialog.tsx:47` (`shouldHideCloseButton = hideCloseButton ?? fullscreen`), footer `Close` across all three managers, and `ProgramSettingsForm.tsx:166`.

</details>

## Positive Notes
- **Seamless Dual-Theme & Dual-Locale Quiz Craft:** Every primary action (`Start Quiz`, `Next Slide`, `Correct`, `Hide Leaderboard`, `Save Changes` in cyan/rose managers) achieves `>= 5.10:1`–`6.46:1` WCAG AA contrast in both Dark and Light themes, and longer Cyrillic strings wrap gracefully with zero horizontal overflow in `QuizProgramManagerModal`.
- **Accurate `4:3` `1280×960` Live Preview Without Word-Wrap Artifacts:** Scaling a fixed `1280×960` canvas inside `aspect-[4/3]` (`0.355x` on `1440×900`, `0.527x` on `1024×768` `< xl` toggle) faithfully previews projector framing (`Red`, `Yellow`, `Green`, `Magenta` on single lines across `classic_top`, `top_single_row`, and `split_left`).
- **Cohesive Fullscreen Workspace Ergonomics:** Removing the redundant top-right `<X />` cross in `DialogContent fullscreen` gives `Export` / `Import` clean right-edge alignment, while `Close` in the footer and `>= 44 px` controls across `RichTextEditor`, `SegmentedControl size="md"`, `SlideLayoutPicker`, and `OptionBuilder` deliver reliable iPad touch ergonomics.
- **Clean Setup & Turn Flows:** `BuzzerRun` guards against unmapped teams with a disabled `Start Quiz` CTA and inline `Auto-Assign 1:1`, while `Choice + Teams` cleanly reuses `TeamTurnBanner` (`Now Playing`) without duplicate controls.

---

## Addendum: Expanded 28-Font `QuizFontFamily` + Categorized Searchable `SlideFontPicker` (2026-11-29)

### Verdict: APPROVED (`0` blockers / `0` critical / `0` major; `3` minor follow-up items `UX-034`–`UX-036`)
- **Screens & Viewports Audited Live (Chromium):**
  - `QuizProgramManagerModal` → `ProgramSettingsForm` (`Default Slide Font`) and `SlideEditorForm` (`Slide Font`, `SlidePreviewStage`) across **Mac Desktop (`1440×900`)**, **MacBook (`1280×800`, 3-pane `xl` width)**, and **iPad Landscape (`1024×768`)** in **Light & Dark themes** and **EN & RU locales**.
  - Spectator Projector (`http://localhost:1420/?view=projector`) across **1080p (`1920×1080`)** at `1.5x` and `2.0x` zoom (`32px` root `font-size`) and **720p (`1280×720`)** at `1.0x`, `1.5x`, and `2.0x` zoom, testing Cyrillic + Latin slide content across `System Sans`, `Game Show`, `Classic Serif`, `Party Rounded`, `Pub Slab`, `Tech Mono`, `Lobster`, and `Press Start 2P`.
- **Source & Token Coverage:** `host-app/src/types/enums.ts`, `host-app/src/index.css`, `host-app/src/modes/quiz/fonts.ts`, `host-app/src/components/QuizManager/{SlideFontPicker,ProgramSettingsForm,SlideEditorForm,SlidePreviewStage}.tsx`, `host-app/src/components/modes/quiz/{presenter-view,QuizOptionGrid}.tsx`, `host-app/src/components/ProjectorView.tsx`, and `host-app/src/i18n/{en,ru}/quiz.ts`.

### 1. All 28 Fonts (`@fontsource*`) & Cyrillic Specimen Verification
- **Bundled Webfont Loading (`document.fonts`) — PASS (`27/27` `@fontsource*` families + System):**
  - Scrolling the `SlideFontPicker` grid loads **all 27 bundled `@fontsource*` font families** (`status: "loaded"`), with **`0` families missing Cyrillic (`U+400-45F` / `U+400-4FF`)** faces.
- **Spotlight Specimen Tiles (`"Aa Бб"`) — PASS (`0` clipped tiles, `0` clipped labels across `1440×900`, `1280×800`, `1024×768`):**
  - Tested specifically on **`Unbounded`** (`16px`, `59.6 px` wide), **`Russo One`** (`16px`, `48.3 px`), **`Press Start 2P`** (`text-xs` = `12px`, `61.5 px`), **`Caveat`** (`16px`, `34.9 px`), **`Pacifico`** (`16px`, `48.1 px`), and **`Lobster`** (`16px`, `41.2 px`).
  - Even inside the narrowest 3-pane `1280×800` `SlideEditorForm` grid (`139 px` card width, `119 px` inner tile width), all 28 tiles render centered (`centerOffsetPx: 0`) with **`clippedTiles: []`** and **`clippedLabels: []`**.
- **Dual-Theme Specimen & Label Contrast — PASS (WCAG AA/AAA):**
  - **Dark Theme:** Specimen `"Aa Бб"` measures **`15.24:1`** (selected) / **`16.87:1`** (unselected); labels measure **`14.81:1`** (selected) / **`7.46:1`** (unselected).
  - **Light Theme:** Specimen `"Aa Бб"` measures **`16.00:1`** (selected) / **`18.10:1`** (unselected); labels measure **`16.40:1`** (selected) / **`7.73:1`** (unselected).

### 2. Searchable & Categorized `SlideFontPicker` Ergonomics
- **Active Selection Summary Pill & Search `<Input>`:**
  - Summary pill renders in its own selected/inherited typeface (`fontFamily` verified live for `"Lora Variable"`, `"JetBrains Mono Variable"`, etc.) at `h: 44 px`. Search `<Input>` (`"Search fonts..."` / `"Поиск шрифта..."`) measures `h: 44 px` (`w: 499 px` EN `1440×900`, `w: 160 px` RU `1280×800`, `w: 291–388 px` `1024×768`), filters dynamically by EN/RU labels and keywords (e.g. `"лобстер"` → `["lobster"]`), and displays `"No fonts match your filter."` / `"Шрифты не найдены."` on `"zzzz"`.
  - *Minor finding (`UX-036`):* `max-w-[180px]` truncates `"Классический с засечками"` (`189 > 180`) and `"По умолчанию · Классический с засечками"` (`304 > 180`).
- **Category Filter Pills (`All` + 7 Categories):**
  - Clean wrap across `1440×900` (`1` row EN, `2` rows RU), `1280×800` (`2` rows), and `1024×768` (`2` rows), all `h: 44 px` (`min-h-11`).
  - *Minor finding (`UX-036`):* In EN, the 3-letter `"All"` pill measures `42×44 px` (`2 px` below `44 px` width; needs `min-w-11`).
- **Scrollable `max-h-64` Grid (`grid-cols-2 sm:grid-cols-3`):**
  - Smooth vertical scroll (`clientH: 256 px`, `scrollH: 850 px`) with **`horizOverflow: false`** across all tested viewports (`1440×900`, `1280×800`, `1024×768`) and all 28 font cards `>= 139×78 px` (`minBtnH: 78 px`).
  - *Minor finding (`UX-034`):* When `allowInheritDefault` is `true` on `"All"` + empty search (`29` items), `1` orphan slot remains on the final row.

### 3. Live Font Inheritance in `SlidePreviewStage` (`4:3`) & `?view=projector`
- **Preset, Inheritance & Cyrillic Glyph Propagation — VERIFIED LIVE:**
  - Verified live across `Game Show`, `Classic Serif`, `Party Rounded`, `Pub Slab`, `Tech Mono`, **`Lobster`** (`Lobster, cursive, sans-serif`, Cyrillic `U+400-45F` + Latin `U+0-FF` loaded on `?view=projector`), and **`Press Start 2P`** (`"Press Start 2P", ui-monospace, monospace`, Cyrillic `U+400-45F` + Latin `U+0-FF` loaded, `clipped: false` across Russian option labels at `1024×768` `< xl` `In-Game Preview`).
  - Program-level inheritance updates the `"Default"` summary pill and card specimen dynamically and propagates `data-slide-font` to both `SlidePreviewStage` (`456×342 px` at `1440×900`, `676×507 px` at `1024×768`) and `?view=projector`.
- **Monospace Non-Jittery HUD Preservation — PASS:**
  - HUD badges (`Slide N` / `Слайд N`, `100 pts` / `100 очк.`, countdown `0:20` with `tabular-nums`, `A–D` option letters, and `Box #1`–`Box #4` / `Пульт №1`–`Пульт №4`) remain `ui-monospace` (`font-mono`) across every `QuizFontFamily` preset including `Lobster` and `Press Start 2P`.
- **Projector `2.0x` Zoom Legibility & Overflow:**
  - **`1920×1080` (`1080p`) at `2.0x` zoom (`32px` root `font-size`):** Zero clipping (`mainRect.h = 1000 px`, `presRect.h = 928 px`, `presRect.top = 76 >= 40`, `clippedCount: 0`, `rootOverflowW: false`) verified with both `Game Show` and `Tech Mono`.
  - **`1280×720` (`720p`) at `1.5x`–`2.0x` zoom:** Tall `RevealAnswer` slides trigger `UX-035` top-edge centering clip.

### Minor Follow-Up Items (`QuizFontFamily`, `SlideFontPicker` & Projector Zoom)

### UX-034 [minor] Span `allowInheritDefault` full-width in `SlideFontPicker` (and `SlideLayoutPicker`) to avoid trailing orphan grid slot
- **Screen / Viewport / Locale:** `QuizProgramManagerModal` → `SlideEditorForm` (`SlideFontPicker`, `SlideLayoutPicker`) / Desktop (`1440×900`, `1280×800`) & iPad (`1024×768`) / EN & RU
- **Problem:** When `showInheritCard` is `true` (`allowInheritDefault` on `"All"` category with empty search), prepending the `"Default"` / `"По умолчанию"` button inside `grid-cols-2 sm:grid-cols-3` yields `29` cards in `SlideFontPicker` (`7` in `SlideLayoutPicker`), leaving `1` empty orphan slot on the last row at `>= sm` (`2` empty slots in `SlideLayoutPicker`).
- **Evidence:** `host-app/src/components/QuizManager/SlideFontPicker.tsx:186-206` (`SlideLayoutPicker.tsx:123-143`); live inspection at `1440×900` (`totalButtons: 29` in `192px × 3` grid) and `1024×768`.
- **Proposed Fix:** Render the `allowInheritDefault` `"Default"` option as a full-width compact row (`col-span-full flex-row items-center justify-between`) above the preset grid.
- **Acceptance Criteria:**
  - [ ] `"Default"` spans full grid width when `showInheritCard` is `true` (zero trailing orphan slots caused by the inherit card).
  - [ ] All picker buttons remain `>= 44×44 px`.
- **Tags:** `layout`, `consistency`

### UX-035 [minor] Use `min-h-full` in `ProjectorView` centering wrapper to prevent negative top clipping at `720p` (`1.5x`–`2.0x` zoom)
- **Screen / Viewport / Locale:** `?view=projector` (`ProjectorView` + `PresenterView`) / `1280×720` (`1.5x` & `2.0x` zoom) / EN & RU
- **Problem:** At `1920×1080` (`2.0x` zoom), `RevealAnswer` slides fit comfortably (`928 px` inside `1000 px`). At `1280×720` with `1.5x` (`24px`) or `2.0x` (`32px`) zoom, `ProjectorView.tsx:119` (`<div className="w-full h-full flex flex-col justify-center items-center">`) combines fixed `h-full` with `justify-center` inside scrollable `<main>`, forcing taller slides (`698 px` at `1.5x`, `1090 px` at `2.0x`) above `main.scrollTop = 0` (`presRect.top = 11 < 30` at `1.5x`; `-185 < 40` at `2.0x`) so the top HUD row (`Slide N`, `100 pts`, `0:20`) clips off-screen.
- **Evidence:** `host-app/src/components/ProjectorView.tsx:93,119`; live `?view=projector` measurements at `1280×720` (`2.0x`: `mainRect.top: 40`, `presRect.top: -185`, `mainScrollTop: 0`; `1.5x`: `mainRect.top: 30`, `presRect.top: 11`).
- **Proposed Fix:** Change `h-full` to `min-h-full` on `host-app/src/components/ProjectorView.tsx:119` (with `my-auto` already on `PresenterView`) so content centers when it fits and scrolls cleanly from the top when taller than the viewport.
- **Acceptance Criteria:**
  - [ ] At `1280×720` (`1.5x` and `2.0x` zoom), `presRect.top >= mainRect.top` at `scrollTop = 0` (`0` unreachable top clipping).
  - [ ] At `1920×1080` (`1.0x`–`2.0x` zoom), `PresenterView` remains vertically centered.
- **Tags:** `projector`, `layout`, `a11y`

### UX-036 [minor] Widen `SlideFontPicker` active summary pill (`max-w-[180px]`) and enforce `min-w-11` on `"All"` category pill
- **Screen / Viewport / Locale:** `QuizProgramManagerModal` → `ProgramSettingsForm` & `SlideEditorForm` (`SlideFontPicker`) / `1440×900`, `1280×800`, `1024×768` / EN & RU
- **Problem:**
  1. `SlideFontPicker.tsx:146` truncates the active font summary label at `max-w-[180px]`. In RU, `"Классический с засечками"` clips slightly (`189 > 180`), and in `SlideEditorForm` `"По умолчанию · Классический с засечками"` clips heavily (`304 > 180`), hiding the inherited typeface name even when `searchInput` has `308–388 px` available.
  2. `SlideFontPicker.tsx:174` uses `min-h-11 px-3 text-xs` without `min-w-11`, causing the short EN `"All"` category pill to measure `42×44 px` (`2 px` shy of `44×44 px`).
- **Evidence:** `host-app/src/components/QuizManager/SlideFontPicker.tsx:144-149,173-174`; live measurements at `1440×900` (`"Классический с засечками"` `scrollW: 189`, `"По умолчанию · Классический с засечками"` `scrollW: 304`, EN `"All"` `42×44 px`).
- **Proposed Fix:** Raise the summary text cap to `max-w-[260px] sm:max-w-[300px]` (or allow flexible wrap inside the pill) and add `min-w-11` on category filter buttons (`min-h-11 min-w-11 px-3 text-xs`).
- **Acceptance Criteria:**
  - [ ] Active summary pill displays full inherited RU labels (`"По умолчанию · Классический с засечками"`) without cutting off the inherited font name at `>= 1024 px`.
  - [ ] All 8 category filter buttons (including EN `"All"`) measure `>= 44×44 px`.
- **Tags:** `a11y`, `copy`, `layout`
