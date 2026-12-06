#!/usr/bin/env node
/**
 * THE LOCK-IN VALUE STUDY (D180). Does a lock-in value signal - a player's expected banked
 * points per week under this league's lock-in rules, from his game-score distribution, his
 * play rate and the week's game count, through the lock engine's own reservation values -
 * predict his FUTURE banked points better than the market rank alone?
 *
 *   node scripts/calibration/lockin-value/fetch.mjs     (once; Sleeper's public API)
 *   node scripts/calibration/lockin-value/study.mjs     (no network; writes results.json)
 *
 * Read docs/LOCKIN_VALUE_STUDY.md for the design, the gate and the result. In short:
 *   - market: the app's own ordinal (lib/valuation/market.js) on Sleeper's point-in-time
 *     preseason ADP snapshot of each season, priced through the app's base curve.
 *   - blend: lib/valuation's percentile-permutation (the production term's mechanism),
 *     market vs signal, weight w fitted on earlier seasons only.
 *   - outcome: realized banked points per week over the season, zeros included, each week
 *     replayed under the lock engine's per-player rule with the model as of that week.
 *   - tests: train 2022-2024 -> test 2025 (primary), train 2022 -> test 2024 on a
 *     two-season target, and the 2026 season's forward weeks; bootstrap by player.
 */
import fs from "node:fs";
import path from "node:path";
import { CACHE, CURRENT, LEAGUE, LOG_SEASONS, POOL_TOP as FETCHED_TOP, ROOT, cached, logUrl, projections } from "./fetch.mjs";

/** Pool: the market top N (sensitivity: POOL_TOP=200; never above what fetch.mjs fetched). */
const POOL_TOP = Math.min(FETCHED_TOP, Number(process.env.POOL_TOP ?? FETCHED_TOP));

const { playerModel, reservationValues, holdValue, MODEL, seasonOfDate } = await import(path.join(ROOT, "lib/lockin/model.js"));
const { normalizeSeasonLog, mergeLogs, indexSchedule } = await import(path.join(ROOT, "lib/lockin/normalize.js"));
const { marketRanks } = await import(path.join(ROOT, "lib/valuation/market.js"));
const { baseAtRank } = await import(path.join(ROOT, "lib/valuation/index.js"));

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "results.json");
const B = Number(process.env.BOOT ?? 2000);
const GRID = Array.from({ length: 101 }, (_, i) => i / 100);
const MIN_PLAYED = 10;
const WINDOW_ROWS = 82;
const INSEASON_FROM_WEEK = 4;
const Q_FIXED = 0.8;
const TODAY = process.env.AS_OF ?? new Date().toISOString().slice(0, 10);

// ---------- data ----------
const players = cached("https://api.sleeper.app/v1/players/nba");
const league = cached(`https://api.sleeper.app/v1/league/${LEAGUE}`);
const rosters = cached(`https://api.sleeper.app/v1/league/${LEAGUE}/rosters`);
if (!players || !league || !rosters) {
  console.error("study: Sleeper players / league / rosters not in the cache. Run fetch.mjs first (set LOCKIN_CACHE_DIR to reuse the lock-in study's cache).");
  process.exit(1);
}
const scoring = league.scoring_settings;
const sched = indexSchedule(fs.existsSync(path.join(CACHE, "api.sleeper.app_schedule_nba_regular_2026.json")) ? JSON.parse(fs.readFileSync(path.join(CACHE, "api.sleeper.app_schedule_nba_regular_2026.json"), "utf8")) : cached(`https://api.sleeper.app/schedule/nba/regular/${CURRENT}`), String(CURRENT));
const isComplete = (row) => {
  if (Number(row.season) < CURRENT) return true;
  const g = row.gameId ? sched.games.get(row.gameId) : null;
  return g ? g.status === "complete" : false;
};
const name = (id) => players[id]?.full_name ?? `#${id}`;

const logs = new Map();
function logOf(pid) {
  if (logs.get(pid)?.done) return logs.get(pid).log;
  const parts = [];
  for (const s of LOG_SEASONS) {
    const raw = cached(logUrl(pid, s));
    if (raw === undefined) return null; // never fetched: unknown, not zero (D19)
    parts.push(normalizeSeasonLog(raw, { playerId: pid, season: String(s), scoring, isComplete }));
  }
  const log = mergeLogs(...parts).filter((g) => g.complete === true);
  logs.set(pid, { done: true, log });
  return log;
}

