import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// D183: the public trade tracker. Pins structure and wording, never figures.
test.describe("Trade tracker", () => {
  test("lists trades newest first with banked, value now and coverage, and passes axe", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/trades");
    await expect(page.getByRole("heading", { level: 1, name: "Trade tracker" })).toBeVisible();
    const cards = page.getByTestId("trade-card");
    expect(await cards.count()).toBeGreaterThan(2);
    const first = cards.first();
    await expect(first).toContainText("banked");
    await expect(first).toContainText(/Banked counted for|No finished week since the trade yet/);
    await expect(page.getByTestId("trade-list")).toContainText(/ahead by [\d.]+ banked|Level on banked/);
    await expect(page.getByTestId("trade-list")).toContainText("Value now:");
    // never a verdict
    await expect(page.locator("main")).not.toContainText(/\b(won|winner|loser|fleeced|should)\b/i);
    // no horizontal scroll at 390px
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expectNoConsoleErrors(guard);
  });

  test("filters to my trades and to an earlier season", async ({ page }) => {
    await primeLens(page);
    await page.goto("/trades");
    const all = await page.getByTestId("trade-card").count();
    await page.getByRole("navigation", { name: "Whose trades" }).getByRole("link", { name: "Mine" }).click();
    await expect(page).toHaveURL(/mine=1/);
    const mine = page.getByTestId("trade-card");
    const n = await mine.count();
    expect(n).toBeLessThanOrEqual(all);
    for (let i = 0; i < n; i++) await expect(mine.nth(i)).toContainText("You");
    const seasons = page.getByRole("navigation", { name: "Seasons" }).getByRole("link");
    if ((await seasons.count()) > 1) {
      await seasons.nth(1).click();
      await expect(page).toHaveURL(/season=\d{4}/);
      await expect(page.getByTestId("trades-summary")).toBeVisible();
    }
  });

  test("a trade page shows each side, the week table and the method, and passes axe", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/trades");
    // a counted trade with at least one counted week
    const card = page.getByTestId("trade-card").filter({ hasText: /Banked counted for (all|[1-9])/ }).first();
    await card.click();
    await expect(page).toHaveURL(/\/trades\/[^/?]+$/);
    await expect(page.getByTestId("trade-hero")).toBeVisible();
    await expect(page.getByTestId("trade-lead")).toHaveText(/ahead by [\d.]+ banked|Level on banked/);
    await expect(page.getByRole("heading", { name: /received$/ })).toHaveCount(2);
    await expect(page.getByTestId("week-table")).toBeVisible();
    await page.getByText("How banked is counted").click();
    await expect(page.getByText("Sleeper's own scores for past weeks are not used.", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expectNoConsoleErrors(guard);
  });

  test("an unknown trade id gets the app's not-found page", async ({ page }) => {
    await primeLens(page);
    // asserted on the rendered page: notFound() answers 200 under next dev (see depth.spec.js)
    await page.goto("/trades/no-such-trade");
    await expect(page.getByRole("heading", { name: "Nothing on this floor" })).toBeVisible();
  });
});
