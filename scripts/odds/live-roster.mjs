/**
 * Live roster strength for the odds board (D150, D151): each roster's projected banked points per
 * week (scripts/odds/roster-strength.mjs) from fresh Sleeper game logs and ESPN's injury feed.
 *
 * Logs: this season fetched fresh; last season from scripts/lockin/cache where present (fetched
 * otherwise). Both scored with the league's own scoring. Positions from the cached Sleeper players
 * file. Availability:
 *   - on ESPN's feed with a return date: no games before that date, then his normal rate (40-row
 *     play rate before his current absence began) for his team's games left in the fantasy
 *     regular season (a return date past its end means no games);
 *   - everyone else: the streak rule (40-row rate cut by his current absence streak).
 * If ESPN cannot be read, everyone uses the streak rule and `availability.source` says so
 * ("streak-fallback"); ESPN=0 forces that path.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEngine, rosterStrength, streakQ } from "./roster-strength.mjs";
import { currentAbsence } from "./injury-availability.mjs";
import { fetchEspnInjuries } from "../../lib/injury/espn.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE = path.join(ROOT, "scripts/lockin/cache");
const statsUrl = (pid, s) => `https://api.sleeper.app/stats/nba/player/${pid}?season_type=regular&season=${s}&grouping=week`;
const cacheKey = (u) => u.replace(/^https?:\/\//, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 200) + ".json";
const fromCache = (u) => {
  for (const dir of [path.join(CACHE, "opponent_responses"), CACHE]) {
    const f = path.join(dir, cacheKey(u));
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  }
  return undefined;
};
const getJson = async (u, tries = 3) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((res) => setTimeout(res, 500 * i));
    }
  }
};
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let k = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (k < items.length) { const i = k++; out[i] = await fn(items[i]); } }));
  return out;
}
/** Today in New York, YYYY-MM-DD (games before today are the ones that count). */
export const todayET = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

/**
 * -> { asOf, byRoster: Map(rosterId -> { total, players }), availability: { source, note, out } }
 * `lineups`: [{ roster_id, players }] (the current week's matchups, as the backtest reads them).
 */