// ---------- seasons, weeks, game counts ----------
/** weeks of season s (union over every loaded log), and the share of team-weeks with k games */
const seasonWeeks = new Map();
const kShare = new Map();
function scanSeasons(ids) {
  const tw = new Map();
  const weeks = new Map();
  for (const id of ids) {
    const log = logOf(id);
    if (!log) continue;
    for (const g of log) {
      const s = Number(g.season);
      if (!weeks.has(s)) weeks.set(s, new Set());
      weeks.get(s).add(g.week);
      const k = `${s}|${g.team}|${g.week}`;
      if (!tw.has(k)) tw.set(k, new Set());
      tw.get(k).add(g.gameId ?? g.date);
    }
  }
  for (const [s, set] of weeks) seasonWeeks.set(s, [...set].sort((a, b) => a - b));
  const counts = new Map();
  for (const [k, set] of tw) {
    const s = Number(k.split("|")[0]);
    if (!counts.has(s)) counts.set(s, new Map());
    const c = counts.get(s);
    c.set(set.size, (c.get(set.size) ?? 0) + 1);
  }
  for (const [s, c] of counts) {
    const tot = [...c.values()].reduce((a, b) => a + b, 0);
    kShare.set(s, [...c].map(([k, n]) => ({ k, p: n / tot })).sort((a, b) => a.k - b.k));
  }
}

/** Expected banked score of an empty slot over k games (policy.js slotWeight, numbers' `fresh`). */
export const fresh = (r, q, k) => {
  let v = 0;
  for (let i = 1; i <= Math.min(k, MODEL.kMax); i++) v = q * r[i] + (1 - q) * v;
  return v;
};
const perWeek = (r, q, share) => share.reduce((t, { k, p }) => t + p * fresh(r, q, k), 0);
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ---------- signals as of a date ----------
/**
 * window: the last 82 completed team-game rows (DNPs included) from the season of `asOf`
 * and the one before it (at a preseason date, the prior season only). L82 = the lock engine's reservation values on that window's played
 * scores at its play rate (shrunk like MODEL: +8 played of 10 prior rows), averaged over a
 * week's game-count mix. P82 = plain mean points per team game (DNPs as 0). engine = the
 * live next-game model (playerModel) as of the same date over the same game-count mix.
 * S80 = L82 with the play rate fixed at 0.8 for everyone (availability-neutral: shape and
 * level only). MU = plain mean of played games. edge80 = S80 minus the same with every played
 * score replaced by his mean: the spread-only part, at a fixed play rate.
 */
function signals(pid, asOf, share) {
  const log = logOf(pid);
  if (!log) return null;
  const S = seasonOfDate(asOf);
  const rows = log.filter((g) => g.date < asOf && (Number(g.season) === S || Number(g.season) === S - 1)).slice(-WINDOW_ROWS);
  const played = rows.filter((g) => g.sp > 0);
  if (played.length < MIN_PLAYED) return { eligible: false, played: played.length };
  const sample = played.map((g) => g.fp);
  const qRaw = played.length / rows.length;
  const q = Math.min(1, Math.max(MODEL.playFloor, (played.length + MODEL.playPriorRate * MODEL.playPriorRows) / (rows.length + MODEL.playPriorRows)));
  const r = reservationValues(sample, q).r;
  const mu = mean(sample);
  const sd = Math.sqrt(mean(sample.map((x) => (x - mu) ** 2)));
  const s2 = [...sample].sort((a, b) => a - b);
  const p90 = s2[Math.floor(0.9 * (s2.length - 1))];
  const m = playerModel(log, asOf);
  return {
    eligible: true,
    played: played.length,
    rows: rows.length,
    L82: perWeek(r, q, share),
    P82: mu * qRaw,
    engine: perWeek(m.r, m.q.value, share),
    mean: mu,
    sd,
    p90,
    q,
    edge3: r[3] - mu,
    S80: perWeek(reservationValues(sample, Q_FIXED).r, Q_FIXED, share),
    MU: mu,
    edge80: perWeek(reservationValues(sample, Q_FIXED).r, Q_FIXED, share) - perWeek(reservationValues(sample.map(() => mu), Q_FIXED).r, Q_FIXED, share),
  };
}

