/**
 * TRADE TRACKER, THE READS (D183). Everything the banked counts need for the current season,
 * through injected fetchers so the app, the sample league and an offline check run one code path:
 *   fetchJson(url, { schema, immutable, lifetime })  the lock engine's Sleeper reader (lib/lockin/source.js)
 *   fetchLiveWeek(season, week)                      the snapshot job's last live copy of a week
 *   fetchStandings(season)                           the snapshot job's standings copies by games (D159)
 *
 * Two steps, so the app can cache them apart:
 * - readSeasonIndex (cheap): state, league, the live copies and standings copies. Says which weeks
 *   are finished and what each one's banked can rest on (`indexFingerprint`).
 * - readSeasonSlots (costly): the schedule, each finished week's final starters from Sleeper (it
 *   does not rewrite starters, D158; its banked scores are never read, D146/D157), and this
 *   season's game logs for every starter of the rosters the trades touch. Then every slot is
 *   resolved (lib/tradetracker/banked.js).
 *
 * Cost, measured 2026-12-06 on the live league (6 finished weeks, 9 trades, 8 rosters): see D183.
 */
import { createRequester, schemas, urls } from "../lockin/load.js";
import { completionRule, indexSchedule, mergeLogs, normalizeSeasonLog } from "../lockin/normalize.js";
import { officialRuns, officialTotal, seedCopies, standingsByGames } from "../lockin/standings.js";
import { finishedWeeks } from "../reportcard/load.js";
import { resolveSeasonSlots } from "./banked.js";

export const TRACKER_BUDGET = Object.freeze({ maxRequests: 320, fanOut: 10 });

/** One week's live copy as { takenAt, certified, fetchedAt, byRoster }, or null (missing, wrong week, malformed, failed). */
export async function liveCopy(fetchLiveWeek, season, week) {
  if (!fetchLiveWeek) return null;
  try {
    const snap = await fetchLiveWeek(season, week);
    if (!snap || String(snap.season) !== String(season) || Number(snap.week) !== week) return null;
    const parsed = schemas.matchups.safeParse(snap.payload);
    if (!parsed.success || !parsed.data?.length) return null;
    const byRoster = new Map(parsed.data.map((m) => [m.roster_id, { starters: m.starters || [], points: m.starters_points || [] }]));
    return { fetchedAt: snap.fetchedAt ?? null, takenAt: snap.fetchedAt ? Date.parse(snap.fetchedAt) : null, certified: snap.certified === true, byRoster };
  } catch {
    return null;
  }
}

async function standingsCopies(fetchStandings, season) {
  if (!fetchStandings) return [];
  try {
    const byGames = await fetchStandings(season);
    return byGames && typeof byGames === "object" ? Object.values(byGames).filter(Array.isArray) : [];
  } catch {
    return [];
  }
}

/**
 * The cheap step.
 * -> { status: "ok" | "unavailable", leagueId, season, league, finished, lives: Map week -> copy|null,
 *      byGames, runs, gaps, requests }
 */
export async function readSeasonIndex({ fetchJson, fetchLiveWeek, fetchStandings = null, leagueId, budget = TRACKER_BUDGET }) {
  const rq = createRequester(fetchJson, budget);
  const [state, league] = await Promise.all([rq.get("state", urls.state(), schemas.state), rq.get("league", urls.league(leagueId), schemas.league)]);
  if (!league) return { status: "unavailable", leagueId, gaps: rq.gaps, requests: rq.requests };
  const season = String(league.season);
  const finished = finishedWeeks({ state, league });
  const [copies, kept] = await Promise.all([Promise.all(finished.map((w) => liveCopy(fetchLiveWeek, season, w))), standingsCopies(fetchStandings, season)]);
  const lives = new Map(finished.map((w, i) => [w, copies[i]]));
  const byGames = standingsByGames([...seedCopies(season, leagueId), ...kept]);
  const runs = officialRuns(byGames, finished[finished.length - 1] ?? 0);
  return { status: "ok", leagueId, season, league, finished, lives, byGames, runs, gaps: rq.gaps, requests: rq.requests };
}

/** What the costly step's answer rests on that can still change: the finished weeks, the copies' times, the standings counts. */
export function indexFingerprint(index, rosterIds = []) {
  if (index?.status !== "ok") return "unavailable";
  const lives = index.finished.map((w) => `${w}:${index.lives.get(w)?.fetchedAt ?? "-"}${index.lives.get(w)?.certified ? "c" : ""}`).join(",");
  return [index.season, lives, [...index.byGames.keys()].sort((a, b) => a - b).join(","), [...rosterIds].sort((a, b) => a - b).join(",")].join("|");
}

/**
 * The costly step, for the rosters the trades touch.
 * -> { weekStart: Map week -> first game day, weeks: Map week -> { starters, players, live },
 *      resolved: { slot, checks }, logsRead, unread, gaps, requests }
 */
export async function readSeasonSlots(index, { fetchJson, rosterIds, budget = TRACKER_BUDGET }) {
  const rq = createRequester(fetchJson, budget);
  const { season, league, leagueId, finished, lives } = index;
  const sched = await rq.get("schedule", urls.schedule(season), schemas.schedule);
  const weekStart = new Map();
  for (const g of sched || []) if (!weekStart.has(g.week) || g.date < weekStart.get(g.week)) weekStart.set(g.week, g.date);
  const newest = finished[finished.length - 1];
  const weeks = new Map();
  const wanted = new Set((rosterIds || []).map(Number));
  await rq.pool(finished, async (w) => {
    // final starters only; a finished week's lineup does not change, so it is kept a day (the newest an hour)
    const got = await rq.get("matchups", urls.matchups(leagueId, w), schemas.matchups, { lifetime: w === newest ? "pastWeek" : "settledWeek" });
    if (!got) return;
    const starters = new Map();
    const players = new Map();
    for (const m of got) {
      starters.set(m.roster_id, (m.starters || []).filter((p) => p != null));
      players.set(m.roster_id, new Set(m.players || []));
    }
    weeks.set(w, { starters, players, live: lives.get(w) ?? null });
  });
  // every starter of the rosters in question, so spans with an official total can be checked and filled
  const pids = new Set();
  for (const wk of weeks.values()) for (const [rid, s] of wk.starters) if (wanted.has(rid)) for (const p of s) if (p && p !== "0") pids.add(p);
  const logs = new Map();
  const unread = new Set();
  if (pids.size && sched) {
    const isComplete = completionRule(indexSchedule(sched, season), season);
    await rq.pool([...pids], async (pid) => {
      const raw = await rq.get("playerLog", urls.playerLog(pid, season), schemas.playerLog, { subject: pid });
      if (raw == null) unread.add(pid);
      else logs.set(pid, mergeLogs(normalizeSeasonLog(raw, { playerId: pid, season, scoring: league.scoring_settings, isComplete })));
    });
  } else for (const p of pids) unread.add(p);
  // only the rosters in question are resolved; others are left out of the week maps
  const scoped = new Map([...weeks].map(([w, wk]) => [w, { ...wk, starters: new Map([...wk.starters].filter(([rid]) => wanted.has(rid))) }]));
  const resolved = resolveSeasonSlots({
    season,
    weeks: scoped,
    logs,
    runs: index.runs,
    officialOf: (rid, from, to) => officialTotal(index.byGames, rid, from, to),
  });
  return { weekStart, weeks, resolved, logsRead: logs.size, unread: unread.size, gaps: rq.gaps, requests: rq.requests };
}
