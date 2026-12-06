import { expect, test } from "@playwright/test";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// D182: the public week-by-week true max PF record. Pins structure only, never figures.
test("/max-pf opens a season and week, and the week picker moves the table", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/max-pf?season=2023&week=5");
  await expect(page.getByRole("heading", { name: "Week 5" })).toBeVisible();
  await expect(page.locator("[data-maxpf-week] tbody tr")).toHaveCount(14);
  const weeks = page.getByRole("navigation", { name: "2023-24 regular-season weeks" });
  await expect(weeks.getByRole("link", { name: "5", exact: true })).toHaveAttribute("aria-current", "true");
  await weeks.getByRole("link", { name: "6", exact: true }).click();
  await expect(page).toHaveURL(/season=2023&week=6/);
  await expect(page.getByRole("heading", { name: "Week 6" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Seasons" }).getByRole("link", { name: "2022-23" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2023-24 regular season" })).toBeVisible();
  // no horizontal scroll at 390px
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expectNoConsoleErrors(guard);
});
