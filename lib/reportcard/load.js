/**
 * WEEKLY REPORT CARD, THE READS (D181). Everything one graded week needs, through injected
 * fetchers so the live app, the fixture and an offline check run the same code:
 *   fetchJson(url, { schema, immutable })   the lock engine's Sleeper reader (lib/lockin/source.js)
 *   fetchLiveWeek(season, week)              the snapshot job's last live copy of a finished week
 *   trueMaxFor(season, week, leagueId)       rows [rosterId, trueMax, starterMax, actual] or null
 *   locks                                    gradeIndexedWeek only: the week's recorded locks, Map "roster|player" -> score (D261), optional
 *   fetchStandings(season)                   the snapshot job's standings copies by games (D159), optional
 *
 * Two steps, so the app can cache them apart: readWeekIndex (state, league, the live copies and
 * standings: a handful of cheap reads) says which finished weeks can be graded; gradeIndexedWeek
 * (the schedule and every starter's game logs, ~300 reads) grades one of them. A finished week's
 * inputs only change when weekFingerprint does.
 *
 * Only finished regular-season weeks of the current season are graded, and banked is never read
 * from Sleeper's own past weeks: it recomputes finished lock-in weeks (D146, D157). Measured
 * 2026-12-06 against the official totals, its matchups endpoint matched 0 of 14 rosters over weeks
 * 1-3, 0 of 14 over weeks 4-5 and 3 of 14 in week 6 (roster 6: 178 against 165.5), and two week-6
 * rows changed between reads four seconds apart. Instead (weekComponents, following lock history):
 * - starters come from the snapshot job's live copy (Sleeper does not rewrite starters, D158);
 *   without one (weeks 1-3) only a roster whose locks are on record has a lock part (D270);
 * - banked is the week's official total from the standings (D159) when two copies bracket the week,
 *   for both parts; without it the lock part uses D157's finished slots and there is no bench part.
 * A week is ranked only when at least half of its rosters have a lock figure; a recorded week still opens.
 *
 * Cost of one cold week: state, league, schedule, then three game logs (this season and the two
 * before, as the lock desk loads them) for every starter in the league, about 3 + 3 x 98. The
 * prior seasons are immutable and this season's logs share the lock desk's cache entries.
 */
import { createRequester, schemas, urls } from "../lockin/load.js";
import { indexSchedule, normalizeSeasonLog, mergeLogs, completionRule } from "../lockin/normalize.js";
import { officialTotal, seedCopies, standingsByGames } from "../lockin/standings.js";
import { recordedDate, recordedMatchups, recordedWeek, weeksTotal } from "../lockin/seasonLocks.js";
import { weekComponents } from "./week.js";

export const REPORT_BUDGET = Object.freeze({ maxRequests: 360, fanOut: 10 });

/** Finished regular-season weeks: 1 .. (the week in progress - 1), or every week once the season is over. */
export function finishedWeeks({ state, league }) {
  if (!league) return [];
  const regular = Math.max(0, Number(league.settings?.playoff_week_start ?? 21) - 1);
  let last;
  if (league.status === "complete") last = regular;
  else if (state && String(state.season) === String(league.season)) last = Math.min(regular, Number(state.week ?? state.leg ?? 1) - 1);
  else last = 0;
  return Array.from({ length: Math.max(0, last) }, (_, i) => i + 1);
}

/** The week to show: the requested one when it can be graded, else the latest gradable week. */
export function pickWeek(weeks, requested) {
  const ok = weeks.filter((w) => w.lock);
  const r = Number(requested);
  const hit = ok.find((w) => w.week === r);
  return { week: hit ? hit.week : (ok[ok.length - 1]?.week ?? null), requestedUngradable: requested != null && requested !== "" && !hit };
}

const hasOfficialIn = (byGames, w) => byGames.has(w) && (w === 1 || byGames.has(w - 1));

/**
 * The cheap step: which finished weeks can be graded.
 * -> { status: "ok" | "unavailable", leagueId, season, league, done, lives, byGames,
 *      weeks: [{ week, lock, bench }], trueMaxFor, gaps, requests }
 */
