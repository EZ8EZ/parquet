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

/** D274: the suite has no database, so the saved half is answered here; the route has its own unit tests. */
test("a sent offer is recorded, answered and can be taken back", async ({ page }) => {
  await primeLens(page);
  const calls = [];
  await page.route("**/api/offers", async (route) => {
    const body = route.request().postDataJSON();
    calls.push([route.request().method(), body]);
    await route.fulfill({ json: route.request().method() === "POST" ? { offer: { id: "9001", partnerId: body.partnerId, deal: body.deal, answer: null, at: "2026-12-24T20:00:00.000Z" } } : { ok: true } });
  });
  await page.goto("/trade");
  await page.getByRole("button", { name: /^Trade with / }).first().click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("listitem").first().getByRole("button").click();
  await page.getByRole("button", { name: "Add to You send" }).click();
  await picker.getByRole("listitem").first().getByRole("button").click();

  const offers = page.getByRole("region", { name: "Offers you've sent" });
  await offers.getByRole("button", { name: "I sent this offer" }).click();
  await expect(offers.getByRole("button", { name: "I sent this offer" })).toHaveCount(0);
  await expect(offers.locator("[data-offer]").first()).toContainText("Dec 24");
  expect(calls[0][0]).toBe("POST");
  expect(calls[0][1].facts.send).toBeGreaterThan(0);

  await offers.getByRole("button", { name: "Declined" }).first().click();
  await offers.getByText(/of \d+ accepted/).click();
  await offers.getByRole("button", { name: "Change" }).first().click();
  await offers.getByRole("button", { name: /^Remove the offer to / }).first().click();
  await expect(offers.getByRole("button", { name: "I sent this offer" })).toBeVisible();
  expect(calls.slice(1)).toEqual([["PATCH", { id: "9001", answer: "no" }], ["PATCH", { id: "9001", answer: null }], ["DELETE", { id: "9001" }]]);
});
