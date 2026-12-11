import crypto from 'node:crypto';
import type express from 'express';

export interface LocalCommunityLink {
  label: string;
  url: string;
}

export type PassportVisibility = 'private' | 'unlisted' | 'public';

export interface LocalCommunityProfile {
  handle: string;
  passportCode: string;
  actorKey: string;
  actorType: 'guest' | 'sso';
  displayName: string;
  avatarUrl: string;
  roleBadge: string;
  region: string;
  bio: string;
  links: LocalCommunityLink[];
  ecoPoints: number;
  visibility: PassportVisibility;
  shareToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalCommunityPost {
  id: string;
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  category: 'field_moment' | 'wildlife' | 'zero_waste' | 'restoration' | 'low_carbon';
  locationLabel: string;
  body: string;
  imageUrl: string;
  likesCount: number;
  createdAt: string;
}

export interface LocalCommunityChatMsg {
  id: string;
  roomId: 'umum-hijau' | 'konservasi-satwa' | 'aksi-lapangan' | 'rendah-karbon';
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  replyToId: string | null;
  replyPreview: string;
  createdAt: string;
}

export interface LocalCommunityPin {
  id: string;
  title: string;
  category: 'reforestation' | 'marine' | 'wildlife' | 'zero_waste' | 'education';
  province: string;
  lat: number;
  lng: number;
  summary: string;
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  createdAt: string;
}

export interface LocalChallengeClaim {
  id: string;
  challengeId: string;
  weekKey: string;
  actorKey: string;
  actorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  note: string;
  points: number;
  createdAt: string;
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

function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 30);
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

function parseProfileLinks(raw: unknown): LocalCommunityLink[] {
  if (!Array.isArray(raw)) return [];
  const out: LocalCommunityLink[] = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 48) : '';
    const url = sanitizeHttpsOnlyUrl(rec.url);
    if (label && url) out.push({ label, url });
  }
  return out;
}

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
  const digits = crypto.randomInt(100000, 999999);
  return `VZG-ECO-${digits}`;
}

function generateShareToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

function safeTokenEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function maskHandleUnlessPublic(handle: string): string {
  if (!handle) return '';
  const prof = localCommunityProfiles.find((p) => p.handle === handle);
  return prof && prof.visibility === 'public' ? handle : '';
}

export const localCommunityProfiles: LocalCommunityProfile[] = [
  {
    handle: 'rimba.kalimantan',
    passportCode: 'VZG-ECO-842109',
    actorKey: 'sso_seed_rimba_kalimantan',
    actorType: 'sso',
    displayName: 'Nadia Kusuma',
    avatarUrl: '',
    roleBadge: 'Penjaga Hutan',
    region: 'Ketapang, Kalimantan Barat',
    bio: 'Koordinator pembibitan pohon pakan orangutan dan pencatat koridor gambut rakyat di pesisir barat Kalimantan.',
    links: [
      { label: 'Portal VZ Green', url: 'https://green.vz.gay/conservation' },
      { label: 'Kabar Alam Resmi', url: 'https://green.vz.gay/feeds' },
    ],
    ecoPoints: 245,
    visibility: 'public',
    shareToken: 'vzgSeedRimba842109kalim',
    createdAt: '2026-11-24T08:15:00.000Z',
    updatedAt: '2026-11-30T06:00:00.000Z',
  },
  {
    handle: 'pesisir.derawan',
    passportCode: 'VZG-ECO-519304',
    actorKey: 'sso_seed_pesisir_derawan',
    actorType: 'sso',
    displayName: 'Bagas Prawira',
    avatarUrl: '',
    roleBadge: 'Aktivis Pesisir',
    region: 'Demak & Semarang, Jawa Tengah',
    bio: 'Fokus restorasi sabuk mangrove Rhizophora, pemantauan abrasi pesisir utara Jawa, dan edukasi karbon biru.',
    links: [{ label: 'Aksi Mangrove', url: 'https://green.vz.gay/actions' }],
    ecoPoints: 190,
    visibility: 'public',
    shareToken: 'vzgSeedPesisir519304dm',
    createdAt: '2026-11-25T10:30:00.000Z',
    updatedAt: '2026-11-29T14:20:00.000Z',
  },
  {
    handle: 'sahabat.wallacea',
    passportCode: 'VZG-ECO-704521',
    actorKey: 'sso_seed_sahabat_wallacea',
    actorType: 'sso',
    displayName: 'Sinta Mandagi',
    avatarUrl: '',
    roleBadge: 'Edukator Satwa',
    region: 'Manado & Minahasa, Sulawesi Utara',
    bio: 'Mengajar literasi satwa endemik Wallacea di sekolah pesisir dan memantau keselamatan terumbu karang.',
    links: [{ label: 'Piagam Ekologi VZ', url: 'https://green.vz.gay/charter' }],
    ecoPoints: 165,
    visibility: 'public',
    shareToken: 'vzgSeedWallacea704521m',
    createdAt: '2026-11-27T07:40:00.000Z',
    updatedAt: '2026-11-30T03:15:00.000Z',
  },
  {
    handle: 'komuter.hijau',
    passportCode: 'VZG-ECO-337812',
    actorKey: 'guest_seed_komuter_hijau',
    actorType: 'guest',
    displayName: 'Raka Sepeda',
    avatarUrl: '',
    roleBadge: 'Pejuang Rendah Karbon',
    region: 'Bandung, Jawa Barat',
    bio: 'Berbagi tips komuter sepeda + KRL, kompos rumahan, dan penurunan konsumsi listrik AC bulanan.',
    links: [{ label: 'Kalkulator Karbon', url: 'https://green.vz.gay/carbon' }],
    ecoPoints: 135,
    visibility: 'public',
    shareToken: 'vzgSeedKomuter337812bd',
    createdAt: '2026-11-26T04:10:00.000Z',
    updatedAt: '2026-11-29T09:05:00.000Z',
  },
];

