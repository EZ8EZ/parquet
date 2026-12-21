/**
 * THE WEEKLY WATCHDOG (D239). Reads every weekly artifact in lib/weekly/registry.js from a checkout of
 * the `data` branch, works out which ones are behind the last finished week, re-runs the jobs that
 * write them (GitHub runs scheduled jobs hours late or skips them), and writes weekly/status.json for
 * the Beta Usage page.
 *
 *   node scripts/weekly/watchdog.mjs --data ../data [--dispatch] [--out ../data/weekly/status.json]
 *
 * --dispatch needs GITHUB_TOKEN (actions: write) and GITHUB_REPOSITORY. Without it the script only
 * reports. It never fails the job over one bad read: a missing file shows up as missing.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { WEEKLY, jobsToRun, weeklyStatus } from "../../lib/weekly/registry.js";

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};
const dataDir = arg("--data") || "../data";
const out = arg("--out");
const dispatch = process.argv.includes("--dispatch");
const repo = process.env.GITHUB_REPOSITORY || "EZ8EZ/parquet";
const token = process.env.GITHUB_TOKEN;

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};
const list = (p) => (existsSync(p) ? readdirSync(p) : null);

/** Sleeper's week rolls over Monday ~09:00 UTC; the most recent such moment before now. */
export function weekStart(nowMs) {
  const d = new Date(nowMs);
  const back = (d.getUTCDay() + 6) % 7; // days since Monday
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back, 9);
  if (t > nowMs) t -= 7 * 86_400_000;
  return t;
}

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...init,
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28", ...(init.headers || {}) },
  });
  if (!res.ok && res.status !== 204) throw new Error(`${init.method || "GET"} ${path}: ${res.status}`);
  return res.status === 204 ? null : res.json();
}

async function main() {
  const nowMs = Date.now();
  const state = await fetch("https://api.sleeper.app/v1/state/nba", { signal: AbortSignal.timeout(10_000) })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const season = state?.season ?? "";
  const inputs = {};
  for (const e of WEEKLY) {
    const p = join(dataDir, e.path.replace("{season}", season));
    inputs[e.id] = e.path.endsWith("/") ? { files: list(p) ?? undefined, doc: (e.index && readJson(join(p, e.index))) || undefined } : { doc: readJson(p) ?? undefined };
  }
  const rows = weeklyStatus({ state, inputs, nowMs, weekStartMs: weekStart(nowMs) });

  let recent = [];
  let ran = [];
  const errors = [];
  if (token) {
    for (const wf of [...new Set(WEEKLY.map((e) => e.workflow))]) {
      try {
        const r = (await gh(`/actions/workflows/${wf}/runs?per_page=1`)).workflow_runs?.[0];
        if (r) recent.push({ workflow: wf, status: r.status, conclusion: r.conclusion, at: r.created_at, ageMin: (nowMs - Date.parse(r.created_at)) / 60_000 });
      } catch (err) {
        errors.push(String(err.message || err));
      }
    }
  }
  // a blind read (no data checkout, wrong path) makes every entry look missing: never act on it
  const blind = rows.every((r) => r.missing);
  if (blind) errors.push(`nothing readable under ${dataDir}: no jobs re-run`);
  const todo = blind ? [] : jobsToRun(rows, recent);
  if (dispatch && token) {
    for (const wf of todo) {
      try {
        await gh(`/actions/workflows/${wf}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) });
        ran.push(wf);
      } catch (err) {
        errors.push(String(err.message || err));
      }
    }
  }

  const status = {
    checkedAt: new Date(nowMs).toISOString(),
    season: state?.season ?? null,
    week: state?.week ?? null,
    seasonType: state?.season_type ?? null,
    rows: rows.map(({ id, label, workflow, pages, path, needs, have, want, fresh, missing, due, blocked }) => ({ id, label, workflow, pages, path, needs, have, want, fresh, missing, due, blocked })),
    lastRuns: recent.map(({ workflow, status: s, conclusion, at }) => ({ workflow, status: s, conclusion, at })),
    stale: todo,
    dispatched: ran,
    errors,
  };
  for (const r of status.rows) console.log(`${r.fresh ? "ok   " : !r.due ? "wait " : r.blocked.length ? "held " : "STALE"} ${r.id.padEnd(9)} have ${r.have ?? "-"} want ${r.want ?? "-"}  (${r.workflow})`);
  if (!blind) console.log(ran.length ? `re-ran: ${ran.join(", ")}` : todo.length ? `stale, not re-run: ${todo.join(", ")}` : "everything current");
  if (blind) {
    console.error(errors.at(-1));
    process.exit(1);
  }
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(status, null, 2)}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
