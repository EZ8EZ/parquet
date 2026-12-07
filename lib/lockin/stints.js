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
 * a copy showed for him while he started, with the last copy that showed it. held (D189): {
 * [rosterId]: { [playerId]: [[fromIso, toIso, score], ...] } }, runs of consecutive copies that
 * listed him with the same score (any copy with another score, or without him, ends a run; copies
 * are written only on change, so a long quiet gap inside a run means the score held). fromIso and
 * toIso are its first and last copies; runs shorter than MIN_STINT_MS are dropped.
 */
export function buildStints(snaps) {
  const list = (snaps || []).filter((s) => s?.fetchedAt && Array.isArray(s.payload)).sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt));
  const rosters = {};
  const seen = {};
  const held = {};
  if (!list.length) return { updatedAt: null, rosters, seen, held };
  const spans = {}; // rosterId -> pid -> [[from, to, score, lastCopy]]
  let prevSeen = new Map(); // "rid|pid" -> the copy before this one that listed him, if it was the previous copy
  const open = {}; // rosterId -> Map pid -> fromIso
  const raw = {}; // rosterId -> pid -> [[from, to]]
  for (const s of list) {
    const nowSeen = new Map();
    for (const m of s.payload) {
      const rid = m.roster_id;
      const now = new Set((m.starters || []).filter((p) => p && p !== "0"));
      (m.starters || []).forEach((pid, i) => {
        const v = m.starters_points?.[i];
        if (!pid || pid === "0" || typeof v !== "number" || !Number.isFinite(v)) return;
        ((seen[rid] ??= {})[pid] ??= {})[scoreKey(v)] = s.fetchedAt;
        const mine = ((spans[rid] ??= {})[pid] ??= []);
        const k = Math.round(v * 100) / 100;
        const last = mine.at(-1);
        // a run continues only through consecutive copies that list him; any other score ends it
        if (last && last[2] === k && last[3] === prevSeen.get(`${rid}|${pid}`)) {
          last[1] = s.fetchedAt;
          last[3] = s.fetchedAt;
        } else mine.push([s.fetchedAt, s.fetchedAt, k, s.fetchedAt]);
        nowSeen.set(`${rid}|${pid}`, s.fetchedAt);
      });
      const o = (open[rid] ??= new Map());
      const r = (raw[rid] ??= {});
      for (const [pid, from] of o) if (!now.has(pid)) { (r[pid] ??= []).push([from, s.fetchedAt]); o.delete(pid); }
      for (const pid of now) if (!o.has(pid)) o.set(pid, s.fetchedAt);
    }
    prevSeen = nowSeen;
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
  for (const [rid, byPid] of Object.entries(spans)) {
    for (const [pid, list2] of Object.entries(byPid)) {
      const long = list2.filter(([f, t]) => Date.parse(t) - Date.parse(f) >= MIN_STINT_MS).map(([f, t, k]) => [f, t, k]);
      if (long.length) (held[rid] ??= {})[pid] = long;
    }
  }
  return { updatedAt: list.at(-1).fetchedAt, rosters, seen, held };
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
 * D192: when the feed has settled after the next game's tip (a game and Sleeper's catch-up: week 7
 * showed finals as late as ~3.3 h after tip), and how long the earlier score must then still be
 * served, on more of the settled time than any other score, to count as held.
 */
export const HOLD_SETTLE_MS = 3 * 60 * 60_000;
export const HOLD_MIN_MS = 2 * 60 * 60_000;

/**
 * D189, tightened by D192: a lock remembered from the live copies. Sleeper's feed shows no lock flag,
 * and after the next tip it moves a locked slot to the later game exactly as it moves an open one
 * on most reads (week 7: Vassell, Camara, Anunoby and Mikal Bridges, all locked per the Sleeper app,
 * read their later games), so the copies prove a lock only when they show the opposite: once the
 * feed has settled (HOLD_SETTLE_MS past the next tip), the earlier game's score is still served on
 * most of the time (its runs outlast every other score's) and for at least HOLD_MIN_MS. Davion
 * Mitchell passes (22.5 served for days after his 3 Dec tip; stray reads of 28). D189 asked only
 * that a run reach 30 minutes past the tip, and Nikola Jokic broke it: his 38.0 lingered until about
 * an hour after his next game ended, as locked Bridges's 22.0 did, but the Sleeper app showed Jokic
 * NOT locked. A lock stands whatever later reads serve, unless he left the lineup after that game
 * (leftLineupSince: the trip drops the lock).
 *
 * weekGames: [{ gameId, date, status, row }] date-sorted; tipOf(game) -> listed start (epoch ms)
 * or null; now (ms) caps a run still open. -> { score, gameDate } for the earliest such game, or null.
 */
export function heldLock({ stints, rosterId, playerId, weekGames, tipOf }) {
  const runs = stints?.held?.[rosterId]?.[playerId];
  if (!runs?.length || !playerId) return null;
  const games = weekGames || [];
  const near = (a, b) => Math.abs(a - b) < 0.011;
  for (let i = 0; i + 1 < games.length; i++) {
    const g = games[i];
    if (g.status !== "complete" || !g.row || !(g.row.sp > 0)) continue;
    const next = games[i + 1];
    const tip = tipOf(next);
    if (tip == null) continue;
    const start = tipOf(g);
    // a later game that scored the same leaves nothing to tell
    if (next.status === "complete" && next.row && near(next.row.sp > 0 ? next.row.fp : 0, g.row.fp)) continue;
    // the settled time each score was served: run overlap with [tip + HOLD_SETTLE_MS, ...)
    const settle = tip + HOLD_SETTLE_MS;
    let held = 0;
    let other = 0;
    for (const [from, to, score] of runs) {
      if (start != null && Date.parse(from) <= start && near(score, g.row.fp)) continue;
      const ms = Math.max(0, Date.parse(to) - Math.max(Date.parse(from), settle));
      if (near(score, g.row.fp)) held += ms;
      else other += ms;
    }
    if (held < HOLD_MIN_MS || held <= other || leftLineupSince(stints, rosterId, playerId, g.date)) continue;
    return { score: Math.round(g.row.fp * 100) / 100, gameDate: g.date };
  }
  return null;
}
