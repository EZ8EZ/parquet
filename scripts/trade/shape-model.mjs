/**
 * The heavy half of the trade page (D269), run by the daily job and never by the site. Pure.
 *
 * REST OF SEASON. A player's banked points in a week he plays, and the share of weeks he plays one, are
 * straight-line fits on 2022 to 2025 (each season predicted from the other three): recent form alone
 * overstated what a trade would bring about twofold; adding his long-run average and his price fixed most of it.
 */
import { DYNASTY_WEIGHT } from "../../lib/valuation/market.js";

const listed = (v) => v > 0 && v < 999;
/** Player ids by price that season, dearest first: Sleeper's draft positions, dynasty and redraft blended as the app's price is. */
export const byPrice = (projections) =>
  Object.entries(projections)
    .filter(([, v]) => v && listed(v.adp_dynasty))
    .map(([id, v]) => [id, listed(v.adp_std) ? Math.exp(DYNASTY_WEIGHT * Math.log(v.adp_dynasty) + (1 - DYNASTY_WEIGHT) * Math.log(v.adp_std)) : v.adp_dynasty])
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);

export const FIT = Object.freeze({
  //        flat    form   long run  ln(rank+5)  lock premium
  points: [16.503, 0.465, 0.2158, -2.0812, 0.3716],
  //       flat    share now  ln(rank+5)
  share: [0.4191, 0.5524, -0.00666],
});
const UNRANKED = 350;
export function project({ form, longRun, premium, share, rank }) {
  const p = Math.log(Math.min(rank ?? UNRANKED, UNRANKED) + 5);
  const dot = (a, x) => a.reduce((s, c, i) => s + c * x[i], 0);
  return { points: Math.max(0, dot(FIT.points, [1, form, longRun, p, premium])), share: Math.min(1, Math.max(0, dot(FIT.share, [1, share, p]))) };
}

/** The k past players closest in price and age, `h` seasons on: [{ points, share }]. Himself left out. */
export function closest(past, { id, rank, age }, h, k = 30) {
  const at = 4 + (h - 1) * 2;
  const lr = Math.log((rank ?? 400) + 4);
  return past
    .filter((r) => r[at] != null && r[0] !== id)
    .map((r) => [(Math.log(r[2] + 4) - lr) ** 2 + ((r[3] - (age ?? 26)) / 7) ** 2, r])
    .sort((a, b) => a[0] - b[0])
    .slice(0, k)
    .map(([, r]) => ({ points: r[at], share: r[at + 1] }));
}

/**
 * Each team's title and playoff chance if its lineup gained x points a week, for every x in `grid`: the
 * odds board's own season (scripts/odds/make-board.mjs) played with the same luck at every x.
 * teams [{ id, mu, wins, pf }], pairs[week] [[a, b] team indexes].
 */
export function titleCurves({ teams, pairs, sigma, levelSd, grid, sims = 20000, seed = 7 }) {
  const T = teams.length, W = pairs.length, stride = T * (W + 4);
  let s = seed | 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const z = new Float32Array(sims * stride);
  for (let i = 0; i < z.length; i += 2) {
    const a = Math.sqrt(-2 * Math.log(rnd() || 1e-12)), b = 2 * Math.PI * rnd();
    z[i] = a * Math.cos(b);
    if (i + 1 < z.length) z[i + 1] = a * Math.sin(b);
  }
  const seasonOf = (who, x) => {
    let title = 0, playoffs = 0;
    const level = new Float64Array(T), wins = new Float64Array(T), pf = new Float64Array(T);
    for (let n = 0; n < sims; n++) {
      const o = n * stride;
      for (let t = 0; t < T; t++) {
        level[t] = teams[t].mu + (t === who ? x : 0) + levelSd * z[o + t];
        wins[t] = teams[t].wins;
        pf[t] = teams[t].pf;
      }
      for (let w = 0; w < W; w++) {
        const q = o + T * (w + 1);
        for (const [a, b] of pairs[w]) {
          const xa = level[a] + sigma * z[q + a], xb = level[b] + sigma * z[q + b];
          pf[a] += xa;
          pf[b] += xb;
          wins[xa > xb ? a : b]++;
        }
      }
      const seeds = Array.from({ length: T }, (_, i) => i).sort((a, b) => wins[b] - wins[a] || pf[b] - pf[a]);
      if (seeds.indexOf(who) > 7) continue;
      playoffs++;
      const play = (a, b, round) => {
        const q = o + T * (W + 1 + round);
        return level[a] + sigma * z[q + a] > level[b] + sigma * z[q + b] ? a : b;
      };
      const semi1 = play(play(seeds[0], seeds[7], 0), play(seeds[3], seeds[4], 0), 1);
      const semi2 = play(play(seeds[1], seeds[6], 0), play(seeds[2], seeds[5], 0), 1);
      if (play(semi1, semi2, 2) === who) title++;
    }
    return [title / sims, playoffs / sims];
  };
  const round = (v) => Math.round(v * 10000) / 10000;
  return Object.fromEntries(teams.map((t, i) => {
    const c = grid.map((x) => seasonOf(i, x));
    return [t.id, [c.map((v) => round(v[0])), c.map((v) => round(v[1]))]];
  }));
}
