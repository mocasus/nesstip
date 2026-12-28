# Panduan Pindah DNS `nesstip.my.id` ke Cloudflare (Zero Downtime)

> **Penting:** Jangan hapus record DNS yang sudah ada sebelum record yang sama terverifikasi di Cloudflare dan nameserver sudah propagasi penuh.

## 1. Catatan DNS Wajib yang Harus Disalin

| Type | Name / Host | Content / Target | Proxy (Cloudflare) | Keterangan |
|---|---|---|---|---|
| `A` | `@` | `76.76.21.21` | **DNS only** (abu-abu dulu) | Domain utama ke Vercel |
| `CNAME` | `www` | `cname.vercel-dns.com` | **DNS only** (abu-abu dulu) | Subdomain `www` ke Vercel |
| `TXT` | `@` | *(salin nilai Google Search Console yang ada)* | DNS only | Verifikasi Google — **jangan diubah/dihapus** |
| `TXT` | `resend._domainkey` | *(salin nilai DKIM Resend yang ada)* | DNS only | DKIM Resend |
| `CNAME` / `MX` | `send` | *(salin nilai SPF/MX Resend `feedback-smtp...` yang ada)* | DNS only | Return-path / SPF Resend |
| `TXT` | `send` | `v=spf1 include:amazonses.com ~all` *(cek nilai aktual Resend)* | DNS only | SPF Resend |
| `TXT` | `_dmarc` | `v=DMARC1; p=none; rua=mailto:admin@nesstip.my.id` | DNS only | DMARC email |
| `TXT` | `mail._domainkey` | *(dari dashboard Brevo saat aktivasi domain)* | DNS only | DKIM Brevo fallback email |
| `TXT` | `@` | *(tambahkan `include:spf.brevo.com` ke SPF bila digabung)* | DNS only | SPF Brevo fallback |

## 2. Langkah Zero-Downtime

1. Tambahkan domain `nesstip.my.id` di Cloudflare (paket **Free**).
2. Bandingkan hasil auto-scan Cloudflare dengan seluruh record di registrar lama — pastikan **semua** record Vercel, Resend DKIM/SPF, Brevo, dan Google Verification sudah masuk.
3. Atur semua record di atas ke **DNS only (awan abu-abu)** terlebih dahulu agar sertifikat SSL Vercel tetap terverifikasi lancar.
4. Ganti nameserver di registrar domain ke 2 nameserver yang diberikan Cloudflare.
5. Tunggu status Cloudflare berubah menjadi **Active** (biasanya 10 menit – 2 jam, maksimal 24 jam).
6. Cek:
   - `https://nesstip.my.id/api/health` → `{ "ok": true, "status": "ok" }`
   - Google OAuth login & Google Search Console tetap terverifikasi
   - Test kirim email order (Resend / Brevo)
7. Opsional setelah stabil: aktifkan SSL/TLS mode **Full (strict)** sebelum mengaktifkan proxy oranye untuk aset statis. Jangan proxy record email (`MX`, `TXT`, `send`, `*_domainkey`).

## 3. Env Vars Ringkas (Vercel)

```env
# Email fallback
BREVO_API_KEY=...
BREVO_FROM_EMAIL=noreply@nesstip.my.id

# Push fallback
ONESIGNAL_APP_ID=...
ONESIGNAL_API_KEY=...

# Monitoring & Logging
VITE_SENTRY_DSN=...
SENTRY_DSN=...
AXIOM_DATASET=...
AXIOM_TOKEN=...

# Analytics (privacy-first)
VITE_UMAMI_WEBSITE_ID=...
VITE_POSTHOG_KEY=...
VITE_POSTHOG_HOST=https://us.i.posthog.com

# Rate limit
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...

# Media (hemat storage Supabase)
VITE_CLOUDINARY_CLOUD_NAME=...
VITE_CLOUDINARY_UPLOAD_PRESET=...

# Cron (cron-job.org)
CRON_SECRET=...
CRON_EXPIRE_HOURS=6
CRON_NOTIF_RETENTION_DAYS=60
```
