import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// EZ Bets (D175, D178): this week's games and the season futures as two views, your game first.
test.describe("EZ Bets", () => {
  test("games first with your game on top; futures one tap away, kept in the URL, with jump links", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/odds");
    await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
    const games = page.getByRole("tab", { name: /^Week \d+ games$/ });
    await expect(games).toHaveAttribute("aria-selected", "true");
    const first = page.locator("[data-odds-game]").first();
    await expect(first).toHaveAttribute("data-mine", "");
    await expect(first).toContainText("you");
    await expect(page.locator("[data-odds-market]").first()).toBeHidden();

    await page.getByRole("tab", { name: "Season futures" }).click();
    await expect(page).toHaveURL(/\/odds\?tab=futures$/);
    await expect(page.locator("[data-odds-market]")).not.toHaveCount(0);
    const jump = page.getByRole("navigation", { name: "Futures markets" });
    await jump.getByRole("link", { name: "Playoffs" }).click();
    await expect(page).toHaveURL(/#odds-playoffs$/);
    await expect(page.locator("#odds-playoffs")).toBeInViewport();

    await page.reload();
    await expect(page.getByRole("tab", { name: "Season futures" })).toHaveAttribute("aria-selected", "true");
    expectNoConsoleErrors(guard);
  });

  test("both views have no automated accessibility violations", async ({ page }) => {
    await primeLens(page);
    for (const tab of ["games", "futures"]) {
      await page.goto(`/odds?tab=${tab}`);
      await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    }
  });
});
