import { expect, test } from "@playwright/test";
import { enableTestMode, selectMode } from "./helpers";

test.describe("Game Modes (Mock Button Boxes)", () => {
  test("FirstWin (Buzzer Duel): winner detection, lockout of others, and reset", async ({
    page,
  }) => {
    await page.goto("/");
    await enableTestMode(page);
    await selectMode(page, /^Buzzer Duel/);

    await page.getByRole("button", { name: "Start Game" }).click();
    await expect(page.getByText("Waiting for first button press...")).toBeVisible();

    await page.locator("#box-card-1").getByRole("button", { name: "Click" }).click();

    await expect(page.locator("#box-card-1").getByText("Winner", { exact: true })).toBeVisible();
    await expect(page.locator("#box-card-1").getByText("SUCCESS", { exact: true })).toBeVisible();

    // Pressing another box during Checking lockout must not override the winner
    await page.locator("#box-card-2").getByRole("button", { name: "Click" }).click();
    await expect(page.locator("#box-card-2").getByText("Winner", { exact: true })).toHaveCount(0);
    await expect(page.locator("#box-card-1").getByText("Winner", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Reset Round" }).click();
    await expect(page.getByRole("button", { name: "Start Game" })).toBeVisible();
    await expect(page.locator("#box-card-1").getByText("Winner", { exact: true })).toHaveCount(0);
  });

  test("PressAll: completes round when all 4 mock boxes are pressed", async ({ page }) => {
    await page.goto("/");
    await enableTestMode(page);
    await selectMode(page, /^All-Press Challenge/);

    await page.getByRole("button", { name: "Start Game" }).click();
    await expect(page.getByText("Waiting for all buttons to press... (0/4)")).toBeVisible();

    for (const id of [1, 2, 3, 4]) {
      await page.locator(`#box-card-${id}`).getByRole("button", { name: "Click" }).click();
    }

    await expect(page.getByRole("button", { name: "Reset Round" })).toBeVisible();
    await expect(page.getByText("Waiting for all buttons to press...")).toHaveCount(0);
    await page.getByRole("button", { name: "Reset Round" }).click();
    await expect(page.getByRole("button", { name: "Start Game" })).toBeVisible();
  });

  test("WhackMole: spawns active mole and increments score on hit", async ({ page }) => {
    await page.goto("/");
    await enableTestMode(page);
    await selectMode(page, /^Whack-a-Mole/);

    await expect(page.getByText("0 / 10")).toBeVisible();
    await page.getByRole("button", { name: "Start Game" }).click();

    const activeMoleCard = page.locator('[id^="box-card-"].ring-orange-500');
    await expect(activeMoleCard).toBeVisible({ timeout: 10_000 });
    await activeMoleCard.getByRole("button", { name: "Click" }).click();

    await expect(page.getByText("1 / 10")).toBeVisible();
    await page.getByRole("button", { name: "Reset Round" }).click();
  });

  test("GuessPicture: creates custom set and persists in IndexedDB across reload (TD-004)", async ({
    page,
  }) => {
    const customSetName = "E2E Custom Set";

    await page.goto("/");
    await selectMode(page, /^Guess the Picture/);

    await page.getByRole("button", { name: "Manage Categories & Images" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("tab", { name: /Categories & Sets/ }).click();
    await dialog.getByRole("button", { name: "Add Category" }).click();
    await dialog.getByPlaceholder("e.g. Birthday Photos").fill(customSetName);
    await dialog.getByRole("button", { name: "Save Changes" }).click();
    await expect(dialog.getByText(customSetName)).toBeVisible();

    // Wait for the 250ms debounced IndexedDB + localStorage persistence to complete before reloading
    await expect
      .poll(
        async () =>
          page.evaluate(async (targetName) => {
            const lsRaw = localStorage.getItem("quest_hub_guess_picture_sets_v1");
            if (!lsRaw || !lsRaw.includes(targetName)) return false;

            return await new Promise<boolean>((resolve) => {
              const req = indexedDB.open("quest_hub_picture_db");
              req.onerror = () => resolve(false);
              req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains("picture_store")) {
                  db.close();
                  resolve(false);
                  return;
                }
                const tx = db.transaction("picture_store", "readonly");
                const getReq = tx.objectStore("picture_store").get("picture_sets_v1");
                let found = false;
                getReq.onsuccess = () => {
                  const sets = Array.isArray(getReq.result) ? getReq.result : [];
                  found = sets.some((s: { name?: string }) => s.name === targetName);
                };
                tx.oncomplete = () => {
                  db.close();
                  resolve(found);
                };
                tx.onerror = () => {
                  db.close();
                  resolve(false);
                };
              };
            });
          }, customSetName),
        { timeout: 5_000 }
      )
      .toBe(true);

    await page.reload();
    await selectMode(page, /^Guess the Picture/);
    await page.getByRole("button", { name: "Manage Categories & Images" }).click();
    const reloadedDialog = page.getByRole("dialog");
    await expect(reloadedDialog).toBeVisible();
    await reloadedDialog.getByRole("tab", { name: /Categories & Sets/ }).click();
    await expect(reloadedDialog.getByText(customSetName)).toBeVisible();
  });
});
