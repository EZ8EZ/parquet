// Is "this league pays a premium for picks" the league, or one or two managers? (D252)
// Same inputs as study.mjs (HIST, SNAP). Read-only; prints a report.
// Run: HIST=... SNAP=... node scripts/calibration/trades/gate.mjs
import fs from "node:fs";
import { baseAtRank, pickValue } from "../../../lib/valuation/index.js";
import { DYNASTY_WEIGHT } from "../../../lib/valuation/market.js";

const { HIST, SNAP } = process.env;
const SEASONS = [2022, 2023, 2024, 2025, 2026], TEAMS = 14;
const j = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const ok = (v) => v > 0 && v < 999;
const rankBy = {};
for (const y of SEASONS) {
  const key = (v) => (!v || !ok(v.adp_dynasty) ? null : ok(v.adp_std) ? Math.exp(DYNASTY_WEIGHT * Math.log(v.adp_dynasty) + (1 - DYNASTY_WEIGHT) * Math.log(v.adp_std)) : v.adp_dynasty);
  rankBy[y] = new Map(Object.entries(j(`${SNAP}/proj${y}.json`)).map(([p, v]) => [p, key(v)]).filter(([, k]) => k != null).sort((a, b) => a[1] - b[1]).map(([p], i) => [p, i + 1]));
}
const rows = [];
for (const y of SEASONS) {
  const t = j(`${HIST}/${y}-transactions.json`);
  for (const x of Array.isArray(t) ? t : Object.values(t).flat()) {
    const parties = [...new Set(x.roster_ids || [])];
    if (x.type !== "trade" || x.status !== "complete" || parties.length !== 2) continue;
    const [a, b] = parties.map((rid) => {
      const pl = Object.entries(x.adds || {}).filter(([, r]) => r === rid).map(([p]) => { const r = rankBy[y].get(p); return r ? baseAtRank(r) : 0; });
      const picks = (x.draft_picks || []).filter((d) => d.owner_id === rid && Number(d.season) >= y).map((d) => ({ round: d.round, v: pickValue(d.round, Number(d.season) - y, { teams: TEAMS, season: String(d.season) }) }));
      return { rid, n: pl.length + picks.length, players: pl.reduce((s, v) => s + v, 0), picks: picks.reduce((s, p) => s + p.v, 0), firsts: picks.filter((p) => p.round === 1).reduce((s, p) => s + p.v, 0) };
    });
    if (a.players + a.picks > 0 && b.players + b.picks > 0) rows.push({ y, a, b });
  }
}
// The estimator from study.mjs: the pick multiplier that makes the trades most even.
const kOf = (set, f = (s, k) => s.players + k * s.picks) => {
  let best = 1, bv = Infinity;
  for (let i = 5; i <= 160; i++) { const k = i * 0.05; let v = 0; for (const r of set) { const p = f(r.a, k), q = f(r.b, k); if (p > 0 && q > 0) v += Math.log(p / q) ** 2; } if (v < bv) { bv = v; best = k; } }
  return best;
};
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const ci = (v) => { v.sort((p, q) => p - q); return `[${v[Math.floor(v.length * 0.025)].toFixed(2)}, ${v[Math.floor(v.length * 0.975)].toFixed(2)}]`; };
const boot = (set, f, n = 500) => ci(Array.from({ length: n }, () => f(set.map(() => set[Math.floor(rnd() * set.length)]))));
const withPicks = rows.filter((r) => r.a.picks + r.b.picks > 0);
console.log(`two-team trades with value on both sides: ${rows.length}; with a pick: ${withPicks.length}`);
console.log(`multiplier, all: ${kOf(rows).toFixed(2)} ${boot(rows, kOf)}`);

