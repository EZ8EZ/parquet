#!/usr/bin/env node
/**
 * Does the schedule move a team's week? (D179) The weekly lines (D175) gave every team the same
 * level each week; in lock-in a slot banks the best of its player's games, so a 1-game week and a
 * 4-game week should not bank the same.
 *
 * Every regular-season team-week of the past lock-in seasons (2022-2025, the copies that pass the
 * lock-pattern check, lib/maxpf): the roster that week (Sleeper's matchups), each player valued by
 * the lock engine as of the week's first day (his form from earlier games only; play chance by the
 * absence-streak rule, scripts/odds/roster-strength.mjs). With that roster and form held fixed,
 * lib/odds/schedule.js projects every regular week of that season from his NBA team's games, so
 *
 *   x = projected banked points this week - the same roster's average week     (schedule only)
 *   y = banked points this week - the team's season average                    (what happened)
 *
 * and y on x through the origin, both centred within each team-season, gives the coefficient the
 * board uses. Leave-one-season-out RMSE against no shift says whether it helps out of sample.
 *
 *   LOCKIN_CACHE_DIR=<cache> node scripts/odds/schedule_backtest.mjs          (prints)
 *   WRITE=1 ... -> lib/odds/scheduleFit.data.js
 *
 * Offline: reads scripts/lockin/cache only (opponent_data2.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAll, WT } from "../lockin/opponent_data2.mjs";
import { loadEngine, streakQ } from "./roster-strength.mjs";
import { scheduleWeeks, slopeThroughOrigin } from "../../lib/odds/schedule.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const E = await loadEngine(WT);
const { TRUE_MAX_PF } = await import(`${WT}/lib/maxpf/trueMaxPf.data.js`);
const { ROSTER_FIT } = await import(`${WT}/lib/odds/rosterFit.data.js`);
const { MODEL } = await import(`${WT}/lib/lockin/model.js`);
const SEASONS = ["2022", "2023", "2024", "2025"];
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const r2 = (x) => Math.round(x * 100) / 100;
const r1 = (x) => Math.round(x * 10) / 10;

const { seasons, players: PLAYERS, logOf } = loadAll();
const positions = (p) => PLAYERS[p]?.fantasy_positions || [];
const availability = streakQ(E, ROSTER_FIT.streakAvailability);

const rows = [];
let skippedPlayers = 0;
for (const season of SEASONS) {
  const S = seasons[season];
  const d = TRUE_MAX_PF.seasons[season];
  const labels = (S.league.roster_positions || []).filter((p) => !["BN", "IR", "TAXI"].includes(p));
  const reg = d.regularWeeks;
  const firstDate = (w) => [...S.sched.games.values()].filter((g) => g.week === w).map((g) => g.date).sort()[0];
  const gamesIn = (team, w) => (S.sched.teamWeek.get(`${team}|${w}`) || []).length;
  for (let w = 1; w <= reg; w++) {
    const asOf = firstDate(w);
    if (!asOf) continue;
    for (const m of S.matchups[w] || []) {
      const banked = d.weeks[w]?.find((r) => r[0] === m.roster_id)?.[3];
      if (banked == null) continue;
      const ps = [];
      for (const pid of m.players || []) {
        if (!pid || pid === "0") continue;
        const log = logOf(pid);
        if (!log.some((g) => g.date < asOf && g.sp > 0)) { skippedPlayers++; continue; }
        // his NBA team as of the week: his latest row of this season before it, else the players file
        const team = log.filter((g) => g.season === season && g.date < asOf).at(-1)?.team || log.filter((g) => g.season === season).at(0)?.team || PLAYERS[pid]?.team;
        const dist = E.nextGameDistribution(log, asOf);
        const q = Math.max(0.02, availability(pid, log, asOf));
        const r = E.reservationValues(dist.sample, q, MODEL.kMax).r;
        ps.push({ pos: positions(pid), r, q, games: Array.from({ length: reg }, (_, i) => gamesIn(team, i + 1)) });
      }
      const sw = scheduleWeeks(labels, ps, reg);
      rows.push({ season, w, rid: m.roster_id, banked, proj: sw.weeks[w - 1].total, avg: sw.avg, games: sw.weeks[w - 1].games, x: sw.weeks[w - 1].total - sw.avg });
    }
  }
  console.log(`${season}: ${rows.filter((r) => r.season === season).length} team-weeks`);
}

// centre within each team-season
const key = (r) => `${r.season}|${r.rid}`;
const groups = new Map();
for (const r of rows) (groups.get(key(r)) || groups.set(key(r), []).get(key(r))).push(r);
for (const g of groups.values()) {
  const my = mean(g.map((r) => r.banked));
  const mx = mean(g.map((r) => r.x));
  for (const r of g) { r.yC = r.banked - my; r.xC = r.x - mx; }
}
const fit = slopeThroughOrigin(rows.map((r) => r.xC), rows.map((r) => r.yC));
// leave one season out: no shift against b x fitted on the other three
let seBase = 0, seFit = 0;
const bySeason = {};
for (const hold of SEASONS) {
  const tr = rows.filter((r) => r.season !== hold);
  const te = rows.filter((r) => r.season === hold);
  const b = slopeThroughOrigin(tr.map((r) => r.xC), tr.map((r) => r.yC)).b;
  const own = slopeThroughOrigin(te.map((r) => r.xC), te.map((r) => r.yC));
  let sb = 0, sf = 0;
  for (const r of te) { sb += r.yC ** 2; sf += (r.yC - b * r.xC) ** 2; }
  seBase += sb; seFit += sf;
  bySeason[hold] = { n: te.length, b: r2(own.b), rmseNone: r2(Math.sqrt(sb / te.length)), rmseFit: r2(Math.sqrt(sf / te.length)) };
}
const sdX = Math.sqrt(mean(rows.map((r) => r.xC ** 2)));
// does the weekly spread change with the schedule? residual sd in thirds of x
const sorted = [...rows].sort((a, b) => a.xC - b.xC);
const third = Math.floor(sorted.length / 3);
const resSd = (rs) => r1(Math.sqrt(mean(rs.map((r) => (r.yC - fit.b * r.xC) ** 2))));
const spreadByThird = { light: resSd(sorted.slice(0, third)), middle: resSd(sorted.slice(third, 2 * third)), heavy: resSd(sorted.slice(2 * third)) };
const gamesRange = [Math.min(...rows.map((r) => r.games)), Math.max(...rows.map((r) => r.games))];

const out = {
  builtAt: new Date().toISOString().slice(0, 10),
  seasons: SEASONS,
  availability: "streak",
  n: rows.length,
  teamSeasons: groups.size,
  b: r2(fit.b),
  se: r2(fit.se),
  ci: fit.ci.map(r2),
  sdShift: r1(sdX),
  rmseNone: r2(Math.sqrt(seBase / rows.length)),
  rmseFit: r2(Math.sqrt(seFit / rows.length)),
  bySeason,
  spreadByThird,
  starterGames: gamesRange,
  skippedPlayerWeeks: skippedPlayers,
};
console.log(JSON.stringify(out, null, 1));
if (process.env.WRITE === "1") {
  fs.writeFileSync(path.join(ROOT, "lib/odds/scheduleFit.data.js"), `// The schedule in the weekly lines (D179): written by scripts/odds/schedule_backtest.mjs on ${out.builtAt}. Re-run it; do not edit.
// b: banked points per projected point of schedule (that week's projection minus the roster's average week), through the
// origin on values centred within each team-season, n team-weeks; rmse is leave-one-season-out, with no shift (None) and b x (Fit).
export const SCHEDULE_FIT = ${JSON.stringify(out, null, 1)};
`);
  console.log("Wrote lib/odds/scheduleFit.data.js");
}
