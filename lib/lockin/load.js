/**
 * Loaders for the lock-in desk. The Sleeper client is injected as
 *   fetchJson(url, { schema, immutable }) => Promise<data>
 * so this module never imports a client. Every failure becomes a named gap in the
 * result (SHELVED S1: the previous attempt failed silently in bare catch blocks).
 * Budget: 110 requests, fan-out 8. A cold roster-week measured 84 on the recorded league
 * (2026-11-24, roster 6), past weeks read twice included.
 */
import { z } from "zod";
import { indexSchedule } from "./normalize.js";
import { easternDate, resolveWeek } from "./calendar.js";
import { loadTips } from "./tipTimes.js"; // lockin-sequence
import { seedCopies } from "./standings.js";
import { hasFreshNetworkRead, needsNetworkRead, startNetworkRead, weekConsensus } from "./consensus.js"; // lockin-fixes M1

export const LOAD_BUDGET = Object.freeze({ maxRequests: 110, fanOut: 8, shapeGames: 30 });

import { STEADY_READS, steadyMatchups } from "./steady.js";
import { callLogCovers } from "./callLog.js";
import { indexKnownLocks } from "./knownLocks.js";
import { KNOWN_LOCKS } from "./knownLocks.data.js";
import { recordedMatchups } from "./seasonLocks.js";

const V1 = "https://api.sleeper.app/v1";
const API = "https://api.sleeper.app";
export const urls = {
  state: () => `${V1}/state/nba`,
  league: (id) => `${V1}/league/${id}`,
  rosters: (id) => `${V1}/league/${id}/rosters`,
  matchups: (id, w) => `${V1}/league/${id}/matchups/${w}`,
  schedule: (s) => `${API}/schedule/nba/regular/${s}`,
  players: () => `${V1}/players/nba`,
  users: (id) => `${V1}/league/${id}/users`, // lockin-opponent
  playerLog: (pid, s) => `${API}/stats/nba/player/${pid}?season_type=regular&season=${s}&grouping=week`,
};

const num = z.number().nullish();
export const schemas = {
  // lockin-opponent: names, avatars
  users: z.array(z.object({ user_id: z.string(), display_name: z.string().nullish(), avatar: z.string().nullish(), metadata: z.record(z.string(), z.unknown()).nullish() })),
  state: z.object({ week: z.number().nullish(), season: z.string(), season_type: z.string() }),
  league: z.object({
    league_id: z.string(),
    season: z.string(),
    status: z.string(),
    roster_positions: z.array(z.string()),
    scoring_settings: z.record(z.string(), z.number()),
    settings: z.record(z.string(), z.unknown()).nullish(),
  }),
  rosters: z.array(
    z.object({
      roster_id: z.number(),
      players: z.array(z.string()).nullish(),
      reserve: z.array(z.string()).nullish(),
      taxi: z.array(z.string()).nullish(),
      owner_id: z.string().nullish(), // lockin-opponent
      settings: z.record(z.string(), z.unknown()).nullish(), // lockin-opponent
    }),
  ),
  matchups: z
    .array(
      z.object({
        roster_id: z.number(),
        matchup_id: z.number().nullish(),
        starters: z.array(z.string()).nullish(),
        starters_points: z.array(z.number()).nullish(),
        players: z.array(z.string()).nullish(),
        points: num,
      }),
    )
    .nullish(),
  schedule: z.array(
    z.object({
      game_id: z.string(),
      week: z.number(),
      date: z.string(),
      status: z.string(),
      home: z.object({ team: z.string(), points: num, starters: z.array(z.string()).nullish(), scoring: z.array(z.object({ type: z.string() })).nullish() }),
      away: z.object({ team: z.string(), points: num, starters: z.array(z.string()).nullish(), scoring: z.array(z.object({ type: z.string() })).nullish() }),
    }),
  ),
  players: z.record(
    z.string(),
    z
      .object({
        full_name: z.string().nullish(),
        first_name: z.string().nullish(),
        last_name: z.string().nullish(),
        team: z.string().nullish(),
        position: z.string().nullish(),
        fantasy_positions: z.array(z.string()).nullish(),
        injury_status: z.string().nullish(),
        injury_body_part: z.string().nullish(),
      })
      .nullable(),
  ),
  playerLog: z.union([
    z.record(
      z.string(),
      z.array(
        z.object({
          date: z.string().nullish(),
          game_id: z.string().nullish(),
          team: z.string().nullish(),
          opponent: z.string().nullish(),
          is_away_team: z.boolean().nullish(),
          updated_at: z.unknown(),
          stats: z.record(z.string(), z.number().nullable()).nullish(),
        }),
      ),
    ),
    z.array(z.unknown()),
  ]),
};

