/**
 * WEEKLY REPORT CARD, THE GRADING (D181). Pure: numbers in, letters out.
 *
 * Each roster is graded against the rest of the league in the same week, never against a fixed
 * bar. Two components, equal weight:
 *   lock:  points banked minus what the app's per-player lock rule would have banked from the
 *          same games (lib/lockin/review.js weekReview; positive = the manager's calls banked more)
 *   bench: points banked as a share of that week's true max PF (lib/maxpf)
 * Each component becomes a within-week z-score (population SD; an SD of 0 makes every z 0). The
 * overall score is the mean of the z-scores a roster has: both, or the one it has data for.
 *
 * Letters come from the within-week rank, ties sharing the better letter (rank 1, 2, 2, 4). The
 * owner set the bands for twelve managers: ranks 1-2 A, 3-4 B, 5-8 C, 9-10 D, 11-12 F. The league
 * has fourteen, so the bands are kept as shares of the field: rank r of n takes the band holding
 * (r - 0.5) / n, which reproduces 2/2/4/2/2 at n = 12 exactly and gives 2/3/4/3/2 at n = 14.
 * Plain letters only: a + or - from the z-score would mix a second scale into a rank-based letter.
 */

/** Upper edges of each letter's share of the field (the owner's twelve-team bands). */
export const BANDS = Object.freeze([
  Object.freeze({ letter: "A", upTo: 2 / 12 }),
  Object.freeze({ letter: "B", upTo: 4 / 12 }),
  Object.freeze({ letter: "C", upTo: 8 / 12 }),
  Object.freeze({ letter: "D", upTo: 10 / 12 }),
  Object.freeze({ letter: "F", upTo: 1 }),
]);

const fin = (x) => typeof x === "number" && Number.isFinite(x);
// scores are compared at 1e-6 so float dust never splits a tie
const key = (x) => Math.round(x * 1e6);

/** The letter for within-week rank `rank` (1 = best) of `n` graded rosters. */
export function letterForRank(rank, n) {
  if (!(n >= 1) || !(rank >= 1)) return null;
  const q = (Math.min(rank, n) - 0.5) / n;
  return BANDS.find((b) => q <= b.upTo + 1e-12)?.letter ?? "F";
}

/** Within-group z-scores (population SD). An SD of 0, or a single value, gives every z 0. */
export function zScores(values) {
  const n = values.length;
  if (!n) return [];
  const mean = values.reduce((t, v) => t + v, 0) / n;
  const sd = Math.sqrt(values.reduce((t, v) => t + (v - mean) ** 2, 0) / n);
  return values.map((v) => (sd > 1e-12 ? (v - mean) / sd : 0));
}

/** Competition ranks, higher score first: equal scores share the better rank (1, 2, 2, 4). */
export function competitionRanks(scores) {
  const ks = scores.map(key);
  return ks.map((k) => 1 + ks.filter((o) => o > k).length);
}

function gradeComponent(rows, pick) {
  const have = rows.filter((r) => fin(pick(r)));
  const z = zScores(have.map(pick));
  const ranks = competitionRanks(z);
  const out = new Map();
  have.forEach((r, i) => out.set(r.rosterId, { value: pick(r), z: z[i], rank: ranks[i], n: have.length, letter: letterForRank(ranks[i], have.length) }));
  return out;
}

/**
 * rows: [{ rosterId, lock: number | null, bench: number | null }] for one week ->
 * { n, rows: [{ rosterId, lock, bench, overall }] } best first. lock/bench are
 * { value, z, rank, n, letter } or null (no data: "—", graded on the other); overall is
 * { score, rank, n, letter, basis: "both" | "lock" | "bench" } or null when neither exists.
 */
export function gradeWeek(rows) {
  const list = (rows || []).filter((r) => r && r.rosterId != null);
  const lock = gradeComponent(list, (r) => r.lock);
  const bench = gradeComponent(list, (r) => r.bench);
  const scored = list.map((r) => {
    const l = lock.get(r.rosterId) ?? null;
    const b = bench.get(r.rosterId) ?? null;
    const zs = [l?.z, b?.z].filter(fin);
    return { rosterId: r.rosterId, lock: l, bench: b, score: zs.length ? zs.reduce((t, z) => t + z, 0) / zs.length : null, basis: l && b ? "both" : l ? "lock" : b ? "bench" : null };
  });
  const graded = scored.filter((r) => r.score != null);
  const ranks = competitionRanks(graded.map((r) => r.score));
  const rankOf = new Map(graded.map((r, i) => [r.rosterId, ranks[i]]));
  const n = graded.length;
  const out = scored.map((r) => ({
    rosterId: r.rosterId,
    lock: r.lock,
    bench: r.bench,
    overall: r.score == null ? null : { score: r.score, rank: rankOf.get(r.rosterId), n, letter: letterForRank(rankOf.get(r.rosterId), n), basis: r.basis },
  }));
  out.sort((a, b) => (a.overall?.rank ?? Infinity) - (b.overall?.rank ?? Infinity) || Number(a.rosterId) - Number(b.rosterId));
  return { n, rows: out };
}
