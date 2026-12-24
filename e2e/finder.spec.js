import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectNoConsoleErrors, expectStableChrome, primeLens, watchConsole } from "./helpers";

// D272: swaps that lift the lineup this season. Pins structure and wording, never figures.
test("the finder proposes deals, keeps a player out of them, and opens one on the desk", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/trade/finder");
  await expectStableChrome(page);
  const finder = page.locator("[data-finder]");
  const deals = page.locator("[data-deal]");
  await expect(finder).toHaveAttribute("data-finder", "done");
  await expect(finder.getByRole("status")).toHaveText(/^Best \d+ of [\d,]+ swaps$/);
  await expect(deals.first()).toContainText(/\+\d+\.\d\s*pts a week/);
  await expect(deals.first()).toContainText(/They get \d+ years? younger|gains? too/);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

  const keep = deals.first().getByRole("button", { name: /^Keep / }).first();
  const name = (await keep.getAttribute("aria-label")).slice(5);
  await keep.click();
  await expect(page.getByRole("button", { name: `${name}, offer again` })).toBeVisible();
  await expect(page.getByRole("button", { name: `Keep ${name}`, exact: true })).toHaveCount(0);
  // it holds on the next visit
  await page.reload();
  await page.getByRole("button", { name: `${name}, offer again` }).click();
  await expect(deals.getByRole("button", { name: `Keep ${name}`, exact: true }).first()).toBeVisible();

  const gain = (await deals.first().getByRole("link").innerText()).match(/\+(\d+\.\d)/)[1];
  await deals.first().getByRole("link").click();
  await expect(page).toHaveURL(/\/trade\?give=.+&get=/);
  await expect(page.getByRole("heading", { name: "Lineup points a week" })).toBeVisible();
  await expect(page.getByText(`+${gain}`).first()).toBeVisible();
  expectNoConsoleErrors(guard);
});
