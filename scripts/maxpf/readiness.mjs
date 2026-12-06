#!/usr/bin/env node
/**
 * MAX PF READINESS STUDY (D185). Does a roster's season true max PF rank go with how it finished,
 * and does LAST season's rank say anything about THIS season's finish?
 *
 *   node scripts/maxpf/readiness.mjs            print the study
 *   node scripts/maxpf/readiness.mjs --write    also write lib/maxpf/readiness.data.js
 *
 * Inputs: the bundled true max PF record (lib/maxpf/trueMaxPf.data.js, regular-season weeks only,
 * the same totals the page shows) and, per finished season, Sleeper's public rosters (regular-season
 * wins) and winners bracket (playoff teams and places 1-8, read with lib/playoffs.js seasonResult).
 * Everything is keyed by roster id, as the record is; a roster that changed managers stays one roster.
 *
 * Measures, each a pooled Spearman over within-season ranks (n = seasons x 14):
 *   same    season true max rank vs that season's wins and final place
 *   early   true max over the first K weeks (K = weeks the current season has so far) vs the finish
 *   prev    last season's true max rank vs this season's wins and final place
 *   prevW   last season's wins vs this season's wins (a baseline for "prev")
 * Final place: 1-8 from the winners bracket's placement games; the six teams that missed the
 * playoffs share place 11.5 (their order is not decided by a bracket). Plus playoff rates for the
 * top 4 by true max vs the other 10, a permutation p (y shuffled within season, 20,000 draws,
 * seed 185) and an approximate 95% interval (Fisher z).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WRITE = process.argv.includes("--write");
const { TRUE_MAX_PF: DATA } = await import(path.join(ROOT, "lib/maxpf/trueMaxPf.data.js"));
const { maxPfSeason, maxPfSeasons, maxPfWeeks } = await import(path.join(ROOT, "lib/maxpf/index.js"));
const { seasonResult } = await import(path.join(ROOT, "lib/playoffs.js"));
const S = await import(path.join(ROOT, "lib/maxpf/stats.js"));

const V1 = "https://api.sleeper.app/v1";
async function j(u) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return await r.json();
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
    }
  }
}

const seasons = maxPfSeasons(DATA).slice().reverse(); // oldest first
const current = seasons.at(-1);
const K = maxPfWeeks(current, DATA).regular.length;

// ------------------------------------------------------------------ outcomes per finished season
const outcome = {}; // season -> Map rosterId -> { wins, losses, ties, fpts, playoffs, place }
for (const season of seasons) {
  const id = DATA.seasons[season].leagueId;
  const [league, rosters, bracket] = await Promise.all([j(`${V1}/league/${id}`), j(`${V1}/league/${id}/rosters`), j(`${V1}/league/${id}/winners_bracket`)]);
  if (league.status !== "complete") continue;
  const games = (bracket || []).map((g) => ({ placement: g.p ?? null, winner: g.w ?? null, loser: g.l ?? null }));
  const res = seasonResult(season, games);
  if (res.championRosterId == null) continue;
  const inBracket = new Set((bracket || []).flatMap((g) => [g.t1, g.t2]).filter((x) => typeof x === "number"));
  const m = new Map();
  for (const r of rosters) {
    const st = r.settings || {};
    m.set(r.roster_id, {
      wins: st.wins ?? 0,
      losses: st.losses ?? 0,
      ties: st.ties ?? 0,
      fpts: (st.fpts ?? 0) + (st.fpts_decimal ?? 0) / 100,
      playoffs: inBracket.has(r.roster_id),
      place: res.placeByRoster.get(r.roster_id) ?? null,
    });
  }
  const playoffTeams = [...m.values()].filter((x) => x.playoffs).length;
  const placed = [...m.values()].filter((x) => x.place != null).length;
  if (playoffTeams !== placed) throw new Error(`${season}: ${playoffTeams} playoff teams but ${placed} places decided`);
  outcome[season] = m;
}
const finished = seasons.filter((s) => outcome[s]);
const missPlace = (14 + 8 + 1) / 2; // 11.5: the six non-playoff teams share places 9-14
const placeOf = (o) => o.place ?? missPlace;

const ranksOf = (season, opts = {}) => new Map(maxPfSeason(season, { data: DATA, ...opts }).rows.map((r) => [r.rosterId, r]));

function study(pairs) {
  // pairs: [{ season, rows: [{ x (higher = better), wins, place, playoffs, champion, xRank }] }]
  const groupsW = pairs.map((p) => ({ x: p.rows.map((r) => r.x), y: p.rows.map((r) => r.wins) }));
  const groupsP = pairs.map((p) => ({ x: p.rows.map((r) => r.x), y: p.rows.map((r) => -r.place) }));
  const w = S.pooledSpearman(groupsW);
  const f = S.pooledSpearman(groupsP);
  const all = pairs.flatMap((p) => p.rows);
  const top = all.filter((r) => r.xRank <= 4);
  const rest = all.filter((r) => r.xRank > 4);
  const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
  return {
    n: w.n,
    seasons: pairs.map((p) => p.season),
    wins: { rho: r3(w.rho), ci: S.rhoInterval(w.rho, w.n)?.map(r3), p: S.permutationP(groupsW) },
    finish: { rho: r3(f.rho), ci: S.rhoInterval(f.rho, f.n)?.map(r3), p: S.permutationP(groupsP) },
    perSeasonWins: pairs.map((p, i) => ({ season: p.season, rho: r3(S.spearman(groupsW[i].x, groupsW[i].y)) })),
    top4: { n: top.length, playoffs: top.filter((r) => r.playoffs).length, champions: top.filter((r) => r.champion).length, meanWins: r3(top.reduce((a, r) => a + r.wins, 0) / top.length) },
    rest: { n: rest.length, playoffs: rest.filter((r) => r.playoffs).length, champions: rest.filter((r) => r.champion).length, meanWins: r3(rest.reduce((a, r) => a + r.wins, 0) / rest.length) },
  };
}

const rowsFor = (season, xBy, xOf = (r) => r.trueMax) =>
  [...outcome[season].entries()].map(([rid, o]) => {
    const r = xBy.get(rid);
    if (!r) throw new Error(`${season}: roster ${rid} missing from the predictor`);
    return { rosterId: rid, x: xOf(r), xRank: r.rank, wins: o.wins, place: placeOf(o), playoffs: o.playoffs, champion: o.place === 1 };
  });

const same = study(finished.map((s) => ({ season: s, rows: rowsFor(s, ranksOf(s)) })));
const early = study(finished.map((s) => ({ season: s, rows: rowsFor(s, ranksOf(s, { throughWeek: K })) })));
const prevPairs = finished.filter((s) => finished.includes(String(Number(s) - 1)));
const prev = study(prevPairs.map((s) => ({ season: s, rows: rowsFor(s, ranksOf(String(Number(s) - 1))) })));
// baseline: last season's wins as the predictor (rank by wins, ties averaged)
const winsBy = (season) => {
  const m = outcome[season];
  const ids = [...m.keys()];
  const rk = S.avgRanks(ids.map((id) => m.get(id).wins), "desc");
  return new Map(ids.map((id, i) => [id, { trueMax: m.get(id).wins, rank: rk[i] }]));
};
const prevW = study(prevPairs.map((s) => ({ season: s, rows: rowsFor(s, winsBy(String(Number(s) - 1))) })));

const today = new Date().toISOString().slice(0, 10);
const result = { measured: today, recordBuilt: DATA.builtAt, earlyWeeks: K, missPlace, same, early, prev, prevWins: prevW };
console.log(JSON.stringify(result, null, 2));

if (WRITE) {
  const out = path.join(ROOT, "lib/maxpf/readiness.data.js");
  const body = [
    `// Max PF readiness study (D185): written by scripts/maxpf/readiness.mjs on ${today}, from the true max PF`,
    `// record built ${DATA.builtAt} and Sleeper's public rosters and winners brackets for ${finished.join(", ")}.`,
    `// n = ${same.n} team-seasons (same season, first ${K} weeks), ${prev.n} (last season -> this season). Re-run it; do not edit.`,
    `export const READINESS = ${JSON.stringify(result)};`,
    "",
  ].join("\n");
  fs.writeFileSync(out, body);
  console.error(`wrote ${path.relative(ROOT, out)}`);
}
