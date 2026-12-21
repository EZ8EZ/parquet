/**
 * THE WEEKLY DATA REGISTRY (D239): everything in Parquet that depends on a new week's data, in one
 * list. Each entry says what it is, where it's kept (on the `data` branch), which job writes it,
 * how to tell whether it covers the latest week, and which pages read it.
 *
 * The watchdog (scripts/weekly/watchdog.mjs, .github/workflows/weekly-watchdog.yml) runs hourly
 * Monday to Wednesday. It reads this list, works out which entries are behind the last finished
 * week, re-runs their jobs (GitHub's own schedule runs them hours late or skips them), and writes
 * weekly/status.json, which the Beta Usage page shows. Adding a weekly artifact means adding one
 * entry here.
 *
 * Pure and dependency-free: the script, the tests and the page all import it.
 */

/** "8" and 8 and ["1".."8"] all read as numbers; the largest key of an object of weeks. */
const maxWeekKey = (o) => {
  const ks = Object.keys(o || {})
    .map(Number)
    .filter(Number.isFinite);
  return ks.length ? Math.max(...ks) : null;
};

const hoursSince = (iso, nowMs) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? (nowMs - t) / 3_600_000 : null;
};

/**
 * Each entry: id, label, path (on the data branch; {season} is filled in; a trailing / is a folder,
 * whose file names are read, plus its `index` file as the doc when the entry names one),
 * workflow (the job that writes it, a file in .github/workflows), pages (who reads it), dueHours (how
 * long after the week rolls over, Monday ~09:00 UTC, its own schedule should have produced it: until
 * then a gap is "pending", not stale), needs (entries it is built from: it is not re-run while one of
 * them is behind, because it would rebuild from old inputs), and check(ctx) -> { have, want, fresh }
 * where ctx = { doc, files, season, lastWeek, week, nowMs, weekStartMs }.
 */
export const WEEKLY = Object.freeze([
  {
    id: "history",
    label: "League archive (scores, matchups, transactions)",
    path: "history/{season}/matchups.json",
    workflow: "history.yml",
    pages: ["Season recap", "Awards", "Managers", "Lock or Hold history"],
    dueHours: 6, // its schedule: Monday 13:23 UTC
    needs: [],
    check: ({ doc, lastWeek }) => {
      const have = maxWeekKey(doc?.weeks);
      return { have, want: lastWeek, fresh: have != null && have >= lastWeek };
    },
  },
  {
    id: "standings",
    label: "Official standings copy after the week",
    path: "snapshots/rosters/{season}/",
    workflow: "snapshot-lineups.yml",
    pages: ["Lock or Hold history", "Report card", "True max PF", "EZ Bets"],
    dueHours: 4, // the snapshotter copies standings within the hour of the rollover
    needs: [],
    index: "by-games.json", // the snapshotter's latest copy for each number of games played
    // a standings copy that has the last finished week in it. Sleeper usually settles the week a few
    // minutes before Monday 09:00 UTC (08:46 in weeks 7 and 9), and a copy is only written when the
    // standings change, so a copy stamped after 09:00 may never come: a copy whose records show
    // lastWeek games played is the proof (D246). A copy stamped after the rollover also counts.
    check: ({ doc, files, lastWeek, weekStartMs }) => {
      const stamps = (files || []).map((f) => /^(\d{8})T(\d{6})Z\.json$/.exec(f)).filter(Boolean).map((m) => Date.parse(`${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6, 8)}T${m[2].slice(0, 2)}:${m[2].slice(2, 4)}:${m[2].slice(4, 6)}Z`));
      const latest = stamps.length ? Math.max(...stamps) : null;
      const settled = lastWeek != null && doc != null && Object.hasOwn(doc, String(lastWeek));
      const after = latest != null && weekStartMs != null && latest >= weekStartMs;
      return { have: latest ? new Date(latest).toISOString() : null, want: weekStartMs ? new Date(weekStartMs).toISOString() : null, fresh: settled || after };
    },
  },
  {
    id: "maxpf",
    label: "True max PF record",
    path: "maxpf/trueMaxPf.json",
    workflow: "maxpf.yml",
    pages: ["True max PF", "Report card", "Season recap"],
    dueHours: 10, // its schedule: Monday 17:41 UTC
    needs: ["standings"],
    check: ({ doc, season, lastWeek }) => {
      const have = maxWeekKey(doc?.seasons?.[season]?.weeks);
      return { have, want: lastWeek, fresh: have != null && have >= lastWeek };
    },
  },
  {
    id: "odds",
    label: "EZ Bets board (futures re-priced after the week)",
    path: "odds/board.json",
    workflow: "reprice-odds.yml",
    pages: ["EZ Bets"],
    dueHours: 8, // its schedule: Monday 15:17 UTC
    needs: ["standings"],
    check: ({ doc, lastWeek }) => {
      const have = Number.isFinite(doc?.afterWeek) ? doc.afterWeek : null;
      return { have, want: lastWeek, fresh: have != null && have >= lastWeek };
    },
  },
  {
    id: "numbers",
    label: "Lock Lab figures (daily)",
    path: "numbers/latest.json",
    workflow: "numbers.yml",
    pages: ["Lock Lab"],
    dueHours: 0, // daily, not weekly: its own 36-hour check
    needs: [],
    check: ({ doc, nowMs }) => {
      const age = hoursSince(doc?.asOf ? `${doc.asOf}T23:59:59Z` : null, nowMs);
      return { have: doc?.asOf ?? null, want: "within 36 hours", fresh: age != null && age <= 36 };
    },
  },
  {
    id: "calls",
    label: "Logged lock calls for this week",
    path: "snapshots/calls/{season}/",
    workflow: "snapshot-lineups.yml",
    pages: ["Season scorecard"],
    dueHours: 2,
    needs: [],
    check: ({ files, week }) => {
      const want = `week-${String(week).padStart(2, "0")}`;
      const have = (files || []).filter((f) => /^week-\d{2}$/.test(f)).sort().at(-1) ?? null;
      return { have, want, fresh: have != null && have >= want };
    },
  },
]);

