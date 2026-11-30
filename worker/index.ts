import { aggregateOfficialFeeds } from './feeds';
import type { WorkerEnv, WorkerExecutionContext } from './types';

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
const ALLOWED_ARTICLE_CATEGORIES = new Set(['education', 'wildlife', 'flora', 'marine', 'climate', 'field_note']);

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
    headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Actor-Key';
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
  _ctx: WorkerExecutionContext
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
        },
      },
      200,
      request,
      env
    );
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

  // 2. Carbon Logs API: GET / POST / DELETE
  if (path === '/api/carbon' && method === 'GET') {
    const actorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }
    if (!env.GREEN_DB) {
      return jsonResponse({ logs: [], storage: 'client_fallback' }, 200, request, env);
    }

    const res = await env.GREEN_DB.prepare(
      `SELECT id, actor_key as actorKey, actor_type as actorType, display_name as displayName,
              log_date as logDate, transport_kg as transportKg, energy_kg as energyKg,
              food_kg as foodKg, waste_kg as wasteKg, total_kg as totalKg, note, created_at as createdAt
       FROM carbon_logs
       WHERE actor_key = ?
       ORDER BY log_date DESC, created_at DESC
       LIMIT 30`
    )
      .bind(actorKey)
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

    const actorKey = sanitizeText(body.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    const actorType = body.actorType === 'sso' ? 'sso' : 'guest';
    const displayName = sanitizeText(body.displayName, 64) || 'Guest';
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
    const actorKey = sanitizeText(
      url.searchParams.get('actorKey') || request.headers.get('X-Actor-Key'),
      96
    );
    if (!id || !ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid parameters' }, 400, request, env);
    }

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare('DELETE FROM carbon_logs WHERE id = ? AND actor_key = ?')
        .bind(id, actorKey)
        .run();
      await invalidateCaches(env, [SUMMARY_KV_KEY]);
    }

    return jsonResponse({ ok: true, id }, 200, request, env);
  }

  // 3. Conservation Pledges API: GET / POST
  if (path === '/api/conservation/pledges' && method === 'GET') {
    const actorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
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

      if (ACTOR_KEY_REGEX.test(actorKey)) {
        const mine = await env.GREEN_DB.prepare(
          'SELECT species_id as speciesId FROM conservation_pledges WHERE actor_key = ?'
        )
          .bind(actorKey)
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
    const actorKey = sanitizeText(body.actorKey, 96);
    const supporterName = sanitizeText(body.supporterName, 64) || 'Sahabat Alam';

    if (!/^[a-z0-9-]{2,48}$/.test(speciesId) || !ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid species or actor key' }, 400, request, env);
    }

    let alreadyPledged = false;
    if (env.GREEN_DB) {
      const existing = await env.GREEN_DB.prepare(
        'SELECT id FROM conservation_pledges WHERE species_id = ? AND actor_key = ?'
      )
        .bind(speciesId, actorKey)
        .first();

      if (existing) {
        alreadyPledged = true;
      } else {
        await env.GREEN_DB.prepare(
          'INSERT INTO conservation_pledges (id, species_id, actor_key, supporter_name) VALUES (?, ?, ?, ?)'
        )
          .bind(crypto.randomUUID(), speciesId, actorKey, supporterName)
          .run();
        await invalidateCaches(env, [PLEDGES_KV_KEY, SUMMARY_KV_KEY]);
      }
    }

    return jsonResponse({ ok: true, speciesId, alreadyPledged }, 201, request, env);
  }

  // 4. Community Green Actions API: GET / POST / JOIN
  if (path === '/api/actions' && method === 'GET') {
    const actorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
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

      if (ACTOR_KEY_REGEX.test(actorKey)) {
        const mine = await env.GREEN_DB.prepare(
          'SELECT action_id as actionId FROM action_participants WHERE actor_key = ?'
        )
          .bind(actorKey)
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

    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstile(turnstileToken, request, env);
    if (!verified) {
      return jsonResponse({ error: 'Turnstile verification failed' }, 403, request, env);
    }

    const title = sanitizeText(body.title, 120);
    const category = sanitizeText(body.category, 32);
    const region = sanitizeText(body.region, 90);
    const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.eventDate || ''))
      ? String(body.eventDate)
      : '';
    const organizer = sanitizeText(body.organizer, 80);
    const description = sanitizeText(body.description, 600);
    const targetVolunteers = Math.round(sanitizeNumber(body.targetVolunteers, 5, 5000));
    const actorKey = sanitizeText(body.actorKey, 96) || 'guest_community';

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

    const actorKey = sanitizeText(body.actorKey, 96);
    const participantName = sanitizeText(body.participantName, 64) || 'Relawan VZ Green';
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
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

      const existing = await env.GREEN_DB.prepare(
        'SELECT id FROM action_participants WHERE action_id = ? AND actor_key = ?'
      )
        .bind(actionId, actorKey)
        .first();

      if (existing) {
        alreadyJoined = true;
        currentVolunteers = Number(action.currentVolunteers);
      } else {
        await env.GREEN_DB.prepare(
          'INSERT INTO action_participants (id, action_id, actor_key, participant_name) VALUES (?, ?, ?, ?)'
        )
          .bind(crypto.randomUUID(), actionId, actorKey, participantName)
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
          createdAt,
        },
      },
      201,
      request,
      env
    );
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

    const row = await env.GREEN_DB.prepare(
      `SELECT reference_code as referenceCode, category, urgency, location_text as locationText,
              evidence_keys_json as evidenceKeysJson, status, created_at as createdAt, updated_at as updatedAt
       FROM ecology_reports
       WHERE reference_code = ?`
    )
      .bind(refCode)
      .first<{
        referenceCode: string;
        category: string;
        urgency: string;
        locationText: string;
        evidenceKeysJson: string;
        status: string;
        createdAt: string;
        updatedAt: string;
      }>();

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

    const actorKey = sanitizeText(body.actorKey, 96);
    const actorType = body.actorType === 'sso' ? 'sso' : 'guest';
    if (actorType !== 'sso' || !actorKey.startsWith('sso_') || !ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse(
        { error: 'Auth0 SSO sign-in (accounts.vz.gay) is required to publish articles' },
        403,
        request,
        env
      );
    }

    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstile(turnstileToken, request, env);
    if (!verified) {
      return jsonResponse({ error: 'Turnstile verification failed' }, 403, request, env);
    }

    const title = sanitizeText(body.title, 140);
    const speciesTag = sanitizeText(body.speciesTag, 80);
    const categoryRaw = sanitizeText(body.category, 32);
    const category = ALLOWED_ARTICLE_CATEGORIES.has(categoryRaw) ? categoryRaw : 'education';
    const summary = sanitizeText(body.summary, 320);
    const content = sanitizeText(body.content, 8000);
    const authorName = sanitizeText(body.authorName, 64) || 'VZ Member';
    const imageUrl = validateSafeMediaUrl(typeof body.imageUrl === 'string' ? body.imageUrl : '');
    const sourceUrl = validateSafeUrl(typeof body.sourceUrl === 'string' ? body.sourceUrl : '');
    const authorAvatar =
      validateSafeMediaUrl(typeof body.authorAvatar === 'string' ? body.authorAvatar : '') || '';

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

    const actorKey = sanitizeText(body.actorKey, 96);
    const actorType = body.actorType === 'sso' ? 'sso' : 'guest';
    if (actorType !== 'sso' || !actorKey.startsWith('sso_') || !ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse(
        { error: 'Auth0 SSO sign-in (accounts.vz.gay) is required to add species profiles' },
        403,
        request,
        env
      );
    }

    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstile(turnstileToken, request, env);
    if (!verified) {
      return jsonResponse({ error: 'Turnstile verification failed' }, 403, request, env);
    }

    const commonName = sanitizeText(body.commonName, 100);
    const scientificName = sanitizeText(body.scientificName, 100);
    const status = sanitizeText(body.status, 24);
    const region = sanitizeText(body.region, 140);
    const population = sanitizeText(body.population, 120) || 'Data komunitas terverifikasi';
    const summary = sanitizeText(body.summary, 420);
    const authorName = sanitizeText(body.authorName, 64) || 'VZ Member';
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
      (targetType !== 'species' && targetType !== 'article') ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(targetId)
    ) {
      return jsonResponse({ error: 'Invalid comment target' }, 400, request, env);
    }

    let comments: unknown[] = [];
    if (env.GREEN_DB) {
      try {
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
    const actorKey = sanitizeText(body.actorKey, 96);
    const actorType = body.actorType === 'sso' && actorKey.startsWith('sso_') ? 'sso' : 'guest';
    const authorName = sanitizeText(body.authorName, 64) || 'Guest';
    const authorAvatar =
      validateSafeMediaUrl(typeof body.authorAvatar === 'string' ? body.authorAvatar : '') || '';
    const commentBody = sanitizeText(body.body, 1500);

    if (
      (targetType !== 'species' && targetType !== 'article') ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(targetId) ||
      !ACTOR_KEY_REGEX.test(actorKey) ||
      commentBody.length < 2
    ) {
      return jsonResponse({ error: 'Invalid comment fields' }, 400, request, env);
    }

    let depth = 0;
    let rootId: string | null = null;
    let resolvedParentId: string | null = parentId;

    if (parentId && env.GREEN_DB) {
      const parent = await env.GREEN_DB.prepare(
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
      id: `cmt-${crypto.randomUUID().slice(0, 12)}`,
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

    if (env.GREEN_DB) {
      const existing = await env.GREEN_DB.prepare(
        'SELECT id FROM comment_likes WHERE comment_id = ? AND actor_key = ?'
      )
        .bind(commentId, actorKey)
        .first();

      if (existing) {
        liked = false;
        await env.GREEN_DB.prepare(
          'DELETE FROM comment_likes WHERE comment_id = ? AND actor_key = ?'
        )
          .bind(commentId, actorKey)
          .run();
        await env.GREEN_DB.prepare(
          'UPDATE conservation_comments SET likes_count = MAX(0, likes_count - 1) WHERE id = ?'
        )
          .bind(commentId)
          .run();
      } else {
        liked = true;
        await env.GREEN_DB.prepare(
          'INSERT INTO comment_likes (id, comment_id, actor_key) VALUES (?, ?, ?)'
        )
          .bind(crypto.randomUUID(), commentId, actorKey)
          .run();
        await env.GREEN_DB.prepare(
          'UPDATE conservation_comments SET likes_count = likes_count + 1 WHERE id = ?'
        )
          .bind(commentId)
          .run();
      }

      const row = await env.GREEN_DB.prepare(
        'SELECT likes_count as likesCount FROM conservation_comments WHERE id = ?'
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
    const actorKey = sanitizeText(
      url.searchParams.get('actorKey') || request.headers.get('X-Actor-Key'),
      96
    );
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        'DELETE FROM conservation_comments WHERE id = ? AND author_actor_key = ?'
      )
        .bind(commentId, actorKey)
        .run();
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

  return jsonResponse({ error: 'API route not found' }, 404, request, env);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);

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
