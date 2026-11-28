import { expect, test } from "@playwright/test";
import { enableTestMode, selectMode } from "./helpers";

test.describe("Operator ↔ Projector Synchronization", () => {
  test("mirrors theme, language, mode, test boxes, and round state across tabs", async ({
    context,
  }) => {
    const operatorPage = await context.newPage();
    const projectorPage = await context.newPage();

    await operatorPage.goto("/");
    await projectorPage.goto("/?view=projector");

    await expect(operatorPage.getByRole("heading", { name: "HELLO PARTY QUEST" })).toBeVisible();
    await expect(projectorPage.getByRole("heading", { name: "QUEST SPECTATOR" })).toBeVisible();
    await expect(projectorPage.getByText("Awaiting Device Connections")).toBeVisible();

    // Enable Test Mode in operator -> projector renders 4 mock buttons
    await enableTestMode(operatorPage);
    await expect(projectorPage.getByText("Button #1")).toBeVisible();
    await expect(projectorPage.getByText("Button #4")).toBeVisible();

    // Toggle theme Light -> Dark in operator -> projector mirrors theme without race revert
    await operatorPage.getByRole("button", { name: "Switch to Light Theme" }).click();
    await expect(projectorPage.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(projectorPage.locator("html")).toHaveAttribute("data-theme", "light");

    await operatorPage.getByRole("button", { name: "Switch to Dark Theme" }).click();
    await expect(projectorPage.locator("html")).toHaveClass(/\bdark\b/);
    await expect(projectorPage.locator("html")).toHaveAttribute("data-theme", "dark");

    // Toggle language EN -> RU -> EN -> projector mirrors language
    await operatorPage.getByRole("button", { name: "Switch Language" }).click();
    await expect(projectorPage.getByRole("heading", { name: "ЭКРАН КВЕСТА" })).toBeVisible();
    await expect(projectorPage.getByText("Прямая эмуляция")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Сменить язык" }).click();
    await expect(projectorPage.getByRole("heading", { name: "QUEST SPECTATOR" })).toBeVisible();

    // Switch mode to Buzzer Duel, assign teams, start round, and buzz Box #1
    await selectMode(operatorPage, /^Buzzer Duel/);
    await expect(projectorPage.getByText("Buzzer Duel")).toBeVisible();
    await expect(projectorPage.getByText("Awaiting round start...")).toBeVisible();

    await operatorPage.getByRole("button", { name: "Auto-Assign 1:1" }).click();
    await operatorPage.getByRole("button", { name: "Start Game" }).click();
    await expect(projectorPage.getByText("Active", { exact: true })).toBeVisible();

    await operatorPage.locator("#box-card-1").getByRole("button", { name: "Click" }).click();
    await expect(projectorPage.getByText("Winner", { exact: true })).toBeVisible();
    await expect(projectorPage.getByRole("heading", { name: "Синие Тигры" })).toBeVisible();
  });
});
