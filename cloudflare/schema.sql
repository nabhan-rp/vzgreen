-- Cloudflare D1 Schema for VZ Green (green.vz.gay)
-- Jalankan migrasi: npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/schema.sql

CREATE TABLE IF NOT EXISTS carbon_logs (
  id TEXT PRIMARY KEY,
  actor_key TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('guest', 'sso')),
  display_name TEXT NOT NULL DEFAULT 'Guest',
  log_date TEXT NOT NULL,
  transport_kg REAL NOT NULL DEFAULT 0,
  energy_kg REAL NOT NULL DEFAULT 0,
  food_kg REAL NOT NULL DEFAULT 0,
  waste_kg REAL NOT NULL DEFAULT 0,
  total_kg REAL NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_carbon_logs_actor_date
  ON carbon_logs (actor_key, log_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS conservation_pledges (
  id TEXT PRIMARY KEY,
  species_id TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  supporter_name TEXT NOT NULL DEFAULT 'Sahabat Alam',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(species_id, actor_key)
);

CREATE INDEX IF NOT EXISTS idx_conservation_pledges_species
  ON conservation_pledges (species_id);

CREATE TABLE IF NOT EXISTS green_actions (
  id TEXT PRIMARY KEY,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('reforestation', 'marine', 'zero_waste', 'wildlife')),
  region TEXT NOT NULL,
  event_date TEXT NOT NULL,
  organizer TEXT NOT NULL,
  target_volunteers INTEGER NOT NULL DEFAULT 50,
  current_volunteers INTEGER NOT NULL DEFAULT 1,
  description_id TEXT NOT NULL,
  description_en TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'ongoing', 'completed')),
  created_by_actor TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS action_participants (
  id TEXT PRIMARY KEY,
  action_id TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(action_id, actor_key),
  FOREIGN KEY (action_id) REFERENCES green_actions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ecology_reports (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN (
    'animal_cruelty',
    'illegal_wildlife_trade',
    'habitat_destruction',
    'pollution_waste',
    'vz_ecosystem_content'
  )),
  urgency TEXT NOT NULL CHECK (urgency IN ('standard', 'high', 'critical')),
  location_text TEXT NOT NULL,
  target_url TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  reporter_contact TEXT NOT NULL DEFAULT '',
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  evidence_keys_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'reviewing', 'escalated', 'resolved')),
  public_note TEXT NOT NULL DEFAULT '',
  is_public_digest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ecology_reports_ref
  ON ecology_reports (reference_code);

-- Seed awal aksi komunitas lingkungan hidup VZ Green
INSERT OR IGNORE INTO green_actions (
  id, title_id, title_en, category, region, event_date, organizer,
  target_volunteers, current_volunteers, description_id, description_en, status, created_by_actor
) VALUES
  (
    'act-mangrove-demak',
    'Penanaman 2.500 Bibit Mangrove Pesisir Utara Jawa',
    'Planting 2,500 Coastal Mangrove Saplings in North Java',
    'marine',
    'Demak & Semarang, Jawa Tengah',
    '2026-12-14',
    'Koalisi Pesisir Hijau · VZ Green',
    120,
    84,
    'Aksi penanaman Rhizophora untuk menahan abrasi pesisir, memulihkan ekosistem kepiting bakau, dan menyerap karbon biru bersama warga pesisir.',
    'Community Rhizophora planting drive to halt coastal erosion, restore estuarine biodiversity, and sequester blue carbon alongside local fishermen.',
    'open',
    'system'
  ),
  (
    'act-orangutan-corridor',
    'Restorasi Koridor Pohon Pakan Orangutan Kalimantan',
    'Bornean Orangutan Native Food-Tree Corridor Restoration',
    'reforestation',
    'Ketapang, Kalimantan Barat',
    '2026-12-21',
    'Relawan Rimba Borneo · VZ Green',
    80,
    62,
    'Penanaman bibit pohon buah hutan lokal (durian hutan, ara, dan meranti) guna menyambung kembali jalur jelajah aman satwa arboreal.',
    'Replanting native forest fruit trees (wild durian, figs, and dipterocarps) to reconnect fragmented canopy corridors for arboreal wildlife.',
    'open',
    'system'
  ),
  (
    'act-urban-zerowaste',
    'Audit Sampah Plastik & Lokakarya Kompos Warga Kota',
    'Urban Plastic Audit & Neighborhood Composting Workshop',
    'zero_waste',
    'Bandung & Jabodetabek (Hibrida)',
    '2026-12-08',
    'Lingkar Nol Sampah Nusantara',
    150,
    109,
    'Pemetaan jejak kemasan sekali pakai rumah tangga, praktik bank sampah terpilah, dan pelatihan komposter anaerob skala apartemen/rumah.',
    'Household single-use packaging audit, neighborhood waste-bank onboarding, and compact composting practice for urban apartments and homes.',
    'ongoing',
    'system'
  ),
  (
    'act-rescue-satwa',
    'Patroli Edukasi Perlindungan Satwa & Bebas Kekejaman Hewan',
    'Animal Welfare Education & Anti-Cruelty Protection Patrol',
    'wildlife',
    'Yogyakarta & Daring Nasional',
    '2026-12-19',
    'Jaringan Sahabat Satwa · galbay',
    100,
    71,
    'Kampanye sterilisasi manusiawi, pelaporan perdagangan satwa dilindungi di ruang digital, dan edukasi perluasan piagam anti-kekerasan makhluk hidup.',
    'Humane companion-animal welfare campaign, digital wildlife-trafficking watch, and public education on the expanded all-beings non-violence charter.',
    'open',
    'system'
  );

-- Artikel edukasi konservasi yang dipublikasikan oleh pengguna login Auth0 SSO
CREATE TABLE IF NOT EXISTS conservation_articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  species_tag TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'education',
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  author_actor_key TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_conservation_articles_created
  ON conservation_articles (created_at DESC);

-- Profil spesies / habitat dilindungi tambahan kiriman komunitas Auth0 SSO
CREATE TABLE IF NOT EXISTS community_species (
  id TEXT PRIMARY KEY,
  scientific_name TEXT NOT NULL,
  common_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CR', 'EN', 'VU', 'KEY_HABITAT')),
  region TEXT NOT NULL,
  population TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  threats_json TEXT NOT NULL DEFAULT '[]',
  protection_steps_json TEXT NOT NULL DEFAULT '[]',
  image_url TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  author_actor_key TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_species_created
  ON community_species (created_at DESC);

-- Komentar & balasan berjenjang (nested threaded comments) pada spesies dan artikel
CREATE TABLE IF NOT EXISTS conservation_comments (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('species', 'article')),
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
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_conservation_comments_target
  ON conservation_comments (target_type, target_id, created_at ASC);

CREATE TABLE IF NOT EXISTS comment_likes (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(comment_id, actor_key),
  FOREIGN KEY (comment_id) REFERENCES conservation_comments(id) ON DELETE CASCADE
);

-- Portal Komunitas VZ Green (Paspor Hijau, Linimasa, Ruang Obrolan, Peta Pin Nusantara, Tantangan)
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


