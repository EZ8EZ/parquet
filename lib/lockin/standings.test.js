import { describe, expect, it } from "vitest";
import { officialRuns, officialTotal, seedCopies, standingsByGames } from "./standings.js";

const st = (g, f6, f4) => [
  { roster_id: 6, wins: g, losses: 0, ties: 0, fpts: f6 },
  { roster_id: 4, wins: 0, losses: g, ties: 0, fpts: f4 },
];

describe("official totals from the standings (D159)", () => {
  const byGames = standingsByGames([st(3, 624, 626), st(5, 1055, 1000), { rosters: st(6, 1220.5, 1213) }]);
  it("files copies by games played", () => {
    expect([...byGames.keys()].sort()).toEqual([3, 5, 6]);
  });
  it("gives the spans of weeks with an exact total", () => {
    expect(officialRuns(byGames, 6)).toEqual([{ from: 1, to: 3 }, { from: 4, to: 5 }, { from: 6, to: 6 }]);
    expect(officialRuns(byGames, 5)).toEqual([{ from: 1, to: 3 }, { from: 4, to: 5 }]);
  });
  it("takes a span's total as the change in season points", () => {
    expect(officialTotal(byGames, 6, 6, 6)).toBe(165.5);
    expect(officialTotal(byGames, 4, 6, 6)).toBe(213);
    expect(officialTotal(byGames, 6, 1, 3)).toBe(624);
    expect(officialTotal(byGames, 6, 4, 4)).toBeNull();
  });
  it("seeds this league's 2026 copies from before the job kept them", () => {
    const g = seedCopies("2026", "1347007735815766016").map((c) => Math.max(...c.rosters.map((r) => r.wins + r.losses)));
    expect(g).toEqual([3, 5]);
    expect(seedCopies("2025", "1347007735815766016")).toEqual([]);
  });
});
