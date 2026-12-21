/**
 * Auth-related constants for Swifter Manager.
 *
 * Centralised so the same value is never hard-coded in two places and every
 * "magic number/string" has a name that explains its purpose. Import from
 * here instead of inlining literals.
 */

/** bcrypt cost factor. Higher = slower but more secure; 10 is the documented
 *  baseline and keeps auth latency under ~100ms on typical hardware. */
export const BCRYPT_ROUNDS = 10;

/** Job title assigned to a newly registered user. This is a DISPLAY-ONLY
 *  field (e.g. shown on a profile badge). Authorization NEVER derives from
 *  this — it comes from WorkspaceMember.role / ProjectMember.role. */
export const DEFAULT_JOB_TITLE = 'Project Manager';
/** Starting display title for accounts that signed up to find freelance work. */
export const FREELANCER_JOB_TITLE = 'Freelancer';

/** Avatar colour assigned at registration (picked at random from this palette).
 *  Mirrors the team-member palette in `features/core/model/data.ts` so a
 *  new user visually fits in with seeded users. */
export const AVATAR_COLORS = [
  '#FE8029',
  '#0891B2',
  '#16A34A',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#DB2777',
] as const;

/** Fallback avatar colour when a session has none (e.g. legacy users). */
export const DEFAULT_AVATAR_COLOR = '#FE8029';

/** Fallback job title when a session has none set. */
export const DEFAULT_JOB_TITLE_FALLBACK = 'Project Manager';

/** NextAuth session strategy. JWT keeps the app stateless (no session table). */
export const SESSION_STRATEGY = 'jwt' as const;

/** Explicit NextAuth cookie name shared by session issuance and API proxy. */
export const SESSION_COOKIE_NAME = 'next-auth.session-token';

/** Route NextAuth redirects to when a user must sign in. */
export const LOGIN_PATH = '/login';

/* ----------------------------- input rules ------------------------------ */

/** Minimum password length enforced at registration. */
export const PASSWORD_MIN_LENGTH = 6;

/** Maximum display-name length enforced at registration. */
export const NAME_MAX_LENGTH = 100;

/* --------------------------- localStorage keys -------------------------- */

/** Key under which the one-time onboarding payload is persisted client-side. */
export const ONBOARDING_STORAGE_KEY = 'swifter_manager_onboarding';

/* ------------------------------- demo ----------------------------------- */

/**
 * Credentials for the "Try demo workspace" button.
 *
 * The demo account is created by `prisma/seed.ts` (Wale Johnson, the project
 * manager). Keeping the credentials here means the seed script and the UI
 * button can never drift out of sync.
 */
export const DEMO_CREDENTIALS = {
  email: 'wale.johnson@demo.swiftermanager.com',
  password: 'swifter-demo-123',
} as const;

/** Password assigned to every seeded demo user (so any of them can sign in). */
export const DEMO_PASSWORD = DEMO_CREDENTIALS.password;

/** Domain used for seeded demo emails (e.g. `wale.johnson@demo.swiftermanager.com`). */
export const DEMO_EMAIL_DOMAIN = 'demo.swiftermanager.com';

/**
 * Master switch for every demo-account path: the login button, the
 * credentials-provider auto-provision and the demo fixtures.
 *
 * Strictly dev-only by design (audit H-18 / Low: demo-credentials gating):
 * the credentials ship in the client bundle, so a production build must
 * never accept them. Every call site imports THIS constant instead of
 * re-deriving `NODE_ENV` inline, so the policy can never drift between
 * the UI, the server and the store.
 */
export const IS_DEMO_ENV = process.env.NODE_ENV !== 'production';
