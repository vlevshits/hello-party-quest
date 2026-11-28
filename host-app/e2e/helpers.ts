import { expect, type Page } from "@playwright/test";

export async function enableTestMode(page: Page): Promise<void> {
  const testModeBtn = page.getByRole("button", { name: "Test Mode" });
  await expect(testModeBtn).toBeVisible();
  if ((await testModeBtn.getAttribute("aria-pressed")) !== "true") {
    await testModeBtn.click();
  }
  await expect(testModeBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[id^="box-card-"]')).toHaveCount(4);
}

export async function selectMode(page: Page, modeNamePattern: RegExp): Promise<void> {
  const expandBtn = page.getByRole("button", { name: "Expand Modes" });
  if (await expandBtn.isVisible()) {
    await expandBtn.click();
  }
  const modeCard = page.getByRole("button", { name: modeNamePattern });
  await expect(modeCard).toBeVisible();
  await modeCard.click();
  await expect(modeCard).toHaveAttribute("aria-pressed", "true");
}
