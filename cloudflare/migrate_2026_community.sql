-- Migrasi Portal Komunitas VZ Green (green.vz.gay/community)
-- Jalankan pada Cloudflare D1 produksi tanpa menghapus data lama:
-- npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/migrate_2026_community.sql

CREATE TABLE IF NOT EXISTS community_profiles (
  handle TEXT PRIMARY KEY,
  passport_code TEXT NOT NULL UNIQUE,
  actor_key TEXT NOT NULL UNIQUE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('guest', 'sso')),
  display_name TEXT NOT NULL,
  avatar_url TEXT NOT NULL DEFAULT '',
  role_badge TEXT NOT NULL DEFAULT 'Relawan Lapangan',
  region TEXT NOT NULL DEFAULT 'Indonesia',
  bio TEXT NOT NULL DEFAULT '',
  links_json TEXT NOT NULL DEFAULT '[]',
  eco_points INTEGER NOT NULL DEFAULT 25,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'unlisted', 'public')),
  share_token TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_profiles_points
  ON community_profiles (eco_points DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_profiles_visibility_points
  ON community_profiles (visibility, eco_points DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  author_actor_key TEXT NOT NULL,
  author_type TEXT NOT NULL CHECK (author_type IN ('guest', 'sso')),
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL DEFAULT '',
  author_avatar TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'field_moment' CHECK (category IN ('field_moment', 'wildlife', 'zero_waste', 'restoration', 'low_carbon')),
  location_label TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_posts_created
  ON community_posts (created_at DESC);

CREATE TABLE IF NOT EXISTS community_post_likes (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(post_id, actor_key),
  FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS community_post_comments (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  parent_id TEXT DEFAULT NULL,
  root_id TEXT DEFAULT NULL,
  depth INTEGER NOT NULL DEFAULT 0,
  author_actor_key TEXT NOT NULL,
  author_type TEXT NOT NULL CHECK (author_type IN ('guest', 'sso')),
  author_name TEXT NOT NULL,
  author_avatar TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (target_id) REFERENCES community_posts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_community_post_comments_target
  ON community_post_comments (target_id, created_at ASC);

CREATE TABLE IF NOT EXISTS community_post_comment_likes (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(comment_id, actor_key),
  FOREIGN KEY (comment_id) REFERENCES community_post_comments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS community_chat_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL CHECK (room_id IN ('umum-hijau', 'konservasi-satwa', 'aksi-lapangan', 'rendah-karbon')),
  author_actor_key TEXT NOT NULL,
  author_type TEXT NOT NULL CHECK (author_type IN ('guest', 'sso')),
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL DEFAULT '',
  author_avatar TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  reply_to_id TEXT DEFAULT NULL,
  reply_preview TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_chat_room_created
  ON community_chat_messages (room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS community_map_pins (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('reforestation', 'marine', 'wildlife', 'zero_waste', 'education')),
  province TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  summary TEXT NOT NULL,
  author_actor_key TEXT NOT NULL,
  author_type TEXT NOT NULL CHECK (author_type IN ('guest', 'sso')),
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_map_pins_created
  ON community_map_pins (created_at DESC);

CREATE TABLE IF NOT EXISTS community_challenge_claims (
  id TEXT PRIMARY KEY,
  challenge_id TEXT NOT NULL,
  week_key TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('guest', 'sso')),
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL DEFAULT 20,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(challenge_id, week_key, actor_key)
);

CREATE INDEX IF NOT EXISTS idx_community_challenge_week
  ON community_challenge_claims (week_key, created_at DESC);

-- Seed awal relawan, linimasa, ruang obrolan, dan pin sebaran aksi Nusantara
INSERT OR IGNORE INTO community_profiles (
  handle, passport_code, actor_key, actor_type, display_name, avatar_url,
  role_badge, region, bio, links_json, eco_points, visibility, share_token, created_at, updated_at
) VALUES
  (
    'rimba.kalimantan',
    'VZG-ECO-842109',
    'sso_seed_rimba_kalimantan',
    'sso',
    'Nadia Kusuma',
    '',
    'Penjaga Hutan',
    'Ketapang, Kalimantan Barat',
    'Koordinator pembibitan pohon pakan orangutan dan pencatat koridor gambut rakyat di pesisir barat Kalimantan.',
    '[{"label":"Portal VZ Green","url":"https://green.vz.gay/conservation"},{"label":"Catatan Konservasi","url":"https://green.vz.gay/feeds"}]',
    245,
    'public',
    'vzgSeedRimba842109kalim',
    '2026-11-24T08:15:00.000Z',
    '2026-11-30T06:00:00.000Z'
  ),
  (
    'pesisir.derawan',
    'VZG-ECO-519304',
    'sso_seed_pesisir_derawan',
    'sso',
    'Bagas Prawira',
    '',
    'Aktivis Pesisir',
    'Demak & Semarang, Jawa Tengah',
    'Fokus restorasi sabuk mangrove Rhizophora, pemantauan abrasi pesisir utara Jawa, dan edukasi karbon biru.',
    '[{"label":"Aksi Mangrove","url":"https://green.vz.gay/actions"}]',
    190,
    'public',
    'vzgSeedPesisir519304dm',
    '2026-11-25T10:30:00.000Z',
    '2026-11-29T14:20:00.000Z'
  ),
  (
    'komuter.hijau',
    'VZG-ECO-337812',
    'guest_seed_komuter_hijau',
    'guest',
    'Raka Sepeda',
    '',
    'Pejuang Rendah Karbon',
    'Bandung, Jawa Barat',
    'Berbagi tips komuter sepeda + KRL, kompos rumahan, dan penurunan konsumsi listrik AC bulanan.',
    '[{"label":"Kalkulator Karbon","url":"https://green.vz.gay/carbon"}]',
    135,
    'public',
    'vzgSeedKomuter337812bd',
    '2026-11-26T04:10:00.000Z',
    '2026-11-29T09:05:00.000Z'
  ),
  (
    'sahabat.wallacea',
    'VZG-ECO-704521',
    'sso_seed_sahabat_wallacea',
    'sso',
    'Sinta Mandagi',
    '',
    'Edukator Satwa',
    'Manado & Minahasa, Sulawesi Utara',
    'Mengajar literasi satwa endemik Wallacea di sekolah pesisir dan memantau keselamatan terumbu karang.',
    '[{"label":"Piagam Ekologi VZ","url":"https://green.vz.gay/charter"}]',
    165,
    'public',
    'vzgSeedWallacea704521m',
    '2026-11-27T07:40:00.000Z',
    '2026-11-30T03:15:00.000Z'
  );

INSERT OR IGNORE INTO community_posts (
  id, author_actor_key, author_type, author_name, author_handle, author_avatar,
  category, location_label, body, image_url, likes_count, created_at
) VALUES
  (
    'post-seed-mangrove-01',
    'sso_seed_pesisir_derawan',
    'sso',
    'Bagas Prawira',
    'pesisir.derawan',
    '',
    'restoration',
    'Pesisir Sayung, Demak',
    'Pagi ini tim relawan memeriksa 400 propagul Rhizophora mucronata yang ditanam dua bulan lalu. Tingkat hidup mencapai 86% setelah pemasangan ajir bambu penahan ombak.',
    '',
    18,
    '2026-11-29T02:30:00.000Z'
  ),
  (
    'post-seed-koridor-02',
    'sso_seed_rimba_kalimantan',
    'sso',
    'Nadia Kusuma',
    'rimba.kalimantan',
    '',
    'wildlife',
    'Ketapang, Kalimantan Barat',
    'Catatan lapangan: ditemukan 3 sarang baru orangutan Kalimantan di petak restorasi pohon ara liar. Menjaga koridor kanopi tanpa pembalakan langsung terasa dampaknya.',
    '',
    27,
    '2026-11-29T11:10:00.000Z'
  ),
  (
    'post-seed-kompos-03',
    'guest_seed_komuter_hijau',
    'guest',
    'Raka Sepeda',
    'komuter.hijau',
    '',
    'zero_waste',
    'Coblong, Bandung',
    'Minggu ketiga pakai ember komposter tumpuk di teras kos. Sampah organik dapur turun hampir 70% dan lindi cairnya sudah bisa dipakai menyiram tanaman cabai.',
    '',
    14,
    '2026-11-30T01:45:00.000Z'
  );

INSERT OR IGNORE INTO community_chat_messages (
  id, room_id, author_actor_key, author_type, author_name, author_handle, author_avatar,
  body, reply_to_id, reply_preview, created_at
) VALUES
  (
    'chat-seed-01',
    'umum-hijau',
    'sso_seed_rimba_kalimantan',
    'sso',
    'Nadia Kusuma',
    'rimba.kalimantan',
    '',
    'Selamat datang di Lounge Relawan VZ Green! Silakan perkenalkan daerah dan fokus pelestarian alam yang sedang kalian jalani.',
    NULL,
    '',
    '2026-11-29T07:00:00.000Z'
  ),
  (
    'chat-seed-02',
    'umum-hijau',
    'guest_seed_komuter_hijau',
    'guest',
    'Raka Sepeda',
    'komuter.hijau',
    '',
    'Halo dari Bandung! Baru coba Paspor Hijau dan ikut tantangan nol plastik minggu ini. Senang tamu juga bisa gabung diskusi.',
    'chat-seed-01',
    'Nadia Kusuma: Selamat datang di Lounge Relawan VZ Green!',
    '2026-11-29T07:18:00.000Z'
  ),
  (
    'chat-seed-03',
    'konservasi-satwa',
    'sso_seed_sahabat_wallacea',
    'sso',
    'Sinta Mandagi',
    'sahabat.wallacea',
    '',
    'Reminder: jika melihat perdagangan satwa dilindungi di marketplace atau medsos, kumpulkan tangkapan layar lalu kirim lewat kanal /report agar bisa ditindaklanjuti.',
    NULL,
    '',
    '2026-11-29T09:40:00.000Z'
  ),
  (
    'chat-seed-04',
    'aksi-lapangan',
    'sso_seed_pesisir_derawan',
    'sso',
    'Bagas Prawira',
    'pesisir.derawan',
    '',
    'Untuk penanaman mangrove Demak 14 Desember, kami masih butuh relawan dokumentasi foto dan logistik bibit. Info lengkap ada di /actions.',
    NULL,
    '',
    '2026-11-30T02:10:00.000Z'
  ),
  (
    'chat-seed-05',
    'rendah-karbon',
    'guest_seed_komuter_hijau',
    'guest',
    'Raka Sepeda',
    'komuter.hijau',
    '',
    'Tips cepat: naikkan suhu AC dari 21°C ke 25°C + mode kipas bisa memangkas sekitar 1,2–1,8 kg CO2e per hari berdasarkan grid Jawa-Bali.',
    NULL,
    '',
    '2026-11-30T04:05:00.000Z'
  );

INSERT OR IGNORE INTO community_map_pins (
  id, title, category, province, lat, lng, summary,
  author_actor_key, author_type, author_name, author_handle, created_at
) VALUES
  (
    'pin-seed-leuser',
    'Pemantauan Koridor Hutan Leuser',
    'wildlife',
    'Aceh & Sumatera Utara',
    3.58,
    97.45,
    'Pendataan pohon pakan satwa dan edukasi mitigasi konflik gajah-harimau bersama desa penyangga.',
    'sso_seed_rimba_kalimantan',
    'sso',
    'Nadia Kusuma',
    'rimba.kalimantan',
    '2026-11-26T08:00:00.000Z'
  ),
  (
    'pin-seed-demak',
    'Sabuk Mangrove Pesisir Utara',
    'marine',
    'Jawa Tengah',
    -6.89,
    110.63,
    'Penanaman 2.500 bibit Rhizophora dan pemasangan pemecah ombak bambu ramah ekosistem.',
    'sso_seed_pesisir_derawan',
    'sso',
    'Bagas Prawira',
    'pesisir.derawan',
    '2026-11-27T09:00:00.000Z'
  ),
  (
    'pin-seed-ketapang',
    'Pembibitan Pohon Buah Hutan Borneo',
    'reforestation',
    'Kalimantan Barat',
    -1.83,
    109.98,
    'Rumah bibit 1.200 anakan meranti, ara liar, dan durian hutan untuk penyambung kanopi.',
    'sso_seed_rimba_kalimantan',
    'sso',
    'Nadia Kusuma',
    'rimba.kalimantan',
    '2026-11-28T05:30:00.000Z'
  ),
  (
    'pin-seed-bandung',
    'Lingkar Kompos & Bank Sampah Kota',
    'zero_waste',
    'Jawa Barat',
    -6.91,
    107.61,
    'Titik kumpul edukasi kompos rumahan dan pengurangan plastik sekali pakai komunitas kampus.',
    'guest_seed_komuter_hijau',
    'guest',
    'Raka Sepeda',
    'komuter.hijau',
    '2026-11-28T13:15:00.000Z'
  ),
  (
    'pin-seed-bunaken',
    'Kelas Literasi Karang & Penyu Hijau',
    'education',
    'Sulawesi Utara',
    1.62,
    124.76,
    'Lokakarya bebas sampah plastik laut bagi pelajar pesisir dan penyelam relawan.',
    'sso_seed_sahabat_wallacea',
    'sso',
    'Sinta Mandagi',
    'sahabat.wallacea',
    '2026-11-29T06:20:00.000Z'
  ),
  (
    'pin-seed-rajaampat',
    'Patroli Padang Lamun & Terumbu Papua',
    'marine',
    'Papua Barat Daya',
    -0.55,
    130.52,
    'Pemantauan kesehatan padang lamun penyimpan karbon biru dan kawasan asuhan penyu.',
    'sso_seed_sahabat_wallacea',
    'sso',
    'Sinta Mandagi',
    'sahabat.wallacea',
    '2026-11-30T01:00:00.000Z'
  );
