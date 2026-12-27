import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  ChevronDown,
  Search,
  ShoppingBag,
  X
} from 'lucide-react';
import { buildCsWaUrl, CS_WA_PHONE } from '../data/unnes';
import { CsSupportButton } from './CsSupportButton';
import { WhatsAppIcon } from './WhatsAppIcon';

const CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'pemesan', label: 'Pemesan' },
  { id: 'driver', label: 'Driver' },
  { id: 'bayar', label: 'Bayar' },
  { id: 'open_po', label: 'Open PO' },
  { id: 'arisan', label: 'Arisan' },
  { id: 'akun', label: 'Akun' },
  { id: 'keamanan', label: 'Aturan' }
];

const QUICK_GUIDES = [
  {
    id: 'pemesan',
    title: 'Panduan Pemesan',
    icon: ShoppingBag,
    accent: 'bg-[#0a3566] text-[#f7ca14]',
    steps: [
      'Masuk dengan Google atau kode OTP email biasa. Tidak wajib pakai email UNNES — akun @students.unnes.ac.id hanya otomatis terverifikasi lebih cepat.',
      'Lengkapi nomor WhatsApp aktif sekali di awal (format 08xxxxxxxxxx).',
      'Pilih Anjem atau Jastip, tentukan titik A dan B lewat mode Ketik, Peta, atau GPS.',
      'Cek estimasi ongkir & waktu, pilih QRIS atau Tunai, lalu kirim pesanan.',
      'Setelah driver mengambil order, cocokkan kode ketemu 4 digit, pantau di tab Bayar & Chat, lalu beri rating.'
    ]
  },
  {
    id: 'driver',
    title: 'Panduan Driver',
    icon: Bike,
    accent: 'bg-[#f7ca14] text-[#022638]',
    steps: [
      'Buka tab Profil lalu isi nama, WA aktif, dan info kendaraan (contoh: Beat Hitam · H 1234 AB).',
      'Upload foto QRIS statis sekali — otomatis tersinkron ke semua HP dan jadi QRIS Dinamis.',
      'Aktifkan mode driver, buka tab Driver, lalu nyalakan status Online & Bunyi ON.',
      'Cek rating pemesan, metode bayar, dan rute di papan order lalu klik Ambil.',
      'Ubah status Otw → Jalan → Selesai (untuk Jastip, isi total belanja akhir agar QRIS pas).'
    ]
  }
];

