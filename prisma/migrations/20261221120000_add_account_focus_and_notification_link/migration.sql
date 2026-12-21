-- Freelancer-first onboarding: what each account mainly signed up for.
-- Additive only: every existing account becomes TEAM through the default.
CREATE TYPE "AccountFocus" AS ENUM ('TEAM', 'FREELANCE');

ALTER TABLE "User" ADD COLUMN "accountFocus" "AccountFocus" NOT NULL DEFAULT 'TEAM';

-- Lets a notice open the exact page it is about. Nullable, so existing
-- notices keep their current project/task behaviour.
ALTER TABLE "Notification" ADD COLUMN "link" TEXT;
