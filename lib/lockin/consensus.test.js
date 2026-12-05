import { beforeEach, describe, expect, it } from "vitest";
import { weekConsensus, resetConsensus, CONSENSUS_TTL_MS, CONFIRM_RETRY_MS, needsNetworkRead, startNetworkRead } from "./consensus.js";
import { managerHistory } from "./history.js";
import { historyView } from "./matchupView.js";
import { buildWeekDesk } from "./index.js";
import { loadWeekInputs } from "./load.js";

// D157: lock history reads the live copies now; the consensus still guards Sleeper's own past weeks
// (L.pastMatchups, read for the opponent's season signals), so these tests read the loader directly
const load = (fetchJson) => loadWeekInputs({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson, now: FIXTURE_NOW });
const flagged = (L, k) => L.pastMatchups.filter((w) => w[k]).map((w) => w.week).sort((a, b) => a - b);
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

  it("history reports the unstable weeks it used", () => {
    const log = new Map([["a", [{ season: "2026", week: 3, date: "2026-11-03", sp: 1800, fp: 210, complete: true }]]]);
    const h = managerHistory({ pastMatchups: [{ week: 3, matchups: version(196.5), unstable: true }], rosterId: 6, logs: log, season: "2026" });
    expect(h.unstableWeeks).toEqual([3]);
  });
});

describe("QA round 3: lock history over consistent weeks only", () => {
  // M1 (QA: roster 6 read 15.9 or 40.7 per week across processes; Sleeper returns week 5 as
  // 108.5 or 212.5). A cold process now reads each past week twice, and a week seen in more
  // than one version is left out of the figure, with the count carried and shown.
  beforeEach(() => resetConsensus());
  const row = (week, date, fp) => ({ season: "2026", week, date, sp: 1800, fp, complete: true });
  const log = new Map([["a", [row(1, "2026-10-21", 30), row(1, "2026-10-23", 40), row(2, "2026-10-28", 20), row(3, "2026-11-04", 10), row(3, "2026-11-06", 25)]]]);
  const wk = (pts) => [{ roster_id: 6, starters: ["a"], starters_points: [pts], points: pts }];
  it("leaves unstable weeks out of the figure and says how many", () => {
    const h = managerHistory({ pastMatchups: [{ week: 1, matchups: wk(30) }, { week: 2, matchups: wk(20), unstable: true }, { week: 3, matchups: wk(10), unstable: true }], rosterId: 6, logs: log, season: "2026" });
    expect(h).toMatchObject({ n: 1, leftOnTablePerWeek: 10, unstableWeeks: [2, 3], excludedWeeks: 2 });
    expect(h.byWeek.map((w) => w.week)).toEqual([1]);
    expect(historyView({ ...h, n: 3, weeks: 3 }).nText).toBe("n=3 weeks; 2 weeks left out because they were read in more than one version");
    // M1(a): under 3 consistent weeks the figure is not shown
    expect(historyView(h)).toMatchObject({ ok: false, missing: "Not enough consistent weeks yet: n=1 week; 2 weeks left out because they were read in more than one version.", n: 1 });
  });
  it("gives no figure when every week is unstable", () => {
    const h = managerHistory({ pastMatchups: [{ week: 1, matchups: wk(30), unstable: true }], rosterId: 6, logs: log, season: "2026" });
    expect(h).toMatchObject({ n: 0, leftOnTablePerWeek: null, excludedWeeks: 1 });
    expect(historyView(h)).toEqual({ ok: false, missing: "Not enough consistent weeks: 1 week left out because it was read in more than one version.", excluded: 1, unconfirmed: 0 });
  });
  it("a cold load reads each past week twice and flags a week that came back different", async () => {
    const calls = new Map();
    const flaky = async (url, opts) => {
      const d = await fixtureFetchJson(url, opts);
      const k = (calls.get(url) ?? 0) + 1;
      calls.set(url, k);
      if (/\/matchups\/2$/.test(url) && k === 2) return d.map((m) => (m.roster_id === 1 ? { ...m, starters_points: m.starters_points.map((x) => x + 5) } : m));
      return d;
    };
    const L = await load(flaky);
    expect([1, 2, 3].every((w) => calls.get(`https://api.sleeper.app/v1/league/${FIXTURE_LEAGUE_ID}/matchups/${w}`) === 2)).toBe(true);
    expect(flagged(L, "unstable")).toEqual([2]);
    expect(managerHistory({ pastMatchups: L.pastMatchups, rosterId: 1, logs: new Map(), season: "2026" })).toMatchObject({ unstableWeeks: [2], excludedWeeks: 1 });
    // warm: the store already holds two reads, so no extra read
    calls.clear();
    await load(flaky);
    expect(calls.get(`https://api.sleeper.app/v1/league/${FIXTURE_LEAGUE_ID}/matchups/1`)).toBe(1);
  });
});

