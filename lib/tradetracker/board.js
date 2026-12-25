/**
 * The parts of the trade tracker that run on the phone (D282): orders, labels, chart heights. Imports nothing, so
 * the page does not carry the pricing model.
 */
export const seasonLabel = (s) => `${s}-${String(Number(s) + 1).slice(2)}`;

/** A swing smaller than this is not worth a headline (line.js calls the same gap even). */
export const SMALL = 100;

/** The list's orders. `of` is null for a trade the order cannot place; those are left out. */
export const SORTS = [
  { key: "now", label: "Lopsided now", of: (l) => l.now.by },
  { key: "then", label: "Lopsided then", of: (l) => l.then?.by ?? null },
  { key: "swing", label: "Biggest swing", of: (l) => l.swing?.by ?? null },
  { key: "size", label: "Biggest deals", of: (l) => l.size },
  { key: "new", label: "Newest", of: (l, at) => at },
];

/** rows: [{ at, season, line }] -> the rows this order can place, first first. */
export function sortTrades(rows, key) {
  const { of } = SORTS.find((s) => s.key === key) ?? SORTS[0];
  return rows
    .map((r) => [r, of(r.line, r.at)])
    .filter(([, v]) => v != null)
    .sort((a, b) => b[1] - a[1] || b[0].at - a[0].at)
    .map(([r]) => r);
}

/** A place on the chart, 0 to 100 from the bottom: square root, so a small deal still shows a side beside a huge one. */
export const heightOf = (net, max) => Math.round((50 + 46 * Math.sign(net) * Math.sqrt(Math.min(1, Math.abs(net) / (max || 1)))) * 10) / 10;

/** What a side got in a few words: the dearest first, a drafted pick by who it became. */
export function gotShort(side, max = 3) {
  if (!side.got.length) return "nothing on record";
  const names = side.got.map((a) => a.became ?? a.name);
  return names.slice(0, max).join(", ") + (names.length > max ? ` +${names.length - max}` : "");
}
