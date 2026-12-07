import { describe, expect, it } from "vitest";
import { addToRecord, gradeWeek, lineWeek, matchupsProblem, matchupsView, priceGame, scheduleNote, scheduleText } from "./matchups.js";
import { validBoard } from "./board.js";
import { officialResults } from "./sos.js";
import { standingsByGames } from "../lockin/standings.js";
import { ODDS_BOARD } from "./board.data.js";

const A = { rosterId: 1, team: "Alpha", manager: "a" };
const B = { rosterId: 2, team: "Bravo", manager: "b" };
const C = { rosterId: 3, team: "Charlie", manager: "c" };
const D = { rosterId: 4, team: "Delta", manager: "d" };

/** One week's official result for a game: a Map like officialResults' (D190), exact totals when given. */
const settled = (week, a, b, aWon, pts = null) =>
  new Map([
    [`${week}:${a}`, { r: aWon == null ? null : aWon ? "W" : "L", ...(pts ? { pf: pts[0], pa: pts[1] } : {}) }],
    [`${week}:${b}`, { r: aWon == null ? null : aWon ? "L" : "W", ...(pts ? { pf: pts[1], pa: pts[0] } : {}) }],
  ]);
/** A standings row: wins, losses and season points (fpts with its decimals). */
const row = (rid, wins, losses, fpts) => ({ roster_id: rid, wins, losses, ties: 0, fpts });

describe("this week's games (D175)", () => {
  it("prices a game from simulated margins: moneylines, spread to the half point, total", () => {
    // A wins 3 of 4, median margin +12.25 (12.5 to the half point), median total 360.4
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]);
    expect(g).toMatchObject({ pA: 0.75, mlA: "-300", mlB: "+300", fav: "a", spread: 12.5, total: 360.5 });
  });

  it("calls an even game a pick'em", () => {
    const g = priceGame(A, B, [5, -5, 0.2, -0.2], [300, 300, 300, 300]);
    expect(g).toMatchObject({ pA: 0.5, fav: null, spread: 0, mlA: "+100", mlB: "+100" });
    expect(matchupsView({ week: 3, games: [g] }).games[0].spreadText).toBe("Pick'em");
    // the two shown chances add to 100 even when each would round up
    const close = matchupsView({ week: 3, games: [{ ...g, pA: 0.595, fav: "a", spread: 1 }] }).games[0];
    expect([close.a.pct, close.b.pct]).toEqual([60, 40]);
  });

  it("posts lines for the first week not yet started, so a run mid-week prices next week", () => {
    const weeks = { 7: [{ points: 150 }, { points: 0 }], 8: [{ points: 0 }, { points: 0 }] };
    expect(lineWeek(weeks, 7)).toBe(8);
    expect(lineWeek({ 8: [{ points: 0 }, { points: null }] }, 8)).toBe(8);
    expect(lineWeek({ 7: [{ points: 3 }] }, 7)).toBeNull();
  });

  it("grades a week: favourite won, covered, over, Brier", () => {
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]); // A -12.5, total 360.5
    const r = gradeWeek(8, [g], settled(8, 1, 2, true, [190, 170]));
    expect(r).toMatchObject({ week: 8, n: 1, favWon: 1, covered: 1, overs: 0, brier: 0.063, brierN: 1, source: "standings" });
    expect(r.games[0]).toMatchObject({ scoreA: 190, scoreB: 170, exact: true, winner: "a" });
    // a side the standings do not cover yet: not graded, so the next run tries again
    expect(gradeWeek(8, [g], new Map([["8:1", { r: "W" }]]))).toBeNull();
    const upset = gradeWeek(8, [g], settled(8, 1, 2, false, [170, 200]));
    expect(upset).toMatchObject({ favWon: 0, covered: 0, overs: 1, brier: 0.563 });
  });

  it("keeps a running record, adding a graded week once", () => {
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]);
    const w8 = gradeWeek(8, [g], settled(8, 1, 2, true, [190, 170]));
    const w9 = gradeWeek(9, [g], settled(9, 1, 2, false, [170, 200]));
    let rec = addToRecord(null, w8);
    rec = addToRecord(rec, w8);
    expect(rec).toMatchObject({ n: 1, favWon: 1 });
    rec = addToRecord(rec, w9);
    expect(rec).toMatchObject({ n: 2, favWon: 1, favDecided: 2, brier: 0.313 });
    const v = matchupsView({ week: 10, games: [g], record: rec });
    expect(v.last).toBe("Week 9: favourites won 0 of 1, 0 of 1 covered, 1 of 1 went over.");
    expect(v.season).toMatch(/favourites 1 of 2 over 2 weeks; Brier score 0\.313/);
  });
});

