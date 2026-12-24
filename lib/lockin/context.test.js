import { describe, expect, it } from "vitest";
import { officialStatusFor } from "./availability.js";
import { annotatedSeries, gameMakeup, gamesAhead, teamDefence } from "./context.js";

const FIVE = ["me", "a", "b", "c", "d"];
const played = Array.from({ length: 10 }, (_, i) => ({ status: "complete", date: `2026-12-${String(i + 1).padStart(2, "0")}`, starters: { NYK: FIVE } }));
const info = new Map([
  ["a", { positions: ["C"], injuryStatus: "Out" }],
  ["b", { positions: ["PG"], injuryStatus: null }],
  ["c", { positions: ["SF"], injuryStatus: "Questionable" }],
  ["d", { positions: ["PG"], injuryStatus: null }],
]);
const left = [{ date: "2026-12-25" }, { date: "2026-12-26" }];
const p = { pid: "me", team: "NYK", who: { positions: ["PG", "SG"] }, remaining: left, weekGames: [{ date: "2026-12-23" }, ...left] };
const run = (over = {}) => gamesAhead(p, { schedule: { teamGames: new Map([["NYK", played]]) }, report: null, info, statusFor: officialStatusFor, nameOf: (id) => `Name ${id}`, ...over });

describe("gamesAhead (D263)", () => {
  it("lists usual starters from the official report, same position first, never the player himself", () => {
    const row = (sleeperId, status) => ({ sleeperId, status, gameDate: "2026-12-25" });
    const report = { rows: [row("a", "Out"), row("b", "Out"), row("me", "Out"), row("c", "Probable"), row("bench", "Out")], teams: [{ teamAbbr: "NYK", gameDate: "2026-12-25", submitted: true }] };
    const [fri, sat] = run({ report });
    expect(fri.report).toBe("official");
    expect(fri.out.map((o) => [o.playerId, o.samePosition])).toEqual([["b", true], ["a", false]]);
    // the report does not reach Saturday: unknown, not "nobody out"
    expect(sat).toMatchObject({ report: null, out: [], backToBack: true });
    expect(fri.backToBack).toBe(false);
  });
  it("falls back to Sleeper's listing for his next game only", () => {
    const [fri, sat] = run();
    expect(fri.report).toBe("sleeper");
    expect(fri.out.map((o) => o.playerId)).toEqual(["a", "c"]);
    expect(sat.out).toEqual([]);
  });
  it("waits for the team's submitted list, and needs ten games to know a usual starter", () => {
    const report = { rows: [], teams: [{ teamAbbr: "NYK", gameDate: "2026-12-25", submitted: false }] };
    expect(run({ report })[0].report).toBe("sleeper");
    expect(run({ schedule: { teamGames: new Map([["NYK", played.slice(0, 9)]]) } })[0].out).toEqual([]);
  });
});

describe("what a score was made of (D263)", () => {
  const scoring = { pts: 0.5, reb: 1, ast: 1, stl: 2, blk: 2, to: -1, tpm: 0.5, dd: 1, bonus_pt_40p: 2, ff: -2 };
  it("splits a score into parts that add up to it", () => {
    const m = gameMakeup({ pts: 41, tpm: 4, reb: 10, ast: 6, stl: 1, blk: 2, to: 3, dd: 1, bonus_pt_40p: 1, pts_reb: 51, q1_reb: 4 }, scoring);
    expect(m).toEqual({ scoring: 24.5, rebounds: 10, assists: 6, defence: 6, bonus: 1, lost: -3 });
    expect(gameMakeup(null, scoring)).toBeNull();
  });
  it("ranks defences by points allowed, fewest first, once 20 teams have five games", () => {
    const sched = (n) => ({ teamGames: new Map(Array.from({ length: n }, (_, i) => [`T${i}`, Array.from({ length: 5 }, () => ({ status: "complete", home: `T${i}`, away: "X", points: { [`T${i}`]: 100, X: 130 - i } }))])) });
    expect(teamDefence(sched(19)).size).toBe(0);
    expect(teamDefence(sched(20)).get("T19")).toEqual({ allowed: 111, rank: 1, of: 20 });
    expect(teamDefence(sched(20)).get("T0").rank).toBe(20);
  });
  it("marks a 20-point game either way, with the margin", () => {
    const game = (points) => ({ gameId: "g", home: "NYK", away: "BOS", status: "complete", date: "2026-12-01", points, starters: {} });
    const one = (points) => annotatedSeries([{ playerId: "me", gameId: "g", team: "NYK", opp: "BOS", date: "2026-12-01", season: "2026", sp: 1200, min: 20, fp: 12, complete: true }], { schedule: { games: new Map([["g", game(points)]]), teamGames: new Map() }, nameOf: () => null, asOf: null }).games[0];
    expect(one({ NYK: 130, BOS: 103 })).toMatchObject({ margin: 27, annotations: [{ code: "blowout", text: "Blowout: won by 27" }] });
    expect(one({ NYK: 100, BOS: 119 }).annotations).toEqual([]);
  });
});
