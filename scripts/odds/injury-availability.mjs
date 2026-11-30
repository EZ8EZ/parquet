/**
 * Injury-aware availability for the roster-strength backtest (D151, step 3).
 *
 *   AVAIL=injury node scripts/odds/roster_backtest.mjs
 *
 * A player listed Out on the latest official NBA injury report before `asOf` (the report of his
 * team's last game before that date, on which he did not play) gets his expected share of the
 * remaining team games from his injury category's absence-spell curve, conditioned on the games he
 * has already missed since the first Out listing of this spell:
 *
 *   share = q_normal x (1/G) x sum_{j=1..G} P(back within j more games | already missed s)
 *         = q_normal x (1/G) x sum_{j=1..G} [1 - P(missed >= s + j) / P(missed >= s)]
 *
 * q_normal is his 40-row play rate as of the day the spell began (the lock engine's rule, before
 * the absence dragged it down); G his team's games left in the fantasy regular season (60 if not
 * given). Everyone else keeps the streak rule (roster-strength.mjs streakQ).
 *
 * The curves are Kaplan-Meier over games missed, built here the way scripts/injury/build-dataset.mjs
 * builds lib/injury/absenceSpells.data.js (first Out listing on that day's own-game report to the
 * first game played; open spells at a season's end censored), but from the seasons other than the
 * one being predicted, so a held-out season never sees its own spells. A category with fewer than
 * MIN_SPELLS spells in those seasons uses the pooled curve.
 *
 * Reads scripts/lockin/cache/injury/reports.jsonl (gitignored, written by build-dataset.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXCLUDED_CATEGORIES, TEAM_ABBR } from "../../lib/injury/officialReport.js";
import { streakQ } from "./roster-strength.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const REPORTS = path.join(ROOT, "scripts/lockin/cache/injury/reports.jsonl");
const NBA_TEAMS = new Set(Object.values(TEAM_ABBR));
const MIN_SPELLS = 25;
const HORIZON = 60;

/** Own-day report rows that count (not G League, suspension, coach's decision): date -> pid -> row. */
export function loadOutListings(file = REPORTS) {
  const byDate = new Map();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    const r = JSON.parse(line);
    if (!r.sleeperId || r.gameDate !== r.reportDate || EXCLUDED_CATEGORIES.has(r.category)) continue;
    if (!byDate.has(r.reportDate)) byDate.set(r.reportDate, new Map());
    const m = byDate.get(r.reportDate);
    if (!m.has(r.sleeperId)) m.set(r.sleeperId, { status: r.status, category: r.category, reason: r.reason });
  }
  return byDate;
}

/** Every Out spell in the logs of players ever listed: { pid, season, category, missed, censored }. */
export function buildSpells(listings, logOf) {
  const pids = new Set();
  for (const m of listings.values()) for (const [pid, r] of m) if (r.status === "Out") pids.add(pid);
  const spells = [];
  for (const pid of pids) {
    const log = logOf(pid).filter((g) => g.complete && NBA_TEAMS.has(g.team));
    let open = null;
    const close = (censored) => { spells.push({ ...open, censored }); open = null; };
    for (const g of log) {
      if (open && g.season !== open.season) close(true);
      const row = listings.get(g.date)?.get(pid);
      if (!open && row?.status === "Out") open = { pid, season: g.season, category: row.category, missed: 0 };
      if (!open) continue;
      if (g.sp > 0) close(false);
      else open.missed++;
    }
    if (open) close(true);
  }
  return spells;
}

/** Kaplan-Meier: atLeast[t] = P(missed >= t), t = 0..maxT (held flat past the last observation). */
export function kmAtLeast(list, maxT = 120) {
  const atLeast = [1];
  let S = 1; // P(missed > t-1) = P(missed >= t)
  for (let t = 0; t < maxT; t++) {
    const atRisk = list.filter((x) => x.missed >= t).length;
    const d = list.filter((x) => x.missed === t && !x.censored).length;
    if (atRisk) S *= 1 - d / atRisk;
    atLeast.push(S); // index t+1: P(missed >= t+1)
  }
  return atLeast;
}

/** Expected share of the next G games played after `s` games missed, back at rate qNormal. */
export function shareFromCurve(atLeast, s, G, qNormal) {
  const at = (t) => atLeast[Math.min(t, atLeast.length - 1)];
  const base = at(s);
  if (!(base > 0)) return 0;
  let back = 0;
  for (let j = 1; j <= G; j++) back += 1 - at(s + j) / base;
  return qNormal * (back / G);
}

/**
 * His current absence before `asOf`: the trailing run of team games without playing.
 * -> { run, startDate, rows } (rows = the run's games, oldest first)
 */
export function currentAbsence(log, asOf) {
  const done = log.filter((g) => g.complete && g.date < asOf);
  let i = done.length;
  while (i > 0 && !(done[i - 1].sp > 0)) i--;
  const rows = done.slice(i);
  return { run: rows.length, startDate: rows[0]?.date ?? null, rows, last: done.at(-1) ?? null };
}

/** His play rate before the current absence began (the engine's 40-row rule). */
export function normalRate(E, log, asOf) {
  const { startDate } = currentAbsence(log, asOf);
  return E.playProbability(log, startDate || asOf).value;
}

/**
 * makeAvailability(E, { table, logOf, listings?, gamesLeft? }) -> (pid, log, asOf) => q
 * `gamesLeft(team, asOf)`: his team's games left in the fantasy regular season (default 60).
 * `stats` (optional object) counts how many players took the injury rule, by category.
 */
export function makeAvailability(E, { table, logOf, listings = loadOutListings(), gamesLeft = null, stats = null }) {
  const streak = streakQ(E, table);
  const spells = buildSpells(listings, logOf);
  const curves = new Map(); // `${season}|${category}` -> atLeast
  const curveFor = (season, category) => {
    const key = `${season}|${category}`;
    if (!curves.has(key)) {
      const train = spells.filter((x) => x.season !== season);
      const own = train.filter((x) => x.category === category);
      curves.set(key, kmAtLeast(own.length >= MIN_SPELLS ? own : train));
    }
    return curves.get(key);
  };
  return (pid, log, asOf) => {
    const a = currentAbsence(log, asOf);
    const lastRow = a.rows.at(-1);
    // listed Out on the report of his team's last game before asOf, and did not play in it
    if (!lastRow || listings.get(lastRow.date)?.get(pid)?.status !== "Out") return streak(pid, log, asOf);
    const season = lastRow.season;
    const spellRows = a.rows.filter((g) => g.season === season);
    const first = spellRows.findIndex((g) => listings.get(g.date)?.get(pid)?.status === "Out");
    const s = spellRows.length - first;
    const category = listings.get(spellRows[first].date).get(pid).category;
    const G = Math.max(1, gamesLeft ? gamesLeft(lastRow.team, asOf) : HORIZON);
    const q = shareFromCurve(curveFor(season, category), s, G, E.playProbability(log, a.startDate).value);
    if (stats) {
      stats.n = (stats.n || 0) + 1;
      (stats.byCategory ||= {})[category] = (stats.byCategory[category] || 0) + 1;
      (stats.rows ||= []).push({ pid, asOf, category, s, G, q: Math.round(q * 1000) / 1000, streakQ: Math.round(streak(pid, log, asOf) * 1000) / 1000 });
    }
    return q;
  };
}
