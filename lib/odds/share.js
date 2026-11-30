/**
 * The odds board as something to paste or post (D145): one market as plain text, and the
 * layout a shared image uses. Pure, so the component and the tests share one wording.
 */

const pct = (x) => (x < 0.005 ? "<1%" : `${Math.round(x * 100)}%`);
const dateText = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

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
 *   The Terror Twins   +300
 *   ...
 */
export function marketText(board, market, { url = null } = {}) {
  const w = Math.max(...market.rows.map((r) => r.team.length));
  const lines = market.rows.map((r) => `${r.team.padEnd(w)}  ${r.odds.padStart(6)}`);
  return [
    marketHeading(board, market),
    market.subtitle,
    asOfText(board),
    "",
    ...lines,
    "",
    `Book ${pct(market.overround)} · for fun among league-mates, no wagers taken${url ? ` · ${url}` : ""}`,
  ].join("\n");
}

/** What a share image draws: heading, sub-lines and one row per team. */
export function marketImageLayout(board, market) {
  return {
    heading: marketHeading(board, market),
    sub: [market.subtitle, asOfText(board)],
    rows: market.rows.map((r) => ({ team: r.team, odds: r.odds, implied: pct(r.implied) })),
    footer: `Book ${pct(market.overround)} · for fun among league-mates, no wagers taken · Parquet`,
  };
}
