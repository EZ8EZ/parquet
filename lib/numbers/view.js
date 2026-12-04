/**
 * The Numbers tab's three tools (D166, beta), as pure views of lib/numbers data:
 *   lockValueRows - who banks the most in a lock-in slot this week (and over a standard week)
 *   weeksAhead    - every team's projected banked points, week by week, from game counts
 *   buySell       - the app's dynasty value against what a player banks now: bargains and stashes
 */

export const POSITIONS = Object.freeze(["PG", "SG", "SF", "PF", "C"]);
export const SORTS = Object.freeze({
  week: { label: "This week", sub: "banked from his games this week" },
  standard: { label: "3-game week", sub: "banked over a standard 3-game week" },
  edge: { label: "Lock edge", sub: "what choosing the game adds to his average" },
  ceiling: { label: "Ceiling", sub: "his 90th-percentile game" },
});
/** Minimum games played this season for buy / sell (fewer is too thin to call a bargain). */
export const BUY_SELL_MIN_GP = 5;
/** A rank gap this large between dynasty value and weekly banking is worth a look. */
export const BUY_SELL_GAP = 30;
/** Ranks considered: the top this many by either measure (beyond it, both are noise). */
export const BUY_SELL_TOP = 100;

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
  const rows = (d?.players || [])
    .filter((p) => (pos ? p.pos.includes(pos) : true))
    .filter((p) => (rosterId != null ? p.rosterId === rosterId : true))
    .filter((p) => fin(val(p)) && (key === "week" || p.gp > 0))
    .sort((a, b) => val(b) - val(a) || (b.r3 ?? 0) - (a.r3 ?? 0) || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((p, i) => ({
      rank: i + 1,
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
      sub: subLine(p),
    }));
  return { sort: key, rows };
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

/**
 * Dynasty value against weekly banking, among players with BUY_SELL_MIN_GP+ games. Each player's
 * rank by value and by r3 (banked over a standard week) among them; "bargains" bank far better
 * than their value ranks them (win-now buys, cheap to acquire), "stashes" are valued far above
 * what they bank now (youth or injury: rebuild holds, or what a contender sells). -> { bargains,
 * stashes, mine } with rank gaps; meRosterId marks rows and lists your own players' tags.
 */
export function buySell(d, meRosterId = null) {
  const teams = teamMap(d);
  const pool = (d?.players || []).filter((p) => p.gp >= BUY_SELL_MIN_GP && fin(p.value) && fin(p.r3));
  const rankBy = (f) => new Map([...pool].sort((a, b) => f(b) - f(a)).map((p, i) => [p.pid, i + 1]));
  const vRank = rankBy((p) => p.value);
  const bRank = rankBy((p) => p.r3);
  const row = (p) => ({
    pid: p.pid,
    name: p.name,
    nba: p.nba,
    pos: p.pos.join("/"),
    age: p.age,
    rosterId: p.rosterId,
    team: teams.get(p.rosterId)?.team ?? `Roster ${p.rosterId}`,
    mine: p.rosterId === meRosterId,
    valueRank: vRank.get(p.pid),
    bankRank: bRank.get(p.pid),
    gap: vRank.get(p.pid) - bRank.get(p.pid),
    r3: p.r3,
    value: p.value,
    out: p.out ?? null,
  });
  const rows = pool.map(row);
  const bargains = rows.filter((r) => r.bankRank <= BUY_SELL_TOP && r.gap >= BUY_SELL_GAP).sort((a, b) => b.gap - a.gap);
  const stashes = rows.filter((r) => r.valueRank <= BUY_SELL_TOP && -r.gap >= BUY_SELL_GAP).sort((a, b) => a.gap - b.gap);
  const tag = (r) => (bargains.includes(r) ? "bargain" : stashes.includes(r) ? "stash" : null);
  const mine = meRosterId == null ? null : rows.filter((r) => r.mine).sort((a, b) => a.bankRank - b.bankRank).map((r) => ({ ...r, tag: tag(r) }));
  return { n: pool.length, bargains, stashes, mine };
}

/** "Thu, Dec 3" from the data's asOf. */
export function asOfLabel(d) {
  if (!d?.asOf) return null;
  const [y, m, day] = d.asOf.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
