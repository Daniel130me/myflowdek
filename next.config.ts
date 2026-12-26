import type { NextConfig } from "next";

/**
 * Addresses people type by habit for creating an account. They used to hit a
 * 404; they now land on the sign-up form (the same target as routes.signup()).
 */
const SIGN_UP_ALIASES = ['/signup', '/sign-up', '/register', '/join'];
const SIGN_UP_DESTINATION = '/login?mode=signup';

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: [
    'ais-dev-tddx5gz5mxc7hf55ed5r3h-524341738694.europe-west2.run.app',
    'ais-pre-tddx5gz5mxc7hf55ed5r3h-524341738694.europe-west2.run.app',
  ],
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
