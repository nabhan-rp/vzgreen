/**
 * Lightweight, zero-dependency OIDC PKCE (S256) browser client for Akun VZ (https://accounts.vz.gay).
 * - Matches the registered `vzgreen` first-party public client in vzaccounts:
 *   redirect_uri: https://green.vz.gay/auth/callback, scopes: openid profile email, PKCE S256.
 * - Stores ONLY the short-lived redirect transaction (state, codeVerifier, nonce, returnTo) in sessionStorage
 *   and deletes it immediately upon callback.
 * - Tokens are exchanged through same-origin /api/auth/exchange (Worker VZACCOUNTS Service Binding),
 *   persisted across reloads exclusively in an AES-256-GCM sealed HttpOnly cookie (never localStorage/sessionStorage),
 *   and kept in JS memory during the active page lifecycle.
 */

export interface VzOidcUser {
  sub: string;
  legacyAuth0Sub?: string;
  email?: string;
  vzMail?: string;
  emailVerified?: boolean;
  name?: string;
  nickname?: string;
  preferredUsername?: string;
  picture?: string;
}

export interface VzOidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
}

interface PkceTransaction {
  state: string;
  codeVerifier: string;
  nonce: string;
  returnTo: string;
  redirectUri: string;
  createdAt: number;
}

interface TokenResponsePayload {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface ServerExchangeResponse {
  ok?: boolean;
  accessToken?: string;
  expiresAt?: number;
  user?: VzOidcUser;
  sessionPersisted?: boolean;
  error?: string;
}

interface ServerSessionResponse {
  authenticated?: boolean;
  accessToken?: string;
  expiresAt?: number;
  user?: VzOidcUser | null;
}

const TX_STORAGE_KEY = 'vz_green_oidc_tx_v1';
const TX_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes
const DISCOVERY_CACHE_TTL_MS = 10 * 60 * 1000;

let discoveryCache: { issuer: string; doc: VzOidcDiscovery; expiresAt: number } | null = null;

export function getVzAccountsIssuer(): string {
  const raw = (import.meta.env.VITE_VZ_ACCOUNTS_URL || 'https://accounts.vz.gay').trim();
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, '');
}

export function getVzOidcClientId(): string {
  return (import.meta.env.VITE_VZ_OIDC_CLIENT_ID || 'vzgreen').trim();
}

export function getVzAccountPortalUrl(): string {
  const raw = (import.meta.env.VITE_ACCOUNT_PORTAL_URL || 'https://myaccount.vz.gay').trim();
  return /^https?:\/\//i.test(raw) ? raw.replace(/\/+$/, '') : `https://${raw.replace(/\/+$/, '')}`;
}

export function resolveVzOidcRedirectUri(origin = window.location.origin): string {
  return `${origin.replace(/\/+$/, '')}/auth/callback`;
}

