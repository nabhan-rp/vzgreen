import {
  fetchIndonesiaRegions,
  fetchRealTimeCarbonMonitor,
  geocodeStructuredLocation,
  reverseGeocodeCoords,
  type ResolvedLocation,
} from './carbonMonitor';
import { handleCommunityApiRequest, resolveCommunityAuthor } from './community';
import { aggregateOfficialFeeds } from './feeds';
import type { WorkerEnv, WorkerExecutionContext } from './types';
import {
  handleAuthApiRequest,
  handleInternalUserSummary,
  resolveSessionSecret,
  sqlPlaceholders,
  verifyVzBearerIdentity,
  type VerifiedVzIdentity,
} from './vzAuth';

const SUMMARY_KV_KEY = 'vzg:summary:v1';
const ACTIONS_KV_KEY = 'vzg:actions:v1';
const PLEDGES_KV_KEY = 'vzg:pledges:v1';
const ARTICLES_KV_KEY = 'vzg:articles:v1';
const COMMUNITY_SPECIES_KV_KEY = 'vzg:community_species:v1';
const FEEDS_KV_KEY = 'vzg:feeds:v1';

const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024; // 5 MB
const EVIDENCE_KEY_REGEX = /^evidence\/\d{4}\/\d{2}\/[a-zA-Z0-9-]{8,64}\.(jpg|png|webp|avif|jxl)$/;
const ACTOR_KEY_REGEX = /^[a-zA-Z0-9:_-]{4,96}$/;
const REF_CODE_REGEX = /^VZG-\d{4}-[A-Z0-9]{6}$/;
const ALLOWED_SPECIES_STATUSES = new Set(['CR', 'EN', 'VU', 'KEY_HABITAT']);
const ALLOWED_ARTICLE_CATEGORIES = new Set([
  'education',
  'edukasi',
  'habitat',
  'fauna',
  'pesisir',
  'wildlife',
  'flora',
  'marine',
  'climate',
  'field_note',
]);
const ALLOWED_REPORT_STATUSES = new Set(['received', 'reviewing', 'escalated', 'resolved']);

const ALLOWED_ACTION_CATEGORIES = new Set(['reforestation', 'marine', 'zero_waste', 'wildlife']);
const ALLOWED_REPORT_CATEGORIES = new Set([
  'animal_cruelty',
  'illegal_wildlife_trade',
  'habitat_destruction',
  'pollution_waste',
  'vz_ecosystem_content',
]);
const ALLOWED_URGENCIES = new Set(['standard', 'high', 'critical']);

function getCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    Vary: 'Origin',
  };

  if (!origin) return headers;

  const allowedList = (env.ALLOWED_ORIGINS || 'https://green.vz.gay,https://vz.gay')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  let isAllowed = allowedList.includes(origin);
  if (!isAllowed) {
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'https:' && (host === 'vz.gay' || host.endsWith('.vz.gay'))) ||
        host === 'localhost' ||
        host === '127.0.0.1'
      ) {
        isAllowed = true;
      }
    } catch {
      isAllowed = false;
    }
  }

  if (isAllowed) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] =
      'Content-Type, Authorization, X-Actor-Key, X-Requested-With';
  }

  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  request: Request,
  env: WorkerEnv,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...getCorsHeaders(request, env),
      ...extraHeaders,
    },
  });
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeNumber(value: unknown, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.round(num * 100) / 100));
}

function validateSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isSafeWebhookTarget(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function dispatchReportWebhook(
  env: WorkerEnv,
  event: 'report.created' | 'report.updated' | 'webhook.test',
  payload: Record<string, unknown>
): Promise<{ sent: boolean; status?: number; error?: string }> {
  const targetUrl = isSafeWebhookTarget(env.REPORT_WEBHOOK_URL);
  if (!targetUrl) {
    return { sent: false, error: 'REPORT_WEBHOOK_URL not configured or invalid HTTPS URL' };
  }

  const ref = String(payload.referenceCode || 'TEST');
  const category = String(payload.category || 'system');
  const urgency = String(payload.urgency || 'standard');
  const location = String(payload.locationText || 'green.vz.gay');
  const statusLabel = String(payload.status || 'received');

  const summaryLine =
    event === 'webhook.test'
      ? `[VZ Green] Uji koneksi webhook dari panel /admin berhasil (${new Date().toISOString()}).`
      : `[VZ Green · ${event === 'report.created' ? 'Laporan Baru' : 'Pembaruan Tiket'}] ${ref} | ${category} (${urgency}) | Lokasi: ${location} | Status: ${statusLabel}`;

  const body = {
    source: 'green.vz.gay',
    event,
    timestamp: new Date().toISOString(),
    content: summaryLine, // Compatible with Discord / Slack incoming webhooks
    text: summaryLine,
    report: payload,
  };

  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'VZGreen-Webhook/1.0 (+https://green.vz.gay)',
      },
      body: JSON.stringify(body),
    });
    return { sent: res.ok, status: res.status };
  } catch {
    return { sent: false, error: 'Webhook network request failed' };
  }
}

interface VerifiedAdmin {
  email: string;
  name: string;
  sub: string;
}

function parseAdminEmailAllowlist(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(/[,;\n\s]+/)
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.includes('@'))
  );
}

interface ResolvedActorContext {
  verified: VerifiedVzIdentity | null;
  actorType: 'sso' | 'guest';
  canonicalActorKey: string;
  candidateActorKeys: string[];
}

async function resolveActorContext(
  request: Request,
  env: WorkerEnv,
  rawActorKey: string
): Promise<ResolvedActorContext | null> {
  const verified = await verifyVzBearerIdentity(request, env);
  if (verified) {
    return {
      verified,
      actorType: 'sso',
      canonicalActorKey: verified.actorKey,
      candidateActorKeys: verified.candidateActorKeys,
    };
  }
  const clean = sanitizeText(rawActorKey, 96);
  if (!ACTOR_KEY_REGEX.test(clean) || clean.startsWith('sso_')) {
    return null;
  }
  return {
    verified: null,
    actorType: 'guest',
    canonicalActorKey: clean,
    candidateActorKeys: [clean],
  };
}

async function verifyAdminRequest(
  request: Request,
  env: WorkerEnv
): Promise<
  | { ok: true; admin: VerifiedAdmin }
  | { ok: false; status: 401 | 403; error: string; email?: string; configured?: boolean }
> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Sesi Akun VZ diperlukan untuk mengakses panel moderasi' };
  }

  const verified = await verifyVzBearerIdentity(request, env);
  if (!verified) {
    return { ok: false, status: 401, error: 'Sesi Akun VZ tidak valid atau sudah berakhir' };
  }

  const candidateEmails = [verified.primaryEmail, verified.vzMail].filter(Boolean);
  if (candidateEmails.length === 0 || !verified.emailVerified) {
    return {
      ok: false,
      status: 403,
      error: 'Email Akun VZ yang terverifikasi diperlukan untuk akses moderator',
      email: verified.primaryEmail || verified.vzMail,
    };
  }

  const allowlist = parseAdminEmailAllowlist(env.ADMIN_EMAILS);
  if (allowlist.size === 0) {
    return {
      ok: false,
      status: 403,
      error: 'Daftar moderator belum dikonfigurasi pada server',
      email: candidateEmails[0],
      configured: false,
    };
  }

  const matchedEmail = candidateEmails.find((e) => allowlist.has(e));
  if (!matchedEmail) {
    return {
      ok: false,
      status: 403,
      error: 'Akun VZ Anda tidak terdaftar sebagai moderator VZ Green',
      email: candidateEmails[0],
      configured: true,
    };
  }

  return {
    ok: true,
    admin: {
      email: matchedEmail,
      name: verified.displayName || matchedEmail,
      sub: verified.vzSub,
    },
  };
}

function validateSafeMediaUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/evidence/')) {
    const key = trimmed.slice('/api/evidence/'.length);
    return EVIDENCE_KEY_REGEX.test(key) ? trimmed : null;
  }
  if (trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function detectImageType(
  bytes: Uint8Array
): { ext: 'jpg' | 'png' | 'webp' | 'avif' | 'jxl'; mime: string } | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WebP: RIFF .... WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  // JPEG XL (naked codestream FF 0A or ISOBMFF container 00 00 00 0C 4A 58 4C 20 0D 0A 87 0A)
  if (
    (bytes[0] === 0xff && bytes[1] === 0x0a) ||
    (bytes[0] === 0x00 &&
      bytes[1] === 0x00 &&
      bytes[2] === 0x00 &&
      bytes[3] === 0x0c &&
      bytes[4] === 0x4a &&
      bytes[5] === 0x58 &&
      bytes[6] === 0x4c &&
      bytes[7] === 0x20 &&
      bytes[8] === 0x0d &&
      bytes[9] === 0x0a &&
      bytes[10] === 0x87 &&
      bytes[11] === 0x0a)
  ) {
    return { ext: 'jxl', mime: 'image/jxl' };
  }

  // AVIF: ISO BMFF 'ftyp' at bytes 4..7 followed by 'avif' or 'avis' brand in header
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const headerAscii = String.fromCharCode(...bytes.slice(8, Math.min(bytes.length, 32)));
    if (headerAscii.includes('avif') || headerAscii.includes('avis')) {
      return { ext: 'avif', mime: 'image/avif' };
    }
  }

  return null;
}

