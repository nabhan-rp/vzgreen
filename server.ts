import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  fetchIndonesiaRegions,
  fetchRealTimeCarbonMonitor,
  geocodeStructuredLocation,
  reverseGeocodeCoords,
  type RealTimeCarbonMonitorPayload,
  type RegionOption,
  type ResolvedLocation,
} from './worker/carbonMonitor';
import {
  localCommunityChatMessages,
  localCommunityPins,
  localCommunityPosts,
  mountLocalCommunityRoutes,
  resolveLocalCommunityAuthor,
} from './serverCommunity';
import { aggregateOfficialFeeds, type OfficialFeedsResponse } from './worker/feeds';
import type { WorkerEnv } from './worker/types';
import {
  buildDualIdentityActorKeys,
  constantTimeEqual,
  handleAuthApiRequest,
  resolveSessionSecret,
} from './worker/vzAuth';

const DEV_EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

const PORT = Number(process.env.PORT || 3000);
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const EVIDENCE_KEY_REGEX = /^evidence\/\d{4}\/\d{2}\/[a-zA-Z0-9-]{8,64}\.(jpg|png|webp|avif|jxl)$/;
const ACTOR_KEY_REGEX = /^[a-zA-Z0-9:_-]{4,96}$/;
const REF_CODE_REGEX = /^VZG-\d{4}-[A-Z0-9]{6}$/;

const ALLOWED_ACTION_CATEGORIES = new Set(['reforestation', 'marine', 'zero_waste', 'wildlife']);
const ALLOWED_REPORT_CATEGORIES = new Set([
  'animal_cruelty',
  'illegal_wildlife_trade',
  'habitat_destruction',
  'pollution_waste',
  'vz_ecosystem_content',
]);
const ALLOWED_URGENCIES = new Set(['standard', 'high', 'critical']);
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

interface CarbonLogRow {
  id: string;
  actorKey: string;
  actorType: 'guest' | 'sso';
  displayName: string;
  logDate: string;
  transportKg: number;
  energyKg: number;
  foodKg: number;
  wasteKg: number;
  totalKg: number;
  note: string;
  createdAt: string;
}

interface GreenActionRow {
  id: string;
  titleId: string;
  titleEn: string;
  category: 'reforestation' | 'marine' | 'zero_waste' | 'wildlife';
  region: string;
  eventDate: string;
  organizer: string;
  targetVolunteers: number;
  currentVolunteers: number;
  descriptionId: string;
  descriptionEn: string;
  status: 'open' | 'ongoing' | 'completed';
  createdByActor?: string;
  createdAt: string;
}

interface ReportRow {
  id: string;
  referenceCode: string;
  category: string;
  urgency: string;
  locationText: string;
  targetUrl: string;
  description: string;
  reporterContact: string;
  isAnonymous: boolean;
  evidenceKeys: string[];
  status: 'received' | 'reviewing' | 'escalated' | 'resolved';
  publicNote: string;
  isPublicDigest: boolean;
  createdAt: string;
  updatedAt: string;
}

// Local dev store mirroring Cloudflare D1 + KV + R2 for seamless preview testing
const carbonLogs: CarbonLogRow[] = [];
const pledgeMap = new Map<string, Set<string>>([
  ['orangutan-kalimantan', new Set(['seed-1', 'seed-2', 'seed-3', 'seed-4'])],
  ['penyu-hijau', new Set(['seed-1', 'seed-2', 'seed-3'])],
  ['harimau-sumatera', new Set(['seed-1', 'seed-2'])],
  ['mangrove-nusantara', new Set(['seed-1', 'seed-2', 'seed-3', 'seed-4', 'seed-5'])],
]);

const greenActions: GreenActionRow[] = [
  {
    id: 'act-mangrove-demak',
    titleId: 'Penanaman 2.500 Bibit Mangrove Pesisir Utara Jawa',
    titleEn: 'Planting 2,500 Coastal Mangrove Saplings in North Java',
    category: 'marine',
    region: 'Demak & Semarang, Jawa Tengah',
    eventDate: '2026-12-14',
    organizer: 'Koalisi Pesisir Hijau · VZ Green',
    targetVolunteers: 120,
    currentVolunteers: 84,
    descriptionId:
      'Aksi penanaman Rhizophora untuk menahan abrasi pesisir, memulihkan ekosistem kepiting bakau, dan menyerap karbon biru bersama warga pesisir.',
    descriptionEn:
      'Community Rhizophora planting drive to halt coastal erosion, restore estuarine biodiversity, and sequester blue carbon alongside local fishermen.',
    status: 'open',
    createdAt: '2026-11-20T08:00:00.000Z',
  },
  {
    id: 'act-orangutan-corridor',
    titleId: 'Restorasi Koridor Pohon Pakan Orangutan Kalimantan',
    titleEn: 'Bornean Orangutan Native Food-Tree Corridor Restoration',
    category: 'reforestation',
    region: 'Ketapang, Kalimantan Barat',
    eventDate: '2026-12-21',
    organizer: 'Relawan Rimba Borneo · VZ Green',
    targetVolunteers: 80,
    currentVolunteers: 62,
    descriptionId:
      'Penanaman bibit pohon buah hutan lokal (durian hutan, ara, dan meranti) guna menyambung kembali jalur jelajah aman satwa arboreal.',
    descriptionEn:
      'Replanting native forest fruit trees (wild durian, figs, and dipterocarps) to reconnect fragmented canopy corridors for arboreal wildlife.',
    status: 'open',
    createdAt: '2026-11-21T08:00:00.000Z',
  },
  {
    id: 'act-urban-zerowaste',
    titleId: 'Audit Sampah Plastik & Lokakarya Kompos Warga Kota',
    titleEn: 'Urban Plastic Audit & Neighborhood Composting Workshop',
    category: 'zero_waste',
    region: 'Bandung & Jabodetabek (Hibrida)',
    eventDate: '2026-12-08',
    organizer: 'Lingkar Nol Sampah Nusantara',
    targetVolunteers: 150,
    currentVolunteers: 109,
    descriptionId:
      'Pemetaan jejak kemasan sekali pakai rumah tangga, praktik bank sampah terpilah, dan pelatihan komposter anaerob skala apartemen/rumah.',
    descriptionEn:
      'Household single-use packaging audit, neighborhood waste-bank onboarding, and compact composting practice for urban apartments and homes.',
    status: 'ongoing',
    createdAt: '2026-11-22T08:00:00.000Z',
  },
  {
    id: 'act-rescue-satwa',
    titleId: 'Patroli Edukasi Perlindungan Satwa & Bebas Kekejaman Hewan',
    titleEn: 'Animal Welfare Education & Anti-Cruelty Protection Patrol',
    category: 'wildlife',
    region: 'Yogyakarta & Daring Nasional',
    eventDate: '2026-12-19',
    organizer: 'Jaringan Sahabat Satwa · galbay',
    targetVolunteers: 100,
    currentVolunteers: 71,
    descriptionId:
      'Kampanye sterilisasi manusiawi, pelaporan perdagangan satwa dilindungi di ruang digital, dan edukasi perluasan piagam anti-kekerasan makhluk hidup.',
    descriptionEn:
      'Humane companion-animal welfare campaign, digital wildlife-trafficking watch, and public education on the expanded all-beings non-violence charter.',
    status: 'open',
    createdAt: '2026-11-23T08:00:00.000Z',
  },
];

