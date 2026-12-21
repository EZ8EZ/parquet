import { test, expect } from "@playwright/test";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

/**
 * D247: the /league Windows board's own two tabs follow the WAI-ARIA tabs keyboard
 * pattern (the same key function as <Tabs>): one tab stop, arrows wrap, Home and End
 * jump, and each move selects and writes ?board= like a tap does.
 */
test("the league board's tabs move with arrow keys, Home and End, with one tab stop", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/league");
  await page.getByRole("tablist", { name: "League views" }).getByRole("tab", { name: "Windows" }).click();

  const rail = page.getByRole("tablist", { name: "Board" });
  const windows = rail.getByRole("tab", { name: /^Who pays off before you/ });
  const fragility = rail.getByRole("tab", { name: /^Whose season runs through a few names/ });
  await expect(windows).toHaveAttribute("aria-selected", "true");
  // roving tabIndex: only the open tab is in the tab order
  await expect(windows).toHaveAttribute("tabindex", "0");
  await expect(fragility).toHaveAttribute("tabindex", "-1");
  // the panel is wired to the open tab
  const panel = page.getByRole("tabpanel", { name: /^Who pays off before you/ });
  await expect(panel).toBeVisible();
  expect(await windows.getAttribute("aria-controls")).toBe(await panel.getAttribute("id"));

  await windows.focus();
  await page.keyboard.press("ArrowRight");
  await expect(fragility).toBeFocused();
  await expect(fragility).toHaveAttribute("aria-selected", "true");
  await expect(fragility).toHaveAttribute("tabindex", "0");
  await expect(windows).toHaveAttribute("tabindex", "-1");
  await expect(page).toHaveURL(/[?&]board=fragility/);

  await page.keyboard.press("ArrowRight"); // wraps to the first
  await expect(windows).toBeFocused();
  await expect(windows).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft"); // wraps to the last
  await expect(fragility).toBeFocused();
  await page.keyboard.press("Home");
  await expect(windows).toBeFocused();
  await expect(windows).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(fragility).toBeFocused();
  await expect(fragility).toHaveAttribute("aria-selected", "true");

  // Tab leaves the rail rather than stepping to the other board tab
  await page.keyboard.press("Tab");
  await expect(windows).not.toBeFocused();
  await expect(fragility).not.toBeFocused();
  expectNoConsoleErrors(guard);
});
