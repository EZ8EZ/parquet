/**
 * WEEKLY REPORT CARD, WIRED TO THE APP (D181): the live league through the lock engine's own
 * readers (lib/lockin/source.js: the shared Sleeper client, the snapshot job's live copies and
 * standings copies) and the committed true max dataset; the sample league under
 * LEAGUE_PROVIDER=fixture. A graded week is kept in-process for ten minutes (a minute when a read
 * failed), so the 300-odd requests of a cold week are paid once.
 */
import { activeLeagueId, providerName } from "../providers/index.js";
import { keptStandings, liveWeekSnapshot, sleeperFetchJson } from "../lockin/source.js";
import { TRUE_MAX_PF } from "../maxpf/trueMaxPf.data.js";
import { createMemo } from "../util/memo.js";
import { loadReportCard } from "./load.js";
import { REPORT_FIXTURE_LEAGUE_ID, reportFixtureFetchJson, reportFixtureLiveWeek, reportFixtureTrueMax } from "./fixture.js";

/** True max rows for a week of the live league, only when the dataset was built from that league. */
export function datasetTrueMax(season, week, leagueId) {
  const d = TRUE_MAX_PF.seasons[String(season)];
  return d && String(d.leagueId) === String(leagueId) ? (d.weeks[week] ?? null) : null;
}

const memo = createMemo({ ttlMs: (v) => (v?.status === "ok" && !v.gaps?.length ? 10 * 60_000 : 60_000) });

/** The graded week for the active provider. `week` is the requested week (string or null). */
export function loadReportCardForApp(week = null) {
  const req = week != null && /^\d{1,2}$/.test(String(week)) ? Number(week) : null;
  if (providerName() === "fixture") {
    return memo.get(`fixture|${req ?? "latest"}`, async () => ({
      ...(await loadReportCard({ fetchJson: reportFixtureFetchJson, fetchLiveWeek: reportFixtureLiveWeek, trueMaxFor: reportFixtureTrueMax, leagueId: REPORT_FIXTURE_LEAGUE_ID, week: req })),
      sample: true,
      trueMaxBuilt: null,
    }));
  }
  const leagueId = activeLeagueId();
  return memo.get(`${leagueId}|${req ?? "latest"}`, async () => ({
    ...(await loadReportCard({ fetchJson: sleeperFetchJson, fetchLiveWeek: liveWeekSnapshot, fetchStandings: keptStandings, trueMaxFor: datasetTrueMax, leagueId, week: req })),
    sample: false,
    // the dataset's build date, printed in the method note
    trueMaxBuilt: TRUE_MAX_PF.builtAt,
  }));
}
