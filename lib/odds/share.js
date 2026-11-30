/**
 * The odds board as something to paste or post (D145): one market as plain text, and the
 * layout a shared image uses. Pure, so the component and the tests share one wording.
 */

const dateText = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

/** The rows a market lists: the top `show` (D149: this season's title and the 1 seed show 10), else all. */
export function shownRows(market) {
  return market.show ? market.rows.slice(0, market.show) : market.rows;
}

/** The heading line both formats use: "NSL Fantasy Hoops · 2026 champion". */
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
 *   NSL Fantasy Hoops · 2026 champion
 *   Lines as of Nov 30, after week 6
 *
 *   5-Year Plan         +450
 *   ...
 */
export function marketText(board, market, { url = null } = {}) {
  const rows = shownRows(market);
  const w = Math.max(...rows.map((r) => r.team.length));
  const lines = rows.map((r) => `${r.team.padEnd(w)}  ${r.odds.padStart(6)}`);
  return [marketHeading(board, market), asOfText(board), "", ...lines, ...(url ? ["", url] : [])].join("\n");
}

/**
 * What a share image draws (D148: nothing but the board): a small kicker (league, when),
 * the market's title, and one row per team with its odds.
 */
export function marketImageLayout(board, market) {
  const when = board.afterWeek ? `After week ${board.afterWeek}` : dateText(board.asOf);
  return {
    kicker: [board.league, when].filter(Boolean).join(" · "),
    heading: market.title,
    rows: shownRows(market).map((r) => ({ team: r.team, odds: r.odds })),
  };
}
