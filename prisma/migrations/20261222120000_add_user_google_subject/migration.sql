-- Sign in with Google: Google's stable id for a person, set on their first
-- Google sign-in. Additive and nullable; existing accounts are unchanged.
ALTER TABLE "User" ADD COLUMN "googleSubject" TEXT;

CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");
