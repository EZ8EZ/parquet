import { describe, expect, it } from "vitest";
import { weekComponents } from "./week.js";
import { finishedWeeks, loadReportCard, pickWeek } from "./load.js";
import { REPORT_FIXTURE_LEAGUE_ID, reportFixtureFetchJson, reportFixtureLiveWeek, reportFixtureTrueMax } from "./fixture.js";
import { bandCounts, copyGapLabel, ordinal, pctText, reportView, signedPts } from "./view.js";
import { weekReview } from "../lockin/review.js";
import { playerModel } from "../lockin/model.js";

const fixtureLoad = (week = null, extra = {}) =>
  loadReportCard({ fetchJson: reportFixtureFetchJson, fetchLiveWeek: reportFixtureLiveWeek, trueMaxFor: reportFixtureTrueMax, leagueId: REPORT_FIXTURE_LEAGUE_ID, week, ...extra });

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
  const labels = ["PG", "SG"];
  const log = (pid, games) => games.map(([date, fp]) => ({ playerId: pid, season: "2026", week: 1, date, gameId: `${pid}-${date}`, sp: fp == null ? 0 : 1800, fp: fp ?? 0, complete: true }));
  const logs = new Map([
    ["a", log("a", [["2026-10-20", 40], ["2026-10-22", 10]])],
    ["b", log("b", [["2026-10-20", 12], ["2026-10-22", 30]])],
  ]);
  const matchups = [
    { roster_id: 1, starters: ["a", "b"], starters_points: [40, 30], points: 70 },
    { roster_id: 2, starters: ["a", "0"], starters_points: [10, 0], points: 10 },
  ];
  const trueMax = [
    [1, 80, 70, null],
    [2, 50, 40, null],
  ];

  it("takes the lock part from the History tab's replay, unchanged", () => {
    const [one] = weekComponents({ matchups, logs, labels, season: "2026", week: 1, trueMax });
    const ref = weekReview({ matchup: matchups[0], labels, logs, season: "2026", week: 1, modelAt: (pid, d) => playerModel(logs.get(pid), d) });
    expect(one.lock.banked).toBe(ref.banked);
    expect(one.lock.modelBanked).toBe(ref.modelBanked);
    expect(one.lock.edge).toBeCloseTo(-ref.diff, 9);
  });

  it("takes the bench part as banked over true max", () => {
    const c = weekComponents({ matchups, logs, labels, season: "2026", week: 1, trueMax });
    expect(c[0].bench).toEqual({ banked: 70, source: "live", trueMax: 80, share: 70 / 80 });
    expect(c[1].bench.share).toBeCloseTo(0.2, 9);
  });

  it("prefers the official week total and reports the copy's gap from it", () => {
    const c = weekComponents({ matchups, logs, labels, season: "2026", week: 1, trueMax, official: new Map([[1, 75]]) });
    expect(c[0].bench).toMatchObject({ banked: 75, source: "official" });
    expect(c[0].copyGap).toBe(-5);
    expect(c[1].copyGap).toBeNull();
  });

  it("says why a part is missing", () => {
    const c = weekComponents({ matchups: [matchups[0]], logs, labels, season: "2026", week: 1, trueMax: [trueMax[0]], unread: new Set(["b"]), rosterIds: [1, 2] });
    expect(c[0].lock).toBeNull();
    expect(c[0].lockMissing).toBe("log_unread");
    expect(c[1]).toMatchObject({ lock: null, lockMissing: "no_live_copy", bench: null, benchMissing: "no_live_copy" });
    const noMax = weekComponents({ matchups, logs, labels, season: "2026", week: 1, trueMax: null });
    expect(noMax[0]).toMatchObject({ bench: null, benchMissing: "no_true_max" });
  });
});

describe("the sample league, end to end", () => {
  it("grades all fourteen rosters in the latest finished week", async () => {
    const d = await fixtureLoad();
    expect(d.status).toBe("ok");
    expect(d.weeks.map((w) => w.week)).toEqual([1, 2, 3]);
    expect(d.week).toBe(3);
    expect(d.graded.rows).toHaveLength(14);
    expect(d.gaps).toEqual([]);
    expect(d.unread).toBe(0);
    // roster 13 has no true max in week 3: graded on lock calls only
    const r13 = d.graded.rows.find((r) => r.rosterId === 13);
    expect(r13.bench).toBeNull();
    expect(r13.overall.basis).toBe("lock");
    expect(d.graded.rows.filter((r) => r.overall).map((r) => r.overall.letter).sort().join("")).toBe("AABBBCCCCDDDFF");
  });

  it("is deterministic and honours a requested week", async () => {
    const a = await fixtureLoad("2");
    const b = await fixtureLoad(2);
    expect(a.week).toBe(2);
    expect(a.graded).toEqual(b.graded);
    expect(a.graded.rows.every((r) => r.bench)).toBe(true);
  });

  it("never banks more than the true max", async () => {
    for (const w of [1, 2, 3]) {
      const d = await fixtureLoad(w);
      for (const c of d.components) if (c.bench) expect(c.bench.share).toBeLessThanOrEqual(1);
    }
  });
});

describe("reportView", () => {
  it("pins the viewer's grade in the hero and marks the row", async () => {
    const d = await fixtureLoad();
    const v = reportView(d, { meRosterId: 1, nameOf: (id) => `Team ${id}` });
    expect(v.rows).toHaveLength(14);
    expect(v.rows.filter((r) => r.mine).map((r) => r.rosterId)).toEqual([1]);
    expect(v.hero.letter).toMatch(/^[ABCDF]$/);
    expect(v.hero.lock.letter).toMatch(/^[ABCDF]$/);
    expect(v.hero.line).toMatch(/vs the lock rule · kept \d+% of true max$/);
    expect(v.hero.place).toMatch(/^\d+(st|nd|rd|th) of 14$/);
  });

  it("prints a dash and the reason for a missing part", async () => {
    const d = await fixtureLoad();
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
    expect(copyGapLabel(-59.5)).toBe("Copy short of final by 59.5");
    expect(copyGapLabel(32)).toBe("Copy over final by 32.0");
    expect(copyGapLabel(0.2)).toBeNull();
    expect(copyGapLabel(null)).toBeNull();
  });
});
