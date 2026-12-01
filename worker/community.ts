import type { WorkerEnv } from './types';

export interface CommunityHelpers {
  jsonResponse: (
    data: unknown,
    status: number,
    request: Request,
    env: WorkerEnv,
    extraHeaders?: Record<string, string>
  ) => Response;
  sanitizeText: (value: unknown, maxLen: number) => string;
  validateSafeMediaUrl: (raw: string) => string | null;
  verifyTurnstile: (token: string, request: Request, env: WorkerEnv) => Promise<boolean>;
}

export interface ResolvedCommunityAuthor {
  actorType: 'sso' | 'guest';
  actorKey: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  turnstileExempt: boolean;
}

const ACTOR_KEY_REGEX = /^[a-zA-Z0-9:_-]{4,96}$/;
const HANDLE_REGEX = /^[a-z0-9][a-z0-9._-]{2,28}[a-z0-9]$/;
const ALLOWED_POST_CATEGORIES = new Set([
  'field_moment',
  'wildlife',
  'zero_waste',
  'restoration',
  'low_carbon',
]);
const ALLOWED_ROOMS = new Set([
  'umum-hijau',
  'konservasi-satwa',
  'aksi-lapangan',
  'rendah-karbon',
]);
const ALLOWED_PIN_CATEGORIES = new Set([
  'reforestation',
  'marine',
  'wildlife',
  'zero_waste',
  'education',
]);
const CHALLENGE_POINTS: Record<string, number> = {
  'chl-zero-single-use': 30,
  'chl-ac-energy-trim': 25,
  'chl-local-biodiversity': 35,
  'chl-green-commute': 30,
};

function getCurrentIsoWeekKey(date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function sanitizeHttpsOnlyUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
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

type PassportVisibility = 'private' | 'unlisted' | 'public';
const ALLOWED_VISIBILITIES = new Set<PassportVisibility>(['private', 'unlisted', 'public']);

function normalizeVisibility(
  raw: unknown,
  fallback: PassportVisibility = 'private'
): PassportVisibility {
  if (typeof raw === 'string' && ALLOWED_VISIBILITIES.has(raw as PassportVisibility)) {
    return raw as PassportVisibility;
  }
  return fallback;
}

function generatePassportCode(): string {
  const digits = (crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000;
  return `VZG-ECO-${digits}`;
}

function generateShareToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  // 24 chars using 18 random bytes + 6 more for strong entropy
  const extra = crypto.getRandomValues(new Uint8Array(6));
  for (let i = 0; i < extra.length; i += 1) {
    out += alphabet[extra[i] % alphabet.length];
  }
  return out;
}

function safeTokenEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifySsoBearerProfile(
  request: Request,
  env: WorkerEnv
): Promise<{
  sub: string;
  actorKey: string;
  handle: string;
  displayName: string;
  avatarUrl: string;
} | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (token.length < 20 || token.length > 4096) return null;

  const auth0Domain = (env.AUTH0_DOMAIN || 'accounts.vz.gay')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const tokenHash = await sha256Hex(token);
  const cacheKey = `vzg:sso_user:${tokenHash.slice(0, 32)}`;

  type Auth0UserInfo = {
    sub?: string;
    nickname?: string;
    preferred_username?: string;
    name?: string;
    email?: string;
    picture?: string;
  };

  let profile: Auth0UserInfo | null = null;

  if (env.GREEN_KV) {
    const cached = await env.GREEN_KV.get(cacheKey, 'json').catch(() => null);
    if (cached && typeof cached === 'object') {
      profile = cached as Auth0UserInfo;
    }
  }

  if (!profile) {
    try {
      const res = await fetch(`https://${auth0Domain}/userinfo`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!res.ok) return null;
      profile = (await res.json()) as Auth0UserInfo;
      if (env.GREEN_KV && profile?.sub) {
        await env.GREEN_KV.put(cacheKey, JSON.stringify(profile), {
          expirationTtl: 300,
        }).catch(() => undefined);
      }
    } catch {
      return null;
    }
  }

  if (!profile?.sub || typeof profile.sub !== 'string') return null;
  const cleanSub = profile.sub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 88);
  const actorKey = `sso_${cleanSub}`;
  const rawHandle =
    profile.nickname ||
    profile.preferred_username ||
    (profile.email ? profile.email.split('@')[0] : '') ||
    profile.name ||
    'vz.member';
  const handle = normalizeHandle(rawHandle) || `vz.${cleanSub.slice(0, 8).toLowerCase()}`;
  const displayName =
    (typeof profile.name === 'string' && profile.name.trim().slice(0, 64)) || `@${handle}`;
  const avatarUrl = sanitizeHttpsOnlyUrl(profile.picture) || '';

  return {
    sub: profile.sub,
    actorKey,
    handle,
    displayName,
    avatarUrl,
  };
}

async function checkGuestRateLimit(request: Request, env: WorkerEnv, bucket: string): Promise<boolean> {
  if (!env.GREEN_KV) return true;
  const ip = request.headers.get('CF-Connecting-IP') || 'anon';
  const key = `vzg:rl:${bucket}:${ip}`;
  const countRaw = await env.GREEN_KV.get(key, 'text').catch(() => null);
  const count = Number(countRaw || 0);
  if (count >= 18) return false;
  await env.GREEN_KV.put(key, String(count + 1), { expirationTtl: 300 }).catch(() => undefined);
  return true;
}

/**
 * Resolves author identity and enforces Turnstile strictly for guests.
 * Auth0 SSO users verified server-side via Bearer token are exempt from Turnstile.
 */
