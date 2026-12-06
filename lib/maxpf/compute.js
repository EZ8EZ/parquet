/**
 * One week of true max PF (D146), pure. Each roster's true max is the best lineup of its rostered
 * players in the slots (each player once, in a slot he is eligible for, banking his best game of the
 * week: a maximum-weight assignment); its starters max is Sleeper's lock-in max PF (each starter's
 * best game). The weekly job (scripts/maxpf/true-max-pf.mjs) feeds it Sleeper's matchups and box scores.
 */
import { maxWeightAssign } from "../lockin/assign.js";
import { eligible } from "../lockin/policy.js";

const r1 = (x) => Math.round(x * 10) / 10;

/**
 * matchups: Sleeper's matchups payload for the week ([{ roster_id, players, starters }]).
 * slots:    the starting slot labels (e.g. PG SG SF PF C UTIL UTIL).
 * bestOf:   (playerId) -> his best complete game's fantasy points that week, or null (no game).
 * positionsOf: (playerId) -> fantasy positions.
 * actualOf: (rosterId) -> banked points, or null when unknown.
 * -> rows [[rosterId, trueMax, starterMax, actual | null]] sorted by roster id.
 */
export function weekRows(matchups, { slots, bestOf, positionsOf, actualOf = () => null }) {
  const rows = [];
  for (const m of matchups || []) {
    const roster = (m.players || []).filter((p) => p && p !== "0");
    const best = roster.map((p) => bestOf(p));
    const pos = roster.map((p) => positionsOf(p) || []);
    const M = slots.map((lab) => roster.map((p, k) => (best[k] != null && eligible(pos[k], lab) ? best[k] : -Infinity)));
    const A = maxWeightAssign(M);
    const trueMax = A.assign.reduce((t, k, i) => t + (k >= 0 && Number.isFinite(M[i][k]) ? M[i][k] : 0), 0);
    const starterMax = (m.starters || []).reduce((t, p) => t + (p && p !== "0" ? (bestOf(p) ?? 0) : 0), 0);
    const actual = actualOf(m.roster_id);
    rows.push([m.roster_id, r1(trueMax), r1(starterMax), actual == null ? null : r1(actual)]);
  }
  return rows.sort((a, b) => a[0] - b[0]);
}

/** The best complete game (played minutes > 0) of a normalized log in one week, or null. */
export function bestGame(log, week) {
  let best = null;
  for (const g of log || []) if (g.week === week && g.complete && g.sp > 0 && (best == null || g.fp > best)) best = g.fp;
  return best;
}
