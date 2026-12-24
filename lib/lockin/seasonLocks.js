/**
 * A season's locks and weekly finals as the Sleeper app shows them (D270): what its API never says. The
 * data is seasonLocks.data.js. Finished weeks only; this week's reports stay in knownLocks.data.js and the
 * database.
 */
import { SEASON_LOCKS } from "./seasonLocks.data.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const covers = (d, leagueId, season) => String(d.leagueId) === String(leagueId) && String(d.season) === String(season);

/** One recorded week, or null: { rosterId, opponent, totals, locks: [{ playerId, name, score, date }] }. */
export function recordedWeek(leagueId, season, week, d = SEASON_LOCKS) {
  const w = covers(d, leagueId, season) ? d.weeks[week] : null;
  return w ? { rosterId: d.rosterId, opponent: w.opponent, totals: w.totals, locks: w.locks.map(([playerId, name, score, date]) => ({ playerId, name, score, date })) } : null;
}

/** The recorded week as a matchups payload: my lineup, and an opponent row with no lineup. */
export function recordedMatchups(leagueId, season, week, d = SEASON_LOCKS) {
  const w = recordedWeek(leagueId, season, week, d);
  if (!w) return null;
  return [
    { roster_id: w.rosterId, matchup_id: 1, points: w.totals[w.rosterId], starters: w.locks.map((l) => l.playerId), starters_points: w.locks.map((l) => l.score) },
    { roster_id: w.opponent, matchup_id: 1, points: w.totals[w.opponent] ?? null, starters: [], starters_points: [] },
  ];
}

/** The date of the game a slot banked, or null: a score alone cannot say it when he scored it twice. */
export function recordedDate(leagueId, season, week, rosterId, playerId, d = SEASON_LOCKS) {
  const w = recordedWeek(leagueId, season, week, d);
  return w?.rosterId === Number(rosterId) ? (w.locks.find((l) => l.playerId === playerId)?.date ?? null) : null;
}

/**
 * A roster's points over weeks from..to, or null: the standings copies, with recorded finals filling the
 * weeks between them. official(rosterId, from, to): the standings' figure or null.
 */
export function weeksTotal({ leagueId, season, rosterId, from, to, last = to, official }, d = SEASON_LOCKS) {
  const direct = official(rosterId, from, to);
  if (fin(direct)) return direct;
  const own = (w) => recordedWeek(leagueId, season, w, d)?.totals[rosterId];
  if (from === to && fin(own(to))) return own(to);
  // points through each week: known from the standings, then stepped a recorded week at a time each way
  const end = Math.max(to, last);
  const through = Array.from({ length: end + 1 }, (_, w) => (w === 0 ? 0 : official(rosterId, 1, w)));
  for (let w = 1; w <= end; w++) if (!fin(through[w]) && fin(through[w - 1]) && fin(own(w))) through[w] = through[w - 1] + own(w);
  for (let w = end; w > 0; w--) if (!fin(through[w - 1]) && fin(through[w]) && fin(own(w))) through[w - 1] = through[w] - own(w);
  return fin(through[to]) && fin(through[from - 1]) ? Math.round((through[to] - through[from - 1]) * 100) / 100 : null;
}