const actionParticipants = new Map<string, Set<string>>();
const ecologyReports = new Map<string, ReportRow>([
  [
    'VZG-2026-DEMO01',
    {
      id: 'rep-seed-demo01',
      referenceCode: 'VZG-2026-DEMO01',
      category: 'illegal_wildlife_trade',
      urgency: 'high',
      locationText: 'Kalimantan Barat · Pasar Daring',
      targetUrl: '',
      description: 'Laporan contoh terverifikasi mengenai indikasi penjualan burung dilindungi secara daring.',
      reporterContact: '',
      isAnonymous: true,
      evidenceKeys: [],
      status: 'escalated',
      publicNote: 'Laporan telah diverifikasi tim ekologi VZ Green dan diteruskan ke saluran pengaduan BKSDA terkait.',
      isPublicDigest: true,
      createdAt: '2026-11-28T06:15:00.000Z',
      updatedAt: '2026-11-29T09:30:00.000Z',
    },
  ],
]);
const evidenceMemoryBucket = new Map<string, { data: Buffer; mime: string }>();
const regionCache = new Map<string, { expiresAt: number; data: RegionOption[] }>();
const monitorCache = new Map<string, { expiresAt: number; data: RealTimeCarbonMonitorPayload }>();

interface ConservationArticleRow {
  id: string;
  title: string;
  speciesTag: string;
  category: string;
  summary: string;
  content: string;
  imageUrl: string;
  sourceUrl: string;
  authorActorKey: string;
  authorName: string;
  authorAvatar: string;
  createdAt: string;
}

interface CommunitySpeciesRow {
  id: string;
  scientificName: string;
  commonName: string;
  status: 'CR' | 'EN' | 'VU' | 'KEY_HABITAT';
  region: string;
  population: string;
  summary: string;
  threats: string[];
  protectionSteps: string[];
  imageUrl: string;
  sourceUrl: string;
  authorActorKey: string;
  authorName: string;
  createdAt: string;
}

interface CommentRow {
  id: string;
  targetType: 'species' | 'article' | 'timeline';
  targetId: string;
  parentId: string | null;
  rootId: string | null;
  depth: number;
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorAvatar: string;
  body: string;
  likesCount: number;
  createdAt: string;
}

const conservationArticles: ConservationArticleRow[] = [
  {
    id: 'art-koridor-orangutan-2026',
    title: 'Mengapa Koridor Pohon Pakan Vital bagi Kelangsungan Orangutan Kalimantan',
    speciesTag: 'Orangutan Kalimantan',
    category: 'wildlife',
    summary:
      'Menyambung kembali fragmen hutan dengan pohon buah asli seperti durian hutan dan ara mencegah konflik satwa sekaligus mempercepat regenerasi kanopi.',
    content:
      'Fragmentasi hutan akibat pembukaan akses jalan dan kebakaran gambut memaksa satwa arboreal turun ke tanah, meningkatkan risiko konflik maupun perburuan liar. Melalui pemetaan koridor ekologis bersama desa penyangga, penanaman kembali pohon pakan lokal seperti ara (Ficus spp.), durian hutan, dan meranti terbukti membantu pergerakan aman satwa lintas blok hutan.\n\nSetiap warga dapat berkontribusi nyata dengan mendukung produk bebas deforestasi, memantau transparansi asal kertas/kemasan, serta melaporkan indikasi perdagangan satwa liar secara aman melalui kanal /report VZ Green.',
    imageUrl: '',
    sourceUrl: 'https://ksdae.kehutanan.go.id',
    authorActorKey: 'sso_vzgreen_editorial',
    authorName: 'Tim Ekologi VZ Green',
    authorAvatar: '',
    createdAt: '2026-11-26T09:00:00.000Z',
  },
];

