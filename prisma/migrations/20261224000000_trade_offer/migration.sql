-- D274: trade offers a manager recorded as sent. IF NOT EXISTS because lib/trade/offers.js runs the
-- same statements on first use.

-- CreateTable
CREATE TABLE IF NOT EXISTS "TradeOffer" (
    "id" BIGSERIAL NOT NULL,
    "leagueId" TEXT NOT NULL,
    "rosterId" INTEGER NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "deal" JSONB NOT NULL,
    "facts" JSONB NOT NULL,
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TradeOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "TradeOffer_leagueId_rosterId_at_idx" ON "TradeOffer"("leagueId", "rosterId", "at");
