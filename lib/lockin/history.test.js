import { describe, expect, it } from "vitest";
import { managerHistory, overBy } from "./history.js";
import { historyView } from "./matchupView.js";

// D157: lock history from the live copies
const g = (week, date, fp) => ({ season: "2026", week, date, sp: 1800, fp, complete: true });
const logs = new Map([
  ["a", [g(6, "2026-11-23", 33), g(6, "2026-11-25", 26.5), g(6, "2026-11-28", 22.5)]], // banked 22.5: held past 33
  ["b", [g(6, "2026-11-24", 30.5), g(6, "2026-11-29", 48.5)]], // banked 30.5: locked before 48.5
]);
const row = { roster_id: 6, starters: ["a", "b"], starters_points: [22.5, 30.5] };
const copy = (extra) => ({ week: 6, live: true, matchups: [row], ...extra });

describe("lock history from live copies (D157)", () => {
  it("takes a game dated D as over by 09:00 UTC on D+1", () => {
    expect(new Date(overBy("2026-11-29")).toISOString()).toBe("2026-11-30T09:00:00.000Z");
  });
  it("counts every slot of a certified copy, per 7 slots", () => {
    const h = managerHistory({ weeks: [copy({ certified: true, fetchedAt: "2026-11-29T20:00:00Z" })], rosterId: 6, logs, season: "2026" });
    expect(h).toMatchObject({ live: true, n: 1, slotsCounted: 2, slotsUnfinished: 0 });
    // 10.5 held too long + 18 locked early over 2 slots -> x 7/2
    expect(h.heldTooLongPerWeek).toBeCloseTo(36.8, 1);
    expect(h.lockedEarlyPerWeek).toBeCloseTo(63, 1);
  });
  it("counts a slot of an uncertified copy only once its games were over", () => {
    // taken Sunday 23:00 UTC: b plays Sunday night, a finished Saturday
    const h = managerHistory({ weeks: [copy({ fetchedAt: "2026-11-29T23:00:00Z" })], rosterId: 6, logs, season: "2026" });
    expect(h).toMatchObject({ slotsCounted: 1, slotsUnfinished: 1, heldTooLongPerWeek: 73.5, lockedEarlyPerWeek: 0 });
    const later = managerHistory({ weeks: [copy({ fetchedAt: "2026-11-30T10:00:00Z" })], rosterId: 6, logs, season: "2026" });
    expect(later).toMatchObject({ slotsCounted: 2, slotsUnfinished: 0 });
  });
  it("says which weeks have no live copy and needs three weeks' worth of slots", () => {
    const h = managerHistory({ weeks: [copy({ certified: true, fetchedAt: "2026-11-30T10:00:00Z" })], rosterId: 6, logs, season: "2026" });
    const v = historyView({ ...h, weeksWithoutCopy: [1, 2, 3] });
    expect(v).toMatchObject({ ok: false });
    expect(v.missing).toBe("Not enough yet: 2 slots from 1 week, 21 needed; Weeks 1-3 have no live copy.");
    expect(historyView({ n: 0, live: true, weeksWithoutCopy: [1, 2, 3], slotsCounted: 0 }).missing).toBe("Not enough weeks with a live copy yet: Weeks 1-3 have no live copy.");
  });
});

describe("the opponent's zero slots from live copies (D158)", async () => {
  const { seasonSignals } = await import("./matchup.js");
  it("counts zero slots only in live copies, per 7 slots, with empty slots from Sleeper's weeks", () => {
    const zlogs = new Map([
      ["a", [g(6, "2026-11-23", 33)]],
      ["b", [g(6, "2026-11-24", 0)]],
    ]);
    const live = [{ week: 6, live: true, certified: true, fetchedAt: "2026-11-30T10:00:00Z", matchups: [{ roster_id: 6, starters: ["a", "b", "a", "b", "a", "b", "a"], starters_points: [33, 0, 33, 0, 33, 0, 33] }] }];
    const sleeperWeeks = [{ week: 6, matchups: [{ roster_id: 6, starters: ["a", "0", "b"], starters_points: [33, 0, 12] }] }];
    const s = seasonSignals(sleeperWeeks, 6, { liveWeeks: live, logs: zlogs, season: "2026" });
    expect(s.emptyPerWeek).toBe(1);
    expect(s.zerosPerWeek).toBeCloseTo(3, 6);
    // no live copy: no zero count at all (Sleeper's re-served weeks undercount them)
    expect(seasonSignals(sleeperWeeks, 6).zerosPerWeek).toBeNull();
  });
});

describe("exact spans from the standings (D159)", () => {
  const logs2 = new Map([
    ["a", [g(1, "2026-10-21", 30), g(1, "2026-10-23", 40), g(2, "2026-10-28", 25)]],
    ["b", [g(1, "2026-10-22", 10), g(2, "2026-10-29", 20), g(2, "2026-10-31", 35)]],
  ]);
  const starters = { 1: ["a", "b"], 2: ["a", "b"] };
  it("counts points left exactly: starters' best games minus the official total", () => {
    // best: wk1 40 + 10, wk2 25 + 35 = 110; banked officially 95 -> 15 left over 4 slots
    const h = managerHistory({ weeks: [], rosterId: 6, logs: logs2, season: "2026", official: { runs: [{ from: 1, to: 2, banked: 95 }], startersOf: (w) => starters[w] } });
    expect(h).toMatchObject({ live: true, slotsCounted: 4, leftOnTablePerWeek: 26.3, lockedEarlyPerWeek: null, heldTooLongPerWeek: null });
    expect(h.byWeek).toEqual([expect.objectContaining({ week: 1, to: 2, official: true, slots: 4 })]);
    expect(h.official).toEqual([{ from: 1, to: 2, banked: 95, best: 110, slots: 4 }]);
  });
  it("leaves a span out when a starter's log is missing", () => {
    const h = managerHistory({ weeks: [], rosterId: 6, logs: new Map([["a", logs2.get("a")]]), season: "2026", official: { runs: [{ from: 1, to: 2, banked: 95 }], startersOf: (w) => starters[w] } });
    expect(h).toBeNull();
  });
});
