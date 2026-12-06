import type { Language } from './i18n';

export type ChangelogChannel = 'dev' | 'alpha' | 'beta' | 'stable';
export type ChangelogCategory = 'feature' | 'improvement' | 'security' | 'infrastructure';

export interface LocalizedText {
  id: string;
  en: string;
}

export interface ChangelogChangeItem {
  category: ChangelogCategory;
  text: LocalizedText;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  channel: ChangelogChannel;
  title: LocalizedText;
  summary: LocalizedText;
  highlights: ChangelogChangeItem[];
}

export interface StableRoadmapItem {
  id: string;
  title: LocalizedText;
  detail: LocalizedText;
}

export const CURRENT_APP_VERSION = 'v0.9.0-beta';
export const CURRENT_APP_CHANNEL: ChangelogChannel = 'beta';

export const CHANGELOG_CHANNEL_META: Record<
  ChangelogChannel,
  {
    label: LocalizedText;
    description: LocalizedText;
    accentClass: string;
  }
> = {
  dev: {
    label: { id: 'Dev', en: 'Dev' },
    description: {
      id: 'Fondasi arsitektur awal, skema data, dan prototipe fungsional.',
      en: 'Initial architectural foundation, data schemas, and early functional prototypes.',
    },
    accentClass: 'text-slate-600 dark:text-slate-400',
  },
  alpha: {
    label: { id: 'Alpha', en: 'Alpha' },
    description: {
      id: 'Modul inti berjalan di Cloudflare Pages & D1 dengan iterasi fitur cepat.',
      en: 'Core modules live on Cloudflare Pages & D1 under rapid feature iteration.',
    },
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  beta: {
    label: { id: 'Beta', en: 'Beta' },
    description: {
      id: 'Stabil untuk publik luas, fokus privasi, optimasi SSO/SEO, dan penyempurnaan UX.',
      en: 'Publicly ready with focus on privacy hardening, SSO/SEO optimization, and UX polish.',
    },
    accentClass: 'text-emerald-700 dark:text-emerald-400',
  },
  stable: {
    label: { id: 'Stable', en: 'Stable' },
    description: {
      id: 'Rilis produksi penuh v1.0.0 dengan audit aksesibilitas, uji publik, dan API terkunci.',
      en: 'Full v1.0.0 production milestone with accessibility audit and frozen public APIs.',
    },
    accentClass: 'text-sky-700 dark:text-sky-400',
  },
};

export const CHANGELOG_CATEGORY_LABELS: Record<ChangelogCategory, LocalizedText> = {
  feature: { id: 'Fitur Baru', en: 'New Feature' },
  improvement: { id: 'Optimasi', en: 'Optimization' },
  security: { id: 'Keamanan & Privasi', en: 'Security & Privacy' },
  infrastructure: { id: 'Infrastruktur', en: 'Infrastructure' },
};

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: 'v0.9.0-beta',
    date: '2026-12-01',
    channel: 'beta',
    title: {
      id: 'Identitas Ikon VZ Green, Optimasi SSO Auth0, SEO & Crawler AI/LLM, dan Halaman Changelog',
      en: 'Bespoke VZ Green Brand Icon Suite, Auth0 SSO & SEO/LLM Crawler Optimization, and Changelog',
    },
    summary: {
      id: 'Pembaruan menyeluruh pada identitas visual tab browser, ketahanan sesi Auth0 SSO, kesiapan indeksasi mesin pencari maupun crawler AI/LLM, serta publikasi rekam jejak pengembangan SemVer.',
      en: 'Comprehensive upgrade covering custom browser icon identity, Auth0 SSO session resilience, search and AI/LLM crawler discoverability, and a public SemVer changelog.',
    },
    highlights: [
      {
        category: 'feature',
        text: {
          id: 'Ikon dan favicon khusus VZ Green (monogram VZ berpadu daun emerald modern) hadir dalam paket lengkap SVG, ICO multi-resolusi, PNG 32/192/512, Apple Touch Icon, Web Manifest, dan emblem inline pada bilah navigasi serta modal SSO.',
          en: 'Custom VZ Green monogram + emerald leaf brand icon suite deployed across SVG, multi-res ICO, PNG 32/192/512, Apple Touch Icon, Web Manifest, top navigation, and SSO modal.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Halaman Rekam Jejak Pengembangan (/changelog) dengan skema SemVer bertahap (dev, alpha, beta, stable), penyaring kanal & kategori, dan tautan versi aktif pada footer.',
          en: 'Public SemVer Changelog (/changelog) featuring staged channel progression (dev, alpha, beta, stable), interactive channel/category filters, and version link in the footer.',
        },
      },
      {
        category: 'improvement',
        text: {
          id: 'Optimasi Auth0 SSO (accounts.vz.gay): dukungan Refresh Token + fallback, deduplikasi permintaan token di memori, pemeliharaan query URL saat kembali (returnTo aman), pesan error berbahasa Indonesia dengan tombol coba lagi, serta migrasi 1-klik catatan karbon tamu lokal ke akun SSO.',
          en: 'Auth0 SSO optimization (accounts.vz.gay): refresh tokens with fallback, in-memory token deduplication, safe query-preserving returnTo, localized error recovery with retry, and 1-click guest-to-SSO carbon log migration.',
        },
      },
      {
        category: 'improvement',
        text: {
          id: 'Sinkronisasi SEO dinamis per rute & kartu pratinjau aplikasi chat/sosmed (judul, deskripsi, canonical, OpenGraph, Twitter Card, og-banner) serta pengayaan Schema.org @graph dwibahasa (ID/EN) per status layanan (Aktif, Dalam Pengembangan, Segera Hadir) yang terhubung ke ekosistem vz.gay termasuk migrasi shortlink imy.li/<slug>.',
          en: 'Dynamic per-route SEO & social/chat card synchronization plus bilingual (ID/EN) Schema.org @graph metadata categorized by service status (Active, Under Development, Coming Soon) across the vz.gay ecosystem including imy.li/<slug>.',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Penyediaan seluruh 8 varian berkas indeksasi AI/LLM crawler dwibahasa di root domain (/llms.txt, /llms-full.txt, /llms, /llms-full, /llvm.txt, /llvm-full.txt, /llvm, /llvm-full), pembaruan /robots.txt untuk seluruh bot pencari & AI crawler, /sitemap.xml 9 rute dwibahasa, /.well-known/security.txt, /humans.txt, dan /_headers Cloudflare Pages.',
          en: 'Deployed all 8 bilingual root AI/LLM crawler index variants (/llms.txt, /llms-full.txt, /llms, /llms-full, /llvm.txt, /llvm-full.txt, /llvm, /llvm-full), upgraded /robots.txt welcoming all search & AI crawlers, 9-route bilingual /sitemap.xml, /.well-known/security.txt, /humans.txt, and Cloudflare Pages /_headers.',
        },
      },
      {
        category: 'security',
        text: {
          id: 'Token Auth0 dipertahankan ketat hanya di memori (tanpa localStorage), validasi ketat returnTo untuk mencegah open-redirect, serta header X-Robots-Tag: noindex pada /admin, /api/*, dan tautan Paspor Hijau Unlisted (?k=).',
          en: 'Enforced strict memory-only Auth0 token storage, same-origin returnTo sanitization against open redirects, and automatic noindex protection on /admin, /api/*, and Unlisted Eco-Passport (?k=) routes.',
        },
      },
    ],
  },
  {
    version: 'v0.8.0-beta',
    date: '2026-11-30',
    channel: 'beta',
    title: {
      id: 'Label Emisi Pola Makan Nusantara, Grafik Tren 7h–Lifetime & Privasi 3-Tingkat Paspor Hijau',
      en: 'Nusantara Food Emissions Label, 7d–Lifetime Gap-Aware Trends & 3-Tier Eco-Passport Privacy',
    },
    summary: {
      id: 'Peningkatan akurasi pencatatan pola makan gaya Informasi Nilai Gizi, visualisasi perkembangan karbon lintas rentang waktu yang jujur terhadap hari kosong, dan kontrol visibilitas privasi Paspor Hijau.',
      en: 'Upgraded daily diet carbon accounting with a Nutrition-Facts-style emission card, gap-aware multi-range trend charts, and strict 3-tier privacy controls for Eco-Passports.',
    },
    highlights: [
      {
        category: 'security',
        text: {
          id: 'Visibilitas Paspor Hijau 3-tingkat (Privat bawaan, Unlisted dengan token rahasia /u/handle?k=... yang dapat direset, dan Publik). Profil Privat & Unlisted disembunyikan otomatis dari Direktori, Beranda, dan Papan Peringkat.',
          en: '3-tier Eco-Passport visibility (Private default, Unlisted with resettable /u/handle?k=... share token, and Public), automatically hiding Private & Unlisted profiles from Directory, Home, and Leaderboard.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Kartu Label Emisi Pangan gaya Nutrition Facts lengkap dengan 3 preset cepat terkunci, tombol beralih ke mode manual, dropdown 4 waktu makan Nusantara (termasuk opsi eksplisit "Masukkan manual"), dan input gramasi bahan pangan.',
          en: 'Nutrition-Facts-style Food Emissions Card with 3 locked quick presets, manual override toggle, 4 Nusantara mealtime selectors (including explicit manual entry option), and per-ingredient gram inputs.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Grafik Tren Jejak Karbon otomatis untuk rentang 7h, 14h, 30h, 90h, dan Lifetime dengan penanda kecukupan data, garis target 6,5 kg CO2e, toggle rincian 4 kategori, dan celah garis (connectNulls=false) saat ada hari tanpa catatan.',
          en: 'Automated 7d, 14d, 30d, 90d, and Lifetime carbon trend chart featuring data-sufficiency indicators, 6.5 kg CO2e target line, 4-category breakdown toggle, and honest gaps on unlogged dates.',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Migrasi skema Cloudflare D1 (0005_profile_visibility.sql) dan dokumentasi panduan eksekusi SQL aman melalui Cloudflare Dashboard Console.',
          en: 'Cloudflare D1 migration (0005_profile_visibility.sql) adding visibility and share_token columns with Cloudflare Dashboard SQL execution support.',
        },
      },
    ],
  },
  {
    version: 'v0.7.0-beta',
    date: '2026-11-24',
    channel: 'beta',
    title: {
      id: 'Kabar Alam Resmi (/feeds), Panel Moderasi Tim & Piagam Ekologi',
      en: 'Official Environmental Feeds (/feeds), Team Moderation Console & Ecological Charter',
    },
    summary: {
      id: 'Menghadirkan kurasi berita konservasi real-time dari lembaga resmi, panel moderasi terverifikasi untuk laporan ekologi, dan publikasi dokumen Piagam Ekologi.',
      en: 'Launched curated official environmental news aggregation, verified moderation console for ecological reports, and the institutional Ecological Charter.',
    },
    highlights: [
      {
        category: 'feature',
        text: {
          id: 'Halaman Kabar Alam (/feeds) yang mengagregasi sumber resmi KLHK, BMKG, IUCN, WWF, dan Mongabay lengkap dengan penyaring topik dan sumber.',
          en: 'Environmental News Feeds (/feeds) aggregating official KLHK, BMKG, IUCN, WWF, and Mongabay updates with topic and source filters.',
        },
      },
      {
        category: 'security',
        text: {
          id: 'Panel Moderasi Internal (/admin) dilindungi validasi JWT Auth0 sisi server (JWKS) serta daftar pengelola resmi untuk meninjau laporan dan publikasi ringkasan.',
          en: 'Internal Moderation Console (/admin) protected by server-side Auth0 JWKS JWT verification and allowlisted moderators.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Halaman Piagam Ekologi (/charter) yang memuat prinsip perlindungan seluruh makhluk hidup, etika data lingkungan, dan transparansi pengelolaan ekosistem vz.gay.',
          en: 'Ecological Charter (/charter) detailing living-beings protection principles, environmental data ethics, and vz.gay governance.',
        },
      },
    ],
  },
  {
    version: 'v0.6.0-alpha',
    date: '2026-11-18',
    channel: 'alpha',
    title: {
      id: 'Portal Komunitas Aksi Hijau, Paspor Hijau PNG & Link-in-Bio',
      en: 'Green Community Portal, Downloadable Eco-Passport PNG & Link-in-Bio',
    },
    summary: {
      id: 'Transformasi VZ Green menjadi ruang komunitas kolaboratif dengan linimasa momen alam, Paspor Hijau yang dapat diunduh sebagai kartu PNG, obrolan Lounge, peta aksi, dan tantangan mingguan.',
      en: 'Expanded VZ Green into a collaborative community space with field moments feed, downloadable PNG Eco-Passport cards, volunteer Lounge chat, action map, and weekly challenges.',
    },
    highlights: [
      {
        category: 'feature',
        text: {
          id: 'Portal Komunitas (/community) berisi Linimasa Momen Alam, Direktori Relawan, Papan Peringkat Poin Eko, Ruang Obrolan Lounge, Peta Sebaran Aksi Nusantara, dan Tantangan Mingguan.',
          en: 'Community Portal (/community) with Field Moments Feed, Volunteer Directory, Eco-Points Leaderboard, Lounge Chat, Nusantara Action Map, and Weekly Challenges.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Generator Kartu Paspor Hijau PNG resolusi tinggi berbasis Canvas serta profil Link-in-Bio (/u/<handle>) dengan tautan sosial dan daftar kontribusi.',
          en: 'High-resolution Canvas PNG Eco-Passport card generator and Link-in-Bio volunteer profiles (/u/<handle>).',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Skema Cloudflare D1 komunitas (community_profiles, community_moments, community_lounge_messages, community_challenge_joins) dengan dukungan Cloudflare R2 untuk unggahan foto.',
          en: 'Community Cloudflare D1 tables and Cloudflare R2 media integration for field photo uploads.',
        },
      },
    ],
  },
  {
    version: 'v0.5.0-alpha',
    date: '2026-11-10',
    channel: 'alpha',
    title: {
      id: 'Katalog Konservasi Nusantara, Ikrar Dukungan & Meja Pelaporan Ekologi',
      en: 'Indonesian Conservation Catalog, Stewardship Pledges & Ecological Reporting Desk',
    },
    summary: {
      id: 'Peluncuran direktori spesies endemik dan habitat kritis Indonesia berstandar IUCN bersama kanal pelaporan aman untuk kekejaman hewan dan perusakan lingkungan.',
      en: 'Released the IUCN-aligned Indonesian endangered species and habitat catalog alongside a confidential reporting desk for animal cruelty and ecological harm.',
    },
    highlights: [
      {
        category: 'feature',
        text: {
          id: 'Katalog Konservasi (/conservation) mencakup flora, fauna endemik, dan habitat kritis Indonesia lengkap dengan status IUCN, ikrar dukungan warga, serta catatan lapangan.',
          en: 'Conservation Catalog (/conservation) covering Indonesian flora, endemic fauna, and critical habitats with IUCN status, citizen pledges, and field notes.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Meja Pelaporan Ekologi (/report) untuk melaporkan kekejaman hewan, perdagangan satwa dilindungi, dan pencemaran dengan dukungan nomor tiket pelacakan.',
          en: 'Ecological Reporting Desk (/report) with ticket tracking for reporting animal cruelty, illegal wildlife trade, and habitat destruction.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Halaman Aksi Relawan (/actions) untuk menemukan dan bergabung pada kegiatan penanaman mangrove, reboisasi, dan pembersihan pesisir lintas wilayah.',
          en: 'Volunteer Actions hub (/actions) for discovering and joining regional mangrove planting, reforestation, and coastal cleanup initiatives.',
        },
      },
    ],
  },
  {
    version: 'v0.4.0-alpha',
    date: '2026-11-02',
    channel: 'alpha',
    title: {
      id: 'Kalkulator Jejak Karbon Harian Nusantara & Sensor Udara Real-Time',
      en: 'Daily Nusantara Carbon Footprint Calculator & Real-Time Air Quality',
    },
    summary: {
      id: 'Rilis awal pelacak emisi karbon harian yang disesuaikan dengan faktor jaringan listrik PLN regional Indonesia, ekspor CSV, dan pemantauan kualitas udara Open-Meteo.',
      en: 'Initial release of the daily carbon footprint tracker calibrated to Indonesian regional electricity grids, CSV history export, and Open-Meteo live air quality.',
    },
    highlights: [
      {
        category: 'feature',
        text: {
          id: 'Kalkulator jejak karbon (/carbon) mencakup 4 kategori (Transportasi, Energi Listrik PLN regional, Pola Makan, Sampah & Konsumsi) dengan ekspor riwayat CSV.',
          en: '4-category carbon calculator (/carbon) covering transport, regional PLN grid electricity, diet, and waste with CSV history export.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Integrasi data kualitas udara dan polutan (PM2.5, PM10, AQI) serta tren CO2 atmosfer global secara langsung tanpa kunci API berbayar.',
          en: 'Live air quality (PM2.5, PM10, AQI) and atmospheric CO2 trend integration using open telemetry sources.',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Penyimpanan hibrida: sinkronisasi otomatis ke Cloudflare D1 (/api/carbon) dengan fallback penyimpanan lokal browser saat luring atau mode tamu.',
          en: 'Hybrid persistence syncing to Cloudflare D1 (/api/carbon) with automatic browser local fallback for offline and guest sessions.',
        },
      },
    ],
  },
  {
    version: 'v0.3.0-dev',
    date: '2026-10-24',
    channel: 'dev',
    title: {
      id: 'Integrasi Awal Auth0 SSO (accounts.vz.gay) & Mode Tamu Tanpa Hambatan',
      en: 'Initial Auth0 SSO Integration (accounts.vz.gay) & Frictionless Guest Mode',
    },
    summary: {
      id: 'Menghubungkan autentikasi terpadu lintas layanan ekosistem vz.gay sambil tetap menjaga akses terbuka bagi pengunjung yang memilih berpartisipasi sebagai tamu.',
      en: 'Connected unified vz.gay ecosystem authentication while preserving open access for visitors participating in guest mode.',
    },
    highlights: [
      {
        category: 'security',
        text: {
          id: 'Integrasi SDK @auth0/auth0-react menuju domain kustom accounts.vz.gay untuk login dan pendaftaran akun tunggal vz.gay.',
          en: 'Integrated @auth0/auth0-react targeting the custom accounts.vz.gay tenant for unified vz.gay sign-in and sign-up.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Mode Tamu (Guest Alias) lokal agar pengunjung dapat langsung mencoba kalkulator karbon, ikrar konservasi, dan aksi tanpa wajib membuat akun.',
          en: 'Local Guest Alias mode enabling immediate use of carbon tracking, conservation pledges, and volunteer actions without mandatory sign-up.',
        },
      },
    ],
  },
  {
    version: 'v0.2.0-dev',
    date: '2026-10-16',
    channel: 'dev',
    title: {
      id: 'Sistem Desain Editorial Dwibahasa (ID/EN) & Tema Terang/Gelap',
      en: 'Bilingual (ID/EN) Editorial Design System & Light/Dark Theme Engine',
    },
    summary: {
      id: 'Penyusunan fondasi tipografi Plus Jakarta Sans + Inter, dukungan penuh Bahasa Indonesia dan Inggris, serta palet warna kontras tinggi untuk mode terang maupun gelap.',
      en: 'Established Plus Jakarta Sans + Inter typography, full Indonesian/English localization, and accessible high-contrast light and dark palettes.',
    },
    highlights: [
      {
        category: 'improvement',
        text: {
          id: 'Implementasi sistem tema adaptif (Ikuti Sistem, Terang, Gelap) dengan pencegahan flicker sebelum render pertama pada index.html.',
          en: 'Implemented adaptive theme engine (System, Light, Dark) with pre-paint flash prevention in index.html.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Arsitektur lokalisasi dwibahasa ID/EN dan router berbasis path bersih (History API) dengan lazy-loading setiap halaman modul.',
          en: 'Bilingual ID/EN localization architecture and clean History API path routing with per-route code splitting.',
        },
      },
    ],
  },
  {
    version: 'v0.1.0-dev',
    date: '2026-10-08',
    channel: 'dev',
    title: {
      id: 'Inisiasi Proyek VZ Green (green.vz.gay) pada Cloudflare Pages & Workers',
      en: 'Project Inception: VZ Green (green.vz.gay) on Cloudflare Pages & Workers',
    },
    summary: {
      id: 'Pembangunan kerangka awal aplikasi web VZ Green dengan React, TypeScript, Vite, Tailwind CSS, dan Cloudflare Pages Functions + D1 SQLite.',
      en: 'Bootstrapped the VZ Green web platform using React, TypeScript, Vite, Tailwind CSS, and Cloudflare Pages Functions + D1 SQLite.',
    },
    highlights: [
      {
        category: 'infrastructure',
        text: {
          id: 'Struktur proyek SPA Vite + TypeScript dengan Cloudflare Pages Functions (/functions/api/*) dan skema awal basis data D1 (vz_green_db).',
          en: 'Scaffolded Vite + TypeScript SPA with Cloudflare Pages Functions (/functions/api/*) and initial D1 database schema (vz_green_db).',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Beranda awal (HomeView), bilah navigasi responsif, dan penyelarasan identitas layanan hijau di bawah ekosistem vz.gay.',
          en: 'Created initial landing page, responsive navigation bar, and green-service positioning within the vz.gay ecosystem.',
        },
      },
    ],
  },
];

