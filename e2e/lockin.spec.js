import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";
import { LEAN_RECORD } from "../lib/lockin/index.js";
import { signedPts } from "../lib/lockin/view.js";

/** D257: a call is closed until tapped (the first starts open). Opens it and returns the card. */
async function openCall(card) {
  await expect(async () => {
    if (!(await card.locator("details").first().evaluate((d) => d.open))) await card.locator("summary").first().click();
    await expect(card.locator("[data-model-call]")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  return card;
}

/**
 * /lockin and Home's compact board on the fixture provider, which serves the engine's
 * synthetic week (lib/lockin/fixture.js) frozen at Thursday of week 4.
 */
const axeList = (r) => r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);

test.describe("lock-or-hold board", () => {
  test("full board: slots, tabs, the decision with its lean, a sheet with prev/next", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin");
    const board = page.locator('[data-lockin-board="full"]');
    await expect(board).toHaveAttribute("data-status", "in_season");
    await expect(page.getByText("Sample week, invented players")).toBeVisible();
    await expect(board.locator('ol[aria-label="Starting slots this week, yours and theirs"] > li')).toHaveCount(7);
    // D233: Up next opens first, and while tonight has calls it leads with tonight's run-through
    await expect(page.getByRole("tab", { name: /Up next/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab")).toHaveCount(3);
    // D178: the tabs fit the 390px screen; none runs off the edge
    const rail = page.getByRole("tablist", { name: "Lock-in views" });
    expect(await rail.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // (0.95: the rail clips the active underline's 1px overhang, which reads as a sliver out of view)
    await expect(page.getByRole("tab", { name: "History" })).toBeInViewport({ ratio: 0.95 });
    const tonight = page.locator("[data-tonight]").first();
    await expect(tonight).toHaveAttribute("data-tonight", "open");
    const next = tonight.locator("[data-tonight-next]");
    // the move is asked for DECIDE_BUFFER_MIN before the listed tip, which stays visible
    await expect(next).toContainText(/(By \d{1,2}:\d{2} [AP]M · tips|Decide now · tips) \d{1,2}:\d{2}/);
    await expect(next.getByRole("timer")).toHaveText(/^in \d/);
    await expect(next).toContainText("Starting then");
    // tapping a starter opens his player sheet
    await next.getByRole("button", { name: /^Eli Brandt.*Show details/ }).click();
    await expect(page.locator("dialog[open]")).toContainText("Eli Brandt");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(tonight.getByRole("list", { name: "Later deadlines tonight" }).locator("li")).not.toHaveCount(0);
    await tonight.getByText("How tonight's order is worked out").click();
    await expect(tonight).toContainText("+0.88");
    await expect(tonight).toContainText("listed start time");
    await page.getByRole("tab", { name: /Up next/ }).click();
    await expect(board.locator('li[data-call="then_start"]').first()).toContainText(/Then start Ike Novak at C/);
    const holden = await openCall(board.locator("#lk-lk02"));
    await expect(holden).toContainText("31.5");
    await expect(holden).toContainText("Expected if held");
    await expect(holden).toContainText("Later game beats it");
    await expect(holden).toContainText(/if not already locked/i);
    // D178: the rough win chance both ways sits right under the call, above the evidence
    const winY = (await holden.locator("[data-win-compare]").boundingBox()).y;
    const chartY = (await holden.getByText(/His next game/).first().boundingBox()).y;
    expect(winY).toBeLessThan(chartY);
    // a wait's lean is the call at the deadline
    await expect(holden).toContainText(/(At the deadline: m|M)odel leans (lock|hold) · (marginal|moderate|clear)/);
    await holden.getByRole("button", { name: /Lock lines, who else could beat it, form/ }).click();
    const sheet = page.locator("dialog[open]");
    await expect(sheet.getByRole("heading", { name: "Bryce Holden" })).toBeVisible();
    // the sheet is three short tabs: Call first, then Form, Week (with past games vs this week's opponents)
    await expect(sheet.getByText(/Filled dots beat 31\.5/)).toBeVisible();
    // D221: every chart answers a tap: the lowest column of the next-game plot is reached by every outcome
    await sheet.locator("[data-next-game-chart] button").first().click();
    await expect(sheet.locator("[data-next-game-chart] button").first()).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.locator("[data-next-game-readout]")).toContainText(/\+ pts: 100%/);
    // D244: on a phone a fingertip covers two columns, so the plot scrubs: slide right and the readout follows
    const plot = await sheet.locator("[data-next-game-chart] [data-scrub]").boundingBox();
    await page.mouse.move(plot.x + plot.width * 0.1, plot.y + plot.height / 2);
    await page.mouse.down();
    await page.mouse.move(plot.x + plot.width * 0.9, plot.y + plot.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(sheet.locator("[data-next-game-readout]")).not.toContainText(/\+ pts: 100%/);
    await expect(sheet.locator("[data-next-game-chart] button").last()).toHaveAttribute("aria-pressed", "true");
    await sheet.getByRole("tab", { name: "Week" }).click();
    await expect(sheet.getByText("History only")).toBeVisible();
    await sheet.getByRole("tab", { name: "Form" }).click();
    await expect(sheet.getByText("Last 15 games")).toBeVisible();
    await sheet.getByRole("button", { name: /Overtime game/ }).first().click();
    await expect(sheet.locator("[data-strip-readout]")).toContainText("Overtime game");
    const minutes = sheet.locator("[data-minutes-chart] button").first();
    await minutes.click();
    await expect(minutes).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.locator("[data-minutes-readout]")).toContainText(/(vs|at) .+ min/);
    await sheet.getByRole("button", { name: /^Next: / }).click();
    await expect(sheet.getByRole("heading", { level: 2 })).not.toHaveText("Bryce Holden");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // the back button closes an open sheet and stays on the page
    await holden.getByRole("button", { name: /Lock lines, who else could beat it, form/ }).click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await page.goBack();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // the open tab stays in the URL without a round trip (D169), so the back button keeps it
    await expect(page).toHaveURL(/\/lockin\?tab=next$/);
    await page.getByRole("tab", { name: "Week" }).click();
    await expect(page.getByRole("table", { name: /games this week/ })).toBeVisible();
    await page.locator("#lockin-method summary").click();
    // the published record, as MethodNote formats it (signed, one decimal, a minus sign)
    await expect(page.locator("#lockin-method")).toContainText(`${signedPts(LEAN_RECORD.gainPerTeamWeek)} pts/team-week`);
    expectNoConsoleErrors(guard);
  });

  test("swipe: the lock board's panels page between tabs, and the player sheet pages between players (D236)", async ({ page }) => {
    await primeLens(page);
    await page.goto("/lockin");
    // a horizontal touch drag on the element itself (the hook reads touchstart and touchend)
    const swipe = (loc, dx) =>
      loc.evaluate((el, dx) => {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + Math.min(40, r.height / 2);
        const t = (cx) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
        el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [t(x)], changedTouches: [t(x)] }));
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [t(x + dx)] }));
      }, dx);
    const upNext = page.getByRole("tab", { name: /Up next/ });
    await expect(upNext).toHaveAttribute("aria-selected", "true");
    await swipe(page.locator('[role="tabpanel"]:not([hidden])'), -120);
    await expect(page.getByRole("tab", { name: "Week" })).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/tab=week/);
    await swipe(page.locator('[role="tabpanel"]:not([hidden])'), 120);
    await expect(upNext).toHaveAttribute("aria-selected", "true");
    // a mostly vertical drag is a scroll, not a swipe: nothing changes on a short sideways move either
    await swipe(page.locator('[role="tabpanel"]:not([hidden])'), -20);
    await expect(upNext).toHaveAttribute("aria-selected", "true");
    // the sheet: swipe left for the next player
    await page.locator("article.call-card").first().getByRole("button", { name: /Lock lines, who else could beat it, form/ }).click();
    const sheet = page.locator("dialog[open]");
    const first = await sheet.getByRole("heading", { level: 2 }).innerText();
    await swipe(sheet.locator("[data-deck-panel]"), -120);
    await expect(sheet.getByRole("heading", { level: 2 })).not.toHaveText(first);
    await swipe(sheet.locator("[data-deck-panel]"), 120);
    await expect(sheet.getByRole("heading", { level: 2 })).toHaveText(first);
  });

  test("This Week is the lock page (D144): the scoreboard, then every call with the model's lean and rough win chances", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/(lockin)?$/);
    const board = page.locator('[data-lockin-board="full"]');
    await expect(board.locator('ol[aria-label="Starting slots this week, yours and theirs"] > li')).toHaveCount(7);
    // state lives in the tiles: no "0.0" for a player who has not played
    await expect(board.locator('[data-slot-state="yet"]').first()).not.toContainText("0.0");
    await page.getByRole("tab", { name: /^Up next/ }).click();
    const panel = page.getByRole("tabpanel");
    // each lock-or-hold call is a card with the model's lean and the rough win chance both ways
    await expect(panel).toContainText(/(At the deadline: m|M)odel leans (lock|hold) · (marginal|moderate|clear)/);
    await expect(panel.locator("[data-win-compare]").first()).toContainText(/Rough win chance/);
    await expect(panel.locator("[data-win-compare]").first()).toContainText(/if lock\s*\d+%/);
    // the bench move the hero's win chance assumes is a call too, with its decide-by time and condition
    const move = panel.locator('li[data-call="then_start"]').first();
    await expect(move).toContainText(/Then start Ike Novak at C from Fri 7:30 PM/);
    await expect(move).toContainText(/by Fri 7:25 PM · tips 7:30/);
    await expect(move).toContainText(/If Eli Brandt's score tonight is under 16\.9/);
    for (const name of ["Up next", "Week", "History"]) await expect(page.getByRole("tab", { name: new RegExp(`^${name}`) })).toBeVisible();
    await panel.getByRole("button", { name: /Lock lines, who else could beat it, form/ }).first().click();
    await expect(page.locator("dialog[open]")).toContainText("Boom or bust");
    await page.keyboard.press("Escape");
    await board.locator('ol[aria-label="Starting slots this week, yours and theirs"] button').first().click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    expectNoConsoleErrors(guard);
  });

  test("This Week leads with the scoreboard: rough win chance, both rows, Tonight, and the opponent sheet", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/");
    const board = page.locator('[data-lockin-board="full"]');
    const matchup = board.locator("[data-scoreboard]");
    await expect(matchup).toHaveAttribute("data-matchup", "win");
    await expect(matchup.locator("[data-win-prob]")).toHaveText(/^\d{1,3}%$/);
    await expect(matchup).toContainText("rough win chance");
    await expect(matchup).toContainText("banked");
    // D238: the projected final is the big number on each side, the banked score under it
    await expect(matchup.locator('[data-side="mine"] [data-projected]')).toHaveText(/^\d+ proj$/);
    await expect(matchup.locator('[data-side="theirs"] [data-banked]')).toHaveText(/^[\d.]+$/);
    // first screen: the week heading, the win chance, both rows, Tonight
    // D156: the heading is for screen readers; the visible line is the week and as-of time
    await expect(page.getByRole("heading", { level: 1, name: "Lock or Hold" })).toHaveCount(1);
    await expect(page.getByText(/^Week 4/).first()).toBeInViewport();
    await expect(matchup.locator("[data-win-prob]")).toBeInViewport();
    await expect(board.locator('ol[aria-label="Starting slots this week, yours and theirs"]')).toBeInViewport();
    const oppTrigger = matchup.getByRole("button", { name: /^Synthetic Sixers.*Show their week$/ });
    await expect(oppTrigger).toBeInViewport();
    await expect(board.locator("[data-tonight]").first()).toBeVisible();
    // the scorebug steps aside on the scoreboard page
    await expect(page.locator(".desk-statusbar")).toBeHidden();
    // "rough" explains itself
    await matchup.getByRole("button", { name: /rough win chance\s*: what it is and is not/ }).click();
    await expect(page.locator("dialog[open]")).toContainText("did not win more matchups");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // the opponent sheet: slots, habits, assumptions
    await oppTrigger.click();
    const sheet = page.locator("dialog[open]");
    await expect(sheet.getByRole("heading", { name: "Synthetic Sixers" })).toBeVisible();
    await expect(sheet.getByText("Their slots")).toBeVisible();
    await expect(sheet.getByText(/players? still to play/)).toBeVisible();
    await expect(sheet).toContainText("narrower than reality");
    await expect(sheet.getByText("How they play")).toBeVisible();
    await expect(sheet.getByText(/^Playing like/)).toBeVisible();
    await sheet.getByText("What the win chance assumes").click();
    // D152: the opponent's unknown scores carry no lock share; the sheet says so, with the measured rate
    await expect(sheet).toContainText(/not counted as locked/);
    await expect(sheet).toContainText(/turned out locked \d+(\.\d)?% of the time/);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expectNoConsoleErrors(guard);
  });

  test("what-if: assume a slot, see the bar and the changed rough win chance, keep it to the lock board, reset", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/");
    const board = page.locator('[data-lockin-board="full"]');
    const before = await board.locator("[data-win-prob]").innerText();
    await expect(board.locator("[data-whatif-bar]")).toHaveCount(0);
    // their PG (locked by inference): treat it as playing on
    await board.getByRole("button", { name: /^Their PG .*What if$/ }).click();
    const sheet = page.locator("dialog[open] [data-whatif-panel]");
    await sheet.getByRole("switch", { name: "Their PG locked" }).click();
    await sheet.getByRole("button", { name: "Keep on my board" }).click();
    await page.waitForURL(/assume=t0O/, { waitUntil: "commit" });
    const bar = board.locator("[data-whatif-bar]");
    await expect(bar).toContainText("1 assumed");
    await expect(bar).toContainText(/rough win chance \d+% → \d+%/);
    await expect(bar).toContainText("The app had this slot as locked; you're treating it as playing on");
    // their 45.0 clears what the slot is worth after it, so playing on keeps it and the win
    // chance holds (D142: no per-slot shift to move it); the bar still reports both figures
    await expect(board.locator("[data-win-prob]")).toHaveText(before);
    // the assumed tile is marked as an assumption, never with the lock glyph
    await expect(board.locator('[data-assumed="open"]')).toHaveCount(1);
    // the same sheet opens on your own player: lock or hold first, then things to try
    await board.getByRole("button", { name: /^Your SG .*What if$/ }).click();
    await expect(sheet.getByRole("switch", { name: "Your SG locked" })).toHaveAttribute("aria-checked", "false");
    await expect(sheet.getByRole("button", { name: "Try other players too" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // closing pops the history entry the sheet pushed, asynchronously: let it land before the
    // next goto, or the goto is aborted (as in the axe test below)
    await page.waitForFunction(() => !window.history.state?.parquetSheet);
    // from the lock page, the This Week tab keeps it, badge hidden
    await page.goto("/lockin?assume=t0O");
    await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: /^Menu/ }).click();
    const weekTab = page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: /^Lock or Hold/ });
    await expect(weekTab).toHaveAttribute("href", "/?assume=t0O");
    await expect(weekTab).not.toContainText(/calls? open/);
    await page.keyboard.press("Escape");
    // a hand-typed token the board cannot honour is dropped (their SG has no games left; leading zero)
    await page.goto("/?assume=t1O,m01L");
    await expect(board.locator("[data-whatif-bar]")).toHaveCount(0);
    await page.goto("/?assume=t0O");
    await bar.getByRole("button", { name: "Reset" }).click();
    await page.waitForURL((u) => !u.search.includes("assume"), { waitUntil: "commit" });
    await expect(board.locator("[data-whatif-bar]")).toHaveCount(0);
    await expect(board.locator("[data-win-prob]")).toHaveText(before);
    expectNoConsoleErrors(guard);
  });

  test("what-if marks stay until changed: a plain visit to This Week or the lock board keeps them, Reset forgets them (D141)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/");
    const board = page.locator('[data-lockin-board="full"]');
    await board.getByRole("button", { name: /^Their PG .*What if$/ }).click();
    await page.getByRole("switch", { name: "Their PG locked" }).click();
    await page.getByRole("button", { name: "Keep on my board" }).click();
    await page.waitForURL(/assume=t0O/, { waitUntil: "commit" });
    await expect(board.locator("[data-whatif-bar]")).toContainText("1 assumed");
    // no ?assume= in the URL: the kept mark still applies, on Home and on the lock board
    await page.goto("/");
    await expect(board.locator("[data-whatif-bar]")).toContainText("1 assumed");
    await page.goto("/lockin");
    await expect(page.locator("[data-whatif-bar]").first()).toContainText("1 assumed");
    await page.locator("[data-whatif-bar]").first().getByRole("button", { name: "Reset" }).click();
    await page.waitForURL((u) => !u.search.includes("assume"), { waitUntil: "commit" });
    await page.goto("/");
    await expect(board.locator("[data-whatif-bar]")).toHaveCount(0);
    expectNoConsoleErrors(guard);
  });

  test("one tap on a call says you already locked him: the slot reads as locked and the call goes (D168)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin?tab=calls");
    const tap = page.getByRole("button", { name: "I already locked Cal at 35.0" });
    await openCall(page.locator("article.call-card").filter({ has: page.locator("button[data-already-locked]", { hasText: "I already locked Cal" }) }));
    await expect(tap).toBeVisible();
    await tap.click();
    await page.waitForURL(/assume=m2R/, { waitUntil: "commit" });
    // your own mark is a lock, not a what-if: lock wash with a ring, no pencil
    await expect(page.locator('[data-marked][data-slot-state="locked"]')).toHaveCount(1);
    await expect(page.getByRole("button", { name: "I already locked Cal at 35.0" })).toHaveCount(0);
    // D253: a mis-tap is one tap to take back
    await page.locator("[data-lock-undo]").getByRole("button", { name: "Undo" }).click();
    await page.waitForURL((u) => !u.search.includes("assume"), { waitUntil: "commit" });
    expectNoConsoleErrors(guard);
  });

  test("calls fold: one open at a time, the row stays under the thumb, and the pinned rail opens any of them (D257)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin");
    const cards = page.locator("article.call-card");
    const n = await cards.count();
    expect(n).toBeGreaterThan(1);
    const open = page.locator('details[name="lock-call"][open]');
    await expect(open).toHaveCount(1);
    await expect(cards.first().locator("[data-model-call]")).toBeVisible();
    // every closed call still answers: the lean, and the win chance each way
    for (const c of await cards.all()) await expect(c.locator("summary").first()).toContainText(/(lock|hold) · (marginal|moderate|clear)/);
    const last = cards.last().locator("summary").first();
    await last.scrollIntoViewIfNeeded();
    const y = (await last.boundingBox()).y;
    await last.click();
    await expect(cards.last().locator("[data-model-call]")).toBeVisible();
    await expect(open).toHaveCount(1);
    expect(Math.abs((await last.boundingBox()).y - y)).toBeLessThan(3);
    // the rail: one face per call, the open one marked; a tap opens a call just below it
    const rail = page.getByRole("navigation", { name: "Your calls" });
    await expect(rail.getByRole("button")).toHaveCount(n);
    await expect(rail.locator('[aria-current="true"]')).toHaveCount(1);
    await rail.getByRole("button").first().click();
    await expect(cards.first().locator("[data-model-call]")).toBeVisible();
    await expect(open).toHaveCount(1);
    const bar = await rail.boundingBox();
    await expect.poll(async () => (await cards.first().boundingBox()).y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    await expect(cards.first().locator("summary").first()).toBeInViewport();
    // the keyboard folds and unfolds too
    await cards.first().locator("summary").first().press("Enter");
    await expect(open).toHaveCount(0);
    expectNoConsoleErrors(guard);
  });

  test("one switch reads every call with their unknown scores locked or not, and the scoreboard says what it cannot know (D253)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin");
    await expect(page.locator("[data-lock-range]")).toContainText(/unknown score/);
    await expect(page.locator("[data-lock-range]")).not.toContainText("Checking");
    const duels = page.locator("[data-win-duel]");
    await expect(duels.first()).toHaveAttribute("data-win-duel", "open");
    // D257: the switch sits once above the calls, not in each card
    const flip = page.locator("[data-unknown-switch]");
    await expect(flip).toHaveCount(1);
    await flip.getByText("All locked").click();
    // every card follows the one switch
    for (const d of await duels.all()) await expect(d).toHaveAttribute("data-win-duel", "locked");
    await expect(duels.first().locator("[data-duel-move]")).toContainText(/Lock .+, hold .+/);
    await flip.getByText("Not locked").click();
    await expect(duels.last()).toHaveAttribute("data-win-duel", "open");
    expectNoConsoleErrors(guard);
  });

  test("trying a lock stays yours; saying what Sleeper shows is its own button, shared and undoable (D260)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    const posts = [];
    await page.route("**/api/lockin/locks", (r) => {
      if (r.request().method() === "POST") posts.push(r.request().postDataJSON());
      return r.fulfill({ json: { shared: false } });
    });
    await page.goto("/lockin");
    const row = page.locator('[data-duel-slot="2"]');
    const sheet = page.locator("dialog[open] [data-whatif-panel]");
    // a what-if, kept on the board: nothing leaves this phone
    await row.getByRole("button", { name: /^Your SF/ }).click();
    await sheet.getByRole("switch", { name: "Your SF locked" }).click();
    await sheet.getByRole("button", { name: "Keep on my board" }).click();
    await page.waitForURL(/assume=m2L/, { waitUntil: "commit" });
    expect(posts).toEqual([]);
    // it reads as a what-if, says what it hides, and offers nothing to "take back" (QA M1)
    await expect(row.locator("[data-marked]")).toHaveCount(0);
    await expect(page.locator("[data-calls-hidden]")).toContainText("1 call hidden by this");
    await row.getByRole("button", { name: /^Your SF/ }).click();
    await expect(sheet.getByRole("button", { name: /Not locked in Sleeper after all/ })).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: /I already locked this 35\.0 in Sleeper/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.locator("[data-whatif-bar]").getByRole("button", { name: "Reset" }).click();
    await page.waitForURL((u) => !u.search.includes("assume"), { waitUntil: "commit" });
    // the report: saved for the league, and one tap takes it back
    await row.getByRole("button", { name: /^Your SF/ }).click();
    await sheet.locator("[data-lock-report]").getByRole("button", { name: /I already locked this 35\.0 in Sleeper/ }).click();
    await page.waitForURL(/assume=m2R/, { waitUntil: "commit" });
    expect(posts.at(-1)).toMatchObject({ side: "mine", slot: 2, state: "locked" });
    await expect(row.locator("[data-marked]")).toHaveCount(1);
    await expect(page.locator("[data-whatif-bar]")).toHaveCount(0);
    await page.locator("[data-lock-undo]").getByRole("button", { name: "Undo" }).click();
    await page.waitForURL((u) => !u.search.includes("assume"), { waitUntil: "commit" });
    expect(posts.at(-1)).toMatchObject({ side: "mine", slot: 2, state: "clear" });
    expectNoConsoleErrors(guard);
  });

  test("a typed score that is not one changes nothing and cannot be kept (D260)", async ({ page }) => {
    await primeLens(page);
    await page.goto("/lockin");
    await page.locator('[data-duel-slot="2"]').getByRole("button", { name: /^Your SF/ }).click();
    const sheet = page.locator("dialog[open] [data-whatif-panel]");
    const box = sheet.getByRole("textbox", { name: "Your SF score" });
    for (const text of ["151", "1e2", "abc"]) {
      await box.fill("");
      await box.pressSequentially(text);
      await expect(box).toHaveAttribute("aria-invalid", "true");
      await expect(sheet).toContainText("Type a number from 0 to 150.");
      await expect(sheet).not.toContainText("locked at");
      await expect(sheet.getByRole("button", { name: /^(Done|Keep on my board)$/ })).toBeDisabled();
    }
    await box.fill("30,5");
    await expect(sheet).toContainText("locked at 30.5");
    await box.fill("150");
    await sheet.getByRole("button", { name: "Half a point less" }).click();
    await expect(sheet).toContainText("locked at 149.5");
    await sheet.getByRole("button", { name: "Back to what he has" }).click();
    await expect(box).toBeFocused();
    await expect(sheet.getByRole("button", { name: "Done" })).toBeEnabled();
  });

  test("the what-if sheet has no accessibility violations", async ({ page }) => {
    await primeLens(page);
    await page.goto("/lockin");
    await page.getByRole("button", { name: /^What if ?: lock players or try scores/ }).click();
    const panel = page.locator("dialog[open] [data-whatif-panel]");
    await panel.getByRole("button", { name: /Try a score/ }).first().click();
    await page.waitForTimeout(600);
    const r = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(axeList(r)).toEqual([]);
  });

  test("what-if panel: lock a slot at a typed score, see it on the tile and in the bar; Players tab and past games vs each opponent", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/");
    const before = await page.locator("[data-win-prob]").first().innerText();
    // D238: the what-if sits under the win chance it changes
    await page.getByRole("button", { name: /^What if ?: lock players or try scores/ }).click();
    const panel = page.locator("dialog[open] [data-whatif-panel]");
    const win = panel.locator("[data-scenario-win]");
    await expect(win).toHaveText(before);
    // D253: a dragged score answers inside the sheet at once, and leaves the page alone until it is kept
    const row = panel.locator('[data-scenario-slot="mine:0"]');
    await row.getByRole("button", { name: /Try a score/ }).click();
    const answered = page.waitForResponse((r) => r.url().includes("/api/lockin/scenario") && r.url().includes("m0L0") && r.ok());
    await row.getByRole("slider").fill("0");
    await answered;
    await expect(row).toContainText("locked at 0.0");
    await expect(page).not.toHaveURL(/assume=/);
    // a lock switch on their side, and back
    const theirs = panel.getByRole("switch", { name: "Their PG locked" });
    await expect(theirs).toHaveAttribute("aria-checked", "true");
    await theirs.click();
    await expect(theirs).toHaveAttribute("aria-checked", "false");
    await theirs.click();
    await expect(theirs).toHaveAttribute("aria-checked", "true");
    await panel.getByRole("button", { name: "Keep on my board" }).click();
    await expect(page).toHaveURL(/assume=m0L0(?:&|$)/);
    const bar = page.locator("[data-whatif-bar]");
    await expect(bar).toContainText(/locked at 0\.0 \(typed\)/);
    await expect(page.locator('[data-slot-state][data-assumed="locked"]').first()).toContainText("0.0");
    // the bar starts from the win chance the page showed before the assumption
    await expect(bar.locator("[data-whatif-change]")).toContainText(before.replace(/\s+/g, ""));
    // a bad score is refused in the tile sheet, a good one applies
    await page.goto("/lockin?tab=calls");
    // D232: the card keeps the call; who else could beat it and the lock lines are in his sheet
    await expect(page.locator("article.call-card [data-rivals], article.call-card [data-lock-lines]")).toHaveCount(0);
    await page.getByRole("button", { name: /Lock lines, who else could beat it, form/ }).first().click();
    const rivals = page.locator("dialog[open] [data-rivals]").first();
    await expect(rivals).toContainText(/If you let [\d.]+ go, who could beat it at/);
    await expect(rivals).toContainText(/his own games/);
    await expect(rivals).toContainText(/At least one of them beats [\d.]+: \d+%/);
    // D165: the score each remaining game must reach to be worth locking
    const lines = page.locator("dialog[open] [data-lock-lines]").first();
    await expect(lines).toContainText("Worth locking at");
    await expect(lines).toContainText(/Now: [\d.]+ on the table against a line of [\d.]+/);
    await expect(lines).toContainText(/any score|listed out|[\d.]+\+/);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // D233: the players' form sits under the nights grid on the Week tab
    await page.getByRole("tab", { name: "Week" }).click();
    const first = page.getByRole("button", { name: /Charts and past games$/ }).first();
    await expect(first).toBeVisible();
    await first.click();
    await page.locator("dialog[open]").getByRole("tab", { name: "Week" }).click();
    await expect(page.locator("dialog[open]")).toContainText("Past games vs this week's opponents");
    expectNoConsoleErrors(guard);
  });

  test("/lockin: every option in the win chance table, the lock history, and boom/bust in the player sheet", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin?tab=options");
    const board = page.locator('[data-lockin-board="full"]');
    await expect(board.locator("[data-matchup]")).toHaveAttribute("data-matchup", "win");
    // D233: the old Win % address opens Up next with the win chance table unfolded
    await expect(page.getByRole("tab", { name: /Up next/ })).toHaveAttribute("aria-selected", "true");
    const table = board.locator('[data-whatif="full"]');
    // one row per call, three cells each; exactly one cell per row is the model's call
    const rows = table.locator("tbody tr");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) await expect(row.locator('[data-whatif-row="plan"]')).toHaveCount(1);
    await expect(table.locator('[data-whatif-row="noise"]').first()).toContainText("≈ same");
    await expect(table).toContainText("Rough win chance by call");
    await expect(table.getByText("How far to trust these")).toBeVisible();
    await page.getByRole("tab", { name: /^History/ }).click();
    const history = board.locator("[data-lock-history]");
    await expect(history.getByRole("heading", { name: "Your lock history" })).toBeVisible();
    await expect(history).toContainText("points a week below the best game");
    // design principle 6: the definition moved into "How this is counted"
    await expect(history.getByText(/Points a week between what you banked/)).toBeHidden();
    await expect(history).toContainText(/n=\d+ slots? from \d+ weeks?/);
    await expect(history).toContainText("Locked before a bigger game");
    await expect(history).toContainText("Held past a bigger score");
    await expect(history).toContainText("How you play");
    // D221: a week's bar opens that week's split
    const week = history.locator("[data-lock-weeks] button").first();
    await week.click();
    await expect(week).toHaveAttribute("aria-expanded", "true");
    await expect(history.locator("[data-lock-week-detail]")).toBeVisible();
    await expect(history).not.toContainText(/mistake|too early|too long|should/i);
    // D147, D261: last week in two lines, above the lock history; the games are in the Film Room
    const review = board.locator("[data-week-review]");
    await expect(review.getByRole("heading", { name: "Week 3" })).toBeVisible();
    await expect(review.getByRole("link", { name: /Film Room/ })).toHaveAttribute("href", "/report-card?week=3");
    await expect(review).toContainText(/Won|Lost|Tied/);
    await expect(review).toContainText(/model's rule/);
    await expect(review).not.toContainText(/mistake|should/i);
    // D171: the scorecard, the app's own calls apart from the replayed rule
    const card = board.locator("[data-scorecard]");
    await expect(card.getByRole("heading", { name: "Scorecard" })).toBeVisible();
    // design principle 6: when recording began sits behind "How these are counted", not on the card
    await expect(card.locator("[data-scorecard-calls]")).not.toContainText(/Recording since/);
    await expect(card.getByText(/Recording since/)).toBeHidden();
    await expect(card.locator("[data-scorecard-season]")).toContainText(/Across 3 finished weeks/);
    await page.getByRole("tab", { name: /Up next/ }).click();
    const holden = await openCall(board.locator("#lk-lk02"));
    // win chances sit beside the lean (which rests on points) as information
    await expect(holden.locator("[data-win-compare]")).toContainText("Rough win chance");
    // D147: and what each branch needs to pass their projection
    await expect(holden.locator("[data-win-compare]")).toContainText(/They're projected at \d+/);
    await expect(holden.locator("[data-win-need]")).toHaveCount(2);
    await expect(holden.locator("[data-win-compare]")).toContainText(/if lock\s*\d+%/);
    await expect(holden.locator("[data-win-compare]")).not.toContainText("model leans");
    await holden.getByRole("button", { name: /Lock lines, who else could beat it, form/ }).click();
    const sheet = page.locator("dialog[open]");
    await expect(sheet.getByRole("heading", { name: "Boom or bust" })).toBeVisible();
    await expect(sheet.locator("[data-profile]")).toContainText(/Boom \d+% · [\d.]+\+ pts/);
    await expect(sheet.locator("[data-profile]")).toContainText(/Bust \d+% · under [\d.]+/);
    await expect(sheet.locator("[data-availability]")).toContainText(/\d+%/);
    expectNoConsoleErrors(guard);
  });

  test("no accessibility violations with the opponent sheet open", async ({ page }) => {
    await primeLens(page);
    await page.goto("/");
    // a click before hydration does nothing (no handler yet): click again until the sheet opens
    const trigger = page.locator("[data-matchup]").getByRole("button", { name: /^Synthetic Sixers.*Show their week$/ });
    await expect(async () => {
      if (!(await page.locator("dialog[open]").count())) await trigger.click();
      await expect(page.locator("dialog[open]")).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 20_000 });
    expect(axeList(await new AxeBuilder({ page }).analyze())).toEqual([]);
  });

  test("a roster with no matchup gets an explicit state", async ({ page }) => {
    await primeLens(page, 2);
    await page.goto("/lockin");
    await expect(page.locator("[data-lockin-board]")).toHaveAttribute("data-status", /no_matchup|in_season/);
  });

  test("no automated accessibility violations, with a player sheet open", async ({ page }) => {
    await primeLens(page);
    await page.goto("/lockin?open=lk02");
    await expect(page.locator("dialog[open]")).toBeVisible();
    expect(axeList(await new AxeBuilder({ page }).analyze())).toEqual([]);
    // D230: the Form tab's read (trend, three figures, the hit rate) and its bars
    const sheet = page.locator("dialog[open]");
    await sheet.getByRole("tab", { name: "Form" }).click();
    await expect(sheet.locator("[data-form-read]")).toContainText(/last 5/);
    await expect(sheet.locator("[data-form-hit]")).toContainText(/Beat the 31\.5 on the table in \d+ of \d+/);
    expect(axeList(await new AxeBuilder({ page }).analyze())).toEqual([]);
    await page.keyboard.press("Escape");
    // Closing pops the history entry the sheet pushed (components/ui/Sheet.jsx), and
    // history.back() is asynchronous: wait for it to land, or the next goto races it.
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.waitForFunction(() => !window.history.state?.parquetSheet);
    await page.goto("/");
    // QA round 4: axe ran before the page had settled (page-has-heading-one failed 3/5 runs while
    // the server HTML has the h1). Wait for This Week's URL (the lock page, D144) and its h1.
    await expect(page).toHaveURL(/\/(lockin)?$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(axeList(await new AxeBuilder({ page }).analyze())).toEqual([]);
  });
});