const ids = [...new Set(rows.flatMap((r) => [r.a.rid, r.b.rid]))].sort((p, q) => p - q);
// Manager-cluster bootstrap: resample managers; a trade counts as often as both its managers were drawn.
const cl = []; for (let b = 0; b < 500; b++) { const w = new Map(); ids.forEach(() => { const i = ids[Math.floor(rnd() * ids.length)]; w.set(i, (w.get(i) || 0) + 1); }); const s = []; for (const r of rows) for (let c = (w.get(r.a.rid) || 0) * (w.get(r.b.rid) || 0); c > 0; c--) s.push(r); if (s.length > 20) cl.push(kOf(s)); }
console.log(`multiplier, managers resampled: ${ci(cl)}`);
console.log("leave one manager out:");
for (const i of ids) { const s = rows.filter((r) => r.a.rid !== i && r.b.rid !== i); console.log(`  without ${String(i).padStart(2)}: ${kOf(s).toFixed(2)} (n=${s.length})`); }
let lo = Infinity, pair; for (let i = 0; i < ids.length; i++) for (let q = i + 1; q < ids.length; q++) { const s = rows.filter((r) => ![ids[i], ids[q]].includes(r.a.rid) && ![ids[i], ids[q]].includes(r.b.rid)); const k = kOf(s); if (k < lo) { lo = k; pair = [ids[i], ids[q], s.length]; } }
console.log(`leave two out, lowest: ${lo.toFixed(2)} without ${pair[0]} and ${pair[1]} (n=${pair[2]})`);

// Who is on the pick-taking side when the market says that side was short?
const tilt = new Map(ids.map((i) => [i, { sold: 0, bought: 0 }]));
let paid = 0, tot = 0;
for (const { a, b } of rows) { const na = a.picks - b.picks; if (na === 0) continue; const buy = na > 0 ? a : b, sell = na > 0 ? b : a; tot++; if (buy.players + buy.picks < sell.players + sell.picks) { paid++; tilt.get(buy.rid).bought++; tilt.get(sell.rid).sold++; } }
console.log(`net pick-taker is short on market price in ${paid} of ${tot}; distinct managers taking picks short: ${[...tilt.values()].filter((t) => t.bought).length} of ${ids.length}`);
console.log(`  by manager (times took picks short): ${[...tilt].map(([i, t]) => `${i}:${t.bought}`).join(" ")}`);

for (const [l, s] of [["2022-24", rows.filter((r) => r.y <= 2024)], ["2025-26", rows.filter((r) => r.y >= 2025)], ...SEASONS.map((y) => [y, rows.filter((r) => r.y === y)])]) console.log(`multiplier ${l}: ${kOf(s).toFixed(2)} ${boot(s, kOf, 300)} (n=${s.length})`);
const firsts = (s, k) => s.players + (s.picks - s.firsts) + k * s.firsts, later = (s, k) => s.players + s.firsts + k * (s.picks - s.firsts);
console.log(`firsts only: ${kOf(rows, firsts).toFixed(2)} ${boot(rows, (s) => kOf(s, firsts))}`);
console.log(`rounds 2+ only: ${kOf(rows, later).toFixed(2)} ${boot(rows, (s) => kOf(s, later))}`);

// Does it help on trades it has not seen? Held-out median |log ratio|, leaving one manager's trades out.
const err = (s, k) => s.map((r) => Math.abs(Math.log((r.a.players + k * r.a.picks) / (r.b.players + k * r.b.picks)))).filter(Number.isFinite);
const med = (v) => { v.sort((p, q) => p - q); return v[Math.floor(v.length / 2)]; };
const e1 = [], ek = []; for (const i of ids) { const te = rows.filter((r) => r.a.rid === i), k = kOf(rows.filter((r) => r.a.rid !== i && r.b.rid !== i)); e1.push(...err(te, 1)); ek.push(...err(te, k)); }
console.log(`held out by manager: median gap factor ${Math.exp(med(e1)).toFixed(2)}x at market, ${Math.exp(med(ek)).toFixed(2)}x at the league multiplier`);

