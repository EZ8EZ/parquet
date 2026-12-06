import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// EZ Bets (D175, D178, D179): this week's games and the season futures as two views, your game
// first; each roster's games in the lines. The page shows the newer of the bundled board and the
// one kept on the data branch, so the games test follows what the section says it does.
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

  // D187: who each team has played and has left, on the futures side (the bundled board carries it)
  test("schedule: one row per team, yours marked; a row opens its games, results and the opponents left", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page, 6);
    await page.goto("/odds?tab=futures");
    await page.getByRole("navigation", { name: "Futures markets" }).getByRole("link", { name: "Schedule" }).click();
    await expect(page).toHaveURL(/#odds-schedule$/);
    const section = page.locator("[data-odds-sos]");
    await expect(section.getByRole("heading", { level: 2, name: "Schedule" })).toBeInViewport();
    // no caption under the heading (owner: no explanatory subtext); the method lives in "How these lines are set"
    await expect(section).not.toContainText("luck in the record so far");
    await expect(page.locator("[data-odds-sos-method]")).toHaveCount(1);
    const rows = section.locator("[data-sos-row]");
    await expect(rows).toHaveCount(14);
    const mine = section.locator("[data-sos-row][data-mine]");
    await expect(mine).toHaveCount(1);
    await expect(mine).toHaveAttribute("data-sos-row", "6");
    // the row reads: name, you, record, then two ranks and a signed figure
    const trigger = mine.getByRole("button");
    await expect(trigger).toHaveAccessibleName(/you.*\d–\d.*faced #\d+.*left #\d+.*wins vs expected [+−]?\d\.\d.*Show details/);

    await trigger.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    const body = sheet.locator("[data-sos-sheet='6']");
    const played = body.locator("[data-sos-played] li");
    expect(await played.count()).toBeGreaterThan(0);
    await expect(played.first()).toContainText(/^W1/);
    // every game left is listed by opponent; a team met twice more says ×2
    const left = body.locator("[data-sos-left] li");
    expect(await left.count()).toBeGreaterThan(0);
    for (const li of await body.locator("[data-sos-left] li[data-sos-twice]").all()) await expect(li).toContainText("×2");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await page.getByText("How these lines are set").click();
    await expect(page.locator("[data-odds-sos-method]")).toContainText(/\d+ of \d+ games settled/);
    expectNoConsoleErrors(guard);
  });

  test("schedule sheet has no automated accessibility violations", async ({ page }) => {
    await primeLens(page, 6);
    await page.goto("/odds?tab=futures");
    await page.locator("[data-sos-row][data-mine] button[aria-haspopup=dialog]").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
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
