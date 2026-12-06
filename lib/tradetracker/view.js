/**
 * TRADE TRACKER, THE WORDS (D183). Pure: rows from lib/tradetracker/track.js -> what the list and
 * the detail page print. Plain and short, and never a verdict (D6): a side is "ahead by N banked",
 * value now is a fact beside it, and when the two point different ways the page says so in one
 * sentence without picking between them.
 */
import { fmtValue } from "../ui.js";

export const seasonLabel = (s) => `${s}-${String(Number(s) + 1).slice(2)}`;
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

/** What a side received, short: up to three names, then "+N more". Names are never cut. */
export function receivedShort(side, max = 3) {
  const names = side.assets.map(assetName);
  if (!names.length) return "Nothing on record";
  return names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} +${names.length - max} more`;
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

/** Value now, beside banked: "Value now: Team B ahead by 1,234". */
export function valueText(row) {
  const v = row.valueLeader;
  if (!v) return null;
  if (row.sides.every((s) => s.valueNow === 0)) return "Value now: nothing priced";
  if (v.rosterId == null) return "Value now: level";
  return `Value now: ${nameIn(row, v.rosterId)} ahead by ${fmtValue(Math.round(v.by))}`;
}

/** The plain sentence when banked and value now point different ways, or null. */
export function disagreeText(row) {
  if (!row.disagree) return null;
  return `Banked: ${nameIn(row, row.leader.rosterId)} ${signedPts(row.leader.by)}. Value now: ${nameIn(row, row.valueLeader.rosterId)} ahead.`;
}

/** A card or hero's figures, per side. */
export function sideFigures(row, side) {
  return {
    banked: row.counted && row.coverage.covered ? signedPts(side.bankedCovered) : "—",
    ahead: !!(row.leader?.rosterId === side.rosterId && row.coverage.covered),
    valueNow: fmtValue(side.valueNow),
    valueAhead: row.valueLeader?.rosterId === side.rosterId,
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

/** The list's filters. `mine` keeps the rows where the viewer's roster is a side. */
export function filterRows(rows, { season, mine = null } = {}) {
  return rows.filter((r) => (!season || r.season === String(season)) && (mine == null || r.sides.some((s) => s.rosterId === Number(mine))));
}

/** The seasons the list offers, newest first. */
export function seasonsOf(rows) {
  return [...new Set(rows.map((r) => r.season))].sort((a, b) => Number(b) - Number(a));
}
