/**
 * Recalibration of "chance a later game beats this score", measured on real unlocked lock
 * situations of league starters (scripts/lockin/opponent_measures.mjs with RECAL_TRAIN=2022,2023,2024
 * RECAL_TEST=2025, 2026-11-30): the raw figure runs 3-7 points LOW in the middle bins (n=14,357,
 * 2022-2025). Logistic map fitted on 2022-2024 (n=10,612), checked on 2025 (n=3,745): Brier
 * 0.1693 raw -> 0.1666. The 2025 middle bins (0.5-0.8) were still 4-5 points low after it, so the
 * UI should keep its stated tolerance. 2026's cached weeks are left out: Sleeper re-serves them with
 * recomputed scores (D152). Replaces a=0.278 b=1.009, fitted on 2023-2025 with a 2025 copy Sleeper
 * no longer serves and tested on those 2026 weeks (n=888, Brier 0.1787 -> 0.1698).
 */
export const BEAT_RECAL = Object.freeze({ a: 0.194, b: 0.996, trainN: 10612, testN: 3745, brierRaw: 0.1693, brierRecal: 0.1666 });

const logit = (p) => {
  const q = Math.min(0.999, Math.max(0.001, p));
  return Math.log(q / (1 - q));
};

/** p -> recalibrated p; null stays null. */
export function recalibrateBeat(p, R = BEAT_RECAL) {
  if (p == null || !Number.isFinite(p)) return null;
  if (p <= 0) return 0;
  return 1 / (1 + Math.exp(-(R.a + R.b * logit(p))));
}