describe("review 4: a failed confirming read leaves the week unconfirmed", () => {
  beforeEach(() => resetConsensus());
  it("leaves the week out of the figure and counts it in the n text", async () => {
    const calls = new Map();
    const failing = async (url, opts) => {
      const k = (calls.get(url) ?? 0) + 1;
      calls.set(url, k);
      if (/\/matchups\/3$/.test(url) && k === 2) throw new Error("network");
      return fixtureFetchJson(url, opts);
    };
    const L = await load(failing);
    expect(flagged(L, "unconfirmed")).toEqual([3]);
    const h = managerHistory({ pastMatchups: L.pastMatchups, rosterId: 1, logs: new Map(), season: "2026" });
    expect(h.unconfirmedWeeks).toEqual([3]);
    expect(historyView({ ...h, n: 3, weeks: 3, leftOnTablePerWeek: 5 }).nText).toBe("n=3 weeks; 1 week not yet confirmed");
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

describe("review2 SHOULD 1: a stale cached copy never turns a week stable on its own", () => {
  // Reviewer (ttl.mjs): week 5 cached as 108.5 (up to 24 h old), network 212.5. The cached copy is
  // re-read on every request; the network version expired after 6 h and the week read "stable" at
  // 108.5 from 7 h. Now a fresh network read is required once the newest one is older than 6 h.
  beforeEach(() => resetConsensus());
  const H = 3600e3;
  const k = "L|5";
  // what load.js does on each request: the cache-backed read, then a network read when due
  const request = (t, cached, network) => {
    let c = weekConsensus(k, version(cached), undefined, t);
    if (needsNetworkRead(k, t)) c = weekConsensus(k, version(network), undefined, t, { network: true });
    return c;
  };
  it("stays unstable while the cache serves 108.5 and the network 212.5, and settles on 212.5", () => {
    for (let h = 0; h <= 17; h++) expect(request(h * H, 108.5, 212.5).unstable, `t=${h}h`).toBe(true);
    // the shared cache refreshes at 18 h; once 108.5 has not been read for 6 h it is forgotten
    for (let h = 18; h <= 23; h++) request(h * H, 212.5, 212.5);
    const c = request(25 * H, 212.5, 212.5);
    expect(c).toMatchObject({ unstable: false, versions: 1 });
    expect(c.data[0].starters_points[0]).toBe(212.5);
  });
  it("asks for a network read only when none is within the TTL", () => {
    expect(needsNetworkRead(k, 0)).toBe(true);
    weekConsensus(k, version(1), undefined, 0, { network: true });
    expect(needsNetworkRead(k, H)).toBe(false);
    expect(needsNetworkRead(k, CONSENSUS_TTL_MS + 1)).toBe(true);
  });
});

describe("QA round 4 M1(b): the confirming read bypasses Sleeper's CDN entry too", () => {
  beforeEach(() => resetConsensus());
  it("asks for the second read of each past week with bust: true, and the first without", async () => {
    const opts = new Map();
    const spy = async (url, o) => {
      if (/\/matchups\/[123]$/.test(url)) opts.set(url, [...(opts.get(url) || []), !!o?.bust]);
      return fixtureFetchJson(url, o);
    };
    await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: spy, now: FIXTURE_NOW });
    expect([...opts.values()]).toEqual([[false, true], [false, true], [false, true]]);
  });
});

describe("review3 SHOULD 2: a confirming read is recorded when it starts", () => {
  beforeEach(() => resetConsensus());
  it("a started read holds off others for CONFIRM_RETRY_MS, then a failed week is retried", () => {
    const k = "L|2";
    expect(needsNetworkRead(k, 0)).toBe(true);
    startNetworkRead(k, 0);
    expect(needsNetworkRead(k, 1000)).toBe(false);
    expect(needsNetworkRead(k, CONFIRM_RETRY_MS + 1)).toBe(true);
  });
  it("concurrent cold loads send one confirming read per week", async () => {
    const calls = new Map();
    const spy = async (url, o) => {
      // bust === true is a past week's confirming read; a numbered bust is the live week's vote (D168, its own test)
      if (o?.bust === true) calls.set(url, (calls.get(url) ?? 0) + 1);
      return fixtureFetchJson(url, o);
    };
    await Promise.all([1, 2, 3].map(() => buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: spy, now: FIXTURE_NOW })));
    expect([...calls.values()]).toEqual([1, 1, 1]);
  });
});

describe("review4 SHOULD 2: a week is confirmed only by a successful network read", () => {
  // Reviewer (retry.mjs): request 1 with the confirming reads failing (429) left weeks unconfirmed;
  // request 2 a minute later skipped them (retry wait) and counted all of them as consistent.
  beforeEach(() => resetConsensus());
  it("stays unconfirmed while the retry waits, and after concurrent renders that did not read", async () => {
    let fail = true;
    const fj = async (url, o) => {
      if (o?.bust && fail) throw new Error("HTTP 429");
      return fixtureFetchJson(url, o);
    };
    expect(flagged(await load(fj), "unconfirmed")).toEqual([1, 2, 3]);
    expect(flagged(await load(fj), "unconfirmed")).toEqual([1, 2, 3]);
    // concurrent renders: whichever made the read, all of them see the week confirmed once it lands
    resetConsensus();
    fail = false;
    const ls = await Promise.all([1, 2, 3].map(() => load(fj)));
    expect(ls.map((L) => flagged(L, "unconfirmed").length)).toEqual(expect.arrayContaining([0]));
    for (const L of ls) expect(L.pastMatchups).toHaveLength(3);
  });
});
