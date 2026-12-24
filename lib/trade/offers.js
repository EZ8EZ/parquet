/**
 * OFFERS SENT (D274). Sleeper only ever shows trades that went through, so nothing can say how often an
 * offer is turned down. This keeps the ones a manager records: what was sent, what it was worth when it
 * was sent, and the answer. In Neon behind the password, one list per roster, never in git.
 * The table is created on first use, with the statements of the 20261224000000_trade_offer migration.
 */
import { z } from "zod";
import { databaseConfigured, describeDbError, prisma } from "../db.js";

/** Most offers read back at once. */
const MOST = 60;

const Piece = z.object({ id: z.string().min(1).max(80), label: z.string().min(1).max(80) });
const Pieces = z.array(Piece).max(20).default([]);
const num = z.number().finite().nullable().default(null);
export const OfferBody = z
  .object({
    partnerId: z.number().int().min(1).max(64),
    deal: z.object({ give: Pieces, get: Pieces, givePicks: Pieces, getPicks: Pieces }),
    // as shown when it was sent: price each way, and lineup points a week for each side
    facts: z.object({ send: num, get: num, you: num, them: num }),
  })
  .refine(({ deal }) => deal.give.length + deal.givePicks.length > 0 && deal.get.length + deal.getPicks.length > 0, "needs both sides");
const Id = z.string().regex(/^\d{1,18}$/);
export const AnswerBody = z.object({ id: Id, answer: z.enum(["yes", "no", "counter"]).nullable() });
export const RemoveBody = z.object({ id: Id });

const DDL = [
  `CREATE TABLE IF NOT EXISTS "TradeOffer" ("id" BIGSERIAL NOT NULL, "leagueId" TEXT NOT NULL, "rosterId" INTEGER NOT NULL, "partnerId" INTEGER NOT NULL, "deal" JSONB NOT NULL, "facts" JSONB NOT NULL, "answer" TEXT, "answeredAt" TIMESTAMP(3), "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "TradeOffer_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "TradeOffer_leagueId_rosterId_at_idx" ON "TradeOffer"("leagueId", "rosterId", "at")`,
];
let ready = null;
function ensureTable(db) {
  ready ??= (async () => {
    for (const sql of DDL) await db.$executeRawUnsafe(sql);
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

const shown = (r) => ({ id: String(r.id), partnerId: r.partnerId, deal: r.deal, answer: r.answer, at: new Date(r.at).toISOString() });

/** Runs `fn` with the table in place; null when there is no database or it fails. */
async function withTable(label, db, fn) {
  if (!databaseConfigured()) return null;
  try {
    await ensureTable(db);
    return await fn();
  } catch (err) {
    const f = describeDbError(err);
    console.warn(`[offers] ${label} failed (code=${f.code ?? "none"}): ${f.message}`);
    return null;
  }
}

/** This roster's offers, newest first; null when they cannot be read. */
export function readOffers({ leagueId, rosterId }, db = prisma) {
  return withTable("read", db, async () => (await db.tradeOffer.findMany({ where: { leagueId, rosterId }, orderBy: { at: "desc" }, take: MOST })).map(shown));
}
export function saveOffer({ leagueId, rosterId, partnerId, deal, facts }, db = prisma) {
  return withTable("save", db, async () => shown(await db.tradeOffer.create({ data: { leagueId, rosterId, partnerId, deal, facts } })));
}
/** How many of this roster's own offers changed: 0 or 1. */
export function answerOffer({ leagueId, rosterId, id, answer }, db = prisma) {
  return withTable("answer", db, async () => (await db.tradeOffer.updateMany({ where: { id: BigInt(id), leagueId, rosterId }, data: { answer, answeredAt: answer ? new Date() : null } })).count);
}
export function removeOffer({ leagueId, rosterId, id }, db = prisma) {
  return withTable("remove", db, async () => (await db.tradeOffer.deleteMany({ where: { id: BigInt(id), leagueId, rosterId } })).count);
}
