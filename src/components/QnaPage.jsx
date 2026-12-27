import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  BookOpen,
  ChevronDown,
  Clock,
  MapPin,
  MessageSquareHeart,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import { buildCsWaUrl, CS_WA_PHONE } from '../data/unnes';
import { CsSupportButton } from './CsSupportButton';
import { WhatsAppIcon } from './WhatsAppIcon';

const CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'pemesan', label: 'Pemesan' },
  { id: 'open_po', label: 'Open PO' },
  { id: 'driver', label: 'Driver' },
  { id: 'bayar', label: 'Bayar & Struk' },
  { id: 'arisan', label: 'Arisan' },
  { id: 'akun', label: 'Akun & WA' },
  { id: 'keamanan', label: 'Aturan & Sanksi' }
];

const QUICK_TOPICS = ['5 menit', 'QRIS', 'Satelit', 'Kode ketemu', 'Arisan', 'Open PO', 'Rating'];

const QUICK_GUIDES = [
  {
    title: 'Cara Memesan (Pemesan)',
    subtitle: '5 langkah singkat dari login sampai selesai',
    icon: ShoppingBag,
    accent: 'bg-[#0a3566] text-[#f7ca14]',
    steps: [
      'Masuk dengan Google atau kode OTP email (@students.unnes.ac.id otomatis dapat badge Terverifikasi UNNES).',
      'Isi nomor WhatsApp aktif sekali di pop-up yang muncul (format 08xxxxxxxxxx).',
      'Klik Anjem atau Jastip → pilih titik jemput (A) & tujuan (B) lewat mode Ketik, Peta (Jalan/Bersih/Satelit), atau GPS.',
      'Cek nominal acuan, pilih QRIS atau Tunai, baca pengingat pemesan, lalu klik Pesan sekarang.',
      'Setelah driver mengambil order, cocokkan kode ketemu 4 digit, gunakan tab Bayar & Chat, lalu beri rating.'
    ]
  },
  {
    title: 'Cara Jadi Driver & Ambil Order',
    subtitle: 'Aktifkan mode driver & mulai terima order',
    icon: Bike,
    accent: 'bg-[#f7ca14] text-[#022638]',
    steps: [
      'Masuk ke tab Profil, lengkapi Nama, No. WhatsApp aktif, dan info kendaraan (contoh: Beat Hitam · H 1234 AB).',
      'Upload foto QRIS statis kamu (DANA/GoPay/OVO/m-Banking) — otomatis tersinkron ke semua perangkat & berubah jadi QRIS Dinamis.',
      'Klik Aktifkan mode driver. Setelah aktif, buka tab Driver lalu pastikan status Online & Bunyi ON.',
      'Saat order masuk (dari web atau notif WA), cek rating pemesan & metode bayar lalu klik Ambil.',
      'Update status Otw → Jalan → Selesai. Untuk Jastip, isi total belanja akhir di tab Bayar agar nominal QRIS pas.'
    ]
  }
];

