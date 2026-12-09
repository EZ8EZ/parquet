/**
 * The schedule in the weekly lines (D179): how many games each roster plays in a week, and what
 * that is worth in banked points against the roster's usual week.
 *
 * In lock-in a slot banks one score a week, picked from its player's games: more games, more
 * chances at a big one, and a player with no game that week banks nothing. The lock engine already
 * values that (lib/lockin/model.js reservationValues), and Lock Lab's bank this week reads it per player
 * (scripts/numbers/make-numbers.mjs). Here the same sum, week by week, becomes a shift on each
 * team's weekly level:
 *
 *   shift(week) = SCHEDULE_FIT.b x (projected banked points that week - the roster's average week)
 *
 * with the roster and form held fixed, so only the schedule moves it. The coefficient is fitted
 * offline (scripts/odds/schedule_backtest.mjs, lib/odds/scheduleFit.data.js). Pure.
 */
import { maxWeightAssign } from "../lockin/assign.js";
import { eligible } from "../lockin/policy.js";

const KMAX = 6; // lib/lockin/model.js MODEL.kMax

/**
 * What an empty slot banks from one player over k games that week (as policy.js slotWeight and
 * Numbers' bank): walked back from his last game, each played with chance q, r[i] the score worth
 * keeping with i games to go. 0 with no games.
 */
export function slotBank(r, q, k, kMax = KMAX) {
  let v = 0;
  for (let i = 1; i <= Math.min(k, kMax); i++) v = q * r[i] + (1 - q) * v;
  return v;
}

/**
 * A roster's best lineup for one week. labels: the starting slots (["PG", ..., "UTIL"]); rows:
 * [{ pos: string[], value, games }]. Each slot takes one player he is eligible for (maximum-weight
 * assignment). -> { total, games, filled }: banked points summed, the games of the players placed
 * (only those with a value), and how many slots hold one.
 */
export function bestLineup(labels, rows) {
  if (!labels?.length || !rows?.length) return { total: 0, games: 0, filled: 0 };
  const M = labels.map((lab) => rows.map((p) => (eligible(p.pos, lab) ? p.value : -Infinity)));
  const A = maxWeightAssign(M);
  let total = 0;
  let games = 0;
  let filled = 0;
  A.assign.forEach((j, i) => {
    if (j >= 0 && Number.isFinite(M[i][j]) && M[i][j] > 0) {
      total += M[i][j];
      games += rows[j].games;
      filled++;
    }
  });
  return { total, games, filled };
}

/**
 * Week-by-week projections for one roster with its form held fixed. players: [{ pos, r, q, games:
 * number[] }], games[i] his NBA team's games in week i of `weeks`. -> { weeks: [{ total, games }],
 * avg }: each week's best lineup, and the mean total over the weeks given (the roster's usual week
 * on this schedule).
 */
export function scheduleWeeks(labels, players, nWeeks) {
  const weeks = Array.from({ length: nWeeks }, (_, i) =>
    bestLineup(
      labels,
      (players || []).map((p) => {
        const k = p.games?.[i] ?? 0;
        return { pos: p.pos, games: k, value: k ? slotBank(p.r, p.q, k) : 0 };
      }),
    ),
  );
  const avg = weeks.length ? weeks.reduce((s, w) => s + w.total, 0) / weeks.length : 0;
  return { weeks, avg };
}

/** The shift on a team's weekly level: b x (that week's projection - its average week). */
export const scheduleShift = (weekTotal, avg, b) => b * (weekTotal - avg);

/**
 * Least squares through the origin, y on x, with its standard error. -> { b, se, ci, n }: ci the 95%
 * interval (b +/- 1.96 se). Used by the study on values centred within each team-season.
 */
export function slopeThroughOrigin(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += xs[i] * xs[i];
    sxy += xs[i] * ys[i];
  }
  if (!(n > 1 && sxx > 0)) return { b: NaN, se: NaN, ci: [NaN, NaN], n };
  const b = sxy / sxx;
  let rss = 0;
  for (let i = 0; i < n; i++) rss += (ys[i] - b * xs[i]) ** 2;
  const se = Math.sqrt(rss / (n - 1) / sxx);
  return { b, se, ci: [b - 1.96 * se, b + 1.96 * se], n };
}
