/**
 * One slot's banked score and lock state (D189), the same for the viewer's own slots (index.js) and
 * the opponent's (team.js). In order:
 *  1. a lock reported from the Sleeper app (knownLocks.js) holds unless he left the lineup since;
 *     a slot seen NOT locked (D192) takes no lock on a game whose window had closed by then (D277);
 *  2. a lock the live copies show, by still serving the earlier score on a large share of reads
 *     after his next game (stints.js heldLock), holds whatever later reads serve;
 *  3. otherwise the score the copies settled on (settledScore), else the feed's voted one, swapped for his latest game's only after a bench trip
 *     (latestSeenScore), read by inferLockState and the bench-return rule.
 * Sleeper's feed resets a locked slot at the player's next tip just as it resets an open one, so
 * a lock after that point is known only from 1, 2 or the viewer's own mark (assume.js).
 */
import { inferLockState } from "./lockState.js";
import { openSeenAt, reportedLock, ruledOut } from "./knownLocks.js";
import { heldLock, latestSeenScore, seenNow, settledScore, withBenchReturn } from "./stints.js";

/**
 * L: loader output (stints, disputedSlots, season, resolved.week); sp: the feed's score for the
 * slot; weekGames: [{ gameId, date, status, row }]; tipOf(game) -> listed start ms or null;
 * knownIndex: reported locks (tests; else L.knownIndex, else the recorded file). -> { banked, ls }.
 */
export function slotLockState({ L, sp, slotIndex, rosterId, leagueId, playerId, weekGames, tipOf = () => null, knownIndex = undefined }) {
  if (!playerId) return { banked: null, ls: { state: null, reason: "empty_slot", certain: false, score: null } };
  const games = weekGames || [];
  const feed = sp ?? 0;
  const stints = L?.stints ?? null;
  // D195: the loader's index (recorded file + shared reports) unless a test passes its own
  knownIndex = knownIndex ?? L?.knownIndex;
  const rep = reportedLock({ leagueId, season: L?.season, week: L?.resolved?.week, rosterId, playerId, banked: feed, weekGames: games, stints }, knownIndex);
  if (rep) return { banked: rep.score, ls: { state: "locked", reason: "reported_locked", certain: true, score: rep.score } };
  // D192, D277: a slot seen NOT locked takes no lock, from the copies or the scores, on a game settled by then
  const openAt = openSeenAt({ leagueId, season: L?.season, week: L?.resolved?.week, rosterId, playerId }, knownIndex);
  const held = heldLock({ stints, rosterId, playerId, weekGames: games, tipOf, skip: (i) => ruledOut(openAt, games, i, tipOf) });
  if (held) return { banked: held.score, ls: { state: "locked", reason: "held_through_next_tip", certain: false, score: held.score } };
  const settled = settledScore({ stints, rosterId, playerId, weekGames: games, tipOf });
  const banked = latestSeenScore(settled ?? feed, { seen: stints?.seen, stints, rosterId, playerId, weekGames: games, alsoSeen: seenNow(L?.disputedSlots, rosterId, slotIndex) }).banked;
  let ls = inferLockState(banked, games.map((g) => ({ status: g.status, row: g.row })));
  const from = games.findIndex((g) => g.status === "complete" && g.row?.sp > 0 && Math.abs(g.row.fp - banked) < 0.011);
  if (ls.state === "locked" && ruledOut(openAt, games, from, tipOf)) ls = { state: null, reason: "reported_open", certain: false, score: banked };
  // D168: a lock read from the scores does not survive a trip to the bench (Sleeper keeps the score, drops the lock)
  ls = withBenchReturn(ls, { stints, rosterId, playerId, banked, weekGames: games });
  return { banked, ls };
}
