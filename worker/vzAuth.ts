import type { WorkerEnv } from './types';

export interface DualIdentityInput {
  vzSub?: string | null;
  legacyAuth0Sub?: string | null;
  primaryEmail?: string | null;
  vzMail?: string | null;
}

export interface VerifiedVzIdentity {
  vzSub: string;
  legacyAuth0Sub: string;
  primaryEmail: string;
  vzMail: string;
  emailVerified: boolean;
  actorKey: string;
  candidateActorKeys: string[];
  handle: string;
  displayName: string;
  avatarUrl: string;
}

export interface VzSessionUserPayload {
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

export interface SealedVzAuthSession {
  accessToken: string;
  idToken?: string | null;
  expiresAt: number;
  user: VzSessionUserPayload;
}

interface JwkKey {
  kty?: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  crv?: string;
  x?: string;
  y?: string;
}

interface JwksDocument {
  keys: JwkKey[];
}

export const AUTH_SESSION_COOKIE_NAME = 'vzg_auth_session';
const JWKS_KV_KEY = 'vzg:vzaccounts:jwks:v1';
const JWKS_MEM_TTL_MS = 5 * 60 * 1000;
const ALLOWED_JWT_ALGS = new Set(['RS256', 'ES256', 'EdDSA']);
const SESSION_TTL_MAX_SECONDS = 3600;
const SESSION_TTL_MIN_SECONDS = 60;

let jwksMemCache: { issuer: string; doc: JwksDocument; expiresAt: number } | null = null;

export function getVzIssuer(env: WorkerEnv): string {
  const raw = (env.VZ_ACCOUNTS_ISSUER || 'https://accounts.vz.gay').trim();
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, '');
}

export function getVzClientId(env: WorkerEnv): string {
  return (env.VITE_VZ_OIDC_CLIENT_ID || 'vzgreen').trim() || 'vzgreen';
}

/**
 * Standardized ecosystem secret order for HttpOnly session cookie sealing:
 * SESSION_SECRET (recommended unique per-Worker secret) -> INTERNAL_RPC_SECRET.
 * Never depends on VZ_ECOSYSTEM_SHARED_SECRET (service bindings handle Worker-to-Worker RPC).
 */
export function resolveSessionSecret(env: WorkerEnv, devEphemeralFallback = ''): string {
  const sessionSecret = (env.SESSION_SECRET || '').trim();
  if (sessionSecret.length >= 16) return sessionSecret;
  const internalRpcSecret = (env.INTERNAL_RPC_SECRET || '').trim();
  if (internalRpcSecret.length >= 16) return internalRpcSecret;
  return devEphemeralFallback.trim();
}

/**
 * Constant-time UTF-8 string comparison to prevent timing side-channels on shared secrets.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  if (maxLen === 0) return false;
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i += 1) {
    const byteA = i < bufA.length ? bufA[i] : 0;
    const byteB = i < bufB.length ? bufB[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeSubForActorKey(sub: string): string {
  return sub.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 88);
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toLowerCase();
  return clean.includes('@') && clean.length <= 160 ? clean : '';
}

function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 30);
}

function sanitizeHttpsAvatar(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Derives all deduplicated actor_key / created_by_actor candidates belonging to a user across
 * both new Akun VZ (vzSub) and legacy Auth0 (legacyAuth0Sub, primaryEmail, vzMail) records.
 */
export function buildDualIdentityActorKeys(input: DualIdentityInput): string[] {
  const keys = new Set<string>();

  const addSub = (raw?: string | null) => {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed || trimmed.length > 160) return;
    const sanitized = sanitizeSubForActorKey(trimmed);
    if (sanitized.length >= 4) {
      keys.add(`sso_${sanitized}`);
    }
    if (trimmed.length >= 4 && trimmed.length <= 96) {
      keys.add(trimmed);
    }
  };

  const addEmail = (raw?: string | null) => {
    const email = normalizeEmail(raw);
    if (!email) return;
    keys.add(email);
    const sanitized = sanitizeSubForActorKey(email);
    if (sanitized.length >= 4) {
      keys.add(`sso_${sanitized}`);
    }
  };

  addSub(input.vzSub);
  addSub(input.legacyAuth0Sub);
  addEmail(input.primaryEmail);
  addEmail(input.vzMail);

  return Array.from(keys);
}

export function sqlPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const text = new TextDecoder().decode(base64UrlToBytes(segment));
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}

