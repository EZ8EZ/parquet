/** Pure parts of scripts/snapshot-lineups.js. No network: fetch is injected. */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  SnapshotError,
  matchesTotals,
  slimRosters,
  weekTotals,
  latestSnapshot,
  sameAsSnapshot,
  snapshot,
  snapshotPath,
  stampOf,
  validateMatchups,
  weekDir,
} from "./snapshot-lineups.js";

const MATCHUPS = [
  { roster_id: 1, starters: ["1747", "2055"], starters_points: [30.5, 0], players: ["1747", "2055", "9"], points: 30.5 },
  { roster_id: 2, starters: ["4"], starters_points: [12], players: ["4"], points: 12 },
];

// standings after three weeks (D154): every run reads them
const ROSTERS = [
  { roster_id: 1, settings: { wins: 2, losses: 1, ties: 0, fpts: 500, fpts_decimal: 0 } },
  { roster_id: 2, settings: { wins: 1, losses: 2, ties: 0, fpts: 450, fpts_decimal: 50 } },
];
function fakeFetch(given) {
  const routes = { "/rosters": ROSTERS, ...given };
  return async (url) => {
    const key = Object.keys(routes).find((k) => url.endsWith(k));
    if (!key) return new Response("not found", { status: 404 });
    const v = routes[key];
    if (v instanceof Response) return v;
    return new Response(JSON.stringify(v), { status: 200 });
  };
}

