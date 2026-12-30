import { describe, expect, it } from "vitest";
import { callLogCovers, callOf, callSnapshot, gradeCalls, heldValue, officialSpans, sameCalls, scorecardView, seasonReplay } from "./callLog.js";

const desk = {
  status: "in_season",
  generatedAt: "2026-12-05T20:00:00.000Z",
  season: "2026",
  week: 7,
  rosterId: 6,
  displayTz: "America/New_York",
  cards: [
    { playerId: "p2", name: "Cal Reed", slotIndex: 2, banked: 35, stopping: { x: 35 }, decision: { action: "lock_now", deadline: "2026-12-06T00:30:00.000Z" }, lean: { value: "lock", confidence: "clear" } },
    { playerId: "p1", name: "Ada Fox", slotIndex: 1, banked: 12, decision: { action: "hold", deadline: "2026-12-06T00:00:00.000Z" }, lean: { value: "hold", confidence: "marginal" } },
    { playerId: "p3", name: "No Call", slotIndex: 3, banked: 20, decision: { action: null } },
  ],
};

describe("callSnapshot", () => {
  it("keeps the slots with a call, in slot order, as plain data", () => {
    const s = callSnapshot(desk);
    expect(s).toMatchObject({ at: desk.generatedAt, season: "2026", week: 7, rosterId: 6, tz: "America/New_York" });
    expect(s.calls.map((c) => [c.pid, c.slot, c.x, c.action, c.lean, c.conf])).toEqual([
      ["p1", 1, 12, "hold", "hold", "marginal"],
      ["p2", 2, 35, "lock_now", "lock", "clear"],
    ]);
  });
  it("is null outside the season", () => {
    expect(callSnapshot({ status: "offseason" })).toBeNull();
  });
  it("ignores the read time when comparing", () => {
    const a = callSnapshot(desk);
    expect(sameCalls(a, { ...a, at: "later" })).toBe(true);
    expect(sameCalls(a, { ...a, calls: a.calls.slice(1) })).toBe(false);
    expect(sameCalls(null, a)).toBe(false);
  });
});

describe("callOf and the log's first week", () => {
  it("reads lock now as lock, hold as hold, wait as its lean", () => {
    expect(callOf({ action: "lock_now" })).toBe("lock");
    expect(callOf({ action: "hold" })).toBe("hold");
    expect(callOf({ action: "wait", lean: "lock" })).toBe("lock");
    expect(callOf({ action: "wait", lean: null })).toBeNull();
  });
  it("never fetches weeks before the log began", () => {
    expect(callLogCovers("2026", 6)).toBe(false);
    expect(callLogCovers("2026", 7)).toBe(true);
    expect(callLogCovers("2027", 1)).toBe(true);
  });
});

const g = (date, fp, complete = true) => ({ season: "2026", week: 7, date, fp, sp: fp == null ? 0 : 1, complete });

describe("heldValue", () => {
  it("takes tonight's score when it is his last game", () => {
    expect(heldValue([g("2026-12-05", 25)], () => null, "p")).toBe(25);
  });
  it("without a model, holds through a game he plays and locks before one he misses", () => {
    expect(heldValue([g("2026-12-05", 10), g("2026-12-06", 30)], () => null, "p")).toBe(30);
    expect(heldValue([g("2026-12-05", 10), g("2026-12-06", null)], () => null, "p")).toBe(10);
  });
});