// Clean, scannable, YET detailed and practical answers (short intro + concrete bullets + edge cases)
const FAQ_ITEMS = [
  {
    cat: 'akun',
    q: 'Kenapa wajib mengisi nomor WhatsApp?',
    a: 'Nomor WhatsApp dibutuhkan supaya penjemputan, konfirmasi barang jastip, dan notifikasi order baru bisa berjalan cepat tanpa salah sasaran.',
    bullets: [
      'Cukup diisi sekali di awal sebelum memesan, ikut Open PO/Arisan, atau menjadi driver.',
      'Sistem otomatis menolak format nomor yang tidak valid atau pola palsu (seperti angka berulang/berurutan).',
      'Nomor WA pribadimu disembunyikan dan hanya terlihat oleh lawan transaksi pada pesanan yang sudah aktif.'
    ]
  },
  {
    cat: 'akun',
    q: 'Apakah jadi driver wajib pakai akun email UNNES? Apakah data saya aman?',
    a: 'Tidak wajib — kamu tetap bisa mendaftar dan aktif sebagai driver menggunakan email biasa seperti Gmail.',
    bullets: [
      'Pakai akun @students.unnes.ac.id, @mail.unnes.ac.id, atau @unnes.ac.id hanya membuat proses lebih cepat karena langsung otomatis terverifikasi tanpa menunggu lama.',
      'Semua akun (email biasa maupun UNNES) bisa menjadi driver selama nomor WA aktif sudah valid dan foto QRIS sudah terpasang.',
      'Data pribadimu (email, No. WA, foto KTM privat, dan riwayat order) aman: hanya dipakai untuk operasional transaksi & verifikasi keamanan, serta tidak dijual atau disalahgunakan.'
    ]
  },
  {
    cat: 'akun',
    q: 'Apa bedanya badge biru dan badge emas?',
    a: 'Kedua badge membantu pemesan dan driver menilai tingkat verifikasi akun sebelum bertransaksi.',
    bullets: [
      'Biru (Terverifikasi UNNES): diberikan otomatis jika masuk memakai email resmi @students.unnes.ac.id, @mail.unnes.ac.id, atau @unnes.ac.id.',
      'Emas (Rekomendasi Admin): verifikasi lanjutan opsional yang diberikan langsung oleh admin setelah memeriksa nomor WA, kendaraan, dan foto KTM privat.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Bagaimana cara pilih titik jemput dan tujuan di peta?',
    a: 'Kamu bisa memilih lokasi dengan tiga cara sesuai kenyamananmu saat sedang di jalan atau di kos.',
    bullets: [
      'Mode Ketik: ketik nama tempat, pilih saran otomatis sekitar UNNES, atau tempel tautan Google Maps (koordinat dibaca otomatis).',
      'Mode Peta: ketuk layar atau geser pin A (jemput) dan B (tujuan) langsung. Template cepat seperti Stasiun Tawang/Poncol otomatis mencoba mengambil lokasi GPS terkinimu.',
      'Tombol Layer: pindah antara tampilan Jalan (OpenStreetMap), Bersih (Esri Street), dan Satelit (Esri Imagery) untuk melihat gang kecil di Sekaran.',
      'Zoom bebas: bisa diperbesar sampai detail gang kos atau diperkecil untuk rute jarak jauh 100 km+.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Apakah tarif yang tampil sudah harga pasti?',
    a: 'Tidak — nominal dari Nesstip adalah acuan awal berdasarkan zona dan jarak lurus sekitar kampus UNNES.',
    bullets: [
      'Anjem mulai sekitar Rp 7.000, sedangkan Jastip mulai Rp 6.000 (+ Rp 2.000 per tempat beli tambahan).',
      'Harga akhir tetap fleksibel dan bisa disepakati bersama driver lewat chat jika ada kondisi khusus seperti hujan deras, jam malam, antre panjang, atau barang besar.',
      'Untuk Jastip, total akhir akan mencakup harga barang belanjaan asli sesuai struk toko.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Kapan chat dan pembayaran QRIS bisa dipakai?',
    a: 'Tab Bayar dan Chat sengaja baru aktif setelah ada driver yang mengambil pesananmu supaya tidak terjadi salah transfer ke orang yang salah.',
    bullets: [
      'Saat status masih Mencari driver, kamu hanya melihat ringkasan rute, timer tunggu, dan tombol batalkan (setelah 5 menit).',
      'Begitu status berubah menjadi Diterima driver, chat realtime, tombol WhatsApp, dan kode QRIS Dinamis langsung terbuka.',
      'Saat pesanan berstatus Selesai atau Dibatalkan, form kirim pesan dikunci otomatis agar riwayat transaksi tetap utuh untuk arsip atau laporan.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Apa fungsi Kode Ketemu 4 digit?',
    a: 'Setiap pesanan yang sudah diambil driver menghasilkan PIN 4 digit yang sama di layar pemesan dan driver.',
    bullets: [
      'Cocokkan angka tersebut saat bertemu di titik jemput atau serah terima jastip.',
      'Membantu mencegah salah naik motor atau salah terima pesanan di area ramai seperti gerbang FMIPA, FBS, atau depan Burjo.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Kalau pesanan lama belum diambil driver bagaimana?',
    a: 'Sistem memiliki pengingat dan pembersihan otomatis supaya kamu tidak menunggu tanpa kejelasan.',
    bullets: [
      'Setelah 10 menit masih Mencari driver: bot otomatis mengirim pengingat WhatsApp ke driver online dan satu pesan update status ke pemesan.',
      'Kamu juga tetap bisa membatalkan pesanan kapan saja setelah melewati jeda 5 menit pertama.',
      'Setelah 24 jam tetap tidak ada yang mengambil (dihitung dari jam jadwal untuk order terjadwal), pesanan otomatis dibatalkan agar papan order tetap bersih.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Bisakah jastip beberapa toko atau jadwalkan nanti?',
    a: 'Bisa keduanya langsung dari form Buat Pesanan.',
    bullets: [
      'Multi-tempat Jastip: tekan "+ Tambah tempat beli (+Rp 2rb)" untuk menitip dari hingga 6 toko atau warung berbeda dalam satu pesanan.',
      'Order terjadwal: aktifkan "Jadwalkan nanti" dan pilih tanggal serta jam minimal 5 menit dari waktu sekarang. Pesanan akan tetap muncul di papan driver dengan label jadwal.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Di mana melihat estimasi waktu dan ulasan driver?',
    a: 'Estimasi waktu (~X mnt) tampil otomatis di samping jarak saat membuat pesanan, di papan order driver, serta di header detail pesanan.',
    bullets: [
      'Di Beranda, ketuk kartu driver mana pun untuk melihat rata-rata rating, jumlah order selesai, jenis kendaraan (bisa disalin), jam aktif, dan ulasan pelanggan sebelumnya.',
      'Setelah menyelesaikan pesanan, kamu juga bisa menyimpan driver tersebut ke daftar Driver Favorit.'
    ]
  },
  {
    cat: 'driver',
    q: 'Apakah driver bisa memberi rating ke pemesan?',
    a: 'Ya, Nesstip menerapkan rating bintang dua arah untuk menjaga kepercayaan antara pemesan dan driver.',
    bullets: [
      'Setelah pesanan resmi Selesai, muncul kartu "Nilai pemesan" di detail order driver (1–5 bintang + catatan opsional).',
      'Rata-rata rating pemesan akan tampil di kartu order terbuka di papan driver sehingga driver bisa menilai rekam jejak pemesan sebelum mengambil order.'
    ]
  },
  {
    cat: 'driver',
    q: 'Bagaimana notifikasi order baru ke WA driver bekerja?',
    a: 'Setiap ada pesanan baru, server mengirimkan notifikasi ke driver yang berstatus Online lewat WhatsApp (dan email/Web Push jika diaktifkan).',
    bullets: [
      'Pengiriman WA memakai antrean otomatis dan langsung berhenti begitu ada satu driver yang mengambil pesanan agar tidak terjadi spam.',
      'Di notifikasi email, alamat email driver lain disembunyikan demi menjaga privasi semua driver.',
      'Pastikan nomor WA di Profil sudah aktif dan notifikasi browser diizinkan untuk mendapatkan push instan.'
    ]
  },
  {
    cat: 'driver',
    q: 'Cara berhenti menerima order saat istirahat?',
    a: 'Buka tab Driver lalu tekan tombol "Ubah ke Offline".',
    bullets: [
      'Saat Offline, namamu otomatis berhenti menerima notifikasi order baru dan tidak tampil sebagai siap narik.',
      'Kamu tetap bisa memakai akun yang sama untuk memesan Anjem, Jastip, Open PO, atau Arisan kapan saja.',
      'Aktifkan lagi ke Online kapan pun kamu siap menerima order.'
    ]
  },
  {
    cat: 'driver',
    q: 'Kenapa ada pesan WA dari bot otomatis?',
    a: 'Pesan notifikasi order baru bertuliskan "Ini adalah pesan otomatis via bot Nesstip" dikirim oleh sistem server, bukan dari nomor pribadi pemesan.',
    bullets: [
      'Jangan membalas langsung ke nomor bot tersebut karena pesanmu tidak akan masuk ke pemesan.',
      'Buka web Nesstip, klik Ambil order, lalu gunakan tab Chat atau tombol WhatsApp pribadi pemesan yang baru muncul di dalam detail pesanan.'
    ]
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja QRIS Dinamis?',
    a: 'Driver cukup mengunggah foto QRIS statis sekali di menu Profil (mendukung DANA, GoPay, OVO, ShopeePay, dan m-Banking).',
    bullets: [
      'Foto QRIS yang diunggah langsung tersimpan di server sehingga otomatis sinkron meski kamu login di perangkat/HP lain.',
      'Saat transaksi berlangsung, Nesstip mengubah payload EMVCo statis tersebut menjadi QRIS Dinamis dengan nominal terkunci pas sesuai total pesanan (jasa + belanja).',
      'Tidak ada potongan biaya platform — dana transfer langsung masuk ke rekening/e-wallet driver.'
    ]
  },
  {
    cat: 'bayar',
    q: 'Untuk Jastip, kapan total belanja diketahui?',
    a: 'Total belanja akhir diisi oleh driver setelah barang benar-benar dibeli (atau dikonfirmasi dulu lewat chat bila harga item berbeda).',
    bullets: [
      'Saat driver mengubah angka jasa atau belanja di tab Bayar, muncul pratinjau Total baru secara langsung sebelum disimpan.',
      'Begitu disimpan, kode QRIS Dinamis otomatis ikut berubah ke nominal terbaru dan pemesan bisa langsung scan lalu mengunggah bukti transfer.'
    ]
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja Scan Struk otomatis (OCR)?',
    a: 'Khusus pesanan Jastip, driver bisa mengunggah foto struk/nota belanja asli untuk mempermudah perhitungan total.',
    bullets: [
      'Sistem membaca angka total belanja secara otomatis dan berusaha mengabaikan baris tunai, kembalian, atau pajak yang bukan total akhir.',
      'Total Akhir dihitung otomatis sebagai Harga Belanja + Jasa Driver lalu langsung memperbarui QRIS Dinamis.',
      'Tetap periksa kembali angka hasil bacaan OCR sebelum menekan Simpan.'
    ]
  },
  {
    cat: 'open_po',
    q: 'Apa itu Open PO dan di mana menunya?',
    a: 'Open PO adalah fitur titip bareng saat driver memang sedang menuju tempat makan atau toko ramai sehingga ongkir menjadi lebih hemat.',
    bullets: [
      'Di desktop, menu Open PO ada di Sidebar kiri. Di HP, tekan tombol Menu di pojok kiri atas untuk membuka drawer.',
      'Setiap PO memiliki link unik yang bisa langsung dibagikan — saat dibuka, detail PO otomatis langsung tampil.',
      'Biaya jasa bisa diatur per item maupun flat sesuai pengaturan host.'
    ]
  },
  {
    cat: 'open_po',
    q: 'Kenapa tidak ada Mie Gacoan Sekaran?',
    a: 'Saat ini belum ada cabang resmi Mie Gacoan di sekitar Sekaran.',
    bullets: [
      'Cabang terdekat dari kampus UNNES adalah Mie Gacoan Banyumanik (Jl. Sukun Raya) dan Mie Gacoan Setiabudi (Tembalang).',
      'Jarak dan estimasi ongkir otomatis mengikuti lokasi cabang asli Semarang Atas tersebut agar perhitungan tetap realistis untuk driver.'
    ]
  },
  {
    cat: 'open_po',
    q: 'Bagaimana cara ikut nitip di Open PO?',
    a: 'Pilih Open PO yang masih berstatus terbuka dan belum melewati jam tutup, lalu tekan Ikut Nitip.',
    bullets: [
      'Untuk PO Mie Gacoan atau Kopi Kenangan, tersedia pilihan menu cepat lengkap dengan kategori dan level pedas (Lv 0–Lv 8).',
      'Harga dihitung realtime saat kamu menambah atau mengurangi item, lalu muncul dialog konfirmasi 2 lapis sebelum dikirim.',
      'Pemesan dapat mengunggah bukti bayar dan memakai tombol Laporkan dengan alasan jelas bila ada kendala dengan host.'
    ]
  },
  {
    cat: 'open_po',
    q: 'Bagaimana host merekap pesanan peserta?',
    a: 'Host menekan Kelola peserta pada kartu PO lalu membuka tab Rekap Item.',
    bullets: [
      'Semua item yang sama otomatis digabung (misalnya 3× Mie Gacoan Lv 2) lengkap dengan daftar nama pemesan dan nomor WA.',
      'Host bisa mencentang item yang sudah dibeli di kasir, memperbesar foto/info peserta, dan menyalin seluruh daftar sekali klik lewat tombol Salin Rekap Item.'
    ]
  },
  {
    cat: 'arisan',
    q: 'Bagaimana cara ikut dan bayar Arisan?',
    a: 'Arisan Nesstip memudahkan pengelolaan arisan kampus secara transparan lewat satu link unik.',
    bullets: [
      'Buka menu Arisan di sidebar/drawer atau buka langsung link undangan (nesstip.my.id/arisan/<kode>).',
      'Pastikan nomor WhatsApp aktif sudah tersimpan, lalu tekan gabung pada grup yang masih tersedia.',
      'Bayar iuran lewat kode QRIS yang tampil di tab Bayar lalu unggah bukti transfer agar admin bisa menandai lunas.'
    ]
  },
  {
    cat: 'arisan',
    q: 'Di mana link grup WA dan pengundian Arisan?',
    a: 'Koordinasi peserta dan pengundian pemenang dikelola langsung oleh admin grup arisan.',
    bullets: [
      'Setelah admin menambahkan tautan grup WhatsApp resmi, tombol Gabung grup WA otomatis muncul bagi anggota yang sudah bergabung.',
      'Admin dapat mengunduh/menyalin rekap anggota serta menjalankan pengundian pemenang setelah kuota dan status pembayaran beres.'
    ]
  },
  {
    cat: 'keamanan',
    q: 'Kenapa harus menunggu 5 menit sebelum membatalkan order?',
    a: 'Jeda minimal 5 menit dibuat untuk mencegah salah pencet dan order iseng yang merugikan driver yang sudah bersiap atau menuju lokasi.',
    bullets: [
      'Aturan ini dikunci di tiga lapisan sekaligus: tombol tampilan, validasi API, dan trigger database server (jam HP tidak bisa memanipulasi jeda).',
      'Berlaku untuk pemesan baik sebelum diambil (Mencari driver) maupun saat order sudah berjalan.',
      'Driver tetap bebas membatalkan tanpa sanksi bila toko tutup, barang habis, order lama, atau pemesan tidak merespons.'
    ]
  },
  {
    cat: 'keamanan',
    q: 'Berapa batas batal harian dan apa bedanya Suspend dengan Banned?',
    a: 'Sistem membatasi pembatalan berulang secara otomatis sekaligus menyediakan penindakan manual oleh admin untuk pelanggaran berat.',
    bullets: [
      'Batas batal harian: maks. 3× pembatalan pemesan dalam 24 jam. Melebihi batas otomatis memicu jeda ringan 30 menit sebelum bisa membuat order baru.',
      'Alasan bebas sanksi dari driver, sistem (auto-batal 24 jam), atau admin tidak dihitung ke batas tersebut.',
      'Suspend sementara: akses buat/ambil order dijeda sampai waktu tertentu lengkap dengan hitung mundur, alasan, dan tombol ajukan banding. Kamu tetap bisa melihat riwayat pesanan lama.',
      'Banned permanen: seluruh akses akun dikunci ke layar Banned permanen (bisa mengajukan banding via CS WA atau keluar dari akun).'
    ]
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana fitur Bagikan Rute dan CS / Darurat?',
    a: 'Kedua tombol keamanan ini otomatis muncul di tab Ringkasan selama pesanan sedang aktif (Diterima, Otw, atau Jalan).',
    bullets: [
      'Bagikan rute: mengirim ringkasan perjalanan berisi kode ketemu, nama & plat driver, titik A→B, dan status lewat menu Share HP (atau salin otomatis).',
      'CS / Darurat: membuka chat WhatsApp CS Nesstip dengan ID order, kode ketemu, rute, dan status yang sudah terisi otomatis agar admin bisa langsung membantu.'
    ]
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana cara melaporkan akun bermasalah?',
    a: 'Buka detail pesanan yang bermasalah → masuk tab Ringkasan → tekan tombol Laporkan.',
    bullets: [
      'Pilih alasan yang sesuai (misalnya order fiktif, tidak merespons, atau perilaku tidak sopan) lalu tuliskan kronologi singkat.',
      'Laporan bersifat rahasia dan hanya dilihat Admin bersama riwayat chat pesanan sebagai bahan penindakan (Suspend, cabut mode driver, atau Banned).'
    ]
  },
  {
    cat: 'keamanan',
    q: 'Kenapa tombol WhatsApp baru muncul setelah order diambil?',
    a: 'Demi melindungi privasi kedua belah pihak dari penyalahgunaan atau pesan spam di luar transaksi.',
    bullets: [
      'Selama order masih terbuka (Mencari driver), nomor WA pribadi pemesan disembunyikan dari papan publik.',
      'Begitu order diambil, tombol WhatsApp dan Template WA aktif khusus untuk pemesan, driver yang mengambil, dan admin.'
    ]
  },
  {
    cat: 'akun',
    q: 'Apa itu Menfess Anonim?',
    a: 'Menfess Anonim (/menfess) adalah papan pesan anonim khusus mahasiswa UNNES untuk berbagi cerita, pertanyaan, info kampus, atau salam tanpa menampilkan identitas.',
    bullets: [
      'Bisa diakses dan dibaca langsung tanpa harus membuat pesanan.',
      'Balasan pada setiap menfess juga tetap anonim dan dapat dibagikan ke Saluran WA Nesstip oleh admin.'
    ]
  }
];

export function QnaPage({ onBack, onNavigate }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [openQ, setOpenQ] = useState(FAQ_ITEMS[0].q);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'all' && item.cat !== category) return false;
      if (!q) return true;
      const hay = [item.q, item.a || '', ...(item.bullets || [])].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [query, category]);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#022638]">
      {/* Simple, calm sticky header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="anim-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0a3566] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali</span>
          </button>

          <div className="hidden items-center gap-2 sm:flex">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-6 w-6 object-contain" />
            <span className="text-sm font-extrabold text-[#022638]">Bantuan Nesstip</span>
          </div>

          <CsSupportButton label="CS WA" className="h-9 shrink-0 px-3.5" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        {/* Clean, airy header — zero background dots, zero pill clutter */}
        <section className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-[#022638] sm:text-4xl">
              Panduan &amp; Tanya Jawab
            </h1>
            <p className="text-[15px] leading-relaxed text-slate-600">
              Cara pesan, jadi driver, pembayaran QRIS, Open PO, Arisan, dan aturan di Nesstip.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpenQ('');
              }}
              placeholder="Cari pertanyaan..."
              aria-label="Cari pertanyaan"
              className="h-12 w-full rounded-2xl border border-slate-300/80 bg-white pl-11 pr-11 text-[15px] text-[#022638] shadow-xs outline-none transition-colors placeholder:text-slate-400 focus:border-[#0a3566] focus:ring-2 focus:ring-[#0a3566]/10"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="anim-press absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>

        {/* Quick 2-column guides with large, readable text */}
        {!query.trim() && (
          <section className="grid gap-4 sm:grid-cols-2" aria-label="Panduan singkat">
            {QUICK_GUIDES.map((guide) => {
              const Icon = guide.icon;
              return (
                <div
                  key={guide.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6"
                >
                  <div className="mb-4 flex items-center gap-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${guide.accent}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <h2 className="text-base font-extrabold text-[#022638]">{guide.title}</h2>
                  </div>
                  <ol className="space-y-2.5 text-[14px] leading-relaxed text-slate-700">
                    {guide.steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-[#0a3566]">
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
        )}

        {/* FAQ section with clean horizontal underline tabs */}
        <section className="space-y-4">
          <div className="flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none]">
            {CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCategory(c.id);
                    setOpenQ('');
                  }}
                  className={`relative shrink-0 whitespace-nowrap px-3.5 py-2.5 text-[14px] font-bold transition-colors ${
                    active ? 'text-[#0a3566]' : 'text-slate-500 hover:text-[#022638]'
                  }`}
                >
                  {c.label}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-[#0a3566]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="text-[15px] text-slate-600">
                Tidak ada hasil untuk <strong>&ldquo;{query}&rdquo;</strong>.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
                className="anim-press inline-flex h-10 items-center rounded-xl bg-[#0a3566] px-4 text-sm font-bold text-white hover:bg-[#022638]"
              >
                Tampilkan semua
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
              {filtered.map((item) => {
                const isOpen = openQ === item.q;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenQ(isOpen ? '' : item.q)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4.5 text-left transition-colors hover:bg-slate-50/80 sm:px-6"
                    >
                      <span
                        className={`text-[15px] leading-snug sm:text-base ${
                          isOpen ? 'font-extrabold text-[#0a3566]' : 'font-semibold text-[#022638]'
                        }`}
                      >
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#0a3566]' : ''
                        }`}
                      />
                    </button>

                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="space-y-2.5 px-5 pb-5 pt-0.5 text-[14px] leading-[1.7] text-slate-700 sm:px-6 sm:text-[15px]">
                          {item.a && <p>{item.a}</p>}
                          {item.bullets && (
                            <ul className="list-disc space-y-1.5 pl-5">
                              {item.bullets.map((b, i) => (
                                <li key={i}>{b}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiet, clear support card */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <h2 className="text-base font-extrabold text-[#022638]">Masih ada pertanyaan?</h2>
            <p className="text-sm text-slate-600">Hubungi CS Nesstip di WhatsApp ({CS_WA_PHONE}).</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/menfess')}
                className="anim-press inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Menfess
              </button>
            )}
            <a
              href={buildCsWaUrl('Halo CS Nesstip, saya butuh bantuan setelah membaca halaman QnA.')}
              target="_blank"
              rel="noreferrer"
              className="anim-press inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-extrabold text-[#022638] hover:bg-[#20bd5a]"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              <span>Chat CS WA</span>
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
