import { describe, expect, it } from "vitest";
import { STEADY_READS, steadyMatchups } from "./steady.js";
import { loadWeekInputs } from "./load.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";

const m = (sp, starters = ["a", "b", "c"], extra = {}) => ({ roster_id: 6, matchup_id: 1, starters, starters_points: sp, points: sp.reduce((s, x) => s + x, 0), ...extra });

describe("steady banked scores (D168)", () => {
  it("keeps the value most reads agree on, slot by slot, and moves points with it", () => {
    const { matchups, disputed } = steadyMatchups([[m([24, 9, 38])], [m([24, 28, 38])], [m([24, 28, 0])]]);
    expect(matchups[0].starters_points).toEqual([24, 28, 38]);
    expect(matchups[0].points).toBe(90);
    expect(disputed).toEqual([
      { rosterId: 6, slot: 1, values: { 9: 1, 28: 2 } },
      { rosterId: 6, slot: 2, values: { 38: 2, 0: 1 } },
    ]);
  });

  it("keeps the plain read on a tie or when it is the only read", () => {
    expect(steadyMatchups([[m([24, 9, 38])], [m([24, 28, 38])]]).matchups[0].starters_points).toEqual([24, 9, 38]);
    const one = [m([1, 2, 3])];
    expect(steadyMatchups([one, null, null]).matchups).toBe(one);
  });

  it("does not let a read with another lineup vote, and survives failed reads", () => {
    const other = m([0, 0, 0], ["a", "x", "c"]);
    const { matchups, disputed } = steadyMatchups([[m([24, 9, 38])], [other], [other]]);
    expect(matchups[0].starters_points).toEqual([24, 9, 38]);
    expect(disputed).toEqual([]);
    expect(steadyMatchups([null, [m([5, 5, 5])], null]).matchups[0].starters_points).toEqual([5, 5, 5]);
    expect(steadyMatchups([null, null]).matchups).toBeNull();
  });
});

describe("the live week is read for the vote (D168)", () => {
  it("makes STEADY_READS extra reads of the current week's matchups past the cache", async () => {
    const { buildWeekDesk } = await import("./index.js");
    const { fixtureFetchJson, FIXTURE_LEAGUE_ID, FIXTURE_NOW } = await import("./fixture.js");
    const { STEADY_READS } = await import("./steady.js");
    const numbered = [];
    const spy = async (url, o) => {
      if (typeof o?.bust === "number") numbered.push([url, o.bust]);
      return fixtureFetchJson(url, o);
    };
    const desk = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: spy, now: FIXTURE_NOW });
    expect(numbered.map((x) => x[1])).toEqual(Array.from({ length: STEADY_READS }, (_, i) => i + 1));
    expect(new Set(numbered.map((x) => x[0])).size).toBe(1);
    expect(numbered[0][0]).toMatch(new RegExp(`/matchups/${desk.week}$`));
  });
});

describe("failed reads of the live week (D259)", () => {
  // the live week's reads: the plain one, the numbered votes, then one more when all failed
  const load = async (failing) => {
    const asked = [];
    const L = await loadWeekInputs({
      rosterId: 1,
      leagueId: FIXTURE_LEAGUE_ID,
      now: FIXTURE_NOW,
      fetchJson: async (url, o) => {
        if (/\/matchups\/4$/.test(url)) {
          const n = asked.push(o?.bust ?? 0) - 1;
          if (failing(n)) throw new Error("timed out");
        }
        return fixtureFetchJson(url, o);
      },
    });
    return { asked, matchups: L.matchups, gaps: L.gaps.filter((g) => g.source === "matchups") };
  };
  it("one failed read of three is not missing data, and nothing is asked again", async () => {
    const r = await load((n) => n === 1);
    expect(r.asked).toHaveLength(1 + STEADY_READS);
    expect(r.matchups.length).toBeGreaterThan(0);
    expect(r.gaps).toEqual([]);
  });
  it("asks once more when every read failed", async () => {
    const r = await load((n) => n <= STEADY_READS);
    expect(r.asked).toHaveLength(2 + STEADY_READS);
    expect(r.matchups.length).toBeGreaterThan(0);
    expect(r.gaps).toEqual([]);
  });
  it("still says so when Sleeper is down", async () => {
    const r = await load(() => true);
    expect(r.asked).toHaveLength(2 + STEADY_READS);
    expect(r.matchups).toBeNull();
    expect(r.gaps.length).toBeGreaterThan(0);
  });
});