export async function readWeekIndex({ fetchJson, fetchLiveWeek, trueMaxFor, fetchStandings = null, leagueId, budget = REPORT_BUDGET }) {
  const rq = createRequester(fetchJson, budget);
  const [state, league] = await Promise.all([rq.get("state", urls.state(), schemas.state), rq.get("league", urls.league(leagueId), schemas.league)]);
  if (!league) return { status: "unavailable", leagueId, weeks: [], gaps: rq.gaps, requests: rq.requests };
  const season = String(league.season);
  const done = finishedWeeks({ state, league });
  const [lives, kept] = await Promise.all([Promise.all(done.map((w) => liveCopy(fetchLiveWeek, season, w))), keptStandings(fetchStandings, season)]);
  const byGames = standingsByGames([...seedCopies(season, leagueId), ...kept]);
  // the lock part needs a live copy (its starters); the bench part an official week total and a true max
  // D270: a week with no copy opens on the recorded locks alone; `only` is the roster it can show
  const only = done.map((w, i) => (lives[i] ? null : (recordedWeek(leagueId, season, w)?.rosterId ?? null)));
  done.forEach((w, i) => { if (only[i] != null) lives[i] = { fetchedAt: null, certified: false, matchups: recordedMatchups(leagueId, season, w) }; });
  const weeks = done.map((w, i) => ({ week: w, lock: !!lives[i], ...(only[i] != null ? { only: only[i] } : {}), bench: !!trueMaxFor(season, w, leagueId)?.length && hasOfficialIn(byGames, w) }));
  return { status: "ok", leagueId, season, league, done, lives, byGames, weeks, trueMaxFor, gaps: rq.gaps, requests: rq.requests };
}

/** What a graded week rests on that can still change: the live copy, an official total, the true max rows. */
export function weekFingerprint(index, week) {
  const live = index.lives[index.done.indexOf(week)];
  const tm = index.trueMaxFor(index.season, week, index.leagueId);
  return [week, live?.fetchedAt ?? "-", hasOfficialIn(index.byGames, week) ? "official" : "-", tm?.length ?? 0].join("|");
}

/**
 * The costly step: one week graded from an index.
 * -> { status: "ok" | "too_few", season, week, gradedCount (rosters with a lock figure), components, asOf,
 *      certified, officialWeek, players, unread, gaps, requests }
 */
