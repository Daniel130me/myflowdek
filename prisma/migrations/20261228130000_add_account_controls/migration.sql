-- Account controls: email preferences, pending email change, two-step sign-in
-- (authenticator secret + backup codes). Additive only: nullable columns,
-- booleans that default to the current behaviour (on), and one new table.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailApprovalReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "emailTalentUpdates" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pendingEmail" TEXT,
ADD COLUMN     "twoFactorEnabledAt" TIMESTAMP(3),
ADD COLUMN     "twoFactorLastStep" INTEGER,
ADD COLUMN     "twoFactorSecret" TEXT;

-- CreateTable
CREATE TABLE "TwoFactorBackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TwoFactorBackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TwoFactorBackupCode_userId_idx" ON "TwoFactorBackupCode"("userId");

-- AddForeignKey
ALTER TABLE "TwoFactorBackupCode" ADD CONSTRAINT "TwoFactorBackupCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