describe("gradeCalls", () => {
  const tip = "2026-12-06T00:30:00.000Z"; // 7:30 PM Eastern on 5 Dec
  const entry = (at, action, lean, x = 35) => ({ at, week: 7, calls: [{ pid: "p2", name: "Cal Reed", x, action, lean, deadline: tip }] });
  it("grades the call standing at the last record before the tip", () => {
    const logs = new Map([["p2", [g("2026-12-05", 18)]]]);
    const r = gradeCalls({ entries: [entry("2026-12-05T23:00:00Z", "hold", "hold"), entry("2026-12-06T00:10:00Z", "lock_now", "lock"), entry("2026-12-06T01:00:00Z", "hold", "hold")], logs, season: "2026", modelAt: () => null });
    expect(r.n).toBe(1);
    expect(r.decided[0]).toMatchObject({ call: "lock", x: 35, held: 18, right: true, edge: 17 });
    expect(r.right).toBe(1);
  });
  it("counts a hold right when holding banked more, and a lock wrong then", () => {
    const logs = new Map([["p2", [g("2026-12-05", 40)]]]);
    expect(gradeCalls({ entries: [entry("2026-12-06T00:00:00Z", "hold", "hold")], logs, season: "2026", modelAt: () => null }).decided[0]).toMatchObject({ right: true, edge: 5 });
    expect(gradeCalls({ entries: [entry("2026-12-06T00:00:00Z", "lock_now", "lock")], logs, season: "2026", modelAt: () => null }).decided[0]).toMatchObject({ right: false, edge: -5 });
  });
  it("grades a score once however often its deadline moves, and never against its own game (D263)", () => {
    // 22.0 came on 5 Dec; the first deadline was a teammate's tip that same night, the next his own on the 7th
    const late = { ...entry("2026-12-06T00:00:00Z", "hold", "hold", 22) };
    const moved = { at: "2026-12-07T20:00:00Z", week: 7, calls: [{ ...late.calls[0], deadline: "2026-12-08T00:30:00.000Z" }] };
    const logs = new Map([["p2", [g("2026-12-05", 22), g("2026-12-07", 30)]]]);
    const r = gradeCalls({ entries: [late, moved], logs, season: "2026", week: 8, modelAt: () => null });
    expect(r.decided).toHaveLength(1);
    expect(r.decided[0]).toMatchObject({ x: 22, held: 30, right: true });
    expect(gradeCalls({ entries: [late], logs, season: "2026", week: 8, modelAt: () => null }).decided[0].held).toBe(30);
  });
  it("leaves a week still going pending, and an exact tie out of the record", () => {
    const logs = new Map([["p2", [g("2026-12-05", 35)]]]);
    const one = (over) => gradeCalls({ entries: [entry("2026-12-05T20:00:00Z", "hold", "hold", 35.5)], logs, season: "2026", modelAt: () => null, ...over });
    expect(one({ week: 7 })).toMatchObject({ n: 0, pending: 1 });
    expect(one({ week: 8 })).toMatchObject({ n: 1, right: 0 });
    const tie = new Map([["p2", [g("2026-12-03", 35), g("2026-12-05", 35)]]]);
    expect(gradeCalls({ entries: [entry("2026-12-04T20:00:00Z", "hold", "hold")], logs: tie, season: "2026", week: 8, modelAt: () => null })).toMatchObject({ n: 0, even: 1 });
  });
  it("waits for final games and skips players without a log", () => {
    const pending = gradeCalls({ entries: [entry("2026-12-06T00:00:00Z", "hold", "hold")], logs: new Map([["p2", [g("2026-12-05", 40, false)]]]), season: "2026", modelAt: () => null });
    expect(pending).toMatchObject({ n: 0, pending: 1 });
    expect(gradeCalls({ entries: [entry("2026-12-06T00:00:00Z", "hold", "hold")], logs: new Map(), season: "2026", modelAt: () => null })).toMatchObject({ n: 0, ungradable: 1 });
  });
});

describe("calls a bench player's start decides (D283)", () => {
  const reuse = { verdict: "reuse", ownDeadline: "2026-12-08T00:30:00-05:00", value: 27.1, by: { playerId: "t2", name: "Bo Lane", at: "2026-12-05T19:00:00-05:00" }, takers: [{ playerId: "t9", pBeat: 0.3 }, { playerId: "t2", pBeat: 0.4 }] };
  const withReuse = (r) => callSnapshot({ ...desk, cards: [{ ...desk.cards[0], reuse: r }] }).calls[0];
  it("logs the verdict and who, never a figure that drifts; other calls are written as before", () => {
    expect(withReuse(reuse).reuse).toEqual({ v: "reuse", own: "2026-12-08T00:30:00-05:00", by: { id: "t2", name: "Bo Lane" }, takers: ["t2", "t9"] });
    const plain = JSON.stringify(callSnapshot(desk).calls[1]);
    expect(JSON.stringify(withReuse({ ...reuse, verdict: "wait", by: null }))).toBe(plain);
    expect(JSON.stringify(withReuse(null))).toBe(plain);
    expect(JSON.stringify(withReuse({ ...reuse, value: 30, takers: [...reuse.takers].reverse() }))).toBe(JSON.stringify(withReuse(reuse)));
  });

  const early = "2026-12-06T00:00:00.000Z"; // 7 PM Eastern on the 5th
  const own = "2026-12-08T00:30:00.000Z";
  const call = (at, action, deadline, by = null) => ({ at, week: 7, calls: [{ pid: "p2", name: "Cal Reed", x: 26, action, lean: action === "hold" ? "hold" : "lock", deadline, ...(by ? { reuse: { v: action === "hold" ? "reuse" : "lock", own, by: { id: by, name: "Bo Lane" }, takers: [by] } } : {}) }] });
  const logs = new Map([["p2", [g("2026-12-04", 26), g("2026-12-07", 50)]], ["t2", [g("2026-12-05", 20)]]]);
  const grade = (entries, over = {}) => gradeCalls({ entries, logs, season: "2026", week: 8, modelAt: () => null, ...over });
  it("grades the call on the bench player's games, not the holder's", () => {
    expect(grade([call("2026-12-05T23:00:00Z", "hold", early, "t2")]).decided).toMatchObject([{ call: "hold", x: 26, held: 20, right: false, edge: -6, by: "Bo Lane" }]);
    expect(grade([call("2026-12-05T23:00:00Z", "lock_now", early, "t2")]).decided).toMatchObject([{ call: "lock", held: 20, right: true, edge: 6 }]);
  });
  it("a later call on the same score does not replace the one standing at its deadline", () => {
    const r = grade([call("2026-12-05T23:00:00Z", "lock_now", early, "t2"), call("2026-12-06T01:00:00Z", "hold", own)]);
    expect(r.decided.map((d) => [d.call, d.held])).toEqual([["lock", 20], ["hold", 50]]);
  });
  it("a deadline that moved before it came was never the one to act on", () => {
    expect(grade([call("2026-12-05T22:00:00Z", "lock_now", early, "t2"), call("2026-12-05T23:00:00Z", "hold", own)]).decided.map((d) => d.held)).toEqual([50]);
    expect(grade([call("2026-12-05T22:00:00Z", "hold", own), call("2026-12-05T23:00:00Z", "lock_now", early, "t2")]).decided.map((d) => d.held)).toEqual([20]);
  });
  it("without the bench player's games there is nothing to grade", () => {
    expect(grade([call("2026-12-05T23:00:00Z", "hold", early, "t7")])).toMatchObject({ n: 0, ungradable: 1 });
  });
});

