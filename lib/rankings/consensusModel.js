/**
 * CONSENSUS DYNASTY RANKING (D241): several public dynasty rankings and our own value
 * score, pooled into one order. Implements docs/agents/mathematician.md, "Spec: consensus
 * dynasty rankings". Pure: synthetic inputs in tests, no network, no Next imports.
 *
 * THE MODEL. Every source s ranks player i at r_is. On the log scale
 *
 *     y_is = log(r_is + 2) = θ_i + b_s + ε,   ε ~ N(0, σ_s²)
 *
 * θ_i is the player's consensus position, b_s is the source's offset (a list that ranks
 * everyone a bit lower, or counts draft picks in its order, shifts its whole column), and
 * σ_s is how noisy the source is around everybody else. Our value score is source 0,
 * ranked over the whole player pool, and anchors the scale (b_0 = 0), so θ reads on our
 * rank scale: exp(θ) - 2 is a rank.
 *
 * CENSORING, NOT RESCALING. A 400-player list says nothing exact about player 1,000; it
 * says he is somewhere past 400. A player missing from source s is censored at
 * c_s = log(N_s + 1) and his cell is filled with the truncated-normal mean E[y | y > c_s]
 * each round, never by stretching a short list to the length of a long one.
 *
 * WEIGHTS. w_s = q_s · exp(-Δt_s / τ): q_s = 1/σ_s² (a source that agrees with the pool
 * earns weight), decayed by days since the source last updated (τ = 30 days in season, 60
 * off season). Our own score gets the median weight of the others, so it can neither
 * dominate nor vanish.
 *
 * EM, about ten rounds: b_s = median over shared players of (y - θ); σ_s = MAD of the
 * residuals; impute censored cells; θ_i = weighted median of (y - b_s). One departure
 * from the spec's letter, for the reason at the loop: b_s and σ_s are measured against
 * θ computed WITHOUT source s (leave-one-out), the same device the spec already uses
 * for Δ_ours.
 *
 * WHAT COMES OUT. Consensus rank = order by θ among players at least two sources observe
 * (fewer -> "thin", no consensus rank). Disagreement D_i = sqrt(Σ w e² / Σ w) over the
 * observed cells, shown as the band exp(θ ± D) - 2. And the signal: Δ_ours = y_i0 - θ_i(-0),
 * our log rank against the market's θ computed WITHOUT us. Positive means the market
 * ranks him better than we do; negative means we rank him better than the market. It is
 * a gap between two measurements, never advice (D6).
 */

/** In-season decay constant, days. */
export const TAU_IN_SEASON = 30;
/** Off-season decay constant, days. */
export const TAU_OFF_SEASON = 60;
/** EM rounds. */
export const EM_ROUNDS = 10;
/** Below this many observed sources a player is "thin" and gets no consensus rank. */
export const MIN_SOURCES = 2;
/** σ starts here (log units) and is floored here, so one perfect agreement cannot claim infinite weight. */
const SIGMA_START = 0.5;
const SIGMA_FLOOR = 0.05;
/** A source with no known update date is treated as one τ old (weight × e^-1): a stated assumption, not a date. */
const UNKNOWN_AGE_IN_TAUS = 1;

/**
 * Roughly the NBA regular season: mid-October to mid-April. Approximate on purpose; it
 * only picks between τ = 30 and τ = 60.
 * @param {Date} d
 */
export function isInSeason(d) {
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  if (m >= 11 || m <= 3) return true;
  if (m === 10) return day >= 15;
  if (m === 4) return day <= 15;
  return false;
}

/** y = log(r + 2). */
export const toLog = (rank) => Math.log(rank + 2);
/** The inverse, as a rank. */
export const fromLog = (y) => Math.exp(y) - 2;

function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** @param {{ v: number, w: number }[]} pairs */
export function weightedMedian(pairs) {
  const ps = pairs.filter((p) => p.w > 0 && Number.isFinite(p.v)).sort((a, b) => a.v - b.v);
  if (!ps.length) return NaN;
  const total = ps.reduce((s, p) => s + p.w, 0);
  let acc = 0;
  for (let i = 0; i < ps.length; i++) {
    acc += ps[i].w;
    // exactly half: average with the next value, as an unweighted median would
    if (Math.abs(acc - total / 2) < 1e-12 && i + 1 < ps.length) return (ps[i].v + ps[i + 1].v) / 2;
    if (acc > total / 2) return ps[i].v;
  }
  return ps[ps.length - 1].v;
}
/** 1.4826 · MAD: a robust σ. */
function madSigma(xs) {
  if (xs.length < 2) return SIGMA_START;
  const m = median(xs);
  return Math.max(SIGMA_FLOOR, 1.4826 * median(xs.map((x) => Math.abs(x - m))));
}

