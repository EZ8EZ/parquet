import { describe, expect, it } from "vitest";
import { gamesAheadView, rowFacts } from "./holdView.js";
import { bestGames, gameReasons } from "./gameRows.js";
import { boxText, ordinal, stripChart } from "./view.js";

const game = (i, over = {}) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, season: "2026", opponent: "BOS", away: false, fp: 20 + i, minutes: 30, margin: 5, minutesAvgPrev10: 30, startersKnown: true, annotations: [], matchup: { rank: i < 4 ? 28 : 3, of: 30 }, box: { pts: 20, reb: 6, to: 2, fgm: 8, fga: 15 }, ...over });
const card = (over = {}) => ({ name: "Ada Fox", series: { games: Array.from({ length: 12 }, (_, i) => game(i)) }, weekGames: [], ...over });

describe("the last 15 in one picture (D279)", () => {
  const g = stripChart(card());
  it("hangs each game on his own average when no score is on the table", () => {
    expect(g.line).toMatchObject({ value: 25.5, onTable: false });
    expect(g.dots.filter((d) => d.beat)).toHaveLength(6);
    expect(g.dots[0]).toMatchObject({ pct: 6, beat: false, box: "20 pts \u00b7 6 reb \u00b7 2 to \u00b7 8-15 shooting", facts: ["Won by 5", "soft opponent, 28th toughest of 30"] });
    expect(g.dots.at(-1).pct).toBe(94);
  });
  it("gives every stat its own row against his own average (D267)", () => {
    expect(g.rows.map((r) => r.key)).toEqual(["minutes", "pts", "reb", "to"]);
    expect(g.rows[0]).toMatchObject({ avgText: "30.0" });
    expect(g.rows[0].cells.at(-1)).toEqual({ pct: 100, text: "30.0", above: false });
    // turnovers are never lit as a good night
    const wild = stripChart(card({ series: { games: Array.from({ length: 6 }, (_, i) => game(i, { box: { pts: 20, to: i } })) } }));
    expect(wild.rows.find((r) => r.key === "to").cells.some((c) => c.above)).toBe(false);
  });
  it("says what his best games had more of", () => {
    const games = Array.from({ length: 12 }, (_, i) => game(i, { box: { pts: i > 6 ? 30 : 20, reb: 6, ast: i > 6 ? 7 : 5 } }));
    expect(bestGames(games)).toBe("His 5 best games: +10.0 points, +2.0 assists over the other 7.");
    expect(bestGames(games.slice(0, 9))).toBeNull();
  });
  const reason = (key, games, team) => gameReasons(games, team).find((r) => r.key === key);
  const run = (n, over) => Array.from({ length: n }, (_, i) => game(i, over(i)));
  it("compares two averages only with three games on each side, and lists fewer", () => {
    expect(g.reasons.map((r) => r.key)).toEqual(["soft", "tough"]);
    expect(g.reasons[0]).toEqual({ key: "soft", label: "Soft opponent", at: [0, 1, 2, 3], text: "21.5 a game in these 4, 27.5 in the other 8." });
    const blow = [{ code: "blowout", text: "x" }];
    expect(reason("blowout", run(8, (i) => ({ annotations: i < 2 ? blow : [] }))).text).toBe("He scored 20.0 and 21.0.");
    expect(reason("blowout", run(5, (i) => ({ annotations: i < 4 ? blow : [] }))).text).toBe("21.5 a game in these 4; 24.0 in the other one.");
    // a reason that fits every game tells him nothing
    expect(reason("blowout", run(5, () => ({ annotations: blow })))).toBeUndefined();
  });
  it("leaves a game out of both sides when the reason cannot be known", () => {
    const games = run(12, (i) => ({ fp: i < 6 ? 35 : 20, matchup: i < 6 ? null : { rank: i < 9 ? 3 : 15, of: 30 } }));
    expect(reason("tough", games).text).toBe("20.0 a game in these 3, 20.0 in the other 3. Not known for 6.");
  });
  it("counts a missing starter only at his own position", () => {
    const out = (samePosition) => reason("mate", run(6, (i) => ({ annotations: i ? [] : [{ code: "usual_starter_did_not_start", samePosition, text: "x" }] })));
    expect(out(true).at).toEqual([0]);
    expect(out(false)).toBeUndefined();
  });
  it("finds short nights, and games for an old team (D268)", () => {
    expect(reason("short", run(8, (i) => ({ minutes: i === 3 ? 18 : 30 }))).at).toEqual([3]);
    // a role that grew: his early games were normal for him then
    expect(reason("short", run(8, (i) => ({ minutes: i < 4 ? 22 : 34, minutesAvgPrev10: i < 4 ? 22 : 30 })))).toBeUndefined();
    expect(reason("old", run(8, () => ({ team: "DAL" })), "LAL").text).toBe("No games with LAL yet.");
    expect(reason("old", run(8, (i) => ({ team: i < 3 ? "DAL" : "LAL" })), "LAL")).toMatchObject({ label: "With DAL", at: [0, 1, 2] });
    expect(reason("old", run(8, () => ({ team: "LAL" })), "LAL")).toBeUndefined();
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
