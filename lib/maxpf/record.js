/**
 * THE TRUE MAX PF RECORD (D146, D182): an append-only, week-by-week record. Pure functions, no I/O,
 * shared by the weekly job (scripts/maxpf/true-max-pf.mjs), its check (scripts/maxpf/check-record.mjs)
 * and the app's loader (lib/maxpf/load.js).
 *
 * Shape (backward compatible with D146's file; new keys are optional siblings):
 *   { builtAt: "YYYY-MM-DD", epoch?: "YYYY-MM-DD", genesis?: "2022", slots: [...],
 *     seasons: { [season]: { leagueId, regularWeeks, owners: { rid: ownerId }, teams?: { rid: name },
 *       weeks: { [w]: [[rosterId, trueMax, starterMax, actual | null], ...] },
 *       written?: { [w]: "YYYY-MM-DD" },   // when the week's rows were written
 *       actualAt?: { [w]: "YYYY-MM-DD" } } } }  // when a null banked column was filled later
 *
 * The freeze rule: a written week's rows never change, except that a banked value still null may be
 * filled once (from the official standings). Only an explicit rebuild rewrites written weeks, and it
 * moves `epoch`, so a reader knows which copy carries the newer computation.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isNum = (x) => typeof x === "number" && Number.isFinite(x);

/** Why a record is unusable, or null when it is well formed. Pure. */
export function recordProblem(r) {
  if (!r || typeof r !== "object") return "not an object";
  if (!DATE.test(String(r.builtAt ?? ""))) return "builtAt";
  if (r.epoch != null && !DATE.test(String(r.epoch))) return "epoch";
  if (!Array.isArray(r.slots) || !r.slots.length || !r.slots.every((s) => typeof s === "string")) return "slots";
  if (!r.seasons || typeof r.seasons !== "object" || !Object.keys(r.seasons).length) return "seasons";
  for (const [season, d] of Object.entries(r.seasons)) {
    if (!/^\d{4}$/.test(season)) return `season ${season}`;
    if (!d || typeof d !== "object") return `${season}: not an object`;
    if (!/^\d+$/.test(String(d.leagueId ?? ""))) return `${season}: leagueId`;
    if (!Number.isInteger(d.regularWeeks) || d.regularWeeks < 1) return `${season}: regularWeeks`;
    if (!d.owners || typeof d.owners !== "object") return `${season}: owners`;
    if (!d.weeks || typeof d.weeks !== "object") return `${season}: weeks`;
    for (const [w, rows] of Object.entries(d.weeks)) {
      if (!/^\d+$/.test(w) || Number(w) < 1) return `${season}: week ${w}`;
      if (!Array.isArray(rows) || rows.length < 2) return `${season} week ${w}: rows`;
      const seen = new Set();
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 4) return `${season} week ${w}: row shape`;
        const [rid, t, st, a] = row;
        if (!Number.isInteger(rid) || seen.has(rid)) return `${season} week ${w}: roster id`;
        seen.add(rid);
        if (!isNum(t) || !isNum(st) || t < 0 || st < 0) return `${season} week ${w}: maxima`;
        // no check that t >= st: eligibility uses today's positions, so a past week can put a
        // starter in a slot he no longer qualifies for (27 of 1,288 past roster-weeks, D182)
        if (a !== null && !isNum(a)) return `${season} week ${w}: banked`;
      }
    }
    for (const k of ["written", "actualAt"]) {
      if (d[k] == null) continue;
      if (typeof d[k] !== "object") return `${season}: ${k}`;
      for (const [w, at] of Object.entries(d[k])) if (!d.weeks[w] || !DATE.test(String(at))) return `${season}: ${k} ${w}`;
    }
  }
  return null;
}

export const validRecord = (r) => recordProblem(r) === null;

const rowsEqual = (a, b) => Math.abs(a[1] - b[1]) < 0.05 && Math.abs(a[2] - b[2]) < 0.05;
const copySeason = (d) => ({
  ...d,
  owners: { ...(d.owners || {}) },
  ...(d.teams ? { teams: { ...d.teams } } : {}),
  weeks: Object.fromEntries(Object.entries(d.weeks || {}).map(([w, rows]) => [w, rows.map((r) => [...r])])),
  written: { ...(d.written || {}) },
  actualAt: { ...(d.actualAt || {}) },
});
const tidy = (d) => {
  const out = { ...d };
  for (const k of ["written", "actualAt"]) if (!out[k] || !Object.keys(out[k]).length) delete out[k];
  return out;
};
const sortWeeks = (weeks) => Object.fromEntries(Object.entries(weeks).sort(([a], [b]) => Number(a) - Number(b)));

/**
 * Fill a week's null banked values from another copy of the same week (same roster ids). Returns the
 * number of values filled. Never overwrites a value already there.
 */