/** erfc with fractional error < 1.2e-7 (Numerical Recipes' erfcc). */
function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}
/**
 * The inverse Mills ratio φ(a) / (1 - Φ(a)), stable in the far tail.
 * @param {number} a
 */
export function millsUpper(a) {
  if (a > 8) return a + 1 / a - 2 / (a * a * a);
  const phi = Math.exp(-0.5 * a * a) / Math.sqrt(2 * Math.PI);
  const tail = 0.5 * erfc(a / Math.SQRT2);
  return tail > 1e-300 ? phi / tail : a;
}
/** E[y | y > c] for y ~ N(mu, sigma²). */
export function truncatedMeanAbove(mu, sigma, c) {
  return mu + sigma * millsUpper((c - mu) / sigma);
}

/**
 * @typedef {Object} RankSource
 * @property {string} id
 * @property {Map<string, number>} ranks playerId -> rank as the source printed it (1 = best)
 * @property {number} [n] list length N_s; defaults to the largest rank in `ranks`
 * @property {string|null} [asOf] ISO date of the source's last update; our own score is "now"
 * @property {boolean} [ours] true for our value score (exactly one source)
 */

/**
 * @typedef {Object} ConsensusRow
 * @property {string} playerId
 * @property {number} theta
 * @property {number} estimate exp(θ) - 2, on our rank scale
 * @property {number|null} rank consensus rank among players with at least MIN_SOURCES observations
 * @property {boolean} thin
 * @property {number} observed number of sources that rank him
 * @property {Record<string, number>} ranks the observed ranks, by source id, as printed
 * @property {number} disagreement D_i, log units
 * @property {[number, number]} band θ ± D read as consensus ranks: where on the board the band's ends fall
 * @property {[number, number]} logBand exp(θ ± D) - 2, the spec's band on our rank scale
 * @property {number|null} spread max - min of the printed ranks (0 with one source)
 * @property {number|null} marketTheta θ without our score
 * @property {number|null} marketEstimate exp(θ(-0)) - 2, on our rank scale
 * @property {number|null} marketRank θ(-0) read as a consensus rank: where the market alone would put him on the board
 * @property {number|null} oursRank
 * @property {number|null} gap Δ_ours = y_i0 - θ(-0); positive = the market ranks him better than we do
 */

/**
 * @param {RankSource[]} sources
 * @param {{ now?: Date, inSeason?: boolean, rounds?: number, universe?: Iterable<string> }} [opts]
 *   `universe` limits which players are modelled; by default every player any source ranks.
 * @returns {{ rows: ConsensusRow[], byId: Map<string, ConsensusRow>, sources: { id: string, n: number, observed: number, bias: number, sigma: number, weight: number, freshness: number, ageDays: number|null }[] }}
 */
