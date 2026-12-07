/**
 * Locks we were told about. Sleeper's public API has no lock flag (API_NOTES, matchups):
 * a lock is certain from the data only once the player's next game tips and his slot keeps
 * the old score. Until then the engine weighs every banked score with the league's
 * unknown-lock share. When the manager can see a lock in the Sleeper app (his own, or the
 * opponent's lock icon) it is recorded in lib/lockin/knownLocks.data.js with
 * scripts/lockin/mark-locks.mjs, and this module turns it into a certain lock.
 *
 * An entry is keyed by league, season, week, roster and player, and carries the score it
 * was locked at. D189: it holds whatever score the feed serves, because the feed resets a
 * locked slot at the player's next tip exactly as it resets an open one (week 7: Vassell,
 * Camara and Anunoby, locked in the Sleeper app, read their later games' scores), so a moved
 * score is not evidence of a reset. It is lost only when the starter stints show the player
 * left the lineup after the game it matches (the trip that drops a lock, D168); with no game
 * in his log matching the score yet, it applies only while the banked score still equals it.
 * The viewer's what-if assumptions still override it.
 */
import { KNOWN_LOCKS } from "./knownLocks.data.js";
import { leftLineupSince } from "./stints.js";

const EPS = 0.011;

/**
 * Index the entries: "league|season|week|roster|player" -> score, or OPEN for a slot the Sleeper app
 * showed NOT locked (D192: `open: true`, e.g. Nikola Jokic in week 7), which stops the copies from
 * reading a lock into it.
 */
export const OPEN = "open";
export function indexKnownLocks(entries = KNOWN_LOCKS) {
  const m = new Map();
  for (const e of entries) {
    if (!e || e.playerId == null) continue;
    const key = `${e.leagueId}|${e.season}|${e.week}|${e.rosterId}|${e.playerId}`;
    if (e.open === true) m.set(key, OPEN);
    else if (Number.isFinite(e.score)) m.set(key, e.score);
  }
  return m;
}

/** Whether the Sleeper app was seen showing this slot NOT locked this week (D192). */
export function reportedOpen({ leagueId, season, week, rosterId, playerId }, index = DEFAULT_INDEX) {
  if (!playerId || !index.size) return false;
  return index.get(`${leagueId}|${season}|${week}|${rosterId}|${playerId}`) === OPEN;
}

const DEFAULT_INDEX = indexKnownLocks();

/**
 * The reported lock for a slot, or null. ctx: { leagueId, season, week, rosterId, playerId,
 * banked (the feed's score), weekGames ([{ date, status, row }]), stints }. -> { score } when it
 * holds.
 */
export function reportedLock({ leagueId, season, week, rosterId, playerId, banked, weekGames = [], stints = null }, index = DEFAULT_INDEX) {
  if (!playerId || !index.size) return null;
  const score = index.get(`${leagueId}|${season}|${week}|${rosterId}|${playerId}`);
  if (score == null || score === OPEN) return null;
  const game = (weekGames || []).filter((g) => g.status === "complete" && g.row && g.row.sp > 0 && Math.abs(g.row.fp - score) < EPS).at(-1);
  if (!game) return banked != null && Math.abs(score - banked) < EPS ? { score } : null;
  if (leftLineupSince(stints, rosterId, playerId, game.date)) return null;
  return { score };
}

/**
 * The lock state for a slot given what was reported: the inferred state unchanged, or a
 * certain lock with reason "reported_locked" at the reported score (D189: whatever the feed
 * serves, unless he left the lineup after that game).
 */
export function withKnownLock(ls, ctx, index = DEFAULT_INDEX) {
  const hit = reportedLock(ctx, index);
  return hit ? { state: "locked", reason: "reported_locked", certain: true, score: hit.score } : ls;
}
