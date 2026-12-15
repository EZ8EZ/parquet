import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// Lock Lab (D220; was Numbers, D166, D167; public D188-D230, behind the password again since D231).
test.describe("Lock Lab", () => {
  test("the scatter, a player card behind every dot, search and leaders; the full board one tap away", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/numbers");
    await expect(page.getByRole("heading", { level: 1, name: "Lock Lab" })).toBeVisible();
    await expect(page.locator("main").getByText("Beta", { exact: true })).toHaveCount(1);
    // D220: Weeks Ahead is gone, and so are the tabs
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByText("Weeks Ahead")).toHaveCount(0);
    await expect(page.locator("[data-lab-scatter]")).toBeVisible();
    // a player is open from the start: the top riser, with the sentence that says where lock-in puts him
    const card = page.locator("[data-lab-card]");
    await expect(card).toHaveCount(1);
    await expect(card.locator("[data-lab-verdict]")).toContainText(/places higher/);
    // every stat has a leaders board of five
    const boards = page.locator("[data-lab-board]");
    await expect(boards).toHaveCount(6);
    for (const b of await boards.all()) await expect(b.getByRole("button")).toHaveCount(5);
    // a leader opens his card
    const second = page.locator('[data-lab-board="ceiling"]').getByRole("button").first();
    const name = (await second.locator("span.flex-1").innerText()).trim();
    await second.click();
    await expect(card).toContainText(name);
    // search finds a player and opens him
    await page.locator("[data-lab-search]").fill(name.slice(0, 4));
    await page.getByRole("list", { name: "Matching players" }).getByRole("button").first().click();
    await expect(page.locator("[data-lab-search]")).toHaveValue("");
    // the full board keeps its tiers, sorts and filters
    await page.locator("[data-lab-full]").click();
    await expect(page).toHaveURL(/all=1/);
    const value = page.locator('[data-numbers-tool="value"]');
    await expect(value.locator("[data-player-row]")).toHaveCount(100);
    await expect(value.locator('[data-tier-head="1"]')).toContainText("Tier 1");
    await value.getByRole("link", { name: "C", exact: true }).click();
    await expect(page).toHaveURL(/pos=C/);
    await expect(page.locator('[data-numbers-tool="value"] [data-player-row]').first()).toContainText(/C/);
    await page.getByRole("link", { name: "Lock Lab" }).first().click();
    await expect(page.locator("[data-lab-scatter]")).toBeVisible();
    expectNoConsoleErrors(guard);
  });

  test("no automated accessibility violations, on the lab and the full board", async ({ page }) => {
    await primeLens(page);
    for (const path of ["/numbers", "/numbers?all=1"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Lock Lab" })).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    }
  });
});