function generateReferenceCode(): string {
  const year = new Date().getUTCFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[rand[i] % alphabet.length];
  }
  return `VZG-${year}-${suffix}`;
}

async function verifyTurnstile(token: string, request: Request, env: WorkerEnv): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    // Allow graceful verification before secret is bound in staging/preview
    return token.trim().length >= 8;
  }
  if (!token || token.trim().length < 10) return false;

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token.trim());
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) form.set('remoteip', ip);

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

async function invalidateCaches(env: WorkerEnv, keys: string[]): Promise<void> {
  if (!env.GREEN_KV) return;
  await Promise.all(keys.map((key) => env.GREEN_KV!.delete(key).catch(() => undefined)));
}

async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: getCorsHeaders(request, env) });
  }

  // Health & binding readiness endpoint
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse(
      {
        ok: true,
        service: 'vz-green',
        runtime: 'cloudflare-workers',
        bindings: {
          d1: Boolean(env.GREEN_DB),
          kv: Boolean(env.GREEN_KV),
          r2: Boolean(env.EVIDENCE_BUCKET),
          turnstile: Boolean(env.TURNSTILE_SECRET_KEY),
          vzAccounts: Boolean(env.VZACCOUNTS || env.VZ_ACCOUNTS_ISSUER),
          vzAccountsServiceBinding: Boolean(env.VZACCOUNTS),
          sessionCookieReady: Boolean(resolveSessionSecret(env)),
          internalRpc: Boolean(env.INTERNAL_RPC_SECRET),
        },
      },
      200,
      request,
      env
    );
  }

  // Akun VZ OIDC PKCE exchange, HttpOnly reload session restore & upstream revoke (/api/auth/*)
  if (path.startsWith('/api/auth/')) {
    const authResp = await handleAuthApiRequest(request, env, getCorsHeaders(request, env));
    if (authResp) return authResp;
  }

  // Community Portal API (/api/community/*)
  if (path.startsWith('/api/community')) {
    const communityResp = await handleCommunityApiRequest(request, url, env, {
      jsonResponse,
      sanitizeText,
      validateSafeMediaUrl,
      verifyTurnstile,
    });
    if (communityResp) return communityResp;
  }

  // 1. GET /api/summary (KV cached -> D1 aggregation)
  if (path === '/api/summary' && method === 'GET') {
    if (env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(SUMMARY_KV_KEY, 'json').catch(() => null);
      if (cached && typeof cached === 'object') {
        return jsonResponse(cached, 200, request, env, { 'X-VZ-Cache': 'HIT' });
      }
    }

    let summary = {
      carbonLogsCount: 0,
      avgDailyCarbonKg: 5.8,
      activeActionsCount: 4,
      totalVolunteers: 326,
      totalPledges: 184,
      reportsReceived: 0,
    };

    if (env.GREEN_DB) {
      const [carbonRow, actionRow, pledgeRow, reportRow] = await Promise.all([
        env.GREEN_DB.prepare(
          'SELECT COUNT(*) as cnt, COALESCE(AVG(total_kg), 5.8) as avg_kg FROM carbon_logs'
        ).first<{ cnt: number; avg_kg: number }>(),
        env.GREEN_DB.prepare(
          "SELECT COUNT(*) as cnt, COALESCE(SUM(current_volunteers), 0) as vols FROM green_actions WHERE status IN ('open', 'ongoing')"
        ).first<{ cnt: number; vols: number }>(),
        env.GREEN_DB.prepare('SELECT COUNT(*) as cnt FROM conservation_pledges').first<{
          cnt: number;
        }>(),
        env.GREEN_DB.prepare('SELECT COUNT(*) as cnt FROM ecology_reports').first<{
          cnt: number;
        }>(),
      ]);

      summary = {
        carbonLogsCount: Number(carbonRow?.cnt ?? 0),
        avgDailyCarbonKg: Math.round(Number(carbonRow?.avg_kg ?? 5.8) * 10) / 10,
        activeActionsCount: Number(actionRow?.cnt ?? 0),
        totalVolunteers: Number(actionRow?.vols ?? 0),
        totalPledges: Number(pledgeRow?.cnt ?? 0) + 184,
        reportsReceived: Number(reportRow?.cnt ?? 0),
      };
    }

    if (env.GREEN_KV) {
      await env.GREEN_KV.put(SUMMARY_KV_KEY, JSON.stringify(summary), { expirationTtl: 120 }).catch(
        () => undefined
      );
    }

    return jsonResponse(summary, 200, request, env, { 'X-VZ-Cache': 'MISS' });
  }

  // 2. Carbon Logs API: GET / POST / DELETE (dual-identity aware for Akun VZ)
  if (path === '/api/carbon' && method === 'GET') {
    const actor = await resolveActorContext(
      request,
      env,
      sanitizeText(url.searchParams.get('actorKey'), 96)
    );
    if (!actor) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }
    if (!env.GREEN_DB) {
      return jsonResponse({ logs: [], storage: 'client_fallback' }, 200, request, env);
    }

    const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
    const res = await env.GREEN_DB.prepare(
      `SELECT id, actor_key as actorKey, actor_type as actorType, display_name as displayName,
              log_date as logDate, transport_kg as transportKg, energy_kg as energyKg,
              food_kg as foodKg, waste_kg as wasteKg, total_kg as totalKg, note, created_at as createdAt
       FROM carbon_logs
       WHERE actor_key IN (${placeholders})
       ORDER BY log_date DESC, created_at DESC
       LIMIT 365`
    )
      .bind(...actor.candidateActorKeys)
      .all();

    return jsonResponse({ logs: res.results }, 200, request, env);
  }

  if (path === '/api/carbon' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const actor = await resolveActorContext(request, env, sanitizeText(body.actorKey, 96));
    if (!actor) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    const actorKey = actor.canonicalActorKey;
    const actorType = actor.actorType;
    const displayName =
      sanitizeText(body.displayName, 64) || actor.verified?.displayName || 'Tamu';
    const logDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.logDate || ''))
      ? String(body.logDate)
      : new Date().toISOString().slice(0, 10);
    const transportKg = sanitizeNumber(body.transportKg, 0, 500);
    const energyKg = sanitizeNumber(body.energyKg, 0, 500);
    const foodKg = sanitizeNumber(body.foodKg, 0, 200);
    const wasteKg = sanitizeNumber(body.wasteKg, 0, 200);
    const totalKg = Math.round((transportKg + energyKg + foodKg + wasteKg) * 100) / 100;
    const note = sanitizeText(body.note, 200);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    const record = {
      id,
      actorKey,
      actorType,
      displayName,
      logDate,
      transportKg,
      energyKg,
      foodKg,
      wasteKg,
      totalKg,
      note,
      createdAt,
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO carbon_logs
         (id, actor_key, actor_type, display_name, log_date, transport_kg, energy_kg, food_kg, waste_kg, total_kg, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          actorKey,
          actorType,
          displayName,
          logDate,
          transportKg,
          energyKg,
          foodKg,
          wasteKg,
          totalKg,
          note,
          createdAt
        )
        .run();
      await invalidateCaches(env, [SUMMARY_KV_KEY]);
    }

    return jsonResponse({ ok: true, log: record }, 201, request, env);
  }

  if (path.startsWith('/api/carbon/') && method === 'DELETE') {
    const id = sanitizeText(path.slice('/api/carbon/'.length), 64);
    const actor = await resolveActorContext(
      request,
      env,
      sanitizeText(url.searchParams.get('actorKey') || request.headers.get('X-Actor-Key'), 96)
    );
    if (!id || !actor) {
      return jsonResponse({ error: 'Invalid parameters' }, 400, request, env);
    }

    if (env.GREEN_DB) {
      const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
      await env.GREEN_DB.prepare(
        `DELETE FROM carbon_logs WHERE id = ? AND actor_key IN (${placeholders})`
      )
        .bind(id, ...actor.candidateActorKeys)
        .run();
      await invalidateCaches(env, [SUMMARY_KV_KEY]);
    }

    return jsonResponse({ ok: true, id }, 200, request, env);
  }

  // 3. Conservation Pledges API: GET / POST (dual-identity aware)
  if (path === '/api/conservation/pledges' && method === 'GET') {
    const actor = await resolveActorContext(
      request,
      env,
      sanitizeText(url.searchParams.get('actorKey'), 96)
    );
    let counts: Record<string, number> = {};
    let myPledges: string[] = [];

    if (env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(PLEDGES_KV_KEY, 'json').catch(() => null);
      if (cached && typeof cached === 'object') {
        counts = cached as Record<string, number>;
      }
    }

    if (env.GREEN_DB) {
      if (Object.keys(counts).length === 0) {
        const res = await env.GREEN_DB.prepare(
          'SELECT species_id as speciesId, COUNT(*) as cnt FROM conservation_pledges GROUP BY species_id'
        ).all<{ speciesId: string; cnt: number }>();
        for (const row of res.results) {
          counts[row.speciesId] = Number(row.cnt);
        }
        if (env.GREEN_KV) {
          await env.GREEN_KV.put(PLEDGES_KV_KEY, JSON.stringify(counts), {
            expirationTtl: 120,
          }).catch(() => undefined);
        }
      }

      if (actor) {
        const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
        const mine = await env.GREEN_DB.prepare(
          `SELECT DISTINCT species_id as speciesId FROM conservation_pledges WHERE actor_key IN (${placeholders})`
        )
          .bind(...actor.candidateActorKeys)
          .all<{ speciesId: string }>();
        myPledges = mine.results.map((r) => r.speciesId);
      }
    }

    return jsonResponse({ counts, myPledges }, 200, request, env);
  }

  if (path === '/api/conservation/pledge' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const speciesId = sanitizeText(body.speciesId, 48);
    const actor = await resolveActorContext(request, env, sanitizeText(body.actorKey, 96));
    const supporterName =
      sanitizeText(body.supporterName, 64) || actor?.verified?.displayName || 'Sahabat Alam';

    if (!/^[a-z0-9-]{2,48}$/.test(speciesId) || !actor) {
      return jsonResponse({ error: 'Invalid species or actor key' }, 400, request, env);
    }

    let alreadyPledged = false;
    if (env.GREEN_DB) {
      const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
      const existing = await env.GREEN_DB.prepare(
        `SELECT id FROM conservation_pledges WHERE species_id = ? AND actor_key IN (${placeholders})`
      )
        .bind(speciesId, ...actor.candidateActorKeys)
        .first();

      if (existing) {
        alreadyPledged = true;
      } else {
        await env.GREEN_DB.prepare(
          'INSERT INTO conservation_pledges (id, species_id, actor_key, supporter_name) VALUES (?, ?, ?, ?)'
        )
          .bind(crypto.randomUUID(), speciesId, actor.canonicalActorKey, supporterName)
          .run();
        await invalidateCaches(env, [PLEDGES_KV_KEY, SUMMARY_KV_KEY]);
      }
    }

    return jsonResponse({ ok: true, speciesId, alreadyPledged }, 201, request, env);
  }

  // 4. Community Green Actions API: GET / POST / JOIN (dual-identity aware)
  if (path === '/api/actions' && method === 'GET') {
    const actor = await resolveActorContext(
      request,
      env,
      sanitizeText(url.searchParams.get('actorKey'), 96)
    );
    let actions: unknown[] | null = null;
    let joinedIds: string[] = [];

    if (env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(ACTIONS_KV_KEY, 'json').catch(() => null);
      if (Array.isArray(cached)) {
        actions = cached;
      }
    }

    if (env.GREEN_DB) {
      if (!actions) {
        const res = await env.GREEN_DB.prepare(
          `SELECT id, title_id as titleId, title_en as titleEn, category, region,
                  event_date as eventDate, organizer, target_volunteers as targetVolunteers,
                  current_volunteers as currentVolunteers, description_id as descriptionId,
                  description_en as descriptionEn, status, created_at as createdAt
           FROM green_actions
           ORDER BY event_date ASC, created_at DESC
           LIMIT 50`
        ).all();
        actions = res.results;
        if (env.GREEN_KV) {
          await env.GREEN_KV.put(ACTIONS_KV_KEY, JSON.stringify(actions), {
            expirationTtl: 120,
          }).catch(() => undefined);
        }
      }

      if (actor) {
        const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
        const mine = await env.GREEN_DB.prepare(
          `SELECT DISTINCT action_id as actionId FROM action_participants WHERE actor_key IN (${placeholders})`
        )
          .bind(...actor.candidateActorKeys)
          .all<{ actionId: string }>();
        joinedIds = mine.results.map((r) => r.actionId);
      }
    }

    return jsonResponse({ actions: actions ?? [], joinedIds }, 200, request, env);
  }

  if (path === '/api/actions' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const verifiedUser = await verifyVzBearerIdentity(request, env);
    if (!verifiedUser) {
      const turnstileToken = sanitizeText(body.turnstileToken, 2048);
      const verified = await verifyTurnstile(turnstileToken, request, env);
      if (!verified) {
        return jsonResponse({ error: 'Verifikasi keamanan gagal. Coba ulangi.' }, 403, request, env);
      }
    }

    const title = sanitizeText(body.title, 120);
    const category = sanitizeText(body.category, 32);
    const region = sanitizeText(body.region, 90);
    const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.eventDate || ''))
      ? String(body.eventDate)
      : '';
    const organizer = sanitizeText(body.organizer, 80) || verifiedUser?.displayName || '';
    const description = sanitizeText(body.description, 600);
    const targetVolunteers = Math.round(sanitizeNumber(body.targetVolunteers, 5, 5000));
    const rawActorKey = sanitizeText(body.actorKey, 96);
    const actorKey =
      verifiedUser?.actorKey ||
      (ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_')
        ? rawActorKey
        : 'guest_community');

    if (
      title.length < 6 ||
      !ALLOWED_ACTION_CATEGORIES.has(category) ||
      region.length < 3 ||
      !eventDate ||
      organizer.length < 2 ||
      description.length < 15
    ) {
      return jsonResponse({ error: 'Incomplete or invalid action fields' }, 400, request, env);
    }

    const id = `act-${crypto.randomUUID().slice(0, 12)}`;
    const createdAt = new Date().toISOString();

    const newAction = {
      id,
      titleId: title,
      titleEn: title,
      category,
      region,
      eventDate,
      organizer,
      targetVolunteers,
      currentVolunteers: 1,
      descriptionId: description,
      descriptionEn: description,
      status: 'open',
      createdAt,
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO green_actions
         (id, title_id, title_en, category, region, event_date, organizer, target_volunteers, current_volunteers, description_id, description_en, status, created_by_actor, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'open', ?, ?)`
      )
        .bind(
          id,
          title,
          title,
          category,
          region,
          eventDate,
          organizer,
          targetVolunteers,
          description,
          description,
          actorKey,
          createdAt
        )
        .run();

      if (ACTOR_KEY_REGEX.test(actorKey)) {
        await env.GREEN_DB.prepare(
          'INSERT OR IGNORE INTO action_participants (id, action_id, actor_key, participant_name) VALUES (?, ?, ?, ?)'
        )
          .bind(crypto.randomUUID(), id, actorKey, organizer)
          .run();
      }
      await invalidateCaches(env, [ACTIONS_KV_KEY, SUMMARY_KV_KEY]);
    }

    return jsonResponse({ ok: true, action: newAction }, 201, request, env);
  }

  const joinMatch = path.match(/^\/api\/actions\/([a-zA-Z0-9_-]{3,64})\/join$/);
  if (joinMatch && method === 'POST') {
    const actionId = joinMatch[1];
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const actor = await resolveActorContext(request, env, sanitizeText(body.actorKey, 96));
    const participantName =
      sanitizeText(body.participantName, 64) || actor?.verified?.displayName || 'Relawan VZ Green';
    if (!actor) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    let alreadyJoined = false;
    let currentVolunteers = 1;

    if (env.GREEN_DB) {
      const action = await env.GREEN_DB.prepare(
        'SELECT id, current_volunteers as currentVolunteers, target_volunteers as targetVolunteers FROM green_actions WHERE id = ?'
      )
        .bind(actionId)
        .first<{ id: string; currentVolunteers: number; targetVolunteers: number }>();

      if (!action) {
        return jsonResponse({ error: 'Action not found' }, 404, request, env);
      }

      const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
      const existing = await env.GREEN_DB.prepare(
        `SELECT id FROM action_participants WHERE action_id = ? AND actor_key IN (${placeholders})`
      )
        .bind(actionId, ...actor.candidateActorKeys)
        .first();

      if (existing) {
        alreadyJoined = true;
        currentVolunteers = Number(action.currentVolunteers);
      } else {
        await env.GREEN_DB.prepare(
          'INSERT INTO action_participants (id, action_id, actor_key, participant_name) VALUES (?, ?, ?, ?)'
        )
          .bind(crypto.randomUUID(), actionId, actor.canonicalActorKey, participantName)
          .run();
        await env.GREEN_DB.prepare(
          'UPDATE green_actions SET current_volunteers = current_volunteers + 1 WHERE id = ?'
        )
          .bind(actionId)
          .run();
        currentVolunteers = Number(action.currentVolunteers) + 1;
        await invalidateCaches(env, [ACTIONS_KV_KEY, SUMMARY_KV_KEY]);
      }
    }

    return jsonResponse(
      { ok: true, actionId, alreadyJoined, currentVolunteers },
      200,
      request,
      env
    );
  }

  // 5. Evidence Photo Upload & Retrieval via R2
  if (path === '/api/evidence/upload' && method === 'POST') {
    const contentType = request.headers.get('Content-Type') || '';
    let buffer: ArrayBuffer;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string') {
        return jsonResponse({ error: 'Missing image file field' }, 400, request, env);
      }
      if (file.size > MAX_EVIDENCE_BYTES) {
        return jsonResponse({ error: 'File exceeds 5 MB limit' }, 413, request, env);
      }
      buffer = await file.arrayBuffer();
    } else {
      buffer = await request.arrayBuffer();
      if (buffer.byteLength > MAX_EVIDENCE_BYTES) {
        return jsonResponse({ error: 'File exceeds 5 MB limit' }, 413, request, env);
      }
    }

    const bytes = new Uint8Array(buffer);
    const detected = detectImageType(bytes);
    if (!detected) {
      return jsonResponse(
        { error: 'Only valid JPEG, PNG, WebP, AVIF, or JPEG XL images are permitted' },
        400,
        request,
        env
      );
    }

    const now = new Date();
    const yyyy = String(now.getUTCFullYear());
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const key = `evidence/${yyyy}/${mm}/${crypto.randomUUID()}.${detected.ext}`;

    if (env.EVIDENCE_BUCKET) {
      await env.EVIDENCE_BUCKET.put(key, buffer, {
        httpMetadata: {
          contentType: detected.mime,
          cacheControl: 'public, max-age=86400',
          contentDisposition: 'inline',
        },
        customMetadata: {
          uploadedAt: now.toISOString(),
        },
      });
    }

    return jsonResponse(
      {
        ok: true,
        key,
        url: `/api/evidence/${key}`,
        mime: detected.mime,
        size: bytes.byteLength,
      },
      201,
      request,
      env
    );
  }

  if (path.startsWith('/api/evidence/') && method === 'GET') {
    const key = path.slice('/api/evidence/'.length);
    if (!EVIDENCE_KEY_REGEX.test(key)) {
      return jsonResponse({ error: 'Invalid evidence key' }, 400, request, env);
    }
    if (!env.EVIDENCE_BUCKET) {
      return jsonResponse({ error: 'Evidence storage not bound' }, 404, request, env);
    }

    const object = await env.EVIDENCE_BUCKET.get(key);
    if (!object) {
      return jsonResponse({ error: 'Evidence not found' }, 404, request, env);
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('ETag', object.httpEtag);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
    headers.set('Cache-Control', 'public, max-age=86400');

    return new Response(object.body, { status: 200, headers });
  }

  // 6. Ecological & Animal Welfare Reports API: POST / GET by reference
  if (path === '/api/reports' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstile(turnstileToken, request, env);
    if (!verified) {
      return jsonResponse({ error: 'Turnstile verification failed' }, 403, request, env);
    }

    const category = sanitizeText(body.category, 40);
    const urgency = sanitizeText(body.urgency, 20);
    const locationText = sanitizeText(body.locationText, 180);
    const description = sanitizeText(body.description, 2000);
    const isAnonymous = body.isAnonymous === true;
    const reporterContact = isAnonymous ? '' : sanitizeText(body.reporterContact, 120);
    const validatedUrl = validateSafeUrl(typeof body.targetUrl === 'string' ? body.targetUrl : '');

    if (
      !ALLOWED_REPORT_CATEGORIES.has(category) ||
      !ALLOWED_URGENCIES.has(urgency) ||
      locationText.length < 3 ||
      description.length < 20 ||
      validatedUrl === null
    ) {
      return jsonResponse({ error: 'Please complete all required report fields' }, 400, request, env);
    }

    const rawEvidence = Array.isArray(body.evidenceKeys) ? body.evidenceKeys : [];
    const evidenceKeys = rawEvidence
      .filter((k): k is string => typeof k === 'string' && EVIDENCE_KEY_REGEX.test(k))
      .slice(0, 3);

    const id = crypto.randomUUID();
    const referenceCode = generateReferenceCode();
    const createdAt = new Date().toISOString();

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO ecology_reports
         (id, reference_code, category, urgency, location_text, target_url, description, reporter_contact, is_anonymous, evidence_keys_json, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)`
      )
        .bind(
          id,
          referenceCode,
          category,
          urgency,
          locationText,
          validatedUrl,
          description,
          reporterContact,
          isAnonymous ? 1 : 0,
          JSON.stringify(evidenceKeys),
          createdAt,
          createdAt
        )
        .run();
      await invalidateCaches(env, [SUMMARY_KV_KEY]);
    }

    // Non-blocking outbound webhook notification if REPORT_WEBHOOK_URL secret is configured
    if (env.REPORT_WEBHOOK_URL) {
      ctx.waitUntil(
        dispatchReportWebhook(env, 'report.created', {
          referenceCode,
          category,
          urgency,
          locationText,
          evidenceCount: evidenceKeys.length,
          isAnonymous,
          status: 'received',
          createdAt,
          adminUrl: 'https://green.vz.gay/admin',
        })
      );
    }

    return jsonResponse(
      {
        ok: true,
        report: {
          referenceCode,
          category,
          urgency,
          locationText,
          evidenceCount: evidenceKeys.length,
          status: 'received',
          publicNote: '',
          createdAt,
        },
      },
      201,
      request,
      env
    );
  }

  // Public Verified & Anonymized Reports Digest (zero PII — never exposes contact/description/URL)
  if (path === '/api/reports/public' && method === 'GET') {
    if (!env.GREEN_DB) {
      return jsonResponse({ reports: [] }, 200, request, env);
    }

    try {
      const res = await env.GREEN_DB.prepare(
        `SELECT reference_code as referenceCode, category, urgency, location_text as locationText,
                evidence_keys_json as evidenceKeysJson, status, public_note as publicNote,
                created_at as createdAt, updated_at as updatedAt
         FROM ecology_reports
         WHERE is_public_digest = 1
         ORDER BY updated_at DESC
         LIMIT 20`
      ).all<{
        referenceCode: string;
        category: string;
        urgency: string;
        locationText: string;
        evidenceKeysJson: string;
        status: string;
        publicNote: string;
        createdAt: string;
        updatedAt: string;
      }>();

      const reports = res.results.map((row) => {
        let evidenceCount = 0;
        try {
          const parsed = JSON.parse(row.evidenceKeysJson);
          if (Array.isArray(parsed)) evidenceCount = parsed.length;
        } catch {
          evidenceCount = 0;
        }
        return {
          referenceCode: row.referenceCode,
          category: row.category,
          urgency: row.urgency,
          locationText: row.locationText,
          evidenceCount,
          status: row.status,
          publicNote: row.publicNote || '',
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      });

      return jsonResponse({ reports }, 200, request, env);
    } catch {
      // Graceful fallback if migration columns not applied yet on existing D1 database
      return jsonResponse({ reports: [] }, 200, request, env);
    }
  }

  const reportMatch = path.match(/^\/api\/reports\/([A-Z0-9-]+)$/);
  if (reportMatch && method === 'GET') {
    const refCode = reportMatch[1].toUpperCase();
    if (!REF_CODE_REGEX.test(refCode)) {
      return jsonResponse({ error: 'Invalid reference format (expected VZG-YYYY-XXXXXX)' }, 400, request, env);
    }

    if (!env.GREEN_DB) {
      return jsonResponse({ error: 'Report database not bound' }, 404, request, env);
    }

    let row: {
      referenceCode: string;
      category: string;
      urgency: string;
      locationText: string;
      evidenceKeysJson: string;
      status: string;
      publicNote?: string;
      createdAt: string;
      updatedAt: string;
    } | null = null;

    try {
      row = await env.GREEN_DB.prepare(
        `SELECT reference_code as referenceCode, category, urgency, location_text as locationText,
                evidence_keys_json as evidenceKeysJson, status, public_note as publicNote,
                created_at as createdAt, updated_at as updatedAt
         FROM ecology_reports
         WHERE reference_code = ?`
      )
        .bind(refCode)
        .first();
    } catch {
      // Fallback for databases before public_note migration
      row = await env.GREEN_DB.prepare(
        `SELECT reference_code as referenceCode, category, urgency, location_text as locationText,
                evidence_keys_json as evidenceKeysJson, status, created_at as createdAt, updated_at as updatedAt
         FROM ecology_reports
         WHERE reference_code = ?`
      )
        .bind(refCode)
        .first();
    }

    if (!row) {
      return jsonResponse({ error: 'Report reference not found' }, 404, request, env);
    }

    let evidenceCount = 0;
    try {
      const parsed = JSON.parse(row.evidenceKeysJson);
      if (Array.isArray(parsed)) evidenceCount = parsed.length;
    } catch {
      evidenceCount = 0;
    }

    return jsonResponse(
      {
        ok: true,
        report: {
          referenceCode: row.referenceCode,
          category: row.category,
          urgency: row.urgency,
          locationText: row.locationText,
          evidenceCount,
          status: row.status,
          publicNote: row.publicNote || '',
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        },
      },
      200,
      request,
      env
    );
  }

  // 7. SSO Conservation Articles API: GET / POST
  if (path === '/api/conservation/articles' && method === 'GET') {
    if (env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(ARTICLES_KV_KEY, 'json').catch(() => null);
      if (Array.isArray(cached)) {
        return jsonResponse({ articles: cached }, 200, request, env, { 'X-VZ-Cache': 'HIT' });
      }
    }

    let articles: unknown[] = [];
    if (env.GREEN_DB) {
      try {
        const res = await env.GREEN_DB.prepare(
          `SELECT id, title, species_tag as speciesTag, category, summary, content,
                  image_url as imageUrl, source_url as sourceUrl,
                  author_actor_key as authorActorKey, author_name as authorName,
                  author_avatar as authorAvatar, created_at as createdAt
           FROM conservation_articles
           ORDER BY created_at DESC
           LIMIT 50`
        ).all();
        articles = res.results;
        if (env.GREEN_KV) {
          await env.GREEN_KV.put(ARTICLES_KV_KEY, JSON.stringify(articles), {
            expirationTtl: 120,
          }).catch(() => undefined);
        }
      } catch {
        articles = [];
      }
    }

    return jsonResponse({ articles }, 200, request, env);
  }

  if (path === '/api/conservation/articles' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const verifiedUser = await verifyVzBearerIdentity(request, env);
    if (!verifiedUser) {
      return jsonResponse(
        { error: 'Masuk dengan Akun VZ diperlukan untuk menerbitkan artikel konservasi.' },
        403,
        request,
        env
      );
    }

    const actorKey = verifiedUser.actorKey;
    const title = sanitizeText(body.title, 140);
    const speciesTag = sanitizeText(body.speciesTag, 80);
    const categoryRaw = sanitizeText(body.category, 32);
    const category = ALLOWED_ARTICLE_CATEGORIES.has(categoryRaw) ? categoryRaw : 'education';
    const summary = sanitizeText(body.summary, 320);
    const content = sanitizeText(body.content, 8000);
    const authorName = sanitizeText(body.authorName, 64) || verifiedUser.displayName || 'Anggota VZ';
    const imageUrl = validateSafeMediaUrl(typeof body.imageUrl === 'string' ? body.imageUrl : '');
    const sourceUrl = validateSafeUrl(typeof body.sourceUrl === 'string' ? body.sourceUrl : '');
    const authorAvatar =
      verifiedUser.avatarUrl ||
      validateSafeMediaUrl(typeof body.authorAvatar === 'string' ? body.authorAvatar : '') ||
      '';

    if (
      title.length < 6 ||
      summary.length < 15 ||
      content.length < 40 ||
      imageUrl === null ||
      sourceUrl === null
    ) {
      return jsonResponse({ error: 'Please complete all required article fields with valid URLs' }, 400, request, env);
    }

    const article = {
      id: `art-${crypto.randomUUID().slice(0, 12)}`,
      title,
      speciesTag,
      category,
      summary,
      content,
      imageUrl,
      sourceUrl,
      authorActorKey: actorKey,
      authorName,
      authorAvatar,
      createdAt: new Date().toISOString(),
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO conservation_articles
         (id, title, species_tag, category, summary, content, image_url, source_url, author_actor_key, author_name, author_avatar, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          article.id,
          article.title,
          article.speciesTag,
          article.category,
          article.summary,
          article.content,
          article.imageUrl,
          article.sourceUrl,
          article.authorActorKey,
          article.authorName,
          article.authorAvatar,
          article.createdAt
        )
        .run();
      await invalidateCaches(env, [ARTICLES_KV_KEY]);
    }

    return jsonResponse({ ok: true, article }, 201, request, env);
  }

  // 8. SSO Community Species Profiles API: GET / POST
  if (path === '/api/conservation/species' && method === 'GET') {
    if (env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(COMMUNITY_SPECIES_KV_KEY, 'json').catch(() => null);
      if (Array.isArray(cached)) {
        return jsonResponse({ species: cached }, 200, request, env, { 'X-VZ-Cache': 'HIT' });
      }
    }

    let species: unknown[] = [];
    if (env.GREEN_DB) {
      try {
        const res = await env.GREEN_DB.prepare(
          `SELECT id, scientific_name as scientificName, common_name as commonName, status, region,
                  population, summary, threats_json as threatsJson, protection_steps_json as protectionStepsJson,
                  image_url as imageUrl, source_url as sourceUrl,
                  author_actor_key as authorActorKey, author_name as authorName, created_at as createdAt
           FROM community_species
           ORDER BY created_at DESC
           LIMIT 50`
        ).all<Record<string, unknown>>();

        species = res.results.map((row) => {
          let threats: string[] = [];
          let protectionSteps: string[] = [];
          try {
            const parsed = JSON.parse(String(row.threatsJson || '[]'));
            if (Array.isArray(parsed)) threats = parsed.filter((x) => typeof x === 'string');
          } catch {
            threats = [];
          }
          try {
            const parsed = JSON.parse(String(row.protectionStepsJson || '[]'));
            if (Array.isArray(parsed)) protectionSteps = parsed.filter((x) => typeof x === 'string');
          } catch {
            protectionSteps = [];
          }
          return {
            id: row.id,
            scientificName: row.scientificName,
            commonName: row.commonName,
            status: row.status,
            region: row.region,
            population: row.population,
            summary: row.summary,
            threats,
            protectionSteps,
            imageUrl: row.imageUrl,
            sourceUrl: row.sourceUrl,
            authorActorKey: row.authorActorKey,
            authorName: row.authorName,
            createdAt: row.createdAt,
          };
        });

        if (env.GREEN_KV) {
          await env.GREEN_KV.put(COMMUNITY_SPECIES_KV_KEY, JSON.stringify(species), {
            expirationTtl: 120,
          }).catch(() => undefined);
        }
      } catch {
        species = [];
      }
    }

    return jsonResponse({ species }, 200, request, env);
  }

  if (path === '/api/conservation/species' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const verifiedUser = await verifyVzBearerIdentity(request, env);
    if (!verifiedUser) {
      return jsonResponse(
        { error: 'Masuk dengan Akun VZ diperlukan untuk menambahkan profil spesies.' },
        403,
        request,
        env
      );
    }

    const actorKey = verifiedUser.actorKey;
    const commonName = sanitizeText(body.commonName, 100);
    const scientificName = sanitizeText(body.scientificName, 100);
    const status = sanitizeText(body.status, 24);
    const region = sanitizeText(body.region, 140);
    const population = sanitizeText(body.population, 120) || 'Data komunitas terverifikasi';
    const summary = sanitizeText(body.summary, 420);
    const authorName = sanitizeText(body.authorName, 64) || verifiedUser.displayName || 'Anggota VZ';
    const imageUrl = validateSafeMediaUrl(typeof body.imageUrl === 'string' ? body.imageUrl : '');
    const sourceUrl = validateSafeUrl(typeof body.sourceUrl === 'string' ? body.sourceUrl : '');

    const threats = (Array.isArray(body.threats) ? body.threats : [])
      .map((item) => sanitizeText(item, 200))
      .filter(Boolean)
      .slice(0, 6);
    const protectionSteps = (Array.isArray(body.protectionSteps) ? body.protectionSteps : [])
      .map((item) => sanitizeText(item, 200))
      .filter(Boolean)
      .slice(0, 6);

    if (
      commonName.length < 3 ||
      scientificName.length < 3 ||
      !ALLOWED_SPECIES_STATUSES.has(status) ||
      region.length < 3 ||
      summary.length < 20 ||
      imageUrl === null ||
      sourceUrl === null
    ) {
      return jsonResponse({ error: 'Please complete all required species fields' }, 400, request, env);
    }

    const slugBase = commonName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 26);
    const id = `sp-${slugBase || 'entry'}-${crypto.randomUUID().slice(0, 6)}`;
    const createdAt = new Date().toISOString();

    const record = {
      id,
      scientificName,
      commonName,
      status,
      region,
      population,
      summary,
      threats: threats.length > 0 ? threats : ['Kerusakan habitat & tekanan perubahan iklim'],
      protectionSteps:
        protectionSteps.length > 0
          ? protectionSteps
          : ['Laporkan perdagangan ilegal dan dukung konservasi habitat alami'],
      imageUrl,
      sourceUrl,
      authorActorKey: actorKey,
      authorName,
      createdAt,
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO community_species
         (id, scientific_name, common_name, status, region, population, summary, threats_json, protection_steps_json, image_url, source_url, author_actor_key, author_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          record.id,
          record.scientificName,
          record.commonName,
          record.status,
          record.region,
          record.population,
          record.summary,
          JSON.stringify(record.threats),
          JSON.stringify(record.protectionSteps),
          record.imageUrl,
          record.sourceUrl,
          record.authorActorKey,
          record.authorName,
          record.createdAt
        )
        .run();
      await invalidateCaches(env, [COMMUNITY_SPECIES_KV_KEY]);
    }

    return jsonResponse({ ok: true, species: record }, 201, request, env);
  }

  // 9. Nested / Threaded Comments API (Facebook 2025/2026-style): GET / POST / LIKE / DELETE
  if (path === '/api/conservation/comments' && method === 'GET') {
    const targetType = sanitizeText(url.searchParams.get('targetType'), 16);
    const targetId = sanitizeText(url.searchParams.get('targetId'), 64);
    const actorKey = sanitizeText(url.searchParams.get('actorKey'), 96);

    if (
      (targetType !== 'species' && targetType !== 'article' && targetType !== 'timeline') ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(targetId)
    ) {
      return jsonResponse({ error: 'Invalid comment target' }, 400, request, env);
    }

    let comments: unknown[] = [];
    if (env.GREEN_DB) {
      try {
        if (targetType === 'timeline') {
          const res = await env.GREEN_DB.prepare(
            `SELECT id, 'timeline' as targetType, target_id as targetId, parent_id as parentId,
                    root_id as rootId, depth, author_actor_key as authorActorKey,
                    author_type as authorType, author_name as authorName,
                    author_avatar as authorAvatar, body, likes_count as likesCount,
                    created_at as createdAt
             FROM community_post_comments
             WHERE target_id = ?
             ORDER BY created_at ASC
             LIMIT 200`
          )
            .bind(targetId)
            .all<Record<string, unknown>>();

          const likedSet = new Set<string>();
          if (ACTOR_KEY_REGEX.test(actorKey) && res.results.length > 0) {
            const likesRes = await env.GREEN_DB.prepare(
              `SELECT cl.comment_id as commentId
               FROM community_post_comment_likes cl
               INNER JOIN community_post_comments cc ON cc.id = cl.comment_id
               WHERE cc.target_id = ? AND cl.actor_key = ?`
            )
              .bind(targetId, actorKey)
              .all<{ commentId: string }>();
            for (const row of likesRes.results) likedSet.add(row.commentId);
          }

          comments = res.results.map((row) => ({
            ...row,
            likesCount: Number(row.likesCount ?? 0),
            depth: Number(row.depth ?? 0),
            likedByMe: likedSet.has(String(row.id)),
          }));
        } else {
          const res = await env.GREEN_DB.prepare(
            `SELECT id, target_type as targetType, target_id as targetId, parent_id as parentId,
                    root_id as rootId, depth, author_actor_key as authorActorKey,
                    author_type as authorType, author_name as authorName,
                    author_avatar as authorAvatar, body, likes_count as likesCount,
                    created_at as createdAt
             FROM conservation_comments
             WHERE target_type = ? AND target_id = ?
             ORDER BY created_at ASC
             LIMIT 200`
          )
            .bind(targetType, targetId)
            .all<Record<string, unknown>>();

          const likedSet = new Set<string>();
          if (ACTOR_KEY_REGEX.test(actorKey) && res.results.length > 0) {
            const likesRes = await env.GREEN_DB.prepare(
              `SELECT cl.comment_id as commentId
               FROM comment_likes cl
               INNER JOIN conservation_comments cc ON cc.id = cl.comment_id
               WHERE cc.target_type = ? AND cc.target_id = ? AND cl.actor_key = ?`
            )
              .bind(targetType, targetId, actorKey)
              .all<{ commentId: string }>();
            for (const row of likesRes.results) {
              likedSet.add(row.commentId);
            }
          }

          comments = res.results.map((row) => ({
            ...row,
            likesCount: Number(row.likesCount ?? 0),
            depth: Number(row.depth ?? 0),
            likedByMe: likedSet.has(String(row.id)),
          }));
        }
      } catch {
        comments = [];
      }
    }

    return jsonResponse({ comments }, 200, request, env);
  }

  if (path === '/api/conservation/comments' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const targetType = sanitizeText(body.targetType, 16);
    const targetId = sanitizeText(body.targetId, 64);
    const parentId = sanitizeText(body.parentId, 64) || null;
    let actorKey = sanitizeText(body.actorKey, 96);
    let actorType: 'guest' | 'sso' =
      body.actorType === 'sso' && actorKey.startsWith('sso_') ? 'sso' : 'guest';
    let authorName = sanitizeText(body.authorName, 64) || 'Guest';
    let authorAvatar =
      validateSafeMediaUrl(typeof body.authorAvatar === 'string' ? body.authorAvatar : '') || '';
    const commentBody = sanitizeText(body.body, 1500);

    if (
      (targetType !== 'species' && targetType !== 'article' && targetType !== 'timeline') ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(targetId) ||
      commentBody.length < 2
    ) {
      return jsonResponse({ error: 'Invalid comment fields' }, 400, request, env);
    }

    // For timeline comments, enforce SSO Bearer zero-captcha OR Guest Turnstile verification
    if (targetType === 'timeline') {
      const resolved = await resolveCommunityAuthor(
        request,
        body,
        env,
        { jsonResponse, sanitizeText, validateSafeMediaUrl, verifyTurnstile },
        'timeline_comments'
      );
      if (!resolved.ok) {
        return jsonResponse({ error: resolved.error }, resolved.status, request, env);
      }
      actorKey = resolved.author.actorKey;
      actorType = resolved.author.actorType;
      authorName =
        resolved.author.actorType === 'sso'
          ? `@${resolved.author.authorHandle}`
          : resolved.author.authorName;
      authorAvatar = resolved.author.authorAvatar;
    } else if (!ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    let depth = 0;
    let rootId: string | null = null;
    let resolvedParentId: string | null = parentId;

    if (parentId && env.GREEN_DB) {
      const parent =
        targetType === 'timeline'
          ? await env.GREEN_DB.prepare(
              'SELECT id, root_id as rootId, depth FROM community_post_comments WHERE id = ? AND target_id = ?'
            )
              .bind(parentId, targetId)
              .first<{ id: string; rootId: string | null; depth: number }>()
          : await env.GREEN_DB.prepare(
              'SELECT id, root_id as rootId, depth FROM conservation_comments WHERE id = ? AND target_type = ? AND target_id = ?'
            )
              .bind(parentId, targetType, targetId)
              .first<{ id: string; rootId: string | null; depth: number }>();

      if (parent) {
        depth = Math.min(3, Number(parent.depth ?? 0) + 1);
        rootId = parent.rootId || parent.id;
      } else {
        resolvedParentId = null;
      }
    }

    const comment = {
      id: targetType === 'timeline' ? `tcmt-${crypto.randomUUID().slice(0, 12)}` : `cmt-${crypto.randomUUID().slice(0, 12)}`,
      targetType,
      targetId,
      parentId: resolvedParentId,
      rootId,
      depth,
      authorActorKey: actorKey,
      authorType: actorType,
      authorName,
      authorAvatar,
      body: commentBody,
      likesCount: 0,
      likedByMe: false,
      createdAt: new Date().toISOString(),
    };

    if (env.GREEN_DB) {
      if (targetType === 'timeline') {
        await env.GREEN_DB.prepare(
          `INSERT INTO community_post_comments
           (id, target_id, parent_id, root_id, depth, author_actor_key, author_type, author_name, author_avatar, body, likes_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
        )
          .bind(
            comment.id,
            comment.targetId,
            comment.parentId,
            comment.rootId,
            comment.depth,
            comment.authorActorKey,
            comment.authorType,
            comment.authorName,
            comment.authorAvatar,
            comment.body,
            comment.createdAt
          )
          .run();
      } else {
        await env.GREEN_DB.prepare(
          `INSERT INTO conservation_comments
           (id, target_type, target_id, parent_id, root_id, depth, author_actor_key, author_type, author_name, author_avatar, body, likes_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
        )
          .bind(
            comment.id,
            comment.targetType,
            comment.targetId,
            comment.parentId,
            comment.rootId,
            comment.depth,
            comment.authorActorKey,
            comment.authorType,
            comment.authorName,
            comment.authorAvatar,
            comment.body,
            comment.createdAt
          )
          .run();
      }
    }

    return jsonResponse({ ok: true, comment }, 201, request, env);
  }

  const commentLikeMatch = path.match(/^\/api\/conservation\/comments\/([a-zA-Z0-9_-]{4,64})\/like$/);
  if (commentLikeMatch && method === 'POST') {
    const commentId = commentLikeMatch[1];
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const actorKey = sanitizeText(body.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    let liked = true;
    let likesCount = 1;
    const isTimelineComment = commentId.startsWith('tcmt-');

    if (env.GREEN_DB) {
      const likesTable = isTimelineComment ? 'community_post_comment_likes' : 'comment_likes';
      const commentsTable = isTimelineComment ? 'community_post_comments' : 'conservation_comments';

      const existing = await env.GREEN_DB.prepare(
        `SELECT id FROM ${likesTable} WHERE comment_id = ? AND actor_key = ?`
      )
        .bind(commentId, actorKey)
        .first();

      if (existing) {
        liked = false;
        await env.GREEN_DB.prepare(
          `DELETE FROM ${likesTable} WHERE comment_id = ? AND actor_key = ?`
        )
          .bind(commentId, actorKey)
          .run();
        await env.GREEN_DB.prepare(
          `UPDATE ${commentsTable} SET likes_count = MAX(0, likes_count - 1) WHERE id = ?`
        )
          .bind(commentId)
          .run();
      } else {
        liked = true;
        await env.GREEN_DB.prepare(
          `INSERT INTO ${likesTable} (id, comment_id, actor_key) VALUES (?, ?, ?)`
        )
          .bind(crypto.randomUUID(), commentId, actorKey)
          .run();
        await env.GREEN_DB.prepare(
          `UPDATE ${commentsTable} SET likes_count = likes_count + 1 WHERE id = ?`
        )
          .bind(commentId)
          .run();
      }

      const row = await env.GREEN_DB.prepare(
        `SELECT likes_count as likesCount FROM ${commentsTable} WHERE id = ?`
      )
        .bind(commentId)
        .first<{ likesCount: number }>();
      likesCount = Number(row?.likesCount ?? 0);
    }

    return jsonResponse({ ok: true, liked, likesCount }, 200, request, env);
  }

  const commentDeleteMatch = path.match(/^\/api\/conservation\/comments\/([a-zA-Z0-9_-]{4,64})$/);
  if (commentDeleteMatch && method === 'DELETE') {
    const commentId = commentDeleteMatch[1];
    const actor = await resolveActorContext(
      request,
      env,
      sanitizeText(url.searchParams.get('actorKey') || request.headers.get('X-Actor-Key'), 96)
    );
    if (!actor) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    if (env.GREEN_DB) {
      const placeholders = sqlPlaceholders(actor.candidateActorKeys.length);
      if (commentId.startsWith('tcmt-')) {
        await env.GREEN_DB.prepare(
          `DELETE FROM community_post_comments WHERE id = ? AND author_actor_key IN (${placeholders})`
        )
          .bind(commentId, ...actor.candidateActorKeys)
          .run();
      } else {
        await env.GREEN_DB.prepare(
          `DELETE FROM conservation_comments WHERE id = ? AND author_actor_key IN (${placeholders})`
        )
          .bind(commentId, ...actor.candidateActorKeys)
          .run();
      }
    }

    return jsonResponse({ ok: true, id: commentId }, 200, request, env);
  }

  // 10. Real-Time Official Conservation & Disaster Feeds API (Allowlisted + KV cached 15m)
  if (path === '/api/feeds' && method === 'GET') {
    const forceRefresh = url.searchParams.get('refresh') === '1';

    if (!forceRefresh && env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(FEEDS_KV_KEY, 'json').catch(() => null);
      if (cached && typeof cached === 'object') {
        return jsonResponse(cached, 200, request, env, { 'X-VZ-Cache': 'HIT' });
      }
    }

    const aggregated = await aggregateOfficialFeeds();
    if (env.GREEN_KV) {
      await env.GREEN_KV.put(FEEDS_KV_KEY, JSON.stringify(aggregated), {
        expirationTtl: 900,
      }).catch(() => undefined);
    }

    return jsonResponse(aggregated, 200, request, env, { 'X-VZ-Cache': 'MISS' });
  }

  // 11. Cascading Indonesian Region Options API (KV cached 24h)
  if (path === '/api/carbon/regions' && method === 'GET') {
    const level = sanitizeText(url.searchParams.get('level'), 20) as
      | 'provinces'
      | 'regencies'
      | 'districts'
      | 'villages';
    const parent = sanitizeText(url.searchParams.get('parent'), 20);
    if (!['provinces', 'regencies', 'districts', 'villages'].includes(level)) {
      return jsonResponse({ error: 'Invalid region level' }, 400, request, env);
    }

    const kvKey = `vzg:reg:${level}:${parent || 'root'}`;
    if (env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(kvKey, 'json').catch(() => null);
      if (Array.isArray(cached) && cached.length > 0) {
        return jsonResponse({ regions: cached }, 200, request, env, { 'X-VZ-Cache': 'HIT' });
      }
    }

    const regions = await fetchIndonesiaRegions(level, parent || undefined);
    if (env.GREEN_KV && regions.length > 0) {
      await env.GREEN_KV.put(kvKey, JSON.stringify(regions), { expirationTtl: 86400 }).catch(
        () => undefined
      );
    }

    return jsonResponse({ regions }, 200, request, env);
  }

  // 12. Real-Time Carbon & Air Quality Monitor API (Open-Meteo + Grid Intensity + KV cached 15m)
  if (path === '/api/carbon/monitor' && method === 'GET') {
    const latParam = url.searchParams.get('lat');
    const lonParam = url.searchParams.get('lon');
    const forceRefresh = url.searchParams.get('refresh') === '1';

    let resolved: ResolvedLocation | null = null;
    if (latParam !== null && lonParam !== null && latParam !== '' && lonParam !== '') {
      const lat = Number(latParam);
      const lon = Number(lonParam);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return jsonResponse({ error: 'Invalid coordinates' }, 400, request, env);
      }
      resolved = await reverseGeocodeCoords(lat, lon);
    } else {
      const country = sanitizeText(url.searchParams.get('country'), 80) || 'Indonesia';
      const countryCode = sanitizeText(url.searchParams.get('countryCode'), 4);
      const province = sanitizeText(url.searchParams.get('province'), 80);
      const regency = sanitizeText(url.searchParams.get('regency'), 80);
      const district = sanitizeText(url.searchParams.get('district'), 80);
      const village = sanitizeText(url.searchParams.get('village'), 80);

      if (!province && !regency && !district && !village && country.toLowerCase() === 'indonesia') {
        resolved = {
          lat: -6.1754,
          lon: 106.8272,
          country: 'Indonesia',
          countryCode: 'ID',
          province: 'DKI Jakarta',
          regency: 'Jakarta Pusat',
          district: 'Gambir',
          village: '',
          displayLabel: 'Gambir, Jakarta Pusat, DKI Jakarta, Indonesia',
        };
      } else {
        resolved = await geocodeStructuredLocation({
          country,
          countryCode,
          province,
          regency,
          district,
          village,
        });
      }
    }

    if (!resolved) {
      return jsonResponse(
        { error: 'Lokasi tidak ditemukan. Coba pilih provinsi atau kabupaten/kota yang lebih umum.' },
        404,
        request,
        env
      );
    }

    const cacheKey = `vzg:cmon:${resolved.lat.toFixed(2)}:${resolved.lon.toFixed(2)}`;
    if (!forceRefresh && env.GREEN_KV) {
      const cached = await env.GREEN_KV.get(cacheKey, 'json').catch(() => null);
      if (cached && typeof cached === 'object') {
        return jsonResponse(
          { ...(cached as Record<string, unknown>), location: resolved },
          200,
          request,
          env,
          { 'X-VZ-Cache': 'HIT' }
        );
      }
    }

    const data = await fetchRealTimeCarbonMonitor(resolved);
    if (env.GREEN_KV) {
      await env.GREEN_KV.put(cacheKey, JSON.stringify(data), { expirationTtl: 900 }).catch(
        () => undefined
      );
    }

    return jsonResponse(data, 200, request, env, { 'X-VZ-Cache': 'MISS' });
  }

  // 13. Protected Admin / Team Moderation API (/api/admin/*)
  if (path.startsWith('/api/admin/')) {
    const auth = await verifyAdminRequest(request, env);
    if (!auth.ok) {
      return jsonResponse(
        {
          ok: false,
          error: auth.error,
          email: auth.email,
          configured: auth.configured,
        },
        auth.status,
        request,
        env
      );
    }

    if (path === '/api/admin/me' && method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          admin: auth.admin,
          webhookConfigured: Boolean(isSafeWebhookTarget(env.REPORT_WEBHOOK_URL)),
        },
        200,
        request,
        env
      );
    }

    if (path === '/api/admin/reports' && method === 'GET') {
      if (!env.GREEN_DB) {
        return jsonResponse({ reports: [], counts: { all: 0, received: 0, reviewing: 0, escalated: 0, resolved: 0 } }, 200, request, env);
      }

      const statusFilter = sanitizeText(url.searchParams.get('status'), 20);
      let rows: Record<string, unknown>[] = [];

      try {
        const res =
          statusFilter && ALLOWED_REPORT_STATUSES.has(statusFilter)
            ? await env.GREEN_DB.prepare(
                `SELECT id, reference_code as referenceCode, category, urgency,
                        location_text as locationText, target_url as targetUrl,
                        description, reporter_contact as reporterContact,
                        is_anonymous as isAnonymous, evidence_keys_json as evidenceKeysJson,
                        status, public_note as publicNote, is_public_digest as isPublicDigest,
                        created_at as createdAt, updated_at as updatedAt
                 FROM ecology_reports
                 WHERE status = ?
                 ORDER BY created_at DESC
                 LIMIT 100`
              )
                .bind(statusFilter)
                .all()
            : await env.GREEN_DB.prepare(
                `SELECT id, reference_code as referenceCode, category, urgency,
                        location_text as locationText, target_url as targetUrl,
                        description, reporter_contact as reporterContact,
                        is_anonymous as isAnonymous, evidence_keys_json as evidenceKeysJson,
                        status, public_note as publicNote, is_public_digest as isPublicDigest,
                        created_at as createdAt, updated_at as updatedAt
                 FROM ecology_reports
                 ORDER BY created_at DESC
                 LIMIT 100`
              ).all();
        rows = res.results;
      } catch {
        // Fallback when migration columns not yet added
        const res = await env.GREEN_DB.prepare(
          `SELECT id, reference_code as referenceCode, category, urgency,
                  location_text as locationText, target_url as targetUrl,
                  description, reporter_contact as reporterContact,
                  is_anonymous as isAnonymous, evidence_keys_json as evidenceKeysJson,
                  status, created_at as createdAt, updated_at as updatedAt
           FROM ecology_reports
           ORDER BY created_at DESC
           LIMIT 100`
        ).all();
        rows = res.results;
      }

      const reports = rows.map((row) => {
        let evidenceKeys: string[] = [];
        try {
          const parsed = JSON.parse(String(row.evidenceKeysJson || '[]'));
          if (Array.isArray(parsed)) {
            evidenceKeys = parsed.filter((k): k is string => typeof k === 'string' && EVIDENCE_KEY_REGEX.test(k));
          }
        } catch {
          evidenceKeys = [];
        }
        return {
          id: String(row.id),
          referenceCode: String(row.referenceCode),
          category: String(row.category),
          urgency: String(row.urgency),
          locationText: String(row.locationText),
          targetUrl: String(row.targetUrl || ''),
          description: String(row.description || ''),
          reporterContact: String(row.reporterContact || ''),
          isAnonymous: Number(row.isAnonymous || 0) === 1,
          evidenceKeys,
          status: String(row.status),
          publicNote: String(row.publicNote || ''),
          isPublicDigest: Number(row.isPublicDigest || 0) === 1,
          createdAt: String(row.createdAt),
          updatedAt: String(row.updatedAt),
        };
      });

      const counts = {
        all: reports.length,
        received: reports.filter((r) => r.status === 'received').length,
        reviewing: reports.filter((r) => r.status === 'reviewing').length,
        escalated: reports.filter((r) => r.status === 'escalated').length,
        resolved: reports.filter((r) => r.status === 'resolved').length,
      };

      return jsonResponse({ reports, counts }, 200, request, env);
    }

    const adminReportMatch = path.match(/^\/api\/admin\/reports\/([a-zA-Z0-9-]{6,64})$/);
    if (adminReportMatch && method === 'PATCH') {
      if (!env.GREEN_DB) {
        return jsonResponse({ error: 'Database not bound' }, 500, request, env);
      }
      const reportId = adminReportMatch[1];
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
      }

      const status = sanitizeText(body.status, 24);
      const publicNote = sanitizeText(body.publicNote, 500);
      const isPublicDigest = body.isPublicDigest === true ? 1 : 0;
      const notifyWebhook = body.notifyWebhook === true;

      if (!ALLOWED_REPORT_STATUSES.has(status)) {
        return jsonResponse({ error: 'Invalid status value' }, 400, request, env);
      }

      const updatedAt = new Date().toISOString();
      try {
        await env.GREEN_DB.prepare(
          `UPDATE ecology_reports
           SET status = ?, public_note = ?, is_public_digest = ?, updated_at = ?
           WHERE id = ?`
        )
          .bind(status, publicNote, isPublicDigest, updatedAt, reportId)
          .run();
      } catch {
        // Fallback if migration columns not yet added
        await env.GREEN_DB.prepare(
          `UPDATE ecology_reports
           SET status = ?, updated_at = ?
           WHERE id = ?`
        )
          .bind(status, updatedAt, reportId)
          .run();
      }

      if (notifyWebhook && env.REPORT_WEBHOOK_URL) {
        const refRow = await env.GREEN_DB.prepare(
          'SELECT reference_code as referenceCode, category, urgency, location_text as locationText FROM ecology_reports WHERE id = ?'
        )
          .bind(reportId)
          .first<Record<string, unknown>>();
        if (refRow) {
          ctx.waitUntil(
            dispatchReportWebhook(env, 'report.updated', {
              referenceCode: refRow.referenceCode,
              category: refRow.category,
              urgency: refRow.urgency,
              locationText: refRow.locationText,
              status,
              publicNote,
              updatedBy: auth.admin.email,
              updatedAt,
            })
          );
        }
      }

      return jsonResponse(
        { ok: true, id: reportId, status, publicNote, isPublicDigest: isPublicDigest === 1, updatedAt },
        200,
        request,
        env
      );
    }

    if (adminReportMatch && method === 'DELETE') {
      if (!env.GREEN_DB) {
        return jsonResponse({ error: 'Database not bound' }, 500, request, env);
      }
      const reportId = adminReportMatch[1];
      const existing = await env.GREEN_DB.prepare(
        'SELECT evidence_keys_json as evidenceKeysJson FROM ecology_reports WHERE id = ?'
      )
        .bind(reportId)
        .first<{ evidenceKeysJson?: string }>();

      await env.GREEN_DB.prepare('DELETE FROM ecology_reports WHERE id = ?')
        .bind(reportId)
        .run();
      await invalidateCaches(env, [SUMMARY_KV_KEY]);

      if (existing?.evidenceKeysJson && env.EVIDENCE_BUCKET?.delete) {
        try {
          const keys = JSON.parse(existing.evidenceKeysJson);
          if (Array.isArray(keys)) {
            for (const key of keys) {
              if (typeof key === 'string' && EVIDENCE_KEY_REGEX.test(key)) {
                ctx.waitUntil(env.EVIDENCE_BUCKET.delete(key).catch(() => undefined));
              }
            }
          }
        } catch {
          // Ignore malformed json
        }
      }

      return jsonResponse({ ok: true, id: reportId }, 200, request, env);
    }

    if (path === '/api/admin/content' && method === 'GET') {
      if (!env.GREEN_DB) {
        return jsonResponse(
          { articles: [], species: [], comments: [], communityPosts: [], chatMessages: [], mapPins: [] },
          200,
          request,
          env
        );
      }

      const [articlesRes, speciesRes, commentsRes, communityPostsRes, chatMsgsRes, mapPinsRes] =
        await Promise.all([
          env.GREEN_DB.prepare(
            `SELECT id, title, species_tag as speciesTag, category, author_name as authorName, created_at as createdAt
             FROM conservation_articles
             ORDER BY created_at DESC LIMIT 40`
          )
            .all()
            .catch(() => ({ results: [] })),
          env.GREEN_DB.prepare(
            `SELECT id, common_name as commonName, scientific_name as scientificName, status, region, author_name as authorName, created_at as createdAt
             FROM community_species
             ORDER BY created_at DESC LIMIT 40`
          )
            .all()
            .catch(() => ({ results: [] })),
          env.GREEN_DB.prepare(
            `SELECT id, target_type as targetType, target_id as targetId, author_type as authorType, author_name as authorName, body, likes_count as likesCount, created_at as createdAt
             FROM conservation_comments
             ORDER BY created_at DESC LIMIT 60`
          )
            .all()
            .catch(() => ({ results: [] })),
          env.GREEN_DB.prepare(
            `SELECT id, author_type as authorType, author_name as authorName, category, location_label as locationLabel, body, created_at as createdAt
             FROM community_posts
             ORDER BY created_at DESC LIMIT 40`
          )
            .all()
            .catch(() => ({ results: [] })),
          env.GREEN_DB.prepare(
            `SELECT id, room_id as roomId, author_type as authorType, author_name as authorName, body, created_at as createdAt
             FROM community_chat_messages
             ORDER BY created_at DESC LIMIT 50`
          )
            .all()
            .catch(() => ({ results: [] })),
          env.GREEN_DB.prepare(
            `SELECT id, title, category, province, author_type as authorType, author_name as authorName, created_at as createdAt
             FROM community_map_pins
             ORDER BY created_at DESC LIMIT 40`
          )
            .all()
            .catch(() => ({ results: [] })),
        ]);

      return jsonResponse(
        {
          articles: articlesRes.results,
          species: speciesRes.results,
          comments: commentsRes.results,
          communityPosts: communityPostsRes.results,
          chatMessages: chatMsgsRes.results,
          mapPins: mapPinsRes.results,
        },
        200,
        request,
        env
      );
    }

    const contentDelMatch = path.match(
      /^\/api\/admin\/content\/(article|species|comment|community_post|chat_message|map_pin)\/([a-zA-Z0-9_-]{3,80})$/
    );
    if (contentDelMatch && method === 'DELETE') {
      if (!env.GREEN_DB) {
        return jsonResponse({ error: 'Database not bound' }, 500, request, env);
      }
      const [, contentType, contentId] = contentDelMatch;
      if (contentType === 'article') {
        await env.GREEN_DB.prepare('DELETE FROM conservation_articles WHERE id = ?')
          .bind(contentId)
          .run();
        await invalidateCaches(env, [ARTICLES_KV_KEY]);
      } else if (contentType === 'species') {
        await env.GREEN_DB.prepare('DELETE FROM community_species WHERE id = ?')
          .bind(contentId)
          .run();
        await invalidateCaches(env, [COMMUNITY_SPECIES_KV_KEY]);
      } else if (contentType === 'community_post') {
        await env.GREEN_DB.prepare('DELETE FROM community_posts WHERE id = ?')
          .bind(contentId)
          .run();
      } else if (contentType === 'chat_message') {
        await env.GREEN_DB.prepare('DELETE FROM community_chat_messages WHERE id = ?')
          .bind(contentId)
          .run();
      } else if (contentType === 'map_pin') {
        await env.GREEN_DB.prepare('DELETE FROM community_map_pins WHERE id = ?')
          .bind(contentId)
          .run();
      } else {
        await env.GREEN_DB.prepare('DELETE FROM conservation_comments WHERE id = ? OR parent_id = ?')
          .bind(contentId, contentId)
          .run();
      }
      return jsonResponse({ ok: true, type: contentType, id: contentId }, 200, request, env);
    }

    if (path === '/api/admin/webhook/test' && method === 'POST') {
      const result = await dispatchReportWebhook(env, 'webhook.test', {
        testedBy: auth.admin.email,
        referenceCode: 'VZG-TEST-000001',
        category: 'system_check',
        urgency: 'standard',
        locationText: 'green.vz.gay/admin',
        status: 'received',
      });
      return jsonResponse(result, result.sent ? 200 : 400, request, env);
    }

    return jsonResponse({ error: 'Admin route not found' }, 404, request, env);
  }

  return jsonResponse({ error: 'API route not found' }, 404, request, env);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Strictly read-only internal RPC endpoint for Service Binding from vzdashboard (myaccount.vz.gay)
    if (url.pathname === '/internal/v1/user-summary') {
      return handleInternalUserSummary(request, env);
    }

    // Optional workers.dev direct-access guard when custom domain green.vz.gay is exclusively enforced
    if (
      env.ALLOW_WORKERS_DEV_DIRECT === 'false' &&
      url.hostname.endsWith('.workers.dev') &&
      request.headers.get('X-Proxy-Origin') !== 'vz-wildcard-proxy'
    ) {
      return new Response('Not Found', { status: 404 });
    }

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env, ctx);
    }

    return env.ASSETS.fetch(request);
  },
};