function fillActuals(rows, from) {
  const by = new Map(from.map((r) => [r[0], r[3]]));
  let n = 0;
  for (const r of rows) {
    const a = by.get(r[0]);
    if (r[3] == null && a != null) {
      r[3] = a;
      n++;
    }
  }
  return n;
}

/**
 * Merge freshly computed weeks into the record under the freeze rule.
 *   prev:  the record so far (may be null for a first build)
 *   fresh: { slots, genesis?, seasons: { [season]: { leagueId, regularWeeks, owners, teams?, weeks } } }
 *          (only the weeks the run computed; banked may be null)
 *   opts:  today ("YYYY-MM-DD"), rebuild (rewrite written weeks), current (the season in play: its
 *          owners and team names follow the fresh read; a past season keeps what it has)
 * -> { record, added: [{season, week}], filled: [{season, week, rosterId}], drift: [{season, week, rosterId, was, now}],
 *      rewritten: [{season, week}] }
 * `drift` lists frozen weeks whose recomputed maxima differ (kept as written; reported only).
 */
export function mergeRecord(prev, fresh, { today, rebuild = false, current = null } = {}) {
  if (!DATE.test(String(today ?? ""))) throw new Error("mergeRecord needs today as YYYY-MM-DD");
  const base = prev ? { ...prev, seasons: Object.fromEntries(Object.entries(prev.seasons || {}).map(([s, d]) => [s, copySeason(d)])) } : { seasons: {} };
  // weeks from before the record kept dates (D146's file) take that file's build date
  for (const d of Object.values(base.seasons)) for (const w of Object.keys(d.weeks)) d.written[w] ??= prev.builtAt;
  const added = [];
  const filled = [];
  const drift = [];
  const rewritten = [];
  for (const [season, f] of Object.entries(fresh?.seasons || {})) {
    const had = base.seasons[season];
    const d = had ?? copySeason({ leagueId: f.leagueId, regularWeeks: f.regularWeeks, owners: f.owners, teams: f.teams, weeks: {} });
    // metadata: the season in play follows the fresh read; a past season keeps what it has and only
    // gains what it lacked (team names, owners of a roster it had none for)
    if (season === current || rebuild || !had) {
      d.leagueId = f.leagueId ?? d.leagueId;
      d.regularWeeks = f.regularWeeks ?? d.regularWeeks;
      d.owners = { ...d.owners, ...(f.owners || {}) };
      if (f.teams) d.teams = { ...(d.teams || {}), ...f.teams };
    } else {
      d.owners = { ...(f.owners || {}), ...d.owners };
      if (f.teams) d.teams = { ...f.teams, ...(d.teams || {}) };
    }
    for (const [w, rows] of Object.entries(f.weeks || {})) {
      const old = d.weeks[w];
      if (!old) {
        d.weeks[w] = rows.map((r) => [...r]);
        d.written[w] = today;
        added.push({ season, week: Number(w) });
        continue;
      }
      if (rebuild) {
        // a rebuild recomputes the maxima; banked values already kept stay, null ones may fill
        const oldBy = new Map(old.map((r) => [r[0], r]));
        const next = rows.map((r) => {
          const o = oldBy.get(r[0]);
          if (o?.[3] != null) return [r[0], r[1], r[2], o[3]];
          if (r[3] != null) filled.push({ season, week: Number(w), rosterId: r[0] });
          return [...r];
        });
        if (next.some((r) => r[3] != null && oldBy.get(r[0])?.[3] == null)) d.actualAt[w] = today;
        const moved = next.length !== old.length || next.some((r) => !oldBy.get(r[0]) || !rowsEqual(r, oldBy.get(r[0])));
        d.weeks[w] = next;
        if (moved) {
          d.written[w] = today;
          rewritten.push({ season, week: Number(w) });
        }
        continue;
      }
      const freshBy = new Map(rows.map((r) => [r[0], r]));
      for (const r of old) {
        const n = freshBy.get(r[0]);
        if (n && !rowsEqual(r, n)) drift.push({ season, week: Number(w), rosterId: r[0], was: [r[1], r[2]], now: [n[1], n[2]] });
        if (n && r[3] == null && n[3] != null) {
          r[3] = n[3];
          d.actualAt[w] = today;
          filled.push({ season, week: Number(w), rosterId: r[0] });
        }
      }
    }
    d.weeks = sortWeeks(d.weeks);
    base.seasons[season] = d;
  }
  const changed = added.length + filled.length + rewritten.length > 0 || !prev;
  const record = {
    builtAt: changed ? today : prev.builtAt,
    epoch: rebuild && rewritten.length ? today : (prev?.epoch ?? prev?.builtAt ?? today),
    genesis: fresh?.genesis ?? prev?.genesis ?? Object.keys(base.seasons).sort()[0],
    slots: fresh?.slots ?? prev?.slots,
    seasons: Object.fromEntries(Object.entries(base.seasons).sort(([a], [b]) => a.localeCompare(b)).map(([s, d]) => [s, tidy(d)])),
  };
  return { record, added, filled, drift, rewritten };
}