export function sanitizeSafeReturnTarget(rawReturnTo: unknown): string {
  if (typeof rawReturnTo !== 'string') {
    const fallbackPath = window.location.pathname || '/';
    return fallbackPath === '/auth/callback' ? '/' : fallbackPath;
  }
  const trimmed = rawReturnTo.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/';
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin !== window.location.origin) return '/';
    if (parsed.pathname === '/auth/callback') return '/';
    parsed.searchParams.delete('code');
    parsed.searchParams.delete('state');
    parsed.searchParams.delete('error');
    parsed.searchParams.delete('error_description');
    parsed.searchParams.delete('iss');
    const qs = parsed.searchParams.toString();
    return `${parsed.pathname}${qs ? `?${qs}` : ''}`;
  } catch {
    return '/';
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToString(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function generateRandomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function computeS256CodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function decodeJwtPayloadUnsafe(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const parsed = JSON.parse(base64UrlDecodeToString(parts[1]));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function defaultDiscovery(issuer: string): VzOidcDiscovery {
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    userinfo_endpoint: `${issuer}/oauth/userinfo`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    end_session_endpoint: `${issuer}/oauth/logout`,
  };
}

function validateDiscoveryEndpointUrl(raw: unknown, fallback: string, issuerOrigin: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return fallback;
    }
    if (parsed.origin !== issuerOrigin) return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

export async function discoverVzOidc(issuer = getVzAccountsIssuer()): Promise<VzOidcDiscovery> {
  const now = Date.now();
  if (discoveryCache && discoveryCache.issuer === issuer && discoveryCache.expiresAt > now) {
    return discoveryCache.doc;
  }

  const fallback = defaultDiscovery(issuer);
  const issuerOrigin = new URL(issuer).origin;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${issuer}/.well-known/openid-configuration`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) {
      discoveryCache = { issuer, doc: fallback, expiresAt: now + 60_000 };
      return fallback;
    }

    const raw = (await res.json()) as Record<string, unknown>;
    const doc: VzOidcDiscovery = {
      issuer: typeof raw.issuer === 'string' && raw.issuer.trim() ? raw.issuer.trim().replace(/\/+$/, '') : issuer,
      authorization_endpoint: validateDiscoveryEndpointUrl(
        raw.authorization_endpoint,
        fallback.authorization_endpoint,
        issuerOrigin
      ),
      token_endpoint: validateDiscoveryEndpointUrl(
        raw.token_endpoint,
        fallback.token_endpoint,
        issuerOrigin
      ),
      userinfo_endpoint: validateDiscoveryEndpointUrl(
        raw.userinfo_endpoint,
        fallback.userinfo_endpoint,
        issuerOrigin
      ),
      jwks_uri: validateDiscoveryEndpointUrl(raw.jwks_uri, fallback.jwks_uri, issuerOrigin),
      end_session_endpoint: raw.end_session_endpoint
        ? validateDiscoveryEndpointUrl(
            raw.end_session_endpoint,
            fallback.end_session_endpoint || `${issuer}/oauth/logout`,
            issuerOrigin
          )
        : fallback.end_session_endpoint,
    };

    discoveryCache = { issuer, doc, expiresAt: now + DISCOVERY_CACHE_TTL_MS };
    return doc;
  } catch {
    discoveryCache = { issuer, doc: fallback, expiresAt: now + 60_000 };
    return fallback;
  }
}

function savePkceTransaction(tx: PkceTransaction): void {
  try {
    sessionStorage.setItem(TX_STORAGE_KEY, JSON.stringify(tx));
  } catch {
    // Ignore storage restriction
  }
}

function consumePkceTransaction(): PkceTransaction | null {
  try {
    const raw = sessionStorage.getItem(TX_STORAGE_KEY);
    sessionStorage.removeItem(TX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PkceTransaction>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.redirectUri !== 'string' ||
      typeof parsed.createdAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.createdAt > TX_MAX_AGE_MS) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      nonce: parsed.nonce,
      returnTo: sanitizeSafeReturnTarget(parsed.returnTo),
      redirectUri: parsed.redirectUri,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function extractUserFromClaims(claims: Record<string, unknown>): VzOidcUser | null {
  const sub = typeof claims.sub === 'string' ? claims.sub.trim() : '';
  if (!sub) return null;

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : undefined;
  const legacyRaw =
    claims.legacy_sub ??
    claims.legacyAuth0Sub ??
    claims.legacy_auth0_sub ??
    claims.auth0_sub ??
    claims['https://vz.gay/legacy_sub'];
  const legacyAuth0Sub = typeof legacyRaw === 'string' && legacyRaw.trim() ? legacyRaw.trim() : undefined;

  const vzMailRaw =
    claims.vz_mail ??
    claims.vzMail ??
    claims['https://vz.gay/vz_mail'] ??
    (email && (email.endsWith('@vz.gay') || email.endsWith('@mail.vz.gay')) ? email : undefined);
  const vzMail = typeof vzMailRaw === 'string' && vzMailRaw.trim() ? vzMailRaw.trim().toLowerCase() : undefined;

  return {
    sub,
    legacyAuth0Sub,
    email,
    vzMail,
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : undefined,
    nickname: typeof claims.nickname === 'string' && claims.nickname.trim() ? claims.nickname.trim() : undefined,
    preferredUsername:
      typeof claims.preferred_username === 'string' && claims.preferred_username.trim()
        ? claims.preferred_username.trim()
        : undefined,
    picture: typeof claims.picture === 'string' && claims.picture.trim() ? claims.picture.trim() : undefined,
  };
}

export async function startVzOidcRedirect(options?: {
  screenHint?: 'login' | 'signup';
  returnTo?: string;
}): Promise<void> {
  const issuer = getVzAccountsIssuer();
  const clientId = getVzOidcClientId();
  const discovery = await discoverVzOidc(issuer);

  const codeVerifier = generateRandomBase64Url(32);
  const codeChallenge = await computeS256CodeChallenge(codeVerifier);
  const state = generateRandomBase64Url(24);
  const nonce = generateRandomBase64Url(24);
  const redirectUri = resolveVzOidcRedirectUri(window.location.origin);
  const returnTo = sanitizeSafeReturnTarget(options?.returnTo || `${window.location.pathname}${window.location.search}`);

  savePkceTransaction({
    state,
    codeVerifier,
    nonce,
    returnTo,
    redirectUri,
    createdAt: Date.now(),
  });

  const authUrl = new URL(discovery.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'openid profile email');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  if (options?.screenHint === 'signup') {
    authUrl.searchParams.set('prompt', 'create');
    authUrl.searchParams.set('screen_hint', 'signup');
  }

  window.location.assign(authUrl.toString());
}

export interface CompletedOidcSession {
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  expiresAt: number;
  user: VzOidcUser;
  returnTo: string;
}

export async function restoreVzAuthSession(): Promise<CompletedOidcSession | null> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as ServerSessionResponse | null;
    if (
      !data?.authenticated ||
      typeof data.accessToken !== 'string' ||
      !data.user?.sub ||
      typeof data.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      accessToken: data.accessToken,
      refreshToken: null,
      idToken: null,
      expiresAt: data.expiresAt,
      user: data.user,
      returnTo: sanitizeSafeReturnTarget(window.location.pathname || '/'),
    };
  } catch {
    return null;
  }
}

export async function logoutVzAuthSession(accessToken?: string): Promise<void> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: '{}',
    });
  } catch {
    // Local in-memory session is already cleared by caller
  }
}

export async function completeVzOidcCallbackIfPresent(): Promise<
  { handled: false } | { handled: true; session?: CompletedOidcSession; error?: string; returnTo: string }
> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const oauthError = params.get('error');
  const oauthErrorDesc = params.get('error_description');

  if (!code && !oauthError) {
    return { handled: false };
  }

  const tx = consumePkceTransaction();
  const safeReturnTo = tx?.returnTo || sanitizeSafeReturnTarget(window.location.pathname || '/');

  if (oauthError) {
    return {
      handled: true,
      error: oauthErrorDesc ? `${oauthError}: ${oauthErrorDesc}` : oauthError,
      returnTo: safeReturnTo,
    };
  }

  if (!tx || !state || state !== tx.state) {
    return {
      handled: true,
      error: 'invalid_state',
      returnTo: safeReturnTo,
    };
  }

  // Primary path: exchange via same-origin Worker (/api/auth/exchange -> VZACCOUNTS Service Binding),
  // which verifies ES256 JWKS, enriches /oauth/userinfo, and seals HttpOnly reload persistence cookie.
  try {
    const serverRes = await fetch('/api/auth/exchange', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        code,
        codeVerifier: tx.codeVerifier,
        redirectUri: tx.redirectUri,
        nonce: tx.nonce,
      }),
    });

    if (serverRes.status !== 404) {
      const payload = (await serverRes.json().catch(() => ({}))) as ServerExchangeResponse;
      if (!serverRes.ok || !payload.accessToken || !payload.user?.sub) {
        return {
          handled: true,
          error: payload.error || 'token_exchange_failed',
          returnTo: safeReturnTo,
        };
      }
      return {
        handled: true,
        returnTo: safeReturnTo,
        session: {
          accessToken: payload.accessToken,
          refreshToken: null,
          idToken: null,
          expiresAt:
            typeof payload.expiresAt === 'number' ? payload.expiresAt : Date.now() + 3600 * 1000,
          user: payload.user,
          returnTo: safeReturnTo,
        },
      };
    }
  } catch {
    // Fall back to direct PKCE exchange only if same-origin Worker route is unreachable
  }

  const issuer = getVzAccountsIssuer();
  const clientId = getVzOidcClientId();
  const discovery = await discoverVzOidc(issuer);

  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('client_id', clientId);
  form.set('code', code!);
  form.set('redirect_uri', tx.redirectUri);
  form.set('code_verifier', tx.codeVerifier);

  const tokenRes = await fetch(discovery.token_endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
  });

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as TokenResponsePayload;
  if (!tokenRes.ok || !tokenJson.access_token) {
    return {
      handled: true,
      error: tokenJson.error_description || tokenJson.error || 'token_exchange_failed',
      returnTo: safeReturnTo,
    };
  }

  let mergedClaims: Record<string, unknown> = {};

  if (tokenJson.id_token) {
    const idClaims = decodeJwtPayloadUnsafe(tokenJson.id_token);
    if (idClaims) {
      if (typeof idClaims.nonce === 'string' && idClaims.nonce !== tx.nonce) {
        return {
          handled: true,
          error: 'invalid_nonce',
          returnTo: safeReturnTo,
        };
      }
      mergedClaims = { ...mergedClaims, ...idClaims };
    }
  }

  try {
    const uiRes = await fetch(discovery.userinfo_endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: 'application/json',
      },
    });
    if (uiRes.ok) {
      const uiJson = (await uiRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (uiJson && typeof uiJson === 'object') {
        mergedClaims = { ...mergedClaims, ...uiJson };
      }
    }
  } catch {
    // Keep ID token claims if userinfo call is unreachable
  }

  if (!mergedClaims.sub) {
    const atClaims = decodeJwtPayloadUnsafe(tokenJson.access_token);
    if (atClaims) mergedClaims = { ...atClaims, ...mergedClaims };
  }

  const user = extractUserFromClaims(mergedClaims);
  if (!user) {
    return {
      handled: true,
      error: 'missing_user_identity',
      returnTo: safeReturnTo,
    };
  }

  const expiresInSec =
    typeof tokenJson.expires_in === 'number' && Number.isFinite(tokenJson.expires_in)
      ? Math.max(60, tokenJson.expires_in)
      : 3600;

  return {
    handled: true,
    returnTo: safeReturnTo,
    session: {
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token || null,
      idToken: tokenJson.id_token || null,
      expiresAt: Date.now() + expiresInSec * 1000,
      user,
      returnTo: safeReturnTo,
    },
  };
}

export async function refreshVzOidcToken(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  expiresAt: number;
} | null> {
  const issuer = getVzAccountsIssuer();
  const clientId = getVzOidcClientId();
  const discovery = await discoverVzOidc(issuer);

  const form = new URLSearchParams();
  form.set('grant_type', 'refresh_token');
  form.set('client_id', clientId);
  form.set('refresh_token', refreshToken);

  try {
    const res = await fetch(discovery.token_endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as TokenResponsePayload;
    if (!data.access_token) return null;
    const expiresInSec =
      typeof data.expires_in === 'number' && Number.isFinite(data.expires_in)
        ? Math.max(60, data.expires_in)
        : 3600;
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      idToken: data.id_token || null,
      expiresAt: Date.now() + expiresInSec * 1000,
    };
  } catch {
    return null;
  }
}

export async function buildVzLogoutUrl(idTokenHint?: string | null): Promise<string | null> {
  const issuer = getVzAccountsIssuer();
  const clientId = getVzOidcClientId();
  try {
    const discovery = await discoverVzOidc(issuer);
    if (!discovery.end_session_endpoint) return null;
    const url = new URL(discovery.end_session_endpoint);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('post_logout_redirect_uri', window.location.origin);
    if (idTokenHint) {
      url.searchParams.set('id_token_hint', idTokenHint);
    }
    return url.toString();
  } catch {
    return null;
  }
}