export const localCommunityPosts: LocalCommunityPost[] = [
  {
    id: 'post-seed-kompos-03',
    authorActorKey: 'guest_seed_komuter_hijau',
    authorType: 'guest',
    authorName: 'Raka Sepeda',
    authorHandle: 'komuter.hijau',
    authorAvatar: '',
    category: 'zero_waste',
    locationLabel: 'Coblong, Bandung',
    body: 'Minggu ketiga pakai ember komposter tumpuk di teras kos. Sampah organik dapur turun hampir 70% dan lindi cairnya sudah bisa dipakai menyiram tanaman cabai.',
    imageUrl: '',
    likesCount: 14,
    createdAt: '2026-11-30T01:45:00.000Z',
  },
  {
    id: 'post-seed-koridor-02',
    authorActorKey: 'sso_seed_rimba_kalimantan',
    authorType: 'sso',
    authorName: 'Nadia Kusuma',
    authorHandle: 'rimba.kalimantan',
    authorAvatar: '',
    category: 'wildlife',
    locationLabel: 'Ketapang, Kalimantan Barat',
    body: 'Catatan lapangan: ditemukan 3 sarang baru orangutan Kalimantan di petak restorasi pohon ara liar. Menjaga koridor kanopi tanpa pembalakan langsung terasa dampaknya.',
    imageUrl: '',
    likesCount: 27,
    createdAt: '2026-11-29T11:10:00.000Z',
  },
  {
    id: 'post-seed-mangrove-01',
    authorActorKey: 'sso_seed_pesisir_derawan',
    authorType: 'sso',
    authorName: 'Bagas Prawira',
    authorHandle: 'pesisir.derawan',
    authorAvatar: '',
    category: 'restoration',
    locationLabel: 'Pesisir Sayung, Demak',
    body: 'Pagi ini tim relawan memeriksa 400 propagul Rhizophora mucronata yang ditanam dua bulan lalu. Tingkat hidup mencapai 86% setelah pemasangan ajir bambu penahan ombak.',
    imageUrl: '',
    likesCount: 18,
    createdAt: '2026-11-29T02:30:00.000Z',
  },
];

export const localCommunityPostLikes = new Map<string, Set<string>>();

export const localCommunityChatMessages: LocalCommunityChatMsg[] = [
  {
    id: 'chat-seed-01',
    roomId: 'umum-hijau',
    authorActorKey: 'sso_seed_rimba_kalimantan',
    authorType: 'sso',
    authorName: 'Nadia Kusuma',
    authorHandle: 'rimba.kalimantan',
    authorAvatar: '',
    body: 'Selamat datang di Lounge Relawan VZ Green! Silakan perkenalkan daerah dan fokus pelestarian alam yang sedang kalian jalani.',
    replyToId: null,
    replyPreview: '',
    createdAt: '2026-11-29T07:00:00.000Z',
  },
  {
    id: 'chat-seed-02',
    roomId: 'umum-hijau',
    authorActorKey: 'guest_seed_komuter_hijau',
    authorType: 'guest',
    authorName: 'Raka Sepeda',
    authorHandle: 'komuter.hijau',
    authorAvatar: '',
    body: 'Halo dari Bandung! Baru coba Paspor Hijau dan ikut tantangan nol plastik minggu ini. Senang tamu juga bisa gabung diskusi.',
    replyToId: 'chat-seed-01',
    replyPreview: 'Nadia Kusuma: Selamat datang di Lounge Relawan VZ Green!',
    createdAt: '2026-11-29T07:18:00.000Z',
  },
  {
    id: 'chat-seed-03',
    roomId: 'konservasi-satwa',
    authorActorKey: 'sso_seed_sahabat_wallacea',
    authorType: 'sso',
    authorName: 'Sinta Mandagi',
    authorHandle: 'sahabat.wallacea',
    authorAvatar: '',
    body: 'Reminder: jika melihat perdagangan satwa dilindungi di marketplace atau medsos, kumpulkan tangkapan layar lalu kirim lewat kanal /report agar bisa ditindaklanjuti.',
    replyToId: null,
    replyPreview: '',
    createdAt: '2026-11-29T09:40:00.000Z',
  },
  {
    id: 'chat-seed-04',
    roomId: 'aksi-lapangan',
    authorActorKey: 'sso_seed_pesisir_derawan',
    authorType: 'sso',
    authorName: 'Bagas Prawira',
    authorHandle: 'pesisir.derawan',
    authorAvatar: '',
    body: 'Untuk penanaman mangrove Demak 14 Desember, kami masih butuh relawan dokumentasi foto dan logistik bibit. Info lengkap ada di /actions.',
    replyToId: null,
    replyPreview: '',
    createdAt: '2026-11-30T02:10:00.000Z',
  },
  {
    id: 'chat-seed-05',
    roomId: 'rendah-karbon',
    authorActorKey: 'guest_seed_komuter_hijau',
    authorType: 'guest',
    authorName: 'Raka Sepeda',
    authorHandle: 'komuter.hijau',
    authorAvatar: '',
    body: 'Tips cepat: naikkan suhu AC dari 21°C ke 25°C + mode kipas bisa memangkas sekitar 1,2–1,8 kg CO2e per hari berdasarkan grid Jawa-Bali.',
    replyToId: null,
    replyPreview: '',
    createdAt: '2026-11-30T04:05:00.000Z',
  },
];