export function aggregateConsensus(sources, opts = {}) {
  const now = opts.now ?? new Date();
  const tau = (opts.inSeason ?? isInSeason(now)) ? TAU_IN_SEASON : TAU_OFF_SEASON;
  const rounds = opts.rounds ?? EM_ROUNDS;
  const S = sources.length;
  const oursIdx = sources.findIndex((s) => s.ours);
  const ids = opts.universe
    ? [...new Set(opts.universe)]
    : [...new Set(sources.flatMap((s) => [...s.ranks.keys()]))];
  ids.sort();
  const I = ids.length;
  const N = sources.map((s) => s.n ?? Math.max(0, ...s.ranks.values()));
  const cens = N.map((n) => Math.log(n + 1));
  const ageDays = sources.map((s) => {
    if (s.ours) return 0;
    if (!s.asOf) return null;
    const t = Date.parse(s.asOf);
    return Number.isFinite(t) ? Math.max(0, (now.getTime() - t) / 86_400_000) : null;
  });
  const fresh = ageDays.map((a, s) => (s === oursIdx ? 1 : Math.exp(-(a == null ? UNKNOWN_AGE_IN_TAUS * tau : a) / tau)));

  /** y[i][s]: observed log rank, or NaN when censored */
  const y = ids.map((id) => sources.map((s) => (s.ranks.has(id) ? toLog(s.ranks.get(id)) : NaN)));
  const obs = y.map((row) => row.map((v) => !Number.isNaN(v)));
  const filled = y.map((row) => [...row]);

  let theta = y.map((row, i) => {
    const o = row.filter((_, s) => obs[i][s]);
    return o.length ? median(o) : Math.max(...cens);
  });
  const bias = new Array(S).fill(0);
  const sigma = new Array(S).fill(SIGMA_START);
  let w = new Array(S).fill(1);

  const weightsNow = () => {
    const raw = sigma.map((sg, s) => fresh[s] / (sg * sg));
    const others = raw.filter((_, s) => s !== oursIdx && sources[s].ranks.size > 0);
    const out = raw.map((v, s) => (sources[s].ranks.size > 0 ? v : 0));
    if (oursIdx >= 0) out[oursIdx] = others.length ? median(others) : 1;
    return out;
  };

  /**
   * θ_i without source s, from the OTHER sources' observed cells only: the pool's
   * answer that s did not help set. Imputed cells are left out because they are built
   * from the full θ, which s helped set. NaN when no other source ranks him.
   */
  const thetaWithout = (i, s) =>
    weightedMedian(y[i].map((x, t) => ({ v: x - bias[t], w: t === s || !obs[i][t] ? 0 : w[t] })));

  for (let round = 0; round < rounds; round++) {
    // M: offsets and noise from the observed cells, each against the pool WITHOUT that
    // source. Against the full θ a weighted median hands its heaviest source residuals
    // of exactly zero, its σ collapses to the floor, its weight explodes, and the
    // "consensus" becomes a copy of that one list. Measured on the live sources before
    // this fix: Sleeper's ADP reached σ = 0.05 and 397 weight against 4 to 9 for the rest.
    for (let s = 0; s < S; s++) {
      const res = [];
      for (let i = 0; i < I; i++) {
        if (!obs[i][s]) continue;
        const ref = S > 1 ? thetaWithout(i, s) : theta[i];
        if (!Number.isNaN(ref)) res.push(y[i][s] - ref);
      }
      bias[s] = s === oursIdx ? 0 : res.length ? median(res) : 0;
      const e = res.map((r) => r - bias[s]);
      sigma[s] = madSigma(e);
    }
    w = weightsNow();
    // E: censored cells take the truncated-normal mean past the list's end
    for (let i = 0; i < I; i++)
      for (let s = 0; s < S; s++)
        if (!obs[i][s] && sources[s].ranks.size > 0) filled[i][s] = truncatedMeanAbove(theta[i] + bias[s], sigma[s], cens[s]);
    // M: positions
    theta = filled.map((row) => weightedMedian(row.map((v, s) => ({ v: v - bias[s], w: w[s] }))));
  }

  const rows = ids.map((id, i) => {
    const observed = obs[i].filter(Boolean).length;
    let num = 0;
    let den = 0;
    /** @type {Record<string, number>} */
    const ranks = {};
    for (let s = 0; s < S; s++) {
      if (!obs[i][s]) continue;
      ranks[sources[s].id] = sources[s].ranks.get(id);
      const e = y[i][s] - bias[s] - theta[i];
      num += w[s] * e * e;
      den += w[s];
    }
    const D = den > 0 ? Math.sqrt(num / den) : 0;
    const printed = Object.values(ranks);
    let marketTheta = null;
    if (oursIdx >= 0 && obs[i].some((o, s) => o && s !== oursIdx)) {
      marketTheta = weightedMedian(
        filled[i].map((v, s) => ({ v: v - bias[s], w: s === oursIdx ? 0 : w[s] })),
      );
    }
    const oursRank = oursIdx >= 0 && obs[i][oursIdx] ? sources[oursIdx].ranks.get(id) : null;
    return {
      playerId: id,
      theta: theta[i],
      estimate: fromLog(theta[i]),
      rank: null,
      thin: observed < MIN_SOURCES,
      observed,
      ranks,
      disagreement: D,
      band: [0, 0],
      logBand: [Math.max(1, Math.round(fromLog(theta[i] - D))), Math.max(1, Math.round(fromLog(theta[i] + D)))],
      D,
      spread: printed.length ? Math.max(...printed) - Math.min(...printed) : null,
      marketTheta,
      marketEstimate: marketTheta == null ? null : fromLog(marketTheta),
      marketRank: null,
      oursRank,
      gap: marketTheta == null || oursRank == null ? null : toLog(oursRank) - marketTheta,
    };
  });
  rows.sort((a, b) => a.theta - b.theta || a.playerId.localeCompare(b.playerId));
  let k = 0;
  for (const r of rows) if (!r.thin) r.rank = ++k;
  // θ is on our log-rank scale shifted by the sources' offsets, so exp(θ) - 2 is not a
  // board position. Read any θ as "where it would land among the ranked players".
  const ladder = rows.filter((r) => !r.thin).map((r) => r.theta);
  const rankAt = (t) => {
    let lo = 0;
    let hi = ladder.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ladder[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(1, Math.min(ladder.length, lo + 1));
  };
  for (const r of rows) {
    if (ladder.length) {
      r.band = [rankAt(r.theta - r.D), rankAt(r.theta + r.D)];
      if (r.marketTheta != null) r.marketRank = rankAt(r.marketTheta);
    }
    delete r.D;
  }
  return {
    rows,
    byId: new Map(rows.map((r) => [r.playerId, r])),
    sources: sources.map((s, i) => ({
      id: s.id,
      n: N[i],
      observed: s.ranks.size,
      bias: bias[i],
      sigma: sigma[i],
      weight: w[i],
      freshness: fresh[i],
      ageDays: ageDays[i] == null ? null : Math.round(ageDays[i]),
    })),
  };
}
