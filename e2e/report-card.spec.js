import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// The Film Room (D261, was the report card): the week against the lock rule, then every starter's games.
test.describe("Film Room", () => {
  test("leads with the week against the rule, shows every starter's games, and passes axe", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/report-card?week=2");
    await expect(page.getByRole("heading", { level: 1, name: "Film Room" })).toBeVisible();
    await expect(page.getByTestId("film-edge")).toHaveText(/^([+−]\d+\.\d|even)$/);
    await expect(page.locator("[data-ladder]")).toHaveCount(4);
    await expect(page.getByTestId("film-result")).toContainText(/^(Won|Lost|Tied) \d+\.\d to \d+\.\d/);
    const slots = page.locator("[data-film-slot]");
    await expect(slots).toHaveCount(7);
    // the rule banked exactly one game in every slot
    await expect(slots.locator("[data-rule]")).toHaveCount(7);
    // the sample league has fourteen rosters, like the real one
    const rows = page.getByTestId("report-table").locator(":scope > li");
    await expect(rows).toHaveCount(14);
    await expect(rows.filter({ hasText: "You" })).toHaveCount(1);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expectNoConsoleErrors(guard);
  });

  test("a slot opens its story, with no axe violations", async ({ page }) => {
    await primeLens(page);
    await page.goto("/report-card?week=2");
    const sheet = page.locator("dialog[open]");
    // a click before hydration does nothing (no handler yet): click again until the sheet opens
    await expect(async () => {
      if (!(await sheet.count())) await page.locator("[data-film-slot]").first().getByRole("button").first().click();
      await expect(sheet).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 20_000 });
    await expect(sheet).toContainText(/the rule|The rule/);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test("the week picker keeps the team; a team opens its film and there is a way back", async ({ page }) => {
    await primeLens(page);
    await page.goto("/report-card?week=2");
    await page.getByTestId("report-table").getByRole("link").filter({ hasNotText: "You" }).first().click();
    await expect(page).toHaveURL(/week=2&team=\d+/);
    await expect(page.getByRole("link", { name: "Back to your film" })).toBeVisible();
    await page.getByRole("navigation", { name: "Week" }).getByRole("link", { name: "Week 1" }).click();
    await expect(page).toHaveURL(/week=1&team=\d+/);
    await page.getByRole("link", { name: "Back to your film" }).click();
    await expect(page).toHaveURL(/week=1$/);
    await expect(page.getByRole("link", { name: "Back to your film" })).toHaveCount(0);
  });

  test("a week with no official total says so once; an official one marks only its fallback row", async ({ page }) => {
    await primeLens(page);
    await page.goto("/report-card");
    await expect(page.getByTestId("copy-note")).toContainText("No official total for week 3");
    await expect(page.getByTestId("report-table")).not.toContainText("finished slots only");
    await page.goto("/report-card?week=2");
    await expect(page.getByTestId("copy-note")).toHaveCount(0);
    await expect(page.getByTestId("report-table").getByText("No official total: finished slots only")).toHaveCount(1);
  });

  test("nobody can report a lock on the sample league", async ({ request }) => {
    const send = (data) => request.post("/api/film/locks", { data });
    expect(await (await send({ week: 2, rosterId: 1, playerId: "x", score: 20 })).json()).toEqual({ saved: false, reason: "sample" });
    expect((await send({ week: "2" })).status()).toBe(400);
  });
});
