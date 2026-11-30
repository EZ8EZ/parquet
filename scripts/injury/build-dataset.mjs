#!/usr/bin/env node
/*
 * Official NBA injury reports (cached by fetch-reports.mjs) -> measured results.
 *
 *   node scripts/injury/build-dataset.mjs
 *
 *  1. pdftotext -layout every cached PDF (text cached next to it, in ../txt/).
 *  2. Parse (lib/injury/officialReport.js), map names to Sleeper ids (lib/injury/names.js,
 *     with the team each candidate was on that day from his game log), and write every row
 *     to scripts/lockin/cache/injury/reports.jsonl.
 *  3. Join the report's own-day rows to Sleeper game logs (team-game rows, sp 0 = did not
 *     play) and write two small committed files:
 *       lib/injury/listingOutcomes.data.js  share who played, by listed status and season
 *       lib/injury/absenceSpells.data.js    games missed per Out spell, by injury category
 * No network. Reads scripts/lockin/cache (gitignored) only; never writes under lib/lockin.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/\/$/, "");
const CACHE = path.join(ROOT, "scripts/lockin/cache");
const INJ = path.join(CACHE, "injury");
const PDF = path.join(INJ, "pdf");
const TXT = path.join(INJ, "txt");

const { parseReportText, EXCLUDED_CATEGORIES, TEAM_ABBR } = await import(`${ROOT}/lib/injury/officialReport.js`);
// the 30 franchises; drops All-Star weekend rows (Sleeper logs Rising Stars / All-Star games
// under made-up team codes) from logs and schedules
const NBA_TEAMS = new Set(Object.values(TEAM_ABBR));
const { buildNameIndex } = await import(`${ROOT}/lib/injury/names.js`);
const N = await import(`${ROOT}/lib/lockin/normalize.js`);
const { loadAll } = await import(`${ROOT}/scripts/lockin/opponent_data2.mjs`);
const { SEASONS, seasonOf } = await import(`${ROOT}/scripts/injury/fetch-reports.mjs`);

const SEASON_LABEL = (s) => `${s}-${String(Number(s) + 1).slice(2)}`;
const STATUSES = ["Out", "Doubtful", "Questionable", "Probable", "Available", "Not listed"];

// ---------- 1. text ----------
fs.mkdirSync(TXT, { recursive: true });
const pdfs = fs.readdirSync(PDF).filter((f) => f.endsWith(".pdf")).sort();
for (const f of pdfs) {
  const out = path.join(TXT, f.replace(/\.pdf$/, ".txt"));
  if (!fs.existsSync(out) || fs.statSync(out).size === 0) execFileSync("pdftotext", ["-layout", path.join(PDF, f), out]);
}

// ---------- logs ----------
const { seasons } = loadAll();
const players = JSON.parse(fs.readFileSync(path.join(CACHE, "api.sleeper.app_v1_players_nba.json"), "utf8"));
const scoring = seasons["2026"].scoring;
const statsDirs = [path.join(CACHE, "opponent_responses"), CACHE];
const statsFile = (pid, s) => `api.sleeper.app_stats_nba_player_${pid}_season_type_regular_season_${s}_grouping_week.json`;
const pidsWithLogs = new Set();
for (const d of statsDirs) for (const f of fs.readdirSync(d)) { const m = f.match(/^api\.sleeper\.app_stats_nba_player_(\d+)_season_type_regular_season_\d+_grouping_week\.json$/); if (m) pidsWithLogs.add(m[1]); }

const logs = new Map(); // pid -> rows sorted by date (complete team games only)
for (const pid of pidsWithLogs) {
  const parts = [];
  for (const s of SEASONS.map((x) => x.season)) {
    const f = statsDirs.map((d) => path.join(d, statsFile(pid, s))).find((p) => fs.existsSync(p));
    if (!f) continue;
    const sc = seasons[s]?.sched;
    parts.push(N.normalizeSeasonLog(JSON.parse(fs.readFileSync(f, "utf8")), { playerId: pid, season: s, scoring, isComplete: (row) => { const g = sc?.games.get(row.gameId); return g ? g.status === "complete" : Number(s) < 2026; } }));
  }
  const log = N.mergeLogs(...parts).filter((r) => r.complete && NBA_TEAMS.has(r.team));
  if (log.length) logs.set(pid, log);
}
const byPidDate = new Map();
for (const [pid, log] of logs) byPidDate.set(pid, new Map(log.map((r) => [r.date, r])));
const byDate = new Map(); // date -> rows of every logged player whose team played
for (const log of logs.values()) for (const r of log) { if (!byDate.has(r.date)) byDate.set(r.date, []); byDate.get(r.date).push(r); }

function teamAtDate(pid, date) {
  const log = logs.get(pid);
  if (!log) return null;
  const exact = byPidDate.get(pid).get(date);
  if (exact) return exact.team;
  const s = seasonOf(date);
  let best = null, bestGap = Infinity;
  for (const r of log) {
    if (r.season !== s) continue;
    const gap = Math.abs(Date.parse(r.date) - Date.parse(date));
    if (gap < bestGap) { bestGap = gap; best = r; }
  }
  return best ? best.team : null;
}

// league-rostered players by season|week (weeks whose matchups are cached)
const rostered = new Map();
for (const [s, sd] of Object.entries(seasons)) for (const [w, ms] of Object.entries(sd.matchups)) {
  if (!ms.length) continue;
  rostered.set(`${s}|${w}`, new Set(ms.flatMap((m) => m.players || [])));
}

// ---------- 2. parse + match ----------
const idx = buildNameIndex(players);
const matchCache = new Map();
const reports = new Map(); // reportDate -> { rows (own-day), notSubmitted:Set(team) }
const jsonl = fs.createWriteStream(path.join(INJ, "reports.jsonl"));
const matchStats = { rows: 0, nonG: 0, nonGMatched: 0, byHow: {}, misses: new Map() };
for (const f of pdfs) {
  const reportDate = f.match(/(\d{4}-\d{2}-\d{2})/)[1];
  const parsed = parseReportText(fs.readFileSync(path.join(TXT, f.replace(/\.pdf$/, ".txt")), "utf8"));
  const own = [];
  for (const r of parsed.rows) {
    const key = `${r.player}|${r.teamAbbr}|${seasonOf(r.gameDate)}`;
    if (!matchCache.has(key)) matchCache.set(key, idx.match(r.player, r.teamAbbr, { teamAt: (id) => teamAtDate(id, r.gameDate) }));
    const m = matchCache.get(key);
    const row = { reportDate, reportedAt: parsed.reportedAt, file: f, ...r, sleeperId: m?.id ?? null, matchedBy: m?.how ?? null };
    jsonl.write(JSON.stringify(row) + "\n");
    matchStats.rows++;
    if (r.category !== "g-league") {
      matchStats.nonG++;
      if (m) { matchStats.nonGMatched++; matchStats.byHow[m.how] = (matchStats.byHow[m.how] || 0) + 1; }
      else matchStats.misses.set(`${r.player} (${r.teamAbbr})`, (matchStats.misses.get(`${r.player} (${r.teamAbbr})`) || 0) + 1);
    }
    if (r.gameDate === reportDate) own.push(row);
  }
  reports.set(reportDate, { file: f, rows: own, notSubmitted: new Set(parsed.notSubmitted.filter((x) => x.gameDate === reportDate).map((x) => x.teamAbbr)) });
}
await new Promise((r) => jsonl.end(r));

// ---------- coverage ----------
const coverage = {};
for (const { season, from, to } of SEASONS) {
  const sched = seasons[season]?.sched;
  const gameDays = new Set();
  if (sched && sched.games.size) for (const g of sched.games.values()) { if (g.date >= from && g.date <= to && NBA_TEAMS.has(g.home)) gameDays.add(g.date); }
  else for (const d of byDate.keys()) if (d >= from && d <= to) gameDays.add(d);
  const past = [...gameDays].filter((d) => d < new Date().toISOString().slice(0, 10)).sort();
  const fetched = past.filter((d) => reports.has(d));
  coverage[SEASON_LABEL(season)] = { gameDays: past.length, fetched: fetched.length, missing: past.filter((d) => !reports.has(d)) };
}

// ---------- 3a. listing outcomes ----------
const included = (row) => !EXCLUDED_CATEGORIES.has(row.category);
const blank = () => Object.fromEntries(STATUSES.map((s) => [s, { n: 0, played: 0 }]));
const out = { all: {}, rostered: {} };
const join = { listedIncluded: 0, unmatched: 0, noLogThatDay: 0, joined: 0, notListedSkippedNotSubmitted: 0 };
for (const [date, rep] of reports) {
  const s = seasonOf(date);
  if (!s) continue;
  const label = SEASON_LABEL(s);
  const listed = new Map(); // pid -> row (first included row)
  const listedAny = new Set(); // any row incl. G League etc.: those players are not "not listed"
  for (const r of rep.rows) {
    if (r.sleeperId) listedAny.add(r.sleeperId);
    if (!included(r)) continue;
    join.listedIncluded++;
    if (!r.sleeperId) { join.unmatched++; continue; }
    if (!listed.has(r.sleeperId)) listed.set(r.sleeperId, r);
  }
  for (const pid of listed.keys()) if (!byPidDate.get(pid)?.get(date)) join.noLogThatDay++;
  for (const g of byDate.get(date) || []) {
    let status;
    if (listed.has(g.playerId)) { status = listed.get(g.playerId).status; join.joined++; }
    else if (listedAny.has(g.playerId)) continue;
    else if (rep.notSubmitted.has(g.team)) { join.notListedSkippedNotSubmitted++; continue; }
    else status = "Not listed";
    const pops = ["all"];
    if (rostered.get(`${s}|${g.week}`)?.has(g.playerId)) pops.push("rostered");
    for (const p of pops) for (const k of [label, "pooled"]) {
      out[p][k] ||= blank();
      out[p][k][status].n++;
      if (g.sp > 0) out[p][k][status].played++;
    }
  }
}
const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const finish = (tbl) => Object.fromEntries(Object.entries(tbl).map(([k, v]) => [k, Object.fromEntries(STATUSES.map((s) => [s, { n: v[s].n, played: v[s].played, share: v[s].n ? round(v[s].played / v[s].n) : null }]))]));
const order = (o) => Object.fromEntries([...Object.keys(o).filter((k) => k !== "pooled").sort(), "pooled"].filter((k) => o[k]).map((k) => [k, o[k]]));

// ---------- 3b. absence spells ----------
const spells = [];
for (const [pid, log] of logs) {
  let open = null;
  const close = (censored) => { spells.push({ ...open, censored }); open = null; };
  for (let i = 0; i < log.length; i++) {
    const g = log[i];
    if (open && g.season !== open.season) close(true);
    const rep = reports.get(g.date);
    const row = rep?.rows.find((r) => r.sleeperId === pid && included(r));
    if (!open && row && row.status === "Out") open = { pid, season: g.season, start: g.date, category: row.category, missed: 0 };
    if (!open) continue;
    if (g.sp > 0) close(false);
    else open.missed++;
  }
  if (open) close(true);
}
function km(list) {
  // Kaplan-Meier over games missed; censored spells (season ended / log ended while out)
  // count as "still out after `missed` games".
  const ts = [...new Set(list.map((x) => x.missed))].sort((a, b) => a - b);
  let S = 1;
  const F = new Map();
  for (const t of ts) {
    const atRisk = list.filter((x) => x.missed >= t).length;
    const d = list.filter((x) => x.missed === t && !x.censored).length;
    if (atRisk) S *= 1 - d / atRisk;
    F.set(t, 1 - S);
  }
  const cdf = (k) => { let v = 0; for (const [t, f] of F) if (t <= k) v = f; return v; };
  const q = (p) => { for (const [t, f] of F) if (f >= p) return t; return null; };
  return { cdf, q };
}
function summarize(list) {
  const { cdf, q } = km(list);
  return {
    n: list.length,
    censored: list.filter((x) => x.censored).length,
    p25: q(0.25), median: q(0.5), p75: q(0.75), p90: q(0.9),
    backWithin: { 1: round(cdf(1)), 3: round(cdf(3)), 7: round(cdf(7)), 15: round(cdf(15)) },
  };
}
const cats = [...new Set(spells.map((s) => s.category))];
const byCat = Object.fromEntries(cats.map((c) => [c, summarize(spells.filter((s) => s.category === c))]).sort((a, b) => b[1].n - a[1].n));
byCat.all = summarize(spells);

// ---------- write ----------
const builtAt = new Date().toISOString();
const seasonsLabels = SEASONS.map((s) => SEASON_LABEL(s.season));
const source = {
  reports: "Official NBA injury report PDFs, ak-static.cms.nba.com/referee/injury/, one per game day (first of the 5:00 PM ET stamps that exists; see scripts/injury/fetch-reports.mjs), parsed with pdftotext -layout + lib/injury/officialReport.js",
  outcomes: "Sleeper per-game logs (team-game rows; sp > 0 = played) for every player whose log is cached under scripts/lockin/cache (fantasy-relevant players, not the whole NBA)",
  build: "scripts/injury/build-dataset.mjs",
};
const nameMatch = { nonGLeagueRows: matchStats.nonG, matched: matchStats.nonGMatched, rate: round(matchStats.nonGMatched / matchStats.nonG, 4), byMethod: matchStats.byHow };
const banner = (what) => `// GENERATED by scripts/injury/build-dataset.mjs - do not edit by hand.\n// ${what}\n`;
const freezeSrc = "const deepFreeze = (o) => { if (o && typeof o === \"object\") { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };\n";

const listingOutcomes = {
  source,
  builtAt,
  seasons: seasonsLabels,
  definition: "For each report day, every player with a Sleeper team-game row that day is classed by his status on that day's report (rows for that day's games only), or 'Not listed' if his team filed and he is absent. share = played / n, played = seconds played > 0. Rows whose reason is G League / two-way, suspension or ineligible, coach's decision or '-' are left out (those players are dropped, not counted as Not listed). Teams marked NOT YET SUBMITTED that day contribute no Not listed rows. Population 'all' = every player with a cached log; 'rostered' = on a lock-in league roster that week (weeks with cached matchups only).",
  coverage,
  nameMatch,
  join,
  all: order(finish(out.all)),
  rostered: order(finish(out.rostered)),
};
const absenceSpells = {
  source,
  builtAt,
  seasons: seasonsLabels,
  definition: "A spell starts at the first team game a player is listed Out (injury/illness, rest, personal; not G League, suspension, coach's decision) on that day's report and ends at the first team game he plays (sp > 0). missed = team games without playing from the first Out listing (0 = listed Out but played). Spells still open at the end of a season or of his log are censored. Quantiles (games missed) and backWithin[k] (= P(missed <= k)) are Kaplan-Meier estimates that treat censored spells as still out. category = class of the reason on the first Out listing (lib/injury/officialReport.js categorize). Pooled over all seasons.",
  coverage: Object.fromEntries(Object.entries(coverage).map(([k, v]) => [k, { gameDays: v.gameDays, fetched: v.fetched }])),
  byCategory: byCat,
};
fs.writeFileSync(path.join(ROOT, "lib/injury/listingOutcomes.data.js"), `${banner("Did players play, by official injury-report status? Measured 2022-23 onward.")}${freezeSrc}\nexport const listingOutcomes = deepFreeze(${JSON.stringify(listingOutcomes, null, 1)});\n\nexport default listingOutcomes;\n`);
fs.writeFileSync(path.join(ROOT, "lib/injury/absenceSpells.data.js"), `${banner("How many team games do players listed Out miss, by injury category? Measured 2022-23 onward.")}${freezeSrc}\nexport const absenceSpells = deepFreeze(${JSON.stringify(absenceSpells, null, 1)});\n\nexport default absenceSpells;\n`);

// ---------- console report ----------
console.log("reports:", reports.size, "rows:", matchStats.rows, "logged players:", logs.size);
console.log("coverage:", JSON.stringify(Object.fromEntries(Object.entries(coverage).map(([k, v]) => [k, `${v.fetched}/${v.gameDays} missing ${v.missing.join(",")}`]))));
console.log("name match (non-G-League rows):", nameMatch);
console.log("top misses:", [...matchStats.misses].sort((a, b) => b[1] - a[1]).slice(0, 40));
console.log("join:", join);
for (const p of ["all", "rostered"]) {
  console.log(`\n${p}:`);
  for (const [k, v] of Object.entries(listingOutcomes[p])) console.log(k.padEnd(8), STATUSES.map((s) => `${s} ${v[s].share ?? "-"} (${v[s].n})`).join(" | "));
}
console.log("\nspells:");
for (const [c, v] of Object.entries(byCat)) console.log(c.padEnd(15), JSON.stringify(v));
