-- D223: page views for the usage read. IF NOT EXISTS because lib/usage/store.js runs the same
-- statements on first use, so a database may already have the table when this migration runs.

-- CreateTable
CREATE TABLE IF NOT EXISTS "PageView" (
    "id" BIGSERIAL NOT NULL,
    "leagueId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "rosterId" INTEGER,
    "standalone" BOOLEAN NOT NULL DEFAULT false,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PageView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PageView_leagueId_at_idx" ON "PageView"("leagueId", "at");
