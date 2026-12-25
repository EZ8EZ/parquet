import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { expectNoConsoleErrors, primeLens, watchConsole } from "./helpers";
import { LEAN_RECORD } from "../lib/lockin/index.js";
import { signedPts } from "../lib/lockin/view.js";

/** D262: a call is a row on the page; a tap opens his sheet with the decision at its top. Returns the sheet. */
async function openCall(row) {
  const sheet = row.page().locator("dialog[open]");
  // a tap before hydration does nothing (no handler yet): tap again until the sheet opens
  await expect(async () => {
    if (!(await sheet.count())) await row.getByRole("button", { name: /Show details$/ }).click();
    await expect(sheet.locator("[data-call-top]")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  return sheet;
}

/** Closing a sheet pops the history entry it pushed, asynchronously: wait for that to land. */
async function closeSheet(page) {
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.waitForFunction(() => !window.history.state?.parquetSheet);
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
    await expect(page.getByRole("tab", { name: "Season" })).toBeInViewport({ ratio: 0.95 });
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
    await expect(board.locator('[data-call="then_start"]').first()).toContainText(/Ike Novak.*Start at C/);
    // D262: the row settles an easy call by itself: the lean and the two numbers it turns on
    const holden = board.locator("#lk-lk02");
    await expect(holden).toContainText(/31\.5\s*now/);
    await expect(holden).toContainText(/[\d.]+\s*if held/);
    await expect(holden).toContainText(/(At the deadline: m|M)odel leans (lock|hold) · (marginal|moderate|clear)/);
    // the sheet: the call, the pair, the hold drawn, the odds, then the evidence; no tabs
    const sheet = await openCall(holden);
    await expect(sheet.getByRole("heading", { name: "Bryce Holden" })).toBeVisible();
    await expect(sheet.getByRole("tab")).toHaveCount(0);
    await expect(sheet.locator("[data-model-call]")).toContainText(/if not already locked/i);
    await expect(sheet.locator("[data-call-pair]")).toContainText(/Now\s*31\.5[\s\S]*If held, on average\s*[\d.]+/);
    await expect(sheet.locator("[data-line-odds]")).toContainText(/\d+ of 20 endings beat 31\.5/);
    const top = async (sel) => (await sheet.locator(sel).first().boundingBox()).y;
    const ys = [await top("[data-model-call]"), await top("[data-call-pair]"), await top("[data-line-odds]"), await top("[data-score-line] [role=slider]")];
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    // everything the call rests on is above the footer on a phone, without a scroll
    await expect(sheet.locator("[data-line-odds]")).toBeInViewport({ ratio: 1 });
    // D278: another score can be tried against the same endings, by key or by touch, and put back
    const line = sheet.getByRole("slider", { name: "Compare with another score" });
    const odds = async () => Number((await sheet.locator("[data-line-odds]").innerText()).match(/(\d+) of 20/)[1]);
    const now = await odds();
    await line.press("End");
    expect(await odds()).toBe(0);
    await sheet.getByRole("button", { name: "Back to 31.5" }).click();
    expect(await odds()).toBe(now);
    const box = await line.locator("svg").first().boundingBox();
    await page.mouse.click(box.x + 4, box.y + box.height / 2);
    expect(await odds()).toBeGreaterThan(now);
    await sheet.getByRole("button", { name: "Back to 31.5" }).click();
    // the evidence, closed, each row already saying its answer
    const last = sheet.locator('[data-fact="last"]');
    await expect(last.locator("summary")).toContainText(/Last 15\s*\d+ of \d+ beat 31\.5/);
    await last.locator("summary").click();
    // D279: one picture, no tabs. Choosing a game moves the words and every row's number with it
    const rows = last.locator("[data-game-rows]");
    for (const stat of ["Minutes", "Points", "Rebounds"]) await expect(rows).toContainText(stat);
    const before = await last.locator("[data-strip-readout]").innerText();
    await rows.locator("button").first().click();
    await expect(last.locator("[data-strip-readout]")).not.toHaveText(before);
    await rows.locator("button").last().click();
    // a reason lights its own games and says what he scored in them
    const why = last.locator("[data-reasons] button").first();
    await why.click();
    await expect(why).toHaveAttribute("aria-pressed", "true");
    await expect(last.locator("[data-reason-says]")).toContainText(/a game in these|He scored/);
    await why.click();
    await expect(last.locator("[data-strip-readout]")).toContainText(/\d+ pts · \d+ reb/);
    await expect(sheet.locator("[data-games-ahead] li").first()).toContainText(/(vs|at) [A-Z]{3}/);
    // D268: how soft each opponent is, and its pace
    await expect(sheet.locator("[data-games-ahead] li").first()).toContainText(/(soft|tough|neutral) matchup.*(fastest|slowest) pace/i);
    await sheet.getByRole("button", { name: /Overtime game/ }).first().click();
    await expect(sheet.locator("[data-strip-readout]")).toContainText("Overtime game");
    await sheet.locator('[data-fact="opponents"] summary').click();
    await expect(sheet.locator("[data-opponent-history]")).toContainText("Not used in the forecast");
    // the faces switch calls and start the next one at its top
    const faces = sheet.getByRole("navigation", { name: "Your calls" });
    await expect(faces.locator('[aria-current="true"]')).toContainText("Bryce Holden");
    await faces.getByRole("button", { name: /^Cal/ }).click();
    await expect(sheet.getByRole("heading", { level: 2 })).toHaveText(/^Cal/);
    await expect(sheet.locator("[data-model-call]")).toBeInViewport();
    await closeSheet(page);
    // the back button closes an open sheet and stays on the page
    await openCall(holden);
    await page.goBack();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // the open tab stays in the URL without a round trip (D169), so the back button keeps it
    await expect(page).toHaveURL(/\/lockin\?tab=next$/);
    await page.getByRole("tab", { name: "Week" }).click();
    await expect(page.getByRole("table", { name: /games left this week/ })).toBeVisible();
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
    const sheet = await openCall(page.locator("article.call-card").first());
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
    // each lock-or-hold call is a row with the model's lean; the rough win chance both ways is in his sheet
    await expect(panel).toContainText(/(At the deadline: m|M)odel leans (lock|hold) · (marginal|moderate|clear)/);
    // the bench move the hero's win chance assumes is a call too, with its decide-by time and condition
    const move = panel.locator('[data-call="then_start"]').first();
    await expect(move).toContainText(/Ike Novak.*Start at C/);
    await expect(panel.getByRole("heading", { name: /By Fri 7:25 PM · tips 7:30/ })).toBeVisible();
    await expect(move).toContainText(/Only if Brandt finishes under 16\.9/);
    for (const name of ["Up next", "Week", "Season"]) await expect(page.getByRole("tab", { name: new RegExp(`^${name}`) })).toBeVisible();
    const sheet = await openCall(panel.locator("article.call-card").first());
    await expect(sheet.locator("[data-win-answer]")).toContainText(/\d+% lock · \d+% hold|about the same/);
    await closeSheet(page);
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
    const row = page.locator("article.call-card").filter({ hasText: "Cal Rivers" });
    const sheet = await openCall(row);
    const tap = sheet.getByRole("button", { name: "I locked 35.0" });
    await expect(tap).toBeInViewport();
    await tap.click();
    await page.waitForURL(/assume=m2R/, { waitUntil: "commit" });
    // your own mark is a lock, not a what-if: lock wash with a ring, no pencil
    await expect(page.locator('[data-marked][data-slot-state="locked"]')).toHaveCount(1);
    // the sheet closed on its own, the call is gone, and the board under it says so
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(row).toHaveCount(0);
    // D253: a mis-tap is one tap to take back
    await page.locator("[data-lock-undo]").getByRole("button", { name: "Undo" }).click();
    await page.waitForURL((u) => !u.search.includes("assume"), { waitUntil: "commit" });
    expectNoConsoleErrors(guard);
  });

  test("one order everywhere: the pinned line opens the soonest call, and the faces in his sheet follow the page (D262)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin");
    const cards = page.locator("article.call-card");
    const n = await cards.count();
    expect(n).toBeGreaterThan(1);
    // every row answers on its own: the lean and both numbers, nothing to unfold
    for (const c of await cards.all()) await expect(c).toContainText(/(lock|hold) · (marginal|moderate|clear)[\s\S]*now[\s\S]*if held/i);
    await expect(cards.locator("details")).toHaveCount(0);
    const pinned = page.locator("[data-next-call]");
    await expect(pinned.getByRole("timer")).toHaveText(/^in \d/);
    // it stays under the header as the page scrolls
    await cards.last().scrollIntoViewIfNeeded();
    await expect(pinned).toBeInViewport();
    const sheet = await openCall(pinned);
    const faces = sheet.getByRole("navigation", { name: "Your calls" }).getByRole("button");
    await expect(faces).toHaveCount(n);
    const names = await cards.evaluateAll((els) => els.map((e) => e.id));
    for (let i = 0; i < n; i++) {
      await faces.nth(i).click();
      await expect(faces.nth(i)).toHaveAttribute("aria-current", "true");
      const title = await sheet.getByRole("heading", { level: 2 }).innerText();
      await expect(page.locator(`[id="${names[i]}"]`)).toContainText(title);
      await expect(sheet.locator("[data-call-top]")).toHaveCount(1);
    }
    await closeSheet(page);
    expectNoConsoleErrors(guard);
  });

  test("one switch reads every call with their unknown scores locked or not, and the scoreboard says what it cannot know (D253, D262)", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin");
    await expect(page.locator("[data-lock-range]")).toContainText(/unknown score/);
    await expect(page.locator("[data-lock-range]")).not.toContainText("Checking");
    const sheet = await openCall(page.locator("article.call-card").first());
    const duel = sheet.locator("[data-win-duel]");
    await sheet.locator("[data-win-answer]").click();
    await expect(duel).toHaveAttribute("data-win-duel", "open");
    // D262: the switch sits with the win chance it changes, and holds for every call
    const flip = sheet.locator("[data-unknown-switch]");
    await flip.getByText(/^(All locked|Locked)$/).click();
    await expect(duel).toHaveAttribute("data-win-duel", "locked");
    await expect(sheet.locator("[data-duel-move]")).toContainText(/Lock .+, hold .+/);
    await expect(sheet.locator("[data-win-answer]")).toContainText("if theirs are locked");
    await sheet.getByRole("navigation", { name: "Your calls" }).getByRole("button").last().click();
    await expect(sheet.locator("[data-win-answer]")).toContainText("if theirs are locked");
    await sheet.locator("[data-win-answer]").click();
    await flip.getByText("Not locked").click();
    await expect(duel).toHaveAttribute("data-win-duel", "open");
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
    await page.locator("[data-scoreboard]").getByRole("button", { name: /^Your SG .*What if$/ }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Try other players too" }).click();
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
    // D263: any player opens it, and every other slot is one more tap
    await page.locator("[data-scoreboard]").getByRole("button", { name: /^Your SG .*What if$/ }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Try other players too" }).click();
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
    // who else could fill the slot, and the score each game left is worth locking at, are in his sheet
    const sheet = await openCall(page.locator("article.call-card").first());
    await expect(sheet.locator('[data-fact="also"] summary')).toContainText(/^Also at /);
    await expect(sheet.locator("[data-line-odds]")).toContainText(/of 20 endings beat/);
    await expect(sheet.locator("[data-score-line]")).toContainText(/lock if he scores [\d.]+\+|score stands|listed out|takes the slot/);
    await closeSheet(page);
    // D264: the Week tab is the seven slots by the nights left; the bench opens in place, a name opens his panel
    await page.getByRole("tab", { name: "Week" }).click();
    const plan = page.locator("[data-week-plan]");
    await expect(plan.locator("[data-week-row]")).toHaveCount(7);
    await plan.getByRole("button", { name: /^Bench/ }).click();
    expect(await plan.locator('[data-week-row="BN"]').count()).toBeGreaterThan(0);
    await plan.getByRole("button", { name: /Show details$/ }).first().click();
    await page.locator('dialog[open] [data-fact="opponents"] summary').click();
    await expect(page.locator("dialog[open] [data-opponent-history]")).toBeVisible();
    expectNoConsoleErrors(guard);
  });

  test("/lockin: every option on the win chance line, the season against the rule, and the win chance in his sheet", async ({ page }) => {
    const guard = watchConsole(page);
    await primeLens(page);
    await page.goto("/lockin?tab=options");
    const board = page.locator('[data-lockin-board="full"]');
    await expect(board.locator("[data-matchup]")).toHaveAttribute("data-matchup", "win");
    // D233: the old Win % address opens Up next with the win chance table unfolded
    await expect(page.getByRole("tab", { name: /Up next/ })).toHaveAttribute("aria-selected", "true");
    const table = board.locator('[data-whatif="full"]');
    // D280: one line for following every call, and a dot for each single change to it
    const rows = table.locator("[data-whatif-player]");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) expect(await row.locator("[data-whatif-row]").count()).toBeGreaterThan(0);
    await expect(table.locator('[data-whatif-row="noise"]').first()).toContainText("≈ same");
    await expect(table.locator("[data-whatif-base]")).toContainText(/Every call followed\s*\d+%/);
    await expect(table.getByText("How far to trust these")).toBeVisible();
    await page.getByRole("tab", { name: /^Season/ }).click();
    // D271: the season on one line, me against each opponent, then me against the lock rule
    const book = board.locator("[data-season-run]");
    const line = book.getByRole("slider", { name: "Week of the season" });
    await expect(book).toContainText("2–1");
    await expect(line).toHaveAttribute("aria-valuetext", /^Week 3 · won, .+, you \d+\.\d, them 151\.0$/);
    await expect(book.locator("[data-season-readout]").getByRole("link")).toHaveAttribute("href", "/report-card?week=3");
    // dragging moves the week, and does not swipe the tab away
    await line.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await line.boundingBox();
    const spot = (w) => [box.x + (box.width * (w - 0.5)) / 20, box.y + box.height / 2];
    await page.mouse.move(...spot(3));
    await page.mouse.down();
    await page.mouse.move(...spot(8), { steps: 5 });
    await page.mouse.up();
    await expect(line).toHaveAttribute("aria-valuetext", /^Week 8 · projected/);
    await line.press("Home");
    await expect(line).toHaveAttribute("aria-valuenow", "1");
    await line.press("ArrowRight");
    await expect(line).toHaveAttribute("aria-valuetext", /^Week 2 · lost/);
    await line.press("End");
    await book.getByText("Locks", { exact: true }).click();
    // the rule has played weeks only
    await expect(line).toHaveAttribute("aria-valuemax", "3");
    await expect(line).toHaveAttribute("aria-valuetext", /^Week 3, .+, you \d+\.\d, the rule \d+\.\d$/);
    await expect(book).toContainText("vs the lock rule, 3 weeks");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width)).toBe(true);
    // Back from a week's film keeps the week and the view
    await line.press("ArrowLeft");
    await book.locator("[data-season-readout]").getByRole("link").click();
    await expect(page).toHaveURL(/\/report-card\?week=2/);
    await page.goBack();
    await expect(line).toHaveAttribute("aria-valuetext", /^Week 2, /);
    await expect(board.locator("[data-season-calls]").getByRole("heading", { name: "Parquet's calls" })).toBeVisible();
    // design principle 6: how it is counted, and since when, sit one tap away
    await expect(board.getByText(/Recording since/)).toBeHidden();
    await expect(book).not.toContainText(/mistake|too early|too long|should/i);
    await page.getByRole("tab", { name: /Up next/ }).click();
    const sheet = await openCall(board.locator("#lk-lk02"));
    // win chances sit under the lean (which rests on points) as information
    await sheet.locator("[data-win-answer]").click();
    const win = sheet.locator("[data-win-compare]");
    // D147: and what each branch needs to pass their projection
    await expect(win).toContainText(/They're projected at \d+/);
    await expect(sheet.locator("[data-win-need]")).toHaveCount(2);
    await expect(win).toContainText(/if lock\s*\d+%/);
    await expect(win).not.toContainText("model leans");
    await expect(sheet.locator("[data-win-duel]")).toContainText("Rough");
    await sheet.locator('[data-fact="method"] summary').click();
    await expect(sheet.locator('[data-fact="method"]')).toContainText(`${signedPts(LEAN_RECORD.gainPerTeamWeek)} points per team-week`);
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
    // D262: every evidence row unfolded, the bars and the switch included
    const sheet = page.locator("dialog[open]");
    await expect(sheet.locator('[data-fact="last"]')).toBeVisible();
    for (const row of await sheet.locator("details > summary").all()) await row.click();
    await expect(sheet.locator("[data-strip-readout]")).toBeVisible();
    await page.waitForTimeout(400);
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