export async function liveRosterStrength({ league, lineups, season, regEnd, streakTable, asOf = todayET(), log = console.log }) {
  const E = await loadEngine(ROOT);
  const N = await import(path.join(ROOT, "lib/lockin/normalize.js"));
  // the players list: the local cache when there is one, else Sleeper (a clean checkout, the weekly re-price job, D164)
  const playersFile = path.join(CACHE, "api.sleeper.app_v1_players_nba.json");
  if (!fs.existsSync(playersFile)) {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(playersFile, JSON.stringify(await getJson("https://api.sleeper.app/v1/players/nba")));
  }
  const PLAYERS = JSON.parse(fs.readFileSync(playersFile, "utf8"));
  const positions = (p) => PLAYERS[p]?.fantasy_positions || [];
  const scoring = league.scoring_settings;
  const prior = String(Number(season) - 1);
  const sched = N.indexSchedule(await getJson(`https://api.sleeper.app/schedule/nba/regular/${season}`), season);
  const labels = (league.roster_positions || []).filter((p) => !["BN", "IR", "TAXI"].includes(p));

  // ---- logs
  const pids = [...new Set(lineups.flatMap((m) => m.players || []).filter((p) => p && p !== "0"))];
  let fetchedPrior = 0;
  const logs = new Map();
  await pool(pids, 8, async (pid) => {
    let rawPrior = fromCache(statsUrl(pid, prior));
    if (rawPrior === undefined) { rawPrior = await getJson(statsUrl(pid, prior)).catch(() => null); fetchedPrior++; }
    const rawNow = await getJson(statsUrl(pid, season));
    logs.set(pid, N.mergeLogs(
      N.normalizeSeasonLog(rawPrior, { playerId: pid, season: prior, scoring, isComplete: () => true }),
      N.normalizeSeasonLog(rawNow, { playerId: pid, season, scoring, isComplete: (row) => sched.games.get(row.gameId)?.status === "complete" }),
    ));
  });
  const logOf = (pid) => logs.get(pid) || [];
  log(`live roster strength: ${pids.length} players, logs for ${season} fetched, ${prior} from cache (${fetchedPrior} fetched), as of ${asOf}`);

  // ---- availability
  const streak = streakQ(E, streakTable);
  const teamOf = (pid) => logOf(pid).filter((g) => g.season === season).at(-1)?.team || PLAYERS[pid]?.team || null;
  const left = (team) => (sched.teamGames.get(team) || []).filter((g) => g.date >= asOf && g.week <= regEnd);
  let espn = null;
  let source = "espn";
  let note = null;
  try {
    // ESPN=0 takes the outage path on purpose (to check the fallback)
    const fetchImpl = process.env.ESPN === "0" ? () => Promise.reject(new Error("turned off with ESPN=0")) : globalThis.fetch;
    const res = await fetchEspnInjuries({ players: PLAYERS, fetchImpl, signal: AbortSignal.timeout(20000) });
    espn = new Map(res.injuries.filter((x) => x.sleeperId && x.returnDate).map((x) => [x.sleeperId, x]));
    note = `ESPN injuries read ${res.fetchedAt || "now"}: ${res.injuries.length} listed, ${espn.size} matched with a return date`;
  } catch (e) {
    source = "streak-fallback";
    note = `ESPN injuries unavailable (${e.message}); every player uses the streak rule`;
  }
  log(note);
  const out = [];
  const availability = (pid, plog, at) => {
    const inj = espn?.get(pid);
    if (!inj) return streak(pid, plog, at);
    const games = left(teamOf(pid));
    if (!games.length) return streak(pid, plog, at);
    const { startDate } = currentAbsence(plog, at);
    const normal = E.playProbability(plog, startDate || at).value;
    const after = games.filter((g) => g.date >= inj.returnDate).length;
    const q = normal * (after / games.length);
    out.push({ pid, name: inj.name, status: inj.status, returnDate: inj.returnDate, missesGames: games.length - after, gamesLeft: games.length, q: Math.round(q * 1000) / 1000, streakQ: Math.round(streak(pid, plog, at) * 1000) / 1000 });
    return q;
  };

  const byRoster = new Map();
  for (const m of lineups) byRoster.set(m.roster_id, rosterStrength(E, { roster: [...(m.players || [])], asOf, labels, logOf, positions, availability }));
  // ctx: what the Numbers tab's builder reuses (scripts/numbers/make-numbers.mjs, D166)
  return { asOf, byRoster, availability: { source, note, out }, ctx: { E, logOf, positions, availability, sched, labels, PLAYERS, teamOf } };
}

/**
 * One player's inputs for lib/odds/schedule.js scheduleWeeks (D179): { pos, r, q, games } with
 * games[i] his NBA team's games in weekList[i] from `live.asOf` on. Same rules as Numbers' bank
 * (scripts/numbers/make-numbers.mjs): a player listed out with an ESPN return date has only the
 * games from that date, at his usual rate. null when he has not played a game yet.
 */
export function scheduleInputs(live, pid, weekList) {
  const { E, logOf, positions, availability, sched, teamOf } = live.ctx;
  const asOf = live.asOf;
  const log = logOf(pid);
  if (!log.some((g) => g.date < asOf && g.sp > 0)) return null;
  const q = Math.max(0.02, availability(pid, log, asOf));
  const inj = live.availability.out.find((x) => x.pid === pid);
  const qUse = inj && inj.gamesLeft > inj.missesGames ? Math.min(1, (inj.q * inj.gamesLeft) / (inj.gamesLeft - inj.missesGames)) : q;
  const from = inj && inj.returnDate > asOf ? inj.returnDate : asOf;
  const team = teamOf(pid);
  const games = weekList.map((w) => (sched.teamGames.get(team) || []).filter((g) => g.week === w && g.date >= from).length);
  return { pos: positions(pid), r: E.reservationValues(E.nextGameDistribution(log, asOf).sample, qUse).r, q: qUse, games };
}