const stamped = (dir) => readdirSync(dir).filter((n) => /^\d{8}T\d{6}Z\.json$/.test(n));
const dirs = [];
function scratch() {
  const d = mkdtempSync(join(tmpdir(), "lineups-"));
  dirs.push(d);
  // the standings go beside the lineups (root/../rosters), so keep both inside the temp dir
  const root = join(d, "lineups");
  mkdirSync(root);
  return root;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

describe("path naming", () => {
  it("uses ISO 8601 basic timestamps and zero-padded weeks", () => {
    const d = new Date("2026-11-16T01:45:00.123Z");
    expect(stampOf(d)).toBe("20261116T014500Z");
    expect(snapshotPath("root", "2026", 4, d)).toBe(
      join("root", "2026", "week-04", "20261116T014500Z.json"),
    );
    expect(weekDir("root", 2026, 12)).toBe(join("root", "2026", "week-12"));
  });

  it("stamps sort chronologically as strings", () => {
    const a = stampOf(new Date("2026-11-16T09:00:00Z"));
    const b = stampOf(new Date("2026-11-16T10:00:00Z"));
    expect([b, a].sort()).toEqual([a, b]);
  });
});

describe("schema", () => {
  it("accepts the live shape and treats null / [] as no matchups", () => {
    expect(validateMatchups(MATCHUPS)).toBe(MATCHUPS);
    expect(validateMatchups(null)).toBeNull();
    expect(validateMatchups([])).toBeNull();
  });

  it("rejects a payload that does not match", () => {
    expect(() => validateMatchups({})).toThrow(SnapshotError);
    expect(() => validateMatchups([{ starters: [] }])).toThrow(/roster_id/);
    expect(() => validateMatchups([{ roster_id: 1, starters: [7] }])).toThrow(/starters/);
    expect(() => validateMatchups([{ roster_id: 1, starters_points: ["x"] }])).toThrow(
      /starters_points/,
    );
  });
});

describe("a run", () => {
  const state = { week: 4, season: "2026", season_type: "regular" };

  it("writes one file, then skips an identical payload", async () => {
    const root = scratch();
    const fetchImpl = fakeFetch({ "/state/nba": state, "/matchups/4": MATCHUPS });
    const first = await snapshot({
      leagueId: "L",
      root,
      fetchImpl,
      now: () => new Date("2026-11-16T01:00:00Z"),
    });
    expect(first.status).toBe("written");
    const rec = JSON.parse(readFileSync(first.path, "utf8"));
    expect(rec).toMatchObject({ season: "2026", week: 4, leagueId: "L", payload: MATCHUPS });
    expect(rec.fetchedAt).toBe("2026-11-16T01:00:00.000Z");

    const second = await snapshot({
      leagueId: "L",
      root,
      fetchImpl,
      now: () => new Date("2026-11-16T02:00:00Z"),
    });
    expect(second.status).toBe("identical");
    expect(stamped(weekDir(root, "2026", 4))).toHaveLength(1);
  });

  it("writes again when a lineup changed", async () => {
    const root = scratch();
    await snapshot({
      leagueId: "L",
      root,
      fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": MATCHUPS }),
      now: () => new Date("2026-11-16T01:00:00Z"),
    });
    const changed = structuredClone(MATCHUPS);
    changed[0].starters = ["2055", "1747"];
    const r = await snapshot({
      leagueId: "L",
      root,
      fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": changed }),
      now: () => new Date("2026-11-16T02:00:00Z"),
    });
    expect(r.status).toBe("written");
    const dir = weekDir(root, "2026", 4);
    expect(stamped(dir)).toHaveLength(2);
    expect(sameAsSnapshot(latestSnapshot(dir), changed)).toBe(true);
    // D147: latest.json is the newest snapshot, and never counts as one
    expect(JSON.parse(readFileSync(join(dir, "latest.json"), "utf8")).payload).toEqual(changed);
    expect(latestSnapshot(dir)).not.toMatch(/latest\.json$/);
  });

  it("keeps the finished week's last live copy as latest.json once the next week starts", async () => {
    const root = scratch();
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": MATCHUPS }), now: () => new Date("2026-11-16T01:00:00Z") });
    rmSync(join(weekDir(root, "2026", 4), "latest.json"));
    const next = { ...state, week: 5 };
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": next, "/matchups/5": MATCHUPS, "/matchups/4": MATCHUPS }), now: () => new Date("2026-11-23T01:00:00Z") });
    expect(JSON.parse(readFileSync(join(weekDir(root, "2026", 4), "latest.json"), "utf8")).week).toBe(4);
  });

  it("D154: keeps the standings, and certifies the copy of last week that matches them", async () => {
    const root = scratch();
    const wk4 = (p1, p2) => [
      { ...MATCHUPS[0], points: p1 },
      { ...MATCHUPS[1], points: p2 },
    ];
    // during week 4: standings after week 3
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": wk4(150, 160) }), now: () => new Date("2026-11-16T01:00:00Z") });
    // week 5 starts: standings now include week 4 (+180.5 and +170); the live final copy says so
    const after4 = [
      { roster_id: 1, settings: { wins: 3, losses: 1, ties: 0, fpts: 680, fpts_decimal: 50 } },
      { roster_id: 2, settings: { wins: 1, losses: 3, ties: 0, fpts: 620, fpts_decimal: 50 } },
    ];
    const next = { ...state, week: 5 };
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": next, "/rosters": after4, "/matchups/5": MATCHUPS, "/matchups/4": wk4(180.5, 170) }), now: () => new Date("2026-11-23T01:00:00Z") });
    const latest4 = () => JSON.parse(readFileSync(join(weekDir(root, "2026", 4), "latest.json"), "utf8"));
    expect(latest4()).toMatchObject({ certified: true, payload: wk4(180.5, 170) });
    // an uncertified copy read after the week ended never becomes latest.json
    expect(stamped(weekDir(root, "2026", 4))).toHaveLength(2);
    // Sleeper later re-serves week 4 with recomputed points: never read again once certified
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": next, "/rosters": after4, "/matchups/5": MATCHUPS, "/matchups/4": wk4(194, 140) }), now: () => new Date("2026-11-24T01:00:00Z") });
    expect(latest4()).toMatchObject({ certified: true, payload: wk4(180.5, 170) });
    expect(readdirSync(join(root, "..", "rosters", "2026")).filter((n) => /T\d{6}Z/.test(n))).toHaveLength(2);
    // D159: one file per season with the latest copy for each number of games played
    const byGames = JSON.parse(readFileSync(join(root, "..", "rosters", "2026", "by-games.json"), "utf8"));
    expect(Object.keys(byGames).sort()).toEqual(["3", "4"]);
    expect(byGames["4"][0].fpts).toBe(680.5);
  });

  it("out of season: no matchups, nothing written, no error", async () => {
    const root = scratch();
    const r = await snapshot({
      leagueId: "L",
      root,
      fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": null }),
    });
    expect(r.status).toBe("no-matchups");
    expect(readdirSync(root)).toHaveLength(0);
  });

  it("an HTTP failure throws and writes nothing", async () => {
    const root = scratch();
    await expect(
      snapshot({
        leagueId: "L",
        root,
        fetchImpl: fakeFetch({
          "/state/nba": state,
          "/matchups/4": new Response("down", { status: 503 }),
        }),
      }),
    ).rejects.toThrow(/HTTP 503/);
    expect(readdirSync(root)).toHaveLength(0);
  });

  it("a schema mismatch throws and writes nothing", async () => {
    const root = scratch();
    await expect(
      snapshot({
        leagueId: "L",
        root,
        fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": [{ nope: 1 }] }),
      }),
    ).rejects.toThrow(SnapshotError);
    expect(readdirSync(root)).toHaveLength(0);
  });
});

describe("D154: certifying a week from the standings", () => {
  const st = (g, f1, f2) => [
    { roster_id: 1, wins: g, losses: 0, ties: 0, fpts: f1 },
    { roster_id: 2, wins: 0, losses: g, ties: 0, fpts: f2 },
  ];
  it("takes a week's points as the change in season points between the copies either side", () => {
    const t = weekTotals([st(3, 500, 450.5), st(3, 500, 450.5), st(4, 680.5, 620.5)], 4);
    expect([...t]).toEqual([[1, 180.5], [2, 170]]);
    expect(weekTotals([st(4, 680.5, 620.5)], 4)).toBeNull(); // no copy from after week 3
    expect([...weekTotals([st(1, 120, 99)], 1)]).toEqual([[1, 120], [2, 99]]);
  });
  it("matches a copy only when every roster's points agree", () => {
    const t = new Map([[1, 180.5], [2, 170]]);
    expect(matchesTotals([{ roster_id: 1, points: 180.5 }, { roster_id: 2, points: 170.01 }], t)).toBe(true);
    expect(matchesTotals([{ roster_id: 1, points: 194 }, { roster_id: 2, points: 170 }], t)).toBe(false);
  });
  it("slims the rosters payload to the standings", () => {
    expect(slimRosters([{ roster_id: 2, settings: { wins: 1, losses: 2, fpts: 450, fpts_decimal: 50 } }])).toEqual([{ roster_id: 2, wins: 1, losses: 2, ties: 0, fpts: 450.5 }]);
  });
});

describe("D154: without certified totals", () => {
  it("keeps the newest copy taken during the week, not one read after it ended", async () => {
    const root = scratch();
    const state = { week: 4, season: "2026", season_type: "regular" };
    const live = [{ ...MATCHUPS[0], points: 160 }, MATCHUPS[1]];
    const rewritten = [{ ...MATCHUPS[0], points: 194 }, MATCHUPS[1]];
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": live }), now: () => new Date("2026-11-16T01:00:00Z") });
    // week 5: the standings never moved (no copy from after week 4), Sleeper serves a rewrite
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": { ...state, week: 5 }, "/matchups/5": MATCHUPS, "/matchups/4": rewritten }), now: () => new Date("2026-11-23T01:00:00Z") });
    const latest = JSON.parse(readFileSync(join(weekDir(root, "2026", 4), "latest.json"), "utf8"));
    expect(latest).toMatchObject({ certified: false, payload: live });
  });
});

describe("D157: back-fill", () => {
  it("gives every earlier week followed live a latest.json", async () => {
    const root = scratch();
    const state = { week: 4, season: "2026", season_type: "regular" };
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": state, "/matchups/4": MATCHUPS }), now: () => new Date("2026-11-16T01:00:00Z") });
    rmSync(join(weekDir(root, "2026", 4), "latest.json"));
    // two weeks later: week 4 is no longer "the week before"
    await snapshot({ leagueId: "L", root, fetchImpl: fakeFetch({ "/state/nba": { ...state, week: 6 }, "/matchups/6": MATCHUPS }), now: () => new Date("2026-11-30T01:00:00Z") });
    expect(JSON.parse(readFileSync(join(weekDir(root, "2026", 4), "latest.json"), "utf8"))).toMatchObject({ week: 4, certified: false });
  });
});