const communitySpeciesList: CommunitySpeciesRow[] = [];
const conservationComments: CommentRow[] = [
  {
    id: 'cmt-seed-1',
    targetType: 'species',
    targetId: 'orangutan-kalimantan',
    parentId: null,
    rootId: null,
    depth: 0,
    authorActorKey: 'sso_vzgreen_editorial',
    authorName: 'Tim Ekologi VZ Green',
    authorType: 'sso',
    authorAvatar: '',
    body: 'Selamat datang di ruang diskusi konservasi! Bagikan pengalaman lapangan, referensi penelitian, atau ide aksi perlindungan habitat di sini.',
    likesCount: 4,
    createdAt: '2026-11-27T08:00:00.000Z',
  },
  {
    id: 'cmt-seed-2',
    targetType: 'species',
    targetId: 'orangutan-kalimantan',
    parentId: 'cmt-seed-1',
    rootId: 'cmt-seed-1',
    depth: 1,
    authorActorKey: 'guest_sahabat_rimba',
    authorName: 'Sahabat Rimba',
    authorType: 'guest',
    authorAvatar: '',
    body: 'Setuju sekali! Edukasi warga sekitar kawasan penyangga juga sangat penting agar tidak ada lagi kasus pemeliharaan satwa dilindungi.',
    likesCount: 2,
    createdAt: '2026-11-27T09:30:00.000Z',
  },
];
const commentLikesMap = new Map<string, Set<string>>();
let cachedFeeds: { expiresAt: number; payload: OfficialFeedsResponse } | null = null;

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
  bytes: Buffer
): { ext: 'jpg' | 'png' | 'webp' | 'avif' | 'jxl'; mime: string } | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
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
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const headerAscii = bytes.subarray(8, Math.min(bytes.length, 32)).toString('ascii');
    if (headerAscii.includes('avif') || headerAscii.includes('avis')) {
      return { ext: 'avif', mime: 'image/avif' };
    }
  }
  return null;
}

function generateReferenceCode(): string {
  const year = new Date().getUTCFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[rand[i] % alphabet.length];
  }
  return `VZG-${year}-${suffix}`;
}

async function verifyTurnstileLocal(token: string, remoteIp?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return token.trim().length >= 8;
  }
  if (!token || token.trim().length < 10) return false;

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token.trim());
  if (remoteIp) form.set('remoteip', remoteIp);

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

