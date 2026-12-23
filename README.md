# Nesstip — Anjem & Jastip UNNES

Website marketplace kampus **Antar Jemput (Anjem) & Jasa Titip (Jastip)** area **UNNES** dengan palet resmi logo UNNES (`#0A3566`, `#022638`, `#F7CA14`), peta interaktif Leaflet, chat real-time, dan **QRIS Dinamis** (nominal terkunci otomatis).

## Fitur Utama
- **Login Google Resmi (Bebas Semua Akun Google)** via Supabase Auth — tanpa mode demo.
- **Pesan Cepat 1 Layar + Peta Interaktif UNNES (Leaflet + OpenStreetMap, Gratis)** — ketuk peta atau chip cepat (`FMIPA`, `FBS`, `FIS`, `FT`, `FEB`, `FIK`, `Sekaran`, `Banaran`, `Patemon`, `Kalisegoro`, `Nowosari`), tombol **GPS**, jarak otomatis (`km`), & estimasi tarif otomatis.
- **QRIS Dinamis EMVCo (ASPI / CRC16-CCITT)**:
  - Driver cukup **upload foto QRIS statis** sekali di menu Profil → `jsQR` otomatis membaca kode EMVCo & menyimpannya.
  - Saat ada pesanan, sistem otomatis mengubahnya menjadi **QRIS Dinamis sesuai nominal total order** (`Tag 01=12`, `Tag 54=total`, `CRC16 Tag 63`), lengkap dengan tombol **Simpan gambar QRIS** & **Upload bukti transfer**.
- **Chat Internal Real-Time & Navigasi Google Maps** langsung di dalam detail pesanan.
- **Panel Driver & Admin** — Order Board terbuka, ambil order, update status live, konfirmasi lunas/tolak bukti, approval pendaftaran driver, & kelola tarif zona.

---

## Setup Lengkap

### 1. Supabase
1. Buat project di [supabase.com](https://supabase.com).
2. Jalankan seluruh isi file `supabase/schema.sql` di **SQL Editor** (sudah mencakup migrasi kolom peta & `qris_payload`).
3. Aktifkan **Google Provider** di **Authentication → Providers → Google** dengan OAuth Client ID dari Google Cloud Console (`https://<PROJECT_REF>.supabase.co/auth/v1/callback`).
4. Atur **Site URL** dan **Redirect URLs** ke domain Vercel kamu di **Authentication → URL Configuration**.

### 2. Deploy ke Vercel
Import repo **`mocasus/nesstip`** dan isi Environment Variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_ADMIN_EMAIL` *(opsional — email Google kamu agar otomatis jadi Admin saat login pertama)*
- `VITE_DEFAULT_QRIS_PAYLOAD` *(opsional — string QRIS statis EMVCo `000201...` cadangan global jika driver belum upload QRIS pribadi)*
