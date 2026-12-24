/**
 * THE FILM ROOM (D261). One roster's finished week, slot by slot: every game each starter played,
 * the one the lock rule banked, and the one the manager banked. Sleeper never says which game a slot
 * was locked at, so the manager's is named only when it is certain: a lock somebody recorded, or the
 * one score that makes the week's official total add up (lib/lockin/reconcile.js). Otherwise every
 * score that would fit is marked and nothing is claimed. The week's total is exact either way.
 */
import { slotCandidates, slotFacts } from "../lockin/reconcile.js";

const EPS = 0.011;
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;
const same = (a, b) => Math.abs(a - b) < EPS;

/** The index of the game that banked `score`: the first he played at it, or the last game for a held 0. */
function gameAt(games, score) {
  if (!fin(score)) return null;
  const i = games.findIndex((g) => g.fp != null && same(g.fp, score));
  return i >= 0 ? i : score === 0 && games.length ? games.length - 1 : null;
}

/**
 * What is known of each slot's banked score: Map pid -> { proved, possible }. official: the week's
 * exact total or null; lockedScore(pid): a recorded lock or null, dropped when it cannot fit the total.
 */
export function bankedFacts({ official = null, lockedScore = () => null, ...args }) {
  const facts = slotFacts({ ...args, official, lockedScore });
  if (facts.size) return facts;
  if (fin(official)) return slotFacts({ ...args, official });
  return new Map((args.starters || []).filter((p) => p && p !== "0" && fin(lockedScore(p))).map((p) => [p, { proved: lockedScore(p), possible: [lockedScore(p)] }]));
}

/**
 * review: weekReview's result for the roster (the rule's replay, run with the same facts); facts:
 * bankedFacts; logs; season; week; lockedScore(pid): a recorded lock or null.
 * lockedDate(pid): the date of the banked game when it is on record (D270), or null.
 * -> [{ playerId, label, games: [{ date, fp | null }], rule: { score, game }, you: { score, game } | null,
 *       maybe: [game index] (the games that could be the banked one, when `you` is null),
 *       best, reported: the banked game is known because somebody tapped it, so it can be taken back, swing: you minus the rule, or null when unknown, split | null }]
 */
export function filmSlots({ review, facts, logs, season, week, lockedScore = () => null, lockedDate = () => null }) {
  if (!review?.slots?.length) return [];
  return review.slots.map((s) => {
    const rows = (logs.get(s.playerId) || []).filter((g) => g.season === season && g.week === week);
    const f = facts.get(s.playerId);
    const cands = slotCandidates(rows) ?? [];
    const possible = f?.possible ?? cands;
    const score = f?.proved ?? (possible.length === 1 ? possible[0] : null);
    const played = s.games.filter((g) => g.fp != null).map((g) => g.fp);
    const on = lockedDate(s.playerId);
    const dated = on ? s.games.findIndex((g) => g.date === on && g.fp != null && same(g.fp, score)) : -1;
    const you = fin(score) ? { score: r1(score), game: dated >= 0 ? dated : gameAt(s.games, score) } : null;
    return {
      playerId: s.playerId,
      label: s.label,
      games: s.games,
      rule: { score: s.modelBanked, game: gameAt(s.games, s.modelBanked) },
      you,
      maybe: you ? [] : [...new Set(possible.map((v) => gameAt(s.games, v)).filter((i) => i != null))].sort((a, b) => a - b),
      best: played.length ? Math.max(...played) : 0,
      swing: you ? r1(you.score - s.modelBanked) : null,
      reported: you != null && dated < 0 && fin(lockedScore(s.playerId)) && same(lockedScore(s.playerId), score),
      // the first call where they parted: only true to tell when the banked game is known
      split: you && same(score, s.banked) ? s.split : null,
    };
  });
}

/**
 * A manager says which game he banked. Allowed only for a score that fits the week's official total,
 * so no report can break a week. slot: his film slot; score: the game's score, or null to take a
 * report back. -> { state: "locked", score } | { state: "clear" } | { error }.
 */
export function filmReport(slot, score) {
  if (!slot) return { error: "no_player" };
  if (score == null) return slot.reported ? { state: "clear" } : { error: "nothing_to_clear" };
  if (!slot.maybe.some((i) => same(slot.games[i]?.fp ?? 0, score))) return { error: "does_not_fit" };
  return { state: "locked", score: r1(score) };
}

/**
 * The league's two biggest single calls of the week, from the slots that are certain:
 * films: [{ rosterId, slots }] -> { up: { rosterId, slot } | null, down } (most gained and most given
 * up against the rule).
 */
export function weekMoments(films) {
  const all = (films || []).flatMap((f) => f.slots.filter((s) => s.swing).map((slot) => ({ rosterId: f.rosterId, slot })));
  const by = [...all].sort((a, b) => b.slot.swing - a.slot.swing);
  return { up: by[0]?.slot.swing > 0 ? by[0] : null, down: by.at(-1)?.slot.swing < 0 ? by.at(-1) : null };
}
