import { describe, expect, it } from "vitest";
import { MIN_SLOTS, weekComponents } from "./week.js";
import { finishedWeeks, loadReportCard, pickWeek, readWeekIndex, weekFingerprint } from "./load.js";
import { REPORT_FIXTURE_LEAGUE_ID, reportFixtureFetchJson, reportFixtureLiveWeek, reportFixtureStandings, reportFixtureTrueMax } from "./fixture.js";
import { bandCounts, fallbackLabel, lockSub, ordinal, pctText, reportView, signedPts } from "./view.js";
import { datasetTrueMax, gradedTtl } from "./source.js";
import { weekReview } from "../lockin/review.js";
import { playerModel } from "../lockin/model.js";
import { slotFinalAt } from "../lockin/history.js";

const FIXTURE = { fetchJson: reportFixtureFetchJson, fetchLiveWeek: reportFixtureLiveWeek, fetchStandings: reportFixtureStandings, trueMaxFor: reportFixtureTrueMax, leagueId: REPORT_FIXTURE_LEAGUE_ID };
const fixtureLoad = (week = null, extra = {}) => loadReportCard({ ...FIXTURE, week, ...extra });

describe("finishedWeeks / pickWeek", () => {
  const league = { season: "2026", status: "in_season", settings: { playoff_week_start: 21 } };
  it("grades only weeks before the one in progress", () => {
    expect(finishedWeeks({ state: { season: "2026", week: 7 }, league })).toEqual([1, 2, 3, 4, 5, 6]);
    expect(finishedWeeks({ state: { season: "2026", week: 1 }, league })).toEqual([]);
  });
  it("stops at the regular season, and grades all of it once the league is complete", () => {
    expect(finishedWeeks({ state: { season: "2026", week: 23 }, league })).toHaveLength(20);
    expect(finishedWeeks({ state: { season: "2027", week: 2 }, league: { ...league, status: "complete" } })).toHaveLength(20);
    expect(finishedWeeks({ state: { season: "2027", week: 2 }, league })).toEqual([]);
  });
  it("defaults to the latest gradable week and refuses an ungradable request", () => {
    const weeks = [
      { week: 1, lock: false, bench: false },
      { week: 2, lock: true, bench: true },
      { week: 3, lock: true, bench: false },
    ];
    expect(pickWeek(weeks, null)).toEqual({ week: 3, requestedUngradable: false });
    expect(pickWeek(weeks, "2")).toEqual({ week: 2, requestedUngradable: false });
    expect(pickWeek(weeks, "1")).toEqual({ week: 3, requestedUngradable: true });
    expect(pickWeek([], null).week).toBeNull();
  });
});

