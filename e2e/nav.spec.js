import { expect, test } from "@playwright/test";
import { REDIRECTS, primarySurfaces, utilitySurfaces } from "../lib/nav";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

/**
 * THE MENU CONTRACT (D155): the team chip at the top right opens the menu, which holds every
 * tab hub (`primarySurfaces()`), search and every utility page. No bottom chrome.
 */
test("the menu opens from the top right with every tab hub, search and utility page", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/deals");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav).toBeVisible();
  await nav.getByRole("button", { name: /^Menu/ }).click();
  const dialog = page.getByRole("dialog", { name: "Menu" });
  await expect(dialog).toBeVisible();
  for (const s of primarySurfaces()) {
    const link = dialog.getByRole("link", { name: new RegExp(`^${s.label}`) }).first();
    await expect(link).toHaveAttribute("href", s.href);
  }
  // /deals is filed under League, so League is the lit row
  await expect(dialog.getByRole("link", { name: /^League/ }).first()).toHaveAttribute("aria-current", "page");
  for (const s of utilitySurfaces().filter((x) => x.href !== "/settings" && x.href !== "/teams")) {
    const link = dialog.getByRole("link", { name: new RegExp(s.label) }).first();
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
  }
  // search and switching team are the menu's own box and team row
  await expect(dialog.getByRole("searchbox").or(dialog.getByRole("textbox")).first()).toBeVisible();
  await expect(dialog.getByRole("link", { name: /Switch/ })).toHaveAttribute("href", "/teams");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  // no bottom chrome
  await expect(page.locator(".desk-statusbar")).toHaveCount(0);
  expectNoConsoleErrors(guard);
});

test("the menu chip names the page on Lock or Hold and EZ Bets, the team elsewhere (D163)", async ({ page }) => {
  await primeLens(page);
  const chip = page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: /^Menu/ });
  for (const [path, name] of [["/lockin", "Lock or Hold"], ["/odds", "EZ Bets"], ["/numbers", "Numbers"], ["/report-card", "Report card"]]) {
    await page.goto(path);
    await expect(chip).toHaveAccessibleName(new RegExp(`^Menu, viewing as .+, on ${name}$`));
    await expect(chip).toContainText(name);
  }
  await page.goto("/league");
  await expect(chip).toHaveAccessibleName(/^Menu, viewing as /);
});

for (const r of REDIRECTS) {
  test(`${r.source} redirects to ${r.destination}`, async ({ page }) => {
    await primeLens(page);
    await page.goto(r.source);
    await expect(page).toHaveURL(new RegExp(`${r.destination}$`));
  });
}
