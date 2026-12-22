/**
 * WHAT THIS LEAGUE PAYS FOR LATER PICKS (D252). Pure: no reads.
 *
 * Across the league's own trades, picks in round 2 and later change hands at about 3x the
 * market curve's price (2x to 5x), and the effect survives leaving any one manager out.
 * Firsts do not clear the same test, so they stay at the market price here.
 * Measured by scripts/calibration/trades/gate.mjs: 3.84 [2.44, 6.78], divided by the 1.25
 * the estimator returns when the true multiplier is 1.
 *
 * This is what the league has paid, never what a pick is worth: `pickValue` is untouched, and
 * nothing else in the app prices on it.
 */
export const LATER_PICK_PREMIUM = Object.freeze({ low: 2, mid: 3, high: 5 });

export const isLaterPick = (a) => a?.kind === "pick" && a.pick?.round >= 2;

/** @param {number} value a round 2+ pick's market price */
export const leaguePriceOf = (value) => ({
  low: value * LATER_PICK_PREMIUM.low,
  mid: value * LATER_PICK_PREMIUM.mid,
  high: value * LATER_PICK_PREMIUM.high,
});

/**
 * An evaluated package at the league's later-pick prices: your share of it, in percent, at the
 * market and at the low, middle and high premium. Null when no round 2+ pick is in the deal.
 * @param {{ assets: any[], total: number }} give
 * @param {{ assets: any[], total: number }} get
 */
export function shareAtLeaguePrice(give, get) {
  const later = (s) => s.assets.filter(isLaterPick).reduce((t, a) => t + a.value, 0);
  const lg = later(give), lr = later(get);
  if (lg + lr <= 0) return null;
  const totals = (k) => ({ give: give.total + (k - 1) * lg, get: get.total + (k - 1) * lr });
  const pct = (k) => { const t = totals(k); return Math.round((100 * t.get) / (t.give + t.get)); };
  const { low, mid, high } = LATER_PICK_PREMIUM;
  const ends = [pct(low), pct(high)].sort((a, b) => a - b);
  return { market: pct(1), mid: pct(mid), from: ends[0], to: ends[1], ...totals(mid) };
}

/**
 * Who has been collecting later picks: for each roster, the completed trades in which it took
 * more round 2+ picks than it sent. A count of what happened, not a forecast.
 * A roster whose owner already runs a lower-numbered one is a vacated team, so it is left out.
 * @param {import('../history.js').LeagueHistory} h
 * @returns {Array<{ rosterId: number, trades: number }>} most first
 */
export function laterPickTakers(h, { except = null } = {}) {
  const owners = new Set(), live = new Set();
  for (const r of [...h.rosters].sort((a, b) => a.rosterId - b.rosterId)) {
    if (!r.ownerId || owners.has(r.ownerId)) continue;
    owners.add(r.ownerId);
    live.add(r.rosterId);
  }
  const n = new Map();
  for (const t of h.transactions) {
    if (t.type !== "trade" || t.status !== "complete") continue;
    const net = new Map();
    for (const d of t.draftPicks) {
      if (d.round < 2) continue;
      net.set(d.ownerId, (net.get(d.ownerId) ?? 0) + 1);
      net.set(d.previousOwnerId, (net.get(d.previousOwnerId) ?? 0) - 1);
    }
    for (const [id, v] of net) if (v > 0 && live.has(id) && id !== except) n.set(id, (n.get(id) ?? 0) + 1);
  }
  return [...n].map(([rosterId, trades]) => ({ rosterId, trades })).sort((a, b) => b.trades - a.trades || a.rosterId - b.rosterId);
}
