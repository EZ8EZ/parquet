import { expect, test } from "@playwright/test";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// D182, D185: the public true max PF record, season first. Pins structure only, never figures.
test("/max-pf leads with a ranked season, your roster across seasons and the readiness read", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page, 6);
  await page.goto("/max-pf");
  await expect(page.getByRole("heading", { name: "You across seasons" })).toBeVisible();
  const season = page.locator("[data-maxpf-season]");
  await expect(season.locator("tbody tr")).toHaveCount(14);
  await expect(season.locator('tbody tr[aria-current="true"]')).toHaveAttribute("data-maxpf-roster", "6");
  await expect(season.locator('tbody tr[aria-current="true"]')).toContainText("You");
  await expect(season.locator("tbody tr").first()).toContainText("#1");
  // you across seasons: one tile per season, the season in play marked partial
  const strip = page.getByRole("list", { name: "Your rank by true max, each season" });
  await expect(strip.getByRole("listitem")).toHaveCount(5);
  await expect(strip.getByRole("listitem").last()).toHaveAttribute("data-partial", "true");
  await expect(page.locator("[data-maxpf-readiness]")).toContainText("n = 42");
  // the week grid sits below, closed by default; opening it shows the newest week
  await expect(page.locator("[data-maxpf-week]")).toBeHidden();
  await page.locator("summary", { hasText: "Weeks" }).click();
  await expect(page.locator("[data-maxpf-week]")).toBeVisible();
  await expect(page.locator("[data-maxpf-week] tbody tr")).toHaveCount(14);
  // switching season keeps the season view first
  await page.getByRole("navigation", { name: "Seasons" }).getByRole("link", { name: "2022-23" }).click();
  await expect(page).toHaveURL(/season=2022/);
  await expect(page.getByRole("heading", { name: "2022-23 regular season" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expectNoConsoleErrors(guard);
});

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
