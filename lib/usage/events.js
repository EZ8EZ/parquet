/**
 * USAGE EVENTS AND TRADE ATTEMPTS (D242): the stored half of what people do in the app. Same
 * pattern as PageView (lib/usage/store.js): tables created on first use (the same statements as the
 * 20261215000000_usage_events migration), writes run after the response and never fail a request,
 * reads never throw. Shown only on the usage page, which needs the password.
 */
import { databaseConfigured, describeDbError, prisma } from "../db.js";

const DDL = [
  `CREATE TABLE IF NOT EXISTS "UsageEvent" ("id" BIGSERIAL NOT NULL, "leagueId" TEXT NOT NULL, "rosterId" INTEGER, "kind" TEXT NOT NULL, "detail" TEXT, "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "UsageEvent_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "UsageEvent_leagueId_at_idx" ON "UsageEvent"("leagueId", "at")`,
  `CREATE TABLE IF NOT EXISTS "TradeAttempt" ("id" BIGSERIAL NOT NULL, "leagueId" TEXT NOT NULL, "rosterId" INTEGER, "partnerId" INTEGER, "give" JSONB NOT NULL, "get" JSONB NOT NULL, "giveTotal" DOUBLE PRECISION NOT NULL, "getTotal" DOUBLE PRECISION NOT NULL, "direction" TEXT, "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "TradeAttempt_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "TradeAttempt_leagueId_at_idx" ON "TradeAttempt"("leagueId", "at")`,
];

let ready = null;
function ensureTables(db) {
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

async function write(label, db, fn) {
  if (!databaseConfigured()) return false;
  try {
    await ensureTables(db);
    await fn();
    return true;
  } catch (err) {
    const f = describeDbError(err);
    console.error(`[usage] ${label} failed (code=${f.code ?? "none"}): ${f.message}`);
    return false;
  }
}

export function recordEvent({ leagueId, rosterId = null, kind, detail = null }, db = prisma) {
  return write("event", db, () => db.usageEvent.create({ data: { leagueId: String(leagueId), rosterId, kind, detail } }));
}

export function recordTradeAttempt({ leagueId, rosterId = null, partnerId = null, give, get, giveTotal, getTotal, direction = null }, db = prisma) {
  return write("trade attempt", db, () =>
    db.tradeAttempt.create({ data: { leagueId: String(leagueId), rosterId, partnerId, give, get, giveTotal: Number(giveTotal) || 0, getTotal: Number(getTotal) || 0, direction } }),
  );
}

/** -> { events, trades, status }; never throws. */
export async function readActivity({ leagueId, since }, db = prisma) {
  if (!databaseConfigured()) return { events: [], trades: [], status: "no_database" };
  try {
    await ensureTables(db);
    const where = { leagueId: String(leagueId), at: { gte: since } };
    const [events, trades] = await Promise.all([
      db.usageEvent.findMany({ where, select: { kind: true, detail: true, rosterId: true, at: true }, orderBy: { at: "asc" }, take: 50_000 }),
      db.tradeAttempt.findMany({ where, select: { rosterId: true, partnerId: true, give: true, get: true, giveTotal: true, getTotal: true, direction: true, at: true }, orderBy: { at: "desc" }, take: 500 }),
    ]);
    return { events, trades, status: "ok" };
  } catch (err) {
    const f = describeDbError(err);
    console.warn(`[usage] activity read failed (code=${f.code ?? "none"}): ${f.message}`);
    return { events: [], trades: [], status: "error" };
  }
}