describe("weekComponents", () => {
  const labels = ["PG", "SG", "SF", "PF"];
  const log = (pid, games) => games.map(([date, fp]) => ({ playerId: pid, season: "2026", week: 1, date, gameId: `${pid}-${date}`, sp: fp == null ? 0 : 1800, fp: fp ?? 0, complete: true }));
  // a, b and c finish on Thursday 22nd; d plays on into Sunday 25th
  const logs = new Map([
    ["a", log("a", [["2026-10-20", 40], ["2026-10-22", 10]])],
    ["b", log("b", [["2026-10-20", 12], ["2026-10-22", 30]])],
    ["c", log("c", [["2026-10-21", 20], ["2026-10-22", 22]])],
    ["d", log("d", [["2026-10-21", 15], ["2026-10-25", 25]])],
  ]);
  const matchups = [
    { roster_id: 1, starters: ["a", "b", "c", "d"], starters_points: [40, 30, 22, 15], points: 107 },
    { roster_id: 2, starters: ["a", "0", "0", "0"], starters_points: [10, 0, 0, 0], points: 10 },
  ];
  const trueMax = [
    [1, 130, 117, null],
    [2, 50, 40, null],
  ];
  const sunday = Date.parse("2026-10-25T23:00:00Z"); // Thursday's games over, Sunday's not
  const monday = Date.parse("2026-10-26T12:00:00Z"); // every game over
  const ref = (m) => weekReview({ matchup: m, labels, logs, season: "2026", week: 1, modelAt: (pid, d) => playerModel(logs.get(pid), d) });

  it("D157's slot test is lock history's: a game dated D is over by 09:00 UTC on D+1", () => {
    expect(slotFinalAt(logs.get("a"), "2026", 1, Date.parse("2026-10-23T08:59:00Z"))).toBe(false);
    expect(slotFinalAt(logs.get("a"), "2026", 1, Date.parse("2026-10-23T09:00:00Z"))).toBe(true);
    expect(slotFinalAt(logs.get("d"), "2026", 1, sunday)).toBe(false);
    expect(slotFinalAt(logs.get("d"), "2026", 1, null)).toBe(false);
    expect(slotFinalAt([], "2026", 1, monday)).toBe(false);
  });

  it("with an official total, both parts bank it and the rule is replayed over every slot", () => {
    const [one] = weekComponents({ matchups, takenAt: sunday, logs, labels, season: "2026", week: 1, trueMax, official: new Map([[1, 112]]) });
    const r = ref(matchups[0]);
    expect(one.lock).toEqual({ edge: Math.round((112 - r.modelBanked) * 10) / 10, banked: 112, modelBanked: r.modelBanked, source: "official", counted: 4, played: 4 });
    expect(one.bench).toEqual({ banked: 112, trueMax: 130, share: 112 / 130 });
    expect(one.copyGap).toBe(-5);
  });

  it("without one, the lock part counts only the copy's finished slots, per 7 slots, and there is no bench part", () => {
    const [one] = weekComponents({ matchups, takenAt: sunday, logs, labels, season: "2026", week: 1, trueMax });
    // a, b, c count (3 slots < MIN_SLOTS of 4): no lock part
    expect(MIN_SLOTS).toBe(4);
    expect(one).toMatchObject({ lock: null, lockMissing: "few_final_slots", bench: null, benchMissing: "no_official", copyGap: null });
    const [late] = weekComponents({ matchups, takenAt: monday, logs, labels, season: "2026", week: 1, trueMax });
    const r = ref(matchups[0]);
    expect(late.lock).toMatchObject({ source: "live", counted: 4, played: 4, banked: r.banked, modelBanked: r.modelBanked });
    expect(late.lock.edge).toBeCloseTo(((r.banked - r.modelBanked) * 7) / 4, 1);
    expect(late.bench).toBeNull();
  });

  it("a certified copy counts every slot", () => {
    const [one] = weekComponents({ matchups, takenAt: sunday, certified: true, logs, labels, season: "2026", week: 1, trueMax });
    expect(one.lock).toMatchObject({ source: "live", counted: 4 });
  });

  it("says why a part is missing", () => {
    const c = weekComponents({ matchups: [matchups[0]], takenAt: monday, logs, labels, season: "2026", week: 1, trueMax: [trueMax[0]], unread: new Set(["b"]), official: new Map([[1, 112], [2, 10]]), rosterIds: [1, 2] });
    expect(c[0]).toMatchObject({ lock: null, lockMissing: "log_unread" });
    expect(c[1]).toMatchObject({ lock: null, lockMissing: "no_live_copy", bench: null, benchMissing: "no_true_max" });
  });
});

describe("the sample league, end to end", () => {
  it("defaults to week 3: no official total, so every roster is graded on lock calls from finished slots", async () => {
    const d = await fixtureLoad();
    expect(d.status).toBe("ok");
    expect(d.weeks).toEqual([
      { week: 1, lock: true, bench: true },
      { week: 2, lock: true, bench: true },
      { week: 3, lock: true, bench: false },
    ]);
    expect(d.week).toBe(3);
    expect(d.officialWeek).toBe(false);
    expect(d.graded.rows).toHaveLength(14);
    expect(d.gaps).toEqual([]);
    expect(d.unread).toBe(0);
    expect(d.graded.rows.every((r) => r.overall?.basis === "lock")).toBe(true);
    expect(d.graded.rows.map((r) => r.overall.letter).sort().join("")).toBe("AABBBCCCCDDDFF");
  });

  it("grades week 2 on both parts from the official totals, with one roster short of each", async () => {
    const d = await fixtureLoad(2);
    expect(d.officialWeek).toBe(true);
    const by = new Map(d.graded.rows.map((r) => [r.rosterId, r]));
    expect(by.get(13).overall.basis).toBe("lock"); // no true max
    expect(by.get(14).overall.basis).toBe("lock"); // no official total: finished slots, no bench
    expect([...by.values()].filter((r) => r.overall.basis === "both")).toHaveLength(12);
    const c2 = d.components.find((c) => c.rosterId === 2);
    expect(c2.copyGap).toBe(-4);
    expect(c2.lock.banked).toBe(c2.bench.banked);
  });

  it("is deterministic and honours a requested week", async () => {
    const a = await fixtureLoad("1");
    const b = await fixtureLoad(1);
    expect(a.week).toBe(1);
    expect(a.graded).toEqual(b.graded);
    expect(a.graded.rows.every((r) => r.bench)).toBe(true);
  });

  it("never banks more than the true max", async () => {
    for (const w of [1, 2]) {
      const d = await fixtureLoad(w);
      for (const c of d.components) if (c.bench) expect(c.bench.share).toBeLessThanOrEqual(1);
    }
  });

  it("keys a graded week on what can still change, and keeps a finished week a day", async () => {
    const index = await readWeekIndex(FIXTURE);
    expect(weekFingerprint(index, 2)).toBe("2|2026-11-02T12:00:00Z|official|13");
    expect(weekFingerprint(index, 3)).toBe("3|2026-11-09T12:00:00Z|-|14");
    const d = await fixtureLoad(2);
    expect(gradedTtl({ ...d, newest: false })).toBe(24 * 60 * 60_000);
    expect(gradedTtl({ ...d, newest: true })).toBe(10 * 60_000);
    expect(gradedTtl({ ...d, gaps: [{}] })).toBe(60_000);
    expect(gradedTtl({ status: "unavailable" })).toBe(60_000);
  });
});

