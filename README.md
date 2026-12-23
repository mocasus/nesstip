# Nesstip — Anjem & Jastip UNNES

Website marketplace kampus **Antar Jemput (Anjem) & Jasa Titip (Jastip)** untuk area **UNNES** (Sekaran, Banaran, Patemon, Kalisegoro, Nowosari, Fakultas).

## Fitur Utama
- **Login Google Bebas (Semua Akun Google)** via Supabase Auth (OAuth).
- **Order Anjem & Jastip** dengan pilihan zona UNNES + estimasi tarif otomatis + shortcut tempat jastip populer.
- **Full di Dalam Web**:
  - **Chat Internal Real-Time** per pesanan (`order_messages`).
  - **Pembayaran QRIS + Upload Bukti Transfer** + konfirmasi lunas / tolak oleh Driver.
  - **Rating & Ulasan** setelah pesanan selesai.
- **Panel Driver / Jastiper**: daftar lewat profil + upload QRIS pribadi, lihat Order Board terbuka, ambil order, update status live (`Diterima → Otw → Berjalan → Selesai`), & pantau total jasa.
- **Panel Admin**: setujui / tolak pendaftaran Driver, kelola tarif tiap zona UNNES, & pantau semua transaksi.
- **Mode Demo Interaktif Otomatis**: kalau env Supabase belum diisi, kamu tetap bisa mencoba semua role (`Customer / Driver / Admin`) langsung!

---

## Setup Lengkap (3 Langkah)

### 1. Supabase (Database + Google Login + Storage + Realtime)
1. Buat project baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** → paste seluruh isi file `supabase/schema.sql` → klik **Run**.
3. Aktifkan **Google Login**:
   - Di Google Cloud Console → **APIs & Services → Credentials → Create OAuth Client ID (Web)**
   - Masukkan **Authorized redirect URI** dari Supabase (`https://<PROJECT_REF>.supabase.co/auth/v1/callback`)
   - Salin **Client ID** & **Client Secret** → tempel di **Supabase → Authentication → Providers → Google** → **Save**.
4. Di **Supabase → Authentication → URL Configuration**:
   - **Site URL**: URL Vercel kamu (contoh `https://nesstip.vercel.app`)
   - **Redirect URLs**: tambahkan `https://nesstip.vercel.app/**` dan `http://localhost:5175/**`.
5. Setelah kamu login Google pertama kali, jadikan akunmu **Admin** dengan menjalankan SQL ini:
   ```sql
   update public.profiles
   set role = 'admin', driver_status = 'approved'
   where email = 'EMAIL_GOOGLE_KAMU@gmail.com';
   ```

### 2. Deploy ke Vercel
1. Import repo GitHub **`mocasus/nesstip`** di [vercel.com](https://vercel.com).
2. Isi Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_ADMIN_EMAIL` *(opsional — email Google kamu agar otomatis jadi admin saat login pertama kali)*
3. Klik **Deploy**!

### 3. Jalankan Lokal (Opsional)
```bash
npm install
npm run dev
```
