import { useCallback, useEffect, useState } from 'react';

export interface GreenIdentity {
  mode: 'guest' | 'sso';
  actorKey: string;
  displayName: string;
  guestId: string;
  ssoUsername: string;
  hasAuth0Client: boolean;
}

const GUEST_STORAGE_KEY = 'vz_green_guest_id';
const SSO_STORAGE_KEY = 'vz_sso_session';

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

function readStoredSsoUsername(): string {
  try {
    const raw = localStorage.getItem(SSO_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { isAuthenticated?: boolean; username?: string };
    if (parsed.isAuthenticated && typeof parsed.username === 'string' && parsed.username.trim()) {
      return parsed.username.trim().slice(0, 48);
    }
  } catch {
    // Ignore storage read issues
  }
  return '';
}

export function useGreenIdentity() {
  const [guestId] = useState<string>(() => getOrCreateGuestId());
  const [ssoUsername, setSsoUsername] = useState<string>(() => readStoredSsoUsername());

  const auth0Domain = (import.meta.env.VITE_AUTH0_DOMAIN || 'accounts.vz.gay').trim();
  const auth0ClientId = (import.meta.env.VITE_AUTH0_CLIENT_ID || '').trim();
  const auth0RedirectUri = (
    import.meta.env.VITE_AUTH0_REDIRECT_URI ||
    (typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://green.vz.gay/')
  ).trim();
  const hasAuth0Client = auth0ClientId.length > 0;

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SSO_STORAGE_KEY) {
        setSsoUsername(readStoredSsoUsername());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const connectLocalSso = useCallback((username: string) => {
    const clean = username
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .slice(0, 36);
    const finalName = clean || 'vz.member';
    try {
      const existingRaw = localStorage.getItem(SSO_STORAGE_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      localStorage.setItem(
        SSO_STORAGE_KEY,
        JSON.stringify({
          ...existing,
          isAuthenticated: true,
          username: finalName,
        })
      );
    } catch {
      // Ignore storage write issues
    }
    setSsoUsername(finalName);
  }, []);

  const disconnectSso = useCallback(() => {
    try {
      localStorage.setItem(
        SSO_STORAGE_KEY,
        JSON.stringify({
          isAuthenticated: false,
          username: '',
          birthDate: '',
        })
      );
    } catch {
      // Ignore storage write issues
    }
    setSsoUsername('');
  }, []);

  const getAuth0LoginUrl = useCallback(() => {
    if (!hasAuth0Client) {
      return 'https://myaccount.vz.gay';
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: auth0ClientId,
      redirect_uri: auth0RedirectUri,
      scope: 'openid profile email',
    });
    return `https://${auth0Domain}/authorize?${params.toString()}`;
  }, [auth0ClientId, auth0Domain, auth0RedirectUri, hasAuth0Client]);

  const isSso = ssoUsername.length > 0;
  const actorKey = isSso
    ? `sso_${ssoUsername.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`
    : guestId;

  const identity: GreenIdentity = {
    mode: isSso ? 'sso' : 'guest',
    actorKey,
    displayName: isSso ? ssoUsername : 'Guest',
    guestId,
    ssoUsername,
    hasAuth0Client,
  };

  return {
    identity,
    connectLocalSso,
    disconnectSso,
    getAuth0LoginUrl,
  };
}
