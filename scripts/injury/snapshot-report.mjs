#!/usr/bin/env node
/**
 * THE OFFICIAL INJURY REPORT, LIVE (D151): the newest NBA official injury report, parsed and
 * mapped to Sleeper ids, kept on the `data` branch beside the lineup snapshots, where the lock
 * engine reads it (lib/lockin/load.js). Run every 10 minutes by .github/workflows/snapshot-lineups.yml.
 *
 *   node scripts/injury/snapshot-report.mjs
 *
 * Writes `{dir}/latest.json` and `{dir}/{date}/{stamp}.json` when a newer report than the one in
 * latest.json exists: { fetchedAt, reportedAt, file, rows: [{ sleeperId, gameDate, teamAbbr,
 * status, category }], teams: [{ gameDate, teamAbbr, submitted }] } (rows: injury and rest only;
 * G League, two-way, suspension and coach's decision rows are left out; teams: every team-game
 * the report covers, submitted false while the team's list is "NOT YET SUBMITTED"). Needs `pdftotext` (poppler). Exit 0 when nothing is newer.
 *
 * Env: SNAPSHOT_INJURY_DIR (default snapshots/injury), PLAYERS_CACHE (a file to keep Sleeper's
 * players list in for up to 6 hours, so the 10-minute loop downloads it a few times a day).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { EXCLUDED_CATEGORIES, STATUSES, parseReportText } from "../../lib/injury/officialReport.js";
import { buildNameIndex } from "../../lib/injury/names.js";

const BASE = "https://ak-static.cms.nba.com/referee/injury/";
const DIR = process.env.SNAPSHOT_INJURY_DIR || "snapshots/injury";
const PLAYERS_CACHE = process.env.PLAYERS_CACHE || join(tmpdir(), "sleeper-players-nba.json");

/** Eastern wall clock of `date`: { ymd: "2026-11-30", minutes: 0..1439 }. */
export function eastern(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** Report file names for one quarter hour: newer seasons stamp `_05_15PM`, older ones `_05PM` on the hour. */
export function namesAt(ymd, minutes) {
  const h24 = Math.floor(minutes / 60), mm = minutes % 60;
  const ap = h24 < 12 ? "AM" : "PM";
  const hh = String(((h24 + 11) % 12) + 1).padStart(2, "0");
  const out = [`Injury-Report_${ymd}_${hh}_${String(mm).padStart(2, "0")}${ap}.pdf`];
  if (mm === 0) out.push(`Injury-Report_${ymd}_${hh}${ap}.pdf`);
  return out;
}

/** Newest-first candidate files from now back to `stopAfter` (a file name) or 10 hours. */
export function candidates(now, stopAfter = null) {
  const { ymd, minutes } = eastern(now);
  const out = [];
  for (let m = minutes - (minutes % 15); m >= Math.max(0, minutes - 600); m -= 15) {
    for (const n of namesAt(ymd, m)) {
      if (n === stopAfter) return out;
      out.push(n);
    }
  }
  return out;
}

async function players() {
  if (existsSync(PLAYERS_CACHE) && Date.now() - statSync(PLAYERS_CACHE).mtimeMs < 6 * 3600_000) return JSON.parse(readFileSync(PLAYERS_CACHE, "utf8"));
  const r = await fetch("https://api.sleeper.app/v1/players/nba", { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`players: HTTP ${r.status}`);
  const json = await r.json();
  writeFileSync(PLAYERS_CACHE, JSON.stringify(json));
  return json;
}

/** Parsed report text -> the rows the app reads. */
export function appRows(text, index) {
  const { reportedAt, rows, notSubmitted = [] } = parseReportText(text);
  // every team-game the report covers (an unlisted player on one of these is "not listed", which
  // itself says something: D151)
  const teams = [...new Set([...rows, ...notSubmitted].filter((r) => r.teamAbbr && r.gameDate).map((r) => `${r.gameDate}|${r.teamAbbr}`))].map((k) => {
    const [gameDate, teamAbbr] = k.split("|");
    return { gameDate, teamAbbr, submitted: !notSubmitted.some((n) => n.gameDate === gameDate && n.teamAbbr === teamAbbr) };
  });
  const out = [];
  for (const r of rows) {
    if (!STATUSES.includes(r.status) || EXCLUDED_CATEGORIES.has(r.category)) continue;
    const m = index.match(r.player, r.teamAbbr);
    if (m?.id) out.push({ sleeperId: m.id, gameDate: r.gameDate, teamAbbr: r.teamAbbr, status: r.status, category: r.category });
  }
  return { reportedAt, rows: out, teams };
}

export async function snapshotReport({ now = new Date(), dir = DIR, fetchImpl = globalThis.fetch } = {}) {
  let prev = null;
  try {
    prev = JSON.parse(readFileSync(join(dir, "latest.json"), "utf8"));
  } catch {
    // first run
  }
  for (const file of candidates(now, prev?.file ?? null)) {
    const res = await fetchImpl(BASE + file, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) continue; // 403/404: no report at that stamp
    const pdf = join(tmpdir(), file);
    writeFileSync(pdf, Buffer.from(await res.arrayBuffer()));
    const text = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    const { reportedAt, rows, teams } = appRows(text, buildNameIndex(await players()));
    const record = { fetchedAt: now.toISOString(), reportedAt, file, rows, teams };
    const date = eastern(now).ymd;
    mkdirSync(join(dir, date), { recursive: true });
    for (const target of [join(dir, date, file.replace(/\.pdf$/, ".json")), join(dir, "latest.json")]) {
      writeFileSync(`${target}.tmp`, JSON.stringify(record) + "\n");
      renameSync(`${target}.tmp`, target);
    }
    return { status: "written", file, rows: rows.length };
  }
  return { status: "unchanged", file: prev?.file ?? null };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  snapshotReport().then(
    (r) => console.log(r.status === "written" ? `injury report ${r.file}: ${r.rows} rows` : `no newer injury report than ${r.file ?? "none"}`),
    (e) => {
      console.error(`snapshot-report: ${e?.stack ?? e}`);
      process.exit(1);
    },
  );
}
