-- Migrasi Non-Destruktif Visibilitas 3-Tingkat Paspor Hijau (Privat / Unlisted / Publik)
-- Jalankan pada Cloudflare D1 produksi bila tabel community_profiles sudah ada sebelumnya:
-- npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/migrate_2026_passport_visibility.sql

ALTER TABLE community_profiles
  ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'
  CHECK (visibility IN ('private', 'unlisted', 'public'));

ALTER TABLE community_profiles
  ADD COLUMN share_token TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_community_profiles_visibility_points
  ON community_profiles (visibility, eco_points DESC, updated_at DESC);

-- Pastikan 4 profil contoh bawaan tetap tampil publik di Direktori Relawan
UPDATE community_profiles
SET visibility = 'public'
WHERE handle IN ('rimba.kalimantan', 'pesisir.derawan', 'komuter.hijau', 'sahabat.wallacea');
