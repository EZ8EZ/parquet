#!/usr/bin/env node
/**
 * Does the current roster predict the rest of a season better than points scored so far? (D150)
 *
 * After K weeks of each past lock-in season (2022-2025, copies that pass the lock-pattern check),
 * every team gets PF (its banked points per week so far, lib/maxpf's verified copies) and R (its
 * week-K+1 roster's projected banked points per week, scripts/odds/roster-strength.mjs, as of the
 * first day of week K+1). The target is its banked points per week over the rest of the regular
 * season. All centred by season; each model is fitted on three seasons and tested on the fourth.
 *
 *   node scripts/odds/roster_backtest.mjs                 -> lib/odds/rosterFit.data.js
 *   AVAIL=rate|streak|injury node scripts/odds/roster_backtest.mjs   (default streak; prints only unless WRITE=1)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAll, WT } from "../lockin/opponent_data2.mjs";
import { loadEngine, rosterStrength, streakAvailability, streakQ } from "./roster-strength.mjs";
import { weeklySigma } from "../../lib/odds/weeklySigma.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const E = await loadEngine(WT);
const { TRUE_MAX_PF } = await import(`${WT}/lib/maxpf/trueMaxPf.data.js`);
const PLAYERS = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/lockin/cache/api.sleeper.app_v1_players_nba.json"), "utf8"));
const KS = [4, 6, 8, 10, 12];
const SEASONS = ["2022", "2023", "2024", "2025"];
const AVAIL = process.env.AVAIL || "streak";
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const { seasons, logOf } = loadAll();
// within-team weekly spread of banked points, pooled 2022-2025 (D151; the board's weeklySigma)
const SIGMA = weeklySigma(TRUE_MAX_PF, SEASONS).sigma;

const rostered = new Set();
for (const s of SEASONS) for (const w of Object.values(seasons[s].matchups)) for (const m of w) for (const p of m.players || []) rostered.add(p);
const table = streakAvailability([...rostered], logOf);
// injury rule: G = his team's games left in that season's fantasy regular season
const seasonAt = new Map(); // asOf -> season
const gamesLeft = (team, asOf) => {
  const S = seasons[seasonAt.get(asOf)];
  const reg = TRUE_MAX_PF.seasons[S.season].regularWeeks;
  return (S.sched.teamGames.get(team) || []).filter((g) => g.date >= asOf && g.week <= reg).length;
};
const injuryStats = {};
const availability = AVAIL === "rate" ? (pid, log, asOf) => E.playProbability(log, asOf).value : AVAIL === "injury" ? (await import("./injury-availability.mjs")).makeAvailability(E, { table, logOf, gamesLeft, stats: injuryStats }) : streakQ(E, table);
const positions = (p) => PLAYERS[p]?.fantasy_positions || [];

const rows = [];
for (const season of SEASONS) {
  const S = seasons[season];
  const d = TRUE_MAX_PF.seasons[season];
  const labels = (S.league.roster_positions || []).filter((p) => !["BN", "IR", "TAXI"].includes(p));
  const firstDate = (w) => [...S.sched.games.values()].filter((g) => g.week === w).map((g) => g.date).sort()[0];
  for (const K of KS) {
    const asOf = firstDate(K + 1);
    seasonAt.set(asOf, season);
    for (const m of S.matchups[K + 1] || []) {
      const rid = m.roster_id;
      const early = [], late = [];
      for (let w = 1; w <= d.regularWeeks; w++) {
        const b = d.weeks[w]?.find((r) => r[0] === rid)?.[3];
        if (b != null) (w <= K ? early : late).push(b);
      }
      if (early.length < K || !late.length) continue;
      const R = rosterStrength(E, { roster: [...(m.players || [])], asOf, labels, logOf, positions, availability }).total;
      rows.push({ season, K, rid, pf: mean(early), R, y: mean(late), nLate: late.length });
    }
  }
}

const centred = rows.map((r) => {
  const p = rows.filter((x) => x.season === r.season && x.K === r.K);
  return { ...r, pfC: r.pf - mean(p.map((x) => x.pf)), RC: r.R - mean(p.map((x) => x.R)), yC: r.y - mean(p.map((x) => x.y)) };
});
function ols(X, y) {
  const p = X[0].length;
  const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => X.reduce((s, x) => s + x[i] * x[j], 0)));
  const b = Array.from({ length: p }, (_, i) => X.reduce((s, x, n) => s + x[i] * y[n], 0));
  for (let i = 0; i < p; i++) {
    const pv = A[i][i];
    for (let j = i; j < p; j++) A[i][j] /= pv;
    b[i] /= pv;
    for (let r = 0; r < p; r++) if (r !== i) { const f = A[r][i]; for (let j = i; j < p; j++) A[r][j] -= f * A[i][j]; b[r] -= f * b[i]; }
  }
  return b;
}
const MODELS = { points: (r) => [r.pfC], roster: (r) => [r.RC], both: (r) => [r.pfC, r.RC] };
const byK = {};
for (const K of KS) {
  const data = centred.filter((r) => r.K === K);
  const res = {};
  for (const [name, f] of Object.entries(MODELS)) {
    let se = 0;
    for (const hold of SEASONS) {
      const tr = data.filter((r) => r.season !== hold);
      const b = ols(tr.map(f), tr.map((r) => r.yC));
      for (const r of data.filter((x) => x.season === hold)) se += (r.yC - f(r).reduce((s, x, i) => s + x * b[i], 0)) ** 2;
    }
    const coef = ols(data.map(f), data.map((r) => r.yC));
    const resid2 = mean(data.map((r) => (r.yC - f(r).reduce((s, x, i) => s + x * coef[i], 0)) ** 2));
    const noise2 = (SIGMA * SIGMA) / mean(data.map((r) => r.nLate));
    res[name] = { rmse: Math.round(Math.sqrt(se / data.length) * 100) / 100, coef: coef.map((c) => Math.round(c * 1000) / 1000), strengthSd: Math.round(Math.sqrt(Math.max(0, resid2 - noise2)) * 10) / 10 };
  }
  byK[K] = { n: data.length, ...res };
  console.log(`K=${K} (n=${data.length}): points ${res.points.rmse}  roster ${res.roster.rmse}  both ${res.both.rmse}  [coef ${res.both.coef.join(", ")}, strength sd ${res.both.strengthSd} vs ${res.points.strengthSd}]`);
}
if (AVAIL === "injury") {
  console.log(`injury rule applied to ${injuryStats.n || 0} player-dates (sigma ${SIGMA.toFixed(1)}):`, JSON.stringify(injuryStats.byCategory || {}));
  if (process.env.VERBOSE) for (const r of injuryStats.rows || []) console.log("  ", JSON.stringify(r));
}
if (process.env.WRITE === "1") {
  const out = { builtAt: new Date().toISOString().slice(0, 10), availability: AVAIL, seasons: SEASONS, sigma: Math.round(SIGMA * 10) / 10, streakAvailability: table, byK };
  fs.writeFileSync(path.join(ROOT, "lib/odds/rosterFit.data.js"), `// Roster-strength fit for the odds board (D150): written by scripts/odds/roster_backtest.mjs. Re-run it; do not edit.
// byK[K].both.coef = [points-so-far slope, roster-strength slope] on season-centred values; rmse is leave-one-season-out.
export const ROSTER_FIT = ${JSON.stringify(out, null, 1)};
`);
  console.log("Wrote lib/odds/rosterFit.data.js");
}
