/**
 * Starter stints and the bench-return rule (D168).
 *
 * A score from a game played before the player's current stint in the lineup cannot be locked:
 * leaving the lineup drops any lock and makes the score lock-ineligible until his next game
 * replaces it. Jabari Smith Jr. scored 26 on 30 Nov and 14 on 1 Dec, was benched 2-4 Dec and put
 * back; the Sleeper app showed 14 with no lock offered ("lock in ineligible", owner, 6 Dec 2026)
 * while the public feed served 26 on most reads (a stale copy). The API shows neither the lock
 * nor the lineup history, so the lineup snapshot job (scripts/snapshot-lineups.js) keeps each
 * week's starter stints (snapshots/lineups/<season>/week-NN/stints.json), and a slot whose
 * occupant's current stint began after the game his banked score matches is read as not lockable
 * (D173, widened in D174 to scores that match his latest game too).
 *
 * Pure. Snapshots are written only when the payload changes, so a lineup holds from one file
 * to the next. A gap or a stint shorter than MIN_STINT_MS is a stray read (Sleeper serves stale
 * copies, D168) and is ignored.
 */
import { easternDate } from "./calendar.js";

export const MIN_STINT_MS = 25 * 60_000;

/**
 * snaps: [{ fetchedAt (ISO), payload: matchups[] }] in any order -> { updatedAt, rosters: {
 * [rosterId]: { [playerId]: [[fromIso, toIso|null], ...] } }, seen }, stints merged across stray
 * gaps. seen (D176): { [rosterId]: { [playerId]: { [score]: lastSeenIso } } }, every banked score
 * a copy showed for him while he started, with the last copy that showed it.
 */
export function buildStints(snaps) {
  const list = (snaps || []).filter((s) => s?.fetchedAt && Array.isArray(s.payload)).sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt));
  const rosters = {};
  const seen = {};
  if (!list.length) return { updatedAt: null, rosters, seen };
  const open = {}; // rosterId -> Map pid -> fromIso
  const raw = {}; // rosterId -> pid -> [[from, to]]
  for (const s of list) {
    for (const m of s.payload) {
      const rid = m.roster_id;
      const now = new Set((m.starters || []).filter((p) => p && p !== "0"));
      (m.starters || []).forEach((pid, i) => {
        const v = m.starters_points?.[i];
        if (!pid || pid === "0" || typeof v !== "number" || !Number.isFinite(v)) return;
        ((seen[rid] ??= {})[pid] ??= {})[scoreKey(v)] = s.fetchedAt;
      });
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
  return { updatedAt: list.at(-1).fetchedAt, rosters, seen };
}

const scoreKey = (v) => String(Math.round(v * 100) / 100);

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
 * D176: Sleeper's public feed serves stale copies of a live week, and a slot can flip between his
 * latest game's score and an earlier one (Jabari Smith Jr., week 7: 26 on most reads, 14 on a few,
 * while the Sleeper app showed 14). A majority of reads cannot tell a real lock at the earlier
 * score from a stale copy, so the owner's rule (6 Dec 2026): when the banked score matches an
 * earlier game this week but a copy has shown his latest finished game's score for this slot on
 * or after that game's date (the snapshot job's `seen`, or this request's own reads), the latest
 * game's score is the one that counts. A slot really locked at the earlier score then reads as
 * open; the viewer's own lock mark (D141, D177) overrides it.
 *
 * banked: the slot's score; seen: stints.seen; weekGames: [{ date, status, row }]; alsoSeen:
 * scores this request's reads showed for the slot. -> { banked, from } (from: the replaced
 * score, or null when nothing changed).
 */
export function latestSeenScore(banked, { seen, rosterId, playerId, weekGames, alsoSeen = [] }) {
  const same = { banked, from: null };
  if (banked == null || !playerId) return same;
  const done = (weekGames || []).filter((g) => g.status === "complete" && g.row && g.row.sp > 0);
  const latest = done.at(-1);
  if (!latest) return same;
  const fp = latest.row.fp;
  const near = (a, b) => Math.abs(a - b) < 0.011;
  if (near(banked, fp)) return same;
  // only the stale-copy pattern: the banked score is an earlier game's
  if (!done.slice(0, -1).some((g) => near(g.row.fp, banked))) return same;
  const shownNow = (alsoSeen || []).some((v) => typeof v === "number" && near(v, fp));
  const byScore = seen?.[rosterId]?.[playerId] ?? {};
  const shownSince = Object.entries(byScore).some(([v, at]) => near(Number(v), fp) && latest.date && easternDate(new Date(at)) >= latest.date);
  return shownNow || shownSince ? { banked: Math.round(fp * 100) / 100, from: banked } : same;
}

/** The scores this request's reads showed for one slot (steadyMatchups' disputed list). */
export function seenNow(disputed, rosterId, slot) {
  const d = (disputed || []).find((x) => x.rosterId === rosterId && x.slot === slot);
  return d ? Object.keys(d.values).map(Number).filter(Number.isFinite) : [];
}

/**
 * An inferred lock or open score, read again against the starter stints: when the player's
 * current stint in this roster's lineup began on a later (Eastern) date than the game his banked
 * score matches, he left the lineup after that game and the score is lock-ineligible. It stays
 * until his next game replaces it, but it cannot be locked (D173): state "reset", reason
 * "returned_from_bench", score the banked one, so the slot is planned as open for his next game
 * and the score counts only if he has none left. Anything else, and every other state, unchanged.
 * Without stints for the roster (no snapshot yet, the job behind) nothing changes.
 */
export function withBenchReturn(ls, { stints, rosterId, playerId, banked, weekGames }) {
  const inferred = (ls?.state === "locked" && ls.reason === "banked_matches_earlier_game") || (ls?.state === "unknown_until_next_tip" && ls.reason === "banked_equals_latest_game");
  if (!inferred) return ls;
  const mine = stints?.rosters?.[rosterId]?.[playerId];
  if (!mine?.length) return ls;
  const current = mine.at(-1);
  if (current[1] != null) return ls; // the copy is behind the live lineup: no claim
  const gameDate = matchingGameDate(banked, weekGames);
  if (!gameDate) return ls;
  if (easternDate(new Date(current[0])) <= gameDate) return ls;
  return { state: "reset", reason: "returned_from_bench", certain: false, score: banked };
}
