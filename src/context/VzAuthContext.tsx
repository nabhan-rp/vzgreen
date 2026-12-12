import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  buildVzLogoutUrl,
  completeVzOidcCallbackIfPresent,
  getVzAccountsIssuer,
  logoutVzAuthSession,
  refreshVzOidcToken,
  restoreVzAuthSession,
  startVzOidcRedirect,
  type VzOidcUser,
} from '../lib/vzOidc';

interface VzAuthMemorySession {
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  expiresAt: number;
  user: VzOidcUser;
}

interface VzAuthContextValue {
  isLoading: boolean;
  isAuthenticated: boolean;
  user: VzOidcUser | null;
  error: string | null;
  issuer: string;
  loginWithRedirect: (options?: { screenHint?: 'login' | 'signup'; returnTo?: string }) => Promise<void>;
  logout: (options?: { remote?: boolean }) => Promise<void>;
  getAccessToken: () => Promise<string>;
  clearError: () => void;
}

const VzAuthContext = createContext<VzAuthContextValue | null>(null);

export function VzAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<VzAuthMemorySession | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const sessionRef = useRef<VzAuthMemorySession | null>(null);
  const refreshInFlightRef = useRef<Promise<string> | null>(null);
  const callbackHandledRef = useRef<boolean>(false);

  const issuer = useMemo(() => getVzAccountsIssuer(), []);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  // Handle OIDC PKCE callback OR restore encrypted HttpOnly reload session once on initial mount
  useEffect(() => {
    if (callbackHandledRef.current) return;
    callbackHandledRef.current = true;

    let active = true;
    (async () => {
      try {
        const result = await completeVzOidcCallbackIfPresent();
        if (!active) return;

        if (result.handled) {
          if (result.session) {
            const nextSession: VzAuthMemorySession = {
              accessToken: result.session.accessToken,
              refreshToken: result.session.refreshToken,
              idToken: result.session.idToken,
              expiresAt: result.session.expiresAt,
              user: result.session.user,
            };
            sessionRef.current = nextSession;
            setSession(nextSession);
            setError(null);
          } else if (result.error) {
            setError(result.error);
          }

          window.history.replaceState({}, document.title, result.returnTo);
          window.dispatchEvent(new PopStateEvent('popstate'));
          return;
        }

        // Not an OAuth callback: silently restore sealed HttpOnly session across page reload
        const restored = await restoreVzAuthSession();
        if (!active) return;
        if (restored) {
          const nextSession: VzAuthMemorySession = {
            accessToken: restored.accessToken,
            refreshToken: restored.refreshToken,
            idToken: restored.idToken,
            expiresAt: restored.expiresAt,
            user: restored.user,
          };
          sessionRef.current = nextSession;
          setSession(nextSession);
          setError(null);
        } else if (window.location.pathname === '/auth/callback') {
          window.history.replaceState({}, document.title, '/');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'network_error');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const loginWithRedirect = useCallback(
    async (options?: { screenHint?: 'login' | 'signup'; returnTo?: string }) => {
      setError(null);
      try {
        await startVzOidcRedirect(options);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to start sign-in');
      }
    },
    []
  );

  const logout = useCallback(async (options?: { remote?: boolean }) => {
    const activeToken = sessionRef.current?.accessToken || '';
    const idTokenHint = sessionRef.current?.idToken || null;
    sessionRef.current = null;
    refreshInFlightRef.current = null;
    setSession(null);
    setError(null);

    await logoutVzAuthSession(activeToken || undefined);

    if (options?.remote) {
      const logoutUrl = await buildVzLogoutUrl(idTokenHint);
      if (logoutUrl) {
        window.location.assign(logoutUrl);
      }
    }
  }, []);

  const getAccessToken = useCallback(async (): Promise<string> => {
    const current = sessionRef.current;
    if (!current) return '';

    // Return cached in-memory token if still valid with a 60s safety buffer
    if (current.expiresAt > Date.now() + 60_000) {
      return current.accessToken;
    }

    if (!current.refreshToken) {
      return current.expiresAt > Date.now() ? current.accessToken : '';
    }

    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const promise = (async () => {
      try {
        const refreshed = await refreshVzOidcToken(current.refreshToken!);
        if (!refreshed) {
          return current.expiresAt > Date.now() ? current.accessToken : '';
        }
        const updated: VzAuthMemorySession = {
          ...current,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          idToken: refreshed.idToken ?? current.idToken,
          expiresAt: refreshed.expiresAt,
        };
        sessionRef.current = updated;
        setSession(updated);
        return updated.accessToken;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = promise;
    return promise;
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = useMemo<VzAuthContextValue>(
    () => ({
      isLoading,
      isAuthenticated: Boolean(session?.user?.sub),
      user: session?.user ?? null,
      error,
      issuer,
      loginWithRedirect,
      logout,
      getAccessToken,
      clearError,
    }),
    [clearError, error, getAccessToken, isLoading, issuer, loginWithRedirect, logout, session]
  );

  return <VzAuthContext.Provider value={value}>{children}</VzAuthContext.Provider>;
}

export function useVzAuth(): VzAuthContextValue {
  const ctx = useContext(VzAuthContext);
  if (!ctx) {
    throw new Error('useVzAuth must be used inside <VzAuthProvider>');
  }
  return ctx;
}
