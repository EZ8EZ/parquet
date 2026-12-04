/**
 * The Numbers tab's tools (D166, D167; beta), as pure views of lib/numbers data:
 *   lockValueRows - who banks the most in a lock-in slot this week (and over a standard week),
 *                   grouped into tiers of players worth about the same in a slot (tierBreaks)
 *   weeksAhead    - every team's projected banked points, week by week, from game counts
 */

export const POSITIONS = Object.freeze(["PG", "SG", "SF", "PF", "C"]);
export const SORTS = Object.freeze({
  week: { label: "This week", sub: "banked from his games this week" },
  standard: { label: "3-game week", sub: "banked over a standard 3-game week" },
  edge: { label: "Lock edge", sub: "what choosing the game adds to his average" },
  ceiling: { label: "Ceiling", sub: "his 90th-percentile game" },
});
/**
 * Tier breaks (D167). Walking down the sorted board, a tier may hold up to `reach` players,
 * 2 for the first and one more for each tier after, up to TIER_MAX_REACH. Inside that reach
 * the line falls at the biggest drop when it is at least TIER_CLIFF times the usual step there
 * (the median drop between neighbours over the next two reaches) and at least TIER_MIN_DROP of
 * the tier's top value: a cliff. With no such drop the tier runs its full reach. Players in one
 * tier are worth about the same in a slot, so between them the matchup or the schedule
 * decides, not the name.
 */
export const TIER_CLIFF = 1.5;
export const TIER_MIN_DROP = 0.025;
export const TIER_MAX_REACH = 10;
/**
 * Style tags (D167): spread for his level. Lock edge (what picking his best game adds) rises
 * with a player's average, so each player is compared with the line fitted through the board;
 * the top quarter above it are boom-or-bust, the bottom quarter steady.
 */
export const STYLE_SHARE = 0.25;
export const STYLE_MIN_GP = 5;
export const STYLES = Object.freeze({
  swing: { label: "Boom-or-bust", note: "wide spread: picking his best game adds the most" },
  steady: { label: "Steady", note: "narrow spread: his locked score sits close to his average" },
});

const fin = (x) => typeof x === "number" && Number.isFinite(x);
export const fmt1 = (x) => (fin(x) ? (Math.round(x * 10) / 10).toFixed(1) : "—");
export const pctText = (x) => (fin(x) ? `${Math.round(x * 100)}%` : "—");

const teamMap = (d) => new Map((d?.teams || []).map((t) => [t.rosterId, t]));

/** "Week 7" with "rest of" when the data was built mid-week (fewer games than the full week). */
export function weekLabels(d) {
  return (d?.weeks || []).map((w, i) => ({ week: w, label: `Week ${w}`, short: `Wk ${w}`, current: i === 0 }));
}

/**
 * Player rows for the Lock Value board. opts: { sort (key of SORTS), pos (one of POSITIONS or
 * null), rosterId (only that team, or null), limit }. Each row: the player, his fantasy team,
 * the figures, and his rank on the chosen sort among the filtered rows.
 */
export function lockValueRows(d, { sort = "week", pos = null, rosterId = null, limit = 60 } = {}) {
  const teams = teamMap(d);
  const key = SORTS[sort] ? sort : "week";
  const val = (p) => (key === "week" ? p.bank[0] : key === "standard" ? p.r3 : key === "edge" ? p.edge : p.p90);
  const style = styleOf(d);
  // tiers come from the whole board at this position, so "My team" shows where your players sit league-wide
  const board = (d?.players || [])
    .filter((p) => (pos ? p.pos.includes(pos) : true))
    .filter((p) => fin(val(p)) && (key === "week" || p.gp > 0))
    .sort((a, b) => val(b) - val(a) || (b.r3 ?? 0) - (a.r3 ?? 0) || a.name.localeCompare(b.name));
  const breaks = tierBreaks(board.map(val));
  const rows = board
    .map((p, i) => ({ p, rank: i + 1, tier: breaks.tierOf[i] }))
    .filter(({ p }) => (rosterId != null ? p.rosterId === rosterId : true))
    .slice(0, limit)
    .map(({ p, rank, tier }) => ({
      rank,
      tier,
      pid: p.pid,
      name: p.name,
      nba: p.nba,
      pos: p.pos.join("/"),
      rosterId: p.rosterId,
      team: teams.get(p.rosterId)?.team ?? `Roster ${p.rosterId}`,
      value: val(p),
      valueText: fmt1(val(p)),
      week: p.bank[0],
      games: p.games[0],
      r3: p.r3,
      mean: p.mean,
      edge: p.edge,
      p90: p.p90,
      boom: p.boom,
      q: p.q,
      out: p.out ?? null,
      style: style.get(p.pid) ?? null,
      sub: subLine(p),
    }));
  const shown = new Set(rows.map((r) => r.tier));
  return { sort: key, rows, tiers: breaks.tiers.filter((t) => shown.has(t.n)) };
}

/**
 * Tier breaks over values sorted best first (D167). -> { tierOf: tier number per value,
 * tiers: [{ n, hi, lo, size, cliff, drop }] } where drop is the fall to the next tier's first
 * value (null for the last tier) and cliff is whether that drop cleared TIER_CLIFF x the
 * usual step. Pure.
 */
