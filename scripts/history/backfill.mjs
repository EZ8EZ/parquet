/**
 * THE LEAGUE ARCHIVE (D228): every season of the league chain, kept from Sleeper's public API
 * as plain JSON, so history survives Sleeper changing or dropping it and later features read
 * one place instead of re-fetching.
 *
 *   node scripts/history/backfill.mjs <outDir> [--logs] [--seasons 2025,2026 | --current]
 *
 * Writes <outDir>/history/index.json and, per season, <outDir>/history/<season>/:
 *   league.json, users.json, rosters.json, traded_picks.json, brackets.json, drafts.json,
 *   transactions.json, matchups.json (week -> rows), results.json (official W/L per game),
 *   and with --logs, logs/<playerId>.json (each game's box score for every player who was on
 *   a roster that season).
 *
 * Limits written into the files themselves:
 *  - matchups.json holds what Sleeper serves NOW. For lock-in weeks it re-serves past weeks with
 *    recomputed scores (D146, D157, D190), so its points are not the official result.
 *  - results.json takes each week's winner from the roster's official record string
 *    (rosters[].metadata.record, one W/L/T per regular-season week), which Sleeper keeps
 *    correct, and says whether the re-served scores agree.
 * No auth, no GraphQL; public endpoints only.
 */
import fs from "node:fs";
import path from "node:path";
import { officialGames } from "../../lib/archive/officialGames.js";

const V1 = "https://api.sleeper.app/v1";
const API = "https://api.sleeper.app";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const OUT = process.argv[2];
const WITH_LOGS = process.argv.includes("--logs");
const ONLY = process.argv.includes("--seasons") ? new Set(process.argv[process.argv.indexOf("--seasons") + 1].split(",")) : null;
if (!OUT) {
  console.error("usage: backfill.mjs <outDir> [--logs] [--seasons 2025,2026]");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function j(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${r.status}`);
      return await r.json();
    } catch (e) {
      if (i + 1 >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1000 * 2 ** i);
    }
  }
}
/** Run fn over items, n at a time. */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let k = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (k < items.length) {
        const i = k++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}
const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data)}\n`);
};

/** One game log trimmed to what scoring and lock-in need. Pure. */
const trimGame = (g) => ({ date: g.date, week: g.week, team: g.team, opp: g.opponent, away: g.is_away_team, gameId: g.game_id, status: g.status ?? null, stats: g.stats || {} });

async function season(lid) {
  const league = await j(`${V1}/league/${lid}`);
  const s = league.season;
  const regularWeeks = (league.settings?.playoff_week_start || 21) - 1;
  const state = await j(`${V1}/state/nba`);
  const live = league.status !== "complete";
  // the last week to read: every week of a finished season; up to last week for the live one
  const lastWeek = live ? Math.max(0, Number(state.season === s ? state.week : 0) - 1) : regularWeeks + 4;
  const dir = path.join(OUT, "history", s);
  const [users, rosters, traded, winners, losers, drafts] = await Promise.all([
    j(`${V1}/league/${lid}/users`),
    j(`${V1}/league/${lid}/rosters`),
    j(`${V1}/league/${lid}/traded_picks`),
    j(`${V1}/league/${lid}/winners_bracket`),
    j(`${V1}/league/${lid}/losers_bracket`),
    j(`${V1}/league/${lid}/drafts`),
  ]);
  const weeks = Array.from({ length: lastWeek }, (_, i) => i + 1);
  const matchups = {};
  const transactions = {};
  await pool(weeks, 4, async (w) => {
    const m = await j(`${V1}/league/${lid}/matchups/${w}`);
    if (m?.length && m.some((r) => r.points != null || r.starters?.length)) matchups[w] = m.map(({ custom_points: _c, ...r }) => r);
    const t = await j(`${V1}/league/${lid}/transactions/${w}`);
    if (t?.length) transactions[w] = t;
  });
  const draftRows = await pool(drafts || [], 2, async (d) => ({ ...d, picks: (await j(`${V1}/draft/${d.draft_id}/picks`)) || [] }));
  const games = officialGames(rosters, matchups, Math.min(regularWeeks, lastWeek));
  const disagree = games.filter((g) => g.servedAgrees === false).length;

  write(path.join(dir, "league.json"), league);
  write(path.join(dir, "users.json"), users);
  write(path.join(dir, "rosters.json"), rosters);
  write(path.join(dir, "traded_picks.json"), traded);
  write(path.join(dir, "brackets.json"), { winners, losers });
  write(path.join(dir, "drafts.json"), draftRows);
  write(path.join(dir, "transactions.json"), transactions);
  write(path.join(dir, "matchups.json"), { note: "As Sleeper serves them now. Lock-in weeks are re-served with recomputed scores; see results.json for the official winners.", weeks: matchups });
  write(path.join(dir, "results.json"), { note: "Winner of each regular-season game from the rosters' official record strings; servedAgrees says whether matchups.json's re-served points pick the same winner.", regularWeeks, games });

  let logs = 0;
  if (WITH_LOGS) {
    const pids = new Set();
    for (const rows of Object.values(matchups)) for (const r of rows) for (const p of r.players || []) pids.add(p);
    for (const r of rosters) for (const p of r.players || []) pids.add(p);
    const done = await pool([...pids], 6, async (pid) => {
      const raw = await j(`${API}/stats/nba/player/${pid}?season_type=regular&season=${s}&grouping=week`);
      if (!raw || typeof raw !== "object") return 0;
      const byWeek = {};
      for (const [w, games] of Object.entries(raw)) if (Array.isArray(games) && games.length) byWeek[w] = games.map(trimGame);
      if (!Object.keys(byWeek).length) return 0;
      write(path.join(dir, "logs", `${pid}.json`), { playerId: pid, season: s, weeks: byWeek });
      return 1;
    });
    logs = done.reduce((a, b) => a + b, 0);
  }
  console.log(`${s}: ${Object.keys(matchups).length} weeks, ${games.length} games (${disagree} where the re-served scores pick the other winner), ${Object.values(transactions).flat().length} transactions, ${draftRows.length} drafts${WITH_LOGS ? `, ${logs} player logs` : ""}`);
  return { season: s, leagueId: lid, status: league.status, regularWeeks, weeksKept: Object.keys(matchups).length, games: games.length, servedDisagree: disagree, previous: league.previous_league_id };
}

const chain = [];
for (let lid = LEAGUE; lid && lid !== "0"; ) {
  const L = await j(`${V1}/league/${lid}`);
  if (!L) break;
  chain.push({ lid, season: L.season });
  lid = L.previous_league_id;
}
const seasons = [];
for (const { lid, season: s } of chain) {
  if (ONLY && !ONLY.has(s)) continue;
  if (process.argv.includes("--current") && lid !== LEAGUE) continue;
  const { previous: _p, ...row } = await season(lid);
  seasons.push(row);
}
// the index lists every season kept, merging with one already there when only some were rebuilt
const indexFile = path.join(OUT, "history", "index.json");
let old = [];
try {
  old = JSON.parse(fs.readFileSync(indexFile, "utf8")).seasons || [];
} catch {
  // no index yet
}
const merged = [...old.filter((o) => !seasons.some((n) => n.season === o.season)), ...seasons].sort((a, b) => a.season.localeCompare(b.season));
write(indexFile, { builtAt: new Date().toISOString(), league: LEAGUE, seasons: merged });
console.log(`kept ${seasons.map((x) => x.season).join(", ")} in ${path.join(OUT, "history")}`);
