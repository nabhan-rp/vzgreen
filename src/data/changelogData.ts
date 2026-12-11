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

export const CURRENT_APP_VERSION = 'v0.10.0-beta';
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
      id: 'Fondasi awal platform, desain antarmuka, dan purwarupa fitur utama.',
      en: 'Initial platform foundation, interface design, and early core prototypes.',
    },
    accentClass: 'text-slate-600 dark:text-slate-400',
  },
  alpha: {
    label: { id: 'Alpha', en: 'Alpha' },
    description: {
      id: 'Modul inti mulai aktif untuk uji coba publik dengan iterasi fitur cepat.',
      en: 'Core modules live for early public testing under rapid feature iteration.',
    },
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  beta: {
    label: { id: 'Beta', en: 'Beta' },
    description: {
      id: 'Siap dipakai publik luas dengan fokus privasi, Akun VZ terpadu, dan penyempurnaan pengalaman pengguna.',
      en: 'Publicly ready with focus on privacy protection, unified VZ Account sign-in, and UX polish.',
    },
    accentClass: 'text-emerald-700 dark:text-emerald-400',
  },
  stable: {
    label: { id: 'Stable', en: 'Stable' },
    description: {
      id: 'Rilis produksi penuh v1.0.0 dengan audit aksesibilitas, mitra terverifikasi, dan layanan data terbuka.',
      en: 'Full v1.0.0 production milestone with accessibility audit, verified partners, and open data exports.',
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
    version: 'v0.10.0-beta',
    date: '2026-12-09',
    channel: 'beta',
    title: {
      id: 'Migrasi ke Akun VZ Mandiri, Integrasi Dasbor myaccount.vz.gay & Bahasa Publik Lebih Ramah',
      en: 'Migration to Native VZ Account, myaccount.vz.gay Dashboard Integration & Clearer Public Copy',
    },
    summary: {
      id: 'VZ Green kini terhubung langsung dengan sistem Akun VZ mandiri (accounts.vz.gay) dan menampilkan ringkasan aktivitas hijau pengguna di myaccount.vz.gay tanpa kehilangan riwayat catatan lama.',
      en: 'VZ Green now connects directly to the native VZ Account system (accounts.vz.gay) and surfaces user green activity summaries on myaccount.vz.gay while keeping all legacy records intact.',
    },
    highlights: [
      {
        category: 'security',
        text: {
          id: 'Peralihan autentikasi penuh ke Akun VZ mandiri (accounts.vz.gay) dengan penyimpanan sesi aman di memori dan perlindungan kesinambungan riwayat catatan karbon, ikrar konservasi, aksi hijau, serta profil komunitas milik pengguna lama.',
          en: 'Full sign-in migration to native VZ Account (accounts.vz.gay) with secure in-memory sessions and seamless continuity for all existing carbon logs, conservation pledges, green actions, and community profiles.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Integrasi ringkasan aktivitas VZ Green secara baca-saja ke dasbor pusat Akun VZ (myaccount.vz.gay), mencakup jumlah aksi hijau, ikrar konservasi, catatan karbon, dan waktu aktivitas terakhir.',
          en: 'Read-only VZ Green activity summary integration for the central VZ Account dashboard (myaccount.vz.gay), displaying green actions, conservation pledges, carbon logs, and latest activity time.',
        },
      },
      {
        category: 'improvement',
        text: {
          id: 'Tombol profil di bilah atas kini mengarah langsung ke myaccount.vz.gay serta seluruh teks antarmuka publik disederhanakan agar mudah dipahami tanpa istilah teknis.',
          en: 'Top-bar profile button now links directly to myaccount.vz.gay and all public interface copy has been refined into clear, everyday language.',
        },
      },
    ],
  },
  {
    version: 'v0.9.0-beta',
    date: '2026-12-01',
    channel: 'beta',
    title: {
      id: 'Identitas Ikon VZ Green, Optimasi Indeks Pencarian & AI, dan Halaman Changelog',
      en: 'Bespoke VZ Green Brand Icon Suite, Search & AI Discoverability, and Changelog',
    },
    summary: {
      id: 'Pembaruan menyeluruh pada identitas visual tab browser, ketahanan sesi akun, kesiapan indeksasi mesin pencari maupun crawler AI, serta publikasi rekam jejak pengembangan bertahap.',
      en: 'Comprehensive upgrade covering custom browser icon identity, account session resilience, search and AI discoverability, and a public versioned changelog.',
    },
    highlights: [
      {
        category: 'feature',
        text: {
          id: 'Ikon dan favicon khusus VZ Green (monogram VZ berpadu daun emerald modern) hadir di tab browser, ikon layar beranda ponsel, bilah navigasi, dan jendela masuk akun.',
          en: 'Custom VZ Green monogram + emerald leaf brand icon suite deployed across browser tabs, mobile home screens, top navigation, and sign-in modal.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Halaman Rekam Jejak Pengembangan (/changelog) dengan tahapan versi (dev, alpha, beta, stable), penyaring kanal & kategori, dan tautan versi aktif pada footer.',
          en: 'Public Changelog (/changelog) featuring staged channels (dev, alpha, beta, stable), interactive channel/category filters, and version link in the footer.',
        },
      },
      {
        category: 'improvement',
        text: {
          id: 'Fitur migrasi 1-klik untuk memindahkan riwayat catatan karbon dari mode tamu ke Akun VZ setelah masuk, disertai pemulihan sesi dan pesan kendala dwibahasa.',
          en: '1-click migration to move guest carbon logs into a signed-in VZ Account, paired with smoother session recovery and bilingual error guidance.',
        },
      },
      {
        category: 'improvement',
        text: {
          id: 'Sinkronisasi judul halaman, deskripsi, dan kartu pratinjau aplikasi pesan/media sosial per rute lengkap dengan direktori layanan ekosistem vz.gay termasuk tautan pendek imy.li/<slug>.',
          en: 'Per-route page titles, descriptions, and social/chat preview cards plus an ecosystem service directory covering vz.gay services and imy.li/<slug> shortlinks.',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Penyediaan berkas indeksasi AI dwibahasa (/llms.txt, /llms-full.txt, /llvm.txt, dan varian tanpa ekstensi), peta situs 9 rute dwibahasa, serta kebijakan privasi perayapan.',
          en: 'Published bilingual AI discovery index files (/llms.txt, /llms-full.txt, /llvm.txt, and extensionless variants), a 9-route bilingual sitemap, and crawler privacy boundaries.',
        },
      },
      {
        category: 'security',
        text: {
          id: 'Perlindungan sesi akun tetap tersimpan di memori sesi aktif saja, validasi alamat kembali ke halaman asal yang aman, serta perlindungan otomatis agar tautan Paspor Hijau rahasia tidak terindeks mesin pencari.',
          en: 'Enforced in-memory account session handling, safe same-site return navigation, and automatic search-engine exclusion for private/unlisted Eco-Passport links.',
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
          id: 'Visibilitas Paspor Hijau 3-tingkat (Privat bawaan, Unlisted dengan tautan rahasia yang dapat direset, dan Publik). Profil Privat & Unlisted disembunyikan otomatis dari Direktori, Beranda, dan Papan Peringkat.',
          en: '3-tier Eco-Passport visibility (Private default, Unlisted with a resettable secret link, and Public), automatically hiding Private & Unlisted profiles from Directory, Home, and Leaderboard.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Kartu Label Emisi Pangan gaya Nutrition Facts lengkap dengan 3 preset cepat, tombol beralih ke mode manual, pilihan 4 waktu makan Nusantara, dan input gramasi bahan pangan.',
          en: 'Nutrition-Facts-style Food Emissions Card with 3 quick presets, manual override toggle, 4 Nusantara mealtime selectors, and per-ingredient gram inputs.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Grafik Tren Jejak Karbon otomatis untuk rentang 7h, 14h, 30h, 90h, dan Lifetime dengan penanda kecukupan data, garis target 6,5 kg CO2e, rincian 4 kategori, dan celah garis saat ada hari tanpa catatan.',
          en: 'Automated 7d, 14d, 30d, 90d, and Lifetime carbon trend chart featuring data-sufficiency indicators, 6.5 kg CO2e target line, 4-category breakdown toggle, and honest gaps on unlogged dates.',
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
          id: 'Panel Moderasi Internal (/admin) dengan verifikasi akun peninjau resmi untuk meninjau laporan dan menerbitkan ringkasan publik tanpa data pribadi pelapor.',
          en: 'Internal Moderation Console (/admin) protected by official reviewer verification for triaging reports and publishing anonymized public summaries.',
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
          id: 'Generator Kartu Paspor Hijau PNG resolusi tinggi serta profil Link-in-Bio (/u/<handle>) dengan tautan sosial dan daftar kontribusi.',
          en: 'High-resolution PNG Eco-Passport card generator and Link-in-Bio volunteer profiles (/u/<handle>).',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Penyimpanan basis data komunitas dan ruang unggahan foto lapangan terkompresi untuk momen relawan.',
          en: 'Dedicated community storage and compressed field-photo hosting for volunteer moments.',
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
      id: 'Rilis awal pelacak emisi karbon harian yang disesuaikan dengan faktor jaringan listrik PLN regional Indonesia, ekspor CSV, dan pemantauan kualitas udara langsung.',
      en: 'Initial release of the daily carbon footprint tracker calibrated to Indonesian regional electricity grids, CSV history export, and live air quality monitoring.',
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
          id: 'Integrasi data kualitas udara dan polutan (PM2.5, PM10, AQI) serta tren CO2 atmosfer global secara langsung.',
          en: 'Live air quality (PM2.5, PM10, AQI) and atmospheric CO2 trend integration using open telemetry sources.',
        },
      },
      {
        category: 'infrastructure',
        text: {
          id: 'Penyimpanan hibrida dengan sinkronisasi otomatis ke server dan cadangan perangkat saat luring atau dalam mode tamu.',
          en: 'Hybrid persistence syncing automatically with server storage plus local device fallback for offline and guest sessions.',
        },
      },
    ],
  },
  {
    version: 'v0.3.0-dev',
    date: '2026-10-24',
    channel: 'dev',
    title: {
      id: 'Integrasi Awal Akun Terpadu (accounts.vz.gay) & Mode Tamu Tanpa Hambatan',
      en: 'Initial Unified Account Integration (accounts.vz.gay) & Frictionless Guest Mode',
    },
    summary: {
      id: 'Menghubungkan autentikasi terpadu lintas layanan ekosistem vz.gay sambil tetap menjaga akses terbuka bagi pengunjung yang memilih berpartisipasi sebagai tamu.',
      en: 'Connected unified vz.gay ecosystem sign-in while preserving open access for visitors participating in guest mode.',
    },
    highlights: [
      {
        category: 'security',
        text: {
          id: 'Koneksi awal ke portal accounts.vz.gay agar warga ekosistem vz.gay dapat masuk dengan satu akun terpadu.',
          en: 'Initial connection to accounts.vz.gay enabling unified vz.gay ecosystem sign-in.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Mode Tamu (Nama Tampilan Lokal) agar pengunjung dapat langsung mencoba kalkulator karbon, ikrar konservasi, dan aksi tanpa wajib membuat akun.',
          en: 'Guest Mode enabling immediate use of carbon tracking, conservation pledges, and volunteer actions without mandatory sign-up.',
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
      id: 'Penyusunan fondasi tipografi Plus Jakarta Sans + DM Sans, dukungan penuh Bahasa Indonesia dan Inggris, serta palet warna kontras tinggi untuk mode terang maupun gelap.',
      en: 'Established Plus Jakarta Sans + DM Sans typography, full Indonesian/English localization, and accessible high-contrast light and dark palettes.',
    },
    highlights: [
      {
        category: 'improvement',
        text: {
          id: 'Implementasi sistem tema adaptif (Ikuti Sistem, Terang, Gelap) yang mulus tanpa kedipan layar saat berpindah halaman.',
          en: 'Implemented smooth adaptive theme engine (System, Light, Dark) without screen flicker on load.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Dukungan penuh dwibahasa ID/EN serta navigasi antarhalaman cepat untuk setiap modul utama.',
          en: 'Full bilingual ID/EN localization and fast client-side navigation across every core module.',
        },
      },
    ],
  },
  {
    version: 'v0.1.0-dev',
    date: '2026-10-08',
    channel: 'dev',
    title: {
      id: 'Inisiasi Platform VZ Green (green.vz.gay)',
      en: 'Project Inception: VZ Green (green.vz.gay)',
    },
    summary: {
      id: 'Pembangunan kerangka awal aplikasi web VZ Green beserta struktur layanan, beranda utama, dan basis data ekologi.',
      en: 'Bootstrapped the VZ Green web platform with its core layout, home page, and ecological data foundation.',
    },
    highlights: [
      {
        category: 'infrastructure',
        text: {
          id: 'Penyusunan kerangka aplikasi web modern dan basis data awal untuk pencatatan aktivitas ekologi komunitas.',
          en: 'Scaffolded the modern web platform and initial database structure for community ecological records.',
        },
      },
      {
        category: 'feature',
        text: {
          id: 'Beranda awal, bilah navigasi responsif, dan penyelarasan identitas layanan hijau di bawah ekosistem vz.gay.',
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
      id: 'Stabilitas Data Terbuka & Rilis Produksi v1.0.0-stable',
      en: 'Open Data Stability & v1.0.0-stable Production Release',
    },
    detail: {
      id: 'Penguncian format ekspor data terbuka, panduan kontributor, dan pemantauan keandalan layanan berkelanjutan.',
      en: 'Frozen open-data export formats, contributor guide, and continuous service reliability monitoring.',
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
