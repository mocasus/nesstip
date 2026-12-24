# Bot WA Auto-Post Menfess Nesstip (Opsi 1 — Baileys)

Bot Node.js self-hosted untuk memposting **Menfess Anonim** dari Supabase Nesstip otomatis ke **Saluran WhatsApp** (teks + foto + link balas anonim `https://nesstip.my.id/menfess?id=...`).

> **Wajib gunakan nomor WhatsApp kedua / khusus bot** (bukan nomor pribadi). Otomasi WA non-resmi selalu punya risiko pembatasan jika terlalu sering mengirim pesan beruntun.

## Persiapan
1. Siapkan **Node.js 20+**.
2. Siapkan **1 nomor WA khusus bot**, lalu jadikan nomor tersebut sebagai **Admin** di Saluran WA Nesstip.
3. Simpan link Saluran WA (contoh: `https://whatsapp.com/channel/0029Va...`) di **Admin → Menfess** web Nesstip **atau** di `bot-wa/.env`.

## Cara Pakai (Lokal / PC / VPS)
```bash
cd bot-wa
npm install
cp .env.example .env
```
*(Di Windows PowerShell pakai `Copy-Item .env.example .env`)*

Isi minimal variabel berikut di `bot-wa/.env`:
- `SUPABASE_URL` — sama dengan `VITE_SUPABASE_URL`
- `SUPABASE_ANON_KEY` — sama dengan `VITE_SUPABASE_ANON_KEY`
- `WA_CHANNEL_URL` — link Saluran WA (kosongkan jika sudah disimpan di Admin → Menfess)

### 1. Scan QR & Uji Kirim ke Saluran
```bash
npm run test-post
```
- Scan QR yang muncul di terminal lewat **WhatsApp HP Bot → Perangkat tertaut → Tautkan perangkat**.
- Bot akan otomatis mengambil `@newsletter` JID dari link Saluran, mengirim **1 pesan uji**, lalu keluar.
- Sesi login tersimpan otomatis di `bot-wa/auth_info/` (sudah masuk `.gitignore`, **jangan di-upload ke GitHub**).

### 2. Jalankan Auto-Post 24/7
```bash
npm start
```
Default aman:
- `POST_BACKLOG_ON_START=false` → menfess lama **tidak** di-spam ulang saat bot baru dinyalakan.
- `SEND_DELAY_MS=20000` + `SEND_JITTER_MS=5000` → jeda 20–25 detik antar postingan biar aman dari spam filter WA.
- Foto WebP dari Nesstip otomatis dikonversi ke JPEG + thumbnail agar tampil bersih di Saluran WA. Jika gagal diproses, bot otomatis fallback kirim teks + tautan foto.
- Polling cadangan tiap 30 detik jika koneksi Realtime sempat terputus.

### Menjalankan Non-Stop di VPS / Linux
```bash
npm install -g pm2
pm2 start index.js --name nesstip-wa-bot
pm2 save
pm2 startup
```

## Masalah Umum
- **Gagal kirim ke Saluran**: pastikan nomor WA yang di-scan benar-benar **Admin** (bukan sekadar pengikut) di Saluran tersebut.
- **Sesi logout / error `loggedOut`**: hapus folder `bot-wa/auth_info`, lalu jalankan `npm run test-post` untuk scan QR ulang.
- **Ingin cek unit test formatter**: jalankan `npm test`.
