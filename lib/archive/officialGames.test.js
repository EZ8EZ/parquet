import { describe, expect, it } from "vitest";
import { officialGames } from "./officialGames.js";

describe("official games from record strings (D228)", () => {
  const rosters = [
    { roster_id: 1, metadata: { record: "WL" } },
    { roster_id: 2, metadata: { record: "LW" } },
  ];
  const weeks = {
    1: [{ roster_id: 1, matchup_id: 1, points: 150 }, { roster_id: 2, matchup_id: 1, points: 160 }],
    2: [{ roster_id: 1, matchup_id: 1, points: 140 }, { roster_id: 2, matchup_id: 1, points: 170 }],
  };
  it("takes the winner from the record, and flags re-served scores that pick the other side", () => {
    const g = officialGames(rosters, weeks, 2);
    expect(g.map((x) => [x.week, x.winner, x.servedAgrees])).toEqual([
      [1, 1, false],
      [2, 2, true],
    ]);
  });
  it("leaves a week the record does not cover unsettled, and skips weeks past the regular season", () => {
    expect(officialGames(rosters, { ...weeks, 3: weeks[1] }, 3).at(-1)).toMatchObject({ week: 3, winner: null, servedAgrees: null });
    expect(officialGames(rosters, weeks, 1)).toHaveLength(1);
  });
});
