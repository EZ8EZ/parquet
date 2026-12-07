import { describe, expect, it } from "vitest";
import { seasonAwards } from "./seasonAwards.js";

const row = (rosterId, rank, wins, losses, fpts, ppts) => ({ rosterId, name: `Team ${rosterId}`, rank, wins, losses, fpts, ppts });
const standings = [row(1, 1, 16, 4, 4000, 4300), row(2, 2, 15, 5, 4100, 4200), row(3, 3, 9, 11, 3900, 4400), row(4, 4, 4, 16, 3000, 3600)];
const byId = (awards) => Object.fromEntries(awards.map((a) => [a.id, a]));

describe("seasonAwards", () => {
  it("names the champion with the final's score and the regular season's best record", () => {
    const a = byId(seasonAwards({ standings, result: { championRosterId: 2, runnerUpRosterId: 1 }, finalScore: { winner: 212, loser: 152.5 } }));
    expect(a.champion).toMatchObject({ rosterId: 2, stat: "Beat Team 1 212-152.5" });
    expect(a["regular-season"]).toMatchObject({ rosterId: 1, stat: "16-4, 1st of 4" });
  });
  it("gives points, the best week and lineup sharpness to their leaders", () => {
    const weeks = [{ week: 3, rosterId: 3, points: 251 }, { week: 9, rosterId: 1, points: 240 }];
    const a = byId(seasonAwards({ standings, result: {}, weeks }));
    expect(a["most-points"]).toMatchObject({ rosterId: 2, stat: "4,100 points" });
    expect(a["best-week"]).toMatchObject({ rosterId: 3, stat: "251 in week 3" });
    expect(a.sharpest.rosterId).toBe(2); // 4100 / 4200
  });
  it("leaves out an award with a tied leader rather than picking one", () => {
    const tied = [row(1, 1, 10, 10, 3000, 3100), row(2, 2, 10, 10, 3000, 3100)];
    const a = byId(seasonAwards({ standings: tied, result: {}, weeks: [{ week: 1, rosterId: 1, points: 200 }, { week: 2, rosterId: 2, points: 200 }] }));
    expect(a["most-points"]).toBeUndefined();
    expect(a["best-week"]).toBeUndefined();
    expect(a.sharpest).toBeUndefined();
  });
  it("finds the biggest climb (three places or more) and the hard-luck team", () => {
    const prevRank = new Map([[1, 2], [2, 1], [3, 4], [4, 3]]);
    expect(byId(seasonAwards({ standings, result: {}, prevRank }))["most-improved"]).toBeUndefined();
    const big = byId(seasonAwards({ standings, result: {}, prevRank: new Map([[1, 4], [2, 1]]) }));
    expect(big["most-improved"]).toMatchObject({ rosterId: 1, stat: "4th to 1st" });
    // Third in points with two playoff spots is no hard luck; second in points would be.
    expect(byId(seasonAwards({ standings, result: {}, playoffTeams: 2 }))["hard-luck"]).toBeUndefined();
    const unlucky = standings.map((r) => (r.rosterId === 3 ? { ...r, fpts: 4050 } : r));
    const luck = byId(seasonAwards({ standings: unlucky, result: {}, playoffTeams: 2 }));
    expect(luck["hard-luck"]).toMatchObject({ rosterId: 3, stat: "2nd in points, missed the playoffs" });
  });
  it("counts trades and pickups with a floor, so a quiet season names nobody", () => {
    const trades = [{ rosterIds: [1, 2] }, { rosterIds: [1, 3] }, { rosterIds: [1, 4] }];
    const a = byId(seasonAwards({ standings, result: {}, trades, adds: new Map([[4, 12], [3, 2]]) }));
    expect(a["trade-machine"]).toMatchObject({ rosterId: 1, stat: "3 trades" });
    expect(a["waiver-hawk"]).toMatchObject({ rosterId: 4, stat: "12 pickups" });
    expect(byId(seasonAwards({ standings, result: {}, trades: trades.slice(0, 1) }))["trade-machine"]).toBeUndefined();
  });
  it("returns nothing for a season with no standings", () => {
    expect(seasonAwards({ standings: [], result: {} })).toEqual([]);
  });
});
