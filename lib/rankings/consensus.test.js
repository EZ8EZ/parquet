import { describe, expect, it } from "vitest";
import {
  aggregateConsensus,
  isInSeason,
  millsUpper,
  toLog,
  truncatedMeanAbove,
  weightedMedian,
} from "./consensusModel.js";
import { consensusForIds, consensusValue, loadConsensus, matchRows, ourRanks, sleeperAdpRanks } from "./consensus.js";
import { buildNameIndex } from "./nameMatch.js";
import { baseAtRank } from "../valuation/index.js";

const NOW = new Date("2026-12-15T12:00:00Z");
const id = (r) => `p${String(r).padStart(2, "0")}`;
/** A source ranking the true top `n` (player p01 is truly #1), with `f` bending each rank. */
function source(sid, n, f = (r) => r, extra = {}) {
  const ranks = new Map();
  for (let r = 1; r <= n; r++) ranks.set(id(r), f(r));
  return { id: sid, ranks, n: Math.max(...ranks.values()), asOf: "2026-12-14", ...extra };
}
const ours = (n = 60, f) => source("ours", n, f, { ours: true, asOf: null });
const order = (res) => res.rows.filter((r) => !r.thin).map((r) => r.playerId);

describe("aggregateConsensus", () => {
  it("returns the true order when every source agrees", () => {
    const res = aggregateConsensus([ours(), source("a", 40), source("b", 50)], { now: NOW });
    expect(order(res).slice(0, 50)).toEqual(Array.from({ length: 50 }, (_, i) => id(i + 1)));
    expect(res.byId.get("p01").rank).toBe(1);
  });

  it("recovers a source's constant offset instead of reading it as disagreement", () => {
    // r' = 2r + 2 is log(r + 2) + log 2 exactly: the same order, a shifted column
    const res = aggregateConsensus([ours(), source("a", 50), source("b", 50, (r) => 2 * r + 2)], { now: NOW });
    const b = res.sources.find((s) => s.id === "b");
    expect(b.bias).toBeCloseTo(Math.log(2), 2);
    expect(order(res).slice(0, 10)).toEqual(Array.from({ length: 10 }, (_, i) => id(i + 1)));
  });

  it("gives a noisy source more σ and less weight than a clean one", () => {
    // deterministic scramble: swap neighbours in blocks of 6
    const noisy = (r) => {
      const base = Math.floor((r - 1) / 6) * 6;
      return base + 6 - ((r - 1) % 6);
    };
    const res = aggregateConsensus([ours(), source("clean", 48), source("clean2", 48), source("noisy", 48, noisy)], { now: NOW });
    const s = Object.fromEntries(res.sources.map((x) => [x.id, x]));
    expect(s.noisy.sigma).toBeGreaterThan(s.clean.sigma);
    expect(s.noisy.weight).toBeLessThan(s.clean.weight);
  });

  it("does not let the source at the middle of the pool become the pool (leave-one-out residuals)", () => {
    // Three sources scatter around the truth by about ±30% in rank; "mid" sits exactly on
    // it. Against the full θ the weighted median lands on "mid", its residuals are 0, its
    // σ collapses to the floor and its weight runs away (the live failure: Sleeper's ADP
    // at σ 0.05 and weight 397 against 4 to 9). Against θ without itself, it is merely good.
    const noise = (k, r) => {
      const x = Math.sin(r * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x) - 0.5; // deterministic, roughly uniform on (-0.5, 0.5)
    };
    const scatter = (k) => (r) => Math.max(1, (r + 2) * Math.exp(0.6 * noise(k, r)) - 2);
    const res = aggregateConsensus(
      [ours(60, scatter(0)), source("a", 50, scatter(1)), source("b", 50, scatter(2)), source("mid", 50)],
      { now: NOW },
    );
    const s = Object.fromEntries(res.sources.map((x) => [x.id, x]));
    expect(s.mid.sigma).toBeGreaterThan(0.05);
    const others = [s.ours, s.a, s.b].map((x) => x.weight);
    expect(s.mid.weight / Math.max(...others)).toBeLessThan(6);
    expect(s.mid.weight / (s.mid.weight + others.reduce((x, y) => x + y, 0))).toBeLessThan(0.75);
  });

  it("treats a player missing from a short list as censored past its end, not as unranked", () => {
    const res = aggregateConsensus([ours(), source("a", 40), source("b", 60)], { now: NOW });
    // p41..p60 are absent from a's top 40: they must all land behind its 40
    const o = order(res);
    for (let r = 41; r <= 60; r++) expect(o.indexOf(id(r))).toBeGreaterThanOrEqual(40);
    expect(truncatedMeanAbove(toLog(10), 0.3, Math.log(41))).toBeGreaterThan(Math.log(41));
  });

  it("flags a player fewer than two sources rank as thin, with no consensus rank", () => {
    const res = aggregateConsensus([ours(60), source("a", 40)], { now: NOW });
    const row = res.byId.get("p55");
    expect(row.observed).toBe(1);
    expect(row.thin).toBe(true);
    expect(row.rank).toBeNull();
    const ranks = res.rows.filter((r) => !r.thin).map((r) => r.rank);
    expect(ranks).toEqual(Array.from({ length: ranks.length }, (_, i) => i + 1));
  });

  it("decays a stale source's weight with τ (30 days in season, 60 off)", () => {
    const fresh = source("fresh", 50);
    const stale = { ...source("stale", 50), asOf: "2026-08-17T12:00:00Z" }; // 120 days before NOW
    const inSeason = aggregateConsensus([ours(), fresh, stale], { now: NOW, inSeason: true });
    const s = Object.fromEntries(inSeason.sources.map((x) => [x.id, x]));
    expect(s.stale.freshness).toBeCloseTo(Math.exp(-120 / 30), 3);
    expect(s.stale.weight).toBeLessThan(s.fresh.weight);
    const off = aggregateConsensus([ours(), fresh, stale], { now: NOW, inSeason: false });
    expect(off.sources.find((x) => x.id === "stale").freshness).toBeCloseTo(Math.exp(-120 / 60), 3);
  });

  it("gives our own score the median of the other weights", () => {
    const res = aggregateConsensus([ours(), source("a", 50), source("b", 50), source("c", 50, (r) => r + 1)], { now: NOW });
    const others = res.sources.filter((s) => s.id !== "ours").map((s) => s.weight).sort((a, b) => a - b);
    expect(res.sources.find((s) => s.id === "ours").weight).toBeCloseTo(others[1], 6);
  });

  it("signs the gap: positive when the market ranks him better than we do", () => {
    const ourBend = (r) => (r === 5 ? 30 : r === 30 ? 5 : r);
    const res = aggregateConsensus([ours(60, ourBend), source("a", 50), source("b", 50), source("c", 50)], { now: NOW });
    const marketLikes = res.byId.get(id(5)); // market #5, ours #30
    const weLike = res.byId.get(id(30)); // market #30, ours #5
    expect(marketLikes.gap).toBeGreaterThan(0);
    expect(weLike.gap).toBeLessThan(0);
    expect(marketLikes.marketRank).toBeLessThan(marketLikes.oursRank);
    expect(weLike.marketRank).toBeGreaterThan(weLike.oursRank);
    // and his spread and disagreement say the sources split on him
    expect(marketLikes.spread).toBe(25);
    expect(marketLikes.band[1]).toBeGreaterThanOrEqual(marketLikes.band[0]);
  });

  it("never returns NaN with one source or none", () => {
    const one = aggregateConsensus([ours(10)], { now: NOW });
    expect(one.rows.every((r) => Number.isFinite(r.theta))).toBe(true);
    expect(one.rows.every((r) => r.thin && r.gap == null)).toBe(true);
    expect(aggregateConsensus([], { now: NOW }).rows).toEqual([]);
  });
});

