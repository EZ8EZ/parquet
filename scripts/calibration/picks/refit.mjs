// Pick-curve refit (D250). Draft-night conversion on the live pricing basis: each rookie-draft
// pick 2023-2026 (the startup draft held out, D27) is worth the model's value of the player taken
// there, ranked in that season's frozen Sleeper snapshot with the app's dynasty/redraft blend
// (D116), run through baseAtRank (D117) and the rookie multiplier ratio 0.825 (D117). Fit
// V(k) = floor + (top - floor) e^(-d (k - 1)) to the per-slot means by quasi-Poisson WLS, with
// the exact by-class bootstrap (all 4^4 resamples). Inputs as in scripts/calibration/trades/study.mjs
// (HIST, SNAP). Prints the fit and the current curve beside it.
import fs from "node:fs";
import { baseAtRank, slotValue } from "../../../lib/valuation/index.js";
import { DYNASTY_WEIGHT } from "../../../lib/valuation/market.js";
const { HIST, SNAP } = process.env;
const CLASSES = [2023, 2024, 2025, 2026], K = 42, MULT = 0.825;
const j = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const ok = (v) => v > 0 && v < 999;
const byClass = {}; // year -> array[42] of values by overall slot
for (const y of CLASSES) {
  const d = j(`${SNAP}/proj${y}.json`);
  const key = (v) => (ok(v.adp_dynasty) && ok(v.adp_std) ? Math.exp(DYNASTY_WEIGHT * Math.log(v.adp_dynasty) + (1 - DYNASTY_WEIGHT) * Math.log(v.adp_std)) : ok(v.adp_dynasty) ? v.adp_dynasty : null);
  const order = Object.entries(d).map(([pid, v]) => [pid, v ? key(v) : null]).filter(([, k]) => k != null).sort((a, b) => a[1] - b[1]);
  const rank = new Map(order.map(([pid], i) => [pid, i + 1]));
  const dr = j(`${HIST}/${y}-drafts.json`).find((x) => x.status === "complete" && x.picks?.length === K && String(x.season) === String(y));
  const vals = Array(K).fill(0);
  for (const p of dr.picks) { const r = rank.get(p.player_id); vals[p.pick_no - 1] = r ? baseAtRank(r) * MULT : 0; }
  byClass[y] = vals;
}
const means = (cls) => Array.from({ length: K }, (_, k) => cls.reduce((s, y) => s + byClass[y][k], 0) / cls.length);
const f = ([top, d, fl], k) => fl + (top - fl) * Math.exp(-d * (k - 1));
function fit(m) {
  const loss = (p) => m.reduce((s, y, i) => { const v = f(p, i + 1); return v > 0 ? s + (y - v) ** 2 / v : Infinity; }, 0);
  let best = [2000, 0.25, 30], bl = loss(best);
  for (let top = 500; top <= 9000; top += 50) for (let d = 0.08; d <= 0.5; d += 0.005) for (const fl of [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80]) { const l = loss([top, d, fl]); if (l < bl) { bl = l; best = [top, d, fl]; } }
  return best;
}
const point = fit(means(CLASSES));
const boots = [];
for (const a of CLASSES) for (const b of CLASSES) for (const c of CLASSES) for (const e of CLASSES) boots.push(fit(means([a, b, c, e])));
const q = (i, p) => { const s = boots.map((x) => x[i]).sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
console.log(`fit: top ${point[0]} [${q(0, 0.05)}, ${q(0, 0.95)}]  decay ${point[1].toFixed(3)} [${q(1, 0.05).toFixed(3)}, ${q(1, 0.95).toFixed(3)}]  floor ${point[2]} [${q(2, 0.05)}, ${q(2, 0.95)}]  (5-95%, 256 class resamples)`);
const m = means(CLASSES);
console.log("slot | observed mean | fit | current");
for (const k of [1, 2, 3, 5, 7, 10, 14, 15, 21, 28, 29, 35, 42]) console.log(`${String(k).padStart(4)} | ${m[k - 1].toFixed(0).padStart(13)} | ${f(point, k).toFixed(0).padStart(5)} | ${slotValue(k).toFixed(0).padStart(7)}`);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const cur = Array.from({ length: K }, (_, i) => slotValue(i + 1)), fitv = Array.from({ length: K }, (_, i) => f(point, i + 1));
for (const [lab, lo, hi] of [["round 1", 0, 14], ["round 2", 14, 28], ["round 3", 28, 42]]) console.log(`${lab}: observed/current ${(sum(m.slice(lo, hi)) / sum(cur.slice(lo, hi))).toFixed(2)}x, fit/current ${(sum(fitv.slice(lo, hi)) / sum(cur.slice(lo, hi))).toFixed(2)}x`);
