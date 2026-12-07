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
import { dayLabel } from "./calendar.js";

const EPS = 0.011;
const r1 = (x) => Math.round(x * 10) / 10;

/**
 * matchup: my matchup row for the week (starters, starters_points); labels: slot labels;
 * logs: Map pid -> normalized log; season, week; modelAt(pid, date) -> model | null;
 * nameOf(pid); lockedScore(pid) -> the score a lock was recorded at this week (knownLocks.js: the
 * hand-recorded file and the locks viewers marked, D195), or null. Sleeper's copy of a lock-in week
 * serves a slot's latest game, not the score locked (D189), so a recorded lock that matches one of
 * the player's games this week is what was banked. Returns null without a usable week, else
 * { week, banked, modelBanked, diff, slots: [{ label, playerId, name, banked, modelBanked, diff,
 *   games: [{ date, fp|null }], split: { date, x, k, hold, model: "lock"|"hold", you } | null }] }.
 */
export function weekReview({ matchup, labels, logs, season, week, modelAt, nameOf = (p) => p, lockedScore = () => null }) {
  if (!matchup?.starters?.length) return null;
  const slots = [];
  let missing = 0;
  matchup.starters.forEach((pid, i) => {
    if (!pid || pid === "0") return;
    const log = logs.get(pid);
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
  return { week, banked: sum("banked"), modelBanked: sum("modelBanked"), diff: sum("diff"), missing, slots };
}

const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const signed = (x) => `${x < 0 ? "\u2212" : "+"}${f1(Math.abs(x))}`;

/**
 * The History tab's card: the result, the rule's difference, one line per call where the rule
 * and the manager parted (biggest swing first), and the slots where they agreed.
 */
export function reviewView(review) {
  if (!review?.slots?.length) return null;
  const { myTotal, theirTotal, diff } = review;
  const hasScore = Number.isFinite(myTotal) && Number.isFinite(theirTotal);
  // D209: what the slots shown add up to (recorded and proved locks included); the live copy's total
  // when a slot is left out
  const slotsTotal = !review.missing && Number.isFinite(review.banked) ? review.banked : review.liveTotals?.mine;
  const gap = review.official && Number.isFinite(slotsTotal) && Math.abs(slotsTotal - myTotal) >= 0.05 ? myTotal - slotsTotal : 0;
  const result = hasScore ? `${myTotal > theirTotal ? "Won" : myTotal < theirTotal ? "Lost" : "Tied"} ${f1(myTotal)} to ${f1(theirTotal)}` : null;
  const headline =
    Math.abs(diff) < 0.05
      ? "You and the model's rule made the same calls."
      : diff > 0
        ? `The model's rule would have banked ${signed(diff)} more.`
        : `Your calls banked ${signed(-diff)} more than the model's rule.`;
  const calls = review.slots
    .filter((s) => s.split || Math.abs(s.diff) >= 0.05)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .map((s) => {
      const sp = s.split;
      const head = sp ? `${dayLabel(sp.date)}: ${f1(sp.x)} on the table, ${sp.k} game${sp.k === 1 ? "" : "s"} left worth ${f1(sp.hold)} if held. The rule ${sp.model === "lock" ? "locks" : "holds"}; you ${sp.you === "lock" ? "locked" : "held"}. ` : "";
      return {
        slot: s.label,
        name: s.name,
        playerId: s.playerId,
        diffText: Math.abs(s.diff) < 0.05 ? "even" : signed(s.diff),
        tone: s.diff >= 0.05 ? "gain" : s.diff <= -0.05 ? "loss" : "even",
        text: `${head}Banked ${f1(s.banked)}, the rule ${f1(s.modelBanked)}.`,
        games: s.games,
      };
    });
  const differed = new Set(calls.map((c) => c.playerId));
  return {
    title: `Week ${review.week}, call by call`,
    result,
    headline,
    // other things equal (the opponent's score as it was), the rule's lineup would have won; only
    // when the slots shown add up to the result
    flips: hasScore && !gap && myTotal <= theirTotal && myTotal + diff > theirTotal,
    // D159: the official result differs from the last live copy the slots come from
    gapNote: gap ? `The official result is ${f1(myTotal)}; the slots below add up to ${f1(slotsTotal)}. At least one slot's banked score is not the one shown: a lock nobody recorded, which the official total could not pin down.` : null,
    // D209: slots whose banked score was worked out from the official total, not read from the feed
    provedNote: review.proved > 0 ? `${review.proved} slot${review.proved === 1 ? "" : "s"} worked out from the official total: it is the only score that makes the week add up.` : null,
    // the same flag in the fewest words, for the card; gapNote goes behind the disclosure (design principle 6)
    gapShort: gap ? `Slots add up to ${f1(slotsTotal)}, not the official ${f1(myTotal)}` : null,
    calls,
    same: review.slots.filter((s) => !differed.has(s.playerId)).map((s) => `${s.label} ${s.name}`),
    missing: review.missing ?? 0,
    asOf: review.asOf ?? null,
  };
}
