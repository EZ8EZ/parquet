// Trade backtest (D248). Does the market price at the time of a trade say which side came out
// ahead? Inputs: the data branch's history (HIST) and Sleeper's frozen per-season dynasty ADP
// snapshots (SNAP: projNNNN.json). Read-only; prints a report. See docs/DECISIONS.md D248.
// Run: for each season y, `git show origin/data:history/$y/{transactions,matchups,drafts}.json` into
// $HIST/$y-<name>.json, and curl https://api.sleeper.app/v1/projections/nba/regular/$y into
// $SNAP/proj$y.json; then `HIST=... SNAP=... BLEND=1 node scripts/calibration/trades/study.mjs`.
import fs from "node:fs";
import { baseAtRank, pickValue } from "../../../lib/valuation/index.js";
import { DYNASTY_WEIGHT } from "../../../lib/valuation/market.js";

const HIST = process.env.HIST, SNAP = process.env.SNAP;
const SEASONS = [2022, 2023, 2024, 2025, 2026];
const NOW = 2026, TEAMS = 14, BLEND = process.env.BLEND === "1";
const j = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

// Market rank per season: order of Sleeper's dynasty ADP in that season's frozen snapshot.
const rankBy = {};
for (const y of SEASONS) {
  const d = j(`${SNAP}/proj${y}.json`);
  // BLEND=1 ranks like the live app (D116): exp(0.45 ln dynastyADP + 0.55 ln redraftADP), where
  // the snapshot's adp_std is Sleeper's redraft ADP. Default: dynasty ADP alone.
  const ok = (v) => v > 0 && v < 999;
  const key = (v) => (BLEND && ok(v.adp_dynasty) && ok(v.adp_std) ? Math.exp(DYNASTY_WEIGHT * Math.log(v.adp_dynasty) + (1 - DYNASTY_WEIGHT) * Math.log(v.adp_std)) : ok(v.adp_dynasty) ? v.adp_dynasty : null);
  const rows = Object.entries(d).map(([pid, v]) => [pid, v ? key(v) : null]).filter(([, k]) => k != null).sort((a, b) => a[1] - b[1]);
  rankBy[y] = new Map(rows.map(([pid], i) => [pid, i + 1]));
}
const playerVal = (pid, y) => { const r = rankBy[y].get(pid); return r ? baseAtRank(r) : 0; };
const pickVal = (round, season, asOf) => (Number(season) < asOf ? 0 : pickValue(round, Number(season) - asOf, { teams: TEAMS, season: String(season) }));

// Drafted player for a pick: (season, round, original roster) -> player id.
const drafted = new Map();
for (const y of SEASONS) {
  for (const dr of j(`${HIST}/${y}-drafts.json`)) {
    if (dr.status !== "complete" || !dr.picks) continue;
    const s2r = dr.slot_to_roster_id || {};
    for (const p of dr.picks) drafted.set(`${dr.season}|${p.round}|${s2r[p.draft_slot] ?? p.roster_id}`, p.player_id);
  }
}
// Points per player per (season, week), from every roster's matchup rows.
const pts = []; // { y, w, pid, p }
for (const y of SEASONS) {
  const m = j(`${HIST}/${y}-matchups.json`).weeks;
  for (const [w, rows] of Object.entries(m)) for (const r of rows) for (const [pid, p] of Object.entries(r.players_points || {})) pts.push({ y, w: Number(w), pid, p });
}
const ptsSince = (pid, y, w) => pts.reduce((s, x) => (x.pid === pid && (x.y > y || (x.y === y && x.w > w)) ? s + x.p : s), 0);
const draftWeek = 0; // a drafted player counts from week 1 of his draft season

const trades = [];
for (const y of SEASONS) {
  const t = j(`${HIST}/${y}-transactions.json`);
  const all = Array.isArray(t) ? t : Object.values(t).flat();
  for (const x of all) if (x.type === "trade" && x.status === "complete") trades.push({ y, x });
}
const rows = [];
for (const { y, x } of trades) {
  const parties = [...new Set(x.roster_ids || [])];
  if (parties.length !== 2) continue; // two-team trades only
  const side = (rid) => {
    const players = Object.entries(x.adds || {}).filter(([, r]) => r === rid).map(([pid]) => pid);
    const picks = (x.draft_picks || []).filter((d) => d.owner_id === rid);
    let then = 0, now = 0, points = 0, pickShareThen = 0, unresolved = 0;
    for (const pid of players) { then += playerVal(pid, y); now += playerVal(pid, NOW); points += ptsSince(pid, y, x.leg || 0); }
    for (const d of picks) {
      const v = pickVal(d.round, d.season, y); then += v; pickShareThen += v;
      const pid = drafted.get(`${d.season}|${d.round}|${d.roster_id}`);
      if (pid) { now += playerVal(pid, NOW); points += ptsSince(pid, Number(d.season), draftWeek); }
      else { now += pickVal(d.round, d.season, NOW); if (Number(d.season) >= NOW) unresolved++; }
    }
    return { rid, then, now, points, pickShareThen, unresolved, n: players.length + picks.length };
  };
  const [a, b] = parties.map(side);
  if (a.then + b.then === 0) continue;
  rows.push({ y, id: x.transaction_id, a, b });
}

