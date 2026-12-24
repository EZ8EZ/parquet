import { describe, expect, it } from "vitest";
import { parseAssume } from "./assume.js";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson, fixtureLiveWeek, fixtureMatchups, fixtureStandings } from "./fixture.js";
import { loadReportCard } from "../reportcard/load.js";
import { REPORT_FIXTURE_LEAGUE_ID, reportFixtureFetchJson, reportFixtureLiveWeek, reportFixtureStandings, reportFixtureTrueMax } from "../reportcard/fixture.js";
import { markChecked } from "../util/checked.js";

/*
 * D276: boards share one decoded copy of each Sleeper answer. Here every answer is that one copy and
 * frozen, so any code that changes what it was handed throws.
 */
const freeze = (x) => {
  if (x && typeof x === "object" && !Object.isFrozen(x)) {
    Object.freeze(x);
    Object.values(x).forEach(freeze);
  }
  return x;
};
function shared(fetchJson) {
  const seen = new Map();
  return async (url, opts) => {
    if (!seen.has(url)) seen.set(url, markChecked(freeze(await fetchJson(url, opts)), opts.schema));
    return seen.get(url);
  };
}

describe("one copy of Sleeper's answers for every board", () => {
  it("the lock board only reads it", async () => {
    const build = async (fetchJson, rosterId, extra) => {
      const desk = await buildWeekDesk({ rosterId, leagueId: FIXTURE_LEAGUE_ID, fetchJson, fetchLiveWeek: fixtureLiveWeek, fetchStandings: fixtureStandings, fetchMatchups: fixtureMatchups, now: FIXTURE_NOW, ...extra });
      // how long it took is the one thing that may differ
      return { ...desk, requests: { ...desk.requests, wallMs: 0 } };
    };
    const one = shared(fixtureFetchJson);
    for (const [id, extra] of [[1], [2], [1, { assume: parseAssume("m1L,t0O").list }], [1]]) {
      const own = await build(fixtureFetchJson, id, extra);
      expect(own.status).toBe("in_season");
      expect(await build(one, id, extra)).toEqual(own);
    }
  });
  it("so does the Film Room", async () => {
    const grade = (fetchJson) => loadReportCard({ fetchJson, fetchLiveWeek: reportFixtureLiveWeek, fetchStandings: reportFixtureStandings, trueMaxFor: reportFixtureTrueMax, leagueId: REPORT_FIXTURE_LEAGUE_ID });
    const one = shared(reportFixtureFetchJson);
    const own = await grade(reportFixtureFetchJson);
    expect(own.status).toBe("ok");
    expect(await grade(one)).toEqual(own);
    expect(await grade(one)).toEqual(own);
  });
});
