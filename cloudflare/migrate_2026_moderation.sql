-- Migrasi D1 tambahan untuk kolom moderasi publik & catatan tim pada tabel ecology_reports yang sudah ada.
-- Jalankan SEKALI pada database produksi yang sudah dibuat sebelumnya:
--   npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/migrate_2026_moderation.sql

ALTER TABLE ecology_reports ADD COLUMN public_note TEXT NOT NULL DEFAULT '';
ALTER TABLE ecology_reports ADD COLUMN is_public_digest INTEGER NOT NULL DEFAULT 0;