/** Request wrapper: counts, enforces the budget, and turns every failure into a gap. */
export function createRequester(fetchJson, { maxRequests = LOAD_BUDGET.maxRequests, fanOut = LOAD_BUDGET.fanOut } = {}) {
  const gaps = [];
  const requests = [];
  async function get(source, url, schema, { immutable = false, subject = null, lifetime = null, bust = false } = {}) {
    if (requests.length >= maxRequests) {
      gaps.push({ source, subject, url, code: "budget_exhausted", message: `request budget of ${maxRequests} reached` });
      return null;
    }
    requests.push({ source, url, immutable });
    let data;
    try {
      data = await fetchJson(url, { schema, immutable, ...(lifetime ? { lifetime } : {}), ...(bust ? { bust } : {}) });
    } catch (err) {
      gaps.push({ source, subject, url, code: "fetch_failed", message: String(err?.message ?? err) });
      return null;
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      gaps.push({ source, subject, url, code: "shape_mismatch", message: `${issue?.path?.join(".") || "(root)"}: ${issue?.message}` });
      return null;
    }
    return parsed.data;
  }
  async function pool(items, fn) {
    const queue = [...items];
    const workers = Array.from({ length: Math.min(fanOut, queue.length) }, async () => {
      for (let it = queue.shift(); it !== undefined; it = queue.shift()) await fn(it);
    });
    await Promise.all(workers);
  }
  /** Drop the gaps of a url that was read more than once and did load. The reason stays in the server log. */
  function settle(url) {
    for (let i = gaps.length - 1; i >= 0; i--) {
      if (gaps[i].url !== url) continue;
      console.warn(`[lockin] recovered read: ${gaps[i].source} ${gaps[i].message}`);
      gaps.splice(i, 1);
    }
  }
  return { get, pool, gaps, requests, maxRequests, settle };
}

const playedCount = (raw) => {
  if (!raw || Array.isArray(raw)) return 0;
  let n = 0;
  for (const games of Object.values(raw)) for (const g of games) if ((g.stats?.sp ?? 0) > 0) n++;
  return n;
};

/**
 * Everything one roster-week needs. Returns raw-but-validated payloads plus gaps and
 * request accounting; buildWeekDesk does the rest. `players` may be injected (the
 * app's corpus already holds /players/nba) to save the 2.5 MB request.
 */
