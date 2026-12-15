/**
 * USAGE, MEASURED (D223): the stored half. One row per page a person opened, in the app's
 * Postgres (Neon) database. The table is created on first use (the same statements as the
 * 20261210000000_page_view migration), like LockReport (D195), so a deploy needs no migration
 * step. Recording never fails a page: it runs after the response, and any error is logged.
 * See lib/usage/summary.js for what is and is not kept.
 */
import { databaseConfigured, describeDbError, prisma } from "../db.js";

const DDL = [
  `CREATE TABLE IF NOT EXISTS "PageView" ("id" BIGSERIAL NOT NULL, "leagueId" TEXT NOT NULL, "path" TEXT NOT NULL, "rosterId" INTEGER, "standalone" BOOLEAN NOT NULL DEFAULT false, "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PageView_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "PageView_leagueId_at_idx" ON "PageView"("leagueId", "at")`,
  // D242: a coarse platform (lib/usage/activity.js platformOf); the user agent itself is not kept
  `ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "platform" TEXT`,
];

let ready = null;
/** Create the table once per process; a failure is retried on the next call. */
export function ensurePageViewTable(db = prisma) {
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

/** Store one view; resolves false with no database or on an error (logged), true when stored. */
export async function recordView({ leagueId, path, rosterId = null, standalone = false, platform = null }, db = prisma) {
  if (!databaseConfigured()) return false;
  try {
    await ensurePageViewTable(db);
    await db.pageView.create({ data: { leagueId: String(leagueId), path, rosterId, standalone: Boolean(standalone), platform } });
    return true;
  } catch (err) {
    const f = describeDbError(err);
    console.error(`[usage] record failed (code=${f.code ?? "none"}): ${f.message}`);
    return false;
  }
}

/**
 * This league's views since `since`. -> { rows, status: "ok" | "no_database" | "error" }; never throws,
 * so the usage page can say plainly why it is empty.
 */
export async function readViews({ leagueId, since }, db = prisma) {
  if (!databaseConfigured()) return { rows: [], status: "no_database" };
  try {
    await ensurePageViewTable(db);
    const rows = await db.pageView.findMany({
      where: { leagueId: String(leagueId), at: { gte: since } },
      select: { path: true, rosterId: true, standalone: true, platform: true, at: true },
      orderBy: { at: "asc" },
      take: 100_000,
    });
    return { rows, status: "ok" };
  } catch (err) {
    const f = describeDbError(err);
    console.warn(`[usage] read failed (code=${f.code ?? "none"}): ${f.message}`);
    return { rows: [], status: "error" };
  }
}
