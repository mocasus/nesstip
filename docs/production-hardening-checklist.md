# Checklist Hardening Produksi Nesstip

Checklist singkat supaya insiden banjir Storage (`202k req/jam`), RAM tinggi, timeout Auth/PostgREST, dan bypass moderasi tidak terulang.

## A. Wajib Sekarang (Supabase Dashboard)
- [ ] Jalankan [migrate_v38_emergency_security_lockdown.sql](../supabase/migrate_v38_emergency_security_lockdown.sql) di **SQL Editor** (sekali saja — otomatis bersihkan POC & spam, batasi ukuran/MIME bucket, tutup upload/listing anonim, dan paksa moderasi `status='pending'`).
- [ ] **Restart Project** di *Project Settings → General → Restart project* untuk memutus koneksi yang nyangkut & menurunkan RAM dari 79%.
- [ ] Cek dan hapus file gambar POC di bucket `menfess-images`:
  ```sql
  select name, created_at, metadata->>'size' as bytes
  from storage.objects
  where bucket_id = 'menfess-images'
  order by created_at desc
  limit 30;
  ```
- [ ] Pastikan **Region** project berada di **`ap-southeast-1` (Singapore)**.

## B. Perisai Trafik & Media (Gratis)
- [ ] **Cloudflare** ([cloudflare-dns-migration.md](./cloudflare-dns-migration.md)): pindahkan DNS `nesstip.my.id`, lalu aktifkan **Bot Fight Mode** & **WAF Rate Limiting Rule** (mis. maks 60 req/menit per IP untuk `/api/*`).
- [ ] **Cloudinary**: buat unsigned upload preset lalu isi `VITE_CLOUDINARY_CLOUD_NAME` & `VITE_CLOUDINARY_UPLOAD_PRESET` di Vercel agar foto Menfess, struk, dan QRIS tidak membebani Supabase Storage.
- [ ] **Upstash Redis**: isi `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` di Vercel (sudah terhubung ke [rateLimit.js](../api/_lib/rateLimit.js)).

## C. Monitoring, Cron & Backup (Gratis)
- [ ] **UptimeRobot**: monitor `https://nesstip.my.id/api/health` tiap 5 menit (alert email/WA kalau status ≠ `200`).
- [ ] **Vercel Env Cleanup**: perbaiki atau hapus sementara `VITE_UMAMI_WEBSITE_ID` supaya error `404 gateway.umami.is/api/send` hilang.
- [ ] **cron-job.org**: isi `CRON_SECRET` di Vercel, lalu jadwalkan GET/POST `https://nesstip.my.id/api/cron` dengan header `Authorization: Bearer <CRON_SECRET>` tiap 1 jam.
- [ ] **Backup mingguan R2**: isi secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` di GitHub Secrets agar workflow `supabase-backup.yml` jalan otomatis tiap Minggu 02:00 WIB.

## D. Pagar Otomatis di Repo (Sudah Aktif)
- `npm test` — termasuk [security.test.js](../tests/unit/security.test.js) yang menolak migrasi baru `> v38` jika ada policy Storage anonim, listing publik, bypass `status='approved'`, atau kebocoran secret di `src/`.
- `npm run test:security` — audit cepat mandiri.
- GitHub Actions [ci-security.yml](../.github/workflows/ci-security.yml) — otomatis menjalankan `npm test`, `npm run test:security`, dan `npm run build` di setiap push/PR ke `main`.
