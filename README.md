# Nesstip — Anjem & Jastip UNNES

Platform web komunitas mahasiswa **Universitas Negeri Semarang (UNNES)** di kawasan Sekaran, Gunungpati, Semarang untuk layanan **Antar Jemput (Anjem)**, **Jasa Titip (Jastip)**, **Open PO bareng**, dan **Menfess**.

Produksi: [nesstip.my.id](https://nesstip.my.id)

## Fitur Utama

- **Login Google & Email OTP** via Supabase Auth, dengan verifikasi wajib nomor WhatsApp aktif sebelum memesan atau mengambil order.
- **Pesan Anjem & Jastip dalam Satu Layar** — pilih titik jemput dan tujuan lewat mode **Ketik** atau **Peta Interaktif UNNES** (Leaflet + OpenStreetMap), GPS lokasi terkini, template rute cepat, jarak otomatis (`km`), dan acuan tarif berdasarkan zona.
- **Open PO Bareng** — pembukaan slot jastip bersama (termasuk preset menu Mie Gacoan Banyumanik & Setiabudi), rekap item untuk kasir, dan total akhir per pemesan.
- **Pembayaran QRIS Dinamis (EMVCo / CRC16-CCITT) & Tunai** — driver mengunggah QRIS statis sekali di Profil, sistem otomatis mengunci nominal total pesanan (`Tag 01=12`, `Tag 54`, `CRC16 Tag 63`), lengkap dengan upload bukti bayar dan OCR struk belanja (`tesseract.js`).
- **Chat Internal & Kontak WA Terproteksi** — tombol hubungi WhatsApp hanya muncul setelah order diambil oleh driver yang ditugaskan.
- **Notifikasi Driver Otomatis (`api/notify-order.js`)**:
  - **WhatsApp** via JadibotWA REST API v1 (`api.jadibotwa.xyz`) dengan failover otomatis ke WACatalyst / Fonnte (dan opsional `mocasus/relay-hub`).
  - **Web Push PWA** gratis unlimited (`push_subscriptions` + VAPID keys).
  - **Email** via Resend (batch / BCC agar alamat driver tidak saling terlihat).
  - Berhenti mengirim otomatis jika order sudah diambil driver lain, serta dilindungi anti-replay (`notified_at`) dan batas anti-spam per akun.
- **Panel Driver & Admin** — papan order realtime, pembatalan adil tanpa sanksi untuk kondisi toko tutup / order lama, moderasi laporan & suspend akun, pengelolaan tarif zona, serta pengumuman.
- **SEO & Halaman Publik** — landing khusus `/anjem-unnes`, `/jastip-unnes`, `/qna`, `/menfess`, `/privacy`, `/terms`, `sitemap.xml`, `robots.txt`, dynamic meta/canonical per route, dan JSON-LD (`WebSite`, `Organization`, `WebApplication`, `FAQPage`).

## Teknologi

- Frontend: React 19, Vite 6, Tailwind CSS v4, Leaflet, `lucide-react`, `qrcode`, `jsqr`, `tesseract.js`
- Backend / Serverless: Vercel Functions (`api/notify-order.js`), `web-push`
- Database & Auth: Supabase (PostgreSQL, Auth, Realtime, Storage, RLS & Triggers)

## Struktur Singkat

```text
api/            Vercel serverless function (notifikasi order)
bot-wa/         Worker opsional untuk auto-post Menfess ke Saluran WA
public/         Aset PWA, favicon, robots.txt, sitemap.xml, sw.js
src/components/ Komponen UI, peta, modal order, Open PO, Admin, QnA, & landing layanan
src/data/       Data zona, titik UNNES, preset menu Open PO, helper tarif
src/lib/        Integrasi Supabase, Web Push, QRIS EMVCo, OCR struk
supabase/       Schema utama & file migrasi berurutan (v1–v22)
```

## Setup Lokal

```bash
npm install
cp .env.example .env.local
npm run dev
```

Build produksi & uji helper `bot-wa`:

```bash
npm run build
node --test bot-wa/format.test.js
```

## Setup Supabase

1. Buat project di [supabase.com](https://supabase.com).
2. Jalankan `supabase/schema.sql` di **SQL Editor**, lalu jalankan file migrasi lanjutan yang diperlukan hingga `supabase/migrate_v22_strict_per_account_limit.sql` (semua migrasi terbaru bersifat idempotent).
3. Aktifkan **Google Provider** di **Authentication → Providers → Google** dan atur **Site URL** / **Redirect URLs** ke domain produksi kamu.

## Environment Variables (Vercel)

### Frontend (`VITE_`)
| Variabel | Keterangan |
| --- | --- |
| `VITE_SUPABASE_URL` | URL project Supabase |
| `VITE_SUPABASE_ANON_KEY` | Anon key Supabase |
| `VITE_VAPID_PUBLIC_KEY` | Public key Web Push PWA |
| `VITE_ADMIN_EMAIL` | Opsional — email admin pertama |
| `VITE_DEFAULT_QRIS_PAYLOAD` | Opsional — payload EMVCo QRIS cadangan |

### Backend Serverless (tanpa prefix `VITE_`)
| Variabel | Keterangan |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Wajib untuk `api/notify-order.js` membaca driver online & status order |
| `JADIBOTWA_API_KEY` | API key JadibotWA (`jb_live_...`) untuk WA utama |
| `JADIBOTWA_NUMBER_ID` | Opsional — UUID bot jika akun punya lebih dari 1 bot |
| `WACATALYST_API_KEY`, `WACATALYST_SENDER` | Opsional — failover WA cadangan |
| `FONNTE_TOKEN` | Opsional — failover WA cadangan tambahan |
| `WA_PROVIDER_ORDER` | Opsional — default `jadibotwa,wacatalyst,fonnte` |
| `WA_RELAY_URL`, `WA_RELAY_KEY` | Opsional — hanya jika memakai server `mocasus/relay-hub` online |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Key pasangan Web Push PWA (`npx web-push generate-vapid-keys`) |
| `VAPID_SUBJECT` | Opsional — default `mailto:admin@nesstip.my.id` |
| `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL` | Opsional — notifikasi email driver via Resend |
| `SITE_URL` | Opsional — default `https://nesstip.my.id` |

## Lisensi & Catatan

Dibangun untuk komunitas mahasiswa UNNES Sekaran. Simpan seluruh API key, service role key, dan private key hanya di environment variable server (jangan pernah di-commit ke repositori).
