/**
 * True max PF (D146), read from the dataset scripts/maxpf/true-max-pf.mjs writes. Season totals
 * over the regular season, per roster: the true max (whole roster, best lineup, each player one
 * slot and his best game), Sleeper's starters-only max, what was banked, and the share of the
 * true max that was banked ("kept").
 */
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";

export const MAXPF_BUILT = TRUE_MAX_PF.builtAt;

/** Seasons in the dataset, newest first. */
export function maxPfSeasons() {
  return Object.keys(TRUE_MAX_PF.seasons).sort().reverse();
}

/**
 * One season's regular-season totals: { season, weeks, rows: [{ rosterId, ownerId, trueMax,
 * starterMax, actual, kept }] } sorted by true max. `liveActual` (rosterId -> points for) fills
 * the banked column for the current season when the dataset covers every week played
 * (`gamesPlayed`), since the current season's past matchups are not stored per week.
 */
export function maxPfSeason(season, { liveActual = null, gamesPlayed = null } = {}) {
  const d = TRUE_MAX_PF.seasons[season];
  if (!d) return null;
  const weeks = Object.keys(d.weeks).map(Number).filter((w) => w <= d.regularWeeks);
  const tot = new Map();
  for (const w of weeks) {
    for (const [rid, t, st, a] of d.weeks[w]) {
      const x = tot.get(rid) || { trueMax: 0, starterMax: 0, actual: 0, hasActual: true };
      x.trueMax += t;
      x.starterMax += st;
      if (a == null) x.hasActual = false;
      else x.actual += a;
      tot.set(rid, x);
    }
  }
  const useLive = liveActual && gamesPlayed != null && gamesPlayed === weeks.length;
  const r1 = (v) => Math.round(v * 10) / 10;
  const rows = [...tot.entries()].map(([rid, x]) => {
    const actual = x.hasActual ? x.actual : useLive ? (liveActual.get(rid) ?? null) : null;
    return {
      rosterId: rid,
      ownerId: d.owners?.[rid] ?? null,
      trueMax: r1(x.trueMax),
      starterMax: r1(x.starterMax),
      actual: actual == null ? null : r1(actual),
      kept: actual == null || !x.trueMax ? null : actual / x.trueMax,
    };
  });
  rows.sort((a, b) => b.trueMax - a.trueMax);
  return { season, weeks: weeks.length, rows, stale: !!liveActual && gamesPlayed != null && gamesPlayed !== weeks.length };
}
