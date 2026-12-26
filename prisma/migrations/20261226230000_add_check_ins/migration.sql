-- Daily check-ins: a person's on track / blocked / done answer per task per day.
-- Also stores each person's time zone so 'today' and 9am mean their own.
-- Additive only: new columns with defaults, two new tables.
ALTER TABLE "User" ADD COLUMN "timezone" TEXT;
ALTER TABLE "User" ADD COLUMN "timezoneManual" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "checkInsEnabled" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "CheckIn" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckIn_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CheckInRound" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckInRound_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CheckIn_userId_taskId_date_key" ON "CheckIn"("userId", "taskId", "date");
CREATE INDEX "CheckIn_taskId_createdAt_idx" ON "CheckIn"("taskId", "createdAt");
CREATE UNIQUE INDEX "CheckInRound_userId_date_key" ON "CheckInRound"("userId", "date");

ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CheckInRound" ADD CONSTRAINT "CheckInRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
