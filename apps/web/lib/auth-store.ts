'use client';

import { create } from 'zustand';

export interface SessionUser {
  id: string;
  nif: string;
  fullName: string;
  phone: string;
  email: string;
  roles: string[];
}

interface AuthState {
  accessToken: string | null;
  user: SessionUser | null;
  hasHydrated: boolean;
  setSession: (session: { accessToken: string; user: SessionUser }) => void;
  clearSession: () => void;
  setHasHydrated: (value: boolean) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
    accessToken: null,
    user: null,
    hasHydrated: false,
    setSession: (session) => set(session),
    clearSession: () => set({ accessToken: null, user: null }),
    setHasHydrated: (hasHydrated) => set({ hasHydrated }),
  }));
