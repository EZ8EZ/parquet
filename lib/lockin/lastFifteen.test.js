import { describe, expect, it } from "vitest";
import { gamesAheadView, rowFacts } from "./holdView.js";
import { boxText, defenceSplit, ordinal, stripChart } from "./view.js";

const made = (scoring, lost = 0) => ({ scoring, rebounds: 6, assists: 4, defence: 2, bonus: 0, lost });
const game = (i, over = {}) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, season: "2026", opponent: "BOS", away: false, fp: 20 + i, minutes: 30, margin: 5, annotations: [], defence: { rank: i < 4 ? 28 : 3, of: 30, allowed: 110 }, made: made(10 + i, -2), box: { pts: 20, reb: 6, to: 2, fgm: 8, fga: 15 }, ...over });
const card = (over = {}) => ({ name: "Ada Fox", series: { games: Array.from({ length: 12 }, (_, i) => game(i)) }, weekGames: [], ...over });

describe("the last-15 chart three ways (D263)", () => {
  const g = stripChart(card());
  it("stacks a score's parts from the baseline, above the score by what turnovers took back", () => {
    const d = g.dots[0];
    expect(d.segs.map((s) => s.key)).toEqual(["scoring", "rebounds", "assists", "defence"]);
    expect(d.segs.at(-1).y).toBeLessThan(d.scoreY);
    const h = d.segs.reduce((t, s) => t + s.h, 0);
    expect(h).toBeCloseTo(g.plot.y1 - d.segs.at(-1).y, 0);
    expect(d.details).toEqual(["20 pts \u00b7 6 reb \u00b7 2 to \u00b7 8-15 shooting", "Won by 5 \u00b7 BOS defence 28th of 30"]);
  });
  it("marks a missing starter only at his own position", () => {
    const out = (samePosition) => stripChart(card({ series: { games: Array.from({ length: 6 }, (_, i) => game(i, { annotations: i ? [] : [{ code: "usual_starter_did_not_start", samePosition, text: "x" }] })) } })).markers.map((m) => m.code);
    expect(out(true)).toEqual(["position_out"]);
    expect(out(false)).toEqual([]);
  });
  it("splits by weak defences only with three games of each", () => {
    expect(g.split).toEqual({ soft: 21.5, rest: 27.5, nSoft: 4, nRest: 8 });
    expect(defenceSplit([game(0), game(1), game(5), game(6), game(7)])).toBeNull();
  });
  it("reads plainly", () => {
    expect([1, 2, 3, 11, 12, 21, 22, 30].map(ordinal)).toEqual(["1st", "2nd", "3rd", "11th", "12th", "21st", "22nd", "30th"]);
    expect(boxText({ pts: 0 })).toBeNull();
  });
});

describe("a call's row and its games left (D263)", () => {
  const ends = Array.from({ length: 20 }, (_, i) => i * 2 + 1);
  const call = (gamesAhead, x = 20) => card({ playerId: "me", stopping: { x, expectedIfHeld: 22, k: 1, heldEnds: { ends, higherBy: 5, lowerBy: 5 } }, weekGames: [{ date: "2026-12-25", day: "Fri", opponent: "NYK", away: true, status: "pre_game" }], remaining: [{ date: "2026-12-25", day: "Fri", opponent: "NYK", away: true }], gamesAhead });
  const ahead = (out, report = "official") => [{ date: "2026-12-25", report, backToBack: true, defence: { rank: 3, of: 30 }, out }];
  const fox = (status, samePosition) => ({ name: "Lee Fox", status, samePosition });
  it("says the odds, and flags only a starter at his position who is not expected to play", () => {
    expect(rowFacts(call(ahead([fox("Out", true)])))).toEqual({ odds: "About half beat it", flag: "Fox out Fri" });
    expect(rowFacts(call(ahead([fox("Out", false)]))).flag).toBeNull();
    expect(rowFacts(call(ahead([fox("Questionable", true)]))).flag).toBeNull();
    expect(rowFacts(card())).toEqual({ odds: null, flag: null });
  });
  it("lists each game with what is known, and says when no report is out", () => {
    const [g] = gamesAheadView(call(ahead([fox("Out", false)])));
    expect(g).toMatchObject({ out: ["Fox out"], noReport: false });
    expect(g.facts).toEqual(expect.arrayContaining(["defence 3rd of 30", "back-to-back"]));
    expect(gamesAheadView(call(ahead([], null)))[0].noReport).toBe(true);
  });
});
