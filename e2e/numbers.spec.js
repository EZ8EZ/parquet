import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// The Numbers beta (D166, D167): two tools, each opening with the decision it serves.
test.describe("Numbers (beta)", () => {
  test("Lock Value sorts, filters and draws tiers; Weeks Ahead marks your team", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/numbers");
    await expect(page.getByRole("heading", { level: 1, name: "Numbers" })).toBeVisible();
    await expect(page.getByText("Beta", { exact: true })).toBeVisible();
    const value = page.locator('[data-numbers-tool="value"]');
    await expect(value).toContainText("Use it for:");
    // D178: how to read the tiers is one tap away, not a paragraph above the board
    await expect(value.getByText("Reading the tiers")).toBeVisible();
    await expect(value.getByText(/a cliff is where swapping/)).toBeHidden();
    await expect(value.locator("[data-player-row]")).toHaveCount(25);
    await expect(value.locator('[data-tier-head="1"]')).toContainText("Tier 1");
    expect(await value.locator("[data-tier-head]").count()).toBeGreaterThan(2);
    await expect(page.getByRole("tab", { name: "Buy / Sell" })).toHaveCount(0);
    await value.getByRole("link", { name: "C", exact: true }).click();
    await expect(page).toHaveURL(/pos=C/);
    await expect(page.locator('[data-numbers-tool="value"] [data-player-row]').first()).toContainText(/C/);
    await page.locator('[data-numbers-tool="value"]').getByRole("link", { name: "Lock edge" }).click();
    await expect(page).toHaveURL(/sort=edge/);

    await page.getByRole("tab", { name: "Weeks Ahead" }).click();
    const weeks = page.locator('[data-numbers-tool="weeks"]');
    await expect(weeks.getByRole("table")).toBeVisible();
    await expect(weeks.locator('[data-team-row="mine"]')).toHaveCount(1);

    expectNoConsoleErrors(guard);
  });

  test("each tool has no automated accessibility violations", async ({ page }) => {
    await primeLens(page);
    for (const tab of ["value", "weeks"]) {
      await page.goto(`/numbers?tab=${tab}`);
      await expect(page.getByRole("heading", { level: 1, name: "Numbers" })).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    }
  });
});
