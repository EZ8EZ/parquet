#!/usr/bin/env node
/**
 * Fetch the Sleeper responses the lock-in value study (D180) reads. Public, unauthenticated
 * endpoints only; no user token, no GraphQL. Responses are cached under
 * scripts/calibration/data/lockin-value/ (gitignored with the rest of data/). A response
 * already in the lock-in study's cache (LOCKIN_CACHE_DIR, scripts/lockin/README.md) is
 * copied from there instead of re-fetched, except the in-progress 2026 season, which is
 * always re-read once per run so the forward test sees this week's games.
 *
 *   node scripts/calibration/lockin-value/fetch.mjs
 *
 * What it reads:
 *   - /v1/projections/nba/regular/{2022..2026}   the point-in-time market (D116)
 *   - /v1/players/nba, /v1/league/{id}, /v1/league/{id}/rosters, /schedule/nba/regular/2026
 *   - /stats/nba/player/{id}?season={2021..2026}&grouping=week   per-game logs, for every
 *     player in any snapshot's top 300 by market rank and every player rostered today
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "../../..");
export const DATA = process.env.CALIB_DATA ?? path.join(ROOT, "scripts/calibration/data");
export const CACHE = path.join(DATA, "lockin-value");
const LOCKIN_CACHE = process.env.LOCKIN_CACHE_DIR ?? path.join(ROOT, "scripts/lockin/cache");
export const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
export const SNAPSHOTS = [2022, 2023, 2024, 2025, 2026];
export const LOG_SEASONS = [2021, 2022, 2023, 2024, 2025, 2026];
export const CURRENT = 2026;
export const POOL_TOP = 300;

export const key = (url) => url.replace(/^https?:\/\//, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 200);
export const logUrl = (pid, s) => `https://api.sleeper.app/stats/nba/player/${pid}?season_type=regular&season=${s}&grouping=week`;

/** Read a cached response (this study's cache, then the lock-in study's two caches). */
export function cached(url) {
  for (const dir of [CACHE, LOCKIN_CACHE, path.join(LOCKIN_CACHE, "opponent_responses")]) {
    const f = path.join(dir, key(url) + ".json");
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  }
  return undefined;
}

let last = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, { refresh = false } = {}) {
  const f = path.join(CACHE, key(url) + ".json");
  if (!refresh) {
    const hit = cached(url);
    if (hit !== undefined) return hit;
  }
  const wait = last + 120 - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { accept: "application/json" } });
      if (res.status === 429) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      const txt = await res.text();
      if (!res.ok) throw new Error(`${url} -> ${res.status}`);
      fs.writeFileSync(f, txt);
      return JSON.parse(txt);
    } catch (e) {
      if (attempt === 2) throw e;
      await sleep(1000);
    }
  }
}

/** The study's market snapshot for season y: projections keyed by player id. */
export function projections(y) {
  return JSON.parse(fs.readFileSync(path.join(DATA, `proj${y}.json`), "utf8"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  fs.mkdirSync(CACHE, { recursive: true });
  for (const y of SNAPSHOTS) {
    const f = path.join(DATA, `proj${y}.json`);
    if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(await get(`https://api.sleeper.app/v1/projections/nba/regular/${y}`)));
  }
  const players = await get("https://api.sleeper.app/v1/players/nba");
  await get(`https://api.sleeper.app/v1/league/${LEAGUE}`);
  const rosters = await get(`https://api.sleeper.app/v1/league/${LEAGUE}/rosters`, { refresh: true });
  await get(`https://api.sleeper.app/v1/league/${LEAGUE}/users`, { refresh: true });
  await get(`https://api.sleeper.app/schedule/nba/regular/${CURRENT}`, { refresh: true });
  const { marketRanks } = await import(path.join(ROOT, "lib/valuation/market.js"));
  const ids = new Set();
  for (const y of SNAPSHOTS) {
    const proj = projections(y);
    const rows = Object.entries(proj).map(([playerId, v]) => ({
      playerId,
      dynastyAdp: v?.adp_dynasty ?? null,
      redraftAdp: v?.adp_std ?? null,
      searchRank: v?.adp_std != null && v.adp_std < 999 ? v.adp_std : null,
    }));
    const { ranks } = marketRanks(rows);
    for (const [id, m] of ranks) if (m.rank <= POOL_TOP) ids.add(id);
  }
  for (const r of rosters) for (const id of r.players || []) if (id && id !== "0") ids.add(id);
  const todo = [];
  for (const id of ids) {
    if (!players[id]) continue;
    for (const s of LOG_SEASONS) todo.push([id, s]);
  }
  console.log(`players ${ids.size}, log requests ${todo.length} (cached ones are not re-fetched)`);
  let fetched = 0;
  let done = 0;
  for (const [id, s] of todo) {
    const url = logUrl(id, s);
    const fresh = s === CURRENT;
    const mine = fs.existsSync(path.join(CACHE, key(url) + ".json"));
    if (!fresh && cached(url) !== undefined) {
      done++;
      continue;
    }
    if (fresh && mine && process.env.REFETCH_CURRENT !== "1") {
      done++;
      continue;
    }
    await get(url, { refresh: true });
    fetched++;
    if (++done % 200 === 0) console.log(`  ${done}/${todo.length} (${fetched} fetched)`);
  }
  console.log(`done: ${fetched} fetched, ${todo.length - fetched} from cache`);
}
