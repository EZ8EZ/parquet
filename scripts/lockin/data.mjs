// Reads the study's cached Sleeper responses and normalises them through lib/lockin. No network.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** Repo root, so lib/lockin is imported from this checkout. */
export const WT = fileURLToPath(new URL("../../", import.meta.url)).replace(/\/$/, "");
const { indexSchedule, normalizeSeasonLog, mergeLogs } = await import(`${WT}/lib/lockin/normalize.js`);
/** The response cache fetch_all.cjs fills (not committed); outputs land here too. */
export const STUDY = process.env.LOCKIN_CACHE_DIR || fileURLToPath(new URL("./cache", import.meta.url));
const key = (url) => url.replace(/^https?:\/\//, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 200);
export const rd = (url) => {
  const f = path.join(STUDY, key(url) + ".json");
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : undefined;
};
// the opponent study's copies (2022-2026, opponent_data2.mjs), read only for seasons the study lacks
const rdWide = (url) => rd(url) ?? (() => { const f = path.join(STUDY, "opponent_responses", key(url) + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : undefined; })();
export const LG = { 2025: "1240499656799039488", 2026: "1347007735815766016" };
const WEEKS = { 2025: 23, 2026: 4 };
/**
 * seasons: the lock-in seasons to load (default the study's 2025 + 2026). Any other season
 * (2022-2024) comes from the opponent study's copies, with its league id from chain.json, every
 * player in its matchups added to the logs, and 2022 box scores loaded for history.
 */
export function loadStudyData({ seasons: wanted = ["2025", "2026"] } = {}) {
  const players = rd("https://api.sleeper.app/v1/players/nba");
  const uni = JSON.parse(fs.readFileSync(path.join(STUDY, "universe.json"), "utf8"));
  const league = rd(`https://api.sleeper.app/v1/league/${LG[2026]}`);
  const scoring = league.scoring_settings;
  const extra = wanted.filter((s) => !LG[s]);
  const read = extra.length ? rdWide : rd;
  const lg = { ...LG };
  if (extra.length) for (const c of JSON.parse(fs.readFileSync(path.join(STUDY, "chain.json"), "utf8")).chain) lg[c.season] ||= c.id;
  const matchups = {};
  const schedRaw = {};
  const sched = {};
  for (const s of [...new Set(["2025", "2026", ...wanted])]) {
    matchups[s] = {};
    for (let w = 1; w <= (WEEKS[s] || 23); w++) matchups[s][w] = read(`https://api.sleeper.app/v1/league/${lg[s]}/matchups/${w}`) || [];
    schedRaw[s] = read(`https://api.sleeper.app/schedule/nba/regular/${s}`) || [];
    sched[s] = indexSchedule(schedRaw[s], s);
  }
  const isComplete = (row) => {
    const g = sched[row.season]?.games.get(row.gameId);
    if (g) return g.status === "complete";
    return Number(row.season) < 2025;
  };
  const logs = {};
  const pids = new Set([...uni.rostered, ...uni.rotation]);
  for (const s of extra) for (const w in matchups[s]) for (const m of matchups[s][w]) for (const pid of m.players || []) pids.add(pid);
  const logSeasons = extra.length ? ["2022", "2023", "2024", "2025", "2026"] : ["2023", "2024", "2025", "2026"];
  for (const pid of pids) {
    const parts = [];
    for (const s of logSeasons) {
      const raw = read(`https://api.sleeper.app/stats/nba/player/${pid}?season_type=regular&season=${s}&grouping=week`);
      if (!raw) continue;
      parts.push(normalizeSeasonLog(raw, { playerId: pid, season: s, scoring, isComplete }));
    }
    if (parts.length) logs[pid] = mergeLogs(...parts);
  }
  return { players, uni, league, scoring, matchups, sched, schedRaw, logs };
}
