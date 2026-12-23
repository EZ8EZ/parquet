/**
 * D256: "has anything changed?", small enough to ask often. One answer for the whole league, kept at
 * the CDN, so fourteen open phones cost the server one small read a minute instead of a board each.
 * The phone compares what its own board depends on and rebuilds only when that moved.
 *
 * Sleeper serves several copies of the live matchups (steady.js), so these are change signals only:
 * no score here is ever shown or banked.
 */
import { easternDate } from "./calendar.js";

/** How often an open board asks for the pulse: while something is moving, and otherwise. */
export const CHECK_MS = 60_000;
export const QUIET_CHECK_MS = 5 * 60_000;
/** A game starting or ending, or a lineup change, rebuilds at the next check, but no sooner than this. */
export const UPDATING_REFRESH_MS = 60_000;
/** Points that only tick up during a game rebuild the board this often. */
export const LIVE_REFRESH_MS = 4 * 60_000;
/** Rebuild anyway after this long with no signal: a box score can land without moving the matchup. */
export const UPDATING_ANYWAY_MS = 2 * 60_000;
export const LIVE_ANYWAY_MS = 10 * 60_000;

const dayBefore = (date) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** -> { week, games: { BOS: "2026-12-23:in_game" }, rosters: { 6: { l: lineup, p: points } } } */
export function pulseOf({ week, matchups, schedule, now = new Date() }) {
  const today = easternDate(now);
  const yesterday = dayBefore(today);
  const games = {};
  for (const date of [yesterday, today]) {
    for (const g of schedule || []) {
      if (g.date !== date) continue;
      for (const t of [g.home?.team, g.away?.team]) if (t) games[t] = [games[t], `${date}:${g.status}`].filter(Boolean).join("|");
    }
  }
  const rosters = {};
  for (const m of matchups || []) rosters[m.roster_id] = { l: (m.starters || []).join(","), p: (m.starters_points || []).join(",") };
  return { week, games, rosters };
}

/** What one board depends on: its two rosters and their players' teams. */
export function watchOf(desk) {
  if (desk?.status !== "in_season") return null;
  const teams = [...(desk.cards || []), ...(desk.opponent?.slots || [])].map((c) => c?.team).filter(Boolean);
  return { rosters: [desk.rosterId, desk.opponent?.rosterId].filter((r) => r != null), teams: [...new Set(teams)].sort() };
}

/** The part of a pulse one board cares about, as two comparable strings; null without a usable pulse. */
export function pulseKey(pulse, watch) {
  if (!pulse?.rosters || !watch) return null;
  const rows = watch.rosters.map((r) => pulse.rosters[r]);
  return {
    state: JSON.stringify([pulse.week, watch.teams.map((t) => pulse.games?.[t] ?? null), rows.map((r) => r?.l ?? null)]),
    points: JSON.stringify(rows.map((r) => r?.p ?? null)),
  };
}

/** Whether an open board should be rebuilt now. `age` is ms since it was last built or asked for. */
export function refreshDue({ seen, next, age, live = false, updating = false }) {
  const longest = updating ? UPDATING_ANYWAY_MS : live ? LIVE_ANYWAY_MS : Infinity;
  if (age >= longest) return true;
  // no answer: fall back to the clock, and only while something is moving
  if (!next) return (live || updating) && age >= LIVE_REFRESH_MS;
  if (!seen) return false;
  if (next.state !== seen.state) return age >= UPDATING_REFRESH_MS;
  if (next.points !== seen.points) return age >= (updating ? UPDATING_REFRESH_MS : LIVE_REFRESH_MS);
  return false;
}
