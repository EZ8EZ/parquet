import { describe, expect, it } from "vitest";
import { frozenChanges, mergeRecord, recordProblem, unionRecords, weeksMissingActual, weeksToWrite } from "./record.js";
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";

const rows = (t, a = null) => [
  [1, t, t - 10, a],
  [2, t + 5, t - 5, a == null ? null : a + 1],
];
const rec = (weeks, extra = {}) => ({
  builtAt: "2026-11-30",
  slots: ["PG", "SG", "SF", "PF", "C", "UTIL", "UTIL"],
  seasons: { 2026: { leagueId: "1", regularWeeks: 20, owners: { 1: "a", 2: "b" }, weeks, ...extra } },
});
const fresh = (weeks, meta = {}) => ({ slots: ["PG", "SG", "SF", "PF", "C", "UTIL", "UTIL"], genesis: "2022", seasons: { 2026: { leagueId: "1", regularWeeks: 20, owners: { 1: "a", 2: "b" }, weeks, ...meta } } });

describe("the true max PF record (D182)", () => {
  it("the bundled record is well formed and reaches genesis", () => {
    expect(recordProblem(TRUE_MAX_PF)).toBeNull();
    expect(TRUE_MAX_PF.genesis).toBe("2022");
    expect(Object.keys(TRUE_MAX_PF.seasons)[0]).toBe("2022");
    for (const d of Object.values(TRUE_MAX_PF.seasons)) for (const w of Object.keys(d.weeks)) expect(d.written?.[w]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("appends a new week with the date it was written", () => {
    const { record, added } = mergeRecord(rec({ 1: rows(200) }), fresh({ 2: rows(210) }), { today: "2026-12-07", current: "2026" });
    expect(added).toEqual([{ season: "2026", week: 2 }]);
    expect(record.seasons[2026].weeks[2]).toEqual(rows(210));
    expect(record.seasons[2026].written).toEqual({ 1: "2026-11-30", 2: "2026-12-07" });
    expect(record.builtAt).toBe("2026-12-07");
    expect(recordProblem(record)).toBeNull();
  });

  it("never rewrites a written week: a different recomputation is reported as drift and kept as written", () => {
    const prev = rec({ 1: rows(200) });
    const { record, drift, added } = mergeRecord(prev, fresh({ 1: rows(190) }), { today: "2026-12-07", current: "2026" });
    expect(added).toEqual([]);
    expect(record.seasons[2026].weeks[1]).toEqual(rows(200));
    expect(drift.map((d) => d.rosterId)).toEqual([1, 2]);
    expect(record.builtAt).toBe("2026-11-30"); // nothing new: the build date stays
    expect(frozenChanges(prev, record)).toEqual([]);
  });

  it("fills a null banked value once, and never changes one already there", () => {
    const prev = rec({ 1: rows(200) });
    const one = mergeRecord(prev, fresh({ 1: rows(200, 150) }), { today: "2026-12-07", current: "2026" });
    expect(one.filled).toHaveLength(2);
    expect(one.record.seasons[2026].weeks[1][0][3]).toBe(150);
    expect(one.record.seasons[2026].actualAt).toEqual({ 1: "2026-12-07" });
    const two = mergeRecord(one.record, fresh({ 1: rows(200, 99) }), { today: "2026-12-08", current: "2026" });
    expect(two.filled).toHaveLength(0);
    expect(two.record.seasons[2026].weeks[1][0][3]).toBe(150);
    expect(frozenChanges(one.record, two.record)).toEqual([]);
  });

  it("rewrites written weeks only on --rebuild, keeps their banked values, and moves the epoch", () => {
    const prev = rec({ 1: rows(200, 150) });
    const { record, rewritten } = mergeRecord(prev, fresh({ 1: rows(190) }), { today: "2026-12-07", rebuild: true, current: "2026" });
    expect(rewritten).toEqual([{ season: "2026", week: 1 }]);
    expect(record.seasons[2026].weeks[1]).toEqual(rows(190, 150));
    expect(record.epoch).toBe("2026-12-07");
    expect(frozenChanges(prev, record)).toEqual([]); // a later epoch may move maxima
    const same = mergeRecord(prev, fresh({ 1: rows(200) }), { today: "2026-12-07", rebuild: true, current: "2026" });
    expect(same.rewritten).toEqual([]);
    expect(same.record.epoch).toBe("2026-11-30");
  });

  it("keeps weeks and seasons the run did not compute (append-only)", () => {
    const prev = { ...rec({ 1: rows(200) }), seasons: { ...rec({ 1: rows(200) }).seasons, 2025: rec({ 3: rows(180, 170) }).seasons[2026] } };
    const { record } = mergeRecord(prev, fresh({ 2: rows(210) }), { today: "2026-12-07", current: "2026" });
    expect(Object.keys(record.seasons)).toEqual(["2025", "2026"]);
    expect(Object.keys(record.seasons[2026].weeks)).toEqual(["1", "2"]);
  });

  it("a past season keeps its owners and only gains team names; the season in play follows the fresh read", () => {
    const prev = { ...rec({}), seasons: { 2025: { leagueId: "9", regularWeeks: 20, owners: { 1: "old" }, weeks: { 1: rows(200, 1) } }, 2026: rec({ 1: rows(200) }).seasons[2026] } };
    const f = { slots: prev.slots, seasons: { 2025: { leagueId: "9", regularWeeks: 20, owners: { 1: "new" }, teams: { 1: "Team One" }, weeks: {} }, 2026: { leagueId: "1", regularWeeks: 20, owners: { 1: "c" }, teams: { 1: "Now" }, weeks: {} } } };
    const { record } = mergeRecord(prev, f, { today: "2026-12-07", current: "2026" });
    expect(record.seasons[2025].owners[1]).toBe("old");
    expect(record.seasons[2025].teams[1]).toBe("Team One");
    expect(record.seasons[2026].owners[1]).toBe("c");
  });

  it("flags a frozen week that changed, went missing or lost its banked value", () => {
    const prev = rec({ 1: rows(200, 150), 2: rows(210) });
    expect(frozenChanges(prev, rec({ 1: rows(201, 150), 2: rows(210) }))).toHaveLength(2);
    expect(frozenChanges(prev, rec({ 1: rows(200, 150) }))).toEqual(["2026 week 2: dropped"]);
    expect(frozenChanges(prev, rec({ 1: rows(200), 2: rows(210) }))).toHaveLength(2);
    expect(frozenChanges(prev, rec({ 1: rows(200, 150), 2: rows(210, 100), 3: rows(220) }))).toEqual([]);
  });

  it("writes only finished weeks it does not hold, or every finished week on a rebuild", () => {
    const season = rec({ 1: rows(200), 2: rows(200) }).seasons[2026];
    const done = (w) => w !== 4;
    expect(weeksToWrite(season, 5, done)).toEqual([3, 5]);
    expect(weeksToWrite(season, 5, done, { rebuild: true })).toEqual([1, 2, 3, 5]);
    expect(weeksToWrite(undefined, 2, () => true)).toEqual([1, 2]);
    expect(weeksMissingActual(rec({ 1: rows(200, 5), 2: rows(200) }).seasons[2026])).toEqual([2]);
  });

  it("the app shows the union of the bundled and kept copies; a malformed kept copy is ignored", () => {
    const bundled = rec({ 1: rows(200), 2: rows(210) });
    const kept = { ...rec({ 1: rows(200, 150), 2: rows(210), 3: rows(220) }), builtAt: "2026-12-07" };
    const u = unionRecords(bundled, kept);
    expect(Object.keys(u.seasons[2026].weeks)).toEqual(["1", "2", "3"]);
    expect(u.seasons[2026].weeks[1][0][3]).toBe(150);
    expect(u.builtAt).toBe("2026-12-07");
    // a backfill on main the job has not seen yet still shows
    const main = { ...rec({ 1: rows(200), 2: rows(210), 3: rows(220), 4: rows(230) }), builtAt: "2026-12-08" };
    expect(Object.keys(unionRecords(main, kept).seasons[2026].weeks)).toEqual(["1", "2", "3", "4"]);
    expect(unionRecords(bundled, { nope: 1 })).toBe(bundled);
    expect(unionRecords(bundled, null)).toBe(bundled);
    // a rebuild (later epoch) leads: its maxima win where both copies hold the week
    const rebuilt = { ...rec({ 1: rows(190) }), epoch: "2026-12-09", builtAt: "2026-12-09" };
    expect(unionRecords(bundled, rebuilt).seasons[2026].weeks[1][0][1]).toBe(190);
    expect(recordProblem(u)).toBeNull();
  });

  it("refuses malformed records", () => {
    expect(recordProblem(null)).toBe("not an object");
    expect(recordProblem({ ...rec({ 1: rows(200) }), builtAt: "soon" })).toBe("builtAt");
    expect(recordProblem(rec({ 1: [[1, 200, 190, null]] }))).toMatch(/rows/);
    expect(recordProblem(rec({ 1: [[1, 200, 190, null], [1, 200, 190, null]] }))).toMatch(/roster id/);
    expect(recordProblem(rec({ 1: rows(200) }, { written: { 2: "2026-12-01" } }))).toMatch(/written 2/);
  });
});