export async function resolveCommunityAuthor(
  request: Request,
  body: Record<string, unknown>,
  env: WorkerEnv,
  helpers: CommunityHelpers,
  rateBucket: string
): Promise<{ ok: true; author: ResolvedCommunityAuthor } | { ok: false; status: number; error: string }> {
  const ssoProfile = await verifySsoBearerProfile(request, env);
  if (ssoProfile) {
    return {
      ok: true,
      author: {
        actorType: 'sso',
        actorKey: ssoProfile.actorKey,
        authorName: ssoProfile.displayName,
        authorHandle: ssoProfile.handle,
        authorAvatar: ssoProfile.avatarUrl,
        turnstileExempt: true,
      },
    };
  }

  // Non-SSO / Guest path: MUST pass Turnstile + KV rate limit
  const allowedRate = await checkGuestRateLimit(request, env, rateBucket);
  if (!allowedRate) {
    return {
      ok: false,
      status: 429,
      error: 'Terlalu banyak kiriman tamu dalam waktu singkat. Coba lagi beberapa menit lagi atau masuk via Auth0 SSO.',
    };
  }

  const turnstileToken = helpers.sanitizeText(body.turnstileToken, 2048);
  const verified = await helpers.verifyTurnstile(turnstileToken, request, env);
  if (!verified) {
    return {
      ok: false,
      status: 403,
      error: 'Pengguna tamu wajib menyelesaikan verifikasi Cloudflare Turnstile sebelum memposting.',
    };
  }

  const rawActorKey = helpers.sanitizeText(body.actorKey, 96);
  const actorKey =
    ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_')
      ? rawActorKey
      : `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  const rawName = helpers.sanitizeText(body.authorName, 40) || 'Pengguna Tamu';
  const rawHandle = normalizeHandle(helpers.sanitizeText(body.authorHandle, 32));

  return {
    ok: true,
    author: {
      actorType: 'guest',
      actorKey,
      authorName: rawName,
      authorHandle: rawHandle,
      authorAvatar: '',
      turnstileExempt: false,
    },
  };
}

async function awardEcoPoints(env: WorkerEnv, actorKey: string, delta: number): Promise<void> {
  if (!env.GREEN_DB || delta <= 0) return;
  await env.GREEN_DB.prepare(
    `UPDATE community_profiles
     SET eco_points = eco_points + ?, updated_at = ?
     WHERE actor_key = ?`
  )
    .bind(delta, new Date().toISOString(), actorKey)
    .run()
    .catch(() => undefined);
}

function parseProfileLinks(raw: unknown): { label: string; url: string }[] {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    const list: { label: string; url: string }[] = [];
    for (const item of parsed.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 48) : '';
      const url = sanitizeHttpsOnlyUrl(rec.url);
      if (label && url) {
        list.push({ label, url });
      }
    }
    return list;
  } catch {
    return [];
  }
}

export async function handleCommunityApiRequest(
  request: Request,
  url: URL,
  env: WorkerEnv,
  helpers: CommunityHelpers
): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const { jsonResponse, sanitizeText, validateSafeMediaUrl } = helpers;

  if (!path.startsWith('/api/community')) {
    return null;
  }

  // 1. Overview (Home Spotlight & Portal KPIs)
  if (path === '/api/community/overview' && method === 'GET') {
    if (!env.GREEN_DB) {
      return jsonResponse(
        {
          stats: { profilesCount: 0, postsCount: 0, pinsCount: 0, chatCount: 0, claimsThisWeek: 0 },
          weekKey: getCurrentIsoWeekKey(),
          recentPosts: [],
          topMembers: [],
        },
        200,
        request,
        env
      );
    }

    const weekKey = getCurrentIsoWeekKey();
    try {
      const [profilesCnt, postsCnt, pinsCnt, chatCnt, claimsCnt, recentPostsRes, topMembersRes] =
        await Promise.all([
          env.GREEN_DB.prepare(
            "SELECT COUNT(*) as c FROM community_profiles WHERE visibility = 'public'"
          ).first<{ c: number }>(),
          env.GREEN_DB.prepare('SELECT COUNT(*) as c FROM community_posts').first<{ c: number }>(),
          env.GREEN_DB.prepare('SELECT COUNT(*) as c FROM community_map_pins').first<{ c: number }>(),
          env.GREEN_DB.prepare('SELECT COUNT(*) as c FROM community_chat_messages').first<{ c: number }>(),
          env.GREEN_DB.prepare('SELECT COUNT(*) as c FROM community_challenge_claims WHERE week_key = ?')
            .bind(weekKey)
            .first<{ c: number }>(),
          env.GREEN_DB.prepare(
            `SELECT p.id, p.author_type as authorType, p.author_name as authorName,
                    CASE WHEN prof.visibility = 'public' THEN p.author_handle ELSE '' END as authorHandle,
                    p.category, p.location_label as locationLabel, p.body, p.image_url as imageUrl,
                    p.likes_count as likesCount, p.created_at as createdAt
             FROM community_posts p
             LEFT JOIN community_profiles prof ON prof.handle = p.author_handle
             ORDER BY p.created_at DESC
             LIMIT 3`
          ).all(),
          env.GREEN_DB.prepare(
            `SELECT handle, passport_code as passportCode, actor_type as actorType,
                    display_name as displayName, role_badge as roleBadge, region, eco_points as ecoPoints
             FROM community_profiles
             WHERE visibility = 'public'
             ORDER BY eco_points DESC, updated_at DESC
             LIMIT 4`
          ).all(),
        ]);

      return jsonResponse(
        {
          stats: {
            profilesCount: Number(profilesCnt?.c ?? 0),
            postsCount: Number(postsCnt?.c ?? 0),
            pinsCount: Number(pinsCnt?.c ?? 0),
            chatCount: Number(chatCnt?.c ?? 0),
            claimsThisWeek: Number(claimsCnt?.c ?? 0),
          },
          weekKey,
          recentPosts: recentPostsRes.results.map((r) => ({
            ...r,
            likesCount: Number(r.likesCount ?? 0),
          })),
          topMembers: topMembersRes.results.map((m) => ({
            ...m,
            ecoPoints: Number(m.ecoPoints ?? 0),
          })),
        },
        200,
        request,
        env
      );
    } catch {
      return jsonResponse(
        {
          stats: { profilesCount: 0, postsCount: 0, pinsCount: 0, chatCount: 0, claimsThisWeek: 0 },
          weekKey,
          recentPosts: [],
          topMembers: [],
          migrationPending: true,
        },
        200,
        request,
        env
      );
    }
  }

  // 2. Timeline Posts: GET / POST / LIKE / DELETE
  if (path === '/api/community/posts' && method === 'GET') {
    const actorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
    const category = sanitizeText(url.searchParams.get('category'), 32);

    if (!env.GREEN_DB) {
      return jsonResponse({ posts: [] }, 200, request, env);
    }

    try {
      const res =
        category && ALLOWED_POST_CATEGORIES.has(category)
          ? await env.GREEN_DB.prepare(
              `SELECT p.id, p.author_actor_key as authorActorKey, p.author_type as authorType,
                      p.author_name as authorName,
                      CASE WHEN prof.visibility = 'public' THEN p.author_handle ELSE '' END as authorHandle,
                      p.author_avatar as authorAvatar, p.category, p.location_label as locationLabel,
                      p.body, p.image_url as imageUrl, p.likes_count as likesCount, p.created_at as createdAt,
                      (SELECT COUNT(*) FROM community_post_comments c WHERE c.target_id = p.id) as commentsCount
               FROM community_posts p
               LEFT JOIN community_profiles prof ON prof.handle = p.author_handle
               WHERE p.category = ?
               ORDER BY p.created_at DESC
               LIMIT 40`
            )
              .bind(category)
              .all<Record<string, unknown>>()
          : await env.GREEN_DB.prepare(
              `SELECT p.id, p.author_actor_key as authorActorKey, p.author_type as authorType,
                      p.author_name as authorName,
                      CASE WHEN prof.visibility = 'public' THEN p.author_handle ELSE '' END as authorHandle,
                      p.author_avatar as authorAvatar, p.category, p.location_label as locationLabel,
                      p.body, p.image_url as imageUrl, p.likes_count as likesCount, p.created_at as createdAt,
                      (SELECT COUNT(*) FROM community_post_comments c WHERE c.target_id = p.id) as commentsCount
               FROM community_posts p
               LEFT JOIN community_profiles prof ON prof.handle = p.author_handle
               ORDER BY p.created_at DESC
               LIMIT 40`
            ).all<Record<string, unknown>>();

      const likedSet = new Set<string>();
      if (ACTOR_KEY_REGEX.test(actorKey) && res.results.length > 0) {
        const likesRes = await env.GREEN_DB.prepare(
          'SELECT post_id as postId FROM community_post_likes WHERE actor_key = ?'
        )
          .bind(actorKey)
          .all<{ postId: string }>();
        for (const r of likesRes.results) likedSet.add(r.postId);
      }

      const posts = res.results.map((r) => ({
        ...r,
        likesCount: Number(r.likesCount ?? 0),
        commentsCount: Number(r.commentsCount ?? 0),
        likedByMe: likedSet.has(String(r.id)),
      }));

      return jsonResponse({ posts }, 200, request, env);
    } catch {
      return jsonResponse({ posts: [] }, 200, request, env);
    }
  }

  if (path === '/api/community/posts' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const resolved = await resolveCommunityAuthor(request, body, env, helpers, 'posts');
    if (!resolved.ok) {
      return jsonResponse({ error: resolved.error }, resolved.status, request, env);
    }

    const postBody = sanitizeText(body.body, 1500);
    const categoryRaw = sanitizeText(body.category, 32);
    const category = ALLOWED_POST_CATEGORIES.has(categoryRaw) ? categoryRaw : 'field_moment';
    const locationLabel = sanitizeText(body.locationLabel, 100);
    const imageUrl = validateSafeMediaUrl(typeof body.imageUrl === 'string' ? body.imageUrl : '');

    if (postBody.length < 6 || imageUrl === null) {
      return jsonResponse(
        { error: 'Isi catatan lapangan minimal 6 karakter dengan URL media yang valid.' },
        400,
        request,
        env
      );
    }

    // Look up author's linked passport handle if present
    let linkedHandle = resolved.author.authorHandle;
    if (env.GREEN_DB) {
      const prof = await env.GREEN_DB.prepare(
        'SELECT handle FROM community_profiles WHERE actor_key = ?'
      )
        .bind(resolved.author.actorKey)
        .first<{ handle: string }>()
        .catch(() => null);
      if (prof?.handle) linkedHandle = prof.handle;
    }

    const post = {
      id: `post-${crypto.randomUUID().slice(0, 12)}`,
      authorActorKey: resolved.author.actorKey,
      authorType: resolved.author.actorType,
      authorName: resolved.author.authorName,
      authorHandle: linkedHandle,
      authorAvatar: resolved.author.authorAvatar,
      category,
      locationLabel,
      body: postBody,
      imageUrl,
      likesCount: 0,
      commentsCount: 0,
      likedByMe: false,
      createdAt: new Date().toISOString(),
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO community_posts
         (id, author_actor_key, author_type, author_name, author_handle, author_avatar, category, location_label, body, image_url, likes_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
        .bind(
          post.id,
          post.authorActorKey,
          post.authorType,
          post.authorName,
          post.authorHandle,
          post.authorAvatar,
          post.category,
          post.locationLabel,
          post.body,
          post.imageUrl,
          post.createdAt
        )
        .run();
      await awardEcoPoints(env, post.authorActorKey, 10);
    }

    return jsonResponse({ ok: true, post }, 201, request, env);
  }

  const postLikeMatch = path.match(/^\/api\/community\/posts\/([a-zA-Z0-9_-]{4,64})\/like$/);
  if (postLikeMatch && method === 'POST') {
    const postId = postLikeMatch[1];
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
        'SELECT id FROM community_post_likes WHERE post_id = ? AND actor_key = ?'
      )
        .bind(postId, actorKey)
        .first();
      if (existing) {
        liked = false;
        await env.GREEN_DB.prepare(
          'DELETE FROM community_post_likes WHERE post_id = ? AND actor_key = ?'
        )
          .bind(postId, actorKey)
          .run();
        await env.GREEN_DB.prepare(
          'UPDATE community_posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?'
        )
          .bind(postId)
          .run();
      } else {
        liked = true;
        await env.GREEN_DB.prepare(
          'INSERT INTO community_post_likes (id, post_id, actor_key) VALUES (?, ?, ?)'
        )
          .bind(crypto.randomUUID(), postId, actorKey)
          .run();
        await env.GREEN_DB.prepare(
          'UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = ?'
        )
          .bind(postId)
          .run();
      }
      const row = await env.GREEN_DB.prepare(
        'SELECT likes_count as likesCount FROM community_posts WHERE id = ?'
      )
        .bind(postId)
        .first<{ likesCount: number }>();
      likesCount = Number(row?.likesCount ?? 0);
    }
    return jsonResponse({ ok: true, liked, likesCount }, 200, request, env);
  }

  const postDelMatch = path.match(/^\/api\/community\/posts\/([a-zA-Z0-9_-]{4,64})$/);
  if (postDelMatch && method === 'DELETE') {
    const postId = postDelMatch[1];
    const ssoProfile = await verifySsoBearerProfile(request, env);
    const actorKey =
      ssoProfile?.actorKey ||
      sanitizeText(url.searchParams.get('actorKey') || request.headers.get('X-Actor-Key'), 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      return jsonResponse({ error: 'Invalid actor key' }, 400, request, env);
    }
    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        'DELETE FROM community_posts WHERE id = ? AND author_actor_key = ?'
      )
        .bind(postId, actorKey)
        .run();
    }
    return jsonResponse({ ok: true, id: postId }, 200, request, env);
  }

  // 3. Paspor Hijau & Link-in-Bio Profiles (3-tier visibility: private | unlisted | public)
  if (path === '/api/community/profiles' && method === 'GET') {
    const ssoProfile = await verifySsoBearerProfile(request, env);
    const rawActorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
    // Only allow verified SSO actorKey OR non-SSO guest actorKey to look up own private/unlisted profile
    const ownerActorKey =
      ssoProfile?.actorKey ||
      (ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_') ? rawActorKey : '');

    if (!env.GREEN_DB) {
      return jsonResponse({ profiles: [], myProfile: null }, 200, request, env);
    }
    try {
      const [publicRes, ownRow] = await Promise.all([
        env.GREEN_DB.prepare(
          `SELECT handle, passport_code as passportCode, actor_key as actorKey, actor_type as actorType,
                  display_name as displayName, avatar_url as avatarUrl, role_badge as roleBadge,
                  region, bio, links_json as linksJson, eco_points as ecoPoints,
                  visibility, created_at as createdAt, updated_at as updatedAt
           FROM community_profiles
           WHERE visibility = 'public'
           ORDER BY eco_points DESC, updated_at DESC
           LIMIT 60`
        ).all<Record<string, unknown>>(),
        ownerActorKey
          ? env.GREEN_DB.prepare(
              `SELECT handle, passport_code as passportCode, actor_key as actorKey, actor_type as actorType,
                      display_name as displayName, avatar_url as avatarUrl, role_badge as roleBadge,
                      region, bio, links_json as linksJson, eco_points as ecoPoints,
                      visibility, share_token as shareToken, created_at as createdAt, updated_at as updatedAt
               FROM community_profiles
               WHERE actor_key = ?`
            )
              .bind(ownerActorKey)
              .first<Record<string, unknown>>()
          : Promise.resolve(null),
      ]);

      const profiles = publicRes.results.map((r) => ({
        handle: String(r.handle),
        passportCode: String(r.passportCode),
        actorType: r.actorType === 'sso' ? 'sso' : 'guest',
        displayName: String(r.displayName),
        avatarUrl: String(r.avatarUrl || ''),
        roleBadge: String(r.roleBadge || 'Relawan Lapangan'),
        region: String(r.region || 'Indonesia'),
        bio: String(r.bio || ''),
        links: parseProfileLinks(r.linksJson),
        ecoPoints: Number(r.ecoPoints ?? 0),
        visibility: 'public' as const,
        createdAt: String(r.createdAt),
        updatedAt: String(r.updatedAt),
        isMe: Boolean(ownerActorKey && String(r.actorKey) === ownerActorKey),
      }));

      let myProfile: Record<string, unknown> | null = null;
      if (ownRow) {
        let ensuredToken = String(ownRow.shareToken || '');
        if (!ensuredToken) {
          ensuredToken = generateShareToken();
          await env.GREEN_DB.prepare(
            'UPDATE community_profiles SET share_token = ? WHERE actor_key = ?'
          )
            .bind(ensuredToken, ownerActorKey)
            .run()
            .catch(() => undefined);
        }
        myProfile = {
          handle: String(ownRow.handle),
          passportCode: String(ownRow.passportCode),
          actorType: ownRow.actorType === 'sso' ? 'sso' : 'guest',
          displayName: String(ownRow.displayName),
          avatarUrl: String(ownRow.avatarUrl || ''),
          roleBadge: String(ownRow.roleBadge || 'Relawan Lapangan'),
          region: String(ownRow.region || 'Indonesia'),
          bio: String(ownRow.bio || ''),
          links: parseProfileLinks(ownRow.linksJson),
          ecoPoints: Number(ownRow.ecoPoints ?? 0),
          visibility: normalizeVisibility(ownRow.visibility, 'private'),
          shareToken: ensuredToken,
          createdAt: String(ownRow.createdAt),
          updatedAt: String(ownRow.updatedAt),
          isMe: true,
        };
      }

      return jsonResponse({ profiles, myProfile }, 200, request, env);
    } catch {
      return jsonResponse({ profiles: [], myProfile: null }, 200, request, env);
    }
  }

  // Rotate Unlisted share token (owner-verified only)
  if (path === '/api/community/profiles/reset-token' && method === 'POST') {
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }
    const ssoProfile = await verifySsoBearerProfile(request, env);
    const rawActorKey = sanitizeText(body.actorKey, 96);
    const ownerActorKey =
      ssoProfile?.actorKey ||
      (ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_') ? rawActorKey : '');

    if (!ownerActorKey) {
      return jsonResponse({ error: 'Identitas pemilik paspor diperlukan untuk mereset tautan.' }, 401, request, env);
    }

    const nextToken = generateShareToken();
    const now = new Date().toISOString();

    if (env.GREEN_DB) {
      const existing = await env.GREEN_DB.prepare(
        'SELECT handle FROM community_profiles WHERE actor_key = ?'
      )
        .bind(ownerActorKey)
        .first<{ handle: string }>();
      if (!existing) {
        return jsonResponse({ error: 'Paspor Hijau Anda belum disimpan.' }, 404, request, env);
      }
      await env.GREEN_DB.prepare(
        'UPDATE community_profiles SET share_token = ?, updated_at = ? WHERE actor_key = ?'
      )
        .bind(nextToken, now, ownerActorKey)
        .run();
    }

    return jsonResponse({ ok: true, shareToken: nextToken, updatedAt: now }, 200, request, env);
  }

  const profileHandleMatch = path.match(/^\/api\/community\/profiles\/([a-zA-Z0-9._-]{3,32})$/);
  if (profileHandleMatch && method === 'GET') {
    const handle = normalizeHandle(profileHandleMatch[1]);
    const shareKey = sanitizeText(url.searchParams.get('k'), 64);
    const ssoProfile = await verifySsoBearerProfile(request, env);
    const rawActorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
    const callerActorKey =
      ssoProfile?.actorKey ||
      (ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_') ? rawActorKey : '');

    if (!env.GREEN_DB || !handle) {
      return jsonResponse({ error: 'Profile not found' }, 404, request, env);
    }
    try {
      const row = await env.GREEN_DB.prepare(
        `SELECT handle, passport_code as passportCode, actor_key as actorKey, actor_type as actorType,
                display_name as displayName, avatar_url as avatarUrl, role_badge as roleBadge,
                region, bio, links_json as linksJson, eco_points as ecoPoints,
                visibility, share_token as shareToken, created_at as createdAt, updated_at as updatedAt
         FROM community_profiles
         WHERE handle = ?`
      )
        .bind(handle)
        .first<Record<string, unknown>>();

      if (!row) {
        return jsonResponse({ error: 'Profil Paspor Hijau tidak ditemukan.' }, 404, request, env);
      }

      const visibility = normalizeVisibility(row.visibility, 'private');
      const storedToken = String(row.shareToken || '');
      const isOwner = Boolean(callerActorKey && String(row.actorKey) === callerActorKey);
      const hasValidUnlistedKey =
        visibility === 'unlisted' && Boolean(storedToken) && safeTokenEquals(shareKey, storedToken);

      if (visibility === 'private' && !isOwner) {
        return jsonResponse(
          {
            error: 'Paspor Hijau ini bersifat Privat (Hanya Pemilik).',
            locked: true,
            visibility: 'private',
          },
          403,
          request,
          env
        );
      }

      if (visibility === 'unlisted' && !isOwner && !hasValidUnlistedKey) {
        return jsonResponse(
          {
            error: 'Paspor Hijau ini bersifat Unlisted dan memerlukan tautan berbagi rahasia yang valid dari pemiliknya.',
            locked: true,
            visibility: 'unlisted',
          },
          403,
          request,
          env
        );
      }

      const [postsRes, pinsRes] = await Promise.all([
        env.GREEN_DB.prepare(
          `SELECT id, author_type as authorType, author_name as authorName, author_handle as authorHandle,
                  category, location_label as locationLabel, body, image_url as imageUrl,
                  likes_count as likesCount, created_at as createdAt
           FROM community_posts
           WHERE author_actor_key = ? OR author_handle = ?
           ORDER BY created_at DESC LIMIT 10`
        )
          .bind(String(row.actorKey), handle)
          .all<Record<string, unknown>>(),
        env.GREEN_DB.prepare(
          `SELECT id, title, category, province, lat, lng, summary, created_at as createdAt
           FROM community_map_pins
           WHERE author_actor_key = ? OR author_handle = ?
           ORDER BY created_at DESC LIMIT 10`
        )
          .bind(String(row.actorKey), handle)
          .all<Record<string, unknown>>(),
      ]);

      const accessMode = isOwner ? 'owner' : visibility === 'unlisted' ? 'unlisted' : 'public';

      return jsonResponse(
        {
          accessMode,
          profile: {
            handle: String(row.handle),
            passportCode: String(row.passportCode),
            actorType: row.actorType === 'sso' ? 'sso' : 'guest',
            displayName: String(row.displayName),
            avatarUrl: String(row.avatarUrl || ''),
            roleBadge: String(row.roleBadge || 'Relawan Lapangan'),
            region: String(row.region || 'Indonesia'),
            bio: String(row.bio || ''),
            links: parseProfileLinks(row.linksJson),
            ecoPoints: Number(row.ecoPoints ?? 0),
            visibility,
            ...(isOwner ? { shareToken: storedToken } : {}),
            createdAt: String(row.createdAt),
            updatedAt: String(row.updatedAt),
            isMe: isOwner,
          },
          posts: postsRes.results.map((p) => ({ ...p, likesCount: Number(p.likesCount ?? 0) })),
          pins: pinsRes.results,
        },
        200,
        request,
        env
      );
    } catch {
      return jsonResponse({ error: 'Profile lookup unavailable' }, 500, request, env);
    }
  }

  if (path === '/api/community/profiles' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const resolved = await resolveCommunityAuthor(request, body, env, helpers, 'profile');
    if (!resolved.ok) {
      return jsonResponse({ error: resolved.error }, resolved.status, request, env);
    }

    const desiredHandle = normalizeHandle(
      sanitizeText(body.handle, 32) || resolved.author.authorHandle || resolved.author.authorName
    );
    if (!HANDLE_REGEX.test(desiredHandle)) {
      return jsonResponse(
        {
          error:
            'Handle profil harus 4–30 karakter huruf kecil, angka, titik, atau garis bawah (contoh: penjaga.hutan).',
        },
        400,
        request,
        env
      );
    }

    const displayName = sanitizeText(body.displayName, 48) || resolved.author.authorName;
    const roleBadge = sanitizeText(body.roleBadge, 40) || 'Relawan Lapangan';
    const region = sanitizeText(body.region, 80) || 'Indonesia';
    const bio = sanitizeText(body.bio, 260);
    const links = parseProfileLinks(body.links);
    const requestedVisibility =
      typeof body.visibility === 'string' && ALLOWED_VISIBILITIES.has(body.visibility as PassportVisibility)
        ? (body.visibility as PassportVisibility)
        : null;
    const now = new Date().toISOString();

    if (!env.GREEN_DB) {
      const visibility = requestedVisibility || 'private';
      return jsonResponse(
        {
          ok: true,
          profile: {
            handle: desiredHandle,
            passportCode: generatePassportCode(),
            actorType: resolved.author.actorType,
            displayName,
            avatarUrl: resolved.author.authorAvatar,
            roleBadge,
            region,
            bio,
            links,
            ecoPoints: 25,
            visibility,
            shareToken: generateShareToken(),
            createdAt: now,
            updatedAt: now,
            isMe: true,
          },
        },
        200,
        request,
        env
      );
    }

    // Ensure handle is not owned by a different actor
    const ownerCheck = await env.GREEN_DB.prepare(
      'SELECT actor_key as actorKey FROM community_profiles WHERE handle = ?'
    )
      .bind(desiredHandle)
      .first<{ actorKey: string }>();
    if (ownerCheck && ownerCheck.actorKey !== resolved.author.actorKey) {
      return jsonResponse(
        { error: `Handle @${desiredHandle} sudah digunakan relawan lain. Pilih handle berbeda.` },
        409,
        request,
        env
      );
    }

    const existing = await env.GREEN_DB.prepare(
      `SELECT handle, passport_code as passportCode, eco_points as ecoPoints,
              visibility, share_token as shareToken, created_at as createdAt
       FROM community_profiles WHERE actor_key = ?`
    )
      .bind(resolved.author.actorKey)
      .first<{
        handle: string;
        passportCode: string;
        ecoPoints: number;
        visibility: string;
        shareToken: string;
        createdAt: string;
      }>();

    const passportCode = existing?.passportCode || generatePassportCode();
    const ecoPoints = existing ? Number(existing.ecoPoints ?? 25) : 25;
    const visibility =
      requestedVisibility ||
      (existing ? normalizeVisibility(existing.visibility, 'private') : 'private');
    const shareToken = existing?.shareToken || generateShareToken();
    const createdAt = existing?.createdAt || now;

    if (existing) {
      await env.GREEN_DB.prepare(
        `UPDATE community_profiles
         SET handle = ?, actor_type = ?, display_name = ?, avatar_url = ?, role_badge = ?,
             region = ?, bio = ?, links_json = ?, visibility = ?, share_token = ?, updated_at = ?
         WHERE actor_key = ?`
      )
        .bind(
          desiredHandle,
          resolved.author.actorType,
          displayName,
          resolved.author.authorAvatar,
          roleBadge,
          region,
          bio,
          JSON.stringify(links),
          visibility,
          shareToken,
          now,
          resolved.author.actorKey
        )
        .run();
    } else {
      await env.GREEN_DB.prepare(
        `INSERT INTO community_profiles
         (handle, passport_code, actor_key, actor_type, display_name, avatar_url, role_badge, region, bio, links_json, eco_points, visibility, share_token, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          desiredHandle,
          passportCode,
          resolved.author.actorKey,
          resolved.author.actorType,
          displayName,
          resolved.author.authorAvatar,
          roleBadge,
          region,
          bio,
          JSON.stringify(links),
          ecoPoints,
          visibility,
          shareToken,
          createdAt,
          now
        )
        .run();
    }

    return jsonResponse(
      {
        ok: true,
        profile: {
          handle: desiredHandle,
          passportCode,
          actorType: resolved.author.actorType,
          displayName,
          avatarUrl: resolved.author.authorAvatar,
          roleBadge,
          region,
          bio,
          links,
          ecoPoints,
          visibility,
          shareToken,
          createdAt,
          updatedAt: now,
          isMe: true,
        },
      },
      200,
      request,
      env
    );
  }

  // 4. Live Volunteer Chat Channels (Delta Sync)
  if (path === '/api/community/chat' && method === 'GET') {
    const roomRaw = sanitizeText(url.searchParams.get('room'), 32);
    const roomId = ALLOWED_ROOMS.has(roomRaw) ? roomRaw : 'umum-hijau';
    const since = sanitizeText(url.searchParams.get('since'), 48);

    if (!env.GREEN_DB) {
      return jsonResponse({ roomId, messages: [], serverTime: new Date().toISOString() }, 200, request, env);
    }

    try {
      const res = since
        ? await env.GREEN_DB.prepare(
            `SELECT m.id, m.room_id as roomId, m.author_actor_key as authorActorKey, m.author_type as authorType,
                    m.author_name as authorName,
                    CASE WHEN prof.visibility = 'public' THEN m.author_handle ELSE '' END as authorHandle,
                    m.author_avatar as authorAvatar,
                    m.body, m.reply_to_id as replyToId, m.reply_preview as replyPreview, m.created_at as createdAt
             FROM community_chat_messages m
             LEFT JOIN community_profiles prof ON prof.handle = m.author_handle
             WHERE m.room_id = ? AND m.created_at > ?
             ORDER BY m.created_at ASC
             LIMIT 80`
          )
            .bind(roomId, since)
            .all()
        : await env.GREEN_DB.prepare(
            `SELECT * FROM (
               SELECT m.id, m.room_id as roomId, m.author_actor_key as authorActorKey, m.author_type as authorType,
                      m.author_name as authorName,
                      CASE WHEN prof.visibility = 'public' THEN m.author_handle ELSE '' END as authorHandle,
                      m.author_avatar as authorAvatar,
                      m.body, m.reply_to_id as replyToId, m.reply_preview as replyPreview, m.created_at as createdAt
               FROM community_chat_messages m
               LEFT JOIN community_profiles prof ON prof.handle = m.author_handle
               WHERE m.room_id = ?
               ORDER BY m.created_at DESC
               LIMIT 60
             ) ORDER BY createdAt ASC`
          )
            .bind(roomId)
            .all();

      return jsonResponse(
        { roomId, messages: res.results, serverTime: new Date().toISOString() },
        200,
        request,
        env
      );
    } catch {
      return jsonResponse({ roomId, messages: [], serverTime: new Date().toISOString() }, 200, request, env);
    }
  }

  if (path === '/api/community/chat' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const resolved = await resolveCommunityAuthor(request, body, env, helpers, 'chat');
    if (!resolved.ok) {
      return jsonResponse({ error: resolved.error }, resolved.status, request, env);
    }

    const roomRaw = sanitizeText(body.roomId, 32);
    const roomId = ALLOWED_ROOMS.has(roomRaw) ? roomRaw : 'umum-hijau';
    const msgBody = sanitizeText(body.body, 600);
    const replyToId = sanitizeText(body.replyToId, 64) || null;
    const replyPreview = sanitizeText(body.replyPreview, 120);

    if (msgBody.length < 2) {
      return jsonResponse({ error: 'Pesan terlalu pendek.' }, 400, request, env);
    }

    const msg = {
      id: `chat-${crypto.randomUUID().slice(0, 12)}`,
      roomId,
      authorActorKey: resolved.author.actorKey,
      authorType: resolved.author.actorType,
      authorName: resolved.author.authorName,
      authorHandle: resolved.author.authorHandle,
      authorAvatar: resolved.author.authorAvatar,
      body: msgBody,
      replyToId,
      replyPreview,
      createdAt: new Date().toISOString(),
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO community_chat_messages
         (id, room_id, author_actor_key, author_type, author_name, author_handle, author_avatar, body, reply_to_id, reply_preview, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          msg.id,
          msg.roomId,
          msg.authorActorKey,
          msg.authorType,
          msg.authorName,
          msg.authorHandle,
          msg.authorAvatar,
          msg.body,
          msg.replyToId,
          msg.replyPreview,
          msg.createdAt
        )
        .run();
    }

    return jsonResponse({ ok: true, message: msg }, 201, request, env);
  }

  // 5. Archipelago Eco-Pin Map
  if (path === '/api/community/pins' && method === 'GET') {
    if (!env.GREEN_DB) {
      return jsonResponse({ pins: [] }, 200, request, env);
    }
    try {
      const res = await env.GREEN_DB.prepare(
        `SELECT p.id, p.title, p.category, p.province, p.lat, p.lng, p.summary,
                p.author_actor_key as authorActorKey, p.author_type as authorType,
                p.author_name as authorName,
                CASE WHEN prof.visibility = 'public' THEN p.author_handle ELSE '' END as authorHandle,
                p.created_at as createdAt
         FROM community_map_pins p
         LEFT JOIN community_profiles prof ON prof.handle = p.author_handle
         ORDER BY p.created_at DESC
         LIMIT 80`
      ).all<Record<string, unknown>>();
      const pins = res.results.map((r) => ({
        ...r,
        lat: Number(r.lat),
        lng: Number(r.lng),
      }));
      return jsonResponse({ pins }, 200, request, env);
    } catch {
      return jsonResponse({ pins: [] }, 200, request, env);
    }
  }

  if (path === '/api/community/pins' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const resolved = await resolveCommunityAuthor(request, body, env, helpers, 'pins');
    if (!resolved.ok) {
      return jsonResponse({ error: resolved.error }, resolved.status, request, env);
    }

    const title = sanitizeText(body.title, 100);
    const categoryRaw = sanitizeText(body.category, 32);
    const category = ALLOWED_PIN_CATEGORIES.has(categoryRaw) ? categoryRaw : 'reforestation';
    const province = sanitizeText(body.province, 80);
    const summary = sanitizeText(body.summary, 360);
    const lat = Number(body.lat);
    const lng = Number(body.lng);

    if (
      title.length < 4 ||
      province.length < 2 ||
      summary.length < 10 ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -12 ||
      lat > 7 ||
      lng < 94 ||
      lng > 142
    ) {
      return jsonResponse(
        { error: 'Lengkapi judul, provinsi, ringkasan, dan koordinat wilayah Indonesia yang valid.' },
        400,
        request,
        env
      );
    }

    const pin = {
      id: `pin-${crypto.randomUUID().slice(0, 10)}`,
      title,
      category,
      province,
      lat: Math.round(lat * 1000) / 1000,
      lng: Math.round(lng * 1000) / 1000,
      summary,
      authorActorKey: resolved.author.actorKey,
      authorType: resolved.author.actorType,
      authorName: resolved.author.authorName,
      authorHandle: resolved.author.authorHandle,
      createdAt: new Date().toISOString(),
    };

    if (env.GREEN_DB) {
      await env.GREEN_DB.prepare(
        `INSERT INTO community_map_pins
         (id, title, category, province, lat, lng, summary, author_actor_key, author_type, author_name, author_handle, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          pin.id,
          pin.title,
          pin.category,
          pin.province,
          pin.lat,
          pin.lng,
          pin.summary,
          pin.authorActorKey,
          pin.authorType,
          pin.authorName,
          pin.authorHandle,
          pin.createdAt
        )
        .run();
      await awardEcoPoints(env, pin.authorActorKey, 15);
    }

    return jsonResponse({ ok: true, pin }, 201, request, env);
  }

  // 6. Weekly Challenges & Community Leaderboard
  if (path === '/api/community/challenges' && method === 'GET') {
    const actorKey = sanitizeText(url.searchParams.get('actorKey'), 96);
    const weekKey = getCurrentIsoWeekKey();
    if (!env.GREEN_DB) {
      return jsonResponse(
        { weekKey, myClaimedIds: [], recentClaims: [], countsByChallenge: {}, leaderboard: [] },
        200,
        request,
        env
      );
    }

    try {
      const [claimsRes, countsRes, profilesRes] = await Promise.all([
        env.GREEN_DB.prepare(
          `SELECT id, challenge_id as challengeId, week_key as weekKey, actor_key as actorKey,
                  actor_type as actorType, author_name as authorName, author_handle as authorHandle,
                  note, points, created_at as createdAt
           FROM community_challenge_claims
           WHERE week_key = ?
           ORDER BY created_at DESC
           LIMIT 30`
        )
          .bind(weekKey)
          .all<Record<string, unknown>>(),
        env.GREEN_DB.prepare(
          `SELECT challenge_id as challengeId, COUNT(*) as cnt
           FROM community_challenge_claims
           WHERE week_key = ?
           GROUP BY challenge_id`
        )
          .bind(weekKey)
          .all<{ challengeId: string; cnt: number }>(),
        env.GREEN_DB.prepare(
          `SELECT handle, passport_code as passportCode, actor_type as actorType,
                  display_name as displayName, role_badge as roleBadge, region, eco_points as ecoPoints
           FROM community_profiles
           WHERE visibility = 'public'
           ORDER BY eco_points DESC, updated_at DESC
           LIMIT 15`
        ).all<Record<string, unknown>>(),
      ]);

      const countsByChallenge: Record<string, number> = {};
      for (const row of countsRes.results) {
        countsByChallenge[row.challengeId] = Number(row.cnt ?? 0);
      }
      const myClaimedIds = ACTOR_KEY_REGEX.test(actorKey)
        ? claimsRes.results
            .filter((c) => String(c.actorKey) === actorKey)
            .map((c) => String(c.challengeId))
        : [];

      const leaderboard = profilesRes.results.map((p, idx) => ({
        rank: idx + 1,
        handle: String(p.handle),
        passportCode: String(p.passportCode),
        actorType: p.actorType === 'sso' ? 'sso' : 'guest',
        displayName: String(p.displayName),
        roleBadge: String(p.roleBadge),
        region: String(p.region),
        ecoPoints: Number(p.ecoPoints ?? 0),
      }));

      return jsonResponse(
        {
          weekKey,
          myClaimedIds,
          countsByChallenge,
          recentClaims: claimsRes.results.map((c) => ({
            id: String(c.id),
            challengeId: String(c.challengeId),
            actorType: c.actorType === 'sso' ? 'sso' : 'guest',
            authorName: String(c.authorName),
            authorHandle: String(c.authorHandle || ''),
            note: String(c.note || ''),
            points: Number(c.points ?? 20),
            createdAt: String(c.createdAt),
          })),
          leaderboard,
        },
        200,
        request,
        env
      );
    } catch {
      return jsonResponse(
        { weekKey, myClaimedIds: [], recentClaims: [], countsByChallenge: {}, leaderboard: [] },
        200,
        request,
        env
      );
    }
  }

  if (path === '/api/community/challenges/claim' && method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400, request, env);
    }

    const resolved = await resolveCommunityAuthor(request, body, env, helpers, 'challenges');
    if (!resolved.ok) {
      return jsonResponse({ error: resolved.error }, resolved.status, request, env);
    }

    const challengeId = sanitizeText(body.challengeId, 48);
    const points = CHALLENGE_POINTS[challengeId];
    if (!points) {
      return jsonResponse({ error: 'Tantangan mingguan tidak dikenal.' }, 400, request, env);
    }

    const note = sanitizeText(body.note, 280);
    if (note.length < 6) {
      return jsonResponse(
        { error: 'Tuliskan catatan singkat minimal 6 karakter sebagai bukti check-in tantangan.' },
        400,
        request,
        env
      );
    }

    const weekKey = getCurrentIsoWeekKey();
    const claim = {
      id: `clm-${crypto.randomUUID().slice(0, 10)}`,
      challengeId,
      weekKey,
      actorKey: resolved.author.actorKey,
      actorType: resolved.author.actorType,
      authorName: resolved.author.authorName,
      authorHandle: resolved.author.authorHandle,
      note,
      points,
      createdAt: new Date().toISOString(),
    };

    if (env.GREEN_DB) {
      const exists = await env.GREEN_DB.prepare(
        'SELECT id FROM community_challenge_claims WHERE challenge_id = ? AND week_key = ? AND actor_key = ?'
      )
        .bind(challengeId, weekKey, claim.actorKey)
        .first();
      if (exists) {
        return jsonResponse(
          { error: 'Anda sudah menyelesaikan tantangan ini pada minggu berjalan.' },
          409,
          request,
          env
        );
      }

      await env.GREEN_DB.prepare(
        `INSERT INTO community_challenge_claims
         (id, challenge_id, week_key, actor_key, actor_type, author_name, author_handle, note, points, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          claim.id,
          claim.challengeId,
          claim.weekKey,
          claim.actorKey,
          claim.actorType,
          claim.authorName,
          claim.authorHandle,
          claim.note,
          claim.points,
          claim.createdAt
        )
        .run();
      await awardEcoPoints(env, claim.actorKey, points);
    }

    return jsonResponse({ ok: true, claim }, 201, request, env);
  }

  return jsonResponse({ error: 'Community route not found' }, 404, request, env);
}