/**
 * Frozen-week violations between an earlier record and a later one: a week that disappeared, a
 * roster that disappeared from a week, maxima that moved, or a banked value that changed or went
 * back to null. Empty when `next` only appended weeks and filled null banked values. A rebuild
 * (later epoch) is allowed to move maxima. Pure.
 */
export function frozenChanges(prev, next) {
  const out = [];
  if (!prev?.seasons) return out;
  const rebuilt = (next?.epoch ?? "") > (prev.epoch ?? prev.builtAt ?? "");
  for (const [season, d] of Object.entries(prev.seasons)) {
    const n = next?.seasons?.[season];
    if (!n) {
      out.push(`${season}: season dropped`);
      continue;
    }
    for (const [w, rows] of Object.entries(d.weeks || {})) {
      const nr = n.weeks?.[w];
      if (!nr) {
        out.push(`${season} week ${w}: dropped`);
        continue;
      }
      const by = new Map(nr.map((r) => [r[0], r]));
      for (const r of rows) {
        const x = by.get(r[0]);
        if (!x) out.push(`${season} week ${w}: roster ${r[0]} dropped`);
        else {
          if (!rebuilt && !rowsEqual(r, x)) out.push(`${season} week ${w}: roster ${r[0]} maxima ${r[1]}/${r[2]} -> ${x[1]}/${x[2]}`);
          if (r[3] != null && (x[3] == null || Math.abs(x[3] - r[3]) >= 0.05)) out.push(`${season} week ${w}: roster ${r[0]} banked ${r[3]} -> ${x[3]}`);
        }
      }
    }
  }
  return out;
}

/** Total season-weeks, then filled banked values: how much a copy holds. */
function coverage(r) {
  let weeks = 0;
  let banked = 0;
  for (const d of Object.values(r.seasons)) {
    for (const rows of Object.values(d.weeks)) {
      weeks++;
      banked += rows.filter((x) => x[3] != null).length;
    }
  }
  return { weeks, banked };
}

/**
 * The record to show: the union of the bundled copy and the kept (data branch) copy. The copy with
 * the later epoch (a rebuild), else more coverage, else the later build, leads; weeks only the other
 * copy has are added and its banked values fill nulls. An invalid kept copy is ignored. Pure.
 */
export function unionRecords(bundled, kept) {
  if (!validRecord(kept)) return bundled;
  if (!validRecord(bundled)) return kept;
  const ep = (r) => r.epoch ?? r.builtAt;
  const cb = coverage(bundled);
  const ck = coverage(kept);
  const keptLeads =
    ep(kept) !== ep(bundled) ? ep(kept) > ep(bundled) : ck.weeks !== cb.weeks ? ck.weeks > cb.weeks : ck.banked !== cb.banked ? ck.banked > cb.banked : kept.builtAt > bundled.builtAt;
  const [lead, other] = keptLeads ? [kept, bundled] : [bundled, kept];
  const seasons = {};
  for (const s of new Set([...Object.keys(lead.seasons), ...Object.keys(other.seasons)])) {
    const a = lead.seasons[s];
    const b = other.seasons[s];
    if (!a || !b) {
      seasons[s] = copySeason(a ?? b);
      continue;
    }
    const d = copySeason(a);
    d.teams = { ...(b.teams || {}), ...(d.teams || {}) };
    if (!Object.keys(d.teams).length) delete d.teams;
    for (const [w, rows] of Object.entries(b.weeks)) {
      if (!d.weeks[w]) {
        d.weeks[w] = rows.map((r) => [...r]);
        if (b.written?.[w]) d.written[w] = b.written[w];
      } else if (fillActuals(d.weeks[w], rows) && b.actualAt?.[w]) d.actualAt[w] = b.actualAt[w];
    }
    d.weeks = sortWeeks(d.weeks);
    seasons[s] = tidy(d);
  }
  return {
    ...lead,
    builtAt: lead.builtAt > other.builtAt ? lead.builtAt : other.builtAt,
    seasons: Object.fromEntries(Object.entries(seasons).sort(([a], [b]) => a.localeCompare(b)).map(([s, d]) => [s, tidy(d)])),
  };
}

/**
 * The weeks a run should compute for one season: finished weeks (`finished(w)` true) up to
 * `lastWeek` that the record does not hold yet, or every finished week on a rebuild. Pure.
 */
export function weeksToWrite(recordSeason, lastWeek, finished, { rebuild = false } = {}) {
  const out = [];
  for (let w = 1; w <= lastWeek; w++) {
    if (!finished(w)) continue;
    if (rebuild || !recordSeason?.weeks?.[w]) out.push(w);
  }
  return out;
}

/** The current season's weeks still missing a banked value (any roster null). Pure. */
export function weeksMissingActual(recordSeason) {
  return Object.entries(recordSeason?.weeks || {})
    .filter(([, rows]) => rows.some((r) => r[3] == null))
    .map(([w]) => Number(w));
}
