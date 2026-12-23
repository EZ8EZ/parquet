/**
 * Shared lock reports (D195), the pure half: which slot a report names and whether it may be
 * stored. A viewer who says a slot is locked in Sleeper (`said`, not a what-if) is saying
 * what the Sleeper app shows, so that mark is shared with every viewer (lib/lockin/sharedLocks.js
 * stores it; knownLocks.js reads it as a certain lock). Choosing anything else for that slot
 * clears a shared report. Typed-score locks stay private what-ifs.
 */
import { slotStateKey } from "./view.js";

export const SHARE_STATES = Object.freeze(["locked", "clear"]);

/** The lock report a mark makes, or { error }. desk: the board without assumptions. */
export function resolveReport(desk, { side, slot, state }) {
  if (!desk || desk.status !== "in_season") return { error: "not_in_season" };
  if (side !== "mine" && side !== "theirs") return { error: "bad_side" };
  if (!SHARE_STATES.includes(state)) return { error: "bad_state" };
  const slots = side === "mine" ? desk.slots || [] : desk.opponent?.slots || [];
  const rosterId = side === "mine" ? desk.rosterId : desk.opponent?.rosterId;
  const s = slots.find((x) => x.index === Number(slot));
  if (!s || !s.playerId || !Number.isInteger(Number(rosterId))) return { error: "no_player" };
  const key = { leagueId: String(desk.leagueId), season: String(desk.season), week: Number(desk.week), rosterId: Number(rosterId), playerId: String(s.playerId) };
  if (desk.leagueId == null || desk.season == null || !Number.isInteger(key.week) || key.week < 1) return { error: "no_week" };
  if (state === "clear") return { key, state };
  // as validAssume: nobody can have locked a score still moving, or a slot showing 0
  if (slotStateKey(s) === "live") return { error: "live" };
  if (!(typeof s.banked === "number" && s.banked > 0)) return { error: "no_score" };
  return { key, state, score: Math.round(s.banked * 10) / 10 };
}

/**
 * What a mark change shares: "locked" for a lock the viewer says is real (`said`), "clear" when such a
 * mark, or a report already on the board (`reported`), is taken back, else null. What-ifs share
 * nothing, so none can write or erase another manager's report (D260).
 */
export function shareFor(prev, next, reported = false) {
  if (next?.said) return "locked";
  return prev?.said || reported ? "clear" : null;
}

/** Rows as knownLocks entries. */
export function rowsToEntries(rows) {
  return (rows || []).filter((r) => r && Number.isFinite(r.score)).map((r) => ({ leagueId: r.leagueId, season: r.season, week: r.week, rosterId: r.rosterId, playerId: r.playerId, score: r.score, source: "shared" }));
}
