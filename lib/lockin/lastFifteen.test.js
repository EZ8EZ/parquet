import { describe, expect, it } from "vitest";
import { gamesAheadView, rowFacts } from "./holdView.js";
import { bestGames, shortNights } from "./gameRows.js";
import { boxText, matchupSplit, ordinal, stripChart, teamRuns } from "./view.js";

const game = (i, over = {}) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, season: "2026", opponent: "BOS", away: false, fp: 20 + i, minutes: 30, margin: 5, annotations: [], matchup: { rank: i < 4 ? 28 : 3, of: 30 }, box: { pts: 20, reb: 6, to: 2, fgm: 8, fga: 15 }, ...over });
const card = (over = {}) => ({ name: "Ada Fox", series: { games: Array.from({ length: 12 }, (_, i) => game(i)) }, weekGames: [], ...over });

describe("the last-15 chart three ways (D263)", () => {
  const g = stripChart(card());
  it("gives every stat its own row against his own average (D267)", () => {
    const { stats, minutes } = g.rows;
    expect(stats.rows.map((r) => r.key)).toEqual(["score", "pts", "reb", "to"]);
    const score = stats.rows[0];
    expect(score).toMatchObject({ avgText: "25.5" });
    expect(score.cells.filter((c) => c.above)).toHaveLength(6);
    expect(score.cells.at(-1)).toEqual({ pct: 100, text: "31.0", above: true });
    // turnovers are never coloured as a good night
    expect(stats.rows.at(-1).cells.some((c) => c.above)).toBe(false);
    expect(minutes.rows.map((r) => r.key)).toEqual(["minutes", "score", "rate"]);
    expect(minutes.rows[2].cells[0].text).toBe("0.67");
    expect(g.dots[0]).toMatchObject({ box: "20 pts \u00b7 6 reb \u00b7 2 to \u00b7 8-15 shooting", margin: "Won by 5", opponentText: "soft opponent, 28th toughest of 30" });
  });
  it("says what his best games had more of, and which nights were short", () => {
    const games = Array.from({ length: 12 }, (_, i) => game(i, { box: { pts: i > 6 ? 30 : 20, reb: 6, ast: i > 6 ? 7 : 5 }, minutes: i === 3 ? 18 : 30, margin: i === 3 ? 24 : 5 }));
    expect(bestGames(games)).toBe("His 5 best games: +10.0 points, +2.0 assists over the other 7.");
    expect(bestGames(games.slice(0, 9))).toBeNull();
    expect(shortNights(games)).toBe("Short night: 2026-12-04 vs BOS, 18.0 min (won by 24).");
    expect(shortNights(games.slice(4))).toBe("No short nights.");
  });
  it("marks a missing starter only at his own position", () => {
    const out = (samePosition) => stripChart(card({ series: { games: Array.from({ length: 6 }, (_, i) => game(i, { annotations: i ? [] : [{ code: "usual_starter_did_not_start", samePosition, text: "x" }] })) } })).markers.map((m) => m.code);
    expect(out(true)).toEqual(["position_out"]);
    expect(out(false)).toEqual([]);
  });
  it("marks games for an old team, and says the new team's average from five games (D268)", () => {
    const at = (nNew) => Array.from({ length: 8 }, (_, i) => game(i, { team: i < 8 - nNew ? "DAL" : "LAL" }));
    expect(teamRuns(at(8), "LAL")).toBeNull();
    expect(teamRuns(at(5), "LAL")).toEqual({ runs: [{ team: "DAL", n: 3, old: true }, { team: "LAL", n: 5, old: false }], text: "With LAL: 25.0 a game over 5." });
    expect(teamRuns(at(1), "LAL").text).toBe("1 game with LAL so far.");
    expect(teamRuns(at(0), "LAL").text).toBe("No games with LAL yet.");
  });
  it("splits by weak defences only with three games of each", () => {
    expect(g.split).toEqual({ soft: 21.5, rest: 27.5, nSoft: 4, nRest: 8 });
    expect(matchupSplit([game(0), game(1), game(5), game(6), game(7)])).toBeNull();
  });
  it("reads plainly", () => {
    expect([1, 2, 3, 11, 12, 21, 22, 30].map(ordinal)).toEqual(["1st", "2nd", "3rd", "11th", "12th", "21st", "22nd", "30th"]);
    expect(boxText({ pts: 0 })).toBeNull();
  });
});

describe("a call's row and its games left (D263)", () => {
  const ends = Array.from({ length: 20 }, (_, i) => i * 2 + 1);
  const call = (gamesAhead, x = 20) => card({ playerId: "me", stopping: { x, expectedIfHeld: 22, k: 1, heldEnds: { ends, higherBy: 5, lowerBy: 5 } }, weekGames: [{ date: "2026-12-25", day: "Fri", opponent: "NYK", away: true, status: "pre_game" }], remaining: [{ date: "2026-12-25", day: "Fri", opponent: "NYK", away: true }], gamesAhead });
  const ahead = (out, report = "official") => [{ date: "2026-12-25", report, backToBack: true, matchup: { rank: 3, of: 30, adj: -0.05, paceRank: 2 }, out }];
  const fox = (status, samePosition) => ({ name: "Lee Fox", status, samePosition });
  it("says the odds, and flags only a starter at his position who is not expected to play", () => {
    expect(rowFacts(call(ahead([fox("Out", true)])))).toEqual({ odds: "About 10 in 20 beat it", flag: "Fox out Fri" });
    expect(rowFacts(call(ahead([fox("Out", false)]))).flag).toBeNull();
    expect(rowFacts(call(ahead([fox("Questionable", true)]))).flag).toBeNull();
    expect(rowFacts(card())).toEqual({ odds: null, flag: null });
  });
  it("lists each game with what is known, and says when no report is out", () => {
    const [g] = gamesAheadView(call(ahead([fox("Out", false)])));
    expect(g).toMatchObject({ out: ["Fox out"], noReport: false });
    expect(g.facts).toEqual(expect.arrayContaining(["2nd fastest pace", "back-to-back"]));
    expect(gamesAheadView(call(ahead([], null)))[0].noReport).toBe(true);
  });
});
