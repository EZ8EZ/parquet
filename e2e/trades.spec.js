import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// D183, D282: the trade tracker. Pins structure and wording, never figures.
const VERDICT = /\b(won|winner|loser|fleeced|should)\b/i;

async function pageIsSound(page, guard) {
  await expect(page.locator("main")).not.toContainText(VERDICT);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  expectNoConsoleErrors(guard);
}

test.describe("Trade tracker", () => {
  test("leads with who is ahead now against trade day, and passes axe", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/trades");
    await expect(page.getByRole("heading", { level: 1, name: "Trade tracker" })).toBeVisible();
    const cards = page.getByTestId("trade-card");
    expect(await cards.count()).toBeGreaterThan(2);
    await expect(cards.first()).toContainText(/ahead by [\d,]+/);
    await expect(page.getByTestId("trade-list")).toContainText(/Trade day.+ by [\d,]+/s);
    // the first order runs from the widest gap down
    const gaps = (await page.getByTestId("trade-headline").allInnerTexts()).map((t) => Number((t.match(/ahead by ([\d,]+)/)?.[1] ?? "0").replace(/,/g, "")));
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
    await pageIsSound(page, guard);
  });

  test("orders and filters on the phone, and keeps the choice on the way back", async ({ page }) => {
    await primeLens(page);
    await page.goto("/trades");
    const order = page.getByRole("group", { name: "Order" });
    for (const name of ["Lopsided then", "Biggest swing", "Biggest deals", "Newest"]) {
      await order.getByRole("button", { name }).click();
      await expect(order.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("trade-headline").first()).toHaveText({ "Lopsided then": /on the day$/, "Biggest swing": /^Swung [\d,]+ to /, "Biggest deals": /changed hands$/, Newest: /ahead by|^Even$/ }[name]);
    }
    const show = page.getByRole("group", { name: "Show" });
    await show.getByRole("button", { name: "Mine" }).click();
    await expect(page).toHaveURL(/sort=new&mine=1/);
    // the address changes first; the button and the list redraw together
    await expect(show.getByRole("button", { name: "Mine" })).toHaveAttribute("aria-pressed", "true");
    const mine = page.getByTestId("trade-card");
    const n = await mine.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) await expect(mine.nth(i)).toContainText("You");
    await mine.first().click();
    await expect(page).toHaveURL(/\/trades\/[^/?]+$/);
    await page.goBack();
    await expect(page).toHaveURL(/sort=new&mine=1/);
    await expect(show.getByRole("button", { name: "Mine" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("trade-card")).toHaveCount(n);
  });

  test("a trade page prices each side at the season tapped, and keeps the banked weeks", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/trades?sort=new");
    // a trade from this season, so points are banked too
    await page.getByTestId("trade-card").first().click();
    await expect(page.getByTestId("trade-hero")).toBeVisible();
    await expect(page.getByTestId("trade-lead")).toHaveText(/ahead by [\d,]+|^Even$/);
    const picker = page.getByRole("group", { name: "Price it in" });
    await expect(picker.getByRole("button", { name: "Now" })).toHaveAttribute("aria-pressed", "true");
    await picker.getByRole("button", { name: "Trade day" }).click();
    await expect(page.getByTestId("trade-hero")).toContainText("At that season's draft prices");
    await expect(page.getByTestId("banked-lead")).toBeVisible();
    await expect(page.getByTestId("week-table")).toBeVisible();
    await page.getByText("How banked is counted").click();
    await expect(page.getByText("Sleeper's own scores for past weeks are not used.", { exact: false })).toBeVisible();
    await pageIsSound(page, guard);
  });

  test("an unknown trade id gets the app's not-found page", async ({ page }) => {
    await primeLens(page);
    // asserted on the rendered page: notFound() answers 200 under next dev (see depth.spec.js)
    await page.goto("/trades/no-such-trade");
    await expect(page.getByRole("heading", { name: "Nothing on this floor" })).toBeVisible();
  });
});