const FAQ_ITEMS = [
  {
    cat: 'akun',
    q: 'Kenapa semua orang wajib memasukkan nomor WhatsApp dulu?',
    a: 'Nomor WhatsApp wajib diisi sekali sebelum bisa memesan atau menjadi driver agar komunikasi penjemputan, pengantaran, dan notifikasi order baru berjalan cepat dan akurat. Sistem juga memvalidasi format nomor Indonesia agar tidak ada nomor palsu/iseng. Nomormu hanya ditampilkan kepada lawan transaksi di dalam pesanan yang aktif.'
  },
  {
    cat: 'akun',
    q: 'Apa bedanya badge Terverifikasi UNNES dan Rekomendasi Admin?',
    a: 'Badge Terverifikasi UNNES (biru) diberikan otomatis untuk email resmi kampus (@students.unnes.ac.id, @mail.unnes.ac.id, @unnes.ac.id). Badge Rekomendasi Admin (emas) adalah tingkat lanjutan opsional yang diberikan langsung oleh admin setelah memeriksa No. WA, kendaraan, dan foto KTM privat.'
  },
  {
    cat: 'pemesan',
    q: 'Bagaimana cara kerja mode Ketik, Peta (Jalan / Bersih / Satelit), dan template tujuan?',
    a: 'Di mode Ketik, kamu bisa menulis nama tempat, memilih saran otomatis sekitar UNNES, atau menempelkan link Google Maps. Di mode Peta, ketuk/geser pin A (jemput) dan B (tujuan) — gunakan tombol Layer untuk berpindah antara Jalan (OpenStreetMap), Bersih (Esri Street), dan Satelit (Esri Imagery). Peta mendukung zoom bebas dari detail gang kos hingga rute 100 km+.'
  },
  {
    cat: 'pemesan',
    q: 'Apakah harga yang tampil di Nesstip sudah harga pasti?',
    a: 'Tidak. Harga dari Nesstip hanya acuan awal (Anjem mulai Rp 7.000, Jastip mulai Rp 6.000 + Rp 2.000/tempat beli tambahan). Nominal akhir bersifat fleksibel dan bisa disepakati bersama driver lewat chat atau WhatsApp.'
  },
  {
    cat: 'pemesan',
    q: 'Kapan chat pesanan dan pembayaran QRIS bisa dipakai?',
    a: 'Tab Bayar dan Chat otomatis aktif begitu ada driver yang mengambil pesananmu. Sebelum diambil (status Mencari driver), pembayaran dan chat disembunyikan agar tidak salah transfer. Saat pesanan sudah Selesai atau Dibatalkan, form chat otomatis dikunci untuk menjaga arsip transaksi.'
  },
  {
    cat: 'pemesan',
    q: 'Apa fungsi Kode Ketemu 4 digit saat bertemu driver?',
    a: 'Setiap pesanan aktif menampilkan kode ketemu 4 digit (PIN) yang sama di layar pemesan dan driver. Cocokkan kode ini saat penjemputan atau serah terima barang jastip agar tidak salah naik motor atau salah terima pesanan di area ramai UNNES.'
  },
  {
    cat: 'pemesan',
    q: 'Apa yang terjadi kalau pesanan belum diambil driver setelah 10 menit atau 24 jam?',
    a: 'Setelah 10 menit masih berstatus Mencari driver, sistem otomatis mengirim pengingat WhatsApp ke driver yang online serta satu update status ramah ke pemesan. Jika tetap tidak ada yang mengambil hingga 24 jam (dihitung dari waktu jadwal untuk order terjadwal), pesanan otomatis dibatalkan agar papan order tetap bersih.'
  },
  {
    cat: 'pemesan',
    q: 'Bisakah memesan untuk beberapa tempat jastip sekaligus atau dijadwalkan nanti?',
    a: 'Bisa! Saat memilih Jastip, tekan "+ Tambah tempat beli (+Rp 2rb)" untuk menambahkan hingga 6 toko/warung. Kamu juga bisa mengaktifkan "Jadwalkan nanti" (minimal 5 menit dari sekarang) jika butuh dijemput atau dititipkan di jam tertentu.'
  },
  {
    cat: 'pemesan',
    q: 'Di mana saya bisa melihat estimasi waktu (ETA) dan ulasan driver?',
    a: 'Estimasi waktu (~X mnt) tampil di samping jarak saat membuat pesanan, di papan order driver, dan di header detail pesanan. Di Beranda, ketuk kartu driver mana pun untuk melihat rating, jumlah order selesai, kendaraan (bisa disalin), jam aktif, dan ulasan pelanggan.'
  },
  {
    cat: 'driver',
    q: 'Apakah ada rating bintang dua arah (driver menilai pemesan)?',
    a: 'Ada! Selain pemesan menilai driver, driver juga bisa memberi rating bintang & catatan singkat untuk pemesan setelah order selesai. Rata-rata rating pemesan muncul di papan order terbuka supaya driver dapat melihat pemesan yang kooperatif dan tepat waktu sebelum mengambil order.'
  },
  {
    cat: 'driver',
    q: 'Bagaimana notifikasi order baru via WhatsApp ke driver bekerja?',
    a: 'Saat ada order baru, server otomatis mengirim notifikasi WA (dan email/push jika aktif) ke driver yang berstatus Online. Begitu salah satu driver sudah mengambil pesanan, sistem langsung menghentikan pengiriman notif WA ke driver berikutnya agar tidak spam. Di email, alamat driver lain disembunyikan demi privasi.'
  },
  {
    cat: 'driver',
    q: 'Bagaimana cara berhenti menerima notifikasi order saat sedang istirahat?',
    a: 'Buka tab Driver lalu ubah status menjadi Offline (tombol "Ubah ke Offline"). Kamu tetap bisa memesan sebagai customer kapan saja saat offline, dan bisa menyalakan Online lagi saat siap narik.'
  },
  {
    cat: 'driver',
    q: 'Kenapa ada pesan WA bertuliskan "Ini adalah pesan otomatis via bot Nesstip"?',
    a: 'Pesan notifikasi order baru dikirim otomatis oleh bot Nesstip, bukan dari nomor pribadi pemesan. Jangan membalas ke nomor bot tersebut — buka web Nesstip, klik Ambil order, lalu gunakan tombol WA pemesan yang muncul di dalam detail order.'
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja QRIS Dinamis di Nesstip?',
    a: 'Setiap driver mengunggah foto QRIS statis sekali di Profil — file langsung tersimpan otomatis dan sinkron antar perangkat. Saat transaksi berlangsung, Nesstip mengubah kode EMVCo tersebut menjadi QRIS Dinamis dengan nominal terkunci sesuai total pesanan (jasa + belanja barang). Kamu tinggal scan di DANA, GoPay, OVO, ShopeePay, atau m-Banking lalu upload bukti transfer.'
  },
  {
    cat: 'bayar',
    q: 'Untuk Jastip, kapan saya tahu total harga barang belanjaan?',
    a: 'Jastiper akan memperbarui total belanja barang dan ongkir akhir di tab Bayar (dengan pratinjau total baru langsung sebelum disimpan). Begitu disimpan, kode QRIS Dinamis otomatis ikut berubah ke nominal baru yang pas.'
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja Scan Struk / Nota Belanja otomatis (OCR)?',
    a: 'Khusus pesanan Jastip, driver dapat mengunggah foto struk/nota asli. Nesstip otomatis membaca total belanja (mengabaikan baris tunai, kembalian, dan pajak) lalu menghitung Total Akhir = Belanja Barang + Jasa Driver dan langsung memperbarui nominal QRIS Dinamis.'
  },
  {
    cat: 'open_po',
    q: 'Apa itu fitur Open PO Jastip Bareng dan di mana menunya?',
    a: 'Open PO memungkinkan driver yang sedang menuju tempat makan ramai (misalnya Mie Gacoan Banyumanik / Setiabudi atau Kopi Kenangan) membuka slot titip bareng supaya ongkir lebih hemat. Menu Open PO berada di Sidebar kiri (desktop) atau tombol Menu di pojok kiri atas (HP).'
  },
  {
    cat: 'open_po',
    q: 'Kenapa tidak ada Mie Gacoan Sekaran di pilihan lokasi?',
    a: 'Karena di sekitar Sekaran belum ada cabang resmi Mie Gacoan. Cabang terdekat dari UNNES Sekaran adalah Mie Gacoan Banyumanik (Jl. Sukun Raya) dan Mie Gacoan Setiabudi (Tembalang), sehingga estimasi tarif & jarak otomatis menyesuaikan cabang asli Semarang Atas.'
  },
  {
    cat: 'open_po',
    q: 'Bagaimana cara ikut nitip per item (termasuk pilih level Gacoan) di Open PO?',
    a: 'Buka menu Open PO → pilih PO yang masih aktif → tekan Ikut Nitip. Untuk PO Mie Gacoan, tersedia tombol cepat per kategori (Mie, Dimsum, Minuman) dengan pilihan level pedas (Lv 0–Lv 8). Biaya jasa bisa diatur per item maupun flat oleh host PO.'
  },
  {
    cat: 'open_po',
    q: 'Bagaimana cara host PO merekap pesanan peserta di kasir?',
    a: 'Host menekan Kelola peserta lalu memilih tab Rekap Item — semua pesanan yang sama otomatis digabung (mis. 3× Mie Gacoan Lv 2) lengkap dengan nama pemesan. Item bisa dicentang saat memesan dan disalin sekali klik dengan tombol Salin Rekap Item.'
  },
  {
    cat: 'arisan',
    q: 'Bagaimana cara bergabung dan membayar di fitur Arisan Nesstip?',
    a: 'Buka menu Arisan di sidebar/drawer atau buka link undangan langsung (nesstip.my.id/arisan/kode). Pastikan nomor WA sudah terisi, bergabung ke grup arisan yang masih terbuka, lalu lakukan pembayaran iuran melalui QRIS yang tersedia dan unggah bukti bayar di tab Bayar.'
  },
  {
    cat: 'arisan',
    q: 'Bagaimana info grup WhatsApp & pengundian Arisan bekerja?',
    a: 'Setelah admin menambahkan link grup WhatsApp resmi, anggota yang sudah bergabung akan melihat tombol Gabung grup WA langsung di halaman arisan. Pengundian pemenang dilakukan oleh admin saat kuota dan pembayaran anggota sudah beres.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa saya harus menunggu 5 menit sebelum membatalkan order?',
    a: 'Jeda 5 menit (diterapkan di tampilan, API, dan server database) mencegah salah pencet dan order iseng yang bisa merugikan driver yang sudah bersiap atau menuju lokasi. Pembatalan oleh driver karena toko tutup, order lama, atau barang habis tetap bebas jeda dan tanpa sanksi.'
  },
  {
    cat: 'keamanan',
    q: 'Berapa batas pembatalan harian per akun?',
    a: 'Maksimal 3× pembatalan pemesan dalam 24 jam (alasan bebas sanksi dari driver/admin/sistem tidak dihitung). Jika mencapai batas tersebut, akun otomatis mendapat jeda ringan 30 menit sebelum bisa membuat pesanan baru. Pembatalan setelah order diambil karena harga tak cocok juga disertai jeda anti-iseng (3 menit pemesan, 5 menit driver).'
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana fitur Bagikan Rute dan tombol CS / Darurat bekerja?',
    a: 'Pada pesanan yang sedang aktif (Diterima / Otw / Jalan), pemesan dan driver dapat menekan tombol Bagikan rute untuk mengirim ringkasan perjalanan (kode ketemu, nama & plat driver, titik A→B) ke teman atau keluarga. Jika ada kendala di jalan, tekan CS / Darurat untuk langsung membuka chat WhatsApp CS Nesstip dengan detail order terisi otomatis.'
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana cara melaporkan driver/customer bermasalah?',
    a: 'Buka detail pesanan, masuk tab Ringkasan, lalu tekan tombol Laporkan. Laporan hanya dilihat Admin bersama riwayat chat pesanan. Admin dapat menindak akun bermasalah dengan Suspend (1 jam – 30 hari), Cabut mode driver, atau Banned permanen.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa tombol "Hubungi pemesan via WhatsApp" tidak muncul sebelum order diambil?',
    a: 'Demi privasi dan keamanan kedua pihak, nomor WA serta tombol WhatsApp & Template WA hanya aktif setelah order resmi diambil (status Diterima / Otw / Jalan / Selesai) dan hanya terlihat oleh pemesan, driver yang mengambil, serta admin.'
  },
  {
    cat: 'akun',
    q: 'Apa itu fitur Menfess Anonim?',
    a: 'Menfess Anonim (/menfess) adalah papan pesan anonim khusus mahasiswa UNNES untuk berbagi cerita, pertanyaan, atau salam kampus tanpa menampilkan identitas pengirim. Balasan juga tetap anonim dan dapat diakses langsung tanpa perlu memesan.'
  }
];

