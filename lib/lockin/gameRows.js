/**
 * The last-15 games in columns (D267, D279): his score against the line, then a row a stat under it, and
 * the reasons a night was unusual, each of which picks out its games.
 */
const r1 = (x) => Math.round(x * 10) / 10;
const avgOf = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const SHORT = 5; // minutes under his average that make a short night
const BEST = 5;
const ENOUGH = 3; // games on each side before two averages are worth comparing

const STATS = [
  { key: "minutes", label: "Minutes", of: (g) => g.minutes, digits: 1 },
  { key: "pts", label: "Points", of: (g) => g.box?.pts, unit: "points" },
  { key: "reb", label: "Rebounds", of: (g) => g.box?.reb, unit: "rebounds" },
  { key: "ast", label: "Assists", of: (g) => g.box?.ast, unit: "assists" },
  { key: "stocks", label: "Stl + blk", of: (g) => (g.box ? (g.box.stl ?? 0) + (g.box.blk ?? 0) : null), unit: "steals and blocks" },
  { key: "to", label: "Turnovers", of: (g) => (g.box ? (g.box.to ?? 0) : null), cost: true },
];

function rowOf(def, games) {
  const raw = games.map((g) => def.of(g));
  // a box score leaves out a category he had none of
  const values = raw.map((v, i) => (Number.isFinite(v) ? v : games[i].box && def.unit ? 0 : null));
  const known = values.filter((v) => v != null);
  if (!known.length || known.every((v) => v === 0)) return null;
  const avg = avgOf(known);
  const max = Math.max(...known);
  return {
    key: def.key,
    label: def.label,
    avgText: avg.toFixed(1),
    avgPct: r1((avg / max) * 100),
    cells: values.map((v) => ({ pct: v == null ? 0 : r1((Math.max(0, v) / max) * 100), text: v == null ? "\u2013" : v.toFixed(def.digits ?? 0), above: !def.cost && v != null && v > avg + 1e-9 })),
  };
}

export const statRows = (games) => STATS.map((d) => rowOf(d, games || [])).filter(Boolean);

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

const has = (code) => (g) => (g.annotations || []).some((a) => a.code === code);

/**
 * Why a night might not count like the others: one entry a reason that fits some of the games but not
 * all, with the games it fits and what he scored in them. Two averages only with three games on each
 * side; fewer are listed. What happened, not a forecast.
 */
export function gameReasons(games, team = null) {
  const list = games || [];
  const mins = list.map((g) => g.minutes).filter(Number.isFinite);
  const usual = mins.length ? avgOf(mins) : null;
  const old = [...new Set(list.map((g) => g.team).filter((t) => t && team && t !== team))];
  const defs = [
    { key: "soft", label: "Soft opponent", is: (g) => g.matchup && g.matchup.rank > g.matchup.of - 10 },
    { key: "tough", label: "Tough opponent", is: (g) => g.matchup && g.matchup.rank <= 10 },
    { key: "out", label: "Teammate at his position out", is: (g) => (g.annotations || []).some((a) => a.code === "usual_starter_did_not_start" && a.samePosition) },
    { key: "blowout", label: "Blowout", is: has("blowout") },
    { key: "overtime", label: "Overtime", is: has("overtime") },
    { key: "more", label: "Extra minutes", is: has("minutes_jump") },
    { key: "short", label: "Short night", is: (g) => usual != null && Number.isFinite(g.minutes) && g.minutes <= usual - SHORT },
    { key: "old", label: `With ${old.join(", ")}`, is: (g) => old.includes(g.team) },
  ];
  return defs.flatMap(({ key, label, is }) => {
    const at = list.flatMap((g, i) => (is(g) ? [i] : []));
    if (!at.length || at.length === list.length) return [];
    const inn = at.map((i) => list[i].fp);
    const rest = list.filter((_, i) => !at.includes(i)).map((g) => g.fp);
    const text = inn.length >= ENOUGH && rest.length >= ENOUGH ? `${avgOf(inn).toFixed(1)} a game in these ${inn.length}, ${avgOf(rest).toFixed(1)} in the other ${rest.length}.` : `He scored ${inn.map((v) => v.toFixed(1)).join(inn.length === 2 ? " and " : ", ")}${inn.length < ENOUGH ? "" : `; only ${rest.length} other ${rest.length === 1 ? "game" : "games"}`}.`;
    return [{ key, label, at, text }];
  });
}