export async function loadWeekInputs({ fetchJson, leagueId, rosterId, now = new Date(), week: weekOverride = null, players = null, budget = {}, fetchLiveWeek = null, fetchStints = null, fetchInjuryReport = null, fetchStandings = null, fetchCallLog = null, fetchSharedLocks = null, fetchMatchups = null }) {
  const rq = createRequester(fetchJson, budget);
  const today = easternDate(now);
  const [state, league] = await Promise.all([
    rq.get("state", urls.state(), schemas.state),
    rq.get("league", urls.league(leagueId), schemas.league),
  ]);
  const base = { today, state, league, gaps: rq.gaps, requests: rq.requests, budgetMax: rq.maxRequests };
  if (!league) return { ...base, resolved: { kind: "unavailable", reason: "league not loaded" } };
  const season = league.season;
  const [scheduleRaw, rosters, playersRaw] = await Promise.all([
    rq.get("schedule", urls.schedule(season), schemas.schedule),
    rq.get("rosters", urls.rosters(leagueId), schemas.rosters),
    players ? Promise.resolve(null) : rq.get("players", urls.players(), schemas.players),
  ]);
  if (!scheduleRaw) return { ...base, resolved: { kind: "unavailable", reason: "schedule not loaded" } };
  const scheduleIdx = indexSchedule(scheduleRaw, season);
  if (!state && weekOverride == null) return { ...base, scheduleIdx, resolved: { kind: "unavailable", reason: "NBA state not loaded" } };
  const resolved = resolveWeek({ state, league, scheduleIdx, today, weekOverride });
  /** @type {Record<string, any>} */
  const out = { ...base, season, scheduleIdx, rosters, playersRaw, playersInjected: players, resolved };
  if (resolved.kind === "between_weeks" && resolved.completedWeek >= 1) {
    // One extra request: last week's final matchups, for the result line.
    out.lastMatchups = (await rq.get("matchups", urls.matchups(leagueId, resolved.completedWeek), schemas.matchups)) ?? null;
  }
  if (resolved.kind !== "week") return out;

  const week = resolved.week;
  const wk = [...scheduleIdx.games.values()].filter((g) => g.week === week);
  const lastDate = wk.map((g) => g.date).sort().pop();
  // M1: Sleeper serves several versions of a finished week, so no week is cached forever: a final
  // week gets a day once settled (more than 7 days old), an hour before that.
  const weekFinal = wk.length > 0 && wk.every((g) => g.status === "complete") && lastDate < shiftDate(today, -2);
  // D168: a live week is read 1 + STEADY_READS times (the extra reads past every cache) and each
  // slot keeps the banked score most reads agree on, because Sleeper serves stray values
  const reads = await Promise.all([
    rq.get("matchups", urls.matchups(leagueId, week), schemas.matchups, weekFinal ? { lifetime: lastDate < shiftDate(today, -7) ? "settledWeek" : "pastWeek" } : {}),
    ...(weekFinal ? [] : Array.from({ length: STEADY_READS }, (_, i) => rq.get("matchups", urls.matchups(leagueId, week), schemas.matchups, { bust: i + 1 }))),
  ]);
  // D259: right after a deploy a busy server can miss its own time limit on every read; ask once more
  if (!weekFinal && reads.every((r) => !r)) reads.push(await rq.get("matchups", urls.matchups(leagueId, week), schemas.matchups, { bust: STEADY_READS + 1 }));
  // the extra reads are votes, not data of their own: while one succeeded, nothing is missing
  if (reads.some((r) => r?.length)) rq.settle(urls.matchups(leagueId, week));
  const steady = steadyMatchups(reads);
  const matchups = steady.matchups;
  out.matchups = matchups ?? null;
  out.disputedSlots = steady.disputed;
  // D168: this week's starter stints (bench-return rule); outside the request budget, null on any failure
  const stintsP = !weekFinal && fetchStints ? Promise.resolve().then(() => fetchStints(season, week)).catch(() => null) : Promise.resolve(null);
  // D171: the app's own recorded calls for this roster, every week since the log began; outside the budget
  const callWeeks = [];
  for (let w = week; w >= 1; w--) if (callLogCovers(season, w)) callWeeks.push(w);
  const callsP = fetchCallLog ? Promise.all(callWeeks.map((w) => Promise.resolve().then(() => fetchCallLog(season, w, Number(rosterId))).catch(() => null))).then((xs) => xs.flatMap((x) => (Array.isArray(x) ? x : []))) : Promise.resolve([]);
  // D195: locks viewers marked in the app, shared through the database; outside the budget, [] on any failure
  // this week's and last week's: the weekly review replays last week with the locks marked then
  const sharedWeek = (w) => (fetchSharedLocks && w >= 1 ? Promise.resolve().then(() => fetchSharedLocks(leagueId, season, w)).catch(() => []) : Promise.resolve([]));
  const sharedP = Promise.all([sharedWeek(week - 1), sharedWeek(week)]).then((xs) => xs.flatMap((x) => (Array.isArray(x) ? x : [])));
  out.weekFinal = weekFinal;
  const mine = (matchups || []).find((m) => m.roster_id === Number(rosterId)) || null;
  out.matchup = mine;
  if (!mine) return out;
  // lockin-sequence: tip times for tonight's ordering (1 request); a failure is a gap
  out.tipsRaw = await loadTips(rq, season, week);

  const roster = (rosters || []).find((r) => r.roster_id === Number(rosterId)) || null;
  const excluded = new Set([...(roster?.reserve || []), ...(roster?.taxi || [])]);
  const weekPlayers = [...new Set([...(mine.players || []), ...(mine.starters || [])])].filter((p) => p && p !== "0");
  const starters = new Set(mine.starters || []);
  out.excluded = weekPlayers.filter((p) => excluded.has(p) && !starters.has(p));
  out.playerIds = weekPlayers.filter((p) => !out.excluded.includes(p));
  if (!roster) rq.gaps.push({ source: "rosters", subject: String(rosterId), url: urls.rosters(leagueId), code: "roster_missing", message: "IR and taxi players could not be separated" });

  const logs = {};
  await rq.pool(out.playerIds, async (pid) => {
    logs[pid] = { current: await rq.get("playerLog", urls.playerLog(pid, season), schemas.playerLog, { subject: pid }) };
  });
  const prevSeason = String(Number(season) - 1);
  // lockin-opponent: the two prior seasons for every player on this roster, always: opponent
  // history draws on them all season, and past seasons are immutable (cached after first fetch).
  const prev2 = String(Number(season) - 2);
  await rq.pool(out.playerIds.flatMap((pid) => [[pid, prevSeason, "prior"], [pid, prev2, "prior2"]]), async ([pid, s, key]) => {
    logs[pid][key] = await rq.get("playerLog", urls.playerLog(pid, s), schemas.playerLog, { subject: pid, immutable: true });
  });
  out.prevSeason2 = prev2;
  out.logsRaw = logs;
  out.prevSeason = prevSeason;
  await loadOpponentInputs(rq, out, { leagueId, season, week, matchups, rosters });
  // D157: every past week's live copy (the History tab grades only these)
  // D266: all of them, so the season total never drops its early weeks (one small cached file each)
  const pastWeeks = Array.from({ length: week - 1 }, (_, i) => week - 1 - i);
  const [lives, report, kept, matchupFile] = await Promise.all([Promise.all(pastWeeks.map((w) => loadLastWeekLive(fetchLiveWeek, season, w))), loadOfficialReport(fetchInjuryReport, today), loadStandings(fetchStandings, season), fetchMatchups ? Promise.resolve().then(fetchMatchups).catch(() => null) : null]);
  // D159: official standings copies, the seed's first (the job's copy of the same count wins)
  out.standingsCopies = [...seedCopies(season, leagueId), ...kept];
  out.liveWeeks = lives.filter(Boolean);
  // D270: my lineup in weeks that finished before the copies began, from the recorded locks
  out.leagueId = leagueId;
  out.recordedWeeks = pastWeeks.filter((w) => !out.liveWeeks.some((l) => l.week === w)).map((w) => ({ week: w, matchups: recordedMatchups(leagueId, season, w)?.filter((m) => m.roster_id === Number(rosterId) && m.starters.length) })).filter((w) => w.matchups?.length);
  // D266: starters of finished weeks who have since been traded, dropped or put on IR, so those weeks can be graded
  const pastStarters = [...out.liveWeeks, ...out.recordedWeeks].flatMap((w) => w.matchups.find((m) => m.roster_id === Number(rosterId))?.starters ?? []);
  out.pastLogsRaw = {};
  await rq.pool([...new Set(pastStarters)].filter((p) => p && p !== "0" && !logs[p]), async (pid) => {
    const [current, prior, prior2] = await Promise.all([rq.get("playerLog", urls.playerLog(pid, season), schemas.playerLog, { subject: pid }), ...[prevSeason, prev2].map((s) => rq.get("playerLog", urls.playerLog(pid, s), schemas.playerLog, { subject: pid, immutable: true }))]);
    out.pastLogsRaw[pid] = { current, prior, prior2 };
  });
  out.officialReport = report;
  out.matchupFile = matchupFile;
  out.stints = await stintsP;
  out.callLog = await callsP;
  const shared = await sharedP;
  // a shared report wins over the recorded file for the same slot (indexKnownLocks: last entry wins)
  if (Array.isArray(shared) && shared.length) out.knownIndex = indexKnownLocks([...KNOWN_LOCKS, ...shared]);
  return out;
}

