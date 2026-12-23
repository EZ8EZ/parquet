/**
 * LAST WEEK, CALL BY CALL (D147). For each of my starting slots in a finished week: what the
 * model's lock rule would have banked, what was banked, and the first deadline where the two
 * parted ways (the score on the table, what holding was worth, and who did what).
 *
 * The rule is replayed without hindsight: before each game the player's model is the one as of
 * that game's date (playerModel on his log up to then), the hold value is r_k for the k games
 * left, and whether he plays that night is taken as known (the injury report at the deadline,
 * policy.js's contract). It is the per-player rule, not the in-app lean, which also weighs the
 * whole lineup and the opponent, and nothing recorded the in-app calls at the time. Sleeper keeps
 * only the final lineup, so a slot is read as its final starter's for the whole week.
 */
import { holdValue, perPlayerRuleLocks } from "./model.js";

const EPS = 0.011;
const r1 = (x) => Math.round(x * 10) / 10;

/**
 * matchup: my matchup row for the week (starters, starters_points); labels: slot labels;
 * logs: Map pid -> normalized log; season, week; modelAt(pid, date) -> model | null;
 * nameOf(pid); lockedScore(pid) -> the score a lock was recorded at this week (knownLocks.js: the
 * hand-recorded file and the locks viewers marked, D195), or null. Sleeper's copy of a lock-in week
 * serves a slot's latest game, not the score locked (D189), so a recorded lock that matches one of
 * the player's games this week is what was banked. Returns null without a usable week, else
 * { week, banked, modelBanked, diff, unread (starters with no game log), slots: [{ label, playerId, name, banked, modelBanked, diff,
 *   games: [{ date, fp|null }], split: { date, x, k, hold, model: "lock"|"hold", you } | null }] }.
 */
export function weekReview({ matchup, labels, logs, season, week, modelAt, nameOf = (p) => p, lockedScore = () => null }) {
  if (!matchup?.starters?.length) return null;
  const slots = [];
  let missing = 0;
  let unread = 0;
  matchup.starters.forEach((pid, i) => {
    if (!pid || pid === "0") return;
    const log = logs.get(pid);
    if (!log) unread += 1;
    const games = (log || []).filter((g) => g.season === season && g.week === week && g.complete).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    // no log (he has left the roster since) or no game played: nothing to replay
    if (!games.some((g) => g.sp > 0)) {
      missing += 1;
      return;
    }
    const fed = matchup.starters_points?.[i] ?? 0;
    const rec = lockedScore(pid);
    const banked = Number.isFinite(rec) && games.some((g) => g.sp > 0 && Math.abs(g.fp - rec) < EPS) ? rec : fed;
    let bankedIdx = games.findIndex((g) => g.sp > 0 && Math.abs(g.fp - banked) < EPS);
    if (bankedIdx < 0 && banked === 0) bankedIdx = games.length - 1;
    // the rule, game by game: at the deadline before game idx, lock x iff x >= r_k
    let x = null;
    let modelBanked = null;
    let split = null;
    for (let idx = 0; idx < games.length; idx++) {
      if (x !== null) {
        const k = games.length - idx;
        const plays = games[idx].sp > 0;
        const m = modelAt(pid, games[idx].date);
        const lock = m ? perPlayerRuleLocks(m, x, k, plays) : null;
        const youLocked = bankedIdx === idx - 1;
        if (lock != null && split == null && lock !== youLocked) {
          split = { date: games[idx - 1].date, x: r1(x), k, hold: r1(holdValue(m, k, plays)), model: lock ? "lock" : "hold", you: youLocked ? "lock" : "hold" };
        }
        if (lock) {
          modelBanked = x;
          break;
        }
      }
      x = games[idx].sp > 0 ? games[idx].fp : x === null ? null : 0;
    }
    if (modelBanked == null) modelBanked = x ?? 0;
    slots.push({
      label: labels[i] ?? `Slot ${i + 1}`,
      playerId: pid,
      name: nameOf(pid) ?? pid,
      banked: r1(banked),
      modelBanked: r1(modelBanked),
      diff: r1(modelBanked - banked),
      games: games.map((g) => ({ date: g.date, fp: g.sp > 0 ? r1(g.fp) : null })),
      split,
    });
  });
  if (!slots.length) return null;
  const sum = (k) => r1(slots.reduce((t, s) => t + s[k], 0));
  return { week, banked: sum("banked"), modelBanked: sum("modelBanked"), diff: sum("diff"), missing, unread, slots };
}

/**
 * D261: a week against its official total. The slots' banked scores are Sleeper's copy, which serves
 * a slot's latest game rather than the one locked; the official total is exact, and so is the rule's
 * replay when every starter's log was read. So the week's figure is the official total minus the
 * rule, whatever the slots say. Unchanged without an official total or with a log missing.
 */
export function exactWeek(review, official) {
  if (!review || review.unread || !Number.isFinite(official)) return review;
  return { ...review, banked: r1(official), diff: r1(review.modelBanked - official), exact: true };
}

const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const signed = (x) => `${x < 0 ? "\u2212" : "+"}${f1(Math.abs(x))}`;

/**
 * The History tab's card (D261): the result and the rule's difference. The slots are the Film Room's
 * job, where only the scores the official total proves are named.
 */
export function reviewView(review) {
  if (!review?.slots?.length) return null;
  const { myTotal, theirTotal, diff } = review;
  const hasScore = Number.isFinite(myTotal) && Number.isFinite(theirTotal);
  return {
    week: review.week,
    result: hasScore ? `${myTotal > theirTotal ? "Won" : myTotal < theirTotal ? "Lost" : "Tied"} ${f1(myTotal)} to ${f1(theirTotal)}` : null,
    headline:
      Math.abs(diff) < 0.05
        ? "You and the model's rule banked the same."
        : diff > 0
          ? `The model's rule would have banked ${signed(diff)} more.`
          : `Your calls banked ${signed(-diff)} more than the model's rule.`,
    // other things equal (the opponent's score as it was), the rule's lineup would have won
    flips: hasScore && review.exact === true && myTotal <= theirTotal && myTotal + diff > theirTotal,
    exact: review.exact === true,
  };
}
