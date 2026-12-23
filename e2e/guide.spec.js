import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

// D191: the how-to guide opens by itself once after a team is picked, then only when asked
test.describe("How-to guide", () => {
  test("opens once on a first visit, walks the cards, and stays shut after", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page, 6, { full: false, guide: true });
    await page.goto("/recap");
    const sheet = page.getByRole("dialog", { name: "How to" });
    await expect(sheet).toBeVisible();
    const card = sheet.locator("[data-guide-step]");
    await expect(card).toHaveAttribute("data-guide-step", "try");
    // D258: the first card is a call to make; both answers say what happened
    await sheet.getByRole("button", { name: "Hold", exact: true }).click();
    await expect(sheet.getByRole("status")).toContainText("31.0 is gone");
    await sheet.getByRole("button", { name: "Try the other" }).click();
    await sheet.getByRole("button", { name: "Lock 31.0" }).click();
    await expect(sheet.getByRole("status")).toContainText("31.0 is safe");
    const next = sheet.getByRole("button", { name: "Next" });
    for (const id of ["lock", "key"]) {
      await next.click();
      await expect(card).toHaveAttribute("data-guide-step", id);
      // the link needs a Sleeper league id; the fixture league has none, so it is absent here
      if (id === "lock") {
        const link = sheet.getByRole("link", { name: "Open my team in Sleeper" });
        if (await link.count()) await expect(link).toHaveAttribute("href", /sleeper\.com/);
      }
    }
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByRole("dialog", { name: "How to" })).toBeHidden();
    expectNoConsoleErrors(guard);
  });

  test("reopens from the header ? and from the menu", async ({ page }) => {
    await primeLens(page, 6);
    await page.goto("/");
    const sheet = page.getByRole("dialog", { name: "How to" });
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: "How to" }).first().click();
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("Card 1 of 3");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: /^Menu/ }).click();
    await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "How to" }).click();
    await expect(sheet).toBeVisible();
  });

  test("the cards swipe sideways, like the lock board", async ({ page }) => {
    await primeLens(page, 6, { guide: true });
    await page.goto("/");
    const sheet = page.getByRole("dialog", { name: "How to" });
    const card = sheet.locator("[data-guide-step]");
    await expect(card).toHaveAttribute("data-guide-step", "try");
    const swipe = async (from, to) => {
      const b = await card.boundingBox();
      await page.mouse.move(b.x + b.width * from, b.y + 20);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width * to, b.y + 26, { steps: 6 });
      await page.mouse.up();
    };
    await swipe(0.85, 0.15);
    await expect(card).toHaveAttribute("data-guide-step", "lock");
    await swipe(0.15, 0.85);
    await expect(card).toHaveAttribute("data-guide-step", "try");
  });

  test("has no automated accessibility violations", async ({ page }) => {
    await primeLens(page, 6, { guide: true });
    await page.goto("/");
    await expect(page.getByRole("dialog", { name: "How to" })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
});
