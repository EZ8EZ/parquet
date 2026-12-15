-- D242: usage events, trade attempts and a coarse platform on page views. IF NOT EXISTS because
-- lib/usage/events.js and lib/usage/store.js run the same statements on first use.

-- AlterTable
ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "platform" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "UsageEvent" (
    "id" BIGSERIAL NOT NULL,
    "leagueId" TEXT NOT NULL,
    "rosterId" INTEGER,
    "kind" TEXT NOT NULL,
    "detail" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UsageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "TradeAttempt" (
    "id" BIGSERIAL NOT NULL,
    "leagueId" TEXT NOT NULL,
    "rosterId" INTEGER,
    "partnerId" INTEGER,
    "give" JSONB NOT NULL,
    "get" JSONB NOT NULL,
    "giveTotal" DOUBLE PRECISION NOT NULL,
    "getTotal" DOUBLE PRECISION NOT NULL,
    "direction" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TradeAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "UsageEvent_leagueId_at_idx" ON "UsageEvent"("leagueId", "at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "TradeAttempt_leagueId_at_idx" ON "TradeAttempt"("leagueId", "at");