// ---------- realized outcome ----------
/** One week replayed under the per-player rule: lock the first score at or above his hold value. */
function bankedWeek(log, rowsOfWeek) {
  const k = rowsOfWeek.length;
  if (!k) return { banked: 0, best: 0 };
  const m = playerModel(log, rowsOfWeek[0].date);
  let best = 0;
  for (const g of rowsOfWeek) if (g.sp > 0) best = Math.max(best, g.fp);
  for (let i = 0; i < k; i++) {
    const g = rowsOfWeek[i];
    const x = g.sp > 0 ? g.fp : 0;
    const after = k - 1 - i;
    if (after === 0) return { banked: x, best };
    if (g.sp > 0 && x >= holdValue(m, after, null)) return { banked: x, best };
  }
  return { banked: 0, best };
}
const outcomeMemo = new Map();
/** Mean banked points per week over season s's weeks in [fromWeek, toWeek], zeros included. */
function outcome(pid, s, fromWeek = 1, toWeek = Infinity) {
  const key = `${pid}|${s}|${fromWeek}|${toWeek}`;
  if (outcomeMemo.has(key)) return outcomeMemo.get(key);
  const log = logOf(pid);
  if (!log) return null;
  const weeks = (seasonWeeks.get(s) || []).filter((w) => w >= fromWeek && w <= toWeek);
  const byWeek = new Map();
  for (const g of log) if (Number(g.season) === s) (byWeek.get(g.week) ?? byWeek.set(g.week, []).get(g.week)).push(g);
  let t = 0;
  let tb = 0;
  let playedWeeks = 0;
  for (const w of weeks) {
    const rows = (byWeek.get(w) || []).sort((a, b) => (a.date < b.date ? -1 : 1));
    const { banked, best } = bankedWeek(log, rows);
    t += banked;
    tb += best;
    if (rows.some((g) => g.sp > 0)) playedWeeks++;
  }
  const res = weeks.length ? { banked: t / weeks.length, best: tb / weeks.length, weeks: weeks.length, playedWeeks } : null;
  outcomeMemo.set(key, res);
  return res;
}

// ---------- market ----------
function market(y, { rookies = false } = {}) {
  const proj = projections(y);
  const rows = Object.entries(proj).map(([playerId, v]) => ({
    playerId,
    dynastyAdp: v?.adp_dynasty ?? null,
    redraftAdp: v?.adp_std ?? null,
    searchRank: v?.adp_std != null && v.adp_std < 999 ? v.adp_std : null,
    yearsExp: rookies ? (players[playerId]?.years_exp ?? null) : null,
  }));
  return marketRanks(rows).ranks;
}

// ---------- the blend (lib/valuation/production.js effectiveRanks, generalised) ----------
/** pool: [{id, mr, sig}] -> Map id -> effective rank (a permutation of the pool's own ranks). */
export function blendRanks(pool, w) {
  const n = pool.length;
  const span = Math.max(1, n - 1);
  const byM = [...pool].sort((a, b) => a.mr - b.mr || a.id.localeCompare(b.id));
  const mp = new Map(byM.map((p, i) => [p.id, i / span]));
  const sp = new Map([...pool].sort((a, b) => b.sig - a.sig || a.id.localeCompare(b.id)).map((p, i) => [p.id, i / span]));
  const ranks = byM.map((p) => p.mr);
  const key = (p) => (1 - w) * mp.get(p.id) + w * sp.get(p.id);
  const out = new Map();
  [...pool].sort((a, b) => key(a) - key(b) || a.mr - b.mr || a.id.localeCompare(b.id)).forEach((p, i) => out.set(p.id, ranks[i]));
  return out;
}

// ---------- stats ----------
function rankAvg(a) {
  const n = a.length;
  const idx = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Array(n);
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && a[idx[j + 1]] === a[idx[i]]) j++;
    for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}
