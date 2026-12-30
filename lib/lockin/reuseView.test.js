import { describe, expect, it } from "vitest";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";
import { marks20 } from "./marks20.js";
import { boardUntil, callRows, winTable } from "./matchupView.js";
import { afterTip, passedLine, reuseView } from "./reuseView.js";

const tz = "America/New_York";
const today = "2026-12-29";
const at = (h, m = "00") => `2026-12-29T${h}:${m}:00-05:00`;
const ms = (iso) => Date.parse(iso);
const oko = { playerId: "ok", name: "Ony Okon", at: at(19), gamesLeft: 3, pBeat: 0.51, pLock: 0.34, status: null, moves: [] };
const wil = { playerId: "wi", name: "Cal Wils", at: at(20), gamesLeft: 3, pBeat: 0.62, pLock: 0.4, status: "Questionable", moves: [{ playerId: "su", name: "Jay Sugg", from: "UTIL", to: "PG" }, { playerId: "x", name: "Jam Murr", from: "PG", to: "BN" }] };
const own = "2026-12-31T15:00:00-05:00";
// the best option (Wils, 8:00) is not the one who sets the clock (Okon, 7:00)
const reuse = (over = {}) => ({ verdict: "lock", confidence: "moderate", x: 25, value: 22.1, gain: -2.9, deadline: at(19), ownDeadline: own, returns: true, winIfLock: 0.84, winIfReuse: 0.76, winReal: true, takers: [wil, oko], by: { playerId: "ok", name: "Ony Okon", at: at(19) }, passed: [], ...over });
const card = (over, rest = {}) => ({ playerId: "x", name: "Jam Murr", reuse: reuse(over), decision: { kind: "lock_or_hold", action: "wait", deadline: at(19) }, ...rest });
const view = (over, now = at(18), rest) => reuseView(card(over, rest), { tz, today, nowMs: ms(now) });

describe("reuseView", () => {
  it("names the player whose tip is the deadline, never the best option with another player's tip", () => {
    const v = view();
    expect(v).toMatchObject({ pick: "lock", lead: "Okon", title: "Lock by 6:55 PM", headline: "Lock by 6:55 PM, or start Okon", line: "By 6:55 PM, or start Okon", tipLine: "Okon tips 7:00 PM", at: at(19) });
    expect(v.options.map((o) => o.last)).toEqual(["Okon", "Wils"]);
    // why the lower odds are named: their tip comes first
    expect(v.options.map((o) => [o.beatPct, o.tip])).toEqual([["51%", "7 PM"], ["62%", "8 PM"]]);
  });
  it("a clear lock has nobody to set an earlier deadline, so it is an ordinary call", () => {
    expect(view({ confidence: "clear", by: null, deadline: own })).toBeNull();
  });
  it("never rounds a chance to 0% or 100% beside marks that say otherwise", () => {
    expect(view({ takers: [{ ...oko, pBeat: 0.999, pLock: 0.001 }] }).options[0]).toMatchObject({ beatPct: "99%", lockPct: "1%" });
    expect(view({ takers: [{ ...oko, pBeat: 1, pLock: 0 }] }).options[0]).toMatchObject({ beatPct: "100%", lockPct: "0%" });
  });
  it("says to start them when giving the score up is worth more", () => {
    expect(view({ verdict: "reuse", value: 28.1 })).toMatchObject({ pick: "sub", title: "Start Okon by 6:55 PM", headline: "Start Okon by 6:55 PM, or lock 25.0", gapText: "3.1" });
  });
  it("a marginal call names the time, not the answer", () => {
    for (const verdict of ["lock", "reuse"]) expect(view({ verdict, confidence: "marginal" })).toMatchObject({ close: true, title: "Decide by 6:55 PM" });
  });
  it("says now in the last five minutes, and nothing once the tip has gone", () => {
    expect(view({}, at(18, "57"))).toMatchObject({ urgent: true, title: "Lock now", headline: "Lock now, or start Okon", line: "Lock now, or start Okon" });
    expect(view({}, at(19, "01"))).toBeNull();
  });
  it("is null with nothing earlier to decide", () => {
    expect(view({ verdict: "wait" })).toBeNull();
    expect(view({ takers: [], by: null })).toBeNull();
    expect(view({ value: null })).toBeNull();
    for (const c of [null, {}, { reuse: null }]) expect(reuseView(c)).toBeNull();
  });
  it("lists the lineup moves without the player giving up the spot", () => {
    expect(view().options[1]).toMatchObject({ status: "Questionable", beatPct: "62%", first: "Tonight", moves: [{ last: "Sugg", from: "UTIL", to: "PG" }] });
  });
  it("offers the player's own games only when they could come back", () => {
    const rest = { gamesLeft: 2, rivals: { options: [{ role: "self", pBeat: 0.35 }] } };
    expect(view({}, at(18), rest).options.at(-1)).toMatchObject({ self: true, beatPct: "35%", lock: null });
    expect(view({ returns: false }, at(18), rest).options.some((o) => o.self)).toBe(false);
  });
  it("prints win chance only with both figures", () => {
    expect(view().win).toEqual({ lock: 0.84, hold: 0.76, real: true });
    expect(view({ winIfReuse: null }).win).toBeNull();
  });
});

