import { describe, expect, it } from "vitest";
import { officialResults, pairsOf, scheduleStrength, settleSpan, signed, sosProblem, sosView, winChance } from "./sos.js";
import { boardProblem } from "./board.js";
import { ODDS_BOARD } from "./board.data.js";

const clone = (b) => JSON.parse(JSON.stringify(b));

describe("winChance (D187)", () => {
  it("is a coin flip between equals and symmetric", () => {
    expect(winChance(180, 180, 38)).toBeCloseTo(0.5, 9);
    expect(winChance(190, 170, 38) + winChance(170, 190, 38)).toBeCloseTo(1, 9);
  });
  it("is Phi of the gap over the spread of a difference", () => {
    // A - B has sd sd*sqrt(2): sd = 10/sqrt(2) makes it 10, so a 10-point gap is Phi(1)
    expect(winChance(10, 0, 10 / Math.SQRT2)).toBeCloseTo(0.8413, 4);
    expect(winChance(0, 10, 10 / Math.SQRT2)).toBeCloseTo(0.1587, 4);
  });
  it("is certain with no spread", () => {
    expect(winChance(2, 1, 0)).toBe(1);
    expect(winChance(1, 2, 0)).toBe(0);
  });
});

describe("pairsOf", () => {
  it("pairs rosters by matchup id and drops a bye", () => {
    const ms = [{ roster_id: 1, matchup_id: 1 }, { roster_id: 2, matchup_id: 2 }, { roster_id: 3, matchup_id: 1 }, { roster_id: 4, matchup_id: 2 }, { roster_id: 5, matchup_id: null }];
    expect(pairsOf(ms)).toEqual([[1, 3], [2, 4]]);
  });
});

// four rosters, two weeks: 1v2 3v4, then 1v3 2v4
const G = [{ week: 1, a: 1, b: 2 }, { week: 1, a: 3, b: 4 }, { week: 2, a: 1, b: 3 }, { week: 2, a: 2, b: 4 }];

describe("settleSpan: results from official win totals alone", () => {
  it("settles every game when only one split of the wins fits", () => {
    const s = settleSpan(G, new Map([[1, 2], [2, 0], [3, 1], [4, 1]]));
    expect([...s.values()]).toEqual([1, 3, 1, 4]);
  });
  it("leaves a game unknown when two splits fit", () => {
    // everyone 1-1: 1 beat 2 and 3 beat 1 and 4 beat 3... or the mirror; no game is settled
    const s = settleSpan(G, new Map([[1, 1], [2, 1], [3, 1], [4, 1]]));
    expect([...s.values()]).toEqual([null, null, null, null]);
  });
  it("returns null when no split fits the pairings", () => {
    expect(settleSpan(G, new Map([[1, 2], [2, 2], [3, 0], [4, 0]]))).toBeNull();
    expect(settleSpan(G, new Map([[1, 3], [2, 0], [3, 0], [4, 1]]))).toBeNull();
  });
  it("returns null when the search is cut off", () => {
    expect(settleSpan(G, new Map([[1, 1], [2, 1], [3, 1], [4, 1]]), { maxNodes: 2 })).toBeNull();
  });
});

describe("officialResults", () => {
  const pairs = { 1: [[1, 2], [3, 4]], 2: [[1, 3], [2, 4]], 3: [[1, 4], [2, 3]] };
  const row = (roster_id, wins, losses, fpts) => ({ roster_id, wins, losses, ties: 0, fpts });
  it("gives a one-week span's result and both totals, and settles a longer span from its wins", () => {
    // copies after weeks 2 and 3: weeks 1-2 one span, week 3 its own
    const byGames = new Map([
      [2, [row(1, 2, 0, 400), row(2, 0, 2, 300), row(3, 1, 1, 350), row(4, 1, 1, 360)]],
      [3, [row(1, 2, 1, 580), row(2, 1, 2, 490), row(3, 1, 2, 520), row(4, 2, 1, 560.5)]],
    ]);
    const { results, spans } = officialResults(pairs, byGames, 3);
    expect(spans).toEqual([{ from: 1, to: 2, games: 4, settled: 4 }, { from: 3, to: 3, games: 2, settled: 2 }]);
    expect(results.get("1:1")).toEqual({ r: "W" });
    expect(results.get("2:4")).toEqual({ r: "W" });
    expect(results.get("3:1")).toEqual({ r: "L", pf: 180, pa: 200.5 });
    expect(results.get("3:4")).toEqual({ r: "W", pf: 200.5, pa: 180 });
    expect(results.get("3:2")).toEqual({ r: "W", pf: 190, pa: 170 });
  });
  it("leaves results unknown without a copy to bracket them", () => {
    const { results, spans } = officialResults(pairs, new Map(), 3);
    expect(spans).toEqual([]);
    expect(results.size).toBe(0);
  });
  it("leaves a span unknown when it holds a tie", () => {
    const byGames = new Map([[1, [row(1, 0, 0, 100), row(2, 0, 0, 100), row(3, 1, 0, 120), row(4, 0, 1, 90)].map((r, i) => (i < 2 ? { ...r, ties: 1 } : r))]]);
    const { results } = officialResults(pairs, byGames, 1);
    expect(results.get("1:3")).toEqual({ r: null, pf: 120, pa: 90 });
  });
});

