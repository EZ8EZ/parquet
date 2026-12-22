import { describe, expect, it } from "vitest";
import { buildFixtureHistory } from "../testing/fixtureHistory.js";
import { evaluateTrade } from "./index.js";
import { laterPickTakers, shareAtLeaguePrice } from "./leaguePrice.js";

const pick = (round, value) => ({ kind: "pick", value, pick: { round } });
const player = (value) => ({ kind: "player", value });
const side = (...assets) => ({ assets, total: assets.reduce((s, a) => s + a.value, 0) });

describe("shareAtLeaguePrice (D252)", () => {
  it("is null with no round 2+ pick: firsts and players stay at the market", () => {
    expect(shareAtLeaguePrice(side(player(100)), side(pick(1, 100)))).toBeNull();
  });
  it("raises the side taking later picks, with the range in order", () => {
    // 100 for a 100-point second: 50% at market, 100:300 at 3x, 100:200 and 100:500 at the ends
    expect(shareAtLeaguePrice(side(player(100)), side(pick(2, 100)))).toEqual({ market: 50, mid: 75, from: 67, to: 83, give: 100, get: 300 });
  });
  it("lowers your share, range still low to high, when you send them", () => {
    const r = shareAtLeaguePrice(side(pick(3, 100)), side(player(100)));
    expect([r.market, r.from, r.mid, r.to]).toEqual([50, 17, 25, 33]);
  });
  it("reads the evaluator's own assets", () => {
    const h = buildFixtureHistory();
    const season = String(h.currentSeasonYear + 1);
    const e = evaluateTrade(h, { give: { playerIds: [h.rosters[0].players[0]], picks: [] }, get: { playerIds: [], picks: [{ round: 2, season }] } });
    const r = shareAtLeaguePrice(e.give, e.get);
    expect(r.get).toBeCloseTo(3 * e.get.total);
    expect(r.give).toBeCloseTo(e.give.total);
  });
});

describe("laterPickTakers (D252)", () => {
  const d = (round, ownerId, previousOwnerId) => ({ round, ownerId, previousOwnerId, season: "2027", rosterId: previousOwnerId });
  const t = (draftPicks, over = {}) => ({ type: "trade", status: "complete", draftPicks, ...over });
  const h = {
    rosters: [{ rosterId: 1, ownerId: "a" }, { rosterId: 2, ownerId: "b" }, { rosterId: 3, ownerId: "a" }],
    transactions: [
      t([d(2, 1, 2)]),
      t([d(2, 1, 2), d(3, 2, 1)]), // level: nobody took more than they sent
      t([d(1, 2, 1)]), // a first does not count
      t([d(2, 2, 1)], { status: "failed" }),
      t([d(2, 3, 2)]), // roster 3 is a vacated team run by "a"
      t([d(3, 2, 1)]),
      t([d(3, 2, 1)]),
    ],
  };
  it("counts net takers of round 2+ picks in completed trades", () => {
    expect(laterPickTakers(h)).toEqual([{ rosterId: 2, trades: 2 }, { rosterId: 1, trades: 1 }]);
    expect(laterPickTakers(h, { except: 2 })).toEqual([{ rosterId: 1, trades: 1 }]);
  });
});