function pearson(x, y) {
  const n = x.length;
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}
const spearman = (x, y) => pearson(rankAvg(x), rankAvg(y));
function ols(x, y) {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
  }
  const b = sxy / sxx;
  return { a: my - b * mx, b };
}
const rmse = (pred, y) => Math.sqrt(mean(pred.map((p, i) => (p - y[i]) ** 2)));
function resid(y, z) {
  const { a, b } = ols(z, y);
  return y.map((v, i) => v - a - b * z[i]);
}
const partialSpearman = (x, y, z) => pearson(resid(rankAvg(x), rankAvg(z)), resid(rankAvg(y), rankAvg(z)));
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pct = (a, q) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};
const ci = (a) => [pct(a, 0.025), pct(a, 0.975)];
const r3 = (x) => Math.round(x * 1000) / 1000;

// ---------- build the samples ----------
/** rows for one snapshot: pool of market top-300 with an eligible signal; outcome per horizon */
function snapshotRows(y, asOf, { horizon = 1, fromWeek = 1, toWeek = Infinity, share, rookies = false, ids = null } = {}) {
  const mk = market(y, { rookies });
  const out = [];
  let inMarket = 0;
  let noLog = 0;
  let thin = 0;
  for (const [id, m] of mk) {
    if (ids ? !ids.has(id) && m.rank > POOL_TOP : m.rank > POOL_TOP) continue;
    inMarket++;
    const sg = signals(id, asOf, share);
    if (!sg) {
      noLog++;
      continue;
    }
    if (!sg.eligible) {
      thin++;
      continue;
    }
    let o = null;
    if (horizon === 1) o = outcome(id, y, fromWeek, toWeek);
    else {
      const o1 = outcome(id, y);
      const o2 = outcome(id, y + 1);
      if (o1 && o2) o = { banked: (o1.banked + 0.9 * o2.banked) / 1.9, best: (o1.best + 0.9 * o2.best) / 1.9 };
    }
    if (!o) continue;
    out.push({ id, y, mr: m.rank, ...sg, y1: o.banked, best: o.best, playedWeeks: o.playedWeeks ?? null });
  }
  return { rows: out, counts: { inMarket, noLog, thin, used: out.length } };
}

/** For each grid weight, every row's predicted value (base curve at its effective rank). */
function valueGrid(rowsBySnap, sigKey) {
  return GRID.map((w) => {
    const v = [];
    for (const rows of rowsBySnap) {
      const eff = blendRanks(rows.map((r) => ({ id: r.id, mr: r.mr, sig: r[sigKey] })), w);
      for (const r of rows) v.push(baseAtRank(eff.get(r.id)) / 1000);
    }
    return v;
  });
}

function fitWeight(trainSnaps, sigKey, target = "y1", seed = 7) {
  const y = trainSnaps.flat().map((r) => r[target]);
  const V = valueGrid(trainSnaps, sigKey);
  const loss = V.map((v) => {
    const { a, b } = ols(v, y);
    return rmse(v.map((x) => a + b * x), y);
  });
  const best = loss.indexOf(Math.min(...loss));
  // cluster bootstrap by player for the weight's interval (predictions held fixed, units resampled)
  const flat = trainSnaps.flat();
  const byPlayer = new Map();
  flat.forEach((r, i) => (byPlayer.get(r.id) ?? byPlayer.set(r.id, []).get(r.id)).push(i));
  const clusters = [...byPlayer.values()];
  const rand = rng(seed);
  const ws = [];
  for (let b = 0; b < Math.min(B, 1000); b++) {
    const idx = [];
    for (let c = 0; c < clusters.length; c++) idx.push(...clusters[Math.floor(rand() * clusters.length)]);
    const yy = idx.map((i) => y[i]);
    let bl = Infinity;
    let bw = 0;
    V.forEach((v, gi) => {
      const vv = idx.map((i) => v[i]);
      const { a, b: bb } = ols(vv, yy);
      const l = rmse(vv.map((x) => a + bb * x), yy);
      if (l < bl - 1e-12) {
        bl = l;
        bw = GRID[gi];
      }
    });
    ws.push(bw);
  }
  const calib = (gi) => ols(V[gi], y);
  return { w: GRID[best], wCI: ci(ws), loss, calib0: calib(0), calibW: calib(best), nTrain: flat.length, playersTrain: clusters.length };
}

