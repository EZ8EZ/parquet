import { beforeEach, describe, expect, it } from "vitest";
import { weekConsensus, resetConsensus, CONSENSUS_TTL_MS } from "./consensus.js";
import { loadWeekInputs } from "./load.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";

// QA, 2026-11-24: Sleeper returned roster 6 week 3 as 196.5, 208 and 165.5 within five minutes.
const version = (pts) => [{ roster_id: 6, starters: ["a"], starters_points: [pts], points: pts }];

describe("finished weeks read through a consensus", () => {
  beforeEach(() => resetConsensus());

  it("keeps the most-seen version and flags the week as unstable", () => {
    weekConsensus("L|3", version(196.5));
    weekConsensus("L|3", version(208));
    weekConsensus("L|3", version(196.5));
    const c = weekConsensus("L|3", version(165.5));
    expect(c.data[0].starters_points[0]).toBe(196.5);
    expect(c).toMatchObject({ versions: 3, reads: 4, unstable: true });
  });

  it("a single consistent version is stable; ties go to the most recent read", () => {
    expect(weekConsensus("L|2", version(150)).unstable).toBe(false);
    expect(weekConsensus("L|2", version(150))).toMatchObject({ versions: 1, unstable: false });
    weekConsensus("L|4", version(100));
    expect(weekConsensus("L|4", version(120)).data[0].starters_points[0]).toBe(120);
  });
});

describe("review 5: a corrected week can become stable again", () => {
  beforeEach(() => resetConsensus());
  it("forgets a version not read for 6 hours", () => {
    const t0 = Date.parse("2026-11-25T00:00:00Z");
    weekConsensus("L|5", version(212.5), undefined, t0);
    expect(weekConsensus("L|5", version(108.5), undefined, t0 + 60_000).unstable).toBe(true);
    // only the corrected version is served from now on
    const later = weekConsensus("L|5", version(108.5), undefined, t0 + CONSENSUS_TTL_MS + 120_000);
    expect(later).toMatchObject({ versions: 1, unstable: false });
    expect(later.data[0].starters_points[0]).toBe(108.5);
  });
});

describe("the board reads a finished week once (D273)", () => {
  it("one plain read each: only the starters are used, and Sleeper never rewrites those", async () => {
    const reads = new Map();
    const spy = async (url, o) => {
      if (/\/matchups\/[123]$/.test(url)) reads.set(url, [...(reads.get(url) || []), !!o?.bust]);
      return fixtureFetchJson(url, o);
    };
    const L = await loadWeekInputs({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: spy, now: FIXTURE_NOW });
    expect([...reads.values()]).toEqual([[false], [false], [false]]);
    expect(L.pastMatchups.map((w) => w.week)).toEqual([3, 2, 1]);
    expect(L.pastMatchups.every((w) => w.matchups.length > 0)).toBe(true);
  });
});
