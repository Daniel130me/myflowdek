import NextAuth from 'next-auth';
import { buildAuthOptions } from '@/lib/auth';

/**
 * NextAuth's sign-in, callback and session endpoints. Options are built per
 * request so sign-in methods set on the admin page (Google) apply at once.
 */
async function handler(req: Request, context: { params: Promise<{ nextauth: string[] }> }) {
  return NextAuth(await buildAuthOptions())(req, context);
}

export { handler as GET, handler as POST };