describe("grading from the official standings (D190)", () => {
  // Sleeper's public feed re-serves past lock-in weeks with recomputed scores (D146, D157); in weeks
  // 1-6 of 2026 they picked the wrong winner in 7 of 42 games against the standings.
  it("grades by the standings where Sleeper's re-served scores flip the winner", () => {
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]); // Alpha favoured, -12.5, total 360.5
    // the re-served matchups would read Alpha 181.5, Bravo 176.0: an Alpha win that covers nothing.
    // The standings say otherwise: Bravo gained the win, and season points moved 165.5 and 170.25.
    const byGames = standingsByGames([
      [row(1, 5, 2, 1200), row(2, 4, 3, 1150.5)],
      [row(1, 5, 3, 1365.5), row(2, 5, 3, 1320.75)],
    ]);
    const { results, spans } = officialResults({ 8: [[1, 2]] }, byGames, 8);
    expect(spans.filter((x) => x.games)).toEqual([{ from: 8, to: 8, games: 1, settled: 1 }]);
    const r = gradeWeek(8, [g], results);
    expect(r.games[0]).toMatchObject({ winner: "b", scoreA: 165.5, scoreB: 170.25, exact: true, favWon: false, covered: false, over: false });
    expect(r).toMatchObject({ favWon: 0, favDecided: 1, covered: 0, coverDecided: 1, overs: 0, totalDecided: 1, brier: 0.563 });
  });

  it("grades the moneyline over a multi-week span but leaves spread and total ungraded", () => {
    // no copy after week 7: weeks 7-8 are one span. Alpha won both (2 wins), so both games settle,
    // but no week's points are exact.
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]);
    const h = priceGame(C, D, [-10, -3, 2, -8], [300, 310, 320, 330]); // Delta favoured
    const byGames = standingsByGames([
      [row(1, 3, 3, 1000), row(2, 3, 3, 1000), row(3, 3, 3, 1000), row(4, 3, 3, 1000)],
      [row(1, 5, 3, 1350), row(2, 3, 5, 1300), row(3, 4, 4, 1310), row(4, 4, 4, 1320)],
    ]);
    const { results, spans } = officialResults({ 7: [[1, 3], [2, 4]], 8: [[1, 2], [3, 4]] }, byGames, 8);
    expect(spans.filter((x) => x.games)).toEqual([{ from: 7, to: 8, games: 4, settled: 4 }]);
    const r = gradeWeek(8, [g, h], results);
    expect(r.games.map((x) => [x.winner, x.exact, x.covered, x.over, x.scoreA])).toEqual([
      ["a", false, null, null, null],
      ["a", false, null, null, null], // Charlie beat the favourite in week 8 (Delta's win came in week 7)
    ]);
    expect(r).toMatchObject({ favWon: 1, favDecided: 2, coverDecided: 0, totalDecided: 0, brierN: 2 });
    expect(matchupsView({ week: 9, games: [g], record: addToRecord(null, r) }).last).toBe("Week 8: favourites won 1 of 2, spread and total ungraded (no exact week totals).");
  });

  it("leaves a game the standings cannot settle ungraded, and its sides must agree", () => {
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]);
    const h = priceGame(C, D, [-10, -3, 2, -8], [300, 310, 320, 330]);
    const both = new Map([...settled(8, 1, 2, true), ...settled(8, 3, 4, null)]);
    const r = gradeWeek(8, [g, h], both);
    expect(r.games[1]).toMatchObject({ winner: null, favWon: null, covered: null, over: null });
    expect(r).toMatchObject({ favWon: 1, favDecided: 1, brierN: 1, brier: 0.063 });
    // nothing settled at all: not graded yet
    expect(gradeWeek(8, [h], settled(8, 3, 4, null))).toBeNull();
    // two winners for one game, or totals that do not mirror: ungraded rather than guessed
    const clash = new Map([["8:1", { r: "W" }], ["8:2", { r: "W" }]]);
    expect(gradeWeek(8, [g], clash)).toBeNull();
    const skew = new Map([["8:1", { r: "W", pf: 190, pa: 170 }], ["8:2", { r: "L", pf: 171, pa: 190 }]]);
    expect(gradeWeek(8, [g], skew)).toBeNull();
  });

  it("weights the season Brier by the settled games of each week", () => {
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]);
    const h = priceGame(C, D, [-10, -3, 2, -8], [300, 310, 320, 330]);
    const w8 = gradeWeek(8, [g, h], new Map([...settled(8, 1, 2, true), ...settled(8, 3, 4, null)])); // one game, 0.063
    const w9 = gradeWeek(9, [g], settled(9, 1, 2, false)); // 0.563
    expect(addToRecord(addToRecord(null, w8), w9)).toMatchObject({ n: 3, brier: 0.313 });
  });

});

