-- D195: shared lock reports. IF NOT EXISTS because lib/lockin/sharedLocks.js runs the same
-- statements on first use, so a database may already have the table when this migration runs.

-- CreateTable
CREATE TABLE IF NOT EXISTS "LockReport" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "season" TEXT NOT NULL,
    "week" INTEGER NOT NULL,
    "rosterId" INTEGER NOT NULL,
    "playerId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "reportedBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LockReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LockReport_leagueId_season_week_rosterId_playerId_key" ON "LockReport"("leagueId", "season", "week", "rosterId", "playerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LockReport_leagueId_season_week_idx" ON "LockReport"("leagueId", "season", "week");