// Placebo: the pick multiplier's rival explanation is counting pieces. If the side with more pieces
// is simply priced low, k > 1 could be a consolidation effect. Refit where piece counts are equal.
const eq = rows.filter((r) => r.a.n === r.b.n); console.log(`equal piece counts: ${kOf(eq).toFixed(2)} ${boot(eq, kOf)} (n=${eq.length})`);
// Joint fit with a per-piece exponent: side value = (sum) * n^g.
let bj = [Infinity]; for (let g = -1; g <= 1.001; g += 0.1) for (let k = 0.5; k <= 6; k += 0.1) { let v = 0; for (const r of rows) v += Math.log(((r.a.players + k * r.a.picks) * r.a.n ** g) / ((r.b.players + k * r.b.picks) * r.b.n ** g)) ** 2; if (v < bj[0]) bj = [v, k, g]; }
console.log(`joint fit: pick multiplier ${bj[1].toFixed(1)}, piece-count exponent ${bj[2].toFixed(1)}`);

// Two multipliers at once: firsts and rounds 2+. Coarse log grid, then intervals by trade.
const GRID = Array.from({ length: 25 }, (_, i) => 0.5 * 1.12 ** i); // 0.5 .. 7.6
const two = (set) => { let b = [Infinity, 1, 1]; for (const f of GRID) for (const l of GRID) { let v = 0; for (const { a, b: q } of set) { const p1 = a.players + f * a.firsts + l * (a.picks - a.firsts), p2 = q.players + f * q.firsts + l * (q.picks - q.firsts); v += Math.log(p1 / p2) ** 2; } if (v < b[0]) b = [v, f, l]; } return b; };
{
  const [, f, l] = two(rows), F = [], L = [];
  for (let b = 0; b < 400; b++) { const [, x, y] = two(rows.map(() => rows[Math.floor(rnd() * rows.length)])); F.push(x); L.push(y); }
  console.log(`joint: firsts ${f.toFixed(2)} ${ci(F)}, rounds 2+ ${l.toFixed(2)} ${ci(L)}`);
  const ho = []; for (const i of ids) { const [, x, y] = two(rows.filter((r) => r.a.rid !== i && r.b.rid !== i)); for (const { a, b: q } of rows.filter((r) => r.a.rid === i)) ho.push(Math.abs(Math.log((a.players + x * a.firsts + y * (a.picks - a.firsts)) / (q.players + x * q.firsts + y * (q.picks - q.firsts))))); }
  console.log(`held out by manager, two multipliers: ${Math.exp(med(ho)).toFixed(2)}x`);
}
// Is the estimator itself biased? Rebuild every trade so it is fair at k = 1 plus noise as wide as
// the real residual, keeping each side's picks, and refit. An honest estimator centres on 1.
{
  const norm = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const resid = rows.map((r) => Math.log((r.a.players + 2.4 * r.a.picks) / (r.b.players + 2.4 * r.b.picks)));
  const sd = Math.sqrt(resid.reduce((s, v) => s + v * v, 0) / resid.length);
  const sim = () => rows.flatMap(({ a, b }) => {
    // Move only the side holding more player value, so its total equals the other side's times noise.
    const [big, small] = a.players >= b.players ? [a, b] : [b, a];
    const target = (small.players + small.picks) * Math.exp(sd * norm());
    return [{ a: { ...big, players: Math.max(0, target - big.picks) }, b: small }];
  });
  const k = [], l = [], f = []; for (let i = 0; i < 300; i++) { const s = sim(); k.push(kOf(s)); f.push(kOf(s, firsts)); l.push(kOf(s, later)); }
  const m = (v) => med([...v]).toFixed(2);
  console.log(`null simulation (true multiplier 1, residual sd ${sd.toFixed(2)}): all picks median ${m(k)} ${ci(k)}; firsts ${m(f)} ${ci(f)}; rounds 2+ ${m(l)} ${ci(l)}`);
}
// How big are later-round picks in these trades at all?
console.log(`rounds 2+ share of all value traded at market: ${(100 * rows.reduce((s, r) => s + r.a.picks - r.a.firsts + r.b.picks - r.b.firsts, 0) / rows.reduce((s, r) => s + r.a.players + r.a.picks + r.b.players + r.b.picks, 0)).toFixed(1)}%`);
