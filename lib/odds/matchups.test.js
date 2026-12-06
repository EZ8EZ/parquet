import { describe, expect, it } from "vitest";
import { addToRecord, gradeWeek, lineWeek, matchupsProblem, matchupsView, priceGame } from "./matchups.js";
import { validBoard } from "./board.js";
import { ODDS_BOARD } from "./board.data.js";

const A = { rosterId: 1, team: "Alpha", manager: "a" };
const B = { rosterId: 2, team: "Bravo", manager: "b" };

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
    const r = gradeWeek(8, [g], new Map([[1, 190], [2, 170]]));
    expect(r).toMatchObject({ week: 8, n: 1, favWon: 1, covered: 1, overs: 0, brier: 0.063 });
    expect(gradeWeek(8, [g], new Map([[1, 190]]))).toBeNull();
    const upset = gradeWeek(8, [g], new Map([[1, 170], [2, 200]]));
    expect(upset).toMatchObject({ favWon: 0, covered: 0, overs: 1, brier: 0.563 });
  });

  it("keeps a running record, adding a graded week once", () => {
    const g = priceGame(A, B, [20, 15, 9.5, -4], [380, 361, 359.8, 340]);
    const w8 = gradeWeek(8, [g], new Map([[1, 190], [2, 170]]));
    const w9 = gradeWeek(9, [g], new Map([[1, 170], [2, 200]]));
    let rec = addToRecord(null, w8);
    rec = addToRecord(rec, w8);
    expect(rec).toMatchObject({ n: 1, favWon: 1 });
    rec = addToRecord(rec, w9);
    expect(rec).toMatchObject({ n: 2, favWon: 1, favDecided: 2, brier: 0.313 });
    const v = matchupsView({ week: 10, games: [g], record: rec });
    expect(v.last).toBe("Week 9: favourites won 0 of 1, 0 of 1 covered, 1 of 1 went over.");
    expect(v.season).toMatch(/favourites 1 of 2 over 2 weeks; Brier score 0\.313/);
  });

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
