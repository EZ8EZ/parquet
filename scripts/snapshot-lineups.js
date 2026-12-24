/**
 * LINEUP SNAPSHOTS - capture the current week's lock-in lineups, because Sleeper does
 * not keep them.
 *
 *   node scripts/snapshot-lineups.js
 *
 * Sleeper's API exposes neither lock state nor mid-week lineup changes in lock-in mode,
 * and neither can be recovered later. Whether managers rotate starters mid-week is the
 * open question in the lock/hold backtest, and only periodic copies of
 * `GET /v1/league/{id}/matchups/{week}` can answer it. This script takes one such copy.
 * It is run hourly by .github/workflows/snapshot-lineups.yml on a `data` branch;
 * nothing in the app reads these files yet.
 *
 * What it does:
 *  1. week and season from `GET /v1/state/nba`;
 *  2. that week's matchups for the league (one request, ~8 KB, every roster);
 *  3. writes `{dir}/{season}/week-{NN}/{timestamp}.json` with the raw payload plus
 *     `fetchedAt`, `season`, `week`, `leagueId`, unless the payload is identical to the
 *     most recent snapshot for that week (quiet hours produce no file).
 *
 * D154 also keeps the standings (`{rostersRoot}/{season}/{timestamp}.json`, slim: wins, losses,
 * ties, fpts per roster, written when they change) and keeps copying the week before until a copy
 * matches the week's totals from the standings; that copy becomes its `latest.json` with
 * `certified: true` (Sleeper's later re-served copies never match).
 *
 * Exit codes: 0 = wrote a file, skipped an identical payload, or out of season (no
 * matchups); 1 = HTTP failure or a payload that does not match the expected shape.
 * Writes go to a temp file and are renamed into place, so a failure never leaves a
 * partial snapshot.
 *
 * Env: SLEEPER_LEAGUE_ID (default: the app's own default, lib/providers/defaults.js),
 * SNAPSHOT_DIR (default `snapshots/lineups`), SNAPSHOT_WEEK (override the state week).
 *
 * Plain node 22: global fetch, no dependencies, so the workflow needs no install.
 * Timestamps are ISO 8601 basic format (20261116T014500Z): sortable, and free of the
 * colons that some filesystems refuse.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DEFAULT_SLEEPER_LEAGUE_ID } from "../lib/providers/defaults.js";
import { buildStints } from "../lib/lockin/stints.js";

const API = "https://api.sleeper.app/v1";
const TIMEOUT_MS = 15_000;

export class SnapshotError extends Error {}

/** `2026-11-16T01:45:00.123Z` -> `20261116T014500Z` */
export function stampOf(date) {
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/** Directory for one week's snapshots. */
export function weekDir(root, season, week) {
  return join(root, String(season), `week-${String(week).padStart(2, "0")}`);
}

/** Full path of one snapshot file. */
export function snapshotPath(root, season, week, date) {
  return join(weekDir(root, season, week), `${stampOf(date)}.json`);
}

/**
 * The matchups payload, checked for the fields the backtest depends on. Sleeper returns
 * `null` or `[]` for a week that does not exist; both mean "nothing to snapshot".
 * @returns {Array<object>|null} null when there are no matchups
 */
export function validateMatchups(json) {
  if (json == null) return null;
  if (!Array.isArray(json)) throw new SnapshotError("matchups payload is not an array");
  if (json.length === 0) return null;
  json.forEach((m, i) => {
    const where = `matchups[${i}]`;
    if (m === null || typeof m !== "object") throw new SnapshotError(`${where} is not an object`);
    if (typeof m.roster_id !== "number") throw new SnapshotError(`${where}.roster_id is not a number`);
    for (const key of ["starters", "players"]) {
      const v = m[key];
      if (v != null && !(Array.isArray(v) && v.every((x) => typeof x === "string")))
        throw new SnapshotError(`${where}.${key} is not an array of player ids`);
    }
    const sp = m.starters_points;
    if (sp != null && !(Array.isArray(sp) && sp.every((x) => typeof x === "number")))
      throw new SnapshotError(`${where}.starters_points is not an array of numbers`);
  });
  return json;
}

/** The state endpoint's week and season. */
export function validateState(json) {
  if (!json || typeof json !== "object") throw new SnapshotError("state payload is not an object");
  const week = Number(json.week);
  const season = json.season;
  if (!Number.isInteger(week)) throw new SnapshotError("state.week is not an integer");
  if (typeof season !== "string" || !/^\d{4}$/.test(season))
    throw new SnapshotError("state.season is not a year");
  return { week, season, seasonType: json.season_type ?? null };
}

const STAMPED = /^\d{8}T\d{6}Z\.json$/;

/** Most recent snapshot file in a week directory, or null (`latest.json` is not a snapshot). */
export function latestSnapshot(dir) {
  let names;
  try {
    names = readdirSync(dir).filter((n) => STAMPED.test(n));
  } catch {
    return null;
  }
  if (!names.length) return null;
  names.sort();
  return join(dir, names[names.length - 1]);
}

/** True when `payload` equals the payload stored in `file` (serialized byte for byte). */
export function sameAsSnapshot(file, payload) {
  if (!file) return false;
  try {
    const prev = JSON.parse(readFileSync(file, "utf8"));
    return JSON.stringify(prev.payload) === JSON.stringify(payload);
  } catch {
    return false; // unreadable previous file: write a fresh one rather than skip
  }
}

/** Write atomically: temp file in the same directory, then rename. */
export function writeSnapshot(path, record, body = JSON.stringify(record, null, 2) + "\n") {
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, body);
  renameSync(tmp, path);
}