export const localCommunityPins: LocalCommunityPin[] = [
  {
    id: 'pin-seed-leuser',
    title: 'Pemantauan Koridor Hutan Leuser',
    category: 'wildlife',
    province: 'Aceh & Sumatera Utara',
    lat: 3.58,
    lng: 97.45,
    summary:
      'Pendataan pohon pakan satwa dan edukasi mitigasi konflik gajah-harimau bersama desa penyangga.',
    authorActorKey: 'sso_seed_rimba_kalimantan',
    authorType: 'sso',
    authorName: 'Nadia Kusuma',
    authorHandle: 'rimba.kalimantan',
    createdAt: '2026-11-26T08:00:00.000Z',
  },
  {
    id: 'pin-seed-demak',
    title: 'Sabuk Mangrove Pesisir Utara',
    category: 'marine',
    province: 'Jawa Tengah',
    lat: -6.89,
    lng: 110.63,
    summary:
      'Penanaman 2.500 bibit Rhizophora dan pemasangan pemecah ombak bambu ramah ekosistem.',
    authorActorKey: 'sso_seed_pesisir_derawan',
    authorType: 'sso',
    authorName: 'Bagas Prawira',
    authorHandle: 'pesisir.derawan',
    createdAt: '2026-11-27T09:00:00.000Z',
  },
  {
    id: 'pin-seed-ketapang',
    title: 'Pembibitan Pohon Buah Hutan Borneo',
    category: 'reforestation',
    province: 'Kalimantan Barat',
    lat: -1.83,
    lng: 109.98,
    summary:
      'Rumah bibit 1.200 anakan meranti, ara liar, dan durian hutan untuk penyambung kanopi.',
    authorActorKey: 'sso_seed_rimba_kalimantan',
    authorType: 'sso',
    authorName: 'Nadia Kusuma',
    authorHandle: 'rimba.kalimantan',
    createdAt: '2026-11-28T05:30:00.000Z',
  },
  {
    id: 'pin-seed-bandung',
    title: 'Lingkar Kompos & Bank Sampah Kota',
    category: 'zero_waste',
    province: 'Jawa Barat',
    lat: -6.91,
    lng: 107.61,
    summary:
      'Titik kumpul edukasi kompos rumahan dan pengurangan plastik sekali pakai komunitas kampus.',
    authorActorKey: 'guest_seed_komuter_hijau',
    authorType: 'guest',
    authorName: 'Raka Sepeda',
    authorHandle: 'komuter.hijau',
    createdAt: '2026-11-28T13:15:00.000Z',
  },
  {
    id: 'pin-seed-bunaken',
    title: 'Kelas Literasi Karang & Penyu Hijau',
    category: 'education',
    province: 'Sulawesi Utara',
    lat: 1.62,
    lng: 124.76,
    summary: 'Lokakarya bebas sampah plastik laut bagi pelajar pesisir dan penyelam relawan.',
    authorActorKey: 'sso_seed_sahabat_wallacea',
    authorType: 'sso',
    authorName: 'Sinta Mandagi',
    authorHandle: 'sahabat.wallacea',
    createdAt: '2026-11-29T06:20:00.000Z',
  },
  {
    id: 'pin-seed-rajaampat',
    title: 'Patroli Padang Lamun & Terumbu Papua',
    category: 'marine',
    province: 'Papua Barat Daya',
    lat: -0.55,
    lng: 130.52,
    summary: 'Pemantauan kesehatan padang lamun penyimpan karbon biru dan kawasan asuhan penyu.',
    authorActorKey: 'sso_seed_sahabat_wallacea',
    authorType: 'sso',
    authorName: 'Sinta Mandagi',
    authorHandle: 'sahabat.wallacea',
    createdAt: '2026-11-30T01:00:00.000Z',
  },
];