/** The last finished week from Sleeper's state (regular season only); null off season. */
export function lastFinishedWeek(state) {
  if (!state || state.season_type !== "regular" || !Number.isFinite(state.week)) return null;
  return Math.max(0, state.week - 1);
}

/**
 * The status of every entry. inputs: { [id]: { doc?, files? } }. Returns rows in registry order:
 * { id, label, workflow, pages, path, needs, have, want, fresh, missing, due, blocked }. due: past its
 * grace window, so a gap is a real miss; blocked: an entry it needs is behind.
 */
export function weeklyStatus({ state, inputs = {}, nowMs = Date.now(), weekStartMs = null }) {
  const season = state?.season ?? null;
  const lastWeek = lastFinishedWeek(state);
  const rows = WEEKLY.map((e) => {
    const input = inputs[e.id] || {};
    const missing = input.doc == null && input.files == null;
    const r = lastWeek == null ? { have: null, want: null, fresh: true } : e.check({ doc: input.doc, files: input.files, season, lastWeek, week: state.week, nowMs, weekStartMs });
    const due = weekStartMs == null || nowMs >= weekStartMs + e.dueHours * 3_600_000;
    return { id: e.id, label: e.label, workflow: e.workflow, pages: e.pages, path: e.path.replace("{season}", season ?? ""), needs: e.needs, ...r, missing: lastWeek != null && missing, due };
  });
  const fresh = new Map(rows.map((r) => [r.id, r.fresh]));
  return rows.map((r) => ({ ...r, blocked: r.needs.filter((n) => fresh.get(n) === false) }));
}

/**
 * Which jobs to re-run: the workflow of each entry that is behind, past its grace window and not
 * waiting on an input, once each, minus any with a run queued, running or started in the last 90
 * minutes.
 */
export function jobsToRun(rows, recent = []) {
  const busy = new Set(recent.filter((r) => r.status !== "completed" || r.ageMin < 90).map((r) => r.workflow));
  const out = [];
  for (const r of rows) if (!r.fresh && r.due && !r.blocked?.length && r.workflow && !busy.has(r.workflow) && !out.includes(r.workflow)) out.push(r.workflow);
  return out;
}