export const STABLE_ROADMAP_ITEMS: StableRoadmapItem[] = [
  {
    id: 'audit-a11y',
    title: {
      id: 'Audit Aksesibilitas WCAG 2.1 AA & Navigasi Papan Ketik Penuh',
      en: 'WCAG 2.1 AA Accessibility Audit & Complete Keyboard Navigation',
    },
    detail: {
      id: 'Verifikasi kontras, pembaca layar, dan fokus modal di seluruh 9 rute utama.',
      en: 'Contrast, screen-reader landmarks, and focus-trap verification across all 9 public routes.',
    },
  },
  {
    id: 'verified-badges',
    title: {
      id: 'Verifikasi Mitra Konservasi & Laporan Dampak Kuartalan Publik',
      en: 'Verified Conservation Partners & Public Quarterly Impact Digest',
    },
    detail: {
      id: 'Penandaan organisasi lingkungan terverifikasi serta arsip terbuka capaian kolektif komunitas.',
      en: 'Verified partner sign-offs and an open archive of collective community ecological milestones.',
    },
  },
  {
    id: 'stable-api',
    title: {
      id: 'Stabilitas API Publik & Rilis Produksi v1.0.0-stable',
      en: 'Public API Freeze & v1.0.0-stable Production Release',
    },
    detail: {
      id: 'Penguncian skema ekspor data terbuka, dokumentasi kontributor, dan pemantauan SLA Cloudflare Edge.',
      en: 'Frozen open-data export schemas, contributor guide, and Cloudflare Edge uptime monitoring.',
    },
  },
];

export function formatChangelogDate(isoDate: string, lang: Language): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}
