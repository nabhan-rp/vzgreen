# Panduan Deploy VZ Green (`green.vz.gay`) ke Cloudflare Workers

VZ Green menggunakan arsitektur **Cloudflare Workers + Static Assets** (`wrangler.toml`) sehingga frontend SPA (`dist/`) dan seluruh backend API (`/api/*`) berjalan dalam **1 Worker terpadu** (tidak memakai Cloudflare Pages).

## 1. Siapkan Resource Cloudflare (D1, KV, dan R2)

```bash
# 1. Buat database D1
npx wrangler d1 create vz_green_db

# 2. Buat namespace KV untuk cache edge
npx wrangler kv namespace create GREEN_KV

# 3. Buat bucket R2 untuk bukti foto laporan ekologi & satwa
npx wrangler r2 bucket create vz-green-evidence
```

Salin `database_id` (D1) dan `id` (KV) yang dihasilkan ke dalam `wrangler.toml`.

## 2. Migrasi Skema Database D1

```bash
npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/schema.sql
```

## 3. Pasang Secret Cloudflare Turnstile

Simpan Secret Key Turnstile khusus di sisi server Worker (jangan pernah menaruhnya di `wrangler.toml` atau variabel `VITE_*`):

```bash
npx wrangler secret put TURNSTILE_SECRET_KEY
```

## 4. Build & Deploy Worker

```bash
npm run build
npx wrangler deploy
```

## 5. Routing `green.vz.gay/*` via Workers Route (Hemat Kuota DNS)

`wrangler.toml` sudah dikonfigurasi menggunakan **Workers Route** (`pattern = "green.vz.gay/*"`, `zone_name = "vz.gay"`) sehingga langsung memanfaatkan record wildcard `*.vz.gay` (`AAAA 100::`) yang sudah ada tanpa memakai Custom Domain dan tanpa menambah record DNS baru pada batas 200 DNS Free Plan. Setelah route aktif, ubah `ALLOW_WORKERS_DEV_DIRECT = "false"` di `wrangler.toml` bila ingin menutup akses langsung via `*.workers.dev`.