function evaluate(testRows, sigKey, fit, target = "y1", seed = 11) {
  const y = testRows.map((r) => r[target]);
  const v0 = testRows.map((r) => baseAtRank(r.mr) / 1000);
  const eff = blendRanks(testRows.map((r) => ({ id: r.id, mr: r.mr, sig: r[sigKey] })), fit.w);
  const v1 = testRows.map((r) => baseAtRank(eff.get(r.id)) / 1000);
  const p0 = v0.map((x) => fit.calib0.a + fit.calib0.b * x);
  const p1 = v1.map((x) => fit.calibW.a + fit.calibW.b * x);
  const stat = (idx) => {
    const yy = idx.map((i) => y[i]);
    const a0 = idx.map((i) => v0[i]);
    const a1 = idx.map((i) => v1[i]);
    const q0 = idx.map((i) => p0[i]);
    const q1 = idx.map((i) => p1[i]);
    return { rho0: spearman(a0, yy), rho1: spearman(a1, yy), r0: pearson(a0, yy), r1: pearson(a1, yy), rmse0: rmse(q0, yy), rmse1: rmse(q1, yy) };
  };
  const all = stat(y.map((_, i) => i));
  const byPlayer = new Map();
  testRows.forEach((r, i) => (byPlayer.get(r.id) ?? byPlayer.set(r.id, []).get(r.id)).push(i));
  const clusters = [...byPlayer.values()];
  const rand = rng(seed);
  const boot = { rho0: [], rho1: [], r0: [], r1: [], rmse0: [], rmse1: [], dRho: [], dR: [], dRmse: [] };
  for (let b = 0; b < B; b++) {
    const idx = [];
    for (let c = 0; c < clusters.length; c++) idx.push(...clusters[Math.floor(rand() * clusters.length)]);
    const s = stat(idx);
    for (const k of ["rho0", "rho1", "r0", "r1", "rmse0", "rmse1"]) boot[k].push(s[k]);
    boot.dRho.push(s.rho1 - s.rho0);
    boot.dR.push(s.r1 - s.r0);
    boot.dRmse.push(s.rmse1 - s.rmse0);
  }
  const sig = testRows.map((r) => r[sigKey]);
  const mr = testRows.map((r) => r.mr);
  return {
    n: testRows.length,
    players: clusters.length,
    w: fit.w,
    market: { rho: r3(all.rho0), rhoCI: ci(boot.rho0).map(r3), r: r3(all.r0), rCI: ci(boot.r0).map(r3), rmse: r3(all.rmse0), rmseCI: ci(boot.rmse0).map(r3) },
    blend: { rho: r3(all.rho1), rhoCI: ci(boot.rho1).map(r3), r: r3(all.r1), rCI: ci(boot.r1).map(r3), rmse: r3(all.rmse1), rmseCI: ci(boot.rmse1).map(r3) },
    delta: { rho: r3(all.rho1 - all.rho0), rhoCI: ci(boot.dRho).map(r3), r: r3(all.r1 - all.r0), rCI: ci(boot.dR).map(r3), rmse: r3(all.rmse1 - all.rmse0), rmseCI: ci(boot.dRmse).map(r3), pRmseNotBetter: r3(boot.dRmse.filter((d) => d >= 0).length / B) },
    seDRmse: r3(Math.sqrt(mean(boot.dRmse.map((d) => (d - mean(boot.dRmse)) ** 2)))),
    signalAlone: { rho: r3(spearman(sig, y)) },
    sseByMarketBand: [[1, 30], [31, 60], [61, 120], [121, POOL_TOP]].map(([lo, hi]) => {
      const idx = testRows.map((r, i) => (r.mr >= lo && r.mr <= hi ? i : -1)).filter((i) => i >= 0);
      return { band: `${lo}-${hi}`, n: idx.length, market: Math.round(idx.reduce((t, i) => t + (p0[i] - y[i]) ** 2, 0)), blend: Math.round(idx.reduce((t, i) => t + (p1[i] - y[i]) ** 2, 0)) };
    }),
    partialGivenMarket: r3(partialSpearman(sig, y, mr.map((x) => -x))),
    meanOutcome: r3(mean(y)),
  };
}