describe("afterTip", () => {
  it("a minute after the tip the call goes back to the player's own next game", () => {
    const c = afterTip(card(), ms(at(19, "01")));
    expect(c.reuse).toBeNull();
    expect(c.decision).toMatchObject({ deadline: own, deadlineBy: null });
  });
  it("leaves a call alone before the tip, and a wait always", () => {
    for (const [c, t] of [[card(), at(18)], [card({ verdict: "wait" }), at(23)], [{ decision: {} }, at(23)]]) expect(afterTip(c, ms(t))).toBe(c);
  });
});

it("one quiet line for who is not an option", () => {
  expect(passedLine([{ name: "Al Braz", reason: "out" }, { name: "Bo Wagl", reason: "low" }, { name: "Cy Reid", reason: "needed" }])).toBe("Not options: Reid (used elsewhere), Wagl (adds little)");
  expect(passedLine(["A B", "A C", "A D"].map((name) => ({ name, reason: "low" })))).toBe("Not options: B, C +1 (adds little)");
  expect(passedLine([{ name: "Al Braz", reason: "out" }, { name: "Bo Pete", reason: "out" }, { name: "Cy Wagl", reason: "low" }])).toBe("Not options: Wagl (adds little), Braz +1 (out)");
  expect(passedLine([])).toBeNull();
});

it("marks never round a chance to none or all", () => {
  expect([0, 0.01, 0.5, 0.99, 1, null, 2].map(marks20)).toEqual([0, 1, 10, 19, 20, null, null]);
});

describe("on the board", () => {
  const board = (r, now) => ({
    status: "in_season", generatedAt: now, today, league: { tz }, slots: [], model: {},
    cards: [card(r, { slotIndex: 0, slotLabel: "PG", urgencyRank: 0, hazards: [], lean: { value: "lock", confidence: "moderate" }, banked: 25 })],
  });
  it("the row, its deadline and the next refresh all follow the tip that sets the clock", () => {
    const b = board({}, at(18));
    const [row] = callRows(b);
    expect(row).toMatchObject({ title: "Lock by 6:55 PM, or start Okon", deadline: at(19), triggers: [], leanPrefix: null });
    expect(row.win).toMatchObject({ lockPct: "84%", holdPct: "76%", other: "sub" });
    expect(ms(boardUntil(b))).toBe(ms(at(19)));
  });
  it("the win table offers the panel's own choice and figure, never a hold beside it", () => {
    const o = (kind, winProb, id = "x") => ({ kind, playerId: id, winProb, id: `${kind}:${id}` });
    const whatIf = { baseline: 0.84, options: [o("lock", 0.84), o("wait", 0.84), o("reuse", 0.76), o("hold", 0.7)] };
    const table = (r, w = whatIf) => winTable({ ...board(r, at(18)), whatIf: w }).rows[0];
    expect(table({})).toMatchObject({ plan: "lock", others: [{ key: "reuse", pct: "76%" }] });
    expect(table({ verdict: "reuse" }, { ...whatIf, baseline: 0.76 })).toMatchObject({ plan: "reuse", others: [{ key: "lock", pct: "84%" }] });
    // the change is the gap between the whole percentages shown
    expect(table({}, { baseline: 0.847, options: [o("lock", 0.847), { ...o("reuse", 0.813), delta: -3.4 }] }).others[0]).toMatchObject({ pct: "81%", label: "−4" });
    // nobody sets an earlier deadline: the ordinary choices
    expect(table({ by: null }).others.map((c) => c.key)).toContain("hold");
  });
  it("the minute after, the row is due at the player's own game", () => {
    const [row] = callRows(board({}, at(19, "01")));
    expect(row.reuse).toBeNull();
    expect(row.deadline).toBe(own);
    expect(row.title).not.toMatch(/6:55|7:00|Okon/);
  });
});

it("starts nobody in place of a score the board says to lock, and says a sub once", async () => {
  const desk = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW });
  const starts = callRows(desk).filter((r) => r.replaces);
  expect(starts.length).toBeGreaterThan(0);
  const s = starts[0];
  const set = (over) => ({ ...desk, cards: desk.cards.map((c) => (c.playerId === s.replaces ? { ...c, urgencyRank: 0, reuse: reuse({ deadline: s.deadline, by: { playerId: s.playerId, name: s.name, at: s.deadline }, takers: [{ ...oko, playerId: s.playerId, name: s.name, at: s.deadline }], ...over }) } : c)) });
  for (const verdict of ["lock", "reuse"]) expect(callRows(set({ verdict })).filter((r) => r.replaces === s.replaces)).toEqual([]);
});