export function QnaPage({ onBack, onNavigate }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [openSet, setOpenSet] = useState(() => new Set([0]));

  const categoryCounts = useMemo(() => {
    const counts = { all: FAQ_ITEMS.length };
    for (const item of FAQ_ITEMS) {
      counts[item.cat] = (counts[item.cat] || 0) + 1;
    }
    return counts;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'all' && item.cat !== category) return false;
      if (!q) return true;
      return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
    });
  }, [query, category]);

  const toggleItem = (idx) => {
    setOpenSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const allExpanded = filtered.length > 0 && filtered.every((_, idx) => openSet.has(idx));

  const handleExpandToggleAll = () => {
    if (allExpanded) {
      setOpenSet(new Set());
    } else {
      setOpenSet(new Set(filtered.map((_, idx) => idx)));
    }
  };

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setOpenSet(new Set([0]));
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#022638]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="anim-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0a3566] hover:bg-[#eef3f8]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </button>
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 shrink-0 object-contain" />
              <span className="truncate text-sm font-extrabold tracking-tight text-[#022638]">
                Panduan &amp; QnA Nesstip
              </span>
            </div>
          </div>

          <CsSupportButton label="CS WA" className="h-9 shrink-0 px-3.5" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-7 px-4 py-6 sm:px-6 sm:py-9">
        {/* Editorial Hero with integrated search & quick topic chips */}
        <section className="surface-card bg-grid-subtle relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#022638_0%,#0a3566_65%,#f7ca14_100%)]"
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0a3566] px-3 py-1 text-[11px] font-extrabold text-[#f7ca14]">
                <BookOpen className="h-3.5 w-3.5" />
                Pusat Bantuan &amp; Tutorial
              </span>
              <span className="num rounded-full border border-slate-200 bg-[#f8fafc] px-2.5 py-1 text-[11px] font-bold text-slate-600">
                {FAQ_ITEMS.length} jawaban · {CATEGORIES.length - 1} kategori
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-[#022638] sm:text-3xl">
              Cara pakai &amp; tanya jawab Nesstip
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Panduan lengkap anjem, jastip, peta 3 layer, QRIS dinamis, Open PO, Arisan, hingga aturan keamanan &amp; sanksi.
            </p>
          </div>

          <div className="relative z-10 mt-5 max-w-xl space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpenSet(new Set([0]));
                }}
                placeholder="Cari: QRIS, 5 menit, Arisan..."
                aria-label="Cari pertanyaan di pusat bantuan"
                className="h-11 w-full rounded-2xl border border-slate-200 bg-[#f8fafc] pl-10 pr-10 text-sm outline-none transition-colors placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white focus:ring-2 focus:ring-[#0a3566]/10"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="anim-press absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-slate-200/80 text-slate-600 hover:bg-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                <Sparkles className="h-3 w-3" /> Populer:
              </span>
              {QUICK_TOPICS.map((topic) => {
                const active = query.trim().toLowerCase() === topic.toLowerCase();
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      setCategory('all');
                      setQuery(active ? '' : topic);
                      setOpenSet(new Set([0]));
                    }}
                    className={`anim-press rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-[#0a3566]/40 hover:text-[#0a3566]'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Step-by-Step Quick Guides */}
        <section className="grid gap-4 md:grid-cols-2" aria-label="Tutorial langkah demi langkah">
          {QUICK_GUIDES.map((guide) => {
            const Icon = guide.icon;
            return (
              <div
                key={guide.title}
                className="surface-card space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-xs ${guide.accent}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold leading-tight text-[#022638]">{guide.title}</h2>
                    <p className="text-[11px] font-semibold text-slate-500">{guide.subtitle}</p>
                  </div>
                </div>
                <ol className="space-y-2.5 text-xs leading-relaxed text-slate-700 sm:text-[13px]">
                  {guide.steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef3f8] text-[10px] font-extrabold text-[#0a3566]">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </section>

        {/* Highlight Info Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { icon: QrCode, title: 'QRIS Dinamis', desc: 'Nominal pas terkunci otomatis tanpa biaya admin platform.' },
            { icon: MapPin, title: 'Peta 3 Layer', desc: 'Mode Jalan, Bersih, & Satelit dengan zoom rute 100 km+.' },
            { icon: Clock, title: 'Batal 5 mnt · 3×/hari', desc: 'Jeda anti-iseng 5 menit & pengingat WA otomatis 10 menit.' },
            { icon: ShieldCheck, title: 'PIN & Keamanan', desc: 'Kode ketemu 4 digit, bagikan rute, & tombol CS/Darurat.' }
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-4"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#eef3f8] text-[#0a3566]">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="mt-2.5 text-xs font-extrabold text-[#022638] sm:text-sm">{card.title}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600 sm:text-xs">{card.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Filterable FAQ Accordion */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-[#022638]">
                Tanya jawab
              </h2>
              <span className="num rounded-full bg-[#eef3f8] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0a3566]">
                {filtered.length}
              </span>
            </div>

            {filtered.length > 1 && (
              <button
                type="button"
                onClick={handleExpandToggleAll}
                className="anim-press rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#0a3566] hover:bg-[#eef3f8]"
              >
                {allExpanded ? 'Tutup semua' : 'Buka semua'}
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            {CATEGORIES.map((c) => {
              const active = category === c.id;
              const cnt = categoryCounts[c.id] || 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCategory(c.id);
                    setOpenSet(new Set([0]));
                  }}
                  className={`anim-press inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'border-[#0a3566] bg-[#0a3566] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-[#eef3f8]'
                  }`}
                >
                  <span>{c.label}</span>
                  <span
                    className={`num rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                      active ? 'bg-white/20 text-[#f7ca14]' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="space-y-3 rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-600">
                Tidak ada pertanyaan yang cocok dengan &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="anim-press inline-flex h-9 items-center rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
              >
                Reset pencarian
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xs">
              {filtered.map((item, idx) => {
                const isOpen = openSet.has(idx);
                const catLabel = CATEGORIES.find((c) => c.id === item.cat)?.label || item.cat;
                return (
                  <div
                    key={item.q}
                    className={`relative transition-colors ${isOpen ? 'bg-[#f8fbff]' : 'bg-white'}`}
                  >
                    {isOpen && (
                      <span
                        className="absolute inset-y-0 left-0 w-1 bg-[#0a3566]"
                        aria-hidden="true"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => toggleItem(idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#f8fafc]"
                    >
                      <div className="min-w-0 space-y-1">
                        <span className="inline-flex rounded-md bg-[#eef3f8] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#0a3566]">
                          {catLabel}
                        </span>
                        <span className="block text-sm font-extrabold leading-snug text-[#022638]">
                          {item.q}
                        </span>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                          isOpen ? 'rotate-180 text-[#0a3566]' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.215,0.61,0.355,1)] ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="border-t border-slate-100 px-5 py-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                          <p className="max-w-[70ch]">{item.a}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Bottom CTA */}
        <section className="relative overflow-hidden rounded-3xl bg-[#0a3566] p-6 text-white sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-7">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold tracking-tight">Masih bingung atau butuh bantuan?</h2>
            <p className="text-xs text-blue-100/85 sm:text-sm">
              Tim CS Nesstip siap membantu lewat WhatsApp ({CS_WA_PHONE}).
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-0 sm:shrink-0">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/menfess')}
                  className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-extrabold text-white hover:bg-white/20"
                >
                  <MessageSquareHeart className="h-4 w-4" /> Menfess
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-extrabold text-white hover:bg-white/20"
                >
                  <Users className="h-4 w-4" /> Beranda
                </button>
              </>
            )}
            <a
              href={buildCsWaUrl('Halo CS Nesstip, saya butuh bantuan setelah membaca halaman QnA.')}
              target="_blank"
              rel="noreferrer"
              className="anim-press inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-xs font-extrabold text-[#022638] shadow-sm hover:bg-[#20bd5a]"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              <span>Chat CS via WA</span>
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
