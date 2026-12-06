/**
 * WEEKLY REPORT CARD, ONE WEEK'S INPUTS (D181). Pure: the week's live lineup copy, game logs and
 * true max rows in, each roster's two components out. The lock rule is never re-implemented here:
 * the lock component is lib/lockin/review.js weekReview, the same replay the History tab's
 * scorecard sums (callLog.js seasonReplay), run for every roster instead of one.
 */
import { weekReview } from "../lockin/review.js";
import { playerModel } from "../lockin/model.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;

/** Why a component is missing for a roster, in the words the page prints. */
export const MISSING = Object.freeze({
  no_live_copy: "no copy of this week's lineup was kept",
  log_unread: "a starter's game log could not be read",
  no_games: "no starter played a game",
  no_true_max: "no true max on record for this week",
});

/**
 * matchups: the snapshot job's last live copy of the week (every roster's row: starters,
 * starters_points, points) or null; logs: Map pid -> normalized log (all seasons loaded);
 * labels: slot labels; season (string), week; trueMax: rows [rosterId, trueMax, starterMax,
 * actual] or null; unread: Set of starter ids whose logs failed to load; official: Map rosterId ->
 * the week's official banked total from the standings (D159) when two copies bracket the week;
 * rosterIds: every roster to report (defaults to those in either source).
 * -> [{ rosterId, lock: { edge, banked, modelBanked, slots, missing } | null, lockMissing,
 *      bench: { banked, source: "official" | "live", trueMax, share } | null, benchMissing,
 *      copyGap: live copy total minus the official total, or null without both }]
 * `edge` is banked minus the rule's banked: positive when the manager's calls banked more. The
 * replay reads the live copy's slots; when that copy was taken before the week's last games the
 * copy and the final differ, and `copyGap` says by how much (the page flags it, D181).
 */
export function weekComponents({ matchups, logs, labels, season, week, trueMax, unread = new Set(), official = new Map(), rosterIds = null }) {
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
    let lock = null;
    let lockMissing = null;
    if (!row) lockMissing = "no_live_copy";
    else if ((row.starters || []).some((p) => p && p !== "0" && unread.has(p))) lockMissing = "log_unread";
    else {
      const review = weekReview({ matchup: row, labels, logs, season: String(season), week: Number(week), modelAt });
      if (!review) lockMissing = "no_games";
      else lock = { edge: r1(review.banked - review.modelBanked), banked: review.banked, modelBanked: review.modelBanked, slots: review.slots.length, missing: review.missing };
    }
    const livePts = row ? (fin(row.points) ? row.points : (row.starters_points || []).reduce((t, x) => t + (fin(x) ? x : 0), 0)) : null;
    const off = official?.get?.(Number(rosterId));
    const banked = fin(off) ? off : livePts;
    const t = tm.find((x) => x[0] === Number(rosterId));
    let bench = null;
    let benchMissing = null;
    if (banked == null) benchMissing = "no_live_copy";
    else if (!t || !(t[1] > 0)) benchMissing = "no_true_max";
    else bench = { banked: r1(banked), source: fin(off) ? "official" : "live", trueMax: t[1], share: banked / t[1] };
    const copyGap = fin(off) && livePts != null ? r1(livePts - off) : null;
    return { rosterId: Number(rosterId), lock, lockMissing, bench, benchMissing, copyGap };
  });
}
