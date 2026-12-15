-- D243: per-version replay grades. IF NOT EXISTS because lib/lockin/regrade.js runs the same
-- statement on first use.

-- CreateTable
CREATE TABLE IF NOT EXISTS "LockGrade" (
    "leagueId" TEXT NOT NULL,
    "rosterId" INTEGER NOT NULL,
    "season" TEXT NOT NULL,
    "week" INTEGER NOT NULL,
    "version" TEXT NOT NULL,
    "diff" DOUBLE PRECISION NOT NULL,
    "banked" DOUBLE PRECISION,
    "modelBanked" DOUBLE PRECISION,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LockGrade_pkey" PRIMARY KEY ("leagueId","rosterId","season","week","version")
);
