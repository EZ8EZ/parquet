import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// EZ Bets (D175, D178, D179, D196): the season futures; the weekly game lines are off for now (D196).
// The page shows the newer of the bundled board and the one kept on the data branch.
test.describe("EZ Bets", () => {
  // D196: weekly game lines are off for now (owner, 7 Dec 2026); the page is the season futures only
  test("futures only: no weekly game lines, no tabs, markets shown, deep links land", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/odds");
    await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.locator("[data-odds-game]")).toHaveCount(0);
    await expect(page.locator("[data-odds-games]")).toHaveCount(0);
    await expect(page.locator("[data-odds-market]")).not.toHaveCount(0);
    // D221: tapping a team's slice of the field bar opens that team's row and dims the rest
    const market = page.locator("[data-odds-market]").first();
    const slice = market.locator("[data-slice]").nth(1);
    const id = await slice.getAttribute("data-slice");
    await slice.click();
    await expect(market.locator(`[data-bets-row="${id}"] button`).first()).toHaveAttribute("aria-expanded", "true");
    await expect(market.locator("[data-bets-field]")).toHaveAttribute("data-picked", "");
    // an old ?tab=games link still opens the futures
    await page.goto("/odds?tab=games");
    await expect(page.locator("[data-odds-market]")).not.toHaveCount(0);
    await expect(page.locator("[data-odds-game]")).toHaveCount(0);
    // no jump pills above the markets (owner's call); deep links to a market still land on it
    await expect(page.getByRole("navigation", { name: "Futures markets" })).toHaveCount(0);
    await page.goto("/odds?tab=futures#odds-last-to-win");
    await expect(page.locator("#odds-last-to-win")).toBeInViewport();
    // the method no longer describes the weekly lines
    await page.getByText("How these lines are set").click();
    await expect(page.locator("[data-odds-schedule-method]")).toHaveCount(0);
    expectNoConsoleErrors(guard);
  });

  // D197: no "to make the playoffs"; the public sees champion, No. 1 seed, last to win a title and (D226) the No. 1 pick
  test("markets: no playoffs line; public sees four markets, the unlocked view adds first to two and the schedule", async ({ page }) => {
    await primeLens(page, 1, { full: false });
    await page.goto("/odds");
    const ids = async () => page.locator("[data-odds-market]").evaluateAll((els) => els.map((e) => e.getAttribute("data-odds-market")));
    expect(await ids()).toEqual(["champion", "top-seed", "last-to-win", "first-pick"]);
    await expect(page.locator("[data-odds-sos]")).toHaveCount(0);
    await page.getByText("How these lines are set").click();
    await expect(page.getByText("first to two", { exact: false })).toHaveCount(0);

    await page.context().clearCookies();
    await primeLens(page, 1);
    await page.goto("/odds");
    const full = await ids();
    expect(full).not.toContain("playoffs");
    expect(full).toEqual(expect.arrayContaining(["champion", "top-seed", "last-to-win", "first-to-two", "first-pick"]));
    await expect(page.locator("[data-odds-sos]")).toHaveCount(1);
  });

  // D187: who each team has played and has left, on the futures side (the bundled board carries it)
  test("schedule: one row per team, yours marked; a row opens its games, results and the opponents left", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page, 6);
    await page.goto("/odds?tab=futures");
    const section = page.locator("[data-odds-sos]");
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole("heading", { level: 2, name: "Schedule" })).toBeVisible();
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

  test("futures view has no automated accessibility violations", async ({ page }) => {
    await primeLens(page);
    await page.goto("/odds");
    await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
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
