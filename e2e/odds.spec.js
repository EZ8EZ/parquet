import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// EZ Bets' weekly games (D175) and each roster's games in them (D179). The page shows the newer of
// the bundled board and the one kept on the data branch, so the test follows what the section says
// it does: when it counts the games, every side carries them and the method says how; when not,
// both the caption and the method say so.
test.describe("EZ Bets weekly games", () => {
  test("each side shows its games and the schedule's shift, and the method matches the caption", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/odds");
    await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
    const section = page.locator("[data-odds-games]");
    await expect(section.getByRole("heading", { level: 2, name: /^Week \d+ Games$/ })).toBeVisible();
    const games = section.locator("[data-odds-game]");
    expect(await games.count()).toBeGreaterThan(0);
    const state = await section.locator("[data-odds-schedule]").getAttribute("data-odds-schedule");
    await page.getByText("How these lines are set").click();
    const method = page.locator("[data-odds-schedule-method]");
    await expect(method).toHaveAttribute("data-odds-schedule-method", state);
    if (state === "counted") {
      await expect(section.locator("[data-odds-side-games]")).toHaveCount((await games.count()) * 2);
      await expect(section.locator("[data-odds-side-games]").first()).toHaveText(/^\d+ games? · schedule [+−]?\d+\.\d$/);
      await expect(method).toContainText(/n=[\d,]+ team-weeks/);
      await expect(method).toContainText(/95% \d\.\d\d-\d\.\d\d/);
    } else {
      await expect(section.locator("[data-odds-side-games]")).toHaveCount(0);
      await expect(section).toContainText("Games per roster not counted.");
      await expect(method).toContainText("do not count how many games each roster plays");
    }
    expectNoConsoleErrors(guard);
  });

  test("has no automated accessibility violations, method open", async ({ page }) => {
    await primeLens(page);
    await page.goto("/odds");
    await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
    await page.getByText("How these lines are set").click();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
});
