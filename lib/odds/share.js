/**
 * The odds board as something to paste or post (D145): one market as plain text, and the
 * layout a shared image uses. Pure, so the component and the tests share one wording.
 */

import { teamColor } from "../teamColors.js";

const round3 = (x) => Math.round(x * 1000) / 1000;

const dateText = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

/** The rows a market lists: the lines a book would post (D162: a fair price between +10000 and -900). */
export function shownRows(market) {
  return market.rows.filter((r) => r.offered !== false);
}

/** The teams taken off the board, each way (D162): { locks: [team], out: [team] }. */
export function offTheBoard(market) {
  const off = market.rows.filter((r) => r.offered === false);
  return { locks: off.filter((r) => r.fair > 0.5).map((r) => r.team), out: off.filter((r) => r.fair <= 0.5).map((r) => r.team) };
}

/**
 * A Sleeper NBA season key as the season it is: "2026" -> "2026-27" (Sleeper names a basketball
 * season by the year it tips off; the title is won the following June).
 */
export function seasonSpan(season) {
  const s = String(season ?? "");
  return /^\d{4}$/.test(s) ? `${s}-${String((Number(s) + 1) % 100).padStart(2, "0")}` : s;
}

/** The heading line both formats use: "NSL Fantasy Hoops · 2026-27 Champion". */
export function marketHeading(board, market) {
  return [board.league, market.title].filter(Boolean).join(" · ");
}

/** "Lines as of Nov 30, after week 6": when the board was priced. */
export function asOfText(board) {
  return `Lines as of ${dateText(board.asOf)}${board.afterWeek ? `, after week ${board.afterWeek}` : ""}`;
}

/**
 * One market as text, longest odds last, aligned for a monospaced chat client and still
 * readable in a proportional one:
 *   NSL Fantasy Hoops · 2026-27 Champion
 *   Lines as of Nov 30, after week 6
 *
 *   5-Year Plan         +450
 *   ...
 */
export function marketText(board, market, { url = null } = {}) {
  const rows = shownRows(market);
  const w = Math.max(...rows.map((r) => r.team.length));
  // a two-way market (to make the playoffs) shows both sides
  const head = market.twoWay ? [`${"".padEnd(w)}  ${"Yes".padStart(6)}  ${"No".padStart(6)}`] : [];
  const lines = rows.map((r) => `${r.team.padEnd(w)}  ${r.odds.padStart(6)}${market.twoWay ? `  ${(r.no ?? "").padStart(6)}` : ""}`);
  return [marketHeading(board, market), asOfText(board), "", ...head, ...lines, ...(url ? ["", url] : [])].join("\n");
}

/**
 * What a share image draws (D148: nothing but the board; D219: in the board's colours): a small
 * kicker (league, when), the market's title, the field as one bar, and one row per team with its
 * colour, its odds and a lane as long as its price against the favourite's. Widths come from the
 * price, so the image still says no percentage.
 */
export function marketImageLayout(board, market) {
  const when = board.afterWeek ? `After week ${board.afterWeek}` : dateText(board.asOf);
  const rows = shownRows(market);
  const top = Math.max(...rows.map((r) => r.implied ?? 0));
  const shares = new Map(fieldShares(market).map((f) => [f.rosterId, f.share]));
  return {
    kicker: [board.league, when].filter(Boolean).join(" · "),
    heading: market.title,
    ...(market.twoWay ? { columns: ["Yes", "No"] } : {}),
    rows: rows.map((r) => ({
      team: r.team,
      odds: r.odds,
      ...(market.twoWay ? { no: r.no } : {}),
      color: teamColor(r.rosterId),
      lane: top > 0 ? round3((r.implied ?? 0) / top) : 0,
      slice: round3(shares.get(r.rosterId) ?? 0),
    })),
  };
}

/** What a winning ticket returns at a posted price, stake included: $10 at +400 -> 50, at -150 -> 16.67. */
export function payout(odds, stake) {
  const n = Number(String(odds ?? "").replace(/[^\d+-]/g, ""));
  if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
  return stake + (n > 0 ? (stake * n) / 100 : (stake * 100) / -n);
}

/**
 * The field as shares of one bar (D219): each shown team's implied chance over the shown teams'
 * total, so the bar fills edge to edge however many lines a book posts. Read from the price, which
 * anyone can convert, never from the model's own chance.
 */
export function fieldShares(market) {
  const rows = shownRows(market);
  const total = rows.reduce((s, r) => s + (r.implied ?? 0), 0);
  return rows.map((r) => ({ rosterId: r.rosterId, share: total > 0 ? (r.implied ?? 0) / total : 1 / rows.length }));
}
