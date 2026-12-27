import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  BookOpen,
  ChevronDown,
  Clock,
  CreditCard,
  MessageCircle,
  MessageSquareHeart,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  UserCheck
} from 'lucide-react';
import { CS_WA_PHONE } from '../data/unnes';
import { CsSupportButton } from './CsSupportButton';

const CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'pemesan', label: 'Pemesan' },
  { id: 'open_po', label: 'Open PO' },
  { id: 'driver', label: 'Driver' },
  { id: 'bayar', label: 'Bayar & Struk' },
  { id: 'akun', label: 'Akun & WA' },
  { id: 'keamanan', label: 'Aturan & Sanksi' }
];

const QUICK_GUIDES = [
  {
    title: 'Cara Memesan (Pemesan)',
    icon: ShoppingBag,
    accent: 'bg-[#0a3566] text-[#f7ca14]',
    steps: [
      'Masuk dengan Google atau kode OTP email (@students.unnes.ac.id otomatis dapat badge Terverifikasi UNNES).',
      'Isi nomor WhatsApp aktif sekali di pop-up yang muncul (format 08xxxxxxxxxx).',
      'Klik Anjem atau Jastip → pilih titik jemput (A) & tujuan (B) lewat mode Ketik, Peta, atau tombol GPS.',
      'Cek nominal acuan, pilih QRIS atau Tunai, baca pengingat pemesan, lalu klik Pesan sekarang.',
      'Setelah driver mengambil order, tab Bayar & Chat otomatis muncul — konfirmasi Selesai & beri rating setelah sampai.'
    ]
  },
  {
    title: 'Cara Jadi Driver & Ambil Order',
    icon: Bike,
    accent: 'bg-[#f7ca14] text-[#022638]',
    steps: [
      'Masuk ke tab Profil, lengkapi Nama, No. WhatsApp aktif, dan info kendaraan (contoh: Beat Hitam · H 1234 AB).',
      'Upload foto QRIS statis kamu (DANA/GoPay/OVO/m-Banking) — Nesstip otomatis mengubahnya jadi QRIS Dinamis sesuai total order.',
      'Klik Aktifkan mode driver. Setelah aktif, buka tab Driver lalu pastikan status Online & Bunyi ON.',
      'Saat order masuk (dari web atau notif WA), klik Ambil — order langsung terkunci khusus untukmu.',
      'Update status Otw → Jalan → Selesai. Untuk Jastip, isi total belanja akhir di tab Bayar agar nominal QRIS pas.'
    ]
  }
];

