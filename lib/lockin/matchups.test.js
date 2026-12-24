import { describe, expect, it } from "vitest";
import { buildMatchups, isNbaTeam, matchupFor, matchupMap, matchupsProblem } from "./matchups.js";
import { normalizeSeasonLog } from "./normalize.js";

const T = "ATL BKN BOS CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS".split(" ");
const scoring = { pts: 0.5, reb: 1, ast: 1, stl: 2, blk: 2, to: -1, tpm: 0.5, dd: 1 };
// team i scores 100 + (its opponent's index), so ATL is the toughest and WAS the softest
const season = (rounds) => {
  const rows = [];
  for (let r = 1; r <= rounds; r++)
    for (let i = 0; i < 30; i++) {
      const o = (i + 15) % 30;
      const id = `${r}-${Math.min(i, o)}`;
      rows.push({ game_id: id, team: T[i], opponent: T[o], stats: { sp: 14400, pts: 100 + o, reb: 40, ast: 25, fga: 85 + Math.min(i, o), fta: 20, oreb: 10, to: 14 } });
    }
  return rows;
};
const ids = (rows) => new Set(rows.map((r) => r.game_id));
const file = (rounds) => {
  const rows = season(rounds);
  return { season: "2026", ...buildMatchups(rows, { complete: ids(rows), scoring }) };
};

describe("opponent matchups (D268)", () => {
  it("ranks opponents by fantasy points allowed, 1 the toughest, and pulls a short season toward average", () => {
    const f = file(12);
    expect(f.teams.ATL).toMatchObject({ n: 12, rank: 1, fp: 101 });
    expect(f.teams.WAS).toMatchObject({ rank: 30, fp: 115.5 });
    // 7.25 points over the average, half counted at 12 games
    expect(f.teams.WAS.adj).toBeCloseTo((0.0071 * 7.25) / 2, 4);
    expect(matchupFor(f.teams.WAS, 40)).toEqual({ tone: "soft", shift: 1, text: "soft matchup, about +1.0", short: "soft +1.0" });
    expect(matchupFor(f.teams.ATL, 40)).toMatchObject({ tone: "tough", short: "tough \u22121.0" });
    expect(matchupFor(f.teams.WAS, 15)).toMatchObject({ tone: "neutral", text: "neutral matchup" });
    expect(matchupFor(null, 20)).toBeNull();
  });
  it("counts finished games once and leaves out made-up teams", () => {
    const rows = season(12);
    const extra = [...rows, rows[0], { ...rows[0], game_id: "live" }, { ...rows[0], game_id: "1-0", team: "STP" }];
    expect(buildMatchups(extra, { complete: ids(rows), scoring })).toEqual(buildMatchups(rows, { complete: ids(rows), scoring }));
    expect(isNbaTeam("WST")).toBe(false);
  });
  it("refuses a file from another season or missing a team, and waits for ten games", () => {
    expect(matchupsProblem(file(12), "2026")).toBeNull();
    expect(matchupsProblem(file(12), "2027")).toBe("another season");
    const { ATL: _gone, ...teams } = file(12).teams;
    expect(matchupsProblem({ season: "2026", teams })).toBe("not the 30 teams");
    expect(matchupMap(file(12), "2026").size).toBe(30);
    expect(matchupMap(file(9), "2026").size).toBe(0);
    expect(matchupMap(null, "2026").size).toBe(0);
  });
  it("drops All-Star games from a player's log", () => {
    const row = (team, opponent, date) => ({ game_id: date, date, team, opponent, stats: { sp: 1200, pts: 20 } });
    const log = normalizeSeasonLog({ 18: [row("LAL", "BOS", "2026-02-10"), row("STP", "WST", "2026-02-15")] }, { playerId: "1", season: "2025", scoring, isComplete: () => true });
    expect(log.map((g) => g.team)).toEqual(["LAL"]);
  });
});
