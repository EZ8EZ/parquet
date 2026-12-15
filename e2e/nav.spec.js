import { expect, test } from "@playwright/test";
import { REDIRECTS, betaHub, menuRows } from "../lib/nav";
import { E2E_PASSWORD } from "./constants";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

/**
 * THE MENU CONTRACT (D155, D188): the team chip at the top right opens the menu: the public
 * pages and, with the password, a Beta row. Everything else is in the Beta hub. No bottom chrome.
 */
const chipOf = (page) => page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: /^Menu/ });
async function openMenu(page) {
  const dialog = page.getByRole("dialog", { name: "Menu" });
  // after a full load the chip may be tapped before it hydrates: tap again until the menu opens
  await expect(async () => {
    if (!(await dialog.isVisible())) await chipOf(page).click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  return dialog;
}

test("with the password, the menu holds the public pages then Beta, lit on an older page", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/deals");
  const dialog = await openMenu(page);
  for (const r of menuRows(true)) {
    await expect(dialog.getByRole("link", { name: new RegExp(`^${r.label}`) }).first()).toHaveAttribute("href", r.href);
  }
  // /deals is an older page, so Beta is the lit row
  await expect(dialog.getByRole("link", { name: /^Beta/ })).toHaveAttribute("aria-current", "page");
  await expect(dialog.getByRole("link", { name: /Switch/ })).toHaveAttribute("href", "/teams");
  // the old hubs and utility pages moved to the Beta hub; search lives there too
  await expect(dialog.getByRole("link", { name: /^League/ })).toHaveCount(0);
  await expect(dialog.getByRole("searchbox")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".desk-statusbar")).toHaveCount(0);
  expectNoConsoleErrors(guard);
});

test("a public visitor sees no Beta tab, and a page behind the password sends them to the picker", async ({ page }) => {
  await primeLens(page, 1, { full: false });
  await page.goto("/recap");
  const dialog = await openMenu(page);
  for (const r of menuRows(false)) {
    await expect(dialog.getByRole("link", { name: new RegExp(`^${r.label}`) }).first()).toHaveAttribute("href", r.href);
  }
  await expect(dialog.getByRole("link", { name: /^Beta/ })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "View as public" })).toHaveCount(0);
  for (const path of ["/odds", "/max-pf", "/report-card", "/trades", "/beta", "/league"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/teams\?next=/);
    expect(new URL(page.url()).searchParams.get("next")).toBe(path);
  }
});

test("the Beta hub reaches every page behind the password in one tap, New first", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/beta");
  await expect(page.getByRole("heading", { level: 1, name: "Beta" })).toBeVisible();
  const headings = page.locator("main h2");
  await expect(headings.first()).toHaveText("New");
  for (const sec of betaHub()) {
    const region = page.getByRole("region", { name: sec.label });
    for (const s of sec.items) await expect(region.locator(`a[href="${s.href}"]`)).toHaveCount(1);
  }
  expectNoConsoleErrors(guard);
});

test("the menu chip names the page, and says Beta on an older page (D163, D188)", async ({ page }) => {
  await primeLens(page);
  const chip = chipOf(page);
  for (const [path, name] of [["/lockin", "Lock or Hold"], ["/odds", "EZ Bets"], ["/numbers", "Lock Lab"], ["/report-card", "Report card"], ["/beta", "Beta"], ["/league", "Beta"], ["/roster", "Beta"]]) {
    await page.goto(path);
    await expect(chip).toHaveAccessibleName(new RegExp(`^Menu, viewing as .+, on ${name}$`));
    await expect(chip).toContainText(name);
  }
  await page.goto("/teams");
  await expect(chip).toHaveAccessibleName(/^Menu, viewing as [^,]+$/);
});

test("view as public: Beta goes, locked pages redirect, and one tap brings full view back", async ({ page }) => {
  await primeLens(page);
  await page.goto("/beta");
  await page.locator("[data-preview-on]").click();
  // the action renders the lock page in its reply: a cold dev server takes a few seconds
  await expect(page).not.toHaveURL(/\/beta/, { timeout: 20_000 });
  const pill = page.locator("[data-preview-pill]");
  await expect(pill).toBeVisible();
  let dialog = await openMenu(page);
  await expect(dialog.getByRole("link", { name: /^Beta/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto("/max-pf");
  await expect(page).toHaveURL(/\/teams\?next=%2Fmax-pf/);
  // the picker does not ask for the password while previewing: the pill exits instead
  await expect(page.locator("[data-password-box]")).toHaveCount(0);
  await pill.getByRole("button", { name: "Exit public view" }).click();
  await expect(page).toHaveURL(/\/max-pf$/, { timeout: 20_000 });
  await expect(pill).toHaveCount(0);
  dialog = await openMenu(page);
  await expect(dialog.getByRole("link", { name: /^Beta/ })).toBeVisible();
});

test("the password on the team picker: wrong keeps the pick and says so; right opens the page asked for", async ({ page }) => {
  const guard = watchConsole(page);
  await page.goto("/max-pf");
  await expect(page).toHaveURL(/\/teams\?next=%2Fmax-pf/);
  const box = page.locator("[data-password-box]");
  const field = box.getByLabel("Password");
  await expect(field).toHaveAttribute("placeholder", "Needed for that page");
  await field.fill("not-the-password");
  const firstTeam = page.getByRole("list", { name: "Teams in this league" }).getByRole("button").first();
  await firstTeam.click();
  await expect(box.getByRole("alert")).toContainText("Wrong password. Team saved.");
  await expect(page).toHaveURL(/\/teams/);
  await expect(firstTeam).toHaveAttribute("aria-current", "true");
  expect((await page.context().cookies()).some((c) => c.name === "parquet_roster")).toBe(true);
  expect((await page.context().cookies()).some((c) => c.name === "parquet_full")).toBe(false);
  await field.fill(E2E_PASSWORD);
  await firstTeam.click();
  await expect(page).toHaveURL(/\/max-pf$/, { timeout: 15_000 });
  expect((await page.context().cookies()).some((c) => c.name === "parquet_full")).toBe(true);
  // D191: a first visit opens the how-to guide once the team is picked; dismiss it to reach the menu
  const guide = page.getByRole("dialog", { name: "How to" });
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "Close" }).click();
  await expect(guide).toBeHidden();
  const dialog = await openMenu(page);
  await expect(dialog.getByRole("link", { name: /^Beta/ })).toBeVisible();
  expectNoConsoleErrors(guard);
});

test("with no password the picker opens a public page, never the locked one asked for", async ({ page }) => {
  await page.goto("/teams?next=%2Fmax-pf");
  await page.getByRole("list", { name: "Teams in this league" }).getByRole("button").first().click();
  await expect(page).not.toHaveURL(/\/teams/, { timeout: 15_000 });
  await expect(page).not.toHaveURL(/max-pf/);
});

for (const r of REDIRECTS) {
  test(`${r.source} redirects to ${r.destination}`, async ({ page }) => {
    await primeLens(page);
    await page.goto(r.source);
    await expect(page).toHaveURL(new RegExp(`${r.destination}$`));
  });
}

test("/unlock keeps its ?next= on the way to the picker (D188)", async ({ page }) => {
  await page.goto("/unlock?next=%2Fmax-pf");
  await expect(page).toHaveURL(/\/teams\?next=%2Fmax-pf$/);
});
