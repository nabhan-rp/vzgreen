import { useAuth0 } from '@auth0/auth0-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearLocalGuestCarbonLogs,
  createCarbonLog,
  fetchCarbonLogs,
  getLocalGuestCarbonLogs,
} from '../lib/api';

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
  pendingGuestCarbonCount: number;
}

const GUEST_STORAGE_KEY = 'vz_green_guest_id';
const GUEST_ALIAS_STORAGE_KEY = 'vz_green_guest_alias';
const TOKEN_MEMO_TTL_MS = 45_000;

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

function buildSafeReturnTo(): string {
  try {
    const pathname = window.location.pathname || '/';
    const params = new URLSearchParams(window.location.search);
    params.delete('code');
    params.delete('state');
    params.delete('error');
    params.delete('error_description');
    const qs = params.toString();
    const combined = `${pathname}${qs ? `?${qs}` : ''}`;
    if (combined.startsWith('/') && !combined.startsWith('//')) {
      return combined;
    }
  } catch {
    // Fallback to root
  }
  return '/';
}

function humanizeAuthError(rawMsg: string): string {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('access_denied') || lower.includes('user cancelled')) {
    return 'Proses masuk Auth0 SSO dibatalkan. Anda tetap dapat menggunakan mode Tamu atau coba masuk kembali.';
  }
  if (lower.includes('login_required') || lower.includes('consent_required')) {
    return 'Sesi SSO perlu verifikasi ulang di accounts.vz.gay. Klik Masuk SSO untuk memperbarui sesi.';
  }
  if (lower.includes('invalid state') || lower.includes('missing transaction')) {
    return 'Sesi callback Auth0 kedaluwarsa (kemungkinan tab dibuka terlalu lama). Silakan klik Coba Ulang.';
  }
  if (lower.includes('timeout') || lower.includes('network')) {
    return 'Koneksi ke accounts.vz.gay melampaui batas waktu. Periksa koneksi internet lalu coba lagi.';
  }
  return rawMsg;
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
  const [pendingGuestCarbonCount, setPendingGuestCarbonCount] = useState<number>(0);

  // In-memory token deduplication & short-TTL memoization (never persisted to localStorage)
  const tokenCacheRef = useRef<{ token: string; expiresAt: number } | null>(null);
  const tokenInFlightRef = useRef<Promise<string> | null>(null);

  const auth0Domain = (import.meta.env.VITE_AUTH0_DOMAIN || 'accounts.vz.gay').trim();
  const accountPortalUrl = (
    import.meta.env.VITE_ACCOUNT_PORTAL_URL || 'https://myaccount.vz.gay'
  ).trim();

  const isSso = Boolean(isAuthenticated && user?.sub);
  const ssoUsername = isSso && user ? deriveSsoHandle(user) : '';
  const email = isSso && typeof user?.email === 'string' ? user.email.trim() : '';
  const avatarUrl = isSso ? sanitizeAvatarUrl(user?.picture) : '';
  const actorKey = isSso && user?.sub ? deriveSsoActorKey(user.sub) : guestId;
  const displayName = isSso
    ? (typeof user?.name === 'string' && user.name.trim()) || ssoUsername
    : guestAlias || 'Guest';

  // Clear in-memory token cache if auth identity changes
  useEffect(() => {
    if (!isSso) {
      tokenCacheRef.current = null;
      tokenInFlightRef.current = null;
    }
  }, [isSso, actorKey]);

  // Detect any local guest carbon logs waiting to be migrated once user signs into SSO
  const refreshPendingGuestCount = useCallback(() => {
    if (!isSso) {
      setPendingGuestCarbonCount(0);
      return;
    }
    const localGuestLogs = getLocalGuestCarbonLogs(guestId);
    setPendingGuestCarbonCount(localGuestLogs.length);
  }, [guestId, isSso]);

  useEffect(() => {
    refreshPendingGuestCount();
  }, [refreshPendingGuestCount]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === GUEST_ALIAS_STORAGE_KEY) {
        setGuestAlias(readStoredGuestAlias());
      }
      if (e.key === 'vz_green_carbon_logs_v1') {
        refreshPendingGuestCount();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshPendingGuestCount]);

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

  const clearAuthError = useCallback(() => {
    setActionError(null);
  }, []);

  const loginWithSso = useCallback(async () => {
    setActionError(null);
    try {
      await loginWithRedirect({
        appState: {
          returnTo: buildSafeReturnTo(),
        },
      });
    } catch (err) {
      setActionError(
        humanizeAuthError(err instanceof Error ? err.message : 'Unable to start Auth0 login')
      );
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
          returnTo: buildSafeReturnTo(),
        },
      });
    } catch (err) {
      setActionError(
        humanizeAuthError(err instanceof Error ? err.message : 'Unable to start Auth0 signup')
      );
    }
  }, [loginWithRedirect]);

  const logoutSso = useCallback(async () => {
    setActionError(null);
    tokenCacheRef.current = null;
    tokenInFlightRef.current = null;
    try {
      await logout({
        logoutParams: {
          returnTo: window.location.origin,
        },
      });
    } catch (err) {
      setActionError(
        humanizeAuthError(err instanceof Error ? err.message : 'Unable to sign out')
      );
    }
  }, [logout]);

  const getAccessToken = useCallback(async (): Promise<string> => {
    if (!isAuthenticated) return '';
    const now = Date.now();
    if (tokenCacheRef.current && tokenCacheRef.current.expiresAt > now) {
      return tokenCacheRef.current.token;
    }
    if (tokenInFlightRef.current) {
      return tokenInFlightRef.current;
    }

    const promise = (async () => {
      try {
        const token = await getAccessTokenSilently();
        if (typeof token === 'string' && token.length > 0) {
          tokenCacheRef.current = { token, expiresAt: Date.now() + TOKEN_MEMO_TTL_MS };
          return token;
        }
        return '';
      } catch {
        tokenCacheRef.current = null;
        return '';
      } finally {
        tokenInFlightRef.current = null;
      }
    })();

    tokenInFlightRef.current = promise;
    return promise;
  }, [getAccessTokenSilently, isAuthenticated]);

  const migrateGuestCarbonToSso = useCallback(async (): Promise<{
    imported: number;
    skipped: number;
  }> => {
    if (!isSso) return { imported: 0, skipped: 0 };
    const guestLogs = getLocalGuestCarbonLogs(guestId);
    if (guestLogs.length === 0) {
      setPendingGuestCarbonCount(0);
      return { imported: 0, skipped: 0 };
    }

    const existingSsoLogs = await fetchCarbonLogs(actorKey).catch(() => []);
    const existingKeys = new Set(
      existingSsoLogs.map((l) => `${l.logDate}|${Number(l.totalKg).toFixed(2)}`)
    );

    let imported = 0;
    let skipped = 0;

    for (const entry of guestLogs) {
      const sig = `${entry.logDate}|${Number(entry.totalKg).toFixed(2)}`;
      if (existingKeys.has(sig)) {
        skipped += 1;
        continue;
      }
      await createCarbonLog({
        actorKey,
        actorType: 'sso',
        displayName,
        logDate: entry.logDate,
        transportKg: entry.transportKg,
        energyKg: entry.energyKg,
        foodKg: entry.foodKg,
        wasteKg: entry.wasteKg,
        note: entry.note || '',
      });
      existingKeys.add(sig);
      imported += 1;
    }

    clearLocalGuestCarbonLogs(guestId);
    setPendingGuestCarbonCount(0);
    return { imported, skipped };
  }, [actorKey, displayName, guestId, isSso]);

  const rawSdkError = auth0SdkError ? humanizeAuthError(auth0SdkError.message) : null;
  const authError = actionError || rawSdkError;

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
    pendingGuestCarbonCount,
  };

  return {
    identity,
    loginWithSso,
    signupWithSso,
    logoutSso,
    getAccessToken,
    saveGuestAlias,
    clearGuestAlias,
    clearAuthError,
    migrateGuestCarbonToSso,
  };
}
