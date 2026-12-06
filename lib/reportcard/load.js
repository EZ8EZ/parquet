/**
 * WEEKLY REPORT CARD, THE READS (D181). Everything one graded week needs, through injected
 * fetchers so the live app, the fixture and an offline check run the same code:
 *   fetchJson(url, { schema, immutable })   the lock engine's Sleeper reader (lib/lockin/source.js)
 *   fetchLiveWeek(season, week)              the snapshot job's last live copy of a finished week
 *   trueMaxFor(season, week, leagueId)       rows [rosterId, trueMax, starterMax, actual] or null
 *   fetchStandings(season)                   the snapshot job's standings copies by games (D159), optional
 *
 * Only finished regular-season weeks of the current season are graded. A week has a lock
 * component only when a live copy of its lineups was kept (Sleeper re-serves past lock-in weeks
 * with recomputed banked scores, D146/D157), and a bench component only when the true max
 * dataset covers it. Banked points for the bench share are the official week total when two
 * standings copies bracket the week (D159), else the live copy's total.
 *
 * Measured 2026-12-06: the last live copy of weeks 4-6 was taken before the late Sunday games
 * ended (week 6 at 11:32 PM ET), so its totals differ from the official ones (week 6: 1 of 14
 * equal, gaps up to 59.5). No later copy agrees either: past the week Sleeper serves erratic
 * versions. The replay has nothing better to read, so each roster's gap is returned and shown.
 *
 * Cost of one cold week: state, league, schedule, then three game logs (this season and the two
 * before, as the lock desk loads them) for every starter in the league, about 3 + 3 x 98. The
 * prior seasons are immutable and this season's logs share the lock desk's cache entries.
 */
import { createRequester, schemas, urls } from "../lockin/load.js";
import { indexSchedule, normalizeSeasonLog, mergeLogs, completionRule } from "../lockin/normalize.js";
import { officialTotal, seedCopies, standingsByGames } from "../lockin/standings.js";
import { weekComponents } from "./week.js";
import { gradeWeek } from "./grade.js";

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
  const ok = weeks.filter((w) => w.lock || w.bench);
  const r = Number(requested);
  const hit = ok.find((w) => w.week === r);
  return { week: hit ? hit.week : (ok[ok.length - 1]?.week ?? null), requestedUngradable: requested != null && requested !== "" && !hit };
}

/**
 * -> { status: "ok" | "no_weeks" | "unavailable", season, leagueId, weeks: [{ week, lock, bench }],
 *      week, requestedUngradable, graded: gradeWeek(..), components, asOf, players, gaps, requests }
 */
export async function loadReportCard({ fetchJson, fetchLiveWeek, trueMaxFor, fetchStandings = null, leagueId, week: requested = null, budget = REPORT_BUDGET }) {
  const rq = createRequester(fetchJson, budget);
  const [state, league] = await Promise.all([rq.get("state", urls.state(), schemas.state), rq.get("league", urls.league(leagueId), schemas.league)]);
  const base = { leagueId, gaps: rq.gaps, requests: rq.requests };
  if (!league) return { ...base, status: "unavailable", weeks: [] };
  const season = String(league.season);
  const done = finishedWeeks({ state, league });
  const [lives, kept] = await Promise.all([Promise.all(done.map((w) => liveCopy(fetchLiveWeek, season, w))), keptStandings(fetchStandings, season)]);
  const byGames = standingsByGames([...seedCopies(season, leagueId), ...kept]);
  const hasOfficial = (w) => byGames.has(w) && (w === 1 || byGames.has(w - 1));
  // the bench share needs a true max and a banked total (the live copy's or the official week's)
  const weeks = done.map((w, i) => ({ week: w, lock: !!lives[i], bench: !!trueMaxFor(season, w, leagueId)?.length && (!!lives[i] || hasOfficial(w)) }));
  const { week, requestedUngradable } = pickWeek(weeks, requested);
  if (week == null) return { ...base, status: "no_weeks", season, weeks, week: null, requestedUngradable };
  const live = lives[done.indexOf(week)];
  const matchups = live?.matchups ?? null;
  const trueMax = trueMaxFor(season, week, leagueId) ?? null;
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
  if (hasOfficial(week)) for (const rid of ids) official.set(rid, officialTotal(byGames, rid, week, week));
  const components = weekComponents({ matchups, logs, labels, season, week, trueMax, unread, official });
  const graded = gradeWeek(components.map((c) => ({ rosterId: c.rosterId, lock: c.lock?.edge ?? null, bench: c.bench?.share ?? null })));
  return { ...base, status: "ok", season, weeks, week, requestedUngradable, graded, components, asOf: live?.fetchedAt ?? null, officialWeek: official.size > 0, players: starters.length, unread: unread.size };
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
    return parsed.success && parsed.data?.length ? { fetchedAt: snap.fetchedAt ?? null, matchups: parsed.data } : null;
  } catch {
    return null;
  }
}
