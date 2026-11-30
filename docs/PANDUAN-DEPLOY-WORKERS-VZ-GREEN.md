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

## 4. Pengaturan Cloudflare Workers Builds (GitHub Auto-Deploy)

Pada Dashboard Cloudflare → **Workers & Pages** → Worker **`vzgreen`** → **Settings** → **Build**:

- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy` *(pastikan bukan `npx wrangler versions upload`, karena `versions upload` tidak menerapkan `routes` dari `wrangler.toml`)*

## 5. Routing `green.vz.gay/*` via Workers Route (Hemat Kuota DNS)

`wrangler.toml` sudah diselaraskan memakai `name = "vzgreen"`, `workers_dev = false`, `preview_urls = false`, dan top-level `routes = [{ pattern = "green.vz.gay/*", zone_name = "vz.gay" }]`. Route akan otomatis terpasang di tab **Domains** pada Worker **`vzgreen`** saat deploy GitHub selesai tanpa menambah DNS record baru (memanfaatkan wildcard `*.vz.gay` → `AAAA 100::`). Bila sebelumnya sempat terbentuk Worker terpisah bernama `vz-green`, hapus Worker tersebut agar tidak terjadi konflik kepemilikan route.

## 6. Autentikasi Auth0 SSO (`accounts.vz.gay`) & Mode Tamu Lokal

- **Custom Domain Eksklusif**: Frontend SPA (`@auth0/auth0-react`) hanya memakai custom domain **`accounts.vz.gay`** dan SPA Client ID publik (`VITE_AUTH0_CLIENT_ID`), tanpa mengekspos domain tenant asal di kode maupun konfigurasi build.
- **Alur Langsung + Portal Akun**: Login dan registrasi diarahkan langsung dari `green.vz.gay` ke `accounts.vz.gay` (PKCE, penyimpanan token di memori), sedangkan **`myaccount.vz.gay`** ditampilkan sebagai tautan pengelolaan profil ekosistem VZ.
- **Mode Tamu Tetap Terbuka**: Pengunjung tanpa SSO tetap dapat menyimpan nama alias lokal di `localStorage`, mencatat jejak karbon, berikrar konservasi, mengikuti aksi hijau, mengunggah bukti foto ke R2, dan mengirim laporan anonim.
- **Catatan Pengujian Lokal**: Di dashboard Auth0 untuk aplikasi SPA Anda, produksi `https://green.vz.gay` dan `https://green.vz.gay/` sudah valid. Jika menguji login Auth0 secara lokal, pastikan entri `localhost:3000/` memakai skema `http://` (`http://localhost:3000/` dan `http://localhost:3000`).

