import { expect, test } from "@playwright/test";
import { enableTestMode, selectMode } from "./helpers";

test.describe("Teams & Box Assignments", () => {
  test("manages scoring mode, adds team, and runs Auto-Assign 1:1 in DedicatedPerTeam mode", async ({
    page,
  }) => {
    await page.goto("/");
    await enableTestMode(page);

    // Open Team Manager modal from sidebar
    await page.getByRole("button", { name: "Team Roster & Templates" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Switch scoring mode to Grand Prix Tiers
    const grandPrixBtn = dialog.getByRole("button", { name: "Grand Prix (100/60/30/10)" });
    await grandPrixBtn.click();
    await expect(grandPrixBtn).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByText("1st: +100 | 2nd: +60 | 3rd: +30 | 4th+: +10 pts")).toBeVisible();

    // Add a custom team
    await dialog.getByPlaceholder("Team Name").fill("E2E Alpha");
    await dialog.getByRole("button", { name: "Add Team" }).click();
    await expect(dialog.getByText("E2E Alpha")).toBeVisible();
    await expect(dialog.getByRole("tab", { name: /Match Session Roster \(5\)/ })).toBeVisible();

    // Close modal
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();

    // Switch to Buzzer Duel (FirstWin -> DedicatedPerTeam)
    await selectMode(page, /^Buzzer Duel/);
    await expect(page.getByText("Assigned: 0 / 4")).toBeVisible();

    // Run Auto-Assign 1:1
    await page.getByRole("button", { name: "Auto-Assign 1:1" }).click();
    await expect(page.getByText("Assigned: 4 / 4")).toBeVisible();

    const expectedTeams = [
      "Синие Тигры",
      "Фиолетовые Лисы",
      "Изумрудные Драконы",
      "Золотые Соколы",
    ];

    for (const [index, teamName] of expectedTeams.entries()) {
      const boxCard = page.locator(`#box-card-${index + 1}`);
      const teamSelect = boxCard.getByRole("combobox", { name: "Unassigned" });
      await expect(teamSelect).toBeVisible();
      const selectedLabel = await teamSelect.evaluate(
        (el) => (el as HTMLSelectElement).selectedOptions[0]?.text ?? ""
      );
      expect(selectedLabel).toBe(teamName);
      // Newly added custom team is also selectable in the card dropdown
      await expect(teamSelect.locator("option", { hasText: "E2E Alpha" })).toHaveCount(1);
    }
  });
});