const FAQ_ITEMS = [
  {
    cat: 'akun',
    q: 'Kenapa semua orang wajib memasukkan nomor WhatsApp dulu?',
    a: 'Nomor WhatsApp wajib diisi sekali sebelum bisa memesan atau menjadi driver agar komunikasi penjemputan, pengantaran, dan notifikasi order baru bisa berjalan cepat dan akurat. Nomormu hanya ditampilkan kepada lawan transaksi di dalam pesanan yang aktif.'
  },
  {
    cat: 'akun',
    q: 'Apa bedanya badge Terverifikasi UNNES dan Rekomendasi Admin?',
    a: 'Badge Terverifikasi UNNES (biru) diberikan otomatis untuk email resmi kampus (@students.unnes.ac.id, @mail.unnes.ac.id, @unnes.ac.id). Badge Rekomendasi Admin (emas) adalah tingkat lanjutan opsional yang diberikan langsung oleh admin setelah memeriksa No. WA, kendaraan, dan foto KTM privat.'
  },
  {
    cat: 'pemesan',
    q: 'Bagaimana cara kerja mode Ketik, Peta, dan template tujuan (Stasiun Tawang/Poncol)?',
    a: 'Di mode Ketik, kamu bisa menulis nama tempat, memilih saran otomatis sekitar UNNES, atau menempelkan link Google Maps. Di mode Peta, ketuk/geser pin A (jemput) dan B (tujuan). Kalau memilih template tujuan seperti Ke Stasiun Tawang atau Ke Stasiun Poncol, titik jemput otomatis mencoba memakai lokasi terkinimu (GPS).'
  },
  {
    cat: 'pemesan',
    q: 'Apakah harga yang tampil di Nesstip sudah harga pasti?',
    a: 'Tidak. Harga dari Nesstip hanya acuan awal (Anjem mulai Rp 7.000, Jastip mulai Rp 6.000 + Rp 2.000/tempat beli tambahan). Nominal akhir bersifat fleksibel dan bisa disepakati bersama driver lewat chat atau WhatsApp.'
  },
  {
    cat: 'pemesan',
    q: 'Kapan chat pesanan dan pembayaran QRIS bisa dipakai?',
    a: 'Tab Bayar dan Chat otomatis aktif begitu ada driver yang mengambil pesananmu. Sebelum diambil (status masih Mencari driver), pembayaran dan chat disembunyikan agar kamu tidak salah transfer. Yang bisa melihat chat hanya pemesan order tersebut, driver yang mengambil, dan admin (untuk pantau/mediasi).'
  },
  {
    cat: 'pemesan',
    q: 'Apa yang terjadi kalau pesanan tidak ada yang mengambil?',
    a: 'Jika sebuah pesanan terbuka (status Mencari driver) belum diambil siapa pun setelah 24 jam, sistem akan otomatis membatalkannya agar papan order tetap bersih. Untuk order terjadwal, batas 24 jam dihitung dari waktu jadwalnya.'
  },
  {
    cat: 'pemesan',
    q: 'Bisakah memesan untuk beberapa tempat jastip sekaligus atau dijadwalkan nanti?',
    a: 'Bisa! Saat memilih Jastip, tekan "+ Tambah tempat beli (+Rp 2rb)" untuk menambahkan hingga 6 toko/warung. Kamu juga bisa mengaktifkan "Jadwalkan nanti" jika butuh dijemput atau dititipkan di jam tertentu.'
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja QRIS Dinamis di Nesstip?',
    a: 'Setiap driver mengunggah foto QRIS statis sekali di Profil. Saat transaksi berlangsung, Nesstip mengubah kode EMVCo tersebut menjadi QRIS Dinamis dengan nominal terkunci sesuai total pesanan (jasa + belanja barang). Kamu tinggal scan di DANA, GoPay, OVO, ShopeePay, atau m-Banking lalu upload bukti transfer atau tunjukkan langsung ke driver.'
  },
  {
    cat: 'bayar',
    q: 'Untuk Jastip, kapan saya tahu total harga barang belanjaan?',
    a: 'Jastiper akan memperbarui total belanja barang dan ongkir akhir di tab Bayar setelah membeli pesanan (atau konfirmasi lewat chat). Begitu disimpan, kode QRIS Dinamis otomatis ikut berubah ke nominal baru yang pas.'
  },
  {
    cat: 'driver',
    q: 'Bagaimana notifikasi order baru via WhatsApp ke driver bekerja?',
    a: 'Saat ada order baru, server otomatis mengirim notifikasi WA (dan email/push jika aktif) ke driver yang berstatus Online. Begitu salah satu driver sudah mengambil pesanan, sistem langsung menghentikan pengiriman notif WA ke driver berikutnya agar tidak spam. Di email, alamat driver lain disembunyikan demi privasi.'
  },
  {
    cat: 'driver',
    q: 'Bagaimana cara berhenti menerima notifikasi order saat sedang istirahat?',
    a: 'Buka tab Driver lalu ubah status menjadi Offline (tombol "Set Offline"). Kamu tetap bisa memesan sebagai customer kapan saja saat offline, dan bisa menyalakan Online lagi saat siap narik.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa saya harus menunggu 5 menit sebelum membatalkan order?',
    a: 'Jeda 5 menit mencegah salah pencet dan order iseng yang bisa merugikan driver yang sudah bersiap atau menuju lokasi. Setelah order diambil driver, pembatalan karena harga tak cocok juga disertai sanksi jeda anti-iseng (3 menit untuk pemesan, 5 menit untuk driver).'
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana cara melaporkan driver/customer bermasalah?',
    a: 'Buka detail pesanan, masuk tab Ringkasan, lalu tekan tombol Laporkan. Laporan hanya dilihat Admin bersama riwayat chat pesanan. Admin dapat menindak akun bermasalah dengan Suspend (1 jam – 30 hari), Cabut mode driver, atau Banned permanen.'
  },
  {
    cat: 'open_po',
    q: 'Apa itu fitur Open PO Jastip Bareng dan di mana menunya?',
    a: 'Open PO memungkinkan driver yang sedang menuju tempat makan ramai (misalnya Mie Gacoan Banyumanik / Setiabudi) membuka slot titip bareng supaya ongkir lebih hemat. Menu Open PO berada di Sidebar kiri (desktop) atau tekan tombol Menu di pojok kiri atas (HP).'
  },
  {
    cat: 'open_po',
    q: 'Kenapa tidak ada Mie Gacoan Sekaran di pilihan lokasi?',
    a: 'Karena di sekitar Sekaran belum ada cabang resmi Mie Gacoan. Cabang terdekat dari UNNES Sekaran adalah Mie Gacoan Banyumanik (Jl. Sukun Raya) dan Mie Gacoan Setiabudi (Tembalang), sehingga estimasi tarif & jarak otomatis menyesuaikan cabang asli Semarang Atas.'
  },
  {
    cat: 'open_po',
    q: 'Bagaimana cara ikut nitip per item (termasuk pilih level Gacoan) di Open PO?',
    a: 'Buka menu Open PO → pilih PO yang masih aktif → tekan Ikut Nitip. Untuk PO Mie Gacoan, tersedia tombol cepat per kategori (Mie, Dimsum, Minuman) dengan pilihan level pedas (Lv 0–Lv 8). Kamu juga bisa menambahkan catatan item dan membatalkan titipan selama status masih Menunggu.'
  },
  {
    cat: 'open_po',
    q: 'Bagaimana cara host PO merekap pesanan peserta di kasir?',
    a: 'Host menekan Kelola peserta lalu memilih tab Rekap Item — semua pesanan yang sama otomatis digabung (mis. 3× Mie Gacoan Lv 2) lengkap dengan nama pemesan. Item bisa dicentang saat memesan dan disalin sekali klik dengan tombol Salin Rekap Item.'
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja Scan Struk / Nota Belanja otomatis (OCR)?',
    a: 'Khusus pesanan Jastip (dan peserta Open PO), driver dapat mengunggah foto struk/nota asli. Nesstip otomatis membaca total belanja (mengabaikan baris tunai, kembalian, dan pajak) lalu menghitung Total Akhir = Belanja Barang + Jasa Driver dan langsung memperbarui nominal QRIS Dinamis.'
  },
  {
    cat: 'pemesan',
    q: 'Di mana saya bisa melihat estimasi waktu (ETA) dan ulasan driver?',
    a: 'Estimasi waktu (~X mnt) tampil di samping jarak saat membuat pesanan, di papan order driver, dan di header detail pesanan. Di Beranda, ketuk kartu driver mana pun untuk melihat rating, jumlah order selesai, kendaraan (bisa disalin), jam aktif, dan ulasan pelanggan.'
  },
  {
    cat: 'driver',
    q: 'Kenapa ada pesan WA bertuliskan "Ini adalah pesan otomatis via bot Nesstip"?',
    a: 'Pesan notifikasi order baru dikirim otomatis oleh bot Nesstip, bukan dari nomor pribadi pemesan. Jangan membalas ke nomor bot tersebut — buka web Nesstip, klik Ambil order, lalu gunakan tombol WA pemesan yang baru muncul di dalam detail order.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa tombol "Hubungi pemesan via WhatsApp" tidak muncul sebelum order diambil?',
    a: 'Demi privasi dan keamanan kedua pihak, nomor WA serta tombol WhatsApp & Template WA hanya aktif setelah order resmi diambil (status Diterima / Otw / Jalan / Selesai) dan hanya terlihat oleh pemesan, driver yang mengambil, serta admin.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa muncul jeda / cooldown saat saya membatalkan lalu pesan lagi?',
    a: 'Pembatalan berulang memboroskan notifikasi WA/email ke driver serta merugikan driver yang sudah bersiap. Sistem menerapkan jeda minimum 90 detik antar order, maks. 2 order aktif bersamaan, serta cooldown otomatis (5 menit untuk 2× batal/jam, 15 menit untuk 3× batal/jam, dan 2 jam untuk 5× batal/24 jam).'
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
  const [openIdx, setOpenIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'all' && item.cat !== category) return false;
      if (!q) return true;
      return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
    });
  }, [query, category]);

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-[#022638]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0a3566] hover:bg-[#eef3f8]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 object-contain" />
              <span className="text-sm font-extrabold tracking-tight text-[#022638]">Panduan &amp; QnA Nesstip</span>
            </div>
          </div>

          <CsSupportButton label="CS WA" className="h-9 px-3.5" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero */}
        <section className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef3f8] px-3 py-1 text-[11px] font-extrabold text-[#0a3566]">
              <BookOpen className="h-3.5 w-3.5" />
              Pusat Bantuan &amp; Tutorial
            </span>
            <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-[#022638] sm:text-3xl">
              Cara pakai &amp; tanya jawab Nesstip
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Panduan lengkap mulai dari login, isi nomor WhatsApp, pesan anjem/jastip, bayar QRIS dinamis, hingga menjadi driver aktif di area UNNES.
            </p>
          </div>

          <div className="relative mt-5 max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpenIdx(0);
              }}
              placeholder="Cari pertanyaan (cth: QRIS, WhatsApp, batal 24 jam, stasiun)..."
              className="h-11 w-full rounded-2xl border border-slate-200 bg-[#f8fafc] pl-10 pr-4 text-sm outline-none placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white"
            />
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
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${guide.accent}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <h2 className="text-base font-extrabold text-[#022638]">{guide.title}</h2>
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
        <section className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: QrCode, title: 'Bayar langsung ke driver', desc: 'QRIS Dinamis mengunci nominal pas tanpa biaya tambahan platform.' },
            { icon: Clock, title: 'Auto-batal 24 jam', desc: 'Order tanpa driver otomatis dibatalkan sistem setelah 24 jam.' },
            { icon: ShieldCheck, title: 'Privasi chat & email', desc: 'Chat hanya dilihat pihak order & admin; email notif driver tidak saling terlihat.' }
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <Icon className="h-5 w-5 text-[#0a3566]" />
                <h3 className="mt-2 text-sm font-extrabold text-[#022638]">{card.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{card.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Filterable FAQ Accordion */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight text-[#022638]">
              Pertanyaan yang sering ditanyakan ({filtered.length})
            </h2>
            <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategory(c.id);
                      setOpenIdx(0);
                    }}
                    className={`anim-press shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold ${
                      active
                        ? 'border-[#0a3566] bg-[#0a3566] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-[#eef3f8]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada pertanyaan yang cocok dengan &ldquo;{query}&rdquo;. Coba kata kunci lain atau hubungi CS WA.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
              {filtered.map((item, idx) => {
                const isOpen = openIdx === idx;
                const catLabel = CATEGORIES.find((c) => c.id === item.cat)?.label || item.cat;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#f8fafc]"
                    >
                      <div className="min-w-0 space-y-1">
                        <span className="inline-flex rounded-md bg-[#eef3f8] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#0a3566]">
                          {catLabel}
                        </span>
                        <span className="block text-sm font-extrabold leading-snug text-[#022638]">{item.q}</span>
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
                        <div className="border-t border-slate-100 bg-[#f8fafc] px-5 py-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                          {item.a}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Quick Links & CS CTA */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-[#0a3566] p-6 text-white sm:flex-row sm:items-center sm:p-7">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold">Masih bingung atau butuh bantuan?</h2>
            <p className="text-xs text-blue-100/85 sm:text-sm">
              Tim CS Nesstip siap membantu lewat WhatsApp ({CS_WA_PHONE}).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/menfess')}
                className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-extrabold text-white hover:bg-white/20"
              >
                <MessageSquareHeart className="h-4 w-4" /> Buka Menfess
              </button>
            )}
            <CsSupportButton label="Chat CS via WA" className="h-10 bg-[#f7ca14] text-[#022638] hover:bg-[#f8ce31]" />
          </div>
        </section>
      </main>
    </div>
  );
}
