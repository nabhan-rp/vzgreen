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

const JWKS_KV_KEY = 'vzg:vzaccounts:jwks:v1';
const JWKS_MEM_TTL_MS = 5 * 60 * 1000;
const ALLOWED_JWT_ALGS = new Set(['RS256', 'ES256', 'EdDSA']);

let jwksMemCache: { issuer: string; doc: JwksDocument; expiresAt: number } | null = null;

export function getVzIssuer(env: WorkerEnv): string {
  const raw = (env.VZ_ACCOUNTS_ISSUER || 'https://accounts.vz.gay').trim();
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, '');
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

async function fetchFromVzAccounts(
  env: WorkerEnv,
  path: string,
  init?: RequestInit
): Promise<Response> {
  const issuer = getVzIssuer(env);
  const targetUrl = `${issuer}${path}`;
  if (env.VZACCOUNTS) {
    return env.VZACCOUNTS.fetch(new Request(targetUrl, init));
  }
  return fetch(targetUrl, init);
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
    const res = await fetchFromVzAccounts(env, '/.well-known/jwks.json', {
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

async function verifyJwtWithJwks(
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

  const expectedAud = (env.VZ_OIDC_AUDIENCE || '').trim();
  if (expectedAud) {
    const aud = payload.aud;
    const audMatches =
      (typeof aud === 'string' && aud === expectedAud) ||
      (Array.isArray(aud) && aud.includes(expectedAud));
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
      const res = await fetchFromVzAccounts(env, path, {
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
    emailVerified: claims.email_verified !== false,
    actorKey,
    candidateActorKeys,
    handle,
    displayName,
    avatarUrl,
  };
}

/**
 * Verifies an Akun VZ Bearer token via JWKS (Service Binding VZACCOUNTS or HTTPS JWKS),
 * enriching/falling back to /oauth/userinfo when needed for opaque tokens or missing claims.
 */
export async function verifyVzBearerIdentity(
  request: Request,
  env: WorkerEnv
): Promise<VerifiedVzIdentity | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (token.length < 20 || token.length > 8192) return null;

  // 1. Prefer local cryptographic JWT verification via JWKS
  let claims = await verifyJwtWithJwks(token, env);

  // 2. If JWT verified but lacks profile/email claims, enrich via userinfo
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