/**
 * D147: last week as it stood live (the snapshot job's last copy, scripts/snapshot-lineups.js),
 * because Sleeper re-serves a finished lock-in week with recomputed banked scores. Optional
 * and outside the request budget: no fetcher, a failure or a malformed copy is just null (no
 * gap, no banner); the weekly review is then left out.
 */
async function loadLastWeekLive(fetchLiveWeek, season, week) {
  if (!fetchLiveWeek) return null;
  try {
    const snap = await fetchLiveWeek(season, week);
    if (!snap || String(snap.season) !== String(season) || Number(snap.week) !== week) return null;
    const parsed = schemas.matchups.safeParse(snap.payload);
    return parsed.success ? { week, fetchedAt: snap.fetchedAt ?? null, certified: snap.certified === true, live: true, matchups: parsed.data } : null;
  } catch {
    return null;
  }
}

/** D159: the snapshot job's standings copies (by games played), as a list; [] on any failure. */
async function loadStandings(fetchStandings, season) {
  if (!fetchStandings) return [];
  try {
    const byGames = await fetchStandings(season);
    return byGames && typeof byGames === "object" ? Object.values(byGames).filter(Array.isArray) : [];
  } catch {
    return [];
  }
}

/**
 * D151: the newest official NBA injury report (scripts/injury/snapshot-report.mjs on the data
 * branch), rows for today's games and later only. Optional, outside the budget: null on any failure.
 */
