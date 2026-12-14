import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import * as auth from '../services/auth';
import type { RegisterInput, Session } from '../services/auth';

interface AuthContextValue {
  session: Session | null;
  isLoading: boolean;
  /** The API refused the saved token: the user has to log in again to see the data of the server. */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  /** The e-mail of the account changed (FCT-04). */
  updateEmail: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Keeps the logged-in user for every screen. The session survives app restarts (FCT-02). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    auth
      .loadSession()
      .then(setSession)
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => auth.onSessionExpired(() => setSessionExpired(true)), []);

  const login = useCallback(async (email: string, password: string) => {
    setSession(await auth.login(email, password));
    setSessionExpired(false);
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    setSession(await auth.register(input));
    setSessionExpired(false);
  }, []);

  const updateEmail = useCallback(async (email: string) => {
    const updated = await auth.updateSessionEmail(email);
    if (updated) setSession(updated);
  }, []);

  const logout = useCallback(async () => {
    await auth.logout();
    setSession(null);
    setSessionExpired(false);
  }, []);

  const value = useMemo(
    () => ({ session, isLoading, sessionExpired, login, register, logout, updateEmail }),
    [session, isLoading, sessionExpired, login, register, logout, updateEmail],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
