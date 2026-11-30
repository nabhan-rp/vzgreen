import { useAuth0 } from '@auth0/auth0-react';
import { useCallback, useEffect, useState } from 'react';

export interface GreenIdentity {
  mode: 'guest' | 'sso';
  actorKey: string;
  displayName: string;
  guestId: string;
  guestAlias: string;
  ssoUsername: string;
  email: string;
  avatarUrl: string;
  isAuthLoading: boolean;
  authError: string | null;
  auth0Domain: string;
  accountPortalUrl: string;
}

const GUEST_STORAGE_KEY = 'vz_green_guest_id';
const GUEST_ALIAS_STORAGE_KEY = 'vz_green_guest_alias';

function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem(GUEST_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const generated = `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    localStorage.setItem(GUEST_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'guest_ephemeral_session';
  }
}

function sanitizeGuestAlias(raw: string): string {
  return raw
    .trim()
    .replace(/[^\p{L}\p{N}._\s-]/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, 36);
}

function readStoredGuestAlias(): string {
  try {
    const raw = localStorage.getItem(GUEST_ALIAS_STORAGE_KEY);
    if (!raw) return '';
    return sanitizeGuestAlias(raw);
  } catch {
    return '';
  }
}

function sanitizeAvatarUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function deriveSsoActorKey(sub: string): string {
  const cleaned = sub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 88);
  return cleaned.length >= 4 ? `sso_${cleaned}` : 'sso_member';
}

function deriveSsoHandle(user: {
  nickname?: string;
  preferred_username?: string;
  email?: string;
  name?: string;
}): string {
  const candidate =
    user.nickname ||
    user.preferred_username ||
    (user.email ? user.email.split('@')[0] : '') ||
    user.name ||
    'vz.member';
  const clean = candidate
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 36);
  return clean || 'vz.member';
}

export function useGreenIdentity() {
  const {
    isLoading: isAuthLoading,
    isAuthenticated,
    user,
    error: auth0SdkError,
    loginWithRedirect,
    logout,
    getAccessTokenSilently,
  } = useAuth0();

  const [guestId] = useState<string>(() => getOrCreateGuestId());
  const [guestAlias, setGuestAlias] = useState<string>(() => readStoredGuestAlias());
  const [actionError, setActionError] = useState<string | null>(null);

  const auth0Domain = (import.meta.env.VITE_AUTH0_DOMAIN || 'accounts.vz.gay').trim();
  const accountPortalUrl = (
    import.meta.env.VITE_ACCOUNT_PORTAL_URL || 'https://myaccount.vz.gay'
  ).trim();

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === GUEST_ALIAS_STORAGE_KEY) {
        setGuestAlias(readStoredGuestAlias());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const saveGuestAlias = useCallback((rawAlias: string) => {
    const clean = sanitizeGuestAlias(rawAlias);
    try {
      if (clean) {
        localStorage.setItem(GUEST_ALIAS_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(GUEST_ALIAS_STORAGE_KEY);
      }
    } catch {
      // Ignore storage write issues
    }
    setGuestAlias(clean);
    return clean;
  }, []);

  const clearGuestAlias = useCallback(() => {
    try {
      localStorage.removeItem(GUEST_ALIAS_STORAGE_KEY);
    } catch {
      // Ignore storage remove issues
    }
    setGuestAlias('');
  }, []);

  const loginWithSso = useCallback(async () => {
    setActionError(null);
    try {
      await loginWithRedirect({
        appState: {
          returnTo: window.location.pathname || '/',
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start Auth0 login');
    }
  }, [loginWithRedirect]);

  const signupWithSso = useCallback(async () => {
    setActionError(null);
    try {
      await loginWithRedirect({
        authorizationParams: {
          screen_hint: 'signup',
        },
        appState: {
          returnTo: window.location.pathname || '/',
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start Auth0 signup');
    }
  }, [loginWithRedirect]);

  const logoutSso = useCallback(async () => {
    setActionError(null);
    try {
      await logout({
        logoutParams: {
          returnTo: window.location.origin,
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to sign out');
    }
  }, [logout]);

  const getAccessToken = useCallback(async (): Promise<string> => {
    if (!isAuthenticated) return '';
    try {
      const token = await getAccessTokenSilently();
      return typeof token === 'string' ? token : '';
    } catch {
      return '';
    }
  }, [getAccessTokenSilently, isAuthenticated]);

  const isSso = Boolean(isAuthenticated && user?.sub);
  const ssoUsername = isSso && user ? deriveSsoHandle(user) : '';
  const email = isSso && typeof user?.email === 'string' ? user.email.trim() : '';
  const avatarUrl = isSso ? sanitizeAvatarUrl(user?.picture) : '';
  const actorKey = isSso && user?.sub ? deriveSsoActorKey(user.sub) : guestId;

  const displayName = isSso
    ? (typeof user?.name === 'string' && user.name.trim()) || ssoUsername
    : guestAlias || 'Guest';

  const authError = actionError || (auth0SdkError ? auth0SdkError.message : null);

  const identity: GreenIdentity = {
    mode: isSso ? 'sso' : 'guest',
    actorKey,
    displayName,
    guestId,
    guestAlias,
    ssoUsername,
    email,
    avatarUrl,
    isAuthLoading,
    authError,
    auth0Domain,
    accountPortalUrl,
  };

  return {
    identity,
    loginWithSso,
    signupWithSso,
    logoutSso,
    getAccessToken,
    saveGuestAlias,
    clearGuestAlias,
  };
}
