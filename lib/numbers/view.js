/**
 * The Numbers tab's tools (D166, D167; beta), as pure views of lib/numbers data:
 *   lockValueRows - who banks the most in a lock-in slot this week (and over a standard week),
 *                   grouped into tiers of players worth about the same in a slot (tierBreaks)
 *   labView       - Lock Lab (D220): Sleeper's rank against lock-in's, and our own stats
 * (D220 cut Weeks Ahead: the odds board already plays the season out)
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

/** "Thu, Dec 3" from the data's asOf. */
export function asOfLabel(d) {
  if (!d?.asOf) return null;
  const [y, m, day] = d.asOf.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * LOCK LAB (D220): the stats Sleeper can't show. Sleeper scores every game and ranks players by
 * their average; lock-in scores the one game you keep, so spread is worth points and the two
 * rankings disagree. Over players with LAB_MIN_GP+ games and a lock value:
 *   avg / sleeperRank - the season average Sleeper shows, and his rank by it
 *   value / lockRank  - what a slot banks from him over a standard 3-game week if he plays them (his
 *                       level plus his lock premium), and his rank by it: like Sleeper's average, it leaves
 *                       injuries out, so the gap is the format and not the injury report
 *   bank              - the same with his chance of playing counted (r3)
 *   gap               - sleeperRank - lockRank: places lock-in moves him up (+) or down (-)
 *   vsTypical         - lock value over (+) or under (-) the fitted line of lock value on average: in
 *                       points, what the chart plots (a rank gap swells where the board is crowded)
 *   premium           - what choosing his game adds to his average over three games, if he plays (edge)
 *   p10 / p90         - his range: a bad game and a big one
 *   boom / bust       - share of his last 30 games 10.5+ over or under his level
 *   week / games      - what a slot banks from him this week, and his games left
 * Leaders boards only rank players who matter at either end (LAB_RELEVANT by the rank in question),
 * so a bench player's jump from 4 to 11 points does not lead the risers.
 */
export const LAB_MIN_GP = 5;
export const LAB_RELEVANT = 120;
export const LAB_LEADERS = 5;

export const LAB_STATS = Object.freeze({
  risers: { label: "Risers", note: "Ranked higher by lock-in than by Sleeper's average" },
  fallers: { label: "Fallers", note: "Ranked lower by lock-in than by Sleeper's average" },
  premium: { label: "Lock premium", note: "Points lock-in adds to his average, from his spread" },
  ceiling: { label: "Ceiling", note: "His big game: 90th percentile" },
  boom: { label: "Boom rate", note: "Games 10.5+ over his level, last 30" },
  week: { label: "Bank this week", note: "What a slot banks from his games left this week" },
});

export function labView(d, me = null) {
  const teams = teamMap(d);
  const healthy = (p) => p.mean + p.edge;
  const pool = (d?.players || []).filter((p) => p.gp >= LAB_MIN_GP && fin(p.avg) && fin(p.mean) && fin(p.edge));
  const rankBy = (val) => new Map([...pool].sort((a, b) => val(b) - val(a) || a.name.localeCompare(b.name)).map((p, i) => [p.pid, i + 1]));
  const sRank = rankBy((p) => p.avg);
  const lRank = rankBy(healthy);
  const players = pool.map((p) => ({
    pid: p.pid,
    name: p.name,
    nba: p.nba ?? null,
    pos: p.pos.join("/"),
    rosterId: p.rosterId,
    team: teams.get(p.rosterId)?.team ?? `Roster ${p.rosterId}`,
    mine: p.rosterId === me,
    avg: p.avg,
    sleeperRank: sRank.get(p.pid),
    value: Math.round(healthy(p) * 10) / 10,
    bank: fin(p.r3) ? p.r3 : null,
    lockRank: lRank.get(p.pid),
    gap: sRank.get(p.pid) - lRank.get(p.pid),
    premium: p.edge,
    p10: fin(p.p10) ? p.p10 : null,
    p90: fin(p.p90) ? p.p90 : null,
    boom: fin(p.boom) ? p.boom : null,
    bust: fin(p.bust) ? p.bust : null,
    q: fin(p.q) ? p.q : null,
    week: p.bank?.[0] ?? null,
    games: p.games?.[0] ?? null,
    out: p.out ?? null,
  }));
  const top = (rows, val, n = LAB_LEADERS) => rows.filter((r) => fin(val(r))).sort((a, b) => val(b) - val(a) || a.lockRank - b.lockRank).slice(0, n).map((r) => r.pid);
  const relevantLock = players.filter((r) => r.lockRank <= LAB_RELEVANT);
  const leaders = {
    risers: top(relevantLock.filter((r) => r.gap > 0), (r) => r.gap),
    fallers: top(players.filter((r) => r.sleeperRank <= LAB_RELEVANT && r.gap < 0), (r) => -r.gap),
    premium: top(relevantLock, (r) => r.premium),
    ceiling: top(players, (r) => r.p90),
    boom: top(relevantLock, (r) => r.boom),
    week: top(players, (r) => r.week),
  };
  // the trend the scatter draws: what lock-in typically banks for a player's average (least squares)
  const n = players.length;
  const mx = n ? players.reduce((s, r) => s + r.avg, 0) / n : 0;
  const my = n ? players.reduce((s, r) => s + r.value, 0) / n : 0;
  const sxx = players.reduce((s, r) => s + (r.avg - mx) ** 2, 0);
  const slope = sxx > 0 ? players.reduce((s, r) => s + (r.avg - mx) * (r.value - my), 0) / sxx : 1;
  // each player's distance from that line: lock value over (+) or under (-) what his average usually brings
  for (const r of players) r.vsTypical = Math.round((r.value - (my - slope * mx + slope * r.avg)) * 10) / 10;
  const featured = leaders.risers[0] ?? players.sort((a, b) => a.lockRank - b.lockRank)[0]?.pid ?? null;
  return { players: players.sort((a, b) => a.lockRank - b.lockRank), leaders, trend: { slope, intercept: my - slope * mx }, featured, n };
}
