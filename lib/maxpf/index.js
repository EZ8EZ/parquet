/**
 * True max PF (D146, D182), read from the record scripts/maxpf/true-max-pf.mjs keeps. Season totals
 * over the regular season, per roster: the true max (whole roster, best lineup, each player one
 * slot and his best game), Sleeper's starters-only max, what was banked, and the share of the
 * true max that was banked ("kept"); and the same for one week.
 *
 * Every reader takes the record to read as `data`: the newest kept copy from lib/maxpf/load.js, or
 * the bundled one by default.
 */
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";

/** Seasons in the record, newest first. */
export function maxPfSeasons(data = TRUE_MAX_PF) {
  return Object.keys(data.seasons).sort().reverse();
}

const r1 = (v) => Math.round(v * 10) / 10;
const teamOf = (d, rid) => d.teams?.[rid] ?? null;

/**
 * One season's regular-season totals: { season, weeks, regularWeeks, rows: [{ rosterId, ownerId,
 * team, rank, trueMax, starterMax, actual, kept }] } sorted by true max, rank 1 the highest (ties
 * share a rank). `liveActual` (rosterId -> points for) fills the banked column for the current
 * season when the record covers every week played (`gamesPlayed`), since the current season's
 * banked points are not all known per week. `throughWeek` keeps only weeks 1..throughWeek (the
 * readiness study's "first N weeks", D185).
 */
export function maxPfSeason(season, { liveActual = null, gamesPlayed = null, throughWeek = null, data = TRUE_MAX_PF } = {}) {
  const d = data.seasons[season];
  if (!d) return null;
  const weeks = Object.keys(d.weeks)
    .map(Number)
    .filter((w) => w <= d.regularWeeks && (throughWeek == null || w <= throughWeek));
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
  const rows = [...tot.entries()].map(([rid, x]) => {
    const actual = x.hasActual ? x.actual : useLive ? (liveActual.get(rid) ?? null) : null;
    return {
      rosterId: rid,
      ownerId: d.owners?.[rid] ?? null,
      team: teamOf(d, rid),
      trueMax: r1(x.trueMax),
      starterMax: r1(x.starterMax),
      actual: actual == null ? null : r1(actual),
      kept: actual == null || !x.trueMax ? null : actual / x.trueMax,
    };
  });
  rows.sort((a, b) => b.trueMax - a.trueMax);
  rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].trueMax === r.trueMax ? rows[i - 1].rank : i + 1));
  return { season, weeks: weeks.length, regularWeeks: d.regularWeeks, rows, stale: !!liveActual && gamesPlayed != null && gamesPlayed !== weeks.length };
}

/** The weeks a season holds, in order: { regular: [w], after: [w] } (after = playoffs and later). */
export function maxPfWeeks(season, data = TRUE_MAX_PF) {
  const d = data.seasons[season];
  if (!d) return { regular: [], after: [] };
  const all = Object.keys(d.weeks).map(Number).sort((a, b) => a - b);
  return { regular: all.filter((w) => w <= d.regularWeeks), after: all.filter((w) => w > d.regularWeeks) };
}

/**
 * One week: { season, week, written, actualAt, playoffs, rows: [...same fields as a season row] }
 * sorted by true max, or null when the record does not hold it. Banked is null where unknown.
 */
export function maxPfWeek(season, week, data = TRUE_MAX_PF) {
  const d = data.seasons[season];
  const rows = d?.weeks?.[week];
  if (!rows) return null;
  return {
    season,
    week: Number(week),
    written: d.written?.[week] ?? null,
    actualAt: d.actualAt?.[week] ?? null,
    playoffs: Number(week) > d.regularWeeks,
    rows: rows
      .map(([rid, t, st, a]) => ({ rosterId: rid, ownerId: d.owners?.[rid] ?? null, team: teamOf(d, rid), trueMax: t, starterMax: st, actual: a, kept: a == null || !t ? null : a / t }))
      .sort((a, b) => b.trueMax - a.trueMax),
  };
}

/**
 * A finished season's banked points against the true max, per roster, over the regular season
 * (D213): Map rosterId -> { banked, trueMax }. Null unless the record is this very league's and
 * every regular week has its banked values, so a share never mixes in a guess.
 */
export function seasonShares(record, leagueId) {
  if (!record || record.leagueId !== leagueId || !record.regularWeeks) return null;
  const out = new Map();
  for (let w = 1; w <= record.regularWeeks; w++) {
    const rows = record.weeks?.[String(w)];
    if (!rows?.length) return null;
    for (const [rid, trueMax, , banked] of rows) {
      if (!Number.isFinite(banked) || !Number.isFinite(trueMax)) return null;
      const t = out.get(rid) ?? { banked: 0, trueMax: 0 };
      t.banked += banked;
      t.trueMax += trueMax;
      out.set(rid, t);
    }
  }
  return out;
}
