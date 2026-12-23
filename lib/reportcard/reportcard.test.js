import { describe, expect, it } from "vitest";
import { MIN_SLOTS, weekComponents } from "./week.js";
import { finishedWeeks, loadReportCard, pickWeek, readWeekIndex, weekFingerprint } from "./load.js";
import { REPORT_FIXTURE_LEAGUE_ID, reportFixtureFetchJson, reportFixtureLiveWeek, reportFixtureStandings, reportFixtureTrueMax } from "./fixture.js";
import { ordinal, ranksOf, reportView, resultLine, signedPts, slotStory } from "./view.js";
import { bankedFacts, filmReport, filmSlots, weekMoments } from "./film.js";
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
    expect(d.components).toHaveLength(14);
    expect(d.gaps).toEqual([]);
    expect(d.unread).toBe(0);
    expect(d.gradedCount).toBe(14);
    expect(d.components.every((c) => c.lock?.source === "live" && !c.bench)).toBe(true);
  });

  it("grades week 2 on both parts from the official totals, with one roster short of each", async () => {
    const d = await fixtureLoad(2);
    expect(d.officialWeek).toBe(true);
    const by = new Map(d.components.map((c) => [c.rosterId, c]));
    expect(by.get(13).bench).toBeNull(); // no true max
    expect(by.get(14).lock.source).toBe("live"); // no official total: finished slots, no bench
    expect(d.components.filter((c) => c.lock?.source === "official" && c.bench)).toHaveLength(12);
    const c2 = d.components.find((c) => c.rosterId === 2);
    expect(c2.copyGap).toBe(-4);
    expect(c2.lock.banked).toBe(c2.bench.banked);
  });

  it("is deterministic and honours a requested week", async () => {
    const a = await fixtureLoad("1");
    const b = await fixtureLoad(1);
    expect(a.week).toBe(1);
    expect(a.components).toEqual(b.components);
    expect(a.components.every((c) => c.bench)).toBe(true);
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

describe("the film (D261)", () => {
  const g = (date, fp) => ({ season: "2026", week: 1, date, fp: fp ?? 0, sp: fp == null ? 0 : 1800, complete: true });
  const logs = new Map([
    ["a", [g("2026-10-20", 40), g("2026-10-22", 10)]],
    ["b", [g("2026-10-20", 12), g("2026-10-22", 30)]],
    ["c", [g("2026-10-21", 20), g("2026-10-22", null)]],
  ]);
  const args = { starters: ["a", "b", "c"], logs, season: "2026", week: 1 };
  const film = (official, lockedScore = () => null) => {
    const facts = bankedFacts({ ...args, official, lockedScore });
    const review = weekReview({ matchup: { starters: args.starters, starters_points: [10, 30, 0] }, labels: ["PG", "SG", "SF"], logs, season: "2026", week: 1, modelAt: () => null, lockedScore: (p) => facts.get(p)?.proved ?? null });
    return filmSlots({ review, facts, logs, season: "2026", week: 1 });
  };

  it("names the banked game when only one set of locks makes the official total", () => {
    // 40 + 30 + 20 = 90 only one way
    const [a, b, c] = film(90);
    expect(a.you).toEqual({ score: 40, game: 0 });
    expect(b.you).toEqual({ score: 30, game: 1 });
    expect(c.you).toEqual({ score: 20, game: 0 });
    // no model here, so the rule always rides to the last game: 10, 30, and the 0 of a night off
    expect(a.swing).toBe(30);
    expect(c.rule).toEqual({ score: 0, game: 1 });
  });

  it("claims nothing when several fit, and marks every game it could be", () => {
    // 10 + 30 + 20 = 60 and 40 + 0 + 20 no; 40 + 12 + ... : 60 fits 10/30/20 only, 52 fits 40/12/0 and nothing else
    expect(film(60).every((s) => s.you)).toBe(true);
    const twins = new Map([...logs, ["b", [g("2026-10-20", 40), g("2026-10-22", 10)]]]);
    const t = { ...args, starters: ["a", "b"], logs: twins };
    const facts = bankedFacts({ ...t, official: 50 });
    const review = weekReview({ matchup: { starters: ["a", "b"], starters_points: [10, 40] }, labels: ["PG", "SG"], logs: twins, season: "2026", week: 1, modelAt: () => null });
    const slots = filmSlots({ review, facts, logs: twins, season: "2026", week: 1 });
    expect(slots.map((s) => [s.you, s.swing, s.split, s.maybe])).toEqual([[null, null, null, [0, 1]], [null, null, null, [0, 1]]]);
    // a recorded lock settles both
    expect(bankedFacts({ ...t, official: 50, lockedScore: (p) => (p === "a" ? 40 : null) }).get("b").proved).toBe(10);
    // one that cannot fit is dropped, not believed
    expect(bankedFacts({ ...t, official: 80, lockedScore: (p) => (p === "a" ? 10 : null) }).get("a").proved).toBe(40);
  });

  it("without an official total only a recorded lock is named", () => {
    const [a, b] = film(null, (p) => (p === "a" ? 40 : null));
    expect(a.you.score).toBe(40);
    expect(b.you).toBeNull();
    expect(b.maybe).toEqual([0, 1]);
  });

  it("finds the league's two biggest swings among the known games", () => {
    const s = (playerId, swing) => ({ playerId, swing });
    const m = weekMoments([{ rosterId: 1, slots: [s("x", 4), s("y", -2)] }, { rosterId: 2, slots: [s("z", 11), s("w", null)] }]);
    expect([m.up.rosterId, m.up.slot.playerId, m.down.slot.playerId]).toEqual([2, "z", "y"]);
    expect(weekMoments([{ rosterId: 1, slots: [s("x", 0)] }])).toEqual({ up: null, down: null });
  });

  it("takes a manager's word only for a score that fits the week, and gives it back", () => {
    const slot = { games: [{ fp: 40 }, { fp: 10 }, { fp: null }], maybe: [0, 2], reported: false };
    expect(filmReport(slot, 40)).toEqual({ state: "locked", score: 40 });
    expect(filmReport(slot, 0)).toEqual({ state: "locked", score: 0 });
    expect(filmReport(slot, 10)).toEqual({ error: "does_not_fit" });
    expect(filmReport(slot, null)).toEqual({ error: "nothing_to_clear" });
    expect(filmReport({ ...slot, maybe: [], reported: true }, null)).toEqual({ state: "clear" });
    expect(filmReport(undefined, 40)).toEqual({ error: "no_player" });
  });

  it("the sample league's proved slots and rule add up to the week's exact figure", async () => {
    for (const w of [1, 2]) {
      const d = await fixtureLoad(w);
      for (const c of d.components.filter((x) => x.lock?.source === "official" && x.film.length && x.film.every((s) => s.you))) {
        expect(c.film.reduce((t, s) => t + s.swing, 0)).toBeCloseTo(c.lock.edge, 1);
      }
      for (const c of d.components.filter((x) => x.ladder.banked != null && x.ladder.starterMax != null)) expect(c.ladder.starterMax).toBeGreaterThanOrEqual(c.ladder.rule);
    }
  });
});

describe("reportView", () => {
  it("opens one team's film and marks the viewer's row", async () => {
    const v = reportView(await fixtureLoad(2), { teamId: 3, meRosterId: 1 });
    expect(v.rows).toHaveLength(14);
    expect(v.rows.filter((r) => r.mine).map((r) => r.rosterId)).toEqual([1]);
    expect(v.rows.filter((r) => r.open).map((r) => r.rosterId)).toEqual([3]);
    expect(v.film.place).toMatch(/^\d+(st|nd|rd|th) of 14$/);
    expect(v.film.ladder.map((l) => l.id)).toEqual(["banked", "rule", "starters", "lineup"]);
    expect(v.film.foeId).toBe(4);
    expect(v.film.result.text).toMatch(/^(Won|Lost|Tied) \d+\.\d to \d+\.\d$/);
    expect(v.live).toBeNull();
    // best against the rule first
    const edges = v.rows.map((r) => r.edge);
    expect(edges).toEqual([...edges].sort((a, b) => b - a));
  });

  it("flags the one roster without an official total, and says once when a whole week has none", async () => {
    expect(reportView(await fixtureLoad(2)).rows.filter((r) => r.fallback).map((r) => r.rosterId)).toEqual([14]);
    const w3 = reportView(await fixtureLoad(3), { teamId: 1 });
    expect(w3.live).toEqual({ slots: 98, played: 98 });
    expect(w3.rows.some((r) => r.fallback)).toBe(false);
    expect(w3.film.result).toBeNull();
    expect(w3.film.ladder.some((l) => l.id === "banked")).toBe(false);
  });

  it("has no film without a team", async () => {
    expect(reportView(await fixtureLoad()).film).toBeNull();
  });

  it("states figures, not verdicts", async () => {
    const all = JSON.stringify(reportView(await fixtureLoad(2), { teamId: 2, meRosterId: 2 }));
    expect(all).not.toMatch(/\b(winner|loser|should|mistake|great|poor|bad|good|best manager|worst)\b/i);
  });

  it("says when following the rule changes the result, and only then", () => {
    expect(resultLine(160, 170, 175)).toEqual({ text: "Lost 160.0 to 170.0", tone: "lost", flip: "The rule's locks would have won it" });
    expect(resultLine(180, 170, 165).flip).toBe("The rule's locks would have lost it");
    expect(resultLine(160, 170, 165).flip).toBeNull();
    expect(resultLine(160, 170, null).flip).toBeNull();
    expect(resultLine(null, 170, 165)).toBeNull();
  });

  it("tells one slot's story, and admits what Sleeper hides", () => {
    const split = { date: "2026-10-20", x: 40, k: 1, hold: 25, model: "lock", you: "hold" };
    expect(slotStory({ split, you: { score: 10 }, rule: { score: 40 } })).toEqual(["Tue: 40.0 on the table, 1 game left worth 25.0 if held. The rule locks; you held.", "You banked 10.0, the rule 40.0."]);
    expect(slotStory({ split, you: { score: 10 }, rule: { score: 40 } }, "Team 4")[0]).toMatch(/Team 4 held\.$/);
    expect(slotStory({ split: null, you: null, rule: { score: 40 } })[0]).toMatch(/^Sleeper hides which game was locked/);
  });

  it("formats small things plainly", () => {
    expect(signedPts(6.24)).toBe("+6.2");
    expect(signedPts(-3.06)).toBe("−3.1");
    expect(signedPts(0.04)).toBe("even");
    expect(ordinal(1)).toBe("1st");
    expect(ordinal(12)).toBe("12th");
    expect(ordinal(22)).toBe("22nd");
    expect(ranksOf([3, 5, null, 5, 1])).toEqual([3, 1, null, 1, 4]);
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
