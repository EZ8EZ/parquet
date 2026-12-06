#!/usr/bin/env node
/**
 * TRUE MAX PF for a lock-in league (D146), kept as an append-only week-by-week record (D182).
 *
 * Sleeper's max PF in lock-in mode only re-scores the players who were in the starting slots (each
 * starter's best game). The true ceiling is the whole roster: each week, put any rostered player in
 * any slot he is eligible for, each player once, each banking his best game of that week; the true
 * max is the best such lineup (lib/maxpf/compute.js). Also kept per week: the starters-only max
 * (what Sleeper reports) and the points actually banked.
 *
 *   node scripts/maxpf/true-max-pf.mjs                 append finished weeks to lib/maxpf/trueMaxPf.data.js
 *   node scripts/maxpf/true-max-pf.mjs --verify        recompute this season's written weeks, report drift, write nothing
 *   node scripts/maxpf/true-max-pf.mjs --rebuild       recompute and rewrite every finished week (moves `epoch`)
 *   --from <file.json>    a kept copy (the data branch's) to union with the bundled one before appending
 *   --json <file.json>    also write the record as JSON (the weekly job keeps this on the data branch)
 *   --out <file.js>       where to write the module (default lib/maxpf/trueMaxPf.data.js)
 *   --standings <dir|url> the snapshot job's standings archive root (default: the data branch on GitHub)
 *
 * The freeze rule (lib/maxpf/record.js): a written week's rows never change; a banked value still
 * null may be filled once. Only --rebuild rewrites written weeks. A week is written once it is over:
 * an earlier season, or before Sleeper's current week with every NBA game of that week complete.
 *
 * Sources, public REST only: the league chain (previous_league_id) back to genesis, matchups (rosters
 * and starters, stable across reads), box scores, the NBA schedule, player positions. Banked points:
 * Sleeper re-serves finished lock-in weeks with recomputed scores (D146), so matchups' points are never
 * used. Past seasons keep the banked values already recorded (the copies that passed the lock-pattern
 * check, D146); the current season's come from the official standings (season points before and after
 * the week, D154/D159: STANDINGS_SEED plus the snapshot job's by-games.json), else they stay null.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};
const flag = (name) => process.argv.includes(name);
const REBUILD = flag("--rebuild");
const VERIFY = flag("--verify");
const OUT = path.resolve(arg("--out") || path.join(ROOT, "lib/maxpf/trueMaxPf.data.js"));
const JSON_OUT = arg("--json");
const FROM = arg("--from");
const STANDINGS = arg("--standings") || process.env.PARQUET_STANDINGS_BASE || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/rosters";

const { TRUE_MAX_PF: BUNDLED } = await import(path.join(ROOT, "lib/maxpf/trueMaxPf.data.js"));
const R = await import(path.join(ROOT, "lib/maxpf/record.js"));
const { weekRows, bestGame } = await import(path.join(ROOT, "lib/maxpf/compute.js"));
const N = await import(path.join(ROOT, "lib/lockin/normalize.js"));
const S = await import(path.join(ROOT, "lib/lockin/standings.js"));
const { DEFAULT_SLEEPER_LEAGUE_ID } = await import(path.join(ROOT, "lib/providers/defaults.js"));

const V1 = "https://api.sleeper.app/v1";
async function j(u, { optional = false } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20_000) });
      if (r.status === 404 && optional) return null;
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return await r.json();
    } catch (e) {
      if (i >= 2) {
        if (optional) return null;
        throw e;
      }
      await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
    }
  }
}
const pool = async (items, n, fn) => {
  for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(fn));
};
const today = new Date().toISOString().slice(0, 10);

// ------------------------------------------------------------------ the record so far
let kept = null;
if (FROM && fs.existsSync(FROM)) {
  kept = JSON.parse(fs.readFileSync(FROM, "utf8"));
  const why = R.recordProblem(kept);
  if (why) {
    console.warn(`kept copy ${FROM} ignored: ${why}`);
    kept = null;
  }
}
const base = R.unionRecords(BUNDLED, kept);

// ------------------------------------------------------------------ the league chain to genesis
const chain = [];
for (let id = process.env.SLEEPER_LEAGUE_ID || DEFAULT_SLEEPER_LEAGUE_ID; id && id !== "0"; ) {
  const league = await j(`${V1}/league/${id}`);
  chain.unshift(league);
  id = league.previous_league_id;
}
const genesis = chain[0].season;
console.log(`chain: ${chain.map((l) => `${l.season} ${l.league_id}`).join(" <- ")} (genesis ${genesis})`);

const state = await j(`${V1}/state/nba`);
const PLAYERS_CACHE = process.env.PLAYERS_CACHE;
let players = PLAYERS_CACHE && fs.existsSync(PLAYERS_CACHE) ? JSON.parse(fs.readFileSync(PLAYERS_CACHE, "utf8")) : null;
const positionsOf = (pid) => players?.[pid]?.fantasy_positions || [];

// ------------------------------------------------------------------ compute what is missing
const fresh = { slots: null, genesis, seasons: {} };
const report = [];
for (const league of chain) {
  const season = league.season;
  const id = league.league_id;
  const isCurrent = season === state.season;
  const slots = (league.roster_positions || []).filter((p) => !["BN", "IR", "TAXI"].includes(p));
  fresh.slots = slots;
  const had = base.seasons[season];
  const [users, rosters] = await Promise.all([j(`${V1}/league/${id}/users`), j(`${V1}/league/${id}/rosters`)]);
  const userBy = new Map((users || []).map((u) => [u.user_id, u]));
  const owners = Object.fromEntries(rosters.map((r) => [r.roster_id, r.owner_id]));
  const teams = Object.fromEntries(
    rosters.map((r) => {
      const u = userBy.get(r.owner_id);
      return [r.roster_id, u?.metadata?.team_name || u?.display_name || `Team ${r.roster_id}`];
    }),
  );
  const entry = { leagueId: id, regularWeeks: (league.settings?.playoff_week_start ?? 21) - 1, owners, teams, weeks: {} };
  fresh.seasons[season] = entry;

  let schedIdx = null;
  const sched = async () => (schedIdx ??= N.indexSchedule((await j(`https://api.sleeper.app/schedule/nba/regular/${season}`, { optional: true })) || [], season));
  let lastWeek;
  let finished;
  if (isCurrent) {
    lastWeek = Number(state.week) - 1;
    const ix = await sched();
    finished = (w) => {
      const gs = [...ix.games.values()].filter((g) => g.week === w);
      return gs.length > 0 && gs.every((g) => g.status === "complete");
    };
  } else if (Number(season) < Number(state.season)) {
    const recorded = Object.keys(had?.weeks || {}).map(Number);
    lastWeek = Math.max(Number(league.settings?.last_scored_leg) || 0, ...recorded, 0);
    finished = () => true;
  } else continue; // a season not started
  const verifyWeeks = VERIFY && isCurrent ? Object.keys(had?.weeks || {}).map(Number) : [];
  const toCompute = [...new Set([...R.weeksToWrite(had, lastWeek, finished, { rebuild: REBUILD }), ...verifyWeeks])].sort((a, b) => a - b);

  // banked: the official standings for the season in play; none for others (kept values stay)
  let byGames = new Map();
  if (isCurrent) {
    const src = /^https?:/.test(STANDINGS) ? await j(`${STANDINGS}/${season}/by-games.json`, { optional: true }) : (() => {
      const f = path.join(STANDINGS, season, "by-games.json");
      return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
    })();
    byGames = S.standingsByGames([...S.seedCopies(season, id), ...Object.values(src || {})]);
  }
  const actualFor = (w) => (rid) => (isCurrent ? S.officialTotal(byGames, rid, w, w) : null);

  if (toCompute.length) {
    if (!players) {
      players = await j(`${V1}/players/nba`);
      if (PLAYERS_CACHE) fs.writeFileSync(PLAYERS_CACHE, JSON.stringify(players));
    }
    if (!Object.keys(players).length) throw new Error("no player positions");
    const ix = await sched();
    const matchups = {};
    for (const w of toCompute) matchups[w] = (await j(`${V1}/league/${id}/matchups/${w}`, { optional: true })) || [];
    const ids = new Set();
    for (const w of toCompute) for (const m of matchups[w]) for (const p of m.players || []) if (p && p !== "0") ids.add(p);
    const logs = new Map();
    await pool([...ids], 12, async (pid) => {
      const raw = await j(`https://api.sleeper.app/stats/nba/player/${pid}?season_type=regular&season=${season}&grouping=week`, { optional: true });
      if (!raw) return;
      logs.set(
        pid,
        N.normalizeSeasonLog(raw, {
          playerId: pid,
          season,
          scoring: league.scoring_settings,
          isComplete: (row) => {
            const g = ix.games.get(row.gameId);
            return g ? g.status === "complete" : !isCurrent;
          },
        }),
      );
    });
    for (const w of toCompute) {
      const rows = weekRows(matchups[w], { slots, bestOf: (pid) => bestGame(logs.get(pid), w), positionsOf, actualOf: actualFor(w) });
      if (rows.length >= 2) entry.weeks[w] = rows;
    }
  }
  // banked values still missing in written weeks of the season in play
  if (isCurrent && had) {
    for (const w of R.weeksMissingActual(had)) {
      if (entry.weeks[w]) continue;
      const fill = actualFor(w);
      const rows = had.weeks[w].map(([rid, t, st, a]) => [rid, t, st, a ?? (fill(rid) == null ? null : Math.round(fill(rid) * 10) / 10)]);
      if (rows.some((r, k) => r[3] != null && had.weeks[w][k][3] == null)) entry.weeks[w] = rows;
    }
  }
  report.push(`${season}: computed weeks [${toCompute.join(",")}], rows for [${Object.keys(entry.weeks).join(",")}]`);
}

const { record, added, filled, drift, rewritten } = R.mergeRecord(base, fresh, { today, rebuild: REBUILD, current: state.season });
for (const line of report) console.log(line);
console.log(`added ${added.length} week(s): ${added.map((a) => `${a.season} w${a.week}`).join(", ") || "none"}`);
console.log(`filled ${filled.length} banked value(s): ${[...new Set(filled.map((f) => `${f.season} w${f.week}`))].join(", ") || "none"}`);
if (rewritten.length) console.log(`rewritten (--rebuild): ${rewritten.map((a) => `${a.season} w${a.week}`).join(", ")}`);
if (drift.length) {
  console.log(`drift in ${drift.length} frozen roster-week(s), kept as written:`);
  for (const d of drift.slice(0, 30)) console.log(`  ${d.season} w${d.week} roster ${d.rosterId}: ${d.was.join("/")} -> ${d.now.join("/")}`);
} else console.log("drift: none");

const why = R.recordProblem(record);
if (why) {
  console.error(`refusing to write a malformed record: ${why}`);
  process.exit(1);
}
const broken = R.frozenChanges(base, record);
if (broken.length) {
  console.error(`refusing to write: frozen weeks changed:\n  ${broken.join("\n  ")}`);
  process.exit(1);
}
if (VERIFY) {
  console.log("--verify: nothing written");
  process.exit(0);
}
const body = `// True max PF per team and week (D146, D182): written by scripts/maxpf/true-max-pf.mjs, append-only. Re-run it; do not edit.
// Row: [rosterId, trueMax (whole roster, best lineup), starterMax (starters only, Sleeper's), actual banked | null]
// written[w]: when week w was written; actualAt[w]: when its banked values were filled from the official standings.
export const TRUE_MAX_PF = ${JSON.stringify(record)};
`;
fs.writeFileSync(OUT, body);
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(record, null, 1) + "\n");
for (const [s, d] of Object.entries(record.seasons)) {
  const reg = Object.entries(d.weeks).filter(([w]) => Number(w) <= d.regularWeeks).flatMap(([, rows]) => rows);
  const teams = new Set(reg.map((r) => r[0])).size || 1;
  const tot = (k) => reg.reduce((t, r) => t + (r[k] ?? 0), 0) / teams;
  console.log(`${s}: ${Object.keys(d.weeks).length} weeks; per team, regular season: true max ${tot(1).toFixed(0)}, starters-only max ${tot(2).toFixed(0)}${reg.every((r) => r[3] != null) ? `, banked ${tot(3).toFixed(0)}` : ""}`);
}
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)${JSON_OUT ? ` and ${JSON_OUT}` : ""}; builtAt ${record.builtAt}`);