/**
 * D147: `latest.json` in a week's directory is a copy of its newest snapshot, so a reader can
 * fetch one fixed URL (raw.githubusercontent.com/.../data/<root>/<season>/week-NN/latest.json)
 * without listing the directory. Once the week is over it is the week as it stood live, before
 * Sleeper re-serves past weeks with recomputed banked points. Returns true when it changed.
 */
export function refreshLatest(dir, { totals = null } = {}) {
  const names = stampedIn(dir);
  if (!names.length) return false;
  // D154: with the week's certified totals, the newest copy that matches them; else the newest
  // copy taken while it was the current week (a copy read after the week ended may already be
  // Sleeper's re-served version, so it counts only once the totals certify it)
  const read = (n) => JSON.parse(readFileSync(join(dir, n), "utf8"));
  let pick = [...names].reverse().find((n) => read(n).live !== false) ?? null;
  let certified = false;
  if (totals) {
    const match = [...names].reverse().find((n) => matchesTotals(JSON.parse(readFileSync(join(dir, n), "utf8")).payload, totals));
    if (match) {
      pick = match;
      certified = true;
    }
  }
  if (!pick) return false;
  const record = { ...read(pick), certified };
  const target = join(dir, "latest.json");
  try {
    if (readFileSync(target, "utf8") === JSON.stringify(record, null, 2) + "\n") return false;
  } catch {
    // no latest.json yet
  }
  writeSnapshot(target, record);
  return true;
}

function stampedIn(dir) {
  try {
    return readdirSync(dir).filter((n) => STAMPED.test(n)).sort();
  } catch {
    return [];
  }
}

/** The standings fields of the rosters payload: [{ roster_id, wins, losses, ties, fpts }]. */
export function slimRosters(json) {
  if (!Array.isArray(json) || !json.length) throw new SnapshotError("rosters payload is not a non-empty array");
  return json
    .map((r) => {
      const st = r?.settings ?? {};
      if (typeof r?.roster_id !== "number") throw new SnapshotError("rosters[].roster_id is not a number");
      return { roster_id: r.roster_id, wins: st.wins ?? 0, losses: st.losses ?? 0, ties: st.ties ?? 0, fpts: Math.round(((st.fpts ?? 0) + (st.fpts_decimal ?? 0) / 100) * 100) / 100 };
    })
    .sort((a, b) => a.roster_id - b.roster_id);
}

const gamesOf = (rows) => Math.max(...rows.map((r) => r.wins + r.losses + r.ties));

/**
 * D154: each roster's points for week `week`, from two standings copies: the last one after
 * week - 1 was scored and the last one after `week` was (games played tells them apart). The
 * standings agree read after read where past matchups do not, so these totals certify a copy of
 * the week as final and genuine. -> Map roster_id -> points, or null without both copies.
 */
export function weekTotals(standings, week) {
  const at = (g) => [...standings].reverse().find((s) => gamesOf(s) === g) ?? null;
  const before = week === 1 ? null : at(week - 1);
  const after = at(week);
  if (!after || (week > 1 && !before)) return null;
  const prev = new Map((before ?? []).map((r) => [r.roster_id, r.fpts]));
  return new Map(after.map((r) => [r.roster_id, Math.round((r.fpts - (prev.get(r.roster_id) ?? 0)) * 100) / 100]));
}

/** True when every roster's `points` in a matchups payload equals its certified total (to 0.05). */
export function matchesTotals(payload, totals) {
  if (!Array.isArray(payload) || !totals) return false;
  return payload.every((m) => totals.has(m.roster_id) && Math.abs((m.points ?? 0) - totals.get(m.roster_id)) < 0.05);
}

