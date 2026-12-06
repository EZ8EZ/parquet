/**
 * The true max PF record the app shows (D182): the copy the weekly job keeps on the data branch
 * (maxpf/trueMaxPf.json, .github/workflows/maxpf.yml) joined with the copy bundled with the app, so
 * a week the job appended shows without a deploy and a backfill committed to main shows before the
 * job next runs. A missing or malformed kept copy falls back to the bundled one. Same pattern as the
 * odds board and the Numbers tab (D164, D166). Never throws.
 */
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";
import { unionRecords } from "./record.js";
import { seedCopies, standingsByGames } from "../lockin/standings.js";

const URL_ = process.env.PARQUET_MAXPF_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/maxpf/trueMaxPf.json";
const STANDINGS_BASE = process.env.PARQUET_STANDINGS_BASE || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/rosters";

async function getJson(url, revalidate) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000), next: { revalidate } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** The record for the page; cached 15 minutes; never throws. */
export async function loadMaxPf() {
  try {
    return unionRecords(TRUE_MAX_PF, await getJson(URL_, 900));
  } catch {
    return TRUE_MAX_PF;
  }
}

/**
 * The official season points through `week` for the season in play (D159: the seed's copies and the
 * snapshot job's by-games.json), as Map rosterId -> points, or null when no copy after that week is
 * kept. Lets the page show this season's banked total without the locked League tab's standings.
 */
export async function officialPointsThrough(season, leagueId, week) {
  try {
    const kept = await getJson(`${STANDINGS_BASE}/${season}/by-games.json`, 1800);
    const byGames = standingsByGames([...seedCopies(season, leagueId), ...Object.values(kept && typeof kept === "object" ? kept : {})]);
    const rows = byGames.get(week);
    return rows ? new Map(rows.map((r) => [r.roster_id, r.fpts])) : null;
  } catch {
    return null;
  }
}