async function loadOfficialReport(fetchInjuryReport, today) {
  if (!fetchInjuryReport) return null;
  try {
    const r = await fetchInjuryReport();
    if (!r || !Array.isArray(r.rows)) return null;
    return { reportedAt: r.reportedAt ?? null, fetchedAt: r.fetchedAt ?? null, rows: r.rows.filter((x) => x.gameDate >= today), teams: (r.teams || []).filter((x) => x.gameDate >= today) };
  } catch {
    return null;
  }
}

// lockin-opponent: this week's opponent (same matchup_id), his logs, league users, and
// past weeks' final matchups for the viewing manager's history. Prior-season logs only
// for opponent players with fewer than 10 played games this season (thin forecast), to
// keep a cold desk near 70 requests. Past weeks: an hour, a day once older than 7 days, and
// read through weekConsensus (M1) because Sleeper serves more than one version of them.
export const OPPONENT_BUDGET = Object.freeze({ historyWeeks: 8, priorBelowGames: 10 });
async function loadOpponentInputs(rq, out, { leagueId, season, week, matchups, rosters }) {
  const mine = out.matchup;
  const opp = mine?.matchup_id != null ? (matchups || []).find((m) => m.matchup_id === mine.matchup_id && m.roster_id !== mine.roster_id) || null : null;
  out.oppMatchup = opp;
  const pastWeeks = [];
  for (let w = week - 1; w >= 1 && pastWeeks.length < OPPONENT_BUDGET.historyWeeks; w--) pastWeeks.push(w);
  const [users, ...past] = await Promise.all([
    rq.get("users", urls.users(leagueId), schemas.users),
    ...pastWeeks.map((w) => rq.get("matchups", urls.matchups(leagueId, w), schemas.matchups, { lifetime: week - w > 1 ? "settledWeek" : "pastWeek" })),
  ]);
  out.users = users;
  // QA round 3: one read cannot show that Sleeper disagrees with itself, and a cold process
  // has nothing else to compare. A week read for the first time in this process gets one
  // more read past the cache (no-store), so every week's consensus rests on at least two; and
  // again whenever its newest network read is older than CONSENSUS_TTL_MS (review2 SHOULD 1).
  const first = pastWeeks.map((w, i) => weekConsensus(`${leagueId}|${w}`, past[i] ?? null));
  const confirm = pastWeeks.filter((w, i) => past[i] != null && needsNetworkRead(`${leagueId}|${w}`));
  for (const w of confirm) startNetworkRead(`${leagueId}|${w}`);
  // bust: past Sleeper's CDN as well as ours (QA round 4: both reads hit one Cloudflare entry)
  const second = await Promise.all(confirm.map((w) => rq.get("matchups", urls.matchups(leagueId, w), schemas.matchups, { bust: true })));
  const again = new Map(confirm.map((w, i) => [w, second[i] != null ? weekConsensus(`${leagueId}|${w}`, second[i], undefined, undefined, { network: true }) : null]));
  out.pastMatchups = pastWeeks.map((w, i) => {
    const c = again.get(w) ?? first[i];
    // review 4 / review4 SHOULD 2: a week is confirmed only by a successful read past the cache
    // within the TTL, whoever made it; a failed or skipped read (another render's attempt, the
    // retry wait) leaves it unconfirmed
    const unconfirmed = past[i] != null && !hasFreshNetworkRead(`${leagueId}|${w}`);
    return { week: w, matchups: c.data ?? null, unstable: c.unstable, versions: c.versions, unconfirmed };
  });
  if (!opp) return;
  const oroster = (rosters || []).find((r) => r.roster_id === opp.roster_id) || null;
  const oexcluded = new Set([...(oroster?.reserve || []), ...(oroster?.taxi || [])]);
  const ostarters = new Set(opp.starters || []);
  out.oppPlayerIds = [...new Set([...(opp.players || []), ...(opp.starters || [])])].filter((p) => p && p !== "0" && (!oexcluded.has(p) || ostarters.has(p)));
  const ologs = {};
  const todo = out.oppPlayerIds.filter((pid) => !out.logsRaw[pid]);
  await rq.pool(todo, async (pid) => {
    ologs[pid] = { current: await rq.get("playerLog", urls.playerLog(pid, season), schemas.playerLog, { subject: pid }) };
  });
  const thin = todo.filter((pid) => playedCount(ologs[pid].current) < OPPONENT_BUDGET.priorBelowGames);
  await rq.pool(thin, async (pid) => {
    ologs[pid].prior = await rq.get("playerLog", urls.playerLog(pid, String(Number(season) - 1)), schemas.playerLog, { subject: pid, immutable: true });
  });
  out.oppLogsRaw = ologs;
}

export function shiftDate(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