async function getJson(fetchImpl, url) {
  let res;
  try {
    res = await fetchImpl(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new SnapshotError(`${url}: request failed (${err?.name ?? "error"}: ${err?.message ?? err})`);
  }
  if (!res.ok) throw new SnapshotError(`${url}: HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new SnapshotError(`${url}: response is not JSON`);
  }
}

/**
 * One snapshot run. Returns what happened; throws SnapshotError on failure.
 * @returns {Promise<{ status: "written"|"identical"|"no-matchups", path?: string, season?: string, week?: number }>}
 */
export async function snapshot({
  leagueId = process.env.SLEEPER_LEAGUE_ID || DEFAULT_SLEEPER_LEAGUE_ID,
  root = process.env.SNAPSHOT_DIR || "snapshots/lineups",
  rostersRoot = process.env.SNAPSHOT_ROSTERS_DIR || join(root, "..", "rosters"),
  weekOverride = process.env.SNAPSHOT_WEEK,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
} = {}) {
  const state = validateState(await getJson(fetchImpl, `${API}/state/nba`));
  const week = weekOverride ? Number(weekOverride) : state.week;
  if (!(week >= 1)) return { status: "no-matchups", season: state.season, week };
  const payload = validateMatchups(
    await getJson(fetchImpl, `${API}/league/${leagueId}/matchups/${week}`),
  );
  if (!payload) return { status: "no-matchups", season: state.season, week };
  // D154: the standings with every run (written when they change), the record that certifies
  // a week's copy; and the week before keeps being copied until a copy matches its totals
  const standingsDir = join(rostersRoot, state.season);
  const standings = slimRosters(await getJson(fetchImpl, `${API}/league/${leagueId}/rosters`));
  const history = readStandings(standingsDir);
  if (!history.length || JSON.stringify(history.at(-1)) !== JSON.stringify(standings)) {
    mkdirSync(standingsDir, { recursive: true });
    writeSnapshot(join(standingsDir, `${stampOf(now())}.json`), { fetchedAt: now().toISOString(), season: state.season, rosters: standings });
    history.push(standings);
  }
  // D159: one file the app can read: the latest standings copy for each number of games played
  const byGames = {};
  for (const rows of history) byGames[gamesOf(rows)] = rows;
  writeIfChanged(join(standingsDir, "by-games.json"), byGames);
  if (week > 1) {
    const prevDir = weekDir(root, state.season, week - 1);
    const totals = weekTotals(history, week - 1);
    const prevLatest = (() => {
      try {
        return JSON.parse(readFileSync(join(prevDir, "latest.json"), "utf8"));
      } catch {
        return null;
      }
    })();
    // only a week that was followed live, and only until a copy is certified
    if (!prevLatest?.certified && latestSnapshot(prevDir)) {
      const prev = validateMatchups(await getJson(fetchImpl, `${API}/league/${leagueId}/matchups/${week - 1}`));
      if (prev && !sameAsSnapshot(latestSnapshot(prevDir), prev)) {
        mkdirSync(prevDir, { recursive: true });
        const at = now();
        writeSnapshot(snapshotPath(root, state.season, week - 1, at), { fetchedAt: at.toISOString(), season: state.season, week: week - 1, leagueId, live: false, payload: prev });
      }
    }
    refreshLatest(prevDir, { totals });
  }
  // D157: every earlier week followed live gets its latest.json too (weeks before latest.json existed)
  for (let w = 1; w < week - 1; w++) {
    const d = weekDir(root, state.season, w);
    if (!existsSync(join(d, "latest.json"))) refreshLatest(d, { totals: weekTotals(history, w) });
  }
  const dir = weekDir(root, state.season, week);
  if (sameAsSnapshot(latestSnapshot(dir), payload)) {
    refreshLatest(dir);
    refreshStints(dir);
    return { status: "identical", season: state.season, week };
  }
  mkdirSync(dir, { recursive: true });
  const fetchedAt = now();
  const path = snapshotPath(root, state.season, week, fetchedAt);
  writeSnapshot(path, {
    fetchedAt: fetchedAt.toISOString(),
    season: state.season,
    week,
    leagueId,
    payload,
  });
  refreshLatest(dir);
  refreshStints(dir);
  return { status: "written", path, season: state.season, week };
}

/**
 * D168: `stints.json` in a week's directory: each roster's starter stints this week, from every
 * copy (lib/lockin/stints.js), so the app can tell a player who left the lineup and came back
 * (Sleeper drops his lock then and keeps his score). Returns true when it changed.
 */
export function refreshStints(dir) {
  const names = stampedIn(dir);
  if (!names.length) return false;
  const snaps = names.map((n) => {
    try {
      const j = JSON.parse(readFileSync(join(dir, n), "utf8"));
      return j.live === false ? null : j;
    } catch {
      return null;
    }
  });
  return writeIfChanged(join(dir, "stints.json"), buildStints(snaps.filter(Boolean)), { compact: true });
}

/** Write `record` as JSON unless the file already holds exactly that. */
function writeIfChanged(path, record, { compact = false } = {}) {
  const body = JSON.stringify(record, null, compact ? 0 : 2) + "\n";
  try {
    if (readFileSync(path, "utf8") === body) return false;
  } catch {
    // new file
  }
  writeSnapshot(path, record, body);
  return true;
}

/** Every standings copy for a season, oldest first, as slim rosters arrays. */
export function readStandings(dir) {
  return stampedIn(dir).map((n) => JSON.parse(readFileSync(join(dir, n), "utf8")).rosters);
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  snapshot().then(
    (r) => {
      if (r.status === "written") console.log(`wrote ${r.path}`);
      else if (r.status === "identical")
        console.log(`unchanged since the last snapshot of ${r.season} week ${r.week}; nothing written`);
      else console.log(`no matchups for ${r.season} week ${r.week}; nothing written`);
    },
    (err) => {
      console.error(`snapshot-lineups: ${err instanceof SnapshotError ? err.message : err?.stack ?? err}`);
      process.exit(1);
    },
  );
}