export const localChallengeClaims: LocalChallengeClaim[] = [
  {
    id: 'clm-seed-01',
    challengeId: 'chl-zero-single-use',
    weekKey: getCurrentIsoWeekKey(),
    actorKey: 'guest_seed_komuter_hijau',
    actorType: 'guest',
    authorName: 'Raka Sepeda',
    authorHandle: 'komuter.hijau',
    note: 'Membawa tumbler & kotak makan 4 hari berturut-turut saat kuliah dan kerja.',
    points: 30,
    createdAt: '2026-11-30T02:00:00.000Z',
  },
  {
    id: 'clm-seed-02',
    challengeId: 'chl-local-biodiversity',
    weekKey: getCurrentIsoWeekKey(),
    actorKey: 'sso_seed_rimba_kalimantan',
    actorType: 'sso',
    authorName: 'Nadia Kusuma',
    authorHandle: 'rimba.kalimantan',
    note: 'Mendokumentasikan burung rangkong dan pohon ara liar di petak restorasi desa.',
    points: 35,
    createdAt: '2026-11-30T03:30:00.000Z',
  },
];

// Active SSE chat clients by roomId for real-time local dev broadcast
const sseClients = new Map<string, Set<express.Response>>();

function broadcastChatSse(msg: LocalCommunityChatMsg): void {
  const clients = sseClients.get(msg.roomId);
  if (!clients || clients.size === 0) return;
  const payload = `data: ${JSON.stringify(msg)}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
}

export interface LocalCommunityDeps {
  sanitizeText: (value: unknown, maxLen: number) => string;
  validateSafeMediaUrl: (raw: string) => string | null;
  verifyTurnstileLocal: (token: string, ip?: string) => Promise<boolean>;
  countPostComments: (postId: string) => number;
}

export async function resolveLocalCommunityAuthor(
  req: express.Request,
  body: Record<string, unknown>,
  deps: LocalCommunityDeps
): Promise<
  | {
      ok: true;
      author: {
        actorType: 'sso' | 'guest';
        actorKey: string;
        authorName: string;
        authorHandle: string;
        authorAvatar: string;
        turnstileExempt: boolean;
      };
    }
  | { ok: false; status: number; error: string }
> {
  const authHeader = req.header('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 20 && token.length <= 8192) {
      const issuer = (
        process.env.VZ_ACCOUNTS_ISSUER ||
        process.env.VITE_VZ_ACCOUNTS_URL ||
        'https://accounts.vz.gay'
      )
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
        if (resp.ok) {
          const profile = (await resp.json()) as {
            sub?: string;
            nickname?: string;
            preferred_username?: string;
            email?: string;
            name?: string;
            picture?: string;
          };
          if (profile?.sub) {
            const cleanSub = profile.sub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 88);
            const rawHandle =
              profile.nickname ||
              profile.preferred_username ||
              (profile.email ? profile.email.split('@')[0] : '') ||
              profile.name ||
              'vz.member';
            const handle = normalizeHandle(rawHandle) || `vz.${cleanSub.slice(0, 8).toLowerCase()}`;
            const displayName =
              (typeof profile.name === 'string' && profile.name.trim().slice(0, 64)) || `@${handle}`;
            return {
              ok: true,
              author: {
                actorType: 'sso',
                actorKey: `sso_${cleanSub}`,
                authorName: displayName,
                authorHandle: handle,
                authorAvatar: sanitizeHttpsOnlyUrl(profile.picture) || '',
                turnstileExempt: true,
              },
            };
          }
        }
      } catch {
        // Fall through to guest path if Akun VZ userinfo lookup fails
      }
    }
  }

  // Non-signed-in Guest path: enforce security check
  const turnstileToken = deps.sanitizeText(body.turnstileToken, 2048);
  const verified = await deps.verifyTurnstileLocal(turnstileToken, req.ip);
  if (!verified) {
    return {
      ok: false,
      status: 403,
      error: 'Pengguna tamu wajib menyelesaikan verifikasi keamanan sebelum mengirim.',
    };
  }

  const rawActorKey = deps.sanitizeText(body.actorKey, 96);
  const actorKey =
    ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_')
      ? rawActorKey
      : `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  return {
    ok: true,
    author: {
      actorType: 'guest',
      actorKey,
      authorName: deps.sanitizeText(body.authorName, 40) || 'Pengguna Tamu',
      authorHandle: normalizeHandle(deps.sanitizeText(body.authorHandle, 32)),
      authorAvatar: '',
      turnstileExempt: false,
    },
  };
}