// ---------- run ----------
const t0 = Date.now();
const allIds = new Set();
for (const y of [2022, 2023, 2024, 2025, CURRENT]) for (const [id, m] of market(y)) if (m.rank <= POOL_TOP) allIds.add(id);
for (const r of rosters) for (const id of r.players || []) if (id && id !== "0") allIds.add(id);
scanSeasons(allIds);
const shareOf = (s) => kShare.get(s) ?? kShare.get(s - 1);
const preseason = (y) => `${y}-10-01`;
console.log("seasons/weeks:", [...seasonWeeks].map(([s, w]) => `${s}:${w.length}`).join(" "));
console.log("k mix 2024:", kShare.get(2024)?.map((x) => `${x.k}:${x.p.toFixed(2)}`).join(" "));

const snaps = {};
const counts = {};
for (const y of [2022, 2023, 2024, 2025]) {
  const s = snapshotRows(y, preseason(y), { share: shareOf(y - 1) });
  snaps[y] = s.rows;
  counts[y] = s.counts;
}
const two = {};
for (const y of [2022, 2024]) two[y] = snapshotRows(y, preseason(y), { horizon: 2, share: shareOf(y - 1) }).rows;

// the in-season forward test: signal as of week 4's first game, outcome weeks 4..last complete
const w2026 = seasonWeeks.get(CURRENT) || [];
const completeWeeks = w2026.filter((w) => {
  const games = [...sched.games.values()].filter((g) => g.week === w);
  return games.length && games.every((g) => g.status === "complete");
});
const lastWeek = Math.max(...completeWeeks);
const wk4 = [...sched.games.values()].filter((g) => g.week === INSEASON_FROM_WEEK).map((g) => g.date).sort()[0];
const ins = snapshotRows(CURRENT, wk4, { fromWeek: INSEASON_FROM_WEEK, toWeek: lastWeek, share: shareOf(CURRENT - 1), rookies: true });
console.log(`2026 forward: as of ${wk4}, outcome weeks ${INSEASON_FROM_WEEK}-${lastWeek}`);

const results = { asOf: TODAY, design: { MIN_PLAYED, WINDOW_ROWS, POOL_TOP, B, grid: "0..1 by 0.01", inSeason: { asOf: wk4, weeks: [INSEASON_FROM_WEEK, lastWeek] } }, counts, signals: {} };
for (const sigKey of ["L82", "P82", "engine", "S80", "MU"]) {
  const fitH1 = fitWeight([snaps[2022], snaps[2023], snaps[2024]], sigKey);
  const fitH2 = fitWeight([two[2022]], sigKey);
  const fitSel = fitWeight([snaps[2022], snaps[2023]], sigKey);
  const selection = evaluate(snaps[2024], sigKey, fitSel);
  const res = {
    fitH1: { w: fitH1.w, wCI: fitH1.wCI, n: fitH1.nTrain, players: fitH1.playersTrain, calib0: fitH1.calib0, calibW: fitH1.calibW, lossCurve: fitH1.loss.filter((_, i) => i % 10 === 0).map(r3) },
    fitH2: { w: fitH2.w, wCI: fitH2.wCI, n: fitH2.nTrain },
    selection2024: selection,
    testH1_2025: evaluate(snaps[2025], sigKey, fitH1),
    testH2_2024: evaluate(two[2024], sigKey, fitH2),
    test2026: evaluate(ins.rows, sigKey, fitH1),
    test2026_bestWeekOutcome: evaluate(ins.rows, sigKey, fitH1, "best"),
    testH1_2025_bestWeekOutcome: evaluate(snaps[2025], sigKey, fitH1, "best"),
  };
  results.signals[sigKey] = res;
  const f = (e) => `n=${e.n} rho ${e.market.rho}->${e.blend.rho} (d ${e.delta.rho} [${e.delta.rhoCI}]) rmse ${e.market.rmse}->${e.blend.rmse} (d ${e.delta.rmse} [${e.delta.rmseCI}]) partial ${e.partialGivenMarket}`;
  console.log(`\n== ${sigKey}: w(H1 train 2022-24) ${fitH1.w} [${fitH1.wCI}] n=${fitH1.nTrain}; w(H2 train 2022) ${fitH2.w} [${fitH2.wCI}]`);
  console.log(`  selection (train 22-23 -> 2024, w ${fitSel.w}): ${f(selection)}`);
  console.log(`  TEST H1 2025: ${f(res.testH1_2025)}`);
  console.log(`  TEST H2 2024-25: ${f(res.testH2_2024)}`);
  console.log(`  TEST 2026 wk${INSEASON_FROM_WEEK}-${lastWeek}: ${f(res.test2026)}`);
}
results.counts2026 = ins.counts;