describe("this week's games, the section (D175)", () => {
  it("rejects a malformed section, and a board carrying one", () => {
    const g = priceGame(A, B, [1, 2], [300, 310]);
    expect(matchupsProblem(undefined)).toBeNull();
    expect(matchupsProblem({ week: 8, games: [g] })).toBeNull();
    expect(matchupsProblem({ week: 8, games: [{ ...g, mlA: "evens" }] })).toBe("matchups: moneyline");
    expect(validBoard({ ...ODDS_BOARD, matchups: { week: 0, games: [] } })).toBe(false);
    expect(validBoard(ODDS_BOARD)).toBe(true);
  });

  it("the bundled board carries the coming week's games", () => {
    expect(ODDS_BOARD.matchups?.games?.length).toBe(7);
    expect(matchupsProblem(ODDS_BOARD.matchups)).toBeNull();
  });
});

describe("each roster's games in the weekly lines (D179)", () => {
  const SCHED = { used: true, b: 0.78, ci: [0.53, 1.03], n: 1078, rmseNone: 32.63, rmseFit: 32.09, weeks: [8, 9], asOf: "2026-12-06" };
  const g = priceGame({ ...A, games: 16, shift: -21.2 }, { ...B, games: 1, shift: 0 }, [1, 2], [300, 310]);

  it("says each side's starter games and the schedule's shift", () => {
    expect(scheduleText({ games: 16, shift: -21.2 })).toEqual(["16 games", "schedule −21.2"]);
    expect(scheduleText({ games: 18, shift: 3 })).toEqual(["18 games", "schedule +3.0"]);
    expect(scheduleText({ games: 1, shift: 0 })).toEqual(["1 game", "schedule 0.0"]);
    expect(scheduleText({ games: 14 })).toEqual(["14 games"]);
    expect(scheduleText({ team: "Alpha" })).toBeNull();
    const v = matchupsView({ week: 8, games: [g], schedule: SCHED });
    expect(v.games[0].a).toMatchObject({ games: 16, schedule: ["16 games", "schedule −21.2"] });
    expect(v.scheduleUsed).toBe(true);
  });

  it("says whether the lines count the games, and why not when they do not", () => {
    expect(scheduleNote({ schedule: SCHED })).toMatch(/^These lines count each roster's games this week/);
    expect(scheduleNote({ schedule: { used: false, reason: "turned off" } })).toBe("These lines do not count each roster's games this week (turned off).");
    // a board from before D179 (the one kept on the data branch until the next re-price)
    const old = matchupsView({ week: 8, games: [priceGame(A, B, [1, 2], [300, 310])] });
    expect(old.scheduleUsed).toBe(false);
    expect(old.scheduleNote).toBe("These lines do not count how many games each roster plays this week.");
    expect(old.games[0].a).toMatchObject({ games: null, schedule: null });
  });

  it("accepts boards with or without the schedule, and rejects a malformed one", () => {
    expect(matchupsProblem({ week: 8, games: [g], schedule: SCHED })).toBeNull();
    expect(matchupsProblem({ week: 8, games: [{ ...g, a: { ...g.a, games: 2.5 } }] })).toBe("matchups: games");
    expect(matchupsProblem({ week: 8, games: [{ ...g, a: { ...g.a, shift: "big" } }] })).toBe("matchups: schedule shift");
    expect(matchupsProblem({ week: 8, games: [g], schedule: { used: "yes" } })).toBe("matchups: schedule");
    expect(matchupsProblem({ week: 8, games: [g], schedule: { used: true } })).toBe("matchups: schedule fit");
  });

  it("the bundled board's lines carry every side's games and shift", () => {
    expect(ODDS_BOARD.matchups.schedule?.used).toBe(true);
    for (const x of ODDS_BOARD.matchups.games) for (const s of [x.a, x.b]) {
      expect(Number.isInteger(s.games)).toBe(true);
      expect(Number.isFinite(s.shift)).toBe(true);
    }
    expect(ODDS_BOARD.method.schedule?.used).toBe(true);
  });
});
