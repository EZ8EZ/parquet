/**
 * Shared lock reports (D195), the stored half: one row per slot a viewer marked locked, in
 * the app's Postgres (Neon) database. Reads never fail a board: with no DATABASE_URL, or any
 * database error, the board falls back to the recorded file (knownLocks.data.js) and the
 * viewer's own marks, and the error is logged. Writes report failure honestly (D36).
 *
 * The table is created on first use (CREATE TABLE IF NOT EXISTS, the same statements as the
 * 20261207020000_lock_report migration), so a deploy needs no migration step and the pooled
 * DATABASE_URL is enough.
 */
import { databaseConfigured, describeDbError, prisma } from "../db.js";
import { createMemo } from "../util/memo.js";
import { rowsToEntries } from "./shareLock.js";

const DDL = [
  `CREATE TABLE IF NOT EXISTS "LockReport" ("id" TEXT NOT NULL, "leagueId" TEXT NOT NULL, "season" TEXT NOT NULL, "week" INTEGER NOT NULL, "rosterId" INTEGER NOT NULL, "playerId" TEXT NOT NULL, "score" DOUBLE PRECISION NOT NULL, "reportedBy" INTEGER, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "LockReport_pkey" PRIMARY KEY ("id"))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "LockReport_leagueId_season_week_rosterId_playerId_key" ON "LockReport"("leagueId", "season", "week", "rosterId", "playerId")`,
  `CREATE INDEX IF NOT EXISTS "LockReport_leagueId_season_week_idx" ON "LockReport"("leagueId", "season", "week")`,
];

let ready = null;
/** Create the table once per process; a failure is retried on the next call. */
export function ensureLockTable(db = prisma) {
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

const reads = createMemo({ ttlMs: 15_000 });

/**
 * D254: the snapshot job builds the owner's board on GitHub's machine, which has no database, so it
 * reads the same reports from the app's small public endpoint (app/api/lockin/shared). [] on any
 * failure: the caller asks again before it alerts.
 */
async function remoteSharedLocks(base, leagueId, season, week) {
  try {
    const res = await fetch(`${base}?season=${encodeURIComponent(season)}&week=${encodeURIComponent(week)}`, { signal: AbortSignal.timeout(8_000), next: { revalidate: 1800 } });
    if (!res.ok) return [];
    const { entries } = await res.json();
    return (entries || []).filter((e) => String(e?.leagueId) === String(leagueId));
  } catch {
    return [];
  }
}

/**
 * This week's shared reports as knownLocks entries; [] with no database or on any error. fresh: skip
 * the 15-second copy. A write clears it only in its own server instance, so a page that must show a
 * report on the very next read (the Film Room, D261) asks the database.
 */
export function readSharedLocks(leagueId, season, week, db = prisma, { fresh = false } = {}) {
  const remote = process.env.PARQUET_SHARED_LOCKS_URL;
  if (remote && !databaseConfigured() && leagueId && Number.isInteger(Number(week))) return remoteSharedLocks(remote, leagueId, season, week);
  if (!databaseConfigured() || !leagueId || season == null || !Number.isInteger(Number(week))) return Promise.resolve([]);
  const key = `${leagueId}|${season}|${week}`;
  if (fresh) reads.delete(key);
  return reads.get(key, async () => {
    try {
      await ensureLockTable(db);
      const rows = await db.lockReport.findMany({ where: { leagueId: String(leagueId), season: String(season), week: Number(week) } });
      return rowsToEntries(rows);
    } catch (err) {
      const f = describeDbError(err);
      console.error(`[shared-locks] read failed (code=${f.code ?? "none"}): ${f.message}`);
      return [];
    }
  });
}

/** Store or clear one report. -> { shared: true } or { shared: false, reason }; throws on a database error. */
export async function writeSharedLock({ key, state, score, reportedBy = null }, db = prisma) {
  if (!databaseConfigured()) return { shared: false, reason: "no_database" };
  await ensureLockTable(db);
  const where = { leagueId_season_week_rosterId_playerId: key };
  if (state === "clear") await db.lockReport.deleteMany({ where: key });
  else await db.lockReport.upsert({ where, create: { ...key, score, reportedBy }, update: { score, reportedBy } });
  reads.delete(`${key.leagueId}|${key.season}|${key.week}`);
  return { shared: true };
}