export function tierBreaks(values, { cliff = TIER_CLIFF, minDrop = TIER_MIN_DROP, maxReach = TIER_MAX_REACH } = {}) {
  const v = (values || []).filter(fin);
  const gaps = v.slice(1).map((x, i) => v[i] - x);
  const median = (a) => {
    const s = [...a].sort((x, y) => x - y);
    return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; // the lower median, so one cliff in a short window does not set its own bar
  };
  const tierOf = [];
  const tiers = [];
  let i = 0;
  while (i < v.length) {
    const n = tiers.length + 1;
    const reach = Math.min(maxReach, n + 1);
    const last = Math.min(v.length - 1, i + reach - 1);
    // the biggest drop inside the reach: between j and j+1, for j from i to last (the drop
    // out of the reach's last player counts too, so a tier can end on a cliff at full size)
    let at = -1;
    let big = -1;
    for (let j = i; j <= last && j < v.length - 1; j++) if (gaps[j] > big) { big = gaps[j]; at = j; }
    const step = median(gaps.slice(i, i + 2 * reach));
    const isCliff = at >= 0 && big > 0 && big >= cliff * step && big >= minDrop * Math.abs(v[i]);
    const end = isCliff ? at : last;
    for (let k = i; k <= end; k++) tierOf.push(n);
    tiers.push({ n, hi: v[i], lo: v[end], size: end - i + 1, cliff: end < v.length - 1 && isCliff, drop: end < v.length - 1 ? v[end] - v[end + 1] : null });
    i = end + 1;
  }
  return { tierOf, tiers };
}

/** pid -> "swing" | "steady" for players with STYLE_MIN_GP+ games: lock edge against the fitted line on average. */
export function styleOf(d) {
  // fitted on logs (edge proportional to a power of the average), so stars and bench players are each judged against their own level
  const pool = (d?.players || []).filter((p) => p.gp >= STYLE_MIN_GP && fin(p.edge) && fin(p.mean) && p.mean > 0 && p.edge > 0).map((p) => ({ pid: p.pid, x: Math.log(p.mean), y: Math.log(p.edge) }));
  const out = new Map();
  if (pool.length < 8) return out;
  const n = pool.length;
  const mx = pool.reduce((s, p) => s + p.x, 0) / n;
  const my = pool.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pool.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const b = sxx > 0 ? pool.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx : 0;
  const ranked = pool.map((p) => ({ pid: p.pid, s: p.y - (my + b * (p.x - mx)) })).sort((a, b2) => b2.s - a.s);
  const k = Math.floor(ranked.length * STYLE_SHARE);
  ranked.slice(0, k).forEach((x) => out.set(x.pid, "swing"));
  ranked.slice(-k).forEach((x) => out.set(x.pid, "steady"));
  return out;
}

function subLine(p) {
  const bits = [];
  bits.push(`${p.games[0]} ${p.games[0] === 1 ? "game" : "games"} this week`);
  if (fin(p.mean)) bits.push(`avg ${fmt1(p.mean)}`);
  if (fin(p.p90)) bits.push(`ceiling ${fmt1(p.p90)}`);
  if (fin(p.q) && p.q < 0.85) bits.push(`plays ${pctText(p.q)}`);
  if (p.out) bits.push(`${p.out.status}, back ${p.out.returnDate.slice(5).replace("-", "/")}`);
  return bits.join(" · ");
}

/**
 * Every team's projected banked points for each week ahead, ranked within the week. -> { weeks,
 * rows: [{ rosterId, team, totals, ranks, mine }], mine: { players: [{ name, games, bank }] } | null }
 */
export function weeksAhead(d, meRosterId = null) {
  const teams = teamMap(d);
  const n = d?.weeks?.length ?? 0;
  const tw = d?.teamWeeks || [];
  const ranks = Array.from({ length: n }, (_, wi) => {
    const order = [...tw].sort((a, b) => b.totals[wi] - a.totals[wi]).map((t) => t.rosterId);
    return new Map(order.map((id, i) => [id, i + 1]));
  });
  const leagueMean = Array.from({ length: n }, (_, wi) => (tw.length ? tw.reduce((s, t) => s + t.totals[wi], 0) / tw.length : null));
  const rows = tw
    .map((t) => ({
      rosterId: t.rosterId,
      team: teams.get(t.rosterId)?.team ?? `Roster ${t.rosterId}`,
      totals: t.totals,
      ranks: t.totals.map((_, wi) => ranks[wi].get(t.rosterId)),
      vsLeague: t.totals.map((x, wi) => x - leagueMean[wi]),
      mine: t.rosterId === meRosterId,
    }))
    .sort((a, b) => a.ranks[0] - b.ranks[0]);
  const mine =
    meRosterId == null
      ? null
      : {
          players: (d?.players || [])
            .filter((p) => p.rosterId === meRosterId)
            .sort((a, b) => b.bank.reduce((s, x) => s + x, 0) - a.bank.reduce((s, x) => s + x, 0))
            .map((p) => ({ pid: p.pid, name: p.name, pos: p.pos.join("/"), games: p.games, bank: p.bank, out: p.out ?? null })),
        };
  return { weeks: weekLabels(d), leagueMean, rows, mine, max: Math.max(1, ...tw.flatMap((t) => t.totals)) };
}

/** "Thu, Dec 3" from the data's asOf. */
export function asOfLabel(d) {
  if (!d?.asOf) return null;
  const [y, m, day] = d.asOf.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