// ---------- what the primary test could and could not detect (L82) ----------
{
  const Phi = (z) => 0.5 * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z ** 3))); // normal CDF, close approximation
  const L = results.signals.L82;
  const t = L.testH1_2025;
  const se = t.seDRmse;
  const curve = fitWeight([snaps[2022], snaps[2023], snaps[2024]], "L82");
  const inSampleGain = curve.loss[0] - Math.min(...curve.loss);
  const pooledSe = se / Math.sqrt((t.n + L.test2026.n) / t.n);
  // log-rank calibration (the curve is convex; a linear map of value is misspecified), fitted on training
  const tr = [...snaps[2022], ...snaps[2023], ...snaps[2024]];
  const effTr = [];
  for (const y of [2022, 2023, 2024]) {
    const e = blendRanks(snaps[y].map((r) => ({ id: r.id, mr: r.mr, sig: r.L82 })), curve.w);
    for (const r of snaps[y]) effTr.push(e.get(r.id));
  }
  const yTr = tr.map((r) => r.y1);
  const c0 = ols(tr.map((r) => Math.log(r.mr)), yTr);
  const c1 = ols(effTr.map((x) => Math.log(x)), yTr);
  const T = snaps[2025];
  const eff = blendRanks(T.map((r) => ({ id: r.id, mr: r.mr, sig: r.L82 })), curve.w);
  const yT = T.map((r) => r.y1);
  results.power = {
    seDRmse2025: se,
    detectableGain: r3(1.96 * se),
    inSampleGain: r3(inSampleGain),
    powerAtInSampleGain: r3(Phi(inSampleGain / se - 1.96)),
    zOf2025VsInSampleGain: r3((t.delta.rmse + inSampleGain) / se),
    pooled2025_2026: { n: t.n + L.test2026.n, se: r3(pooledSe), powerAtSelectionGain: r3(Phi(0.071 / pooledSe - 1.96)) },
    trainRows: curve.nTrain,
    trainPlayers: curve.playersTrain,
    logRankCalibration2025: { market: r3(rmse(T.map((r) => c0.a + c0.b * Math.log(r.mr)), yT)), blend: r3(rmse(T.map((r) => c1.a + c1.b * Math.log(eff.get(r.id))), yT)) },
  };
  console.log("\npower / calibration (L82):", JSON.stringify(results.power));
  console.log("SSE by market band, 2025 (L82):", JSON.stringify(t.sseByMarketBand));
}

