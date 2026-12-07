/**
 * LOTTERY ODDS AT A WEEK OF THE SEASON (D210). Where each roster stood after k finished weeks, and
 * its chance of missing the playoffs (a lottery pick) and of the No. 1 slot. Pure and seeded, so
 * the offline script (scripts/draft/lottery-lookbacks.mjs) writes the same table every run.
 *
 * The model runs on points only: each roster's level is its banked points to date shrunk toward
 * the league's, and each remaining week is drawn around it. Roster strength and schedule, which the
 * live board uses, need the injury report and game logs as of that day, so they are left out.
 */
import { firstPickOdds, LOTTERY_TEAMS } from "./lottery.js";

/** mulberry32: a small seeded generator, enough for a reproducible simulation. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (u) => {
  const a = Math.max(u(), 1e-12);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * u());
};

/**
 * Record after the given weeks. scores: Map week -> Map rid -> banked; pairs: Map week -> [rid, rid][].
 * A tie is half a win. -> Map rid -> { wins, pf }
 */
export function recordThrough(rids, scores, pairs, weeks) {
  const rec = new Map(rids.map((r) => [r, { wins: 0, pf: 0 }]));
  for (const w of weeks) {
    const s = scores.get(w);
    for (const r of rids) rec.get(r).pf += s?.get(r) ?? 0;
    for (const [a, b] of pairs.get(w) || []) {
      const x = s.get(a);
      const y = s.get(b);
      rec.get(a).wins += x > y ? 1 : x === y ? 0.5 : 0;
      rec.get(b).wins += y > x ? 1 : x === y ? 0.5 : 0;
    }
  }
  return rec;
}

/** Standing order, worst first: fewest wins, then fewest points. */
export const worstFirst = (rec) =>
  [...rec.entries()]
    .sort((a, b) => a[1].wins - b[1].wins || a[1].pf - b[1].pf)
    .map(([r]) => r);

/**
 * After k of R regular weeks: Map rid -> { lottery, first } (chances). k = 0 is the plain base rate;
 * k = R is the final standings, exact.
 * opts: { sigma (a week's spread), prior (weeks of league average mixed into each level), sims, seed }
 */
export function oddsAfter({
  rids,
  scores,
  pairs,
  regularWeeks,
  k,
  sigma,
  prior = 3,
  sims = 20000,
  seed = 1,
}) {
  const n = rids.length;
  const out = new Map();
  if (k <= 0) {
    for (const r of rids)
      out.set(r, { lottery: LOTTERY_TEAMS / n, first: 1 / n });
    return out;
  }
  const done = Array.from({ length: k }, (_, i) => i + 1);
  const rec = recordThrough(rids, scores, pairs, done);
  if (k >= regularWeeks) {
    const order = worstFirst(rec);
    for (const r of rids) {
      const i = order.indexOf(r);
      out.set(
        r,
        i < LOTTERY_TEAMS
          ? { lottery: 1, first: firstPickOdds(i) }
          : { lottery: 0, first: 0 },
      );
    }
    return out;
  }
  const league = rids.reduce((t, r) => t + rec.get(r).pf, 0) / (n * k);
  const level = new Map(
    rids.map((r) => [r, (rec.get(r).pf + prior * league) / (k + prior)]),
  );
  const spread = sigma / Math.sqrt(k + prior); // how unsure each level is
  const lot = new Map(rids.map((r) => [r, 0]));
  const fst = new Map(rids.map((r) => [r, 0]));
  const u = rng(seed);
  const left = [];
  for (let w = k + 1; w <= regularWeeks; w++) left.push(pairs.get(w) || []);
  for (let s = 0; s < sims; s++) {
    const m = new Map(rids.map((r) => [r, level.get(r) + spread * normal(u)]));
    const sim = new Map(
      rids.map((r) => [r, { wins: rec.get(r).wins, pf: rec.get(r).pf }]),
    );
    for (const games of left) {
      const sc = new Map();
      for (const r of rids) {
        const v = m.get(r) + sigma * normal(u);
        sc.set(r, v);
        sim.get(r).pf += v;
      }
      for (const [a, b] of games) {
        if (sc.get(a) > sc.get(b)) sim.get(a).wins += 1;
        else sim.get(b).wins += 1;
      }
    }
    const order = worstFirst(sim);
    for (let i = 0; i < LOTTERY_TEAMS; i++) {
      lot.set(order[i], lot.get(order[i]) + 1);
      fst.set(order[i], fst.get(order[i]) + firstPickOdds(i));
    }
  }
  for (const r of rids)
    out.set(r, { lottery: lot.get(r) / sims, first: fst.get(r) / sims });
  return out;
}
