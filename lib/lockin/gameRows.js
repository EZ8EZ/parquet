/**
 * The last-15 games as rows, one stat each, every row sharing the same columns (D267). Stacked bars
 * let only the bottom part be compared from game to game; a row each gives every stat its own floor.
 */
const r1 = (x) => Math.round(x * 10) / 10;
const avgOf = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const SHORT = 5; // minutes under his average that make a short night
const BEST = 5;

const STATS = [
  { key: "score", label: "Score", of: (g) => g.fp, digits: 1 },
  { key: "pts", label: "Points", of: (g) => g.box?.pts, unit: "points" },
  { key: "reb", label: "Rebounds", of: (g) => g.box?.reb, unit: "rebounds" },
  { key: "ast", label: "Assists", of: (g) => g.box?.ast, unit: "assists" },
  { key: "stocks", label: "Stl + blk", of: (g) => (g.box ? (g.box.stl ?? 0) + (g.box.blk ?? 0) : null), unit: "steals and blocks" },
  { key: "to", label: "Turnovers", of: (g) => (g.box ? (g.box.to ?? 0) : null), cost: true },
];
const MINUTES = [
  { key: "minutes", label: "Minutes", of: (g) => g.minutes, digits: 1 },
  { key: "score", label: "Score", of: (g) => g.fp, digits: 1 },
  { key: "rate", label: "Per minute", of: (g) => (g.minutes > 0 ? g.fp / g.minutes : null), digits: 2 },
];

function rowOf(def, games) {
  const raw = games.map((g) => def.of(g));
  // a box score leaves out a category he had none of
  const values = raw.map((v, i) => (Number.isFinite(v) ? v : games[i].box && def.unit ? 0 : null));
  const known = values.filter((v) => v != null);
  if (!known.length || known.every((v) => v === 0)) return null;
  const avg = avgOf(known);
  const max = Math.max(...known);
  const text = (v) => (v == null ? "\u2013" : v.toFixed(def.digits ?? 0));
  return {
    key: def.key,
    label: def.label,
    avgText: avg.toFixed(def.digits === 2 ? 2 : 1),
    avgPct: r1((avg / max) * 100),
    cells: values.map((v) => ({ pct: v == null ? 0 : r1((Math.max(0, v) / max) * 100), text: text(v), above: !def.cost && v != null && v > avg + 1e-9 })),
  };
}

/** Which stats his best five games had more of than the rest, in real counts. Null under ten games. */
export function bestGames(games) {
  const boxed = (games || []).filter((g) => g.box);
  if (boxed.length < 2 * BEST) return null;
  const sorted = [...boxed].sort((a, b) => b.fp - a.fp);
  const worth = { pts: 0.5, reb: 1, ast: 1, stocks: 2 }; // only to order the stats, never shown
  const gaps = STATS.filter((s) => s.unit)
    .map((s) => ({ unit: s.unit, key: s.key, gap: avgOf(sorted.slice(0, BEST).map((g) => s.of(g) ?? 0)) - avgOf(sorted.slice(BEST).map((g) => s.of(g) ?? 0)) }))
    .filter((x) => x.gap >= 0.5)
    .sort((a, b) => b.gap * worth[b.key] - a.gap * worth[a.key])
    .slice(0, 2);
  return gaps.length ? `His ${BEST} best games: ${gaps.map((x) => `+${x.gap.toFixed(1)} ${x.unit}`).join(", ")} over the other ${sorted.length - BEST}.` : null;
}

/** The nights he played well under his usual minutes, named, with the margin when it was a blowout. */
export function shortNights(games, dateText = (d) => d) {
  const mins = (games || []).filter((g) => Number.isFinite(g.minutes));
  if (!mins.length) return null;
  const avg = avgOf(mins.map((g) => g.minutes));
  const short = mins.filter((g) => g.minutes <= avg - SHORT).reverse();
  if (!short.length) return "No short nights.";
  const one = (g) => `${dateText(g.date)} ${g.away ? "at" : "vs"} ${g.opponent}, ${g.minutes.toFixed(1)} min${Math.abs(g.margin ?? 0) >= 20 ? ` (${g.margin > 0 ? "won" : "lost"} by ${Math.abs(g.margin)})` : ""}`;
  return `Short ${short.length === 1 ? "night" : "nights"}: ${short.slice(0, 2).map(one).join("; ")}${short.length > 2 ? `; ${short.length - 2} more` : ""}.`;
}

export function gameRows(games, dateText) {
  const list = games || [];
  const build = (defs) => defs.map((d) => rowOf(d, list)).filter(Boolean);
  const stats = list.some((g) => g.box) ? build(STATS) : [];
  return { stats: { rows: stats, note: bestGames(list) }, minutes: { rows: build(MINUTES), note: shortNights(list, dateText) } };
}
