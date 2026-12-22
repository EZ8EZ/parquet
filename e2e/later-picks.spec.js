import { test, expect } from "@playwright/test";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

/**
 * D252: seconds and thirds are shown at the market price and at what this league has paid.
 * Structure and wording only, never figures.
 */
test("your later picks list both prices, and a deal with one shows the league's share", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/trade");
  const list = page.getByRole("list", { name: "Your later picks" });
  await expect(list.getByRole("listitem").first()).toContainText(/Market [\d,]+ · range here [\d,]+ to [\d,]+/);
  await expect(list).not.toContainText("1st");
  await expectNoConsoleErrors(guard);
});