// Spearman rank correlation
const rk = (v) => { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = Array(v.length); for (let i = 0; i < o.length;) { let k = i; while (k + 1 < o.length && o[k + 1][0] === o[i][0]) k++; for (let m = i; m <= k; m++) r[o[m][1]] = (i + k) / 2; i = k + 1; } return r; };
const pear = (x, y) => { const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n; let sxy = 0, sx = 0, sy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sx += (x[i] - mx) ** 2; sy += (y[i] - my) ** 2; } return sxy / Math.sqrt(sx * sy); };
const spear = (x, y) => pear(rk(x), rk(y));
// Bootstrap over trades (seeded LCG so the run is reproducible)
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const boot = (set, f, n = 2000) => { const v = []; for (let b = 0; b < n; b++) { const s = set.map(() => set[Math.floor(rnd() * set.length)]); v.push(f(s)); } v.sort((p, q) => p - q); return [v[Math.floor(n * 0.025)], v[Math.floor(n * 0.975)]]; };
const share = (s, k) => s.a[k] / (s.a[k] + s.b[k] || 1);
const fmt = (v) => v.toFixed(2);
const report = (label, set, k) => {
  const s = set.filter((r) => r.a[k] + r.b[k] > 0);
  const rho = spear(s.map((r) => share(r, "then")), s.map((r) => share(r, k)));
  const ci = boot(s, (bs) => { const t = bs.filter((r) => r.a[k] + r.b[k] > 0); return spear(t.map((r) => share(r, "then")), t.map((r) => share(r, k))); });
  // "favourite" = side the market priced higher at the time; does it end ahead?
  const decided = s.filter((r) => Math.abs(share(r, "then") - 0.5) > 0.05);
  const hit = decided.filter((r) => (share(r, "then") > 0.5) === (share(r, k) > 0.5)).length;
  console.log(`${label}: n=${s.length}  spearman(price share then, ${k} share) = ${fmt(rho)} [${fmt(ci[0])}, ${fmt(ci[1])}]  favourite ends ahead ${hit}/${decided.length} (${(100 * hit / decided.length).toFixed(0)}%)`);
};
{
  let seen = 0, miss = 0;
  for (const { y, x } of trades) for (const pid of Object.keys(x.adds || {})) { seen++; if (!rankBy[y].has(pid)) miss++; }
  console.log(`traded players with no rank in their season's snapshot (priced 0): ${miss} of ${seen}`);
  const po = rows.filter((r) => r.a.pickShareThen === 0 && r.b.pickShareThen === 0);
  console.log(`player-only trades: ${po.length}`);
}
console.log(`two-team trades priced: ${rows.length} of ${trades.length}`);
console.log(`by season: ${SEASONS.map((y) => `${y}:${rows.filter((r) => r.y === y).length}`).join(" ")}`);
const lop = rows.map((r) => Math.max(share(r, "then"), 1 - share(r, "then"))).sort((p, q) => p - q);
console.log(`how even at the time: median bigger-side share ${fmt(lop[Math.floor(lop.length / 2)])}, ${lop.filter((v) => v > 0.6).length} of ${lop.length} past 60/40`);
report("All trades, value now", rows, "now");
report("All trades, points since", rows, "points");
const settled = rows.filter((r) => r.y <= 2024);
report("2022-24 trades, value now", settled, "now");
report("2022-24 trades, points since", settled, "points");
const unres = rows.filter((r) => r.a.unresolved + r.b.unresolved > 0).length;
console.log(`trades still holding an undrafted pick (2026+): ${unres} of ${rows.length}`);
// Picks: does the side that took more pick value end ahead or behind its price?
const pickSide = rows.map((r) => { const pa = r.a.pickShareThen / (r.a.then || 1), pb = r.b.pickShareThen / (r.b.then || 1); const s = pa >= pb ? r.a : r.b, o = pa >= pb ? r.b : r.a; return { priceThen: s.then / (s.then + o.then), nowShare: s.now / (s.now + o.now || 1) }; });
const drift = pickSide.map((p) => p.nowShare - p.priceThen).sort((p, q) => p - q);
console.log(`pick-heavier side: median (value-now share - price share) = ${fmt(drift[Math.floor(drift.length / 2)])}; ahead of its price in ${drift.filter((d) => d > 0).length} of ${drift.length}`);
// Managers: mean price share received, and mean (now share - price share), min 5 trades
const byMgr = new Map();
for (const r of rows) for (const [me, them] of [[r.a, r.b], [r.b, r.a]]) {
  const e = byMgr.get(me.rid) || []; e.push({ price: me.then / (me.then + them.then), gain: me.now / (me.now + them.now || 1) - me.then / (me.then + them.then) }); byMgr.set(me.rid, e);
}
console.log("roster | trades | mean price share received | mean value-now drift vs price");
for (const [rid, e] of [...byMgr].sort((p, q) => p[0] - q[0])) if (e.length >= 5) console.log(`${String(rid).padStart(6)} | ${String(e.length).padStart(6)} | ${fmt(e.reduce((s, v) => s + v.price, 0) / e.length).padStart(25)} | ${fmt(e.reduce((s, v) => s + v.gain, 0) / e.length).padStart(10)}`);
// Who does the market price favour in a lopsided trade: the side taking more pick value, or the
// side taking more player value? If player-heavy sides keep "overpaying", this league prices picks
// above the app's pick curve (or the curve prices them too low) - a revealed pick price.
{
  const lop = rows.filter((r) => Math.abs(share(r, "then") - 0.5) > 0.1);
  let pickSideRich = 0, playerSideRich = 0;
  for (const r of lop) {
    const pa = r.a.pickShareThen / (r.a.then || 1), pb = r.b.pickShareThen / (r.b.then || 1);
    if (pa === pb) continue;
    const pickSide = pa > pb ? r.a : r.b, other = pa > pb ? r.b : r.a;
    if (pickSide.then > other.then) pickSideRich++; else playerSideRich++;
  }
  // Implied pick multiplier: the factor k on every pick's price that makes the league's trades
  // most even (minimises the mean squared log price ratio across all trades).
  const imbalance = (k) => rows.reduce((s, r) => { const va = r.a.then - r.a.pickShareThen + k * r.a.pickShareThen, vb = r.b.then - r.b.pickShareThen + k * r.b.pickShareThen; return va > 0 && vb > 0 ? s + Math.log(va / vb) ** 2 : s; }, 0);
  let best = 1, bestV = Infinity; for (let k = 0.25; k <= 6; k += 0.05) { const v = imbalance(k); if (v < bestV) { bestV = v; best = k; } }
  const kBoot = boot(rows, (bs) => { const im = (k) => bs.reduce((s, r) => { const va = r.a.then - r.a.pickShareThen + k * r.a.pickShareThen, vb = r.b.then - r.b.pickShareThen + k * r.b.pickShareThen; return va > 0 && vb > 0 ? s + Math.log(va / vb) ** 2 : s; }, 0); let b = 1, bv = Infinity; for (let k = 0.25; k <= 6; k += 0.05) { const v = im(k); if (v < bv) { bv = v; b = k; } } return b; }, 400);
  const lopAt = (k) => rows.filter((r) => { const va = r.a.then - r.a.pickShareThen + k * r.a.pickShareThen, vb = r.b.then - r.b.pickShareThen + k * r.b.pickShareThen; return Math.max(va, vb) / (va + vb) > 0.6; }).length;
  console.log(`lopsided (>60/40) trades: market favours the pick-heavier side in ${pickSideRich}, the player-heavier side in ${playerSideRich}`);
  console.log(`implied pick multiplier that best evens the league's trades: ${fmt(best)} [${fmt(kBoot[0])}, ${fmt(kBoot[1])}]; trades past 60/40 at k=1: ${lopAt(1)}, at k=${fmt(best)}: ${lopAt(best)}`);
}
// Every rookie-draft pick since 2022: the app's price for the pick at its draft (seasonsOut 0)
// against what the player taken there is worth today. Ratio of sums by draft, bootstrap by pick.
{
  const all = [];
  for (const y of SEASONS) for (const dr of j(`${HIST}/${y}-drafts.json`)) {
    if (dr.status !== "complete" || !dr.picks) continue;
    if (dr.picks.length > TEAMS * 3) continue; // the startup draft is held out (D27)
    for (const p of dr.picks) all.push({ season: Number(dr.season), round: p.round, price: pickVal(p.round, dr.season, Number(dr.season)), now: playerVal(p.player_id, NOW) });
  }
  const ratio = (s) => s.reduce((a, p) => a + p.now, 0) / (s.reduce((a, p) => a + p.price, 0) || 1);
  for (const yr of [...new Set(all.map((p) => p.season))].sort()) { const s = all.filter((p) => p.season === yr); const ci = boot(s, ratio, 1000); console.log(`draft ${yr}: n=${s.length} picks, value now / app price at draft = ${fmt(ratio(s))} [${fmt(ci[0])}, ${fmt(ci[1])}]`); }
  for (const rd of [1, 2]) { const s = all.filter((p) => p.round === rd); const ci = boot(s, ratio, 1000); console.log(`round ${rd}, all drafts: n=${s.length}, ratio ${fmt(ratio(s))} [${fmt(ci[0])}, ${fmt(ci[1])}]`); }
}
