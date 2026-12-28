import type { NextConfig } from "next";

/**
 * Addresses people type by habit for creating an account. They used to hit a
 * 404; they now land on the sign-up form (the same target as routes.signup()).
 */
const SIGN_UP_ALIASES = ['/signup', '/sign-up', '/register', '/join'];
const SIGN_UP_DESTINATION = '/login?mode=signup';

/** Two years, the usual value for HSTS. */
const HSTS_MAX_AGE_SECONDS = 63_072_000;

/**
 * Security headers on every response.
 *
 * NON-STANDARD (flagged on purpose): the Content-Security-Policy below only
 * covers framing, <base> and plugins. A full script policy needs a nonce on
 * every inline script Next.js writes, and the Google Drive picker and payment
 * pages load outside scripts; that is a larger change best done with its own
 * testing. These headers close the common holes today.
 */
const SECURITY_HEADERS = [
  // Always use HTTPS for this site from now on (browsers ignore it over plain http).
  { key: 'Strict-Transport-Security', value: `max-age=${HSTS_MAX_AGE_SECONDS}; includeSubDomains` },
  // No other site may show these pages inside a frame (clickjacking).
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  // Don't let browsers guess a file's type from its content.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Send only the site, not the full address, to other sites.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // The app never needs these device features.
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: [
    'ais-dev-tddx5gz5mxc7hf55ed5r3h-524341738694.europe-west2.run.app',
    'ais-pre-tddx5gz5mxc7hf55ed5r3h-524341738694.europe-west2.run.app',
  ],
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      // The service worker must never be served from a cache, or a fixed
      // version could take days to reach people.
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }] },
    ];
  },
  async redirects() {
    return SIGN_UP_ALIASES.map((source) => ({
      source,
      destination: SIGN_UP_DESTINATION,
      // Temporary so the sign-up page can move later without browsers caching this.
      permanent: false,
    }));
  },
};

export default nextConfig;
