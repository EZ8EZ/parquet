/**
 * TRADE TRACKER, THE WORDS (D183). Pure: rows from lib/tradetracker/track.js -> what the list and
 * the detail page print. Plain and short, and never a verdict (D6): a side is "ahead by N", on points
 * banked or on price (lib/tradetracker/line.js, D282), and the page says which.
 */
import { seasonLabel } from "./board.js";
import { aboutOne, aheadAt } from "./line.js";

export const pts = (n) => (n == null ? "?" : (Math.round(n * 10) / 10).toFixed(1));
export const signedPts = (n) => (n == null ? "?" : n > 0 ? `+${pts(n)}` : n < 0 ? `−${pts(-n)}` : pts(n));

/** Short date of a trade, Eastern: "Oct 20". */
export function tradeDate(ms, withYear = false) {
  if (!ms) return null;
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) }).format(new Date(ms));
}

/** "2,3,4,6" -> "weeks 2-4 and 6" style. */
export function weekSpans(weeks) {
  if (!weeks?.length) return "";
  const spans = [];
  let a = weeks[0];
  let b = weeks[0];
  for (const w of weeks.slice(1)) {
    if (w === b + 1) b = w;
    else {
      spans.push(a === b ? `${a}` : `${a}-${b}`);
      a = b = w;
    }
  }
  spans.push(a === b ? `${a}` : `${a}-${b}`);
  const label = weeks.length === 1 ? "week" : "weeks";
  return `${label} ${spans.length > 1 ? `${spans.slice(0, -1).join(", ")} and ${spans[spans.length - 1]}` : spans[0]}`;
}

/** One asset's short name: the player, or the pick ("2026 1st"). */
export function assetName(a) {
  if (a.kind === "player") return a.name ?? "Unknown player";
  return a.label;
}

/** Where an asset stands now, for its row. */
export function assetStatus(a) {
  if (a.kind === "pick") {
    const became = a.playerId ? `became ${a.name ?? "an unknown player"}` : null;
    if (a.pickState === "pending" || (!a.pickState && !a.playerId)) return a.spent ? "Pick, no player on record" : "Pick, not yet a player";
    if (a.pickState === "moved") return `Pick moved on before the draft${became ? `; ${became}` : ""}`;
    if (a.exit) return `Pick, ${became}; ${exitWords(a.exit)}`;
    return `Pick, ${became}`;
  }
  if (a.exit) return exitWords(a.exit);
  return a.banked ? "Still on the roster" : null;
}

function exitWords(exit) {
  const how = exit.type === "trade" ? "Traded" : "Dropped";
  return `${how} in W${exit.week}`;
}

/** The line under the cards: how much of the time since the trade is counted. */
export function coverageText(row, currentSeason) {
  if (!row.counted) return `Banked not counted for trades before ${seasonLabel(currentSeason)}`;
  const { covered, total } = row.coverage;
  if (!total) return "No finished week since the trade yet";
  if (covered === total) return `Banked counted for all ${total} week${total === 1 ? "" : "s"} since the trade`;
  return `Banked counted for ${covered} of ${total} weeks since the trade`;
}

const nameIn = (row, rid) => row.sides.find((s) => s.rosterId === rid)?.name ?? `Roster ${rid}`;

/** Who is ahead on banked points, over the counted weeks. Null when nothing is counted. */
export function leadText(row) {
  if (!row.counted || !row.coverage.covered) return null;
  if (!row.leader || row.leader.rosterId == null) return "Level on banked";
  return `${nameIn(row, row.leader.rosterId)} ahead by ${pts(row.leader.by)} banked`;
}

/** A card or hero's figures, per side. */
export function sideFigures(row, side) {
  return {
    banked: row.counted && row.coverage.covered ? signedPts(side.bankedCovered) : "—",
    ahead: !!(row.leader?.rosterId === side.rosterId && row.coverage.covered),
  };
}

/** One week of the detail table: per side, its banked or "?" (unknown). */
export function weekRows(row) {
  return row.perWeek.map((w) => ({
    week: w.week,
    covered: w.covered,
    cells: row.sides.map((s) => {
      const unknown = s.assets.some((a) => {
        const x = a.banked?.weeks.find((y) => y.week === w.week);
        return !!x && x.banked == null;
      });
      return { rosterId: s.rosterId, text: unknown ? "?" : pts(w.bySide.get(s.rosterId)), unknown };
    }),
  }));
}

/** Running totals of the counted weeks only, per side, for the running line. */
export function runningTotals(row) {
  const run = new Map(row.sides.map((s) => [s.rosterId, 0]));
  const out = [];
  for (const w of row.perWeek) {
    if (!w.covered) continue;
    for (const s of row.sides) run.set(s.rosterId, run.get(s.rosterId) + w.bySide.get(s.rosterId));
    out.push({ week: w.week, totals: new Map(run) });
  }
  return out;
}

/** How a player's week was known, in a few words. */
export const HOW = {
  bench: "bench",
  copy: "lineup copy",
  "no games": "no games",
  "one game": "one game",
  official: "official total",
  empty: "empty slot",
};

/** The seasons the list offers, newest first. */
export function seasonsOf(rows) {
  return [...new Set(rows.map((r) => r.season))].sort((a, b) => Number(b) - Number(a));
}

const pointLabel = (p) => (p.key === "then" ? "Trade day" : p.key === "now" ? "Now" : seasonLabel(p.season));

/**
 * One trade as the list and its page draw it (D282). Plain data, small enough to send with the page.
 * `oddsOf(pick)` adds the odds a pick carried on the day (its own page only).
 * `full: false` leaves the prices out, for the list.
 * Sides run from who is ahead now to who is behind. `max` is the scale: the list shares one.
 */
export function lineView(row, { prices, playerName, me = null, oddsOf = null, full = true }) {
  const l = row.line;
  const last = l.points.length - 1;
  const inIt = new Set([...row.sides.flatMap((s) => s.assets.map((a) => String(a.playerId)))]);
  const name = (rid) => nameIn(row, rid);
  const listAt = (p) => (p.key === "now" ? prices.now : (prices.past[p.season] ?? prices.now));
  const says = (i) => {
    const { rosterId, by } = aheadAt(l, i);
    if (rosterId == null) return { name: null, by: 0, about: null };
    return { name: name(rosterId), by, about: aboutOne(by, listAt(l.points[i]), playerName, inIt) };
  };
  const sides = [...l.sides].sort((a, b) => b.net[last] - a.net[last]);
  return {
    id: row.id,
    at: row.at,
    season: row.season,
    date: tradeDate(row.at, true),
    teams: sides.length,
    flipped: l.flipped,
    hasThen: l.hasThen,
    points: l.points.map((p, i) => ({ key: p.key, label: pointLabel(p), ...says(i) })),
    sides: sides.map((s) => ({
      rosterId: s.rosterId,
      name: name(s.rosterId),
      mine: s.rosterId === me,
      net: s.net,
      got: l.assets
        .filter((a) => a.to === s.rosterId)
        .sort((a, b) => b.values[last] - a.values[last])
        .map((a) => (full ? { name: a.name, became: a.became, unknown: !!a.unknown, odds: (a.pick && oddsOf?.(a.pick)) || null, from: sides.length > 2 ? name(a.from) : null, values: a.values } : { name: a.name, became: a.became })),
    })),
    // what the orders read
    line: { now: { by: l.now.by }, then: l.then && { by: l.then.by }, swing: l.swing && { by: l.swing.by, name: name(l.swing.rosterId) }, size: l.size },
  };
}
