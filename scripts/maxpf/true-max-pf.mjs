#!/usr/bin/env node
/**
 * TRUE MAX PF for a lock-in league (D146), every team, every week, every season.
 *
 * Sleeper's max PF in lock-in mode only re-scores the players who were in the starting
 * slots (each starter's best game). The true ceiling is the whole roster: each week, put
 * any rostered player in any slot he is eligible for, each player once, each banking his
 * best game of that week; the true max is the best such lineup (a maximum-weight assignment
 * of players to the seven slots, lib/lockin/assign.js). Also kept per week: the starters-
 * only max (what Sleeper reports) and the points actually banked.
 *
 *   node scripts/maxpf/true-max-pf.mjs           -> lib/maxpf/trueMaxPf.data.js
 *
 * Box scores and rosters are stable across reads; banked points are not (Sleeper re-serves
 * past lock-in weeks with recomputed starters_points, D146). The true and starters-only max
 * use box scores only. "Actual" comes from the cached copies that pass the lock-pattern check
 * (2022-2025); for the current season it is left out per week (the standings carry the total).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAll, WT } from "../lockin/opponent_data2.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "lib/maxpf/trueMaxPf.data.js");
const N = await import(`${WT}/lib/lockin/normalize.js`);
const { eligible } = await import(`${WT}/lib/lockin/policy.js`);
const { maxWeightAssign } = await import(`${WT}/lib/lockin/assign.js`);
const V1 = "https://api.sleeper.app/v1";
const j = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};
const r1 = (x) => Math.round(x * 10) / 10;

const { seasons, logOf } = loadAll();
// positions: the players file sits in the study cache root, not where loadAll looks
const PLAYERS_FILE = path.join(ROOT, "scripts/lockin/cache/api.sleeper.app_v1_players_nba.json");
const players = fs.existsSync(PLAYERS_FILE) ? JSON.parse(fs.readFileSync(PLAYERS_FILE, "utf8")) : await j(`${V1}/players/nba`);
if (!Object.keys(players).length) throw new Error("no player positions");
const state = await j(`${V1}/state/nba`);
const out = { builtAt: new Date().toISOString().slice(0, 10), slots: null, seasons: {} };

// the current season: fresh rosters (stable across reads) and fresh box scores for completed weeks
const cur = seasons[state.season];
let curLogs = null;
if (cur) {
  const lastDone = Number(state.week) - 1;
  cur.weeks = lastDone;
  for (let w = 1; w <= lastDone; w++) cur.matchups[w] = await j(`${V1}/league/${cur.id}/matchups/${w}`);
  const schedRaw = await j(`https://api.sleeper.app/schedule/nba/regular/${state.season}`);
  cur.sched = N.indexSchedule(schedRaw, state.season);
  const ids = new Set();
  for (let w = 1; w <= lastDone; w++) for (const m of cur.matchups[w]) for (const p of m.players || []) ids.add(p);
  curLogs = new Map();
  const list = [...ids];
  for (let i = 0; i < list.length; i += 12) {
    await Promise.all(
      list.slice(i, i + 12).map(async (pid) => {
        const raw = await j(`https://api.sleeper.app/stats/nba/player/${pid}?season_type=regular&season=${state.season}&grouping=week`).catch(() => null);
        if (!raw) return;
        curLogs.set(pid, N.normalizeSeasonLog(raw, { playerId: pid, season: state.season, scoring: cur.scoring, isComplete: (row) => cur.sched.games.get(row.gameId)?.status === "complete" }));
      }),
    );
  }
}

for (const [season, S] of Object.entries(seasons).sort()) {
  const labels = (S.league.roster_positions || []).filter((p) => !["BN", "IR", "TAXI"].includes(p));
  out.slots = labels;
  const regularWeeks = (S.league.settings?.playoff_week_start ?? 21) - 1;
  const isCurrent = season === state.season;
  const weeks = {};
  const bestOf = (pid, w) => {
    const log = isCurrent ? curLogs?.get(pid) || [] : logOf(pid).filter((g) => g.season === season);
    let best = null;
    for (const g of log) if (g.week === w && g.complete && g.sp > 0 && (best == null || g.fp > best)) best = g.fp;
    return best;
  };
  for (let w = 1; w <= S.weeks; w++) {
    const rows = [];
    for (const m of S.matchups[w] || []) {
      const roster = (m.players || []).filter((p) => p && p !== "0");
      const best = roster.map((p) => bestOf(p, w));
      const pos = roster.map((p) => players[p]?.fantasy_positions || []);
      const M = labels.map((lab) => roster.map((p, k) => (best[k] != null && eligible(pos[k], lab) ? best[k] : -Infinity)));
      const A = maxWeightAssign(M);
      const trueMax = A.assign.reduce((t, k, i) => t + (k >= 0 && Number.isFinite(M[i][k]) ? M[i][k] : 0), 0);
      const starterMax = (m.starters || []).reduce((t, p) => t + (p && p !== "0" ? (bestOf(p, w) ?? 0) : 0), 0);
      const actual = isCurrent ? null : typeof m.points === "number" ? m.points : null;
      rows.push([m.roster_id, r1(trueMax), r1(starterMax), actual == null ? null : r1(actual)]);
    }
    if (rows.length) weeks[w] = rows.sort((a, b) => a[0] - b[0]);
  }
  out.seasons[season] = {
    leagueId: S.id,
    regularWeeks,
    owners: Object.fromEntries(S.rosters.map((r) => [r.roster_id, r.owner_id])),
    weeks,
  };
}

const body = `// True max PF per team and week (D146): written by scripts/maxpf/true-max-pf.mjs. Re-run it; do not edit.
// Row: [rosterId, trueMax (whole roster, best lineup), starterMax (starters only, Sleeper's), actual banked | null]
export const TRUE_MAX_PF = ${JSON.stringify(out)};
`;
fs.writeFileSync(OUT, body);
for (const [s, d] of Object.entries(out.seasons)) {
  const reg = Object.entries(d.weeks).filter(([w]) => Number(w) <= d.regularWeeks).flatMap(([, rows]) => rows);
  const tot = (k) => reg.reduce((t, r) => t + (r[k] ?? 0), 0) / 14;
  console.log(`${s}: ${Object.keys(d.weeks).length} weeks; per team, regular season: true max ${tot(1).toFixed(0)}, starters-only max ${tot(2).toFixed(0)}${reg.some((r) => r[3] != null) ? `, actual ${tot(3).toFixed(0)}` : ""}`);
}
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