describe("model helpers", () => {
  it("weightedMedian", () => {
    expect(weightedMedian([{ v: 1, w: 1 }, { v: 2, w: 1 }, { v: 10, w: 1 }])).toBe(2);
    expect(weightedMedian([{ v: 1, w: 5 }, { v: 2, w: 1 }, { v: 10, w: 1 }])).toBe(1);
    expect(weightedMedian([{ v: 1, w: 1 }, { v: 3, w: 1 }])).toBe(2);
    expect(Number.isNaN(weightedMedian([{ v: 1, w: 0 }]))).toBe(true);
  });
  it("Mills ratio is continuous into the far tail", () => {
    expect(millsUpper(0)).toBeCloseTo(0.7979, 3);
    expect(Math.abs(millsUpper(7.999) - millsUpper(8.001))).toBeLessThan(0.01);
    expect(truncatedMeanAbove(0, 1, 50)).toBeGreaterThan(50);
  });
  it("isInSeason", () => {
    expect(isInSeason(new Date("2026-12-15T00:00:00Z"))).toBe(true);
    expect(isInSeason(new Date("2026-07-15T00:00:00Z"))).toBe(false);
    expect(isInSeason(new Date("2026-10-20T00:00:00Z"))).toBe(true);
    expect(isInSeason(new Date("2026-10-01T00:00:00Z"))).toBe(false);
  });
});

