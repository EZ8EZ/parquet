/**
 * How soft each opponent is (D268): fantasy points allowed to everyone, in this league's scoring, and
 * pace. scripts/numbers/make-matchups.mjs builds the file every morning; the page only reads it.
 *
 * Measured on 45,166 games (2021-26): the five softest opponents gave up 2.2 points more than the five
 * toughest, after a player's own forecast. Rank against his position never beat this, so it is not here.
 * It stays a fact beside the forecast: out of sample it helped in 2025 and not measurably in 2026.
 */
export const MATCHUPS = Object.freeze({
  // share of a player's forecast that moves for each point an opponent allows above the league average
  perPoint: 0.0071,
  // an early-season gap is pulled toward average: at 12 games it counts half
  prior: 12,
  minGames: 10,
  // under half a point either way is a neutral matchup
  even: 0.5,
});

/** The box-score categories a team's own row carries (double-doubles and fouls are a player's). */
const CATS = ["pts", "reb", "ast", "stl", "blk", "to", "tpm"];
export const NBA_TEAMS = "ATL BKN BOS CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS".split(" ");
export const isNbaTeam = (t) => NBA_TEAMS.includes(t);
/** An All-Star side: Sleeper files those games in players' logs under three-letter codes of their own (STP, WST, LBN). */
export const isExhibitionTeam = (t) => /^[A-Z]{3}$/.test(t ?? "") && !isNbaTeam(t);

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round = (x, k) => Math.round(x * 10 ** k) / 10 ** k;
const possessions = (s) => (s.fga ?? 0) + 0.44 * (s.fta ?? 0) - (s.oreb ?? 0) + (s.to ?? 0);

/** rows: Sleeper's team-game rows; complete: Set of finished game ids. -> { teams: { ABBR: row } } */
export function buildMatchups(rows, { complete, scoring }) {
  const given = new Map(NBA_TEAMS.map((t) => [t, []]));
  const pace = new Map(NBA_TEAMS.map((t) => [t, []]));
  const games = new Map();
  for (const r of rows) {
    if (!complete.has(r.game_id) || !isNbaTeam(r.team) || !isNbaTeam(r.opponent) || !r.stats) continue;
    const pair = games.get(r.game_id) ?? new Map();
    if (pair.has(r.team)) continue;
    games.set(r.game_id, pair.set(r.team, r.stats));
    given.get(r.opponent).push(CATS.reduce((t, k) => t + (scoring[k] ?? 0) * (r.stats[k] ?? 0), 0));
  }
  for (const pair of games.values()) {
    const both = [...pair.values()];
    const minutes = (both[0].sp ?? 0) / 14400; // 1 for a 48-minute game
    if (both.length !== 2 || !(minutes > 0)) continue;
    const p = mean(both.map(possessions)) / minutes;
    for (const t of pair.keys()) pace.get(t).push(p);
  }
  if (NBA_TEAMS.some((t) => !given.get(t).length || !pace.get(t).length)) return { teams: {} };
  const list = NBA_TEAMS.map((team) => ({ team, n: given.get(team).length, fp: mean(given.get(team)), pace: mean(pace.get(team)) }));
  const avg = mean(list.map((r) => r.fp));
  const rank = (key, dir) => new Map([...list].sort((a, b) => dir * (a[key] - b[key])).map((r, i) => [r.team, i + 1]));
  const tough = rank("fp", 1);
  const fast = rank("pace", -1);
  return {
    teams: Object.fromEntries(
      list.map((r) => [r.team, { n: r.n, fp: round(r.fp, 1), rank: tough.get(r.team), of: NBA_TEAMS.length, adj: round((MATCHUPS.perPoint * (r.fp - avg) * r.n) / (r.n + MATCHUPS.prior), 4), pace: round(r.pace, 1), paceRank: fast.get(r.team) }]),
    ),
  };
}

/** Why a matchups file cannot be used, or null. */
export function matchupsProblem(file, season = null) {
  if (!file || typeof file !== "object" || !file.teams) return "no teams";
  if (season != null && String(file.season) !== String(season)) return "another season";
  const rows = Object.entries(file.teams);
  if (rows.length !== NBA_TEAMS.length || rows.some(([t]) => !isNbaTeam(t))) return "not the 30 teams";
  for (const [t, r] of rows) if (![r.n, r.fp, r.rank, r.adj, r.pace, r.paceRank].every(Number.isFinite) || Math.abs(r.adj) > 0.25 || r.pace < 80 || r.pace > 125) return `bad row ${t}`;
  for (const k of ["rank", "paceRank"]) if (new Set(rows.map(([, r]) => r[k])).size !== NBA_TEAMS.length) return `${k} repeats`;
  return null;
}

/** The file as Map(team -> row), teams under ten games left out; empty when it cannot be used. */
export function matchupMap(file, season) {
  if (matchupsProblem(file, season)) return new Map();
  return new Map(Object.entries(file.teams).filter(([, r]) => r.n >= MATCHUPS.minGames));
}

/** What an opponent is worth to a player with this forecast: { tone, shift, text, short } or null. */
export function matchupFor(row, forecast) {
  if (!row || !Number.isFinite(forecast)) return null;
  const shift = round(row.adj * forecast, 1);
  const tone = Math.abs(shift) < MATCHUPS.even ? "neutral" : shift > 0 ? "soft" : "tough";
  const signed = `${shift > 0 ? "+" : "\u2212"}${Math.abs(shift).toFixed(1)}`;
  return { tone, shift, text: tone === "neutral" ? "neutral matchup" : `${tone} matchup, about ${signed}`, short: tone === "neutral" ? "neutral" : `${tone} ${signed}` };
}
