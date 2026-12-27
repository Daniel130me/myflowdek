-- Once-per-period claims for background jobs run by the app's own scheduler.
-- Additive only: one new table.
CREATE TABLE "ScheduledJobRun" (
    "job" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScheduledJobRun_pkey" PRIMARY KEY ("job","slot")
);