describe("scheduleStrength", () => {
  // rosters 1-4, 1 strongest. Weeks 1-2 played (1v2 and 3v4 twice), 3-4 left (1v4 and 2v3 twice)
  const teams = [1, 2, 3, 4].map((rosterId) => ({ rosterId, team: `T${rosterId}`, manager: null }));
  const mu = new Map([[1, 200], [2, 180], [3, 170], [4, 150]]);
  const pairsByWeek = { 1: [[1, 2], [3, 4]], 2: [[1, 2], [3, 4]], 3: [[1, 4], [2, 3]], 4: [[1, 4], [2, 3]] };
  const wins = new Map([[1, 0], [2, 2], [3, 2], [4, 0]]);
  const s = scheduleStrength({ teams, mu, pairsByWeek, playedThrough: 2, regEnd: 4, wins, sd: 30 });
  const t = (id) => s.teams.find((x) => x.rosterId === id);

  it("averages the opponents' levels, each game counted, and ranks #1 hardest", () => {
    expect([1, 2, 3, 4].map((id) => t(id).played)).toEqual([{ avg: 180, rank: 2, n: 2 }, { avg: 200, rank: 1, n: 2 }, { avg: 150, rank: 4, n: 2 }, { avg: 170, rank: 3, n: 2 }]);
    expect([1, 2, 3, 4].map((id) => t(id).left)).toEqual([{ avg: 150, rank: 4, n: 2 }, { avg: 170, rank: 3, n: 2 }, { avg: 180, rank: 2, n: 2 }, { avg: 200, rank: 1, n: 2 }]);
    expect(s.leagueMean).toBe(175);
    expect(t(1).muRank).toBe(1);
  });
  it("ranks a tie alike", () => {
    const flat = scheduleStrength({ teams, mu: new Map([[1, 180], [2, 180], [3, 170], [4, 170]]), pairsByWeek, playedThrough: 2, regEnd: 4, wins, sd: 30 });
    expect(flat.teams.map((x) => x.played.rank)).toEqual([1, 1, 3, 3]);
  });
  it("puts wins against expected at wins minus the sum of each game's chance", () => {
    const exp2 = 2 * winChance(180, 200, 30);
    expect(t(2).expWins).toBeCloseTo(exp2, 2);
    expect(t(2).vsExp).toBeCloseTo(2 - exp2, 2);
    expect(t(1).vsExp).toBeCloseTo(-2 * winChance(200, 180, 30), 2);
    // expected wins add up to the games played
    expect(s.teams.reduce((a, x) => a + x.expWins, 0)).toBeCloseTo(4, 1);
  });
  it("lists every game, with results only for the weeks played", () => {
    const results = new Map([["1:1", { r: "L", pf: 150, pa: 160 }], ["3:1", { r: "W" }]]);
    const r = scheduleStrength({ teams, mu, pairsByWeek, playedThrough: 2, regEnd: 4, wins, sd: 30, results });
    expect(r.teams[0].games).toEqual([{ w: 1, opp: 2, r: "L", pf: 150, pa: 160 }, { w: 2, opp: 2 }, { w: 3, opp: 4 }, { w: 4, opp: 4 }]);
  });
  it("is well formed, and its view orders, marks and counts", () => {
    expect(sosProblem(s)).toBeNull();
    const v = sosView(s, 4);
    expect(v.rows.map((x) => x.rosterId)).toEqual([2, 3, 1, 4]); // wins, then level
    expect(v.rows.at(-1).mine).toBe(true);
    expect(v.rows[0].record).toBe("2–0");
    expect(v.rows[0].tone).toBe("ahead");
    expect(v.rows[2].tone).toBe("behind");
    const one = v.rows.find((x) => x.rosterId === 1);
    expect(one.leftOpps).toEqual([{ opp: 4, oppTeam: "T4", oppRank: 4, weeks: [3, 4], meetings: 2 }]);
    expect(one.playedGames.map((g) => [g.w, g.oppTeam, g.r, g.again])).toEqual([[1, "T2", null, []], [2, "T2", null, []]]);
    expect(v.unsettled).toBe(4);
  });
});

describe("sosProblem", () => {
  it("passes a board without the section, and the bundled board", () => {
    expect(sosProblem(undefined)).toBeNull();
    expect(boardProblem(ODDS_BOARD)).toBeNull();
  });
  it("names what is malformed, and the board check catches it", () => {
    if (!ODDS_BOARD.sos) return;
    const bad = clone(ODDS_BOARD);
    bad.sos.teams[0].games[0].r = "won";
    expect(sosProblem(bad.sos)).toBe("sos: result");
    expect(boardProblem(bad)).toBe("sos: result");
    const rank = clone(ODDS_BOARD);
    rank.sos.teams[0].played.rank = 99;
    expect(sosProblem(rank.sos)).toBe("sos: played");
    expect(sosView(rank.sos)).toBeNull();
  });
});

describe("signed", () => {
  it("prints a sign and a true minus", () => {
    expect(signed(1.43)).toBe("+1.4");
    expect(signed(-0.6)).toBe("−0.6");
    expect(signed(0)).toBe("0.0");
  });
});
