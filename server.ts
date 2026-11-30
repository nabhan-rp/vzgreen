import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const EVIDENCE_KEY_REGEX = /^evidence\/\d{4}\/\d{2}\/[a-zA-Z0-9-]{8,64}\.(jpg|png|webp)$/;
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
const ecologyReports = new Map<string, ReportRow>();
const evidenceMemoryBucket = new Map<string, { data: Buffer; mime: string }>();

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

function detectImageType(bytes: Buffer): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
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

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'vz-green',
      runtime: 'local-workers-dev-bridge',
      bindings: {
        d1: true,
        kv: true,
        r2: true,
        turnstile: Boolean(process.env.TURNSTILE_SECRET_KEY),
      },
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
      .slice(0, 30);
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
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'], limit: '5mb' }),
    (req, res) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.byteLength === 0 || buf.byteLength > MAX_EVIDENCE_BYTES) {
        res.status(400).json({ error: 'Invalid or oversized image file (max 5 MB)' });
        return;
      }

      const detected = detectImageType(buf);
      if (!detected) {
        res.status(400).json({ error: 'Only valid JPEG, PNG, or WebP images are permitted' });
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
        createdAt: report.createdAt,
      },
    });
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
        createdAt: report.createdAt,
        updatedAt: report.updatedAt,
      },
    });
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
