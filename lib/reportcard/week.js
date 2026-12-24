/**
 * WEEKLY REPORT CARD, ONE WEEK'S INPUTS (D181). Pure: the week's live lineup copy, the official
 * week totals, game logs and true max rows in, each roster's two components out. The lock rule is
 * never re-implemented here: the lock component is lib/lockin/review.js weekReview, the same replay
 * the History tab's scorecard sums (callLog.js seasonReplay), run for every roster instead of one.
 *
 * Which banked figure is used follows lock history (lib/lockin/history.js, D157/D159):
 * - With the week's official total from the standings (D159): both parts use it. The rule's banked
 *   depends only on the starters (not rewritten, D158) and the box scores, never on the copy's
 *   banked scores, so the lock edge is the official total minus the rule over every slot, as
 *   lock history takes a week the standings total from that total.
 * - Without one: the lock part counts only the slots D157 lets a live copy count (all of them for a
 *   certified copy; else a slot whose player's games were all over when the copy was taken), per 7
 *   slots, and needs MIN_SLOTS of them. There is no bench part: the copy's total can miss games.
 */
import { weekReview } from "../lockin/review.js";
import { playerModel } from "../lockin/model.js";
import { SLOTS_PER_WEEK, slotFinalAt } from "../lockin/history.js";
import { bankedFacts, filmSlots } from "./film.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;

/** Fewest finished slots a week without an official total needs for a lock part (most of the 7). */
export const MIN_SLOTS = 4;

/** Why a component is missing for a roster, in the words the page prints. */
export const MISSING = Object.freeze({
  no_live_copy: "no copy of this week's lineup was kept",
  log_unread: "a starter's game log could not be read",
  no_games: "no starter played a game",
  few_final_slots: `fewer than ${MIN_SLOTS} of its slots were final when the lineup copy was taken`,
  no_official: "no official total for this week alone",
  no_true_max: "no true max on record for this week",
});

/**
 * matchups: the snapshot job's last live copy of the week (every roster's row) or null; takenAt:
 * when it was taken (ms) or null; certified: the snapshot job certified it (D154); logs: Map pid ->
 * normalized log (all seasons loaded); labels: slot labels; season (string), week; trueMax: rows
 * [rosterId, trueMax, starterMax, actual] or null; unread: Set of starter ids whose logs failed;
 * official: Map rosterId -> the week's official banked total (D159); rosterIds: every roster to
 * report (defaults to those in either source); lockedScore(rosterId, pid): a recorded lock or null.
 * -> [{ rosterId,
 *       lock: { edge, banked, modelBanked, source: "official" | "live", counted, played } | null, lockMissing,
 *       slots: { counted, played } whenever the replay ran (counted < MIN_SLOTS leaves lock null),
 *       bench: { banked, trueMax, share } | null, benchMissing,
 *       ladder: { banked, rule, starterMax, trueMax } (null where unknown), film: filmSlots (D261), matchupId,
 *       copyGap: the copy's total minus the official total, or null without both }]
 * `edge` is banked minus the rule's banked, positive when the manager's calls banked more. With
 * source "live" it is per 7 slots, and banked / modelBanked are the sums over the counted slots.
 */
export function weekComponents({ matchups, takenAt = null, certified = false, logs, labels, season, week, trueMax, unread = new Set(), official = new Map(), rosterIds = null, lockedScore = () => null, lockedDate = () => null }) {
  const rows = Array.isArray(matchups) ? matchups : [];
  const tm = Array.isArray(trueMax) ? trueMax : [];
  const ids = rosterIds ?? [...new Set([...rows.map((m) => m.roster_id), ...tm.map((t) => t[0])])].sort((a, b) => a - b);
  const models = new Map();
  const modelAt = (pid, date) => {
    const k = `${pid}|${date}`;
    if (!models.has(k)) models.set(k, logs.get(pid) ? playerModel(logs.get(pid), date) : null);
    return models.get(k);
  };
  return ids.map((rosterId) => {
    const row = rows.find((m) => m.roster_id === Number(rosterId)) ?? null;
    const off = official?.get?.(Number(rosterId));
    let lock = null;
    let slots = null;
    let lockMissing = null;
    let film = [];
    let rule = null;
    if (!row?.starters?.length) lockMissing = "no_live_copy";
    else if ((row.starters || []).some((p) => p && p !== "0" && unread.has(p))) lockMissing = "log_unread";
    else {
      const args = { starters: row.starters, logs, season: String(season), week: Number(week) };
      const facts = bankedFacts({ ...args, official: fin(off) ? off : null, lockedScore: (pid) => lockedScore(Number(rosterId), pid) });
      const review = weekReview({ matchup: row, labels, logs, season: args.season, week: args.week, modelAt, lockedScore: (pid) => facts.get(pid)?.proved ?? null, lockedDate: (pid) => lockedDate(Number(rosterId), pid) });
      film = filmSlots({ ...args, review, facts, lockedScore: (pid) => lockedScore(Number(rosterId), pid), lockedDate: (pid) => lockedDate(Number(rosterId), pid) });
      rule = review?.modelBanked ?? null;
      if (!review) lockMissing = "no_games";
      else if (fin(off)) {
        slots = { counted: review.slots.length, played: review.slots.length };
        lock = { edge: r1(off - review.modelBanked), banked: r1(off), modelBanked: review.modelBanked, source: "official", counted: review.slots.length, played: review.slots.length };
      } else {
        const counted = review.slots.filter((s) => certified || slotFinalAt(logs.get(s.playerId), String(season), Number(week), takenAt));
        slots = { counted: counted.length, played: review.slots.length };
        if (counted.length < MIN_SLOTS) lockMissing = "few_final_slots";
        else {
          const banked = r1(counted.reduce((t, s) => t + s.banked, 0));
          const modelBanked = r1(counted.reduce((t, s) => t + s.modelBanked, 0));
          lock = { edge: r1(((banked - modelBanked) * SLOTS_PER_WEEK) / counted.length), banked, modelBanked, source: "live", counted: counted.length, played: review.slots.length };
        }
      }
    }
    const t = tm.find((x) => x[0] === Number(rosterId));
    let bench = null;
    let benchMissing = null;
    if (!fin(off)) benchMissing = "no_official";
    else if (!t || !(t[1] > 0)) benchMissing = "no_true_max";
    else bench = { banked: r1(off), trueMax: t[1], share: off / t[1] };
    const livePts = row ? (fin(row.points) ? row.points : (row.starters_points || []).reduce((s, x) => s + (fin(x) ? x : 0), 0)) : null;
    const copyGap = fin(off) && livePts != null ? r1(livePts - off) : null;
    const ladder = { banked: fin(off) ? r1(off) : null, rule, starterMax: t?.[2] > 0 ? t[2] : null, trueMax: t?.[1] > 0 ? t[1] : null };
    return { rosterId: Number(rosterId), matchupId: row?.matchup_id ?? null, ladder, film, lock, lockMissing, slots, bench, benchMissing, copyGap };
  });
}