function isHttpsRequest(request: Request): boolean {
  const forwardedProto = (request.headers.get('X-Forwarded-Proto') || '').split(',')[0].trim().toLowerCase();
  if (forwardedProto === 'https') return true;
  if (forwardedProto === 'http') return false;
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

export function buildAuthSessionSetCookieHeader(
  sealedValue: string,
  request: Request,
  maxAgeSeconds: number
): string {
  const clampedMaxAge = Math.max(
    SESSION_TTL_MIN_SECONDS,
    Math.min(SESSION_TTL_MAX_SECONDS, Math.floor(maxAgeSeconds))
  );
  if (isHttpsRequest(request)) {
    return `${AUTH_SESSION_COOKIE_NAME}=${encodeURIComponent(sealedValue)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${clampedMaxAge}`;
  }
  return `${AUTH_SESSION_COOKIE_NAME}=${encodeURIComponent(sealedValue)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clampedMaxAge}`;
}

export function buildClearAuthSessionCookieHeader(request: Request): string {
  if (isHttpsRequest(request)) {
    return `${AUTH_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
  }
  return `${AUTH_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

async function deriveSessionAesKey(secret: string): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`vzg_auth_session_v1:${secret}`)
  );
  return crypto.subtle.importKey('raw', keyMaterial, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function sealAuthSessionCookie(
  payload: SealedVzAuthSession,
  secret: string
): Promise<string | null> {
  if (!secret || secret.length < 16) return null;
  try {
    const key = await deriveSessionAesKey(secret);
    const iv = new Uint8Array(new ArrayBuffer(12));
    crypto.getRandomValues(iv);
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    return `v1.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(encrypted))}`;
  } catch {
    return null;
  }
}

export async function unsealAuthSessionCookie(
  cookieValue: string | null,
  secret: string,
  nowMs = Date.now()
): Promise<SealedVzAuthSession | null> {
  if (!cookieValue || !secret || secret.length < 16) return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;

  try {
    const iv = base64UrlToBytes(parts[1]);
    if (iv.byteLength !== 12) return null;
    const ciphertext = base64UrlToBytes(parts[2]);
    const key = await deriveSessionAesKey(secret);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as Partial<SealedVzAuthSession>;
    if (
      !parsed ||
      typeof parsed.accessToken !== 'string' ||
      parsed.accessToken.length < 20 ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= nowMs ||
      !parsed.user ||
      typeof parsed.user.sub !== 'string' ||
      !parsed.user.sub.trim()
    ) {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      idToken: typeof parsed.idToken === 'string' ? parsed.idToken : null,
      expiresAt: parsed.expiresAt,
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies same-origin or explicit X-Requested-With header for CSRF protection on
 * cookie-authenticated mutations and auth session transitions.
 */
export function verifySameOriginRequest(request: Request, env: WorkerEnv): boolean {
  if (request.headers.get('X-Requested-With') === 'XMLHttpRequest') {
    const origin = request.headers.get('Origin');
    if (!origin) return true;
  }

  const origin = request.headers.get('Origin');
  if (!origin) {
    return request.headers.get('X-Requested-With') === 'XMLHttpRequest';
  }

  try {
    const parsedOrigin = new URL(origin);
    const reqUrl = new URL(request.url);
    const forwardedHost = (request.headers.get('X-Forwarded-Host') || '').split(',')[0].trim().toLowerCase();
    const hostHeader = (request.headers.get('Host') || reqUrl.host).trim().toLowerCase();
    const originHost = parsedOrigin.host.toLowerCase();

    if (originHost === hostHeader || (forwardedHost && originHost === forwardedHost)) {
      return true;
    }

    const allowedList = (env.ALLOWED_ORIGINS || 'https://green.vz.gay,https://vz.gay,https://myaccount.vz.gay')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (allowedList.includes(parsedOrigin.origin.toLowerCase())) {
      return true;
    }

    if (
      (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1') &&
      (reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Fetches an endpoint on accounts.vz.gay preferring the Cloudflare Service Binding `VZACCOUNTS`
 * (zero-latency, immune to Error 1042) with automatic fallback to `global_fetch_strictly_public`.
 */
export async function fetchFromVzAccounts(
  env: WorkerEnv,
  path: string,
  init?: RequestInit
): Promise<{ response: Response; transport: 'service_binding' | 'public_fetch' }> {
  const issuer = getVzIssuer(env);
  const targetUrl = `${issuer}${path}`;

  if (env.VZACCOUNTS) {
    try {
      const response = await env.VZACCOUNTS.fetch(new Request(targetUrl, init));
      return { response, transport: 'service_binding' };
    } catch (err) {
      console.warn(
        `[vzgreen:auth] VZACCOUNTS service binding error for ${path}; falling back to public fetch:`,
        err instanceof Error ? err.message : 'unknown_error'
      );
    }
  }

  const response = await fetch(targetUrl, init);
  return { response, transport: 'public_fetch' };
}

async function loadVzJwks(env: WorkerEnv, bypassCache = false): Promise<JwksDocument | null> {
  const issuer = getVzIssuer(env);
  const now = Date.now();

  if (!bypassCache && jwksMemCache && jwksMemCache.issuer === issuer && jwksMemCache.expiresAt > now) {
    return jwksMemCache.doc;
  }

  if (!bypassCache && env.GREEN_KV) {
    const cached = await env.GREEN_KV.get(JWKS_KV_KEY, 'json').catch(() => null);
    if (cached && typeof cached === 'object' && Array.isArray((cached as JwksDocument).keys)) {
      const doc = cached as JwksDocument;
      jwksMemCache = { issuer, doc, expiresAt: now + JWKS_MEM_TTL_MS };
      return doc;
    }
  }

  try {
    const { response: res } = await fetchFromVzAccounts(env, '/.well-known/jwks.json', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as Partial<JwksDocument>;
    if (!Array.isArray(raw.keys)) return null;
    const doc: JwksDocument = { keys: raw.keys };
    jwksMemCache = { issuer, doc, expiresAt: now + JWKS_MEM_TTL_MS };
    if (env.GREEN_KV) {
      await env.GREEN_KV.put(JWKS_KV_KEY, JSON.stringify(doc), { expirationTtl: 600 }).catch(
        () => undefined
      );
    }
    return doc;
  } catch {
    return null;
  }
}

async function importJwkForAlgorithm(jwk: JwkKey, alg: string): Promise<CryptoKey | null> {
  try {
    if (alg === 'RS256' && jwk.kty === 'RSA') {
      return await crypto.subtle.importKey(
        'jwk',
        jwk as JsonWebKey,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
    }
    if (alg === 'ES256' && jwk.kty === 'EC') {
      return await crypto.subtle.importKey(
        'jwk',
        jwk as JsonWebKey,
        { name: 'ECDSA', namedCurve: jwk.crv || 'P-256' },
        false,
        ['verify']
      );
    }
    if (alg === 'EdDSA' && jwk.kty === 'OKP') {
      return await crypto.subtle.importKey(
        'jwk',
        jwk as JsonWebKey,
        { name: 'Ed25519' },
        false,
        ['verify']
      );
    }
  } catch {
    return null;
  }
  return null;
}

export async function verifyJwtWithJwks(
  token: string,
  env: WorkerEnv
): Promise<Record<string, unknown> | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const header = decodeBase64UrlJson(parts[0]);
  const payload = decodeBase64UrlJson(parts[1]);
  if (!header || !payload) return null;

  const alg = typeof header.alg === 'string' ? header.alg : '';
  if (!ALLOWED_JWT_ALGS.has(alg)) {
    return null;
  }

  const kid = typeof header.kid === 'string' ? header.kid : '';

  // Validate issuer & temporal claims before crypto work
  const expectedIssuer = getVzIssuer(env);
  const tokenIss =
    typeof payload.iss === 'string' ? payload.iss.trim().replace(/\/+$/, '') : '';
  if (!tokenIss || tokenIss !== expectedIssuer) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const skewSec = 30;
  if (typeof payload.exp !== 'number' || payload.exp + skewSec < nowSec) {
    return null;
  }
  if (typeof payload.nbf === 'number' && payload.nbf - skewSec > nowSec) {
    return null;
  }

  const allowedAudiences = new Set<string>([getVzClientId(env)]);
  const configuredAud = (env.VZ_OIDC_AUDIENCE || '').trim();
  if (configuredAud) allowedAudiences.add(configuredAud);

  if (payload.aud !== undefined) {
    const aud = payload.aud;
    const audMatches =
      (typeof aud === 'string' && allowedAudiences.has(aud)) ||
      (Array.isArray(aud) && aud.some((item) => typeof item === 'string' && allowedAudiences.has(item)));
    if (!audMatches) return null;
  }

  let jwks = await loadVzJwks(env, false);
  if (!jwks) return null;

  let matchingKeys = jwks.keys.filter((k) => {
    if (kid && k.kid && k.kid !== kid) return false;
    if (k.use && k.use !== 'sig') return false;
    if (k.alg && k.alg !== alg) return false;
    return true;
  });

  // Key rotation support: if kid didn't match cached JWKS, force one fresh fetch
  if (matchingKeys.length === 0 && kid) {
    jwks = await loadVzJwks(env, true);
    if (jwks) {
      matchingKeys = jwks.keys.filter((k) => {
        if (k.kid && k.kid !== kid) return false;
        if (k.use && k.use !== 'sig') return false;
        if (k.alg && k.alg !== alg) return false;
        return true;
      });
    }
  }

  if (matchingKeys.length === 0) return null;

  const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  let signatureBytes: Uint8Array<ArrayBuffer>;
  try {
    signatureBytes = base64UrlToBytes(parts[2]);
  } catch {
    return null;
  }

  const verifyAlgo: AlgorithmIdentifier | RsaHashedImportParams | EcdsaParams =
    alg === 'RS256'
      ? { name: 'RSASSA-PKCS1-v1_5' }
      : alg === 'ES256'
        ? { name: 'ECDSA', hash: 'SHA-256' }
        : { name: 'Ed25519' };

  for (const jwk of matchingKeys) {
    const cryptoKey = await importJwkForAlgorithm(jwk, alg);
    if (!cryptoKey) continue;
    try {
      const valid = await crypto.subtle.verify(verifyAlgo, cryptoKey, signatureBytes, signingInput);
      if (valid) return payload;
    } catch {
      // Try next candidate key
    }
  }

  return null;
}

async function fetchUserInfoFallback(
  token: string,
  env: WorkerEnv
): Promise<Record<string, unknown> | null> {
  const tokenHash = await sha256Hex(token);
  const cacheKey = `vzg:vz_userinfo:${tokenHash.slice(0, 32)}`;

  if (env.GREEN_KV) {
    const cached = await env.GREEN_KV.get(cacheKey, 'json').catch(() => null);
    if (cached && typeof cached === 'object') {
      return cached as Record<string, unknown>;
    }
  }

  const paths = ['/oauth/userinfo', '/userinfo'];
  for (const path of paths) {
    try {
      const { response: res } = await fetchFromVzAccounts(env, path, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      if (res.status === 404) continue;
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, unknown>;
      if (data && typeof data === 'object' && typeof data.sub === 'string' && data.sub.trim()) {
        if (env.GREEN_KV) {
          await env.GREEN_KV.put(cacheKey, JSON.stringify(data), { expirationTtl: 300 }).catch(
            () => undefined
          );
        }
        return data;
      }
      return null;
    } catch {
      return null;
    }
  }

  return null;
}

export function extractPublicSessionUser(claims: Record<string, unknown>): VzSessionUserPayload | null {
  const sub = typeof claims.sub === 'string' ? claims.sub.trim() : '';
  if (!sub) return null;

  const email = normalizeEmail(claims.email) || undefined;
  const legacyRaw =
    claims.legacy_sub ??
    claims.legacyAuth0Sub ??
    claims.legacy_auth0_sub ??
    claims.auth0_sub ??
    claims['https://vz.gay/legacy_sub'];
  const legacyAuth0Sub =
    typeof legacyRaw === 'string' && legacyRaw.trim() ? legacyRaw.trim() : undefined;

  const vzMailRaw =
    claims.vz_mail ??
    claims.vzMail ??
    claims['https://vz.gay/vz_mail'] ??
    (email && (email.endsWith('@vz.gay') || email.endsWith('@mail.vz.gay')) ? email : undefined);
  const vzMail = normalizeEmail(vzMailRaw) || undefined;

  return {
    sub,
    legacyAuth0Sub,
    email,
    vzMail,
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim().slice(0, 80) : undefined,
    nickname:
      typeof claims.nickname === 'string' && claims.nickname.trim()
        ? claims.nickname.trim().slice(0, 64)
        : undefined,
    preferredUsername:
      typeof claims.preferred_username === 'string' && claims.preferred_username.trim()
        ? claims.preferred_username.trim().slice(0, 64)
        : undefined,
    picture: sanitizeHttpsAvatar(claims.picture) || undefined,
  };
}

function buildVerifiedIdentity(claims: Record<string, unknown>): VerifiedVzIdentity | null {
  const vzSub = typeof claims.sub === 'string' ? claims.sub.trim() : '';
  if (!vzSub) return null;

  const legacyRaw =
    claims.legacy_sub ??
    claims.legacyAuth0Sub ??
    claims.legacy_auth0_sub ??
    claims.auth0_sub ??
    claims['https://vz.gay/legacy_sub'];
  const legacyAuth0Sub = typeof legacyRaw === 'string' ? legacyRaw.trim() : '';

  const primaryEmail = normalizeEmail(claims.email);
  const vzMailRaw =
    claims.vz_mail ??
    claims.vzMail ??
    claims['https://vz.gay/vz_mail'] ??
    (primaryEmail.endsWith('@vz.gay') || primaryEmail.endsWith('@mail.vz.gay')
      ? primaryEmail
      : '');
  const vzMail = normalizeEmail(vzMailRaw);

  const cleanSub = sanitizeSubForActorKey(vzSub);
  const actorKey = cleanSub.length >= 4 ? `sso_${cleanSub}` : 'sso_member';
  const candidateActorKeys = buildDualIdentityActorKeys({
    vzSub,
    legacyAuth0Sub,
    primaryEmail,
    vzMail,
  });

  const rawHandle =
    (typeof claims.nickname === 'string' && claims.nickname) ||
    (typeof claims.preferred_username === 'string' && claims.preferred_username) ||
    (primaryEmail ? primaryEmail.split('@')[0] : '') ||
    (typeof claims.name === 'string' && claims.name) ||
    'vz.member';
  const handle = normalizeHandle(rawHandle) || `vz.${cleanSub.slice(0, 8).toLowerCase()}`;
  const displayName =
    (typeof claims.name === 'string' && claims.name.trim().slice(0, 64)) || `@${handle}`;
  const avatarUrl = sanitizeHttpsAvatar(claims.picture);

  return {
    vzSub,
    legacyAuth0Sub,
    primaryEmail,
    vzMail,
    emailVerified: claims.email_verified === true,
    actorKey,
    candidateActorKeys,
    handle,
    displayName,
    avatarUrl,
  };
}

export async function verifyVzToken(
  token: string,
  env: WorkerEnv
): Promise<VerifiedVzIdentity | null> {
  if (token.length < 20 || token.length > 8192) return null;

  // 1. Prefer local cryptographic JWT verification via JWKS (ES256 / RS256 / EdDSA)
  let claims = await verifyJwtWithJwks(token, env);

  // 2. accounts.vz.gay access_token only embeds sub/aud/scope -> enrich via /oauth/userinfo
  if (claims && (!claims.email || !claims.name)) {
    const ui = await fetchUserInfoFallback(token, env);
    if (ui && ui.sub === claims.sub) {
      claims = { ...claims, ...ui };
    }
  }

  // 3. Fallback for opaque access tokens (not 3-segment JWT)
  if (!claims && token.split('.').length !== 3) {
    claims = await fetchUserInfoFallback(token, env);
  }

  if (!claims) return null;
  return buildVerifiedIdentity(claims);
}

/**
 * Verifies an Akun VZ request via Authorization: Bearer token (primary) or sealed HttpOnly
 * session cookie `vzg_auth_session` (seamless fallback with CSRF check on mutations).
 */
export async function verifyVzBearerIdentity(
  request: Request,
  env: WorkerEnv,
  devEphemeralSecret = ''
): Promise<VerifiedVzIdentity | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return verifyVzToken(token, env);
  }

  // Seamless fallback to sealed HttpOnly cookie (enforce same-origin CSRF check on mutations)
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    if (!verifySameOriginRequest(request, env)) {
      return null;
    }
  }

  const secret = resolveSessionSecret(env, devEphemeralSecret);
  if (!secret) return null;

  const rawCookie = parseCookieHeader(request.headers.get('Cookie'), AUTH_SESSION_COOKIE_NAME);
  if (!rawCookie) return null;

  const session = await unsealAuthSessionCookie(rawCookie, secret);
  if (!session) return null;

  return verifyVzToken(session.accessToken, env);
}

function isAllowedCallbackRedirectUri(rawUri: string, request: Request, env: WorkerEnv): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.pathname !== '/auth/callback') return false;
    const appDomain = (env.APP_DOMAIN || 'green.vz.gay').trim().toLowerCase();
    if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === appDomain) {
      return true;
    }
    const reqUrl = new URL(request.url);
    if (parsed.origin === reqUrl.origin) {
      return true;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function authJsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

/**
 * Handles /api/auth/exchange, /api/auth/session, and /api/auth/logout via Cloudflare Service Binding
 * `VZACCOUNTS` (immune to Error 1042) with AES-256-GCM sealed HttpOnly cookie persistence across reloads.
 */
export async function handleAuthApiRequest(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>,
  devEphemeralSecret = ''
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // 1. GET /api/auth/session — restore encrypted HttpOnly session on reload
  if (path === '/api/auth/session' && method === 'GET') {
    const rawCookie = parseCookieHeader(request.headers.get('Cookie'), AUTH_SESSION_COOKIE_NAME);
    if (!rawCookie) {
      return authJsonResponse({ authenticated: false, user: null }, 200, corsHeaders);
    }

    const secret = resolveSessionSecret(env, devEphemeralSecret);
    if (!secret) {
      return authJsonResponse(
        { authenticated: false, user: null },
        200,
        corsHeaders,
        { 'Set-Cookie': buildClearAuthSessionCookieHeader(request) }
      );
    }

    const session = await unsealAuthSessionCookie(rawCookie, secret);
    if (!session || session.expiresAt <= Date.now() + 15_000) {
      return authJsonResponse(
        { authenticated: false, user: null },
        200,
        corsHeaders,
        { 'Set-Cookie': buildClearAuthSessionCookieHeader(request) }
      );
    }

    return authJsonResponse(
      {
        authenticated: true,
        accessToken: session.accessToken,
        expiresAt: session.expiresAt,
        user: session.user,
      },
      200,
      corsHeaders
    );
  }

  // 2. POST /api/auth/exchange — PKCE S256 token exchange via VZACCOUNTS Service Binding
  if (path === '/api/auth/exchange' && method === 'POST') {
    if (!verifySameOriginRequest(request, env)) {
      return authJsonResponse({ error: 'forbidden_origin' }, 403, corsHeaders);
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return authJsonResponse({ error: 'invalid_request' }, 400, corsHeaders);
    }

    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const codeVerifier = typeof body.codeVerifier === 'string' ? body.codeVerifier.trim() : '';
    const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';
    const expectedNonce = typeof body.nonce === 'string' ? body.nonce.trim() : '';

    if (
      code.length < 8 ||
      code.length > 512 ||
      codeVerifier.length < 43 ||
      codeVerifier.length > 128 ||
      !isAllowedCallbackRedirectUri(redirectUri, request, env)
    ) {
      return authJsonResponse({ error: 'invalid_request' }, 400, corsHeaders);
    }

    const clientId = getVzClientId(env);
    const form = new URLSearchParams();
    form.set('grant_type', 'authorization_code');
    form.set('client_id', clientId);
    form.set('code', code);
    form.set('redirect_uri', redirectUri);
    form.set('code_verifier', codeVerifier);

    let tokenRes: Response;
    let transport: 'service_binding' | 'public_fetch' = 'public_fetch';
    try {
      const result = await fetchFromVzAccounts(env, '/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
      });
      tokenRes = result.response;
      transport = result.transport;
    } catch (err) {
      console.error(
        `[vzgreen:auth] /oauth/token network error:`,
        err instanceof Error ? err.message : 'unknown_error'
      );
      return authJsonResponse({ error: 'upstream_unreachable' }, 502, corsHeaders);
    }

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      id_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      console.warn(
        `[vzgreen:auth] /oauth/token failed via ${transport}: status=${tokenRes.status} error=${tokenJson.error || 'unknown'}`
      );
      return authJsonResponse(
        { error: tokenJson.error_description || tokenJson.error || 'token_exchange_failed' },
        401,
        corsHeaders
      );
    }

    // Verify access_token cryptographically via JWKS
    let mergedClaims: Record<string, unknown> = {};
    const verifiedAccessClaims = await verifyJwtWithJwks(tokenJson.access_token, env);
    if (verifiedAccessClaims) {
      mergedClaims = { ...verifiedAccessClaims };
    }

    // Verify id_token & nonce when present
    if (tokenJson.id_token) {
      const verifiedIdClaims = await verifyJwtWithJwks(tokenJson.id_token, env);
      if (!verifiedIdClaims) {
        console.warn('[vzgreen:auth] id_token JWKS signature check failed');
        return authJsonResponse({ error: 'invalid_id_token' }, 401, corsHeaders);
      }
      if (expectedNonce && typeof verifiedIdClaims.nonce === 'string' && verifiedIdClaims.nonce !== expectedNonce) {
        return authJsonResponse({ error: 'invalid_nonce' }, 401, corsHeaders);
      }
      mergedClaims = { ...mergedClaims, ...verifiedIdClaims };
    }

    // Enrich from /oauth/userinfo via VZACCOUNTS Service Binding (populates email, vz_mail, name, preferred_username)
    const userInfo = await fetchUserInfoFallback(tokenJson.access_token, env);
    if (userInfo && (!mergedClaims.sub || userInfo.sub === mergedClaims.sub)) {
      mergedClaims = { ...mergedClaims, ...userInfo };
    }

    const user = extractPublicSessionUser(mergedClaims);
    if (!user) {
      return authJsonResponse({ error: 'missing_user_identity' }, 401, corsHeaders);
    }

    const expiresInSec =
      typeof tokenJson.expires_in === 'number' && Number.isFinite(tokenJson.expires_in)
        ? Math.max(SESSION_TTL_MIN_SECONDS, Math.min(SESSION_TTL_MAX_SECONDS, Math.floor(tokenJson.expires_in)))
        : 3600;
    const expiresAt = Date.now() + expiresInSec * 1000;

    const extraHeaders: Record<string, string> = {};
    const secret = resolveSessionSecret(env, devEphemeralSecret);
    let sessionPersisted = false;
    if (secret) {
      const sealed = await sealAuthSessionCookie(
        {
          accessToken: tokenJson.access_token,
          idToken: tokenJson.id_token || null,
          expiresAt,
          user,
        },
        secret
      );
      if (sealed) {
        extraHeaders['Set-Cookie'] = buildAuthSessionSetCookieHeader(sealed, request, expiresInSec);
        sessionPersisted = true;
      }
    }

    return authJsonResponse(
      {
        ok: true,
        accessToken: tokenJson.access_token,
        expiresAt,
        user,
        sessionPersisted,
      },
      200,
      corsHeaders,
      extraHeaders
    );
  }

  // 3. POST /api/auth/logout — revoke upstream OAuth token via VZACCOUNTS & clear HttpOnly cookie
  if (path === '/api/auth/logout' && method === 'POST') {
    if (!verifySameOriginRequest(request, env)) {
      return authJsonResponse({ error: 'forbidden_origin' }, 403, corsHeaders);
    }

    let tokenToRevoke = '';
    const authHeader = request.headers.get('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      tokenToRevoke = authHeader.slice(7).trim();
    }

    if (!tokenToRevoke) {
      const secret = resolveSessionSecret(env, devEphemeralSecret);
      const rawCookie = parseCookieHeader(request.headers.get('Cookie'), AUTH_SESSION_COOKIE_NAME);
      if (secret && rawCookie) {
        const session = await unsealAuthSessionCookie(rawCookie, secret, 0);
        if (session?.accessToken) {
          tokenToRevoke = session.accessToken;
        }
      }
    }

    if (tokenToRevoke) {
      const revokeForm = new URLSearchParams();
      revokeForm.set('token', tokenToRevoke);
      revokeForm.set('client_id', getVzClientId(env));
      await fetchFromVzAccounts(env, '/oauth/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: revokeForm.toString(),
      }).catch(() => undefined);
    }

    return authJsonResponse(
      { ok: true },
      200,
      corsHeaders,
      { 'Set-Cookie': buildClearAuthSessionCookieHeader(request) }
    );
  }

  return null;
}

function toIsoTimestamp(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // SQLite CURRENT_TIMESTAMP produces "YYYY-MM-DD HH:MM:SS"
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}Z`
    : /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T00:00:00.000Z`
      : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function buildSummaryHeadline(actionsCount: number, pledgesCount: number, carbonCount: number): string {
  if (actionsCount > 0 && pledgesCount > 0) {
    return `${actionsCount} aksi hijau & ${pledgesCount} ikrar konservasi`;
  }
  if (actionsCount > 0 && carbonCount > 0) {
    return `${actionsCount} aksi hijau & ${carbonCount} catatan karbon`;
  }
  if (pledgesCount > 0 && carbonCount > 0) {
    return `${pledgesCount} ikrar konservasi & ${carbonCount} catatan karbon`;
  }
  if (carbonCount > 0) {
    return `${carbonCount} catatan jejak karbon`;
  }
  if (actionsCount > 0) {
    return `${actionsCount} aksi hijau`;
  }
  if (pledgesCount > 0) {
    return `${pledgesCount} ikrar konservasi`;
  }
  return 'Belum ada aktivitas ekologi tercatat';
}

function internalJsonResponse(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * STRICTLY READ-ONLY internal RPC endpoint for Service Binding calls from vzdashboard (myaccount.vz.gay).
 * Route: GET /internal/v1/user-summary
 */
export async function handleInternalUserSummary(
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  if (request.method.toUpperCase() !== 'GET') {
    return internalJsonResponse({ error: 'Method not allowed' }, 405);
  }

  const expectedSecret = (env.INTERNAL_RPC_SECRET || '').trim();
  if (!expectedSecret) {
    return internalJsonResponse({ error: 'Internal RPC secret is not configured' }, 503);
  }

  const providedSecret = (request.headers.get('X-VZ-Internal-Secret') || '').trim();
  if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return internalJsonResponse({ error: 'Unauthorized' }, 401);
  }

  const vzSub = request.headers.get('X-VZ-User-Sub');
  const legacyAuth0Sub = request.headers.get('X-VZ-Legacy-Sub');
  const primaryEmail = request.headers.get('X-VZ-User-Email');
  const vzMail = request.headers.get('X-VZ-Mail');

  const candidateKeys = buildDualIdentityActorKeys({
    vzSub,
    legacyAuth0Sub,
    primaryEmail,
    vzMail,
  });

  if (candidateKeys.length === 0) {
    return internalJsonResponse({ error: 'Missing user identity headers' }, 400);
  }

  let actionsCount = 0;
  let pledgesCount = 0;
  let carbonCount = 0;
  const candidateTimestamps: string[] = [];

  if (env.GREEN_DB) {
    const placeholders = sqlPlaceholders(candidateKeys.length);

    const [actionsRow, pledgesRow, carbonRow] = await Promise.all([
      env.GREEN_DB.prepare(
        `SELECT COUNT(DISTINCT action_id) AS cnt, MAX(activity_at) AS last_at
         FROM (
           SELECT id AS action_id, created_at AS activity_at
           FROM green_actions
           WHERE created_by_actor IN (${placeholders})
           UNION
           SELECT action_id, joined_at AS activity_at
           FROM action_participants
           WHERE actor_key IN (${placeholders})
         )`
      )
        .bind(...candidateKeys, ...candidateKeys)
        .first<{ cnt: number; last_at: string | null }>()
        .catch(() => ({ cnt: 0, last_at: null })),

      env.GREEN_DB.prepare(
        `SELECT COUNT(*) AS cnt, MAX(created_at) AS last_at
         FROM conservation_pledges
         WHERE actor_key IN (${placeholders})`
      )
        .bind(...candidateKeys)
        .first<{ cnt: number; last_at: string | null }>()
        .catch(() => ({ cnt: 0, last_at: null })),

      env.GREEN_DB.prepare(
        `SELECT COUNT(*) AS cnt, MAX(COALESCE(NULLIF(created_at, ''), log_date)) AS last_at
         FROM carbon_logs
         WHERE actor_key IN (${placeholders})`
      )
        .bind(...candidateKeys)
        .first<{ cnt: number; last_at: string | null }>()
        .catch(() => ({ cnt: 0, last_at: null })),
    ]);

    actionsCount = Number(actionsRow?.cnt ?? 0);
    pledgesCount = Number(pledgesRow?.cnt ?? 0);
    carbonCount = Number(carbonRow?.cnt ?? 0);

    for (const rawTs of [carbonRow?.last_at, pledgesRow?.last_at, actionsRow?.last_at]) {
      const iso = toIsoTimestamp(rawTs);
      if (iso) candidateTimestamps.push(iso);
    }
  }

  candidateTimestamps.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const lastActivityAt = candidateTimestamps[0] ?? null;
  const itemCount = actionsCount + pledgesCount + carbonCount;

  return internalJsonResponse(
    {
      serviceId: 'vzgreen',
      status: 'active',
      headline: buildSummaryHeadline(actionsCount, pledgesCount, carbonCount),
      itemCount,
      lastActivityAt,
      highlights: [
        { label: 'Aksi hijau', value: String(actionsCount) },
        { label: 'Ikrar konservasi', value: String(pledgesCount) },
        { label: 'Catatan karbon', value: String(carbonCount) },
      ],
    },
    200
  );
}
