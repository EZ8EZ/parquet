/**
 * OFFICIAL TOTALS FROM THE STANDINGS (D159). Sleeper re-serves finished lock-in weeks with recomputed
 * banked scores, but its season points (fpts) stay what its app shows as each week's final (week 6:
 * roster 6 165.5, roster 4 213). So the change in a roster's fpts between two standings copies is
 * the exact total it banked over the weeks between them, even when no copy of those weeks' slots
 * survives.
 *
 * Copies come from the snapshot job (`snapshots/rosters/{season}/by-games.json` on the data branch)
 * and from STANDINGS_SEED (the copies read before it kept them). A copy is filed by games played.
 */
import { STANDINGS_SEED } from "./standingsSeed.data.js";

const gamesOf = (rows) => Math.max(0, ...rows.map((r) => (r.wins ?? 0) + (r.losses ?? 0) + (r.ties ?? 0)));

/** Map games played -> slim standings rows, from any number of copies (the later copy of a count wins). */
export function standingsByGames(copies) {
  const out = new Map();
  for (const c of copies || []) {
    const rows = Array.isArray(c) ? c : c?.rosters;
    if (!Array.isArray(rows) || !rows.length) continue;
    out.set(gamesOf(rows), rows);
  }
  return out;
}

/** The seed's copies for a season and league (empty for any other). */
export function seedCopies(season, leagueId) {
  return STANDINGS_SEED.season === String(season) && (!leagueId || STANDINGS_SEED.leagueId === String(leagueId)) ? STANDINGS_SEED.copies : [];
}

/**
 * Runs of finished weeks with an official total: consecutive standings counts (0 is the season's
 * start) give [{ from, to }] covering weeks from..to. Only weeks up to `lastWeek`.
 */
export function officialRuns(byGames, lastWeek) {
  const gs = [0, ...[...byGames.keys()].filter((g) => g >= 1 && g <= lastWeek)].sort((a, b) => a - b);
  const runs = [];
  for (let i = 1; i < gs.length; i++) runs.push({ from: gs[i - 1] + 1, to: gs[i] });
  return runs;
}

/** A roster's official banked total over weeks from..to, or null without both standings copies. */
export function officialTotal(byGames, rosterId, from, to) {
  const after = byGames.get(to)?.find((r) => r.roster_id === Number(rosterId));
  if (!after) return null;
  if (from <= 1) return after.fpts;
  const before = byGames.get(from - 1)?.find((r) => r.roster_id === Number(rosterId));
  return before ? Math.round((after.fpts - before.fpts) * 100) / 100 : null;
}
