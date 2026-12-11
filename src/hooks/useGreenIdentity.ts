import { useCallback, useEffect, useState } from 'react';
import { useVzAuth } from '../context/VzAuthContext';
import {
  clearLocalGuestCarbonLogs,
  createCarbonLog,
  fetchCarbonLogs,
  getLocalGuestCarbonLogs,
} from '../lib/api';
import { getVzAccountPortalUrl } from '../lib/vzOidc';

export interface GreenIdentity {
  mode: 'guest' | 'sso';
  actorKey: string;
  vzSub: string;
  legacyAuth0Sub: string;
  displayName: string;
  guestId: string;
  guestAlias: string;
  ssoUsername: string;
  email: string;
  vzMail: string;
  avatarUrl: string;
  isAuthLoading: boolean;
  authError: string | null;
  accountsDomain: string;
  accountPortalUrl: string;
  pendingGuestCarbonCount: number;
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

function deriveAccountActorKey(sub: string): string {
  const cleaned = sub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 88);
  return cleaned.length >= 4 ? `sso_${cleaned}` : 'sso_member';
}

function deriveAccountHandle(user: {
  nickname?: string;
  preferredUsername?: string;
  email?: string;
  name?: string;
}): string {
  const candidate =
    user.nickname ||
    user.preferredUsername ||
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
    params.delete('iss');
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
    return 'Proses masuk Akun VZ dibatalkan. Anda tetap dapat menggunakan mode Tamu atau coba masuk kembali.';
  }
  if (lower.includes('login_required') || lower.includes('consent_required')) {
    return 'Sesi Akun VZ perlu verifikasi ulang di accounts.vz.gay. Klik Masuk Akun VZ untuk melanjutkan.';
  }
  if (lower.includes('invalid_state') || lower.includes('invalid_nonce')) {
    return 'Sesi masuk kedaluwarsa (kemungkinan halaman dibuka terlalu lama). Silakan klik Coba Ulang.';
  }
  if (lower.includes('token_exchange_failed') || lower.includes('network') || lower.includes('fetch')) {
    return 'Belum dapat terhubung ke layanan Akun VZ (accounts.vz.gay). Periksa koneksi atau coba beberapa saat lagi.';
  }
  return 'Tidak dapat menyelesaikan proses masuk Akun VZ saat ini. Silakan coba lagi.';
}

export function useGreenIdentity() {
  const {
    isLoading: isAuthLoading,
    isAuthenticated,
    user,
    error: oidcError,
    issuer,
    loginWithRedirect,
    logout,
    getAccessToken,
    clearError: clearOidcError,
  } = useVzAuth();

  const [guestId] = useState<string>(() => getOrCreateGuestId());
  const [guestAlias, setGuestAlias] = useState<string>(() => readStoredGuestAlias());
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingGuestCarbonCount, setPendingGuestCarbonCount] = useState<number>(0);

  const accountsDomain = issuer.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const accountPortalUrl = getVzAccountPortalUrl();

  const isSignedIn = Boolean(isAuthenticated && user?.sub);
  const vzSub = isSignedIn && user?.sub ? user.sub : '';
  const legacyAuth0Sub = isSignedIn && user?.legacyAuth0Sub ? user.legacyAuth0Sub : '';
  const ssoUsername = isSignedIn && user ? deriveAccountHandle(user) : '';
  const email = isSignedIn && typeof user?.email === 'string' ? user.email.trim() : '';
  const vzMail = isSignedIn && typeof user?.vzMail === 'string' ? user.vzMail.trim() : '';
  const avatarUrl = isSignedIn ? sanitizeAvatarUrl(user?.picture) : '';
  const actorKey = isSignedIn && vzSub ? deriveAccountActorKey(vzSub) : guestId;
  const displayName = isSignedIn
    ? (typeof user?.name === 'string' && user.name.trim()) || ssoUsername
    : guestAlias || 'Tamu';

  // Detect any local guest carbon logs waiting to be merged once user signs into Akun VZ
  const refreshPendingGuestCount = useCallback(() => {
    if (!isSignedIn) {
      setPendingGuestCarbonCount(0);
      return;
    }
    const localGuestLogs = getLocalGuestCarbonLogs(guestId);
    setPendingGuestCarbonCount(localGuestLogs.length);
  }, [guestId, isSignedIn]);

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
    clearOidcError();
  }, [clearOidcError]);

  const loginWithSso = useCallback(async () => {
    setActionError(null);
    try {
      await loginWithRedirect({
        screenHint: 'login',
        returnTo: buildSafeReturnTo(),
      });
    } catch (err) {
      setActionError(
        humanizeAuthError(err instanceof Error ? err.message : 'Unable to start sign-in')
      );
    }
  }, [loginWithRedirect]);

  const signupWithSso = useCallback(async () => {
    setActionError(null);
    try {
      await loginWithRedirect({
        screenHint: 'signup',
        returnTo: buildSafeReturnTo(),
      });
    } catch (err) {
      setActionError(
        humanizeAuthError(err instanceof Error ? err.message : 'Unable to start sign-up')
      );
    }
  }, [loginWithRedirect]);

  const logoutSso = useCallback(async () => {
    setActionError(null);
    try {
      await logout({ remote: false });
    } catch (err) {
      setActionError(
        humanizeAuthError(err instanceof Error ? err.message : 'Unable to sign out')
      );
    }
  }, [logout]);

  const migrateGuestCarbonToSso = useCallback(async (): Promise<{
    imported: number;
    skipped: number;
  }> => {
    if (!isSignedIn) return { imported: 0, skipped: 0 };
    const guestLogs = getLocalGuestCarbonLogs(guestId);
    if (guestLogs.length === 0) {
      setPendingGuestCarbonCount(0);
      return { imported: 0, skipped: 0 };
    }

    const accessToken = await getAccessToken().catch(() => '');
    const existingLogs = await fetchCarbonLogs(actorKey, accessToken || undefined).catch(() => []);
    const existingKeys = new Set(
      existingLogs.map((l) => `${l.logDate}|${Number(l.totalKg).toFixed(2)}`)
    );

    let imported = 0;
    let skipped = 0;

    for (const entry of guestLogs) {
      const sig = `${entry.logDate}|${Number(entry.totalKg).toFixed(2)}`;
      if (existingKeys.has(sig)) {
        skipped += 1;
        continue;
      }
      await createCarbonLog(
        {
          actorKey,
          actorType: 'sso',
          displayName,
          logDate: entry.logDate,
          transportKg: entry.transportKg,
          energyKg: entry.energyKg,
          foodKg: entry.foodKg,
          wasteKg: entry.wasteKg,
          note: entry.note || '',
        },
        accessToken || undefined
      );
      existingKeys.add(sig);
      imported += 1;
    }

    clearLocalGuestCarbonLogs(guestId);
    setPendingGuestCarbonCount(0);
    return { imported, skipped };
  }, [actorKey, displayName, getAccessToken, guestId, isSignedIn]);

  const rawOidcError = oidcError ? humanizeAuthError(oidcError) : null;
  const authError = actionError || rawOidcError;

  const identity: GreenIdentity = {
    mode: isSignedIn ? 'sso' : 'guest',
    actorKey,
    vzSub,
    legacyAuth0Sub,
    displayName,
    guestId,
    guestAlias,
    ssoUsername,
    email,
    vzMail,
    avatarUrl,
    isAuthLoading,
    authError,
    accountsDomain,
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
