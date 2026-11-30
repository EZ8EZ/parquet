#!/usr/bin/env node
/*
 * Download one official NBA injury report PDF per regular-season day, 2022-10-18 through
 * yesterday (Eastern), into scripts/lockin/cache/injury/pdf/ (gitignored).
 *
 *   node scripts/injury/fetch-reports.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--recheck]
 *
 * For each day it tries the 5 PM-ish stamps in STAMPS order and keeps the first that
 * exists (ak-static answers a missing report with 403 or 404). Resumable: a day whose PDF
 * is already cached is skipped, and a day where no stamp existed is remembered in
 * missing.json and not re-probed (unless it is within 3 days of when it was checked, or
 * --recheck). Concurrency 4, retry with exponential backoff on network errors and 5xx/429.
 * Game days come from the Sleeper schedule caches where present (2025, 2026); older seasons
 * walk every day in the season window and tolerate misses (no report on off days).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const CACHE = path.join(ROOT, "scripts/lockin/cache");
const OUT = path.join(CACHE, "injury/pdf");
const MISSING = path.join(CACHE, "injury/missing.json");
const BASE = "https://ak-static.cms.nba.com/referee/injury/Injury-Report_";
export const STAMPS = ["05PM", "05_00PM", "05_15PM", "05_30PM", "04_30PM", "06PM", "06_00PM"];

// Regular-season windows (first and last day). 2025/2026 are refined by the schedule files.
export const SEASONS = [
  { season: "2022", from: "2022-10-18", to: "2023-04-09" },
  { season: "2023", from: "2023-10-24", to: "2024-04-14" },
  { season: "2024", from: "2024-10-22", to: "2025-04-13" },
  { season: "2025", from: "2025-10-21", to: "2026-04-12" },
  { season: "2026", from: "2026-10-20", to: "2027-04-11" },
];

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const RECHECK = args.includes("--recheck");

function easternToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
const addDays = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

function gameDays(season) {
  const f = path.join(CACHE, `api.sleeper.app_schedule_nba_regular_${season}.json`);
  if (!fs.existsSync(f)) return null;
  try { return new Set(JSON.parse(fs.readFileSync(f, "utf8")).map((g) => g.date)); } catch { return null; }
}

export function seasonOf(date) {
  for (const s of SEASONS) if (date >= s.from && date <= s.to) return s.season;
  return null;
}

function daysToFetch(from, to) {
  const out = [];
  for (const s of SEASONS) {
    const days = gameDays(s.season);
    for (let d = s.from; d <= s.to; d = addDays(d, 1)) {
      if (d < from || d > to) continue;
      if (days && !days.has(d)) continue;
      out.push(d);
    }
  }
  return out;
}

export const cachedFor = (date) => fs.readdirSync(OUT).find((f) => f.startsWith(`Injury-Report_${date}_`) && f.endsWith(".pdf"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": "parquet-injury-study/1.0" } });
      if (res.status === 403 || res.status === 404) return null;
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.subarray(0, 4).toString() !== "%PDF") throw new Error(`not a PDF (${buf.length} bytes)`);
        return buf;
      }
      if (res.status !== 429 && res.status < 500) return null;
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(1000 * 2 ** attempt + Math.random() * 500);
    }
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const yesterday = addDays(easternToday(), -1);
  const from = opt("--from") || "2022-10-18";
  const to = opt("--to") || yesterday;
  const missing = fs.existsSync(MISSING) ? JSON.parse(fs.readFileSync(MISSING, "utf8")) : {};
  const todo = daysToFetch(from, to).filter((d) => {
    if (cachedFor(d)) return false;
    const m = missing[d];
    if (!m || RECHECK) return true;
    return addDays(d, 3) >= m.checked; // a recent day may still be posted later
  });
  console.log(`${todo.length} days to fetch (${from}..${to})`);
  let done = 0, got = 0, none = 0, failed = 0;
  const queue = [...todo];
  async function worker() {
    while (queue.length) {
      const d = queue.shift();
      try {
        let found = null;
        for (const st of STAMPS) {
          const buf = await get(`${BASE}${d}_${st}.pdf`);
          if (buf) { found = st; const f = path.join(OUT, `Injury-Report_${d}_${st}.pdf`); fs.writeFileSync(f + ".tmp", buf); fs.renameSync(f + ".tmp", f); break; }
          await sleep(100);
        }
        if (found) { got++; delete missing[d]; } else { none++; missing[d] = { checked: easternToday() }; }
      } catch (e) { failed++; console.error(d, e.message); }
      if (++done % 25 === 0) { console.log(`${done}/${todo.length} got=${got} none=${none} failed=${failed}`); fs.writeFileSync(MISSING, JSON.stringify(missing, null, 1)); }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  fs.writeFileSync(MISSING, JSON.stringify(missing, null, 1));
  console.log(`done: got=${got} none=${none} failed=${failed}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
