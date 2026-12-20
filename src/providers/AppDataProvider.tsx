'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useAppStoreState, AppStoreState } from '@/features/core/store/useAppStore';

const AppDataContext = createContext<AppStoreState | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const value = useAppStoreState();
  const { data: session } = useSession();

  // Connect the authenticated session user to the application identity.
  // This replaces the hard-coded CURRENT_USER_ID = 'u5' — the store's
  // currentUserId now comes from session.user.id (the real authenticated
  // user). Falls back to the demo constant when no session is active.
  useEffect(() => {
    if (session?.user?.id) {
      value.setCurrentUserId(session.user.id);
    }
    if (session?.user?.name) {
      value.setCurrentUserName(session.user.name);
    }
  }, [session?.user?.id, session?.user?.name, value]);

  // Register the signed-in user in the member directory straight away, so
  // their own avatar shows their initials and colour on every screen (it
  // otherwise waited for a project's member list to load).
  const { registerMembers } = value;
  const sessionUser = session?.user;
  useEffect(() => {
    if (!sessionUser?.id) return;
    registerMembers([{
      id: sessionUser.id,
      name: sessionUser.name ?? sessionUser.email ?? '',
      role: sessionUser.jobTitle ?? undefined,
      color: sessionUser.avatarColor ?? undefined,
    }]);
  }, [sessionUser?.id, sessionUser?.name, sessionUser?.email, sessionUser?.jobTitle, sessionUser?.avatarColor, registerMembers]);

  return (
    <AppDataContext.Provider value={value}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData(): AppStoreState {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useAppData must be used within a AppDataProvider');
  }
  return context;
}

export function useOptionalAppData(): AppStoreState | null {
  return useContext(AppDataContext);
}
