import { expect, test } from "@playwright/test";
import { enableTestMode } from "./helpers";

test.describe("Shell, Test Mode, Theme & Localization", () => {
  test("loads cleanly with zero console or page errors", async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "HELLO PARTY QUEST" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Interactive Devices" })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("enables Test Mode and populates 4 mock button boxes", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Awaiting Device Connections")).toBeVisible();

    await enableTestMode(page);

    for (const id of [1, 2, 3, 4]) {
      const card = page.locator(`#box-card-${id}`);
      await expect(card).toBeVisible();
      await expect(card.getByRole("button", { name: "Click" })).toBeVisible();
    }
  });

  test("toggles Light/Dark theme and persists across reload", async ({ page }) => {
    await page.goto("/");

    const html = page.locator("html");
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(html).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: "Switch to Light Theme" }).click();
    await expect(html).not.toHaveClass(/\bdark\b/);
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to Dark Theme" })).toBeVisible();

    await page.reload();
    await expect(html).not.toHaveClass(/\bdark\b/);
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to Dark Theme" })).toBeVisible();

    await page.getByRole("button", { name: "Switch to Dark Theme" }).click();
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(html).toHaveAttribute("data-theme", "dark");
  });

  test("toggles EN/RU language and updates UI copy", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Interactive Devices" })).toBeVisible();
    await page.getByRole("button", { name: "Switch Language" }).click();

    await expect(page.getByRole("heading", { name: "Интерактивные устройства" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Выбор режима" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Тестовый режим" })).toBeVisible();

    await page.getByRole("button", { name: "Сменить язык" }).click();
    await expect(page.getByRole("heading", { name: "Interactive Devices" })).toBeVisible();
  });
});
