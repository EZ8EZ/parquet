/**
 * WEEKLY REPORT CARD, WIRED TO THE APP (D181): the live league through the lock engine's own
 * readers (lib/lockin/source.js: the shared Sleeper client, the snapshot job's live copies and
 * standings copies) and the committed true max dataset; the sample league under
 * LEAGUE_PROVIDER=fixture.
 *
 * Two in-process caches:
 * - which weeks can be graded (state, league, copies): five minutes, so a newly finished week,
 *   standings copy or live copy shows up soon;
 * - each graded week, keyed on everything it rests on that can still change (weekFingerprint: the
 *   live copy's time, whether an official total exists, the true max rows). Box scores of a
 *   finished week do not change, so a week read without failures is kept a day (the newest
 *   finished week ten minutes); one with a read gap is kept a minute, to be retried.
 */
import { activeLeagueId, providerName } from "../providers/index.js";
import { keptStandings, liveWeekSnapshot, sleeperFetchJson } from "../lockin/source.js";
import { TRUE_MAX_PF } from "../maxpf/trueMaxPf.data.js";
import { indexKnownLocks } from "../lockin/knownLocks.js";
import { KNOWN_LOCKS } from "../lockin/knownLocks.data.js";
import { recordedWeek } from "../lockin/seasonLocks.js";
import { readSharedLocks } from "../lockin/sharedLocks.js";
import { loadMaxPf } from "../maxpf/load.js";
import { createMemo } from "../util/memo.js";
import { combine, gradeIndexedWeek, pickWeek, readWeekIndex, weekFingerprint } from "./load.js";
import { REPORT_FIXTURE_LEAGUE_ID, reportFixtureFetchJson, reportFixtureLiveWeek, reportFixtureStandings, reportFixtureTrueMax } from "./fixture.js";

/**
 * True max rows for a week of the live league, only when the dataset was built from that league.
 * record: the true max record (D201: the data branch's copy joined with the bundled one, as /max-pf
 * reads it, so a week the Monday job appended is graded without a deploy); the bundled copy by default.
 */
export function datasetTrueMax(season, week, leagueId, record = TRUE_MAX_PF) {
  const d = record?.seasons?.[String(season)];
  return d && String(d.leagueId) === String(leagueId) ? (d.weeks[week] ?? null) : null;
}

/** The week's recorded locks for every roster: the committed file and the ones viewers reported. */
async function recordedLocks(leagueId, season, week) {
  const shared = await readSharedLocks(leagueId, season, week, undefined, { fresh: true });
  const out = new Map();
  for (const [key, score] of indexKnownLocks([...KNOWN_LOCKS, ...shared])) {
    const [lg, s, w, rid, pid] = key.split("|");
    if (lg === String(leagueId) && s === String(season) && Number(w) === Number(week) && Number.isFinite(score)) out.set(`${rid}|${pid}`, score);
  }
  // D270: the Sleeper app's own screen wins over a tap
  const own = recordedWeek(leagueId, season, week);
  for (const l of own?.locks ?? []) out.set(`${own.rosterId}|${l.playerId}`, l.score);
  return out;
}

const DAY = 24 * 60 * 60_000;

/**
 * How long a graded week is kept. A read gap: a minute, to retry. The newest finished week: ten
 * minutes (a late box-score correction lands soon after a week ends). Any earlier week: a day,
 * since everything else it rests on is in its cache key.
 */
export function gradedTtl(g) {
  if ((g?.status !== "ok" && g?.status !== "too_few") || g.gaps?.length || g.unread) return 60_000;
  return g.newest ? 10 * 60_000 : DAY;
}

const indexes = createMemo({ ttlMs: (v) => (v?.status === "ok" && !v.gaps?.length ? 5 * 60_000 : 60_000) });
const graded = createMemo({ ttlMs: gradedTtl });

async function load(key, fetchers, req) {
  const index = await indexes.get(key, () => readWeekIndex(fetchers));
  if (index.status !== "ok") return index;
  const { week, requestedUngradable } = pickWeek(index.weeks, req);
  if (week == null) return { leagueId: index.leagueId, status: "no_weeks", season: index.season, weeks: index.weeks, week: null, requestedUngradable, gaps: index.gaps, requests: index.requests };
  // a lock reported since is part of the key, so a manager's tap shows on the next read
  const locks = fetchers.fetchLocks ? await fetchers.fetchLocks(index.season, week).catch(() => null) : null;
  const sig = locks ? [...locks].map(([k, s]) => `${k}=${s}`).sort().join(",") : "";
  const g = await graded.get(`${key}|${weekFingerprint(index, week)}|${sig}`, async () => ({ ...(await gradeIndexedWeek(index, week, { ...fetchers, locks })), newest: week === index.done[index.done.length - 1] }));
  return combine(index, g, requestedUngradable);
}

/** The graded week for the active provider. `week` is the requested week (string or null). */
export async function loadReportCardForApp(week = null) {
  const req = week != null && /^\d{1,2}$/.test(String(week)) ? Number(week) : null;
  if (providerName() === "fixture") {
    const fx = { fetchJson: reportFixtureFetchJson, fetchLiveWeek: reportFixtureLiveWeek, fetchStandings: reportFixtureStandings, trueMaxFor: reportFixtureTrueMax, leagueId: REPORT_FIXTURE_LEAGUE_ID };
    return { ...(await load("fixture", fx, req)), sample: true, trueMaxBuilt: null };
  }
  const leagueId = activeLeagueId();
  // the record /max-pf shows: the weekly job's copy on the data branch joined with the bundled one
  const record = await loadMaxPf();
  const live = { fetchJson: sleeperFetchJson, fetchLiveWeek: liveWeekSnapshot, fetchStandings: keptStandings, fetchLocks: (season, w) => recordedLocks(leagueId, season, w), trueMaxFor: (season, w, lg) => datasetTrueMax(season, w, lg, record), leagueId };
  // the record's build date, printed in the method note
  return { ...(await load(leagueId, live, req)), sample: false, trueMaxBuilt: record?.builtAt ?? TRUE_MAX_PF.builtAt };
}
