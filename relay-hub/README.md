# Nesstip WA Relay Hub (2-in-1)

Server relay ringan **zero-dependency** (Node 18+) untuk menggabungkan **JadibotWA**, **WACatalyst**, dan **Fonnte** dalam 1 pintu:
- **Failover otomatis**: kalau JadibotWA error / limit / offline, langsung pindah ke WACatalyst (lalu Fonnte) tanpa pesan hilang.
- **Round-robin opsional**: `WA_RELAY_STRATEGY=round-robin` membagi pengiriman bergantian supaya aman dari rate-limit WA.
- **Circuit breaker**: provider yang gagal 3× beruntun otomatis diistirahatkan 2 menit lalu dicoba lagi.
- **Dedupe `dedupe_id`**: mencegah pengiriman dobel jika Vercel/client me-retry request yang sama.
- **Keamanan**: wajib header `X-Relay-Key` (perbandingan *timing-safe*), tanpa membocorkan API key di endpoint status.

## Cara Menjalankan
```bash
cd relay-hub
cp .env.example .env
# Isi WA_RELAY_KEY serta API key JadibotWA & WACatalyst
npm start
```

## Sambungkan ke Vercel (`nesstip`)
Tambahkan di **Vercel → Settings → Environment Variables → Production**:
- `WA_RELAY_URL` = `https://relay-kamu.domain.com` *(tanpa slash di akhir)*
- `WA_RELAY_KEY` = sama persis dengan `WA_RELAY_KEY` di `.env` relay
- `WA_PROVIDER_ORDER` = `relay,jadibotwa,wacatalyst,fonnte`

## Endpoint
- `GET /health` — cek server hidup & ringkasan provider
- `GET /api/providers` — status circuit breaker & statistik (wajib `X-Relay-Key`)
- `POST /api/send-text` — body `{ "to": "08...", "message": "...", "dedupe_id": "opsional" }` (wajib `X-Relay-Key`)

## Tes Otomatis
```bash
npm test
```