function awardLocalEcoPoints(actorKey: string, delta: number): void {
  const prof = localCommunityProfiles.find((p) => p.actorKey === actorKey);
  if (prof) {
    prof.ecoPoints += delta;
    prof.updatedAt = new Date().toISOString();
  }
}

export function mountLocalCommunityRoutes(app: express.Express, deps: LocalCommunityDeps): void {
  const { sanitizeText, validateSafeMediaUrl, countPostComments } = deps;

  async function resolveCallerOwnerKey(req: express.Request, rawActorKey: string): Promise<string> {
    const authHeader = req.header('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token.length >= 20 && token.length <= 8192) {
        const issuer = (
          process.env.VZ_ACCOUNTS_ISSUER ||
          process.env.VITE_VZ_ACCOUNTS_URL ||
          'https://accounts.vz.gay'
        )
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
          if (resp.ok) {
            const prof = (await resp.json()) as { sub?: string };
            if (prof?.sub) {
              return `sso_${prof.sub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 88)}`;
            }
          }
        } catch {
          // Ignore network error
        }
      }
    }
    return ACTOR_KEY_REGEX.test(rawActorKey) && !rawActorKey.startsWith('sso_') ? rawActorKey : '';
  }

  app.get('/api/community/overview', (_req, res) => {
    const weekKey = getCurrentIsoWeekKey();
    const publicProfiles = localCommunityProfiles.filter((p) => p.visibility === 'public');
    const topMembers = [...publicProfiles]
      .sort((a, b) => b.ecoPoints - a.ecoPoints)
      .slice(0, 4)
      .map((p) => ({
        handle: p.handle,
        passportCode: p.passportCode,
        actorType: p.actorType,
        displayName: p.displayName,
        roleBadge: p.roleBadge,
        region: p.region,
        ecoPoints: p.ecoPoints,
      }));
    res.json({
      stats: {
        profilesCount: publicProfiles.length,
        postsCount: localCommunityPosts.length,
        pinsCount: localCommunityPins.length,
        chatCount: localCommunityChatMessages.length,
        claimsThisWeek: localChallengeClaims.filter((c) => c.weekKey === weekKey).length,
      },
      weekKey,
      recentPosts: localCommunityPosts.slice(0, 3).map((p) => ({
        ...p,
        authorHandle: maskHandleUnlessPublic(p.authorHandle),
      })),
      topMembers,
    });
  });

  app.get('/api/community/posts', (req, res) => {
    const actorKey = sanitizeText(req.query.actorKey, 96);
    const category = sanitizeText(req.query.category, 32);
    const filtered =
      category && ALLOWED_POST_CATEGORIES.has(category)
        ? localCommunityPosts.filter((p) => p.category === category)
        : localCommunityPosts;
    res.json({
      posts: filtered.map((p) => ({
        ...p,
        authorHandle: maskHandleUnlessPublic(p.authorHandle),
        commentsCount: countPostComments(p.id),
        likedByMe: ACTOR_KEY_REGEX.test(actorKey)
          ? Boolean(localCommunityPostLikes.get(p.id)?.has(actorKey))
          : false,
      })),
    });
  });

  app.post('/api/community/posts', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const resolved = await resolveLocalCommunityAuthor(req, body, deps);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const postBody = sanitizeText(body.body, 1500);
    const categoryRaw = sanitizeText(body.category, 32);
    const category = (
      ALLOWED_POST_CATEGORIES.has(categoryRaw) ? categoryRaw : 'field_moment'
    ) as LocalCommunityPost['category'];
    const locationLabel = sanitizeText(body.locationLabel, 100);
    const imageUrl = validateSafeMediaUrl(typeof body.imageUrl === 'string' ? body.imageUrl : '');
    if (postBody.length < 6 || imageUrl === null) {
      res.status(400).json({ error: 'Isi catatan lapangan minimal 6 karakter dengan URL media yang valid.' });
      return;
    }

    const linkedProfile = localCommunityProfiles.find(
      (p) => p.actorKey === resolved.author.actorKey
    );
    const post: LocalCommunityPost = {
      id: `post-${crypto.randomUUID().slice(0, 12)}`,
      authorActorKey: resolved.author.actorKey,
      authorType: resolved.author.actorType,
      authorName: resolved.author.authorName,
      authorHandle: linkedProfile?.handle || resolved.author.authorHandle,
      authorAvatar: resolved.author.authorAvatar,
      category,
      locationLabel,
      body: postBody,
      imageUrl,
      likesCount: 0,
      createdAt: new Date().toISOString(),
    };
    localCommunityPosts.unshift(post);
    awardLocalEcoPoints(post.authorActorKey, 10);
    res.status(201).json({ ok: true, post: { ...post, commentsCount: 0, likedByMe: false } });
  });

  app.post('/api/community/posts/:id/like', (req, res) => {
    const postId = sanitizeText(req.params.id, 64);
    const body = req.body as Record<string, unknown>;
    const actorKey = sanitizeText(body.actorKey, 96);
    if (!ACTOR_KEY_REGEX.test(actorKey)) {
      res.status(400).json({ error: 'Invalid actor key' });
      return;
    }
    const post = localCommunityPosts.find((p) => p.id === postId);
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const set = localCommunityPostLikes.get(postId) ?? new Set<string>();
    let liked = true;
    if (set.has(actorKey)) {
      set.delete(actorKey);
      liked = false;
      post.likesCount = Math.max(0, post.likesCount - 1);
    } else {
      set.add(actorKey);
      liked = true;
      post.likesCount += 1;
    }
    localCommunityPostLikes.set(postId, set);
    res.json({ ok: true, liked, likesCount: post.likesCount });
  });

  app.delete('/api/community/posts/:id', (req, res) => {
    const postId = sanitizeText(req.params.id, 64);
    const actorKey = sanitizeText(req.query.actorKey || req.header('X-Actor-Key') || '', 96);
    const idx = localCommunityPosts.findIndex(
      (p) => p.id === postId && p.authorActorKey === actorKey
    );
    if (idx >= 0) localCommunityPosts.splice(idx, 1);
    res.json({ ok: true, id: postId });
  });

  app.get('/api/community/profiles', async (req, res) => {
    const ownerActorKey = await resolveCallerOwnerKey(req, sanitizeText(req.query.actorKey, 96));
    const publicList = localCommunityProfiles
      .filter((p) => p.visibility === 'public')
      .sort((a, b) => b.ecoPoints - a.ecoPoints)
      .map((p) => ({
        handle: p.handle,
        passportCode: p.passportCode,
        actorType: p.actorType,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        roleBadge: p.roleBadge,
        region: p.region,
        bio: p.bio,
        links: p.links,
        ecoPoints: p.ecoPoints,
        visibility: 'public' as const,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        isMe: Boolean(ownerActorKey && p.actorKey === ownerActorKey),
      }));

    const own = ownerActorKey
      ? localCommunityProfiles.find((p) => p.actorKey === ownerActorKey) || null
      : null;

    const myProfile = own
      ? {
          handle: own.handle,
          passportCode: own.passportCode,
          actorType: own.actorType,
          displayName: own.displayName,
          avatarUrl: own.avatarUrl,
          roleBadge: own.roleBadge,
          region: own.region,
          bio: own.bio,
          links: own.links,
          ecoPoints: own.ecoPoints,
          visibility: own.visibility,
          shareToken: own.shareToken,
          createdAt: own.createdAt,
          updatedAt: own.updatedAt,
          isMe: true,
        }
      : null;

    res.json({ profiles: publicList, myProfile });
  });

  app.post('/api/community/profiles/reset-token', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const ownerActorKey = await resolveCallerOwnerKey(req, sanitizeText(body.actorKey, 96));
    if (!ownerActorKey) {
      res.status(401).json({ error: 'Identitas pemilik paspor diperlukan untuk mereset tautan.' });
      return;
    }
    const existing = localCommunityProfiles.find((p) => p.actorKey === ownerActorKey);
    if (!existing) {
      res.status(404).json({ error: 'Paspor Hijau Anda belum disimpan.' });
      return;
    }
    existing.shareToken = generateShareToken();
    existing.updatedAt = new Date().toISOString();
    res.json({ ok: true, shareToken: existing.shareToken, updatedAt: existing.updatedAt });
  });

  app.get('/api/community/profiles/:handle', async (req, res) => {
    const handle = normalizeHandle(req.params.handle);
    const shareKey = sanitizeText(req.query.k, 64);
    const callerActorKey = await resolveCallerOwnerKey(req, sanitizeText(req.query.actorKey, 96));

    const found = localCommunityProfiles.find((p) => p.handle === handle);
    if (!found) {
      res.status(404).json({ error: 'Profil Paspor Hijau tidak ditemukan.' });
      return;
    }

    const isOwner = Boolean(callerActorKey && found.actorKey === callerActorKey);
    const hasValidUnlistedKey =
      found.visibility === 'unlisted' &&
      Boolean(found.shareToken) &&
      safeTokenEquals(shareKey, found.shareToken);

    if (found.visibility === 'private' && !isOwner) {
      res.status(403).json({
        error: 'Paspor Hijau ini bersifat Privat (Hanya Pemilik).',
        locked: true,
        visibility: 'private',
      });
      return;
    }

    if (found.visibility === 'unlisted' && !isOwner && !hasValidUnlistedKey) {
      res.status(403).json({
        error:
          'Paspor Hijau ini bersifat Unlisted dan memerlukan tautan berbagi rahasia yang valid dari pemiliknya.',
        locked: true,
        visibility: 'unlisted',
      });
      return;
    }

    const posts = localCommunityPosts.filter(
      (p) => p.authorActorKey === found.actorKey || p.authorHandle === found.handle
    );
    const pins = localCommunityPins.filter(
      (p) => p.authorActorKey === found.actorKey || p.authorHandle === found.handle
    );

    const accessMode = isOwner ? 'owner' : found.visibility === 'unlisted' ? 'unlisted' : 'public';

    res.json({
      accessMode,
      profile: {
        handle: found.handle,
        passportCode: found.passportCode,
        actorType: found.actorType,
        displayName: found.displayName,
        avatarUrl: found.avatarUrl,
        roleBadge: found.roleBadge,
        region: found.region,
        bio: found.bio,
        links: found.links,
        ecoPoints: found.ecoPoints,
        visibility: found.visibility,
        ...(isOwner ? { shareToken: found.shareToken } : {}),
        createdAt: found.createdAt,
        updatedAt: found.updatedAt,
        isMe: isOwner,
      },
      posts,
      pins,
    });
  });

  app.post('/api/community/profiles', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const resolved = await resolveLocalCommunityAuthor(req, body, deps);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const desiredHandle = normalizeHandle(
      sanitizeText(body.handle, 32) || resolved.author.authorHandle || resolved.author.authorName
    );
    if (!HANDLE_REGEX.test(desiredHandle)) {
      res.status(400).json({
        error:
          'Handle profil harus 4–30 karakter huruf kecil, angka, titik, atau garis bawah (contoh: penjaga.hutan).',
      });
      return;
    }
    const clash = localCommunityProfiles.find(
      (p) => p.handle === desiredHandle && p.actorKey !== resolved.author.actorKey
    );
    if (clash) {
      res.status(409).json({
        error: `Handle @${desiredHandle} sudah digunakan relawan lain. Pilih handle berbeda.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const existing = localCommunityProfiles.find((p) => p.actorKey === resolved.author.actorKey);
    const displayName = sanitizeText(body.displayName, 48) || resolved.author.authorName;
    const roleBadge = sanitizeText(body.roleBadge, 40) || 'Relawan Lapangan';
    const region = sanitizeText(body.region, 80) || 'Indonesia';
    const bio = sanitizeText(body.bio, 260);
    const links = parseProfileLinks(body.links);
    const requestedVisibility =
      typeof body.visibility === 'string' && ALLOWED_VISIBILITIES.has(body.visibility as PassportVisibility)
        ? (body.visibility as PassportVisibility)
        : null;

    if (existing) {
      existing.handle = desiredHandle;
      existing.actorType = resolved.author.actorType;
      existing.displayName = displayName;
      existing.avatarUrl = resolved.author.authorAvatar;
      existing.roleBadge = roleBadge;
      existing.region = region;
      existing.bio = bio;
      existing.links = links;
      existing.visibility = requestedVisibility || existing.visibility || 'private';
      if (!existing.shareToken) existing.shareToken = generateShareToken();
      existing.updatedAt = now;
      res.json({ ok: true, profile: { ...existing, isMe: true } });
      return;
    }

    const created: LocalCommunityProfile = {
      handle: desiredHandle,
      passportCode: generatePassportCode(),
      actorKey: resolved.author.actorKey,
      actorType: resolved.author.actorType,
      displayName,
      avatarUrl: resolved.author.authorAvatar,
      roleBadge,
      region,
      bio,
      links,
      ecoPoints: 25,
      visibility: requestedVisibility || 'private',
      shareToken: generateShareToken(),
      createdAt: now,
      updatedAt: now,
    };
    localCommunityProfiles.push(created);
    res.json({ ok: true, profile: { ...created, isMe: true } });
  });

  app.get('/api/community/chat', (req, res) => {
    const roomRaw = sanitizeText(req.query.room, 32);
    const roomId = (
      ALLOWED_ROOMS.has(roomRaw) ? roomRaw : 'umum-hijau'
    ) as LocalCommunityChatMsg['roomId'];
    const since = sanitizeText(req.query.since, 48);
    const messages = localCommunityChatMessages
      .filter((m) => m.roomId === roomId && (!since || m.createdAt > since))
      .map((m) => ({ ...m, authorHandle: maskHandleUnlessPublic(m.authorHandle) }));
    res.json({ roomId, messages: messages.slice(-60), serverTime: new Date().toISOString() });
  });

  // Real-time SSE stream for local dev preview
  app.get('/api/community/chat/stream', (req, res) => {
    const roomRaw = sanitizeText(req.query.room, 32);
    const roomId = ALLOWED_ROOMS.has(roomRaw) ? roomRaw : 'umum-hijau';
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const bucket = sseClients.get(roomId) ?? new Set<express.Response>();
    bucket.add(res);
    sseClients.set(roomId, bucket);

    const keepalive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepalive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepalive);
      bucket.delete(res);
    });
  });

  app.post('/api/community/chat', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const resolved = await resolveLocalCommunityAuthor(req, body, deps);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const roomRaw = sanitizeText(body.roomId, 32);
    const roomId = (
      ALLOWED_ROOMS.has(roomRaw) ? roomRaw : 'umum-hijau'
    ) as LocalCommunityChatMsg['roomId'];
    const msgBody = sanitizeText(body.body, 600);
    if (msgBody.length < 2) {
      res.status(400).json({ error: 'Pesan terlalu pendek.' });
      return;
    }
    const msg: LocalCommunityChatMsg = {
      id: `chat-${crypto.randomUUID().slice(0, 12)}`,
      roomId,
      authorActorKey: resolved.author.actorKey,
      authorType: resolved.author.actorType,
      authorName: resolved.author.authorName,
      authorHandle: resolved.author.authorHandle,
      authorAvatar: resolved.author.authorAvatar,
      body: msgBody,
      replyToId: sanitizeText(body.replyToId, 64) || null,
      replyPreview: sanitizeText(body.replyPreview, 120),
      createdAt: new Date().toISOString(),
    };
    localCommunityChatMessages.push(msg);
    broadcastChatSse(msg);
    res.status(201).json({ ok: true, message: msg });
  });

  app.get('/api/community/pins', (_req, res) => {
    res.json({
      pins: localCommunityPins.map((p) => ({
        ...p,
        authorHandle: maskHandleUnlessPublic(p.authorHandle),
      })),
    });
  });

  app.post('/api/community/pins', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const resolved = await resolveLocalCommunityAuthor(req, body, deps);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const title = sanitizeText(body.title, 100);
    const categoryRaw = sanitizeText(body.category, 32);
    const category = (
      ALLOWED_PIN_CATEGORIES.has(categoryRaw) ? categoryRaw : 'reforestation'
    ) as LocalCommunityPin['category'];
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
      res.status(400).json({
        error: 'Lengkapi judul, provinsi, ringkasan, dan koordinat wilayah Indonesia yang valid.',
      });
      return;
    }

    const pin: LocalCommunityPin = {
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
    localCommunityPins.unshift(pin);
    awardLocalEcoPoints(pin.authorActorKey, 15);
    res.status(201).json({ ok: true, pin });
  });

  app.get('/api/community/challenges', (req, res) => {
    const actorKey = sanitizeText(req.query.actorKey, 96);
    const weekKey = getCurrentIsoWeekKey();
    const weekClaims = localChallengeClaims.filter((c) => c.weekKey === weekKey);
    const countsByChallenge: Record<string, number> = {};
    for (const c of weekClaims) {
      countsByChallenge[c.challengeId] = (countsByChallenge[c.challengeId] || 0) + 1;
    }
    const myClaimedIds = ACTOR_KEY_REGEX.test(actorKey)
      ? weekClaims.filter((c) => c.actorKey === actorKey).map((c) => c.challengeId)
      : [];
    const leaderboard = localCommunityProfiles
      .filter((p) => p.visibility === 'public')
      .sort((a, b) => b.ecoPoints - a.ecoPoints)
      .slice(0, 15)
      .map((p, idx) => ({
        rank: idx + 1,
        handle: p.handle,
        passportCode: p.passportCode,
        actorType: p.actorType,
        displayName: p.displayName,
        roleBadge: p.roleBadge,
        region: p.region,
        ecoPoints: p.ecoPoints,
      }));
    res.json({
      weekKey,
      myClaimedIds,
      countsByChallenge,
      recentClaims: weekClaims.slice(0, 30),
      leaderboard,
    });
  });

  app.post('/api/community/challenges/claim', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const resolved = await resolveLocalCommunityAuthor(req, body, deps);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const challengeId = sanitizeText(body.challengeId, 48);
    const points = CHALLENGE_POINTS[challengeId];
    if (!points) {
      res.status(400).json({ error: 'Tantangan mingguan tidak dikenal.' });
      return;
    }
    const note = sanitizeText(body.note, 280);
    if (note.length < 6) {
      res.status(400).json({
        error: 'Tuliskan catatan singkat minimal 6 karakter sebagai bukti check-in tantangan.',
      });
      return;
    }
    const weekKey = getCurrentIsoWeekKey();
    const exists = localChallengeClaims.find(
      (c) =>
        c.challengeId === challengeId &&
        c.weekKey === weekKey &&
        c.actorKey === resolved.author.actorKey
    );
    if (exists) {
      res.status(409).json({
        error: 'Anda sudah menyelesaikan tantangan ini pada minggu berjalan.',
      });
      return;
    }
    const claim: LocalChallengeClaim = {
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
    localChallengeClaims.unshift(claim);
    awardLocalEcoPoints(claim.actorKey, points);
    res.status(201).json({ ok: true, claim });
  });
}
