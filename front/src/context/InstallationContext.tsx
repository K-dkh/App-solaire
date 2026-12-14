import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { Installation } from '../domain/types';
import { ApiError, deleteRemoteInstallation, fetchRemoteInstallation } from '../services/api';
import { deleteInstallation, loadInstallation, saveInstallation } from '../storage/installationStorage';
import { useAuth } from './AuthContext';

interface InstallationContextValue {
  installation: Installation | null;
  isLoading: boolean;
  save: (installation: Installation) => Promise<void>;
  remove: () => Promise<void>;
}

const InstallationContext = createContext<InstallationContextValue | undefined>(undefined);

/**
 * Holds the client's installation for every screen. The server is the source of truth: when the
 * user is logged in, the installation is read from the API and the copy kept on the device only
 * serves to show something at once, to work offline and to remember the address (never sent).
 */
export function InstallationProvider({ children }: { children: ReactNode }) {
  const { session, isLoading: isAuthLoading } = useAuth();
  const token = session?.token ?? null;
  const [installation, setInstallation] = useState<Installation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const wasLoggedIn = useRef(false);

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }
    let cancelled = false;
    const loggedOut = wasLoggedIn.current && token === null;
    wasLoggedIn.current = token !== null;

    const load = async () => {
      if (loggedOut) {
        // The next person to use this phone must not see this account's installation.
        await deleteInstallation();
        if (!cancelled) {
          setInstallation(null);
          setIsLoading(false);
        }
        return;
      }
      const local = await loadInstallation();
      if (cancelled) return;
      setInstallation(local);
      setIsLoading(false);
      if (token === null) return;
      try {
        const remote = await fetchRemoteInstallation(local);
        if (cancelled) return;
        if (remote === null) {
          // Deleted on the server (from another device): forget the copy, unless it never reached the server.
          if (local?.remoteId !== undefined) {
            await deleteInstallation();
            setInstallation(null);
          }
        } else if (remote !== local) {
          await saveInstallation(remote);
          setInstallation(remote);
        }
      } catch {
        // Server unreachable or session expired: the copy kept on the device is shown.
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isAuthLoading, token]);

  const save = useCallback(async (next: Installation) => {
    await saveInstallation(next);
    setInstallation(next);
  }, []);

  const remove = useCallback(async () => {
    if (installation?.remoteId !== undefined && token !== null) {
      try {
        await deleteRemoteInstallation(installation.remoteId);
      } catch (error) {
        // Already gone from the server: nothing left to delete there.
        if (!(error instanceof ApiError && error.status === 404)) {
          throw error;
        }
      }
    }
    await deleteInstallation();
    setInstallation(null);
  }, [installation, token]);

  const value = useMemo(
    () => ({ installation, isLoading, save, remove }),
    [installation, isLoading, save, remove],
  );

  return <InstallationContext.Provider value={value}>{children}</InstallationContext.Provider>;
}

export function useInstallation(): InstallationContextValue {
  const context = useContext(InstallationContext);
  if (!context) {
    throw new Error('useInstallation must be used inside InstallationProvider');
  }
  return context;
}
