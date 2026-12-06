/**
 * Small rank statistics for the max PF readiness study (D185), pure and dependency-free. Used only
 * offline by scripts/maxpf/readiness.mjs; the page reads the committed results
 * (lib/maxpf/readiness.data.js), never these.
 */

/** Ranks with ties averaged, 1 = first in `order` ("desc": the largest value is 1). */
export function avgRanks(values, order = "desc") {
  const idx = values.map((v, i) => [v, i]).sort((a, b) => (order === "desc" ? b[0] - a[0] : a[0] - b[0]));
  const out = new Array(values.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k][1]] = r;
    i = j + 1;
  }
  return out;
}

/** Pearson correlation of two equal-length arrays; null when either has no spread. */
export function pearson(x, y) {
  const n = x.length;
  if (n < 3 || y.length !== n) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Spearman's rho: Pearson on average ranks (handles ties). */
export const spearman = (x, y) => pearson(avgRanks(x, "asc"), avgRanks(y, "asc"));

/**
 * Pooled Spearman over groups (seasons): each group's values are ranked within the group, then one
 * Pearson runs on all the rank pairs. groups: [{ x: [...], y: [...] }].
 */
export function pooledSpearman(groups) {
  const rx = [];
  const ry = [];
  for (const g of groups) {
    rx.push(...avgRanks(g.x, "asc"));
    ry.push(...avgRanks(g.y, "asc"));
  }
  return { rho: pearson(rx, ry), n: rx.length };
}

/** Approximate 95% interval for Spearman's rho (Fisher z, SE 1.06 / sqrt(n - 3), Fieller et al.). */
export function rhoInterval(rho, n) {
  if (rho == null || n < 5) return null;
  const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, rho)));
  const se = 1.06 / Math.sqrt(n - 3);
  return [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)];
}

/** Seeded PRNG (mulberry32), so the permutation test reproduces exactly. */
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

/**
 * Two-sided permutation p-value for a pooled Spearman: y is shuffled within each group, so every
 * season keeps its own spread. Returns the share of shuffles with |rho| >= the observed |rho|.
 */
export function permutationP(groups, { iterations = 20000, seed = 185 } = {}) {
  const obs = Math.abs(pooledSpearman(groups).rho ?? 0);
  const rand = rng(seed);
  let hits = 0;
  for (let it = 0; it < iterations; it++) {
    const shuffled = groups.map((g) => {
      const y = g.y.slice();
      for (let i = y.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [y[i], y[j]] = [y[j], y[i]];
      }
      return { x: g.x, y };
    });
    if (Math.abs(pooledSpearman(shuffled).rho ?? 0) >= obs - 1e-12) hits++;
  }
  return (hits + 1) / (iterations + 1);
}
