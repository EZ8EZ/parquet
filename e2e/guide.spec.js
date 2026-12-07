import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// D191: the how-to guide opens by itself once after a team is picked, then only when asked
test.describe("How-to guide", () => {
  test("opens once on a first visit, walks the cards, and stays shut after", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page, 6, { full: false, guide: true });
    await page.goto("/odds");
    const sheet = page.getByRole("dialog", { name: "How to" });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator("[data-guide-step]")).toHaveAttribute("data-guide-step", "lockin");
    // public visitor: how Lock or Hold works and how to lock, then the other pages; no Beta card
    const next = sheet.getByRole("button", { name: "Next" });
    for (const id of ["call", "sleeper", "mark", "win", "more"]) {
      await next.click();
      await expect(sheet.locator("[data-guide-step]")).toHaveAttribute("data-guide-step", id);
      // the link needs a Sleeper league id; the fixture league has none, so it is absent here
      if (id === "sleeper") {
        const link = sheet.getByRole("link", { name: "Open my team in Sleeper" });
        if (await link.count()) await expect(link).toHaveAttribute("href", /sleeper\.com/);
      }
    }
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "EZ Bets" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "How to" })).toBeHidden();
    expectNoConsoleErrors(guard);
  });

  test("reopens from the header ? and from the menu; full access adds the Beta card", async ({ page }) => {
    await primeLens(page, 6);
    await page.goto("/");
    const sheet = page.getByRole("dialog", { name: "How to" });
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: "How to" }).first().click();
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("1 of 7");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: /^Menu/ }).click();
    await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "How to" }).click();
    await expect(sheet).toBeVisible();
  });

  test("has no automated accessibility violations", async ({ page }) => {
    await primeLens(page, 6, { guide: true });
    await page.goto("/");
    await expect(page.getByRole("dialog", { name: "How to" })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
});