async function startServer() {
  const app = express();

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  const buildLocalWorkerEnv = (): WorkerEnv => ({
    ASSETS: { fetch: () => Promise.resolve(new Response('Not Found', { status: 404 })) },
    APP_DOMAIN: process.env.VITE_APP_DOMAIN || 'green.vz.gay',
    VZ_ACCOUNTS_ISSUER: process.env.VZ_ACCOUNTS_ISSUER || 'https://accounts.vz.gay',
    VZ_OIDC_AUDIENCE: process.env.VZ_OIDC_AUDIENCE || '',
    VITE_VZ_OIDC_CLIENT_ID: process.env.VITE_VZ_OIDC_CLIENT_ID || 'vzgreen',
    SESSION_SECRET: process.env.SESSION_SECRET || '',
    INTERNAL_RPC_SECRET: process.env.INTERNAL_RPC_SECRET || '',
    ALLOWED_ORIGINS:
      process.env.ALLOWED_ORIGINS || 'https://green.vz.gay,https://vz.gay,https://myaccount.vz.gay',
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    const localEnv = buildLocalWorkerEnv();
    res.json({
      ok: true,
      service: 'vz-green',
      runtime: 'local-workers-dev-bridge',
      bindings: {
        d1: true,
        kv: true,
        r2: true,
        turnstile: Boolean(process.env.TURNSTILE_SECRET_KEY),
        vzAccounts: true,
        vzAccountsServiceBinding: false,
        sessionCookieReady: Boolean(resolveSessionSecret(localEnv, DEV_EPHEMERAL_SESSION_SECRET)),
        internalRpc: Boolean(process.env.INTERNAL_RPC_SECRET),
      },
    });
  });

  // Akun VZ OIDC PKCE exchange, HttpOnly reload session restore & upstream revoke (/api/auth/*)
  app.all('/api/auth/*', async (req, res) => {
    try {
      const protocol = (req.header('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
      const host = req.header('x-forwarded-host') || req.header('host') || `127.0.0.1:${PORT}`;
      const fullUrl = `${protocol}://${host}${req.originalUrl}`;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }
      const method = req.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
      const webReq = new Request(fullUrl, {
        method,
        headers,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      });
      const authRes = await handleAuthApiRequest(
        webReq,
        buildLocalWorkerEnv(),
        {
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        },
        DEV_EPHEMERAL_SESSION_SECRET
      );
      if (!authRes) {
        res.status(404).json({ error: 'Auth route not found' });
        return;
      }
      res.status(authRes.status);
      authRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      res.send(await authRes.text());
    } catch {
      res.status(500).json({ error: 'Auth handler failed' });
    }
  });

  // Strictly read-only internal RPC endpoint for vzdashboard (myaccount.vz.gay)
  app.get('/internal/v1/user-summary', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');

    const expectedSecret = (process.env.INTERNAL_RPC_SECRET || '').trim();
    if (!expectedSecret) {
      res.status(503).json({ error: 'Internal RPC secret is not configured' });
      return;
    }

    const providedSecret = (req.header('X-VZ-Internal-Secret') || '').trim();
    if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const candidateKeys = buildDualIdentityActorKeys({
      vzSub: req.header('X-VZ-User-Sub'),
      legacyAuth0Sub: req.header('X-VZ-Legacy-Sub'),
      primaryEmail: req.header('X-VZ-User-Email'),
      vzMail: req.header('X-VZ-Mail'),
    });

    if (candidateKeys.length === 0) {
      res.status(400).json({ error: 'Missing user identity headers' });
      return;
    }

    const keySet = new Set(candidateKeys);
    const matchedActionIds = new Set<string>();
    const timestamps: string[] = [];

    for (const action of greenActions) {
      if (action.createdByActor && keySet.has(action.createdByActor)) {
        matchedActionIds.add(action.id);
        timestamps.push(action.createdAt);
      }
    }
    for (const [actionId, set] of actionParticipants.entries()) {
      for (const k of candidateKeys) {
        if (set.has(k)) {
          matchedActionIds.add(actionId);
          break;
        }
      }
    }

    let pledgesCount = 0;
    for (const actors of pledgeMap.values()) {
      if (candidateKeys.some((k) => actors.has(k))) {
        pledgesCount += 1;
      }
    }

    const userCarbonLogs = carbonLogs.filter((row) => keySet.has(row.actorKey));
    for (const row of userCarbonLogs) {
      timestamps.push(row.createdAt || `${row.logDate}T00:00:00.000Z`);
    }

    const actionsCount = matchedActionIds.size;
    const carbonCount = userCarbonLogs.length;
    const itemCount = actionsCount + pledgesCount + carbonCount;

    const validIso = timestamps
      .map((raw) => {
        const d = new Date(raw);
        return Number.isNaN(d.getTime()) ? null : d.toISOString();
      })
      .filter((v): v is string => Boolean(v))
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

    const headline =
      actionsCount > 0 && pledgesCount > 0
        ? `${actionsCount} aksi hijau & ${pledgesCount} ikrar konservasi`
        : actionsCount > 0 && carbonCount > 0
          ? `${actionsCount} aksi hijau & ${carbonCount} catatan karbon`
          : pledgesCount > 0 && carbonCount > 0
            ? `${pledgesCount} ikrar konservasi & ${carbonCount} catatan karbon`
            : carbonCount > 0
              ? `${carbonCount} catatan jejak karbon`
              : actionsCount > 0
                ? `${actionsCount} aksi hijau`
                : pledgesCount > 0
                  ? `${pledgesCount} ikrar konservasi`
                  : 'Belum ada aktivitas ekologi tercatat';

    res.json({
      serviceId: 'vzgreen',
      status: 'active',
      headline,
      itemCount,
      lastActivityAt: validIso[0] ?? null,
      highlights: [
        { label: 'Aksi hijau', value: String(actionsCount) },
        { label: 'Ikrar konservasi', value: String(pledgesCount) },
        { label: 'Catatan karbon', value: String(carbonCount) },
      ],
    });
  });

  // Summary metrics
  app.get('/api/summary', (_req, res) => {
    const totalVolunteers = greenActions.reduce((acc, item) => acc + item.currentVolunteers, 0);
    let totalPledges = 184;
    for (const set of pledgeMap.values()) {
      totalPledges += set.size;
    }
    const avgDailyCarbonKg =
      carbonLogs.length > 0
        ? Math.round(
            (carbonLogs.reduce((acc, row) => acc + row.totalKg, 0) / carbonLogs.length) * 10
          ) / 10
        : 5.8;

    res.json({
      carbonLogsCount: carbonLogs.length + 142,
      avgDailyCarbonKg,
      activeActionsCount: greenActions.filter((a) => a.status !== 'completed').length,
      totalVolunteers,
      totalPledges,
      reportsReceived: ecologyReports.size + 19,
    });
  });

  // Carbon logs
  app.get('/api/carbon', (req, res) => {
    const actorKey = sanitizeText(req.query.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
    }
    const logs = carbonLogs
      .filter((row) => row.actorKey === actorKey)
      .sort((a, b) => (b.logDate + b.createdAt).localeCompare(a.logDate + a.createdAt))
      .slice(0, 365);
    res.json({ logs });
  });

  app.post('/api/carbon', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const actorKey = sanitizeText(body.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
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

    const log: CarbonLogRow = {
      id: crypto.randomUUID(),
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
      createdAt: new Date().toISOString(),
    };
    carbonLogs.unshift(log);
    res.status(201).json({ ok: true, log });
  });

  app.delete('/api/carbon/:id', (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const actorKey = sanitizeText(
      req.query.actorKey || req.header('X-Actor-Key') || '',
      96
    );
    if (!id || !ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid parameters' });
      return;
    }
    const idx = carbonLogs.findIndex((row) => row.id === id && row.actorKey === actorKey);
    if (idx >= 0) {
      carbonLogs.splice(idx, 1);
    }
    res.json({ ok: true, id });
  });

  // Conservation pledges
  app.get('/api/conservation/pledges', (req, res) => {
    const actorKey = sanitizeText(req.query.actorKey, 96);
    const counts: Record<string, number> = {};
    const myPledges: string[] = [];

    for (const [speciesId, actors] of pledgeMap.entries()) {
      counts[speciesId] = actors.size;
      if (ACTOR_KEY_REGEX.test(actorKey) && actors.has(actorKey)) {
        myPledges.push(speciesId);
      }
    }

    res.json({ counts, myPledges });
  });

  app.post('/api/conservation/pledge', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const speciesId = sanitizeText(body.speciesId, 48);
    const actorKey = sanitizeText(body.actorKey, 96);
    if (!/^[a-z0-9-]{2,48}$/.test(speciesId) || !ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid species or actor key' });
      return;
    }
    let set = pledgeMap.get(speciesId);
    if (!set) {
      set = new Set<string>();
      pledgeMap.set(speciesId, set);
    }
    const alreadyPledged = set.has(actorKey);
    set.add(actorKey);
    res.status(201).json({ ok: true, speciesId, alreadyPledged });
  });

  // Community green actions
  app.get('/api/actions', (req, res) => {
    const actorKey = sanitizeText(req.query.actorKey, 96);
    const joinedIds: string[] = [];
    if (ACTOR_KEY_REGEX.test(actorKey)) {
      for (const [actionId, set] of actionParticipants.entries()) {
        if (set.has(actorKey)) joinedIds.push(actionId);
      }
    }
    res.json({ actions: greenActions, joinedIds });
  });

  app.post('/api/actions', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstileLocal(turnstileToken, req.ip);
    if (!verified) {
      res.status(403).json({ error: 'Turnstile verification failed' });
      return;
    }

    const title = sanitizeText(body.title, 120);
    const category = sanitizeText(body.category, 32) as GreenActionRow['category'];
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
      res.status(400).json({ error: 'Incomplete or invalid action fields' });
      return;
    }

    const newAction: GreenActionRow = {
      id: `act-${crypto.randomUUID().slice(0, 12)}`,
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
      createdByActor: actorKey,
      createdAt: new Date().toISOString(),
    };
    greenActions.unshift(newAction);

    if (ACTOR_KEY_REGEX.test(actorKey)) {
      const set = actionParticipants.get(newAction.id) ?? new Set<string>();
      set.add(actorKey);
      actionParticipants.set(newAction.id, set);
    }

    res.status(201).json({ ok: true, action: newAction });
  });

  app.post('/api/actions/:id/join', (req, res) => {
    const actionId = sanitizeText(req.params.id, 64);
    const body = req.body as Record<string, unknown>;
    const actorKey = sanitizeText(body.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
    }

    const action = greenActions.find((item) => item.id === actionId);
    if (!action) {
      res.status(404).json({ error: 'Action not found' });
      return;
    }

    const set = actionParticipants.get(actionId) ?? new Set<string>();
    const alreadyJoined = set.has(actorKey);
    if (!alreadyJoined) {
      set.add(actorKey);
      actionParticipants.set(actionId, set);
      action.currentVolunteers += 1;
    }

    res.json({
      ok: true,
      actionId,
      alreadyJoined,
      currentVolunteers: action.currentVolunteers,
    });
  });

  // Evidence photo upload (raw binary image matching Worker /api/evidence/upload)
  app.post(
    '/api/evidence/upload',
    express.raw({
      type: [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/avif',
        'image/jxl',
        'application/octet-stream',
      ],
      limit: '5mb',
    }),
    (req, res) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.byteLength === 0 || buf.byteLength > MAX_EVIDENCE_BYTES) {
        res.status(400).json({ error: 'Invalid or oversized image file (max 5 MB)' });
        return;
      }

      const detected = detectImageType(buf);
      if (!detected) {
        res.status(400).json({ error: 'Only valid JPEG, PNG, WebP, AVIF, or JPEG XL images are permitted' });
        return;
      }

      const now = new Date();
      const yyyy = String(now.getUTCFullYear());
      const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
      const key = `evidence/${yyyy}/${mm}/${crypto.randomUUID()}.${detected.ext}`;

      evidenceMemoryBucket.set(key, { data: buf, mime: detected.mime });
      res.status(201).json({
        ok: true,
        key,
        url: `/api/evidence/${key}`,
        mime: detected.mime,
        size: buf.byteLength,
      });
    }
  );

  app.get(/^\/api\/evidence\/(.+)$/, (req, res) => {
    const key = req.params[0] || '';
    if (!EVIDENCE_KEY_REGEX.test(key)) {
      res.status(400).json({ error: 'Invalid evidence key' });
      return;
    }
    const item = evidenceMemoryBucket.get(key);
    if (!item) {
      res.status(404).json({ error: 'Evidence not found' });
      return;
    }
    res.setHeader('Content-Type', item.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(item.data);
  });

  // Ecology & animal welfare reports
  app.post('/api/reports', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstileLocal(turnstileToken, req.ip);
    if (!verified) {
      res.status(403).json({ error: 'Turnstile verification failed' });
      return;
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
      res.status(400).json({ error: 'Please complete all required report fields' });
      return;
    }

    const rawEvidence = Array.isArray(body.evidenceKeys) ? body.evidenceKeys : [];
    const evidenceKeys = rawEvidence
      .filter((k): k is string => typeof k === 'string' && EVIDENCE_KEY_REGEX.test(k))
      .slice(0, 3);

    const referenceCode = generateReferenceCode();
    const now = new Date().toISOString();
    const report: ReportRow = {
      id: crypto.randomUUID(),
      referenceCode,
      category,
      urgency,
      locationText,
      targetUrl: validatedUrl,
      description,
      reporterContact,
      isAnonymous,
      evidenceKeys,
      status: 'received',
      publicNote: '',
      isPublicDigest: false,
      createdAt: now,
      updatedAt: now,
    };

    ecologyReports.set(referenceCode, report);

    res.status(201).json({
      ok: true,
      report: {
        referenceCode,
        category,
        urgency,
        locationText,
        evidenceCount: evidenceKeys.length,
        status: report.status,
        publicNote: report.publicNote,
        createdAt: report.createdAt,
      },
    });
  });

  app.get('/api/reports/public', (_req, res) => {
    const publicList = Array.from(ecologyReports.values())
      .filter((r) => r.isPublicDigest)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, 20)
      .map((r) => ({
        referenceCode: r.referenceCode,
        category: r.category,
        urgency: r.urgency,
        locationText: r.locationText,
        evidenceCount: r.evidenceKeys.length,
        status: r.status,
        publicNote: r.publicNote,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));
    res.json({ reports: publicList });
  });

  app.get('/api/reports/:ref', (req, res) => {
    const refCode = sanitizeText(req.params.ref, 32).toUpperCase();
    if (!REF_CODE_REGEX.test(refCode)) {
      res.status(400).json({ error: 'Invalid reference format (expected VZG-YYYY-XXXXXX)' });
      return;
    }
    const report = ecologyReports.get(refCode);
    if (!report) {
      res.status(404).json({ error: 'Report reference not found' });
      return;
    }
    res.json({
      ok: true,
      report: {
        referenceCode: report.referenceCode,
        category: report.category,
        urgency: report.urgency,
        locationText: report.locationText,
        evidenceCount: report.evidenceKeys.length,
        status: report.status,
        publicNote: report.publicNote,
        createdAt: report.createdAt,
        updatedAt: report.updatedAt,
      },
    });
  });

  // SSO Conservation Articles
  app.get('/api/conservation/articles', (_req, res) => {
    res.json({ articles: conservationArticles });
  });

  app.post('/api/conservation/articles', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const actorKey = sanitizeText(body.actorKey, 96);
    const actorType = body.actorType === 'sso' ? 'sso' : 'guest';
    if (actorType !== 'sso' || !actorKey.startsWith('sso_') || !ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(403).json({ error: 'Masuk dengan Akun VZ diperlukan untuk menerbitkan artikel konservasi.' });
      return;
    }

    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstileLocal(turnstileToken, req.ip);
    if (!verified) {
      res.status(403).json({ error: 'Turnstile verification failed' });
      return;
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
      res.status(400).json({ error: 'Please complete all required article fields with valid URLs' });
      return;
    }

    const article: ConservationArticleRow = {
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
    conservationArticles.unshift(article);
    res.status(201).json({ ok: true, article });
  });

  // SSO Community Species Profiles
  app.get('/api/conservation/species', (_req, res) => {
    res.json({ species: communitySpeciesList });
  });

  app.post('/api/conservation/species', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const actorKey = sanitizeText(body.actorKey, 96);
    const actorType = body.actorType === 'sso' ? 'sso' : 'guest';
    if (actorType !== 'sso' || !actorKey.startsWith('sso_') || !ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(403).json({ error: 'Masuk dengan Akun VZ diperlukan untuk menambahkan profil spesies.' });
      return;
    }

    const turnstileToken = sanitizeText(body.turnstileToken, 2048);
    const verified = await verifyTurnstileLocal(turnstileToken, req.ip);
    if (!verified) {
      res.status(403).json({ error: 'Turnstile verification failed' });
      return;
    }

    const commonName = sanitizeText(body.commonName, 100);
    const scientificName = sanitizeText(body.scientificName, 100);
    const status = sanitizeText(body.status, 24) as CommunitySpeciesRow['status'];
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
      res.status(400).json({ error: 'Please complete all required species fields' });
      return;
    }

    const slugBase = commonName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 26);

    const record: CommunitySpeciesRow = {
      id: `sp-${slugBase || 'entry'}-${crypto.randomUUID().slice(0, 6)}`,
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
      createdAt: new Date().toISOString(),
    };
    communitySpeciesList.unshift(record);
    res.status(201).json({ ok: true, species: record });
  });

  // Nested / Threaded Comments
  app.get('/api/conservation/comments', (req, res) => {
    const targetType = sanitizeText(req.query.targetType, 16);
    const targetId = sanitizeText(req.query.targetId, 64);
    const actorKey = sanitizeText(req.query.actorKey, 96);

    if (
      (targetType !== 'species' && targetType !== 'article' && targetType !== 'timeline') ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(targetId)
    ) {
      res.status(400).json({ error: 'Invalid comment target' });
      return;
    }

    const comments = conservationComments
      .filter((c) => c.targetType === targetType && c.targetId === targetId)
      .map((c) => ({
        ...c,
        likedByMe: ACTOR_KEY_REGEX.test(actorKey)
          ? Boolean(commentLikesMap.get(c.id)?.has(actorKey))
          : false,
      }));
    res.json({ comments });
  });

  app.post('/api/conservation/comments', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const targetType = sanitizeText(body.targetType, 16) as 'species' | 'article' | 'timeline';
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
      res.status(400).json({ error: 'Invalid comment fields' });
      return;
    }

    if (targetType === 'timeline') {
      const resolved = await resolveLocalCommunityAuthor(req, body, {
        sanitizeText,
        validateSafeMediaUrl,
        verifyTurnstileLocal,
        countPostComments: (pid) =>
          conservationComments.filter((c) => c.targetType === 'timeline' && c.targetId === pid)
            .length,
      });
      if (!resolved.ok) {
        res.status(resolved.status).json({ error: resolved.error });
        return;
      }
      actorKey = resolved.author.actorKey;
      actorType = resolved.author.actorType;
      authorName =
        resolved.author.actorType === 'sso'
          ? `@${resolved.author.authorHandle}`
          : resolved.author.authorName;
      authorAvatar = resolved.author.authorAvatar;
    } else if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
    }

    let depth = 0;
    let rootId: string | null = null;
    let resolvedParentId: string | null = parentId;
    if (parentId) {
      const parent = conservationComments.find(
        (c) => c.id === parentId && c.targetType === targetType && c.targetId === targetId
      );
      if (parent) {
        depth = Math.min(3, parent.depth + 1);
        rootId = parent.rootId || parent.id;
      } else {
        resolvedParentId = null;
      }
    }

    const comment: CommentRow = {
      id:
        targetType === 'timeline'
          ? `tcmt-${crypto.randomUUID().slice(0, 12)}`
          : `cmt-${crypto.randomUUID().slice(0, 12)}`,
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
      createdAt: new Date().toISOString(),
    };
    conservationComments.push(comment);
    res.status(201).json({ ok: true, comment: { ...comment, likedByMe: false } });
  });

  app.post('/api/conservation/comments/:id/like', (req, res) => {
    const commentId = sanitizeText(req.params.id, 64);
    const body = req.body as Record<string, unknown>;
    const actorKey = sanitizeText(body.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
    }
    const comment = conservationComments.find((c) => c.id === commentId);
    if (!comment) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    const set = commentLikesMap.get(commentId) ?? new Set<string>();
    let liked = true;
    if (set.has(actorKey)) {
      set.delete(actorKey);
      liked = false;
      comment.likesCount = Math.max(0, comment.likesCount - 1);
    } else {
      set.add(actorKey);
      liked = true;
      comment.likesCount += 1;
    }
    commentLikesMap.set(commentId, set);
    res.json({ ok: true, liked, likesCount: comment.likesCount });
  });

  app.delete('/api/conservation/comments/:id', (req, res) => {
    const commentId = sanitizeText(req.params.id, 64);
    const actorKey = sanitizeText(
      req.query.actorKey || req.header('X-Actor-Key') || '',
      96
    );
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
    }
    const idx = conservationComments.findIndex(
      (c) => c.id === commentId && c.authorActorKey === actorKey
    );
    if (idx >= 0) {
      conservationComments.splice(idx, 1);
    }
    res.json({ ok: true, id: commentId });
  });

  // Real-time Official Conservation & Disaster Feeds
  app.get('/api/feeds', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    if (!forceRefresh && cachedFeeds && Date.now() < cachedFeeds.expiresAt) {
      res.setHeader('X-VZ-Cache', 'HIT');
      res.json(cachedFeeds.payload);
      return;
    }
    const payload = await aggregateOfficialFeeds();
    cachedFeeds = {
      expiresAt: Date.now() + 10 * 60 * 1000,
      payload,
    };
    res.setHeader('X-VZ-Cache', 'MISS');
    res.json(payload);
  });

  // Cascading Indonesian Regions API
  app.get('/api/carbon/regions', async (req, res) => {
    const level = sanitizeText(req.query.level, 20) as
      | 'provinces'
      | 'regencies'
      | 'districts'
      | 'villages';
    const parent = sanitizeText(req.query.parent, 20);
    if (!['provinces', 'regencies', 'districts', 'villages'].includes(level)) {
      res.status(400).json({ error: 'Invalid region level' });
      return;
    }
    const key = `${level}:${parent || 'root'}`;
    const hit = regionCache.get(key);
    if (hit && Date.now() < hit.expiresAt) {
      res.json({ regions: hit.data });
      return;
    }
    const regions = await fetchIndonesiaRegions(level, parent || undefined);
    if (regions.length > 0) {
      regionCache.set(key, { expiresAt: Date.now() + 24 * 60 * 60 * 1000, data: regions });
    }
    res.json({ regions });
  });

  // Real-Time Carbon & Air Quality Monitor API
  app.get('/api/carbon/monitor', async (req, res) => {
    const latParam = typeof req.query.lat === 'string' ? req.query.lat : '';
    const lonParam = typeof req.query.lon === 'string' ? req.query.lon : '';
    const forceRefresh = req.query.refresh === '1';

    let resolved: ResolvedLocation | null = null;
    if (latParam && lonParam) {
      const lat = Number(latParam);
      const lon = Number(lonParam);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        res.status(400).json({ error: 'Invalid coordinates' });
        return;
      }
      resolved = await reverseGeocodeCoords(lat, lon);
    } else {
      const country = sanitizeText(req.query.country, 80) || 'Indonesia';
      const countryCode = sanitizeText(req.query.countryCode, 4);
      const province = sanitizeText(req.query.province, 80);
      const regency = sanitizeText(req.query.regency, 80);
      const district = sanitizeText(req.query.district, 80);
      const village = sanitizeText(req.query.village, 80);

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
      res.status(404).json({ error: 'Lokasi tidak ditemukan.' });
      return;
    }

    const cacheKey = `${resolved.lat.toFixed(2)}:${resolved.lon.toFixed(2)}`;
    const hit = monitorCache.get(cacheKey);
    if (!forceRefresh && hit && Date.now() < hit.expiresAt) {
      res.json({ ...hit.data, location: resolved });
      return;
    }

    const data = await fetchRealTimeCarbonMonitor(resolved);
    monitorCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data });
    res.json(data);
  });

  // Protected Admin Moderation API (mirrors Cloudflare Worker Akun VZ + ADMIN_EMAILS)
  async function verifyAdminLocal(
    req: express.Request
  ): Promise<
    | { ok: true; admin: { email: string; name: string }; localPreviewMode: boolean }
    | { ok: false; status: 401 | 403; error: string; email?: string; configured?: boolean }
  > {
    const rawAllow = (process.env.ADMIN_EMAILS || '').trim();
    const allowlist = new Set(
      rawAllow
        .split(/[,;\n\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.includes('@'))
    );
    const authHeader = req.header('Authorization') || '';

    // If ADMIN_EMAILS is unset in local dev preview only, allow explicit preview inspection
    if (allowlist.size === 0 && process.env.NODE_ENV !== 'production') {
      if (req.header('X-Dev-Admin-Preview') === '1') {
        return {
          ok: true,
          admin: { email: 'local-preview@green.vz.gay', name: 'Local Dev Moderator' },
          localPreviewMode: true,
        };
      }
    }

    if (!authHeader.startsWith('Bearer ')) {
      return { ok: false, status: 401, error: 'Sesi Akun VZ diperlukan untuk mengakses panel moderasi' };
    }
    const token = authHeader.slice(7).trim();
    const issuer = (process.env.VZ_ACCOUNTS_ISSUER || process.env.VITE_VZ_ACCOUNTS_URL || 'https://accounts.vz.gay')
      .trim()
      .replace(/\/+$/, '');
    const issuerUrl = /^https?:\/\//i.test(issuer) ? issuer : `https://${issuer}`;
    try {
      let resp = await fetch(`${issuerUrl}/oauth/userinfo`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (resp.status === 404) {
        resp = await fetch(`${issuerUrl}/userinfo`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
      }
      if (!resp.ok) {
        return { ok: false, status: 401, error: 'Sesi Akun VZ tidak valid atau sudah berakhir' };
      }
      const profile = (await resp.json()) as {
        email?: string;
        vz_mail?: string;
        email_verified?: boolean;
        name?: string;
      };
      const emails = [profile.email, profile.vz_mail]
        .filter((v): v is string => typeof v === 'string' && v.includes('@'))
        .map((v) => v.trim().toLowerCase());
      if (emails.length === 0 || profile.email_verified === false) {
        return { ok: false, status: 403, error: 'Email Akun VZ yang terverifikasi diperlukan', email: emails[0] };
      }
      if (allowlist.size === 0) {
        return {
          ok: false,
          status: 403,
          error: 'Daftar moderator belum dikonfigurasi pada server ini',
          email: emails[0],
          configured: false,
        };
      }
      const matched = emails.find((e) => allowlist.has(e));
      if (!matched) {
        return {
          ok: false,
          status: 403,
          error: 'Akun VZ Anda tidak terdaftar sebagai moderator VZ Green',
          email: emails[0],
          configured: true,
        };
      }
      return {
        ok: true,
        admin: { email: matched, name: profile.name || matched },
        localPreviewMode: false,
      };
    } catch {
      return { ok: false, status: 401, error: 'Gagal memverifikasi sesi Akun VZ' };
    }
  }

  app.get('/api/admin/me', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({
        ok: false,
        error: auth.error,
        email: auth.email,
        configured: auth.configured,
        localDevAvailable: process.env.NODE_ENV !== 'production' && !process.env.ADMIN_EMAILS,
      });
      return;
    }
    res.json({
      ok: true,
      admin: auth.admin,
      localPreviewMode: auth.localPreviewMode,
      webhookConfigured: Boolean((process.env.REPORT_WEBHOOK_URL || '').startsWith('https://')),
    });
  });

  app.get('/api/admin/reports', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const statusFilter = sanitizeText(req.query.status, 20);
    const all = Array.from(ecologyReports.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
    const filtered =
      statusFilter && ALLOWED_REPORT_STATUSES.has(statusFilter)
        ? all.filter((r) => r.status === statusFilter)
        : all;

    res.json({
      reports: filtered,
      counts: {
        all: all.length,
        received: all.filter((r) => r.status === 'received').length,
        reviewing: all.filter((r) => r.status === 'reviewing').length,
        escalated: all.filter((r) => r.status === 'escalated').length,
        resolved: all.filter((r) => r.status === 'resolved').length,
      },
    });
  });

  app.patch('/api/admin/reports/:id', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const reportId = sanitizeText(req.params.id, 64);
    const body = req.body as Record<string, unknown>;
    const status = sanitizeText(body.status, 24) as ReportRow['status'];
    const publicNote = sanitizeText(body.publicNote, 500);
    const isPublicDigest = body.isPublicDigest === true;
    if (!ALLOWED_REPORT_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid status value' });
      return;
    }
    const found = Array.from(ecologyReports.values()).find((r) => r.id === reportId);
    if (!found) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    found.status = status;
    found.publicNote = publicNote;
    found.isPublicDigest = isPublicDigest;
    found.updatedAt = new Date().toISOString();
    res.json({
      ok: true,
      id: found.id,
      status: found.status,
      publicNote: found.publicNote,
      isPublicDigest: found.isPublicDigest,
      updatedAt: found.updatedAt,
    });
  });

  app.delete('/api/admin/reports/:id', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const reportId = sanitizeText(req.params.id, 64);
    const found = Array.from(ecologyReports.values()).find((r) => r.id === reportId);
    if (found) {
      ecologyReports.delete(found.referenceCode);
    }
    res.json({ ok: true, id: reportId });
  });

  // Mount Community Portal Local Dev Routes (/api/community/*)
  mountLocalCommunityRoutes(app, {
    sanitizeText,
    validateSafeMediaUrl,
    verifyTurnstileLocal,
    countPostComments: (postId) =>
      conservationComments.filter((c) => c.targetType === 'timeline' && c.targetId === postId)
        .length,
  });

  app.get('/api/admin/content', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    res.json({
      articles: conservationArticles.map((a) => ({
        id: a.id,
        title: a.title,
        speciesTag: a.speciesTag,
        category: a.category,
        authorName: a.authorName,
        createdAt: a.createdAt,
      })),
      species: communitySpeciesList.map((s) => ({
        id: s.id,
        commonName: s.commonName,
        scientificName: s.scientificName,
        status: s.status,
        region: s.region,
        authorName: s.authorName,
        createdAt: s.createdAt,
      })),
      comments: conservationComments.map((c) => ({
        id: c.id,
        targetType: c.targetType,
        targetId: c.targetId,
        authorType: c.authorType,
        authorName: c.authorName,
        body: c.body,
        likesCount: c.likesCount,
        createdAt: c.createdAt,
      })),
      communityPosts: localCommunityPosts.map((p) => ({
        id: p.id,
        authorType: p.authorType,
        authorName: p.authorName,
        category: p.category,
        locationLabel: p.locationLabel,
        body: p.body,
        createdAt: p.createdAt,
      })),
      chatMessages: localCommunityChatMessages
        .slice(-50)
        .reverse()
        .map((m) => ({
          id: m.id,
          roomId: m.roomId,
          authorType: m.authorType,
          authorName: m.authorName,
          body: m.body,
          createdAt: m.createdAt,
        })),
      mapPins: localCommunityPins.map((pin) => ({
        id: pin.id,
        title: pin.title,
        category: pin.category,
        province: pin.province,
        authorType: pin.authorType,
        authorName: pin.authorName,
        createdAt: pin.createdAt,
      })),
    });
  });

  app.delete('/api/admin/content/:type/:id', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const contentType = sanitizeText(req.params.type, 24);
    const contentId = sanitizeText(req.params.id, 80);
    if (contentType === 'article') {
      const idx = conservationArticles.findIndex((a) => a.id === contentId);
      if (idx >= 0) conservationArticles.splice(idx, 1);
    } else if (contentType === 'species') {
      const idx = communitySpeciesList.findIndex((s) => s.id === contentId);
      if (idx >= 0) communitySpeciesList.splice(idx, 1);
    } else if (contentType === 'community_post') {
      const idx = localCommunityPosts.findIndex((p) => p.id === contentId);
      if (idx >= 0) localCommunityPosts.splice(idx, 1);
    } else if (contentType === 'chat_message') {
      const idx = localCommunityChatMessages.findIndex((m) => m.id === contentId);
      if (idx >= 0) localCommunityChatMessages.splice(idx, 1);
    } else if (contentType === 'map_pin') {
      const idx = localCommunityPins.findIndex((p) => p.id === contentId);
      if (idx >= 0) localCommunityPins.splice(idx, 1);
    } else if (contentType === 'comment') {
      for (let i = conservationComments.length - 1; i >= 0; i--) {
        if (conservationComments[i].id === contentId || conservationComments[i].parentId === contentId) {
          conservationComments.splice(i, 1);
        }
      }
    }
    res.json({ ok: true, type: contentType, id: contentId });
  });

  app.post('/api/admin/webhook/test', async (req, res) => {
    const auth = await verifyAdminLocal(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const target = (process.env.REPORT_WEBHOOK_URL || '').trim();
    if (!target.startsWith('https://')) {
      res.status(400).json({ sent: false, error: 'REPORT_WEBHOOK_URL belum disetel pada env server.' });
      return;
    }
    res.json({ sent: true, status: 200 });
  });

  // Mount Vite middleware in dev, or serve dist/ static SPA in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build dist/ not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VZ Green dev bridge running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VZ Green server:', err);
  process.exit(1);
});
