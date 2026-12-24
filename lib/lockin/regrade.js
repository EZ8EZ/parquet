/**
 * RE-GRADING PAST WEEKS (D243). The History tab's replay (callLog.js seasonReplay) always runs with
 * the lock rules as they are now. This keeps each rules version's grades per roster and week, so when
 * the rules change (lib/lockin/mechanics.js) the tab can say which finished weeks moved and by how
 * much, instead of silently showing new numbers.
 *
 * Same storage pattern as the usage tables: created on first use, writes never fail the page, reads
 * never throw and give up quickly.
 */
import { databaseConfigured, describeDbError, prisma } from "../db.js";
import { CURRENT_MECHANICS, MECHANICS, mechanicsSince } from "./mechanics.js";

const DDL = [
  `CREATE TABLE IF NOT EXISTS "LockGrade" ("leagueId" TEXT NOT NULL, "rosterId" INTEGER NOT NULL, "season" TEXT NOT NULL, "week" INTEGER NOT NULL, "version" TEXT NOT NULL, "diff" DOUBLE PRECISION NOT NULL, "banked" DOUBLE PRECISION, "modelBanked" DOUBLE PRECISION, "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "LockGrade_pkey" PRIMARY KEY ("leagueId", "rosterId", "season", "week", "version"))`,
];

const r1 = (x) => Math.round(x * 10) / 10;
const MOVED = 0.05;
/** Weeks graded alone: a joint span (D263) is not one week's grade, so it is neither stored nor compared as one. */
const alone = (weeks) => (weeks || []).filter((w) => (w.from ?? w.week) === w.week);

/**
 * What moved between a previous version's grades and today's. current: [{ week, diff }] (today's
 * rules); previous: { version, weeks: [{ week, diff }] } | null. -> null without a previous version,
 * else { from, to, changes: ledger entries between them, moved: [{ week, before, after }], same }.
 */
export function regradeShift(current, previous, now = CURRENT_MECHANICS) {
  if (!previous?.version || previous.version === now.id) return null;
  const before = new Map((previous.weeks || []).map((w) => [w.week, w.diff]));
  const moved = [];
  let same = 0;
  for (const w of alone(current)) {
    if (!before.has(w.week)) continue;
    const b = before.get(w.week);
    if (Math.abs(b - w.diff) >= MOVED) moved.push({ week: w.week, before: r1(b), after: r1(w.diff) });
    else same += 1;
  }
  const since = mechanicsSince(previous.version);
  return { from: previous.version, to: now.id, changes: since, moved, same };
}

/** The line History shows under the replay. regrade: regradeShift's result or null. Pure. */
export function regradeLine(regrade, now = CURRENT_MECHANICS) {
  const date = new Date(`${now.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const base = `Graded with today's rules (${now.id}, ${date}).`;
  if (!regrade) return { text: base, moved: [], why: [] };
  const why = regrade.changes.map((c) => `${c.id}: ${c.summary}`);
  if (!regrade.moved.length) return { text: `${base} Re-graded since ${regrade.from}: no finished week moved.`, moved: [], why };
  return { text: `${base} Re-graded since ${regrade.from}: ${regrade.moved.length} ${regrade.moved.length === 1 ? "week" : "weeks"} moved.`, moved: regrade.moved, why };
}

let ready = null;
function ensureTable(db) {
  if (!ready) {
    ready = (async () => {
      for (const sql of DDL) await db.$executeRawUnsafe(sql);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

/** Store today's grades for this roster (upsert per week). Never throws. */
export async function recordGrades({ leagueId, rosterId, season, weeks }, db = prisma) {
  if (!databaseConfigured() || !weeks?.length) return false;
  try {
    await ensureTable(db);
    for (const w of alone(weeks)) {
      await db.$executeRaw`INSERT INTO "LockGrade" ("leagueId", "rosterId", "season", "week", "version", "diff", "banked", "modelBanked") VALUES (${String(leagueId)}, ${Number(rosterId)}, ${String(season)}, ${Number(w.week)}, ${CURRENT_MECHANICS.id}, ${Number(w.diff)}, ${w.banked ?? null}, ${w.modelBanked ?? null}) ON CONFLICT ("leagueId", "rosterId", "season", "week", "version") DO UPDATE SET "diff" = EXCLUDED."diff", "banked" = EXCLUDED."banked", "modelBanked" = EXCLUDED."modelBanked", "at" = CURRENT_TIMESTAMP`;
    }
    return true;
  } catch (err) {
    const f = describeDbError(err);
    console.error(`[regrade] record failed (code=${f.code ?? "none"}): ${f.message}`);
    return false;
  }
}

/** The newest earlier version's grades for this roster and season, or null. Gives up after `timeoutMs`. */
export async function readPreviousGrades({ leagueId, rosterId, season, timeoutMs = 800 }, db = prisma) {
  if (!databaseConfigured()) return null;
  const order = MECHANICS.map((m) => m.id);
  const work = (async () => {
    await ensureTable(db);
    const rows = await db.$queryRaw`SELECT "version", "week", "diff" FROM "LockGrade" WHERE "leagueId" = ${String(leagueId)} AND "rosterId" = ${Number(rosterId)} AND "season" = ${String(season)} AND "version" <> ${CURRENT_MECHANICS.id}`;
    if (!rows.length) return null;
    const versions = [...new Set(rows.map((r) => r.version))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const version = versions.at(-1);
    return { version, weeks: rows.filter((r) => r.version === version).map((r) => ({ week: Number(r.week), diff: Number(r.diff) })) };
  })();
  try {
    return await Promise.race([work, new Promise((res) => setTimeout(() => res(null), timeoutMs))]);
  } catch (err) {
    const f = describeDbError(err);
    console.warn(`[regrade] read failed (code=${f.code ?? "none"}): ${f.message}`);
    return null;
  }
}