// ---------- incremental: does lock-in add over plain production? ----------
/** Partial rank correlations: L given market; P given market; L given market AND P; edge given both. */
function incremental(rows, target = "y1") {
  const rk = rankAvg;
  const y = rows.map((r) => r[target]);
  const mr = rows.map((r) => -r.mr);
  const L = rows.map((r) => r.L82);
  const P = rows.map((r) => r.P82);
  const E = rows.map((r) => r.edge80);
  const X = [rk(mr), rk(P)];
  const n = rows.length;
  const cols = [Array(n).fill(1), X[0], X[1]];
  const A = cols.map((ci_) => cols.map((cj) => ci_.reduce((s, x, k) => s + x * cj[k], 0)));
  const resid2 = (v) => {
    const M = A.map((row, i) => [...row, cols[i].reduce((s, x, k) => s + x * v[k], 0)]);
    for (let i = 0; i < 3; i++) {
      let p = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      [M[i], M[p]] = [M[p], M[i]];
      for (let r = 0; r < 3; r++) if (r !== i) {
        const f = M[r][i] / M[i][i];
        for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c];
      }
    }
    const beta = M.map((row, i) => row[3] / row[i]);
    return v.map((x, k) => x - beta[0] - beta[1] * X[0][k] - beta[2] * X[1][k]);
  };
  const ry = resid2(rk(y));
  return {
    n,
    rhoLP: r3(spearman(L, P)),
    partialL_givenMarket: r3(partialSpearman(L, y, mr)),
    partialP_givenMarket: r3(partialSpearman(P, y, mr)),
    partialL_givenMarketAndP: r3(pearson(resid2(rk(L)), ry)),
    partialEdge_givenMarketAndP: r3(pearson(resid2(rk(E)), ry)),
    seApprox: r3(1 / Math.sqrt(Math.max(1, n - 4))),
  };
}
results.incremental = {
  train2022_24: incremental([...snaps[2022], ...snaps[2023], ...snaps[2024]]),
  test2025: incremental(snaps[2025]),
  test2024_twoSeason: incremental(two[2024]),
  test2026: incremental(ins.rows),
};
console.log("\nincremental (partial rank correlations):");
for (const [k, v] of Object.entries(results.incremental)) console.log(`  ${k}:`, JSON.stringify(v));

// ---------- current rosters: where market and lock-in disagree most ----------
{
  const owner = new Map();
  for (const r of rosters) for (const id of r.players || []) owner.set(id, r.roster_id);
  const rosteredIds = new Set(owner.keys());
  const mk = market(CURRENT, { rookies: true });
  const share = shareOf(CURRENT - 1);
  const pool = [];
  for (const [id, m] of mk) {
    if (m.rank > POOL_TOP && !rosteredIds.has(id)) continue;
    const sg = signals(id, TODAY, share);
    if (sg?.eligible) pool.push({ id, mr: m.rank, ...sg });
  }
  const w = results.signals.L82.fitH1.w;
  const span = pool.length - 1;
  const mp = new Map([...pool].sort((a, b) => a.mr - b.mr || a.id.localeCompare(b.id)).map((p, i) => [p.id, i / span]));
  const lp = new Map([...pool].sort((a, b) => b.L82 - a.L82 || a.id.localeCompare(b.id)).map((p, i) => [p.id, i]));
  const eff = blendRanks(pool.map((p) => ({ id: p.id, mr: p.mr, sig: p.L82 })), w);
  const rows = pool
    .filter((p) => rosteredIds.has(p.id))
    .map((p) => ({
      id: p.id,
      name: name(p.id),
      rosterId: owner.get(p.id),
      marketRank: p.mr,
      lockinRankInPool: lp.get(p.id) + 1,
      pctGap: r3(mp.get(p.id) - lp.get(p.id) / span),
      effRank: eff.get(p.id),
      valueEffectPct: Math.round((baseAtRank(eff.get(p.id)) / baseAtRank(p.mr) - 1) * 100),
      L82: r3(p.L82),
      mean: r3(p.mean),
      sd: r3(p.sd),
      p90: r3(p.p90),
      q: r3(p.q),
      edge3: r3(p.edge3),
      edge80: r3(p.edge80),
      played: p.played,
      age: players[p.id]?.age ?? null,
    }))
    .sort((a, b) => Math.abs(b.pctGap) - Math.abs(a.pctGap));
  results.current = { asOf: TODAY, pool: pool.length, rostered: rosteredIds.size, rosteredInPool: rows.length, w, top10: rows.slice(0, 10), all: rows };
  console.log(`\ncurrent rosters (as of ${TODAY}, pool ${pool.length}, rostered in pool ${rows.length}, w ${w}):`);
  for (const r of rows.slice(0, 10)) console.log(`  ${r.name.padEnd(24)} mkt #${String(r.marketRank).padStart(3)} lock-in #${String(r.lockinRankInPool).padStart(3)} gap ${r.pctGap} -> eff #${r.effRank} ${r.valueEffectPct}%  L ${r.L82} mean ${r.mean} sd ${r.sd} q ${r.q} age ${r.age}`);
}

fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
console.log(`\nwrote ${path.relative(ROOT, OUT)} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
