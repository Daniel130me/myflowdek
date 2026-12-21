import 'next-auth';
import 'next-auth/jwt';
import type { AccountFocus } from '@/shared/account/account-focus';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      jobTitle?: string;
      avatarColor?: string;
      onboardedAt?: string | null;
      accountFocus?: AccountFocus;
      sessionVersion?: number;
    };
  }

  interface User {
    id: string;
    email: string;
    name?: string | null;
    jobTitle?: string;
    avatarColor?: string;
    onboardedAt?: Date | null;
    accountFocus?: AccountFocus;
    sessionVersion?: number;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    jobTitle?: string;
    avatarColor?: string;
    onboardedAt?: string | null;
    accountFocus?: AccountFocus;
    sessionVersion?: number;
  }
}
