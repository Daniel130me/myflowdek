-- Per-file access. Additive only: every existing file keeps PROJECT visibility,
-- so nothing changes for current users until someone restricts a file.

-- CreateEnum
CREATE TYPE "FileVisibility" AS ENUM ('PROJECT', 'RESTRICTED');

-- AlterTable
ALTER TABLE "File" ADD COLUMN     "visibility" "FileVisibility" NOT NULL DEFAULT 'PROJECT';

-- CreateTable
CREATE TABLE "FileAccess" (
    "fileId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileAccess_pkey" PRIMARY KEY ("fileId","userId")
);

-- CreateIndex
CREATE INDEX "FileAccess_userId_idx" ON "FileAccess"("userId");

-- AddForeignKey
ALTER TABLE "FileAccess" ADD CONSTRAINT "FileAccess_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "File"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FileAccess" ADD CONSTRAINT "FileAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FileAccess" ADD CONSTRAINT "FileAccess_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