// ---------------------------------------------------------------- the loader, offline
const PLAYERS = new Map(
  [
    { playerId: "10", fullName: "Alpha Bravo", team: "SAS", birthDate: "2004-01-04", dynastyAdp: 1.4 },
    { playerId: "20", fullName: "Golf Hotel", team: "DAL", birthDate: null, dynastyAdp: 2.2 },
    { playerId: "30", fullName: "India Juliet", team: "BOS", birthDate: null, dynastyAdp: 4.0 },
    { playerId: "40", fullName: "Kilo Lima", team: "MIA", birthDate: null, dynastyAdp: 3.1 },
    { playerId: "50", fullName: "Mike November", team: "NYK", birthDate: null, dynastyAdp: 999 },
  ].map((p) => [p.playerId, p]),
);
const VALUES = new Map(
  [
    ["10", 9000],
    ["20", 7000],
    ["30", 6500],
    ["40", 6000],
    ["50", 100],
  ].map(([playerId, value], i) => [playerId, { playerId, value, marketRank: i + 1, productionBacked: false }]),
);
const HB_PAGE = `<strong>Updated:</strong> 01 December 2026
  <div class="card dyn-card"><div class="dyn-rank">1</div><div class="dyn-name">Alpha Bravo </div><span class="badge badge-light-secondary">C</span><span class="badge badge-light-secondary">SA</span></div>
  <div class="card dyn-card"><div class="dyn-rank">2</div><div class="dyn-name">India Juliet </div><span class="badge badge-light-secondary">SF</span><span class="badge badge-light-secondary">BOS</span></div>
  <div class="card dyn-card"><div class="dyn-rank">3</div><div class="dyn-name">Golf Hotel </div><span class="badge badge-light-secondary">PG</span><span class="badge badge-light-secondary">DAL</span></div>
  <div class="card dyn-card"><div class="dyn-rank">4</div><div class="dyn-name">Unknown Person </div><span class="badge badge-light-secondary">PG</span><span class="badge badge-light-secondary">DAL</span></div>`;
const ARCHIVE = JSON.stringify({ posts: [{ slug: "ranks-nov", title: "Dynasty Rankings Update (November 2026)", post_date: "2026-12-01T00:00:00Z", audience: "everyone" }] });
const POST = JSON.stringify({ body_html: '<a href="https://docs.google.com/spreadsheets/d/SHEETidSHEETidSHEETid12/edit">sheet</a>' });
const CSV = "#,Player,Position,Team,DOB\n1,Golf Hotel,PG,DAL,\n2,Alpha Bravo,C,SAS,1/4/2004\n3,Kilo Lima,SF,MIA,\n";

function fakeFetch(overrides = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    for (const [frag, v] of Object.entries(overrides)) if (url.includes(frag)) return v(url, init);
    const body = url.includes("hashtagbasketball")
      ? HB_PAGE
      : url.includes("/archive")
        ? ARCHIVE
        : url.includes("/posts/")
          ? POST
          : new URL(url).hostname === "docs.google.com"
            ? CSV
            : null;
    if (body == null) return new Response("nope", { status: 404 });
    return new Response(body, { status: 200 });
  };
  fn.calls = calls;
  return fn;
}
const H = { players: PLAYERS };

