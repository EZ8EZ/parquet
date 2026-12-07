import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// Numbers (D166, D167; public, D188): two tools, each opening with the decision it serves.
test.describe("Numbers", () => {
  test("Lock Value sorts, filters and draws tiers; Weeks Ahead marks your team", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/numbers");
    await expect(page.getByRole("heading", { level: 1, name: "Numbers" })).toBeVisible();
    // D197: a new product, labelled Beta, with a short intro naming both tools
    await expect(page.locator("main").getByText("Beta", { exact: true })).toHaveCount(1);
    const intro = page.locator("[data-numbers-intro]");
    await expect(intro).toContainText("Lock Value");
    await expect(intro).toContainText("Weeks Ahead");
    const value = page.locator('[data-numbers-tool="value"]');
    // D178, design principle 6: what the tool is for and how to read the tiers sit one tap away, not above the board
    await expect(value).not.toContainText("Use it for:");
    await expect(value.getByText("How these are figured")).toBeVisible();
    await expect(value.getByText(/a cliff \(▼/)).toBeHidden();
    await value.getByText("How these are figured").click();
    await expect(value.getByText(/a cliff \(▼/)).toBeVisible();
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