export async function gradeIndexedWeek(index, week, { fetchJson, locks = null, budget = REPORT_BUDGET }) {
  const rq = createRequester(fetchJson, budget);
  const { season, league, leagueId, byGames } = index;
  const live = index.lives[index.done.indexOf(week)];
  const matchups = live?.matchups ?? null;
  const trueMax = index.trueMaxFor(season, week, leagueId) ?? null;
  const labels = (league.roster_positions || []).filter((p) => p !== "BN" && p !== "IR" && p !== "TAXI");

  // the logs the replay needs: every starter of every roster, three seasons
  const logs = new Map();
  const unread = new Set();
  const starters = [...new Set((matchups || []).flatMap((m) => m.starters || []).filter((p) => p && p !== "0"))];
  if (starters.length) {
    const sched = await rq.get("schedule", urls.schedule(season), schemas.schedule);
    if (!sched) starters.forEach((p) => unread.add(p));
    else {
      const isComplete = completionRule(indexSchedule(sched, season), season);
      const prev = String(Number(season) - 1);
      const prev2 = String(Number(season) - 2);
      const raw = new Map(starters.map((p) => [p, {}]));
      const jobs = starters.flatMap((p) => [[p, season, false], [p, prev, true], [p, prev2, true]]);
      await rq.pool(jobs, async ([pid, s, immutable]) => {
        const got = await rq.get("playerLog", urls.playerLog(pid, s), schemas.playerLog, { subject: pid, immutable });
        if (got == null) unread.add(pid);
        else raw.get(pid)[s] = got;
      });
      for (const [pid, bySeason] of raw) {
        if (unread.has(pid)) continue;
        const parts = Object.entries(bySeason).map(([s, r]) => normalizeSeasonLog(r, { playerId: pid, season: s, scoring: league.scoring_settings, isComplete }));
        logs.set(pid, mergeLogs(...parts));
      }
    }
  }
  const official = new Map();
  const ids = [...new Set([...(matchups || []).map((m) => m.roster_id), ...(trueMax || []).map((t) => t[0])])];
  const standings = (rid, from, to) => (byGames.has(to) && (from === 1 || byGames.has(from - 1)) ? officialTotal(byGames, rid, from, to) : null);
  for (const rid of ids) {
    const t = weeksTotal({ leagueId, season, rosterId: rid, from: week, to: week, last: index.done.at(-1), official: standings });
    if (t != null) official.set(rid, t);
  }
  // locks somebody recorded this week (D195); without them only the total speaks
  const lockedScore = (rid, pid) => locks?.get(`${rid}|${pid}`) ?? null;
  const takenAt = live?.fetchedAt ? Date.parse(live.fetchedAt) : null;
  const components = weekComponents({ matchups, takenAt, certified: live?.certified === true, logs, labels, season, week, trueMax, unread, official, lockedScore, lockedDate: (rid, pid) => recordedDate(leagueId, season, week, rid, pid) });
  // a ranking of a handful of rosters would rank noise: a week needs half the field
  const gradedCount = components.filter((c) => c.lock).length;
  const only = index.weeks.find((w) => w.week === week)?.only != null;
  const ranked = !only && gradedCount * 2 >= components.length && gradedCount > 0;
  const status = ranked || recordedWeek(leagueId, season, week) ? "ok" : "too_few";
  return { status, ranked, season, week, gradedCount, components, asOf: live?.fetchedAt ?? null, certified: live?.certified === true, officialWeek: official.size > 0, players: starters.length, unread: unread.size, gaps: rq.gaps, requests: rq.requests };
}

/** One page's result: the index's weeks around one graded week, with both steps' gaps and requests. */
export function combine(index, graded, requestedUngradable) {
  return { ...graded, leagueId: index.leagueId, weeks: index.weeks, requestedUngradable, gaps: [...index.gaps, ...graded.gaps], requests: [...index.requests, ...graded.requests] };
}

/**
 * Both steps in one: -> { status: "ok" | "no_weeks" | "unavailable", season, leagueId, weeks, week,
 *   requestedUngradable, components, asOf, officialWeek, players, unread, gaps, requests }
 */
export async function loadReportCard({ week: requested = null, ...opts }) {
  const index = await readWeekIndex(opts);
  if (index.status !== "ok") return index;
  const { week, requestedUngradable } = pickWeek(index.weeks, requested);
  if (week == null) return { leagueId: index.leagueId, status: "no_weeks", season: index.season, weeks: index.weeks, week: null, requestedUngradable, gaps: index.gaps, requests: index.requests };
  return combine(index, await gradeIndexedWeek(index, week, opts), requestedUngradable);
}

/** The standings copies the snapshot job kept, as a list ([] without a fetcher or on any failure). */
async function keptStandings(fetchStandings, season) {
  if (!fetchStandings) return [];
  try {
    const byGames = await fetchStandings(season);
    return byGames && typeof byGames === "object" ? Object.values(byGames).filter(Array.isArray) : [];
  } catch {
    return [];
  }
}

/** One week's live copy as { fetchedAt, matchups }, or null (missing, wrong week, malformed, failed). */
async function liveCopy(fetchLiveWeek, season, week) {
  if (!fetchLiveWeek) return null;
  try {
    const snap = await fetchLiveWeek(season, week);
    if (!snap || String(snap.season) !== String(season) || Number(snap.week) !== week) return null;
    const parsed = schemas.matchups.safeParse(snap.payload);
    return parsed.success && parsed.data?.length ? { fetchedAt: snap.fetchedAt ?? null, certified: snap.certified === true, matchups: parsed.data } : null;
  } catch {
    return null;
  }
}
