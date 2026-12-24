import { test, expect } from "@playwright/test";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";

/** D269: a deal shows what it does to both lineups as it is built, and its link opens the same deal. */
test("building a deal draws both lineups, the price and a message, and the link keeps it", async ({ page }) => {
  const guard = watchConsole(page);
  await primeLens(page);
  await page.goto("/trade");
  const desk = { send: page.getByRole("button", { name: "Add to You send" }), get: page.getByRole("button", { name: "Add to You get" }) };
  await expect(desk.send).toBeInViewport();
  await expect(desk.get).toBeInViewport();
  await expect(page.getByRole("list", { name: "Start from" }).getByRole("link", { name: /Find a deal/ })).toBeVisible();

  await page.getByRole("button", { name: /^Trade with / }).first().click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("listitem").first().getByRole("button").click();
  await expect(page.locator("[data-shape]")).toBeVisible();
  await desk.send.click();
  await picker.getByRole("radio", { name: "Picks" }).check({ force: true });
  await picker.getByRole("listitem").first().getByRole("button").click();

  const shape = page.locator("[data-shape]");
  await expect(shape).toContainText("Title odds this season");
  await expect(shape.getByRole("button")).toHaveCount(4);
  await shape.getByRole("button").nth(2).click();
  await expect(shape.getByRole("button").nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "Price" })).toContainText(/\d+ of 96 past trades/);
  const message = page.getByRole("region", { name: "Message to send" });
  await expect(message).toContainText(/What do you think about .+ for .+\?/);
  const text = await message.locator("p").innerText();

  await page.reload();
  await expect(message.locator("p")).toHaveText(text);
  await page.getByRole("button", { name: /^Remove / }).first().click();
  await expect(message).toHaveCount(0);
  await expectNoConsoleErrors(guard);
});
