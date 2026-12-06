import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// The weekly report card (D181): your letter first, then every roster ranked that week.
test.describe("Report card", () => {
  test("leads with your letter, ranks every roster, and passes axe", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/report-card");
    await expect(page.getByRole("heading", { level: 1, name: "Report card" })).toBeVisible();
    await expect(page.getByTestId("hero-letter")).toHaveText(/^[ABCDF]$/);
    // the sample league has fourteen rosters, like the real one
    const rows = page.getByTestId("report-table").locator(":scope > li");
    await expect(rows).toHaveCount(14);
    await expect(rows.filter({ hasText: "You" })).toHaveCount(1);
    // a roster missing one part shows a dash and says what it was graded on
    await expect(page.getByTestId("report-table")).toContainText("Graded on lock calls only");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expectNoConsoleErrors(guard);
  });

  test("the week picker moves between finished weeks", async ({ page }) => {
    await primeLens(page);
    await page.goto("/report-card");
    await page.getByRole("navigation", { name: "Week" }).getByRole("link", { name: "Week 1" }).click();
    await expect(page).toHaveURL(/week=1/);
    await expect(page.getByRole("heading", { name: "League, week 1" })).toBeVisible();
    await expect(page.getByTestId("report-table").locator(":scope > li")).toHaveCount(14);
  });

  test("an official week grades both parts and marks only its fallback row", async ({ page }) => {
    await primeLens(page);
    // week 3 has no official total: one note above the table, no row chips
    await page.goto("/report-card");
    await expect(page.getByTestId("copy-note")).toContainText("No official total for week 3 alone");
    await expect(page.getByTestId("report-table")).not.toContainText("finished slots only");
    // week 2 has official totals; roster 14 alone falls back
    await page.goto("/report-card?week=2");
    await expect(page.getByTestId("copy-note")).toHaveCount(0);
    await expect(page.getByTestId("report-table").getByText("No official total: finished slots only")).toHaveCount(1);
  });
});