describe("reportView", () => {
  it("pins the viewer's grade in the hero and marks the row", async () => {
    const d = await fixtureLoad(2);
    const v = reportView(d, { meRosterId: 1, nameOf: (id) => `Team ${id}` });
    expect(v.rows).toHaveLength(14);
    expect(v.rows.filter((r) => r.mine).map((r) => r.rosterId)).toEqual([1]);
    expect(v.hero.letter).toMatch(/^[ABCDF]$/);
    expect(v.hero.lock.letter).toMatch(/^[ABCDF]$/);
    expect(v.hero.line).toMatch(/vs the lock rule · kept \d+% of true max$/);
    expect(v.hero.place).toMatch(/^\d+(st|nd|rd|th) of 14$/);
    expect(v.hero.lock.sub).toMatch(/^Banked \d+\.\d, the rule \d+\.\d$/);
    expect(v.counts.source).toBe("official");
  });

  it("marks only a real fallback row, and says once when a whole week has no official total", async () => {
    const w2 = reportView(await fixtureLoad(2), {});
    expect(w2.rows.filter((r) => r.fallback).map((r) => r.rosterId)).toEqual([14]);
    expect(w2.counts.fallbacks).toBe(1);
    const w3 = reportView(await fixtureLoad(3), { meRosterId: 1 });
    expect(w3.counts.source).toBe("live");
    expect(w3.rows.some((r) => r.fallback)).toBe(false);
    expect(w3.counts.liveSlots).toBe(98);
    expect(w3.hero.line).toMatch(/vs the lock rule$/);
    expect(w3.hero.lock.sub).toMatch(/^7 of 7 slots final · banked \d+\.\d, rule \d+\.\d$/);
    expect(w3.hero.bench.sub).toBe("no official total for this week alone");
  });

  it("prints a dash and the reason for a missing part", async () => {
    const d = await fixtureLoad(2);
    const v = reportView(d, { meRosterId: 13 });
    expect(v.hero.benchLetter).toBe("—");
    expect(v.hero.bench.sub).toBe("no true max on record for this week");
    expect(v.hero.basis).toBe("Graded on lock calls only");
    expect(v.rows.find((r) => r.rosterId === 13).meta).toMatch(/bench —$/);
  });

  it("has no hero without a team", async () => {
    const v = reportView(await fixtureLoad(), {});
    expect(v.hero).toBeNull();
    expect(v.rows.some((r) => r.mine)).toBe(false);
  });

  it("states figures, not verdicts (grades are this page's only exception, D181)", async () => {
    const v = reportView(await fixtureLoad(), { meRosterId: 2 });
    const all = JSON.stringify(v);
    expect(all).not.toMatch(/\b(winner|loser|should|mistake|great|poor|bad|good|best manager|worst)\b/i);
  });

  it("formats small things plainly", () => {
    expect(signedPts(6.24)).toBe("+6.2");
    expect(signedPts(-3.06)).toBe("−3.1");
    expect(signedPts(0.04)).toBe("even");
    expect(pctText(0.843)).toBe("84%");
    expect(ordinal(1)).toBe("1st");
    expect(ordinal(12)).toBe("12th");
    expect(ordinal(22)).toBe("22nd");
    expect(bandCounts(14)).toBe("A 2 · B 3 · C 4 · D 3 · F 2");
    expect(bandCounts(12)).toBe("A 2 · B 2 · C 4 · D 2 · F 2");
    expect(fallbackLabel({ lock: { source: "live" } }, true)).toBe("No official total: finished slots only");
    expect(fallbackLabel({ lock: { source: "live" } }, false)).toBeNull();
    expect(fallbackLabel({ lock: { source: "official" } }, true)).toBeNull();
    expect(lockSub({ source: "live", counted: 5, played: 7, banked: 80, modelBanked: 77.5 })).toBe("5 of 7 slots final · banked 80.0, rule 77.5");
  });
});

describe("datasetTrueMax reads the record it is given (D201)", () => {
  const rec = { builtAt: "2026-12-07", seasons: { 2026: { leagueId: "L1", weeks: { 7: [[1, 200, 190, 180]] } } } };
  it("finds a week the data branch's copy appended", () => {
    expect(datasetTrueMax("2026", 7, "L1", rec)).toEqual([[1, 200, 190, 180]]);
  });
  it("returns null for another league or a missing week", () => {
    expect(datasetTrueMax("2026", 7, "L2", rec)).toBeNull();
    expect(datasetTrueMax("2026", 8, "L1", rec)).toBeNull();
    expect(datasetTrueMax("2026", 7, "L1", null)).toBeNull();
  });
});
