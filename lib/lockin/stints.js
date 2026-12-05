/**
 * Starter stints and the bench-return rule (D168).
 *
 * Sleeper drops a lock when the player leaves the starting lineup but keeps his banked score:
 * Jabari Smith Jr. scored 26 on 30 Nov and 14 on 1 Dec, his slot held 26 (read as a certain
 * lock), he was benched 2-4 Dec and put back, and the Sleeper app then showed 26 with no lock
 * (owner, 5 Dec 2026). The API shows neither the lock nor the lineup history, so the lineup
 * snapshot job (scripts/snapshot-lineups.js) keeps each week's starter stints
 * (snapshots/lineups/<season>/week-NN/stints.json), and a slot whose occupant's current stint
 * began after the game his banked score matches is read as unknown, not locked.
 *
 * Pure. Snapshots are written only when the payload changes, so a lineup holds from one file
 * to the next. A gap or a stint shorter than MIN_STINT_MS is a stray read (Sleeper serves stale
 * copies, D168) and is ignored.
 */
import { easternDate } from "./calendar.js";

export const MIN_STINT_MS = 25 * 60_000;

/**
 * snaps: [{ fetchedAt (ISO), payload: matchups[] }] in any order -> { updatedAt, rosters: {
 * [rosterId]: { [playerId]: [[fromIso, toIso|null], ...] } } }, stints merged across stray gaps.
 */
export function buildStints(snaps) {
  const list = (snaps || []).filter((s) => s?.fetchedAt && Array.isArray(s.payload)).sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt));
  const rosters = {};
  if (!list.length) return { updatedAt: null, rosters };
  const open = {}; // rosterId -> Map pid -> fromIso
  const raw = {}; // rosterId -> pid -> [[from, to]]
  for (const s of list) {
    for (const m of s.payload) {
      const rid = m.roster_id;
      const now = new Set((m.starters || []).filter((p) => p && p !== "0"));
      const o = (open[rid] ??= new Map());
      const r = (raw[rid] ??= {});
      for (const [pid, from] of o) if (!now.has(pid)) { (r[pid] ??= []).push([from, s.fetchedAt]); o.delete(pid); }
      for (const pid of now) if (!o.has(pid)) o.set(pid, s.fetchedAt);
    }
  }
  for (const [rid, o] of Object.entries(open)) for (const [pid, from] of o) ((raw[rid] ??= {})[pid] ??= []).push([from, null]);
  const ms = (iso) => (iso == null ? Infinity : Date.parse(iso));
  for (const [rid, byPid] of Object.entries(raw)) {
    rosters[rid] = {};
    for (const [pid, stints] of Object.entries(byPid)) {
      // drop stray stints (a stale read that listed him briefly), then close stray gaps
      const real = stints.filter(([f, t]) => ms(t) - ms(f) >= MIN_STINT_MS);
      const merged = [];
      for (const st of real) {
        const last = merged.at(-1);
        if (last && last[1] != null && ms(st[0]) - ms(last[1]) < MIN_STINT_MS) last[1] = st[1];
        else merged.push([...st]);
      }
      if (merged.length) rosters[rid][pid] = merged;
    }
  }
  return { updatedAt: list.at(-1).fetchedAt, rosters };
}

/**
 * The date (YYYY-MM-DD, Eastern) of the latest finished game this week whose score equals the
 * banked score, or null. weekGames: [{ date, status, row }] as inferLockState takes them.
 */
export function matchingGameDate(banked, weekGames) {
  if (banked == null) return null;
  const hits = (weekGames || []).filter((g) => g.status === "complete" && g.row && g.row.sp > 0 && Math.abs(g.row.fp - banked) < 0.011);
  return hits.length ? hits.at(-1).date ?? null : null;
}

/**
 * A certain inferred lock, read again against the starter stints: when the player's current
 * stint in this roster's lineup began on a later (Eastern) date than the game his banked score
 * matches, he left the lineup after that game and the lock went with it. The score shown stays
 * until his next game replaces it, but it cannot be locked again (D173): state "reset", reason
 * "returned_from_bench", score the banked one, so the slot is planned as open for his next game
 * and the score counts only if he has none left. Anything else, and every other state, unchanged.
 * Without stints for the roster (no snapshot yet, the job behind) nothing changes.
 */
export function withBenchReturn(ls, { stints, rosterId, playerId, banked, weekGames }) {
  if (!ls || ls.state !== "locked" || ls.reason !== "banked_matches_earlier_game") return ls;
  const mine = stints?.rosters?.[rosterId]?.[playerId];
  if (!mine?.length) return ls;
  const current = mine.at(-1);
  if (current[1] != null) return ls; // the copy is behind the live lineup: no claim
  const gameDate = matchingGameDate(banked, weekGames);
  if (!gameDate) return ls;
  if (easternDate(new Date(current[0])) <= gameDate) return ls;
  return { state: "reset", reason: "returned_from_bench", certain: false, score: banked };
}