describe("seasonReplay and the scorecard view", () => {
  it("adds the weeks and counts who was ahead", () => {
    const s = seasonReplay([{ week: 2, banked: 200, modelBanked: 204, diff: 4 }, null, { week: 1, banked: 190, modelBanked: 188, diff: -2 }]);
    expect(s).toMatchObject({ n: 2, diff: 2, ruleAhead: 1, youAhead: 1 });
    expect(s.weeks.map((w) => w.week)).toEqual([1, 2]);
    expect(seasonReplay([])).toBeNull();
  });
  it("shows a count until enough calls are decided, then a hit rate", () => {
    const few = scorecardView({ calls: { n: 3, right: 2, edge: 4, pending: 1, decided: [] }, season: null, logStart: "2026-12-05", gradeMin: 15 });
    expect(few.calls.ready).toBe(false);
    expect(few.calls.headline).toBe("3 calls decided so far");
    expect(few.calls.sub).toBe("1 waiting on games");
    expect(few.calls.note).toMatch(/^Recording since Sat, Dec 5\. The hit rate shows from 15/);
    const decided = Array.from({ length: 16 }, (_, i) => ({ name: `P${i}`, call: "lock", x: 30, held: i < 4 ? 35 : 20, right: i >= 4, edge: i < 4 ? -5 : 10 }));
    const many = scorecardView({ calls: { n: 16, right: 12, edge: 100, decided }, season: { n: 1, diff: -3, ruleAhead: 0, youAhead: 1, weeks: [{ week: 1, diff: -3 }] }, logStart: "2026-12-05", gradeMin: 15 });
    expect(many.calls.headline).toBe("Right on 12 of 16 calls (75%)");
    expect(many.calls.misses).toHaveLength(3);
    expect(many.season.headline).toBe("Across 1 finished week, your calls banked +3.0 more than the rule.");
    expect(many.season.weeks[0]).toMatchObject({ text: "−3.0", tone: "you" });
    expect(many.season.note).toBe("The rule was ahead in 0 weeks, you in 1.");
    expect(many.calls.note).toBe("Recording since Sat, Dec 5.");
  });
});

describe("officialSpans (D263)", () => {
  it("grades a week with its own total alone, even after weeks without one (D270)", () => {
    const spans = officialSpans({ weeks: [1, 2, 3], reviewOf: () => ({ modelBanked: 200 }), total: (a, b) => (a === 3 && b === 3 ? 210 : a === 1 && b === 3 ? 600 : null) });
    expect(spans).toEqual([{ from: 3, week: 3, banked: 210, modelBanked: 200, diff: -10 }]);
  });
  const reviewOf = (w) => (w === 6 ? { modelBanked: 200, unread: 1 } : { modelBanked: 210 });
  it("grades weeks that share one official total together, and never from a week's own copy", () => {
    const totals = { "1-1": 205, "2-3": 431, "4-4": 190, "5-5": 200 };
    const spans = officialSpans({ weeks: [1, 2, 3, 4, 5, 6, 7], reviewOf: (w) => (w === 4 ? null : reviewOf(w)), total: (a, b) => totals[`${a}-${b}`] ?? null });
    expect(spans).toEqual([
      { from: 1, week: 1, banked: 205, modelBanked: 210, diff: 5 },
      { from: 2, week: 3, banked: 431, modelBanked: 420, diff: -11 },
      { from: 5, week: 5, banked: 200, modelBanked: 210, diff: 10 },
    ]);
    const s = seasonReplay(spans);
    expect(s).toMatchObject({ n: 4, diff: 4 });
    expect(scorecardView({ calls: null, season: s }).season.weeks.map((w) => w.week)).toEqual([1, "2-3", 5]);
  });
});
