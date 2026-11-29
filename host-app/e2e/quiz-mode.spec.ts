import { expect, test } from "@playwright/test";
import { enableTestMode, selectMode } from "./helpers";

test.describe("Mode 11: Quiz (Mock Boxes & Projector Sync)", () => {
  test("supports 0-box rendering, demo seeding, InfoSlide, BuzzerRun lockout/reopen, Leaderboard overlay, and Projector sync", async ({
    context,
  }) => {
    const operatorPage = await context.newPage();
    const projectorPage = await context.newPage();

    await operatorPage.goto("/");
    await projectorPage.goto("/?view=projector");

    await selectMode(operatorPage, /^Quiz/);

    // 0-box non-blocking behavior on both operator & projector
    await expect(
      operatorPage.getByText("Connect physical buttons or enable Test Mode to start the game.")
    ).toHaveCount(0);
    await expect(projectorPage.getByText("Awaiting Device Connections")).toHaveCount(0);

    // Indigo accent on RoundControlCenter and Idle projector state
    await expect(operatorPage.locator("section.border-indigo-500\\/40")).toBeVisible();
    await expect(operatorPage.getByRole("button", { name: "Start Quiz" })).toBeVisible();
    await expect(
      projectorPage.getByRole("heading", { name: "Demo: Classic Buzzer Quiz" })
    ).toBeVisible();
    await expect(operatorPage.getByText("First to Buzz (Verbal)", { exact: true })).toBeVisible();
    await expect(
      projectorPage.getByText("Press Start Quiz to present the first slide.")
    ).toBeVisible();

    // Both built-in demo programs are seeded in the program selector
    const programSelect = operatorPage.getByLabel("Quiz Program");
    await expect(programSelect.locator("option")).toHaveCount(2);
    await expect(
      programSelect.locator('option[value="builtin-quiz-buzzer-demo"]')
    ).toHaveText("Demo: Classic Buzzer Quiz");
    await expect(
      programSelect.locator('option[value="builtin-quiz-choice-demo"]')
    ).toHaveText("Demo: Multiple Choice Challenge");

    // Enable Test Mode -> BuzzerRun forces team-to-box mapping before Start Quiz is enabled
    await enableTestMode(operatorPage);
    await expect(
      operatorPage.getByText(
        "Map teams to button boxes below (or use Auto-Assign 1:1) before starting Buzzer mode."
      )
    ).toBeVisible();
    await expect(operatorPage.getByRole("button", { name: "Start Quiz" })).toBeDisabled();
    await expect(operatorPage.locator("#box-card-1").getByRole("combobox")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Auto-Assign 1:1" }).first().click();
    await expect(
      operatorPage.getByText(
        "Map teams to button boxes below (or use Auto-Assign 1:1) before starting Buzzer mode."
      )
    ).toHaveCount(0);
    await expect(operatorPage.getByRole("button", { name: "Start Quiz" })).toBeEnabled();

    // Start Quiz -> InfoSlide (Slide 1 / 4)
    await operatorPage.getByRole("button", { name: "Start Quiz" }).click();
    await expect(operatorPage.getByText("Info Slide")).toBeVisible();
    await expect(operatorPage.getByText("Slide 1 / 4")).toBeVisible();
    await expect(
      projectorPage.getByRole("heading", { name: "Welcome to Quiz Night!" })
    ).toBeVisible();
    await expect(projectorPage.getByText(/Get your buzzers ready!/)).toBeVisible();

    // Advance to Slide 2 (Question) -> ShowQuestion -> Open Input
    await operatorPage.getByRole("button", { name: "Next Slide" }).click();
    await expect(operatorPage.getByText("Question Shown")).toBeVisible();
    await expect(operatorPage.getByText("Slide 2 / 4")).toBeVisible();
    await expect(
      projectorPage.getByRole("heading", {
        name: "Which planet in our solar system is known as the Red Planet?",
      })
    ).toBeVisible();

    await operatorPage.getByRole("button", { name: "Open Input" }).click();
    await expect(operatorPage.getByText("Input Open")).toBeVisible();

    // Box #1 (Синие Тигры) buzzes in -> Incorrect -> locks out Box #1 -> Reopen Input
    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Buzzed In!")).toBeVisible();
    await expect(operatorPage.getByText("Синие Тигры").first()).toBeVisible();
    await expect(projectorPage.getByText("Buzzed In!")).toBeVisible();
    await expect(projectorPage.getByText("Синие Тигры")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Incorrect", exact: true }).click();
    const reopenBtn = operatorPage.getByRole("button", { name: "Reopen Input" });
    await expect(reopenBtn).toBeVisible();
    await reopenBtn.click();
    await expect(operatorPage.getByText("Input Open")).toBeVisible();

    // Locked-out Box #1 press is ignored during Reopen Input
    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Buzzed In!")).toHaveCount(0);
    await expect(operatorPage.getByText("Input Open")).toBeVisible();

    // Box #2 (Фиолетовые Лисы) buzzes in -> Correct -> auto-reveals answer + awards 100 pts
    await operatorPage.locator("#box-card-2").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Buzzed In!")).toBeVisible();
    await expect(projectorPage.getByText("Фиолетовые Лисы")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Correct", exact: true }).click();
    await expect(operatorPage.getByText("Answer Revealed")).toBeVisible();
    await expect(projectorPage.getByText("Correct!")).toBeVisible();
    await expect(projectorPage.getByText("Mars", { exact: true })).toBeVisible();
    await expect(
      projectorPage.getByText(
        "Iron oxide dust on the Martian surface gives Mars its distinctive reddish color."
      )
    ).toBeVisible();

    // Project Leaderboard overlay toggle
    await operatorPage.getByRole("button", { name: "Project Leaderboard" }).click();
    await expect(operatorPage.getByRole("button", { name: "Hide Leaderboard" })).toBeVisible();
    const leaderboardOverlay = projectorPage
      .locator("div.z-30")
      .filter({ has: projectorPage.getByRole("heading", { name: /Leaderboard/i }) });
    await expect(leaderboardOverlay).toBeVisible();
    await expect(leaderboardOverlay.getByText("Фиолетовые Лисы")).toBeVisible();
    await expect(leaderboardOverlay.getByText("100 pts", { exact: true })).toBeVisible();

    await operatorPage.getByRole("button", { name: "Hide Leaderboard" }).click();
    await expect(projectorPage.getByRole("heading", { name: /Leaderboard/i })).toHaveCount(0);

    // StageLeaderboardModal opens from Standings button
    await operatorPage.getByRole("button", { name: "Standings" }).click();
    const standingsDialog = operatorPage.getByRole("dialog", {
      name: /Stage Results & Tournament Standings/,
    });
    await expect(standingsDialog).toBeVisible();
    await expect(standingsDialog.getByText("Фиолетовые Лисы")).toBeVisible();
    await standingsDialog.getByRole("button", { name: "Close" }).first().click();
  });

  test("supports Choice single-correct, multi-select toggle & Lock & Reveal, allowSingleCorrectWin, hideOptionsUntilInputOpen, and Final Podium", async ({
    context,
  }) => {
    const operatorPage = await context.newPage();
    const projectorPage = await context.newPage();

    await operatorPage.goto("/");
    await projectorPage.goto("/?view=projector");

    await enableTestMode(operatorPage);
    await selectMode(operatorPage, /^Quiz/);

    // Select Choice demo -> uses standard TeamTurnBanner (Now Playing), not Score Target Team
    await operatorPage.getByLabel("Quiz Program").selectOption("builtin-quiz-choice-demo");
    await expect(operatorPage.getByText("Choose Option (A–F)", { exact: true })).toBeVisible();
    await expect(operatorPage.getByText("Score Target Team")).toHaveCount(0);
    await expect(operatorPage.getByText("Now Playing")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Manage Quiz Programs" }).click();
    const managerDialog = operatorPage.getByRole("dialog", { name: /Quiz Program Manager/ });
    await expect(managerDialog).toBeVisible();

    await managerDialog.getByLabel("Programs").selectOption("builtin-quiz-choice-demo");
    const hideSwitch = managerDialog.getByRole("switch", {
      name: "Hide options until Open Input",
    });
    await hideSwitch.click();
    await expect(hideSwitch).toHaveAttribute("aria-checked", "true");
    await managerDialog.getByRole("button", { name: "Save Program" }).click();
    await expect(managerDialog.getByText("Quiz program saved.")).toBeVisible();
    await managerDialog.getByRole("button", { name: "Close" }).first().click();

    // Start Quiz -> InfoSlide -> Question 1 (ShowQuestion)
    await operatorPage.getByRole("button", { name: "Start Quiz" }).click();
    await expect(
      projectorPage.getByRole("heading", { name: "Multiple Choice Round" })
    ).toBeVisible();

    await operatorPage.getByRole("button", { name: "Next Slide" }).click();
    await expect(operatorPage.getByText("Question Shown")).toBeVisible();

    // hideOptionsUntilInputOpen keeps options hidden on Projector until Open Input
    await expect(projectorPage.getByText("Options hidden until Input Open")).toBeVisible();
    await expect(projectorPage.getByText("Pacific Ocean")).toHaveCount(0);

    await operatorPage.getByRole("button", { name: "Open Input" }).click();
    await expect(projectorPage.getByText("Options hidden until Input Open")).toHaveCount(0);
    await expect(projectorPage.getByText("Pacific Ocean")).toBeVisible();

    // Single-correct lock-in via Box #2 (Option B: Pacific Ocean)
    await operatorPage.locator("#box-card-2").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Locked In", { exact: true })).toBeVisible();
    await operatorPage.getByRole("button", { name: "Reveal Answer" }).click();
    await expect(operatorPage.getByText("Answer Revealed")).toBeVisible();
    await expect(projectorPage.getByText("Correct!")).toBeVisible();
    await expect(
      projectorPage.getByText("The Pacific Ocean covers more than 30% of Earth's surface.")
    ).toBeVisible();

    // Question 2: Multi-Select (exact match: 2 and 7 -> Box #1 and Box #3)
    await operatorPage.getByRole("button", { name: "Next Slide" }).click();
    await operatorPage.getByRole("button", { name: "Open Input" }).click();
    await expect(operatorPage.getByText("Multi-Select (Exact Match)")).toBeVisible();
    await expect(operatorPage.getByRole("button", { name: "Lock & Reveal" })).toBeVisible();

    // Toggle Box #1 ON, Box #2 ON then OFF, Box #3 ON (must stay Input Open)
    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await operatorPage.locator("#box-card-2").getByRole("button", { name: "Click" }).click();
    await operatorPage.locator("#box-card-2").getByRole("button", { name: "Click" }).click();
    await operatorPage.locator("#box-card-3").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Input Open")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Lock & Reveal" }).click();
    await expect(operatorPage.getByText("Answer Revealed")).toBeVisible();
    await expect(projectorPage.getByText("Correct!")).toBeVisible();

    // Question 3: allowSingleCorrectWin (any single correct pick locks in)
    await operatorPage.getByRole("button", { name: "Next Slide" }).click();
    await expect(operatorPage.getByText("Any Correct Wins")).toBeVisible();
    await operatorPage.getByRole("button", { name: "Open Input" }).click();

    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Locked In", { exact: true })).toBeVisible();
    await operatorPage.getByRole("button", { name: "Reveal Answer" }).click();
    await expect(projectorPage.getByText("Correct!")).toBeVisible();

    // Finish Quiz -> End-of-Quiz Podium on Projector (100 + 150 + 100 = 350 pts)
    await operatorPage.getByRole("button", { name: "Finish Quiz" }).click();
    await expect(operatorPage.getByText("Finished", { exact: true })).toBeVisible();
    await expect(projectorPage.getByRole("heading", { name: "Final Podium" })).toBeVisible();
    await expect(projectorPage.getByText("Quiz Complete — Official Standings")).toBeVisible();
    await expect(projectorPage.getByText("350 pts", { exact: true })).toBeVisible();
  });

  test("handles countdown TimeUp at 0s, +5s Reopen Input recovery, and MasterPause", async ({
    context,
  }) => {
    const operatorPage = await context.newPage();
    const projectorPage = await context.newPage();

    await operatorPage.goto("/");
    await projectorPage.goto("/?view=projector");

    await enableTestMode(operatorPage);
    await selectMode(operatorPage, /^Quiz/);
    await operatorPage.getByRole("button", { name: "Auto-Assign 1:1" }).first().click();

    // Configure Slide 2 timer to 1 second in QuizProgramManagerModal
    await operatorPage.getByRole("button", { name: "Manage Quiz Programs" }).click();
    const managerDialog = operatorPage.getByRole("dialog", { name: /Quiz Program Manager/ });
    await expect(managerDialog).toBeVisible();

    await managerDialog.getByRole("tab", { name: /Slides/ }).click();
    await managerDialog.getByRole("button", { name: /Which planet in our solar system/ }).click();
    const decrementTimerBtn = managerDialog.getByRole("button", { name: "Timer (sec) -" });
    await decrementTimerBtn.click(); // 15 -> 10
    await decrementTimerBtn.click(); // 10 -> 5
    await decrementTimerBtn.click(); // 5 -> 1
    await expect(decrementTimerBtn).toBeDisabled();
    await managerDialog.getByRole("button", { name: "Save Program" }).click();
    await expect(managerDialog.getByText("Quiz program saved.")).toBeVisible();
    await managerDialog.getByRole("button", { name: "Close" }).first().click();

    await operatorPage.getByRole("button", { name: "Start Quiz" }).click();
    await operatorPage.getByRole("button", { name: "Next Slide" }).click();
    await operatorPage.getByRole("button", { name: "Open Input" }).click();

    // Wait for natural 1s countdown expiration -> TimeUp at 0:00 (no auto-reveal)
    await expect(operatorPage.getByText("Time Up").first()).toBeVisible({ timeout: 5_000 });
    await expect(operatorPage.getByText("0:00")).toBeVisible();
    await expect(projectorPage.getByText("Time Up")).toBeVisible();

    // Buzzing during TimeUp is ignored
    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Buzzed In!")).toHaveCount(0);

    // +5s & Reopen Input recovery from QuizTimerPanel
    await operatorPage.getByRole("button", { name: "Reopen Input" }).click();
    await expect(operatorPage.getByText("Input Open")).toBeVisible();
    await expect(operatorPage.getByText("0:05")).toBeVisible();

    // MasterPause freezes session on both operator and projector
    await operatorPage.getByRole("button", { name: "Pause Game" }).click();
    await expect(projectorPage.getByRole("heading", { name: "GAME PAUSED" })).toBeVisible();
    await operatorPage.getByRole("button", { name: "Resume Game" }).click();
    await expect(projectorPage.getByRole("heading", { name: "GAME PAUSED" })).toHaveCount(0);

    // Buzzing works after recovery + resume
    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await expect(operatorPage.getByText("Buzzed In!")).toBeVisible();
  });

  test("exports and re-imports a .qhquiz archive in browser mode", async ({
    page,
  }, testInfo) => {
    await page.goto("/");
    await selectMode(page, /^Quiz/);

    await page.getByRole("button", { name: "Manage Quiz Programs" }).click();
    const managerDialog = page.getByRole("dialog", { name: /Quiz Program Manager/ });
    await expect(managerDialog).toBeVisible();

    // Create a custom program with 1 question slide
    await managerDialog.getByRole("button", { name: "New Program" }).click();
    await managerDialog.getByPlaceholder("Enter quiz title...").fill("E2E Exported Pack");
    await managerDialog.getByRole("tab", { name: /Slides/ }).click();
    await managerDialog.getByRole("button", { name: "Add Question" }).click();
    await managerDialog.getByPlaceholder("Enter the question text...").fill("Exported Question 1");
    await managerDialog.getByRole("button", { name: "Save Program" }).click();
    await expect(managerDialog.getByText("Quiz program saved.")).toBeVisible();

    // Export .qhquiz bundle
    const downloadPromise = page.waitForEvent("download");
    await managerDialog.getByRole("button", { name: "Export .qhquiz" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("e2e-exported-pack.qhquiz");
    const bundlePath = testInfo.outputPath("e2e-exported-pack.qhquiz");
    await download.saveAs(bundlePath);
    await expect(managerDialog.getByText("Quiz pack exported successfully.")).toBeVisible();

    // Delete the custom program via ConfirmDialog
    await managerDialog.getByRole("button", { name: "Delete Program" }).click();
    const confirmDialog = page.getByRole("dialog", { name: "Delete Program" });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: "Delete Program" }).click();
    await expect(managerDialog.getByText("Quiz program deleted.")).toBeVisible();

    // Re-import .qhquiz bundle and verify program & slide restore
    const fileChooserPromise = page.waitForEvent("filechooser");
    await managerDialog.getByRole("button", { name: "Import .qhquiz" }).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(bundlePath);

    await expect(managerDialog.getByText("Quiz pack imported successfully.")).toBeVisible();
    await expect(
      managerDialog.getByLabel("Programs").locator("option", { hasText: "E2E Exported Pack" })
    ).toHaveCount(1);
    await managerDialog.getByRole("tab", { name: /Slides/ }).click();
    await expect(
      managerDialog.getByRole("button", { name: /Exported Question 1/ })
    ).toBeVisible();
    await expect(
      managerDialog.getByPlaceholder("Enter the question text...")
    ).toHaveValue("Exported Question 1");
  });

  test("supports disabling pointsEnabled and timerEnabled at program level through completion", async ({
    context,
  }) => {
    const operatorPage = await context.newPage();
    const projectorPage = await context.newPage();

    await operatorPage.goto("/");
    await projectorPage.goto("/?view=projector");

    await selectMode(operatorPage, /^Quiz/);

    // Open fullscreen Quiz Program Manager and create a new program
    await operatorPage.getByRole("button", { name: "Manage Quiz Programs" }).click();
    const managerDialog = operatorPage.getByRole("dialog", { name: /Quiz Program Manager/ });
    await expect(managerDialog).toBeVisible();

    await managerDialog.getByRole("button", { name: "New Program" }).click();

    // New Program starts with pointsEnabled=true, timerEnabled=false
    const pointsSwitch = managerDialog.getByRole("switch", {
      name: "Enable points & scoring",
    });
    const timerSwitch = managerDialog.getByRole("switch", {
      name: "Enable countdown timer",
    });
    await expect(pointsSwitch).toHaveAttribute("aria-checked", "true");
    await expect(timerSwitch).toHaveAttribute("aria-checked", "false");

    // Toggle pointsEnabled OFF and confirm scoring/timer settings are hidden
    await pointsSwitch.click();
    await expect(pointsSwitch).toHaveAttribute("aria-checked", "false");
    await expect(managerDialog.getByText("Scoring Mode")).toHaveCount(0);
    await expect(managerDialog.getByText("Default Points")).toHaveCount(0);
    await expect(managerDialog.getByText("Wrong-Answer Penalty")).toHaveCount(0);
    await expect(managerDialog.getByText("Default Timer (sec)")).toHaveCount(0);

    // Add Question slide and verify slide-level points/timer inputs are replaced by disabled hints
    await managerDialog.getByRole("tab", { name: /Slides/ }).click();
    await managerDialog.getByRole("button", { name: "Add Question" }).click();
    await managerDialog
      .getByPlaceholder("Enter the question text...")
      .fill("Untimed No-Points Q1");

    await expect(managerDialog.getByText("Points", { exact: true })).toHaveCount(0);
    await expect(managerDialog.getByText("Wrong-Answer Penalty")).toHaveCount(0);
    await expect(managerDialog.getByText("Enable Slide Timer")).toHaveCount(0);
    await expect(managerDialog.getByText("Timer (sec)")).toHaveCount(0);
    await expect(managerDialog.getByText("Points are disabled for this program.")).toBeVisible();
    await expect(managerDialog.getByText("Timer is disabled for this program.")).toBeVisible();

    await managerDialog.getByRole("button", { name: "Save Program" }).click();
    await expect(managerDialog.getByText("Quiz program saved.")).toBeVisible();
    await managerDialog.getByRole("button", { name: "Close" }).first().click();
    await expect(managerDialog).toBeHidden();

    // Operator hides Project Leaderboard, Standings, and Countdown controls
    await expect(operatorPage.getByRole("button", { name: "Project Leaderboard" })).toHaveCount(0);
    await expect(operatorPage.getByRole("button", { name: "Standings" })).toHaveCount(0);
    await expect(operatorPage.getByText("Countdown")).toHaveCount(0);

    // Run slide: Start Quiz -> Open Input -> host buzz -> Correct -> Answer Revealed -> Finish Quiz
    await operatorPage.getByRole("button", { name: "Start Quiz" }).click();
    await expect(operatorPage.getByText("Question Shown")).toBeVisible();
    await expect(
      projectorPage.getByRole("heading", { name: "Untimed No-Points Q1" })
    ).toBeVisible();

    await operatorPage.getByRole("button", { name: "Open Input" }).click();
    await expect(operatorPage.getByText("Input Open")).toBeVisible();
    await expect(operatorPage.getByText("Countdown")).toHaveCount(0);

    await operatorPage.getByRole("button", { name: /Синие Тигры/ }).click();
    await expect(operatorPage.getByText("Buzzed In!")).toBeVisible();
    await operatorPage.getByRole("button", { name: "Correct", exact: true }).click();
    await expect(operatorPage.getByText("Answer Revealed")).toBeVisible();
    await expect(projectorPage.getByText("Correct!")).toBeVisible();
    await expect(projectorPage.getByText(/\b\d+\s+pts\b/)).toHaveCount(0);

    await operatorPage.getByRole("button", { name: "Finish Quiz" }).click();
    await expect(operatorPage.getByText("Finished", { exact: true })).toBeVisible();
    await expect(projectorPage.getByRole("heading", { name: "Quiz complete!" })).toBeVisible();
    await expect(projectorPage.getByText("Thanks for playing")).toBeVisible();
    await expect(projectorPage.getByRole("heading", { name: "Final Podium" })).toHaveCount(0);
  });

  test("supports fullscreen manager without X close button, live 4:3 editor preview, slide layouts, and local presentation/slide backgrounds", async ({
    page,
  }, testInfo) => {
    const pngBuffer = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64"
    );

    await page.goto("/");
    await selectMode(page, /^Quiz/);

    await page.getByRole("button", { name: "Manage Quiz Programs" }).click();
    const managerDialog = page.getByRole("dialog", { name: /Quiz Program Manager/ });
    await expect(managerDialog).toBeVisible();

    // Fullscreen modal removes the top-right X close button (only footer Close remains)
    await expect(managerDialog.getByRole("button", { name: "Close" })).toHaveCount(1);

    await managerDialog.getByRole("button", { name: "New Program" }).click();
    await managerDialog.getByPlaceholder("Enter quiz title...").fill("Background & Preview Pack");

    // Local-only media policy: HTTPS URL input/button is removed
    await expect(managerDialog.getByText("Attach HTTPS URL")).toHaveCount(0);

    // Attach Default Presentation Background via local file upload
    const defaultBgSection = managerDialog.locator("div.rounded-xl").filter({
      has: page.getByText("Default Presentation Background", { exact: true }),
    });
    await defaultBgSection.locator('input[type="file"]').setInputFiles({
      name: "default-bg.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(defaultBgSection.getByText("default-bg.png")).toBeVisible();

    // Switch to Slides tab and add a Question slide
    await managerDialog.getByRole("tab", { name: /Slides/ }).click();
    await managerDialog.getByRole("button", { name: "Add Question" }).click();
    await expect(
      managerDialog.getByText("Using default presentation background")
    ).toBeVisible();
    await expect(managerDialog.getByText("Attach HTTPS URL")).toHaveCount(0);

    // Override with per-slide local background image
    const slideBgSection = managerDialog.locator("div.rounded-xl").filter({
      has: page.getByText("Slide Background Image", { exact: true }),
    });
    await slideBgSection.locator('input[type="file"]').setInputFiles({
      name: "slide-bg.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(slideBgSection.getByText("slide-bg.png")).toBeVisible();
    await expect(
      managerDialog.getByText("Using default presentation background")
    ).toHaveCount(0);

    // Select a universal slide layout preset in SlideEditorForm
    const splitLeftLayoutBtn = managerDialog.getByRole("button", {
      name: "Question Left · Options Right",
    });
    await splitLeftLayoutBtn.click();
    await expect(splitLeftLayoutBtn).toHaveAttribute("aria-pressed", "true");

    // Filter SlideFontPicker by category and select a custom slide font preset
    await managerDialog.getByRole("button", { name: "Handwritten" }).click();
    await expect(managerDialog.getByRole("button", { name: "Caveat" })).toBeVisible();
    await expect(managerDialog.getByRole("button", { name: "Game Show" })).toHaveCount(0);

    await managerDialog.getByRole("button", { name: "Display" }).click();
    const pixelFontBtn = managerDialog.getByRole("button", {
      name: "Press Start 2P",
    });
    await pixelFontBtn.click();
    await expect(pixelFontBtn).toHaveAttribute("aria-pressed", "true");

    // Edit prompt and verify live 4:3 preview across desktop (3-pane >= xl) vs ipad (< xl toggle)
    const promptInput = managerDialog.getByPlaceholder("Enter the question text...");
    await promptInput.fill("Live Preview Updated Prompt");

    if (testInfo.project.name === "desktop") {
      await expect(managerDialog.getByText("Live Slide Preview")).toBeVisible();
      await expect(promptInput).toBeVisible();
    } else {
      await expect(managerDialog.getByText("Live Slide Preview")).toBeHidden();
      await managerDialog.getByRole("button", { name: "In-Game Preview" }).click();
    }

    const previewStage = managerDialog
      .locator('[data-testid="quiz-preview-stage"]')
      .filter({ visible: true });
    await expect(previewStage).toBeVisible();
    const box = await previewStage.boundingBox();
    expect(box).not.toBeNull();
    if (!box) {
      throw new Error("Expected quiz-preview-stage boundingBox to be non-null");
    }
    expect(Math.abs(box.width / box.height - 4 / 3)).toBeLessThan(0.05);
    await expect(previewStage.locator('[data-slide-layout="split_left"]')).toBeVisible();
    await expect(previewStage.locator('[data-slide-font="press_start_2p"]')).toBeVisible();
    await expect(
      previewStage.getByRole("heading", { name: "Live Preview Updated Prompt" })
    ).toBeVisible();

    if (testInfo.project.name !== "desktop") {
      await managerDialog.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(promptInput).toBeVisible();
    }

    await managerDialog.getByRole("button", { name: "Save Program" }).click();
    await expect(managerDialog.getByText("Quiz program saved.")).toBeVisible();

    // Escape closes saved fullscreen manager cleanly
    await page.keyboard.press("Escape");
    await expect(managerDialog).toBeHidden();
  });
});
