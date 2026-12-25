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
export const SERVED_BLOCK_H = 3;
const SERVED_GAP_MIN = 60;
const READ_EVERY_MIN = 10;

/**
 * snaps: [{ fetchedAt (ISO), payload: matchups[] }] in any order -> { updatedAt, rosters: {
 * [rosterId]: { [playerId]: [[fromIso, toIso|null], ...] } }, seen }, stints merged across stray
 * gaps. seen (D176): { [rosterId]: { [playerId]: { [score]: lastSeenIso } } }, every banked score
 * a copy showed for him while he started, with the last copy that showed it. served
 * (D265): { [rosterId]: { [playerId]: [[blockStartHour, { [score]: minutes }], ...] } }, how long each
 * score was served for him while he started, in blocks of SERVED_BLOCK_H hours (hours since the
 * epoch). Copies are written only when something changes, so a copy counts until the next one,
 * up to SERVED_GAP_MIN (a longer gap is the job not running).
 */
export function buildStints(snaps) {
  const list = (snaps || []).filter((s) => s?.fetchedAt && Array.isArray(s.payload)).sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt));
  const rosters = {};
  const seen = {};
  const served = {};
  if (!list.length) return { updatedAt: null, rosters, seen, served };
  const open = {}; // rosterId -> Map pid -> fromIso
  const raw = {}; // rosterId -> pid -> [[from, to]]
  for (const [at, s] of list.entries()) {
    const t = Date.parse(s.fetchedAt);
    const next = list[at + 1] ? (Date.parse(list[at + 1].fetchedAt) - t) / 60_000 : READ_EVERY_MIN;
    const minutes = Math.round(Math.min(Math.max(next, 1), SERVED_GAP_MIN));
    const block = Math.floor(t / 3_600_000 / SERVED_BLOCK_H) * SERVED_BLOCK_H;
    for (const m of s.payload) {
      const rid = m.roster_id;
      const now = new Set((m.starters || []).filter((p) => p && p !== "0"));
      (m.starters || []).forEach((pid, i) => {
        const v = m.starters_points?.[i];
        if (!pid || pid === "0" || typeof v !== "number" || !Number.isFinite(v)) return;
        ((seen[rid] ??= {})[pid] ??= {})[scoreKey(v)] = s.fetchedAt;
        const mine = ((served[rid] ??= {})[pid] ??= []);
        if (mine.at(-1)?.[0] !== block) mine.push([block, {}]);
        const tally = mine.at(-1)[1];
        tally[scoreKey(v)] = (tally[scoreKey(v)] ?? 0) + minutes;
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
  return { updatedAt: list.at(-1).fetchedAt, rosters, seen, served };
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
 * D189 narrows it to players whose stints show they left the lineup after the earlier game (the
 * Jabari case): week 7 showed the feed serving the latest score on stray reads for slots really
 * locked at the earlier one, with nothing in the copies to tell the two apart otherwise.
 *
 * banked: the slot's score; seen: stints.seen; stints: the week's stints; weekGames: [{ date, status, row }]; alsoSeen:
 * scores this request's reads showed for the slot. -> { banked, from } (from: the replaced
 * score, or null when nothing changed).
 */
export function latestSeenScore(banked, { seen, stints, rosterId, playerId, weekGames, alsoSeen = [] }) {
  const same = { banked, from: null };
  if (banked == null || !playerId) return same;
  const done = (weekGames || []).filter((g) => g.status === "complete" && g.row && g.row.sp > 0);
  const latest = done.at(-1);
  if (!latest) return same;
  const fp = latest.row.fp;
  const near = (a, b) => Math.abs(a - b) < 0.011;
  if (near(banked, fp)) return same;
  // only the stale-copy pattern: the banked score is an earlier game's
  const earlier = done.slice(0, -1).filter((g) => near(g.row.fp, banked));
  if (!earlier.length) return same;
  // D189: only after a bench trip. A player who stayed in the lineup can be locked at the earlier
  // score, and the feed shows the latest one on some reads anyway (Davion Mitchell, week 7: locked
  // at 22.5, the feed served his later 28 on 34 of 316 copies), so without a trip nothing changes.
  if (!leftLineupSince(stints, rosterId, playerId, earlier.at(-1).date)) return same;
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

/**
 * D189: true when the player's current stint in this roster's lineup began on a later Eastern date
 * than `gameDate`, i.e. he left the lineup after that game and came back (the trip that drops a
 * lock, D168). False without stints for him, or when the copy is behind the live lineup.
 */
export function leftLineupSince(stints, rosterId, playerId, gameDate) {
  const mine = stints?.rosters?.[rosterId]?.[playerId];
  if (!mine?.length || !gameDate) return false;
  const current = mine.at(-1);
  if (current[1] != null) return false;
  return easternDate(new Date(current[0])) > gameDate;
}

/**
 * When the feed has settled after the next game's tip (a game and Sleeper's catch-up: week 7 showed
 * finals as late as ~3.3 h after tip), how much settled time it takes to judge, and the share of it
 * the earlier score must still be served for to count as held (D265).
 */
export const HOLD_SETTLE_MS = 3 * 60 * 60_000;
export const HOLD_MIN_MINUTES = 60;
export const HOLD_MIN_SHARE = 0.3;

/**
 * The served tally for one slot. A file written before D265 has only `held`, the unbroken runs of one
 * score; a snapshot job started before the change keeps writing those for up to six hours, and so do
 * the weeks already filed, so runs are read as time served.
 */
function servedFor(stints, rosterId, playerId) {
  if (stints?.served) return stints.served[rosterId]?.[playerId] ?? [];
  const size = SERVED_BLOCK_H * 3_600_000;
  const blocks = new Map();
  for (const [from, to, score] of stints?.held?.[rosterId]?.[playerId] ?? []) {
    const end = Date.parse(to);
    for (let t = Date.parse(from); t < end; ) {
      const start = Math.floor(t / size) * size;
      const stop = Math.min(end, start + size);
      const tally = blocks.get(start / 3_600_000) ?? {};
      tally[scoreKey(score)] = (tally[scoreKey(score)] ?? 0) + (stop - t) / 60_000;
      blocks.set(start / 3_600_000, tally);
      t = stop;
    }
  }
  return [...blocks].sort((a, b) => a[0] - b[0]);
}

/**
 * A lock remembered from the live copies (D189, D192, D265). Sleeper's feed has no lock flag. When a
 * player's next game ends, an open slot moves to the new score on nearly every read; a locked one
 * goes on serving the locked score on a large share of reads and the new one on the rest, switching
 * from read to read. So the share of settled time tells them apart, not an unbroken run: D192 asked
 * for runs, and by week 9 the feed switched too often for one to form. It is an inference, right for
 * about 6 slots in 7 (D265), and the viewer's own mark or a reported lock overrides it. A bench trip
 * drops the lock (leftLineupSince).
 *
 * weekGames: [{ gameId, date, status, row }] date-sorted; tipOf(game) -> listed start (epoch ms)
 * or null; skip(i): games known not to be locked. -> { score, gameDate, share } for the earliest such game, or null.
 */
export function heldLock({ stints, rosterId, playerId, weekGames, tipOf, skip = () => false }) {
  const blocks = servedFor(stints, rosterId, playerId);
  if (!blocks.length || !playerId) return null;
  const games = weekGames || [];
  const near = (a, b) => Math.abs(a - b) < 0.011;
  for (let i = 0; i + 1 < games.length; i++) {
    const g = games[i];
    if (g.status !== "complete" || !g.row || !(g.row.sp > 0) || skip(i)) continue;
    const next = games[i + 1];
    const tip = tipOf(next);
    if (tip == null || next.status !== "complete") continue;
    // a later game that scored the same leaves nothing to tell
    if (next.row && near(next.row.sp > 0 ? next.row.fp : 0, g.row.fp)) continue;
    // judged on this game's successor alone: once the game after that tips, a third score mixes in
    const after = games[i + 2] ? tipOf(games[i + 2]) : null;
    let held = 0;
    let total = 0;
    for (const [hour, tally] of blocks) {
      const at = hour * 3_600_000;
      if (at < tip + HOLD_SETTLE_MS || (after != null && at + SERVED_BLOCK_H * 3_600_000 > after)) continue;
      for (const [score, minutes] of Object.entries(tally)) {
        total += minutes;
        if (near(Number(score), g.row.fp)) held += minutes;
      }
    }
    if (total < HOLD_MIN_MINUTES || held / total < HOLD_MIN_SHARE || leftLineupSince(stints, rosterId, playerId, g.date)) continue;
    return { score: Math.round(g.row.fp * 100) / 100, gameDate: g.date, share: held / total };
  }
  return null;
}

/**
 * The score the feed has settled on for a slot no copy proves locked (D265), or null when too little
 * settled time has passed to say. Every open slot shows his latest game's score, so that score counts
 * once it has been served at all; when it never was (he came in after the game), the one served
 * longest does. The reads of one request cannot settle it: they split close to evenly.
 */
export function settledScore({ stints, rosterId, playerId, weekGames, tipOf }) {
  const blocks = servedFor(stints, rosterId, playerId);
  const latest = (weekGames || []).filter((g) => g.status === "complete").at(-1);
  if (!blocks.length || !latest || (weekGames || []).some((g) => g.status === "in_game")) return null;
  const tip = tipOf(latest);
  if (tip == null) return null;
  const tally = {};
  let total = 0;
  for (const [hour, t] of blocks) {
    if (hour * 3_600_000 < tip + HOLD_SETTLE_MS) continue;
    for (const [score, minutes] of Object.entries(t)) {
      tally[score] = (tally[score] ?? 0) + minutes;
      total += minutes;
    }
  }
  if (total < HOLD_MIN_MINUTES) return null;
  const fp = latest.row?.sp > 0 ? scoreKey(latest.row.fp) : null;
  if (fp != null && tally[fp]) return Number(fp);
  return Number(Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0]);
}