describe("loadConsensus (offline)", () => {
  it("pools every source and reports match counts", async () => {
    const f = fakeFetch();
    const c = await loadConsensus(H, { fetchImpl: f, now: NOW, cache: false, values: VALUES });
    const s = Object.fromEntries(c.sources.map((x) => [x.id, x]));
    expect(s.hb).toMatchObject({ status: "ok", rows: 4, matched: 3, unmatched: ["Unknown Person"], asOf: "2026-12-01" });
    expect(s.dd).toMatchObject({ status: "ok", rows: 3, matched: 3, asOf: "2026-12-01" });
    expect(s.fp.status).toBe("failed");
    expect(s.fp.reason).toBe("HTTP 404");
    expect(s.sl).toMatchObject({ status: "ok", rows: 4 });
    expect(s.ours).toMatchObject({ status: "ok", rows: 5 });
    expect(c.usable).toBe(4);
    expect(c.byId.get("10").rank).toBe(1);
    expect(c.byId.get("10").ranks).toEqual({ hb: 1, dd: 2, sl: 1, ours: 1 });
    // the sheet came from the newest post, not the fallback id
    expect(f.calls.some((x) => x.url.includes("SHEETidSHEETidSHEETid12"))).toBe(true);
  });

  it("downloads the oversize page uncached and caches the small ones for a day", async () => {
    const f = fakeFetch();
    await loadConsensus(H, { fetchImpl: f, now: NOW, cache: false, values: VALUES });
    const hb = f.calls.find((x) => x.url.includes("hashtag"));
    const csv = f.calls.find((x) => new URL(x.url).hostname === "docs.google.com");
    expect(hb.init.cache).toBe("no-store");
    expect(csv.init.next).toEqual({ revalidate: 86400 });
    expect(hb.init.signal).toBeInstanceOf(AbortSignal);
    // a generic client name, nothing about the league or anyone in it
    expect(hb.init.headers["user-agent"]).not.toMatch(/parquet|league|@/i);
  });

  it("never throws: timeouts, network errors and empty pages become reasons", async () => {
    const timeout = () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    const f = fakeFetch({
      hashtagbasketball: timeout,
      "docs.google.com": () => new Response("no header here", { status: 200 }),
      fantasypros: () => {
        throw new TypeError("fetch failed");
      },
    });
    const c = await loadConsensus(H, { fetchImpl: f, now: NOW, cache: false, values: VALUES });
    const s = Object.fromEntries(c.sources.map((x) => [x.id, x]));
    expect(s.hb).toMatchObject({ status: "failed", reason: "no answer in 8 s" });
    expect(s.dd).toMatchObject({ status: "failed", reason: "sheet parsed to 0 players" });
    expect(s.fp).toMatchObject({ status: "failed", reason: "fetch failed" });
    expect(c.usable).toBe(2);
    expect(c.rows.length).toBeGreaterThan(0);
  });

  it("falls back to the known sheet when the Substack lookup fails", async () => {
    const f = fakeFetch({ "/archive": () => new Response("down", { status: 503 }) });
    const c = await loadConsensus(H, { fetchImpl: f, now: NOW, cache: false, values: VALUES });
    expect(c.sources.find((x) => x.id === "dd").status).toBe("ok");
    expect(f.calls.some((x) => x.url.includes("1EmReTa5KUcFFMCy8Fq-NpQG3WU0pMY7XNW54G3EPbEM"))).toBe(true);
  });

  it("slices a client payload with consensus values on the app's own base curve", async () => {
    const c = await loadConsensus(H, { fetchImpl: fakeFetch(), now: NOW, cache: false, values: VALUES });
    const out = consensusForIds(c, ["10", "50", "nope"]);
    expect(Object.keys(out.players)).toEqual(["10", "50"]);
    expect(out.players["10"].value).toBe(Math.round(baseAtRank(1)));
    expect(out.players["50"]).toMatchObject({ thin: true, rank: null, value: null });
    expect(out.failed).toEqual(["FantasyPros"]);
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
    expect(consensusValue(1)).toBeGreaterThan(consensusValue(20));
  });
});

describe("rank helpers", () => {
  it("Sleeper ADP ordinal skips the 999 sentinel", () => {
    expect([...sleeperAdpRanks(PLAYERS)]).toEqual([
      ["10", 1],
      ["20", 2],
      ["40", 3],
      ["30", 4],
    ]);
  });
  it("our ordinal is by value, highest first, zeros left out", () => {
    const v = new Map([...VALUES, ["60", { playerId: "60", value: 0, marketRank: 9 }]]);
    expect([...ourRanks(v)].map(([k]) => k)).toEqual(["10", "20", "30", "40", "50"]);
  });
  it("leaves out an unranked player even if he carried a value (D245)", () => {
    const v = new Map([
      ...VALUES,
      ["70", { playerId: "70", value: 6800, marketRank: null, productionBacked: false, unranked: true }],
      ["80", { playerId: "80", value: 6900, marketRank: null, productionBacked: true }],
    ]);
    const ids = [...ourRanks(v)].map(([k]) => k);
    expect(ids).not.toContain("70");
    expect(ids).toEqual(["10", "20", "80", "30", "40", "50"]);
  });
  it("matchRows keeps the best rank when two rows land on one id", () => {
    const idx = buildNameIndex(PLAYERS.values());
    const m = matchRows(
      [
        { rank: 3, name: "Golf Hotel", team: "DAL" },
        { rank: 1, name: "Golf Hotel", team: "DAL" },
        { rank: 9, name: "Ghost", team: null },
      ],
      idx,
    );
    expect(m.ranks.get("20")).toBe(1);
    expect(m).toMatchObject({ matched: 2, unmatched: ["Ghost"], n: 9 });
  });
});
