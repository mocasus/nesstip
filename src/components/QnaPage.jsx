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
      'Masuk dengan Google atau OTP email kampus.',
      'Isi nomor WhatsApp aktif sekali saja.',
      'Pilih Anjem atau Jastip, lalu tentukan titik A dan B.',
      'Cek tarif acuan, pilih QRIS atau Tunai, lalu pesan.',
      'Cocokkan kode ketemu 4 digit saat driver datang.'
    ]
  },
  {
    id: 'driver',
    title: 'Panduan Driver',
    icon: Bike,
    accent: 'bg-[#f7ca14] text-[#022638]',
    steps: [
      'Lengkapi Profil: nama, WA aktif, dan info kendaraan.',
      'Upload foto QRIS statis sekali (otomatis sinkron semua HP).',
      'Aktifkan mode driver lalu ubah status ke Online.',
      'Klik Ambil saat order masuk dari web atau notif WA.',
      'Ubah status Otw → Jalan → Selesai setelah sampai.'
    ]
  }
];

// Each answer uses short readable paragraphs or crisp bullet points — no dense walls of text
const FAQ_ITEMS = [
  {
    cat: 'akun',
    q: 'Kenapa wajib mengisi nomor WhatsApp?',
    a: 'Agar komunikasi jemput, antar, dan notifikasi order berjalan cepat.',
    bullets: [
      'Cukup diisi sekali di awal.',
      'Hanya terlihat oleh lawan transaksi pada order aktif.',
      'Nomor dicek otomatis agar tidak ada nomor palsu.'
    ]
  },
  {
    cat: 'akun',
    q: 'Apa bedanya badge biru dan badge emas?',
    bullets: [
      'Biru (Terverifikasi UNNES): otomatis untuk email resmi @unnes.ac.id / @students.unnes.ac.id.',
      'Emas (Rekomendasi Admin): diberikan admin setelah cek WA, kendaraan, dan KTM privat.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Bagaimana cara pilih titik jemput dan tujuan di peta?',
    bullets: [
      'Mode Ketik: ketik nama tempat, pilih saran UNNES, atau tempel link Google Maps.',
      'Mode Peta: ketuk atau geser pin A (jemput) dan B (tujuan).',
      'Tombol Layer: ganti tampilan Jalan, Bersih, atau Satelit.',
      'Bisa di-zoom dari detail gang kos hingga rute di atas 100 km.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Apakah tarif yang tampil sudah harga pasti?',
    a: 'Belum. Harga yang tampil hanya acuan awal (Anjem mulai Rp 7.000, Jastip mulai Rp 6.000 + Rp 2.000 per toko tambahan). Nominal akhir bisa disepakati bersama driver lewat chat.'
  },
  {
    cat: 'pemesan',
    q: 'Kapan chat dan pembayaran QRIS bisa dipakai?',
    a: 'Setelah ada driver yang mengambil pesananmu. Selama masih mencari driver, pembayaran ditutup agar tidak salah transfer. Saat order selesai atau batal, chat otomatis dikunci.'
  },
  {
    cat: 'pemesan',
    q: 'Apa fungsi Kode Ketemu 4 digit?',
    a: 'PIN 4 digit yang sama tampil di layar pemesan dan driver. Cocokkan saat bertemu supaya tidak salah naik motor atau salah terima titipan di area ramai kampus.'
  },
  {
    cat: 'pemesan',
    q: 'Kalau pesanan lama belum diambil driver bagaimana?',
    bullets: [
      'Setelah 10 menit: bot otomatis mengirim pengingat WA ke driver online dan update ke pemesan.',
      'Setelah 24 jam tanpa driver: pesanan otomatis dibatalkan agar papan order tetap bersih.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Bisakah jastip beberapa toko atau jadwalkan nanti?',
    bullets: [
      'Tekan "+ Tambah tempat beli (+Rp 2rb)" untuk hingga 6 toko sekaligus.',
      'Aktifkan "Jadwalkan nanti" minimal 5 menit dari sekarang.'
    ]
  },
  {
    cat: 'pemesan',
    q: 'Di mana melihat estimasi waktu dan ulasan driver?',
    a: 'Estimasi waktu (~X mnt) tampil di samping jarak. Ketuk kartu driver di Beranda untuk melihat rating, kendaraan, jam aktif, dan ulasan.'
  },
  {
    cat: 'driver',
    q: 'Apakah driver bisa memberi rating ke pemesan?',
    a: 'Bisa. Setelah order selesai, driver bisa menilai pemesan dengan bintang dan catatan singkat. Rata-rata rating pemesan akan tampil di papan order.'
  },
  {
    cat: 'driver',
    q: 'Bagaimana notifikasi order baru ke WA driver bekerja?',
    a: 'Saat ada order baru, bot mengirim notif WA ke driver yang sedang Online. Begitu satu driver mengambil order, pengiriman ke driver berikutnya otomatis berhenti agar tidak spam.'
  },
  {
    cat: 'driver',
    q: 'Cara berhenti menerima order saat istirahat?',
    a: 'Buka tab Driver lalu tekan "Ubah ke Offline". Kamu tetap bisa memesan sebagai customer seperti biasa.'
  },
  {
    cat: 'driver',
    q: 'Kenapa ada pesan WA dari bot otomatis?',
    a: 'Notifikasi order dikirim oleh bot Nesstip, bukan nomor pribadi pemesan. Jangan membalas ke bot — buka aplikasi, ambil order, lalu hubungi pemesan lewat tombol WA di dalam pesanan.'
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja QRIS Dinamis?',
    a: 'Driver upload foto QRIS statis sekali di Profil (langsung sinkron di semua HP). Saat ada pesanan, nominal otomatis terkunci pas di kode QRIS — tinggal scan lewat DANA, GoPay, OVO, ShopeePay, atau m-Banking.'
  },
  {
    cat: 'bayar',
    q: 'Untuk Jastip, kapan total belanja diketahui?',
    a: 'Driver akan mengisi total belanja dan ongkir akhir di tab Bayar (lengkap dengan pratinjau total baru). Begitu disimpan, kode QRIS langsung mengikuti nominal terbaru.'
  },
  {
    cat: 'bayar',
    q: 'Bagaimana cara kerja Scan Struk otomatis (OCR)?',
    a: 'Driver cukup upload foto struk belanja asli. Sistem otomatis membaca total belanja (mengabaikan baris tunai, kembalian, dan pajak) lalu memperbarui total QRIS.'
  },
  {
    cat: 'open_po',
    q: 'Apa itu Open PO dan di mana menunya?',
    a: 'Open PO adalah titip bareng saat driver menuju tempat ramai seperti Mie Gacoan atau Kopi Kenangan supaya ongkir lebih hemat. Menunya ada di Sidebar kiri (desktop) atau tombol Menu kiri atas (HP).'
  },
  {
    cat: 'open_po',
    q: 'Kenapa tidak ada Mie Gacoan Sekaran?',
    a: 'Belum ada cabang resmi di Sekaran. Cabang terdekat adalah Mie Gacoan Banyumanik (Jl. Sukun Raya) dan Setiabudi (Tembalang), sehingga jarak & tarif mengikuti cabang asli.'
  },
  {
    cat: 'open_po',
    q: 'Bagaimana cara ikut nitip di Open PO?',
    a: 'Buka Open PO, pilih PO yang aktif, lalu tekan Ikut Nitip. Untuk Mie Gacoan tersedia pilihan cepat per menu beserta level pedas (Lv 0–Lv 8).'
  },
  {
    cat: 'open_po',
    q: 'Bagaimana host merekap pesanan peserta?',
    a: 'Tekan Kelola peserta lalu buka tab Rekap Item. Pesanan yang sama otomatis digabung (misalnya 3× Mie Gacoan Lv 2) dan bisa disalin sekali klik.'
  },
  {
    cat: 'arisan',
    q: 'Bagaimana cara ikut dan bayar Arisan?',
    bullets: [
      'Buka menu Arisan atau buka link undangan nesstip.my.id/arisan/kode.',
      'Pastikan nomor WA sudah terisi, lalu gabung ke grup yang tersedia.',
      'Bayar iuran lewat QRIS di tab Bayar lalu upload bukti transfer.'
    ]
  },
  {
    cat: 'arisan',
    q: 'Di mana link grup WA dan pengundian Arisan?',
    a: 'Setelah admin memasang link grup WhatsApp, tombol Gabung grup WA otomatis muncul untuk anggota. Pengundian dilakukan admin saat kuota dan pembayaran sudah beres.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa harus menunggu 5 menit sebelum membatalkan order?',
    a: 'Agar tidak terjadi salah pencet atau order iseng yang merugikan driver yang sudah bersiap. Aturan ini dikunci di tampilan, API, dan server. Driver tetap bebas membatalkan tanpa sanksi bila toko tutup atau barang habis.'
  },
  {
    cat: 'keamanan',
    q: 'Berapa batas batal harian per akun?',
    bullets: [
      'Maksimal 3× pembatalan pemesan dalam 24 jam.',
      'Melebihi batas akan memicu jeda otomatis 30 menit.',
      'Pembatalan bebas sanksi (toko tutup / order lama / sistem) tidak dihitung.'
    ]
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana fitur Bagikan Rute dan CS / Darurat?',
    a: 'Pada order aktif, tekan Bagikan rute untuk mengirim kode ketemu, nama & plat driver, serta rute A→B ke teman/keluarga. Jika ada kendala di jalan, tekan CS / Darurat untuk langsung chat WhatsApp CS.'
  },
  {
    cat: 'keamanan',
    q: 'Bagaimana cara melaporkan akun bermasalah?',
    a: 'Buka detail pesanan → tab Ringkasan → tekan Laporkan. Laporan hanya dilihat Admin bersama riwayat chat untuk tindakan Suspend, cabut mode driver, atau Banned.'
  },
  {
    cat: 'keamanan',
    q: 'Kenapa tombol WhatsApp baru muncul setelah order diambil?',
    a: 'Demi privasi kedua pihak. Nomor WA dan tombol WhatsApp hanya muncul pada pesanan yang sudah diambil dan hanya bisa dilihat pemesan, driver tersebut, serta admin.'
  },
  {
    cat: 'akun',
    q: 'Apa itu Menfess Anonim?',
    a: 'Papan pesan anonim mahasiswa UNNES (/menfess) untuk berbagi cerita atau salam kampus tanpa menampilkan identitas pengirim. Bisa dipakai langsung tanpa harus memesan.'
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
              Cara pesan, jadi driver, pembayaran QRIS, dan aturan di Nesstip.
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
