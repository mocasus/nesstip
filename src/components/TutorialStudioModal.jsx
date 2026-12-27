import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bike,
  Check,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Power,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  UserCheck,
  X
} from 'lucide-react';

const CUSTOMER_STEPS = [
  {
    id: 'c-pick',
    title: 'Pilih Anjem atau Jastip',
    desc: 'Ketuk tombol Anjem untuk antar-jemput atau Jastip untuk titip belanja sekitar UNNES.',
    tip: 'Tarif yang muncul adalah acuan awal — tetap fleksibel & tanpa biaya platform.'
  },
  {
    id: 'c-route',
    title: 'Isi Titik A → B & Cek Estimasi',
    desc: 'Ketik lokasi, tempel link Google Maps, atau geser pin di peta. Estimasi ongkir & waktu langsung tampil.',
    tip: 'Jastip bisa menambah hingga 6 toko dalam satu pesanan (+Rp 2rb/toko).'
  },
  {
    id: 'c-pin',
    title: 'Cocokkan Kode Ketemu 4 Digit',
    desc: 'Begitu driver mengambil order, muncul Kode Ketemu 4 digit serta tombol Bagikan Rute & CS Darurat.',
    tip: 'Bisa batalkan pesanan setelah jeda minimal 5 menit pertama.'
  },
  {
    id: 'c-pay',
    title: 'Scan QRIS Dinamis & Chat Driver',
    desc: 'Tab Bayar otomatis membuat QRIS Dinamis dengan nominal terkunci pas sesuai total pesanan.',
    tip: 'Nomor WhatsApp pribadi baru terbuka setelah driver mengambil order.'
  },
  {
    id: 'c-done',
    title: 'Konfirmasi Selesai & Beri Rating',
    desc: 'Setelah sampai, tekan Konfirmasi Selesai dan beri bintang/ulasan agar driver makin terpercaya.',
    tip: 'Ulasanmu tampil di kartu driver & bisa dilihat mahasiswa lain.'
  }
];

const DRIVER_STEPS = [
  {
    id: 'd-profile',
    title: 'Lengkapi WA & Info Kendaraan',
    desc: 'Buka tab Profil, isi No. WhatsApp aktif & kendaraan. Tidak wajib pakai email UNNES!',
    tip: 'Email Gmail biasa boleh; email @students.unnes.ac.id hanya otomatis terverifikasi lebih cepat.'
  },
  {
    id: 'd-qris',
    title: 'Upload QRIS Dinamis Valid',
    desc: 'Upload screenshot asli QRIS (DANA/GoPay/OVO/ShopeePay/m-Banking) hingga muncul badge hijau valid.',
    tip: 'Foto buram, miring, atau bukan QRIS otomatis ditolak agar pembayaran selalu nominal pas.'
  },
  {
    id: 'd-online',
    title: 'Nyalakan Online & Push HP',
    desc: 'Masuk tab Driver, tekan Mulai Online, aktifkan Suara & Push HP agar notifikasi order baru langsung bunyi.',
    tip: 'Kamu bisa Matikan Online kapan saja saat kuliah atau istirahat.'
  },
  {
    id: 'd-take',
    title: 'Cek Order Board & Klik Ambil',
    desc: 'Filter Anjem/Jastip, cek rute A→B, jarak, dan rating pemesan lalu tekan Ambil untuk mengunci order.',
    tip: 'Setelah diambil, Kode Ketemu 4 digit, chat, dan tombol WA pemesan langsung aktif.'
  },
  {
    id: 'd-rate',
    title: 'Antar, Selesai & Nilai Pemesan',
    desc: 'Geser status Otw → Jalan → Selesai. Buka Riwayat Selesai untuk memberi rating 2 arah ke pemesan.',
    tip: 'Uang masuk langsung ke rekening/e-wallet kamu 100% tanpa potongan.'
  }
];

function Spot({ active, onClick, className = '', children }) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
      className={`relative transition-all duration-300 ${
        active
          ? 'z-20 scale-[1.02] cursor-pointer rounded-2xl ring-[2.5px] ring-[#f7ca14] shadow-[0_0_0_5px_rgba(247,202,20,0.28),0_12px_28px_rgba(2,38,56,0.28)]'
          : 'opacity-45'
      } ${className}`}
    >
      {active && (
        <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-30 flex h-4 w-4 items-center justify-center">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#f7ca14] opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#f7ca14] ring-2 ring-[#022638]" />
        </span>
      )}
      {children}
    </div>
  );
}

function CustomerMockup({ stepIdx, onAdvance }) {
  return (
    <div className="space-y-3 text-xs">
      {/* Screen 1: Hero pick Anjem/Jastip */}
      {stepIdx === 0 && (
        <div className="space-y-3 rounded-2xl bg-[linear-gradient(135deg,#022638_0%,#0a3566_70%,#0d417d_100%)] p-3.5 text-white">
          <div className="flex items-center justify-between text-[10px] opacity-80">
            <span className="rounded-full bg-white/15 px-2 py-0.5 font-bold text-[#f7ca14]">Halo, Raka</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-200">• 3 online</span>
          </div>
          <p className="text-sm font-extrabold leading-snug">Mau dijemput atau nitip apa hari ini?</p>
          <Spot active onClick={onAdvance}>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#022638]/40 p-1">
              <div className="flex items-center justify-center gap-1.5 rounded-xl bg-[#f7ca14] py-2.5 font-extrabold text-[#022638]">
                <Bike className="h-3.5 w-3.5" /> Anjem <span className="text-[9px] opacity-75">~7rb</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 font-extrabold text-[#022638]">
                <ShoppingBag className="h-3.5 w-3.5 text-[#b78900]" /> Jastip <span className="text-[9px] text-slate-500">~6rb</span>
              </div>
            </div>
          </Spot>
        </div>
      )}

      {/* Screen 2: Route A -> B */}
      {stepIdx === 1 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#022638]">
            <span>Buat Pesanan Anjem</span>
            <span className="rounded-full bg-[#eef3f8] px-2 py-0.5 text-[10px] text-[#0a3566]">Contoh</span>
          </div>
          <Spot active onClick={onAdvance} className="space-y-2 rounded-xl bg-[#f8fafc] p-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#0a3566] text-[9px] font-extrabold text-[#f7ca14]">A</span>
              <span className="truncate font-bold text-[#022638]">FMIPA Gedung D6 UNNES</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#f7ca14] text-[9px] font-extrabold text-[#022638]">B</span>
              <span className="truncate font-bold text-[#022638]">Kos Sekaran Gang Mangga</span>
            </div>
            <div className="flex items-center justify-between pt-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                <MapPin className="h-3 w-3 text-[#0a3566]" /> 1.4 km · ~5 mnt
              </span>
              <span className="num font-extrabold text-[#0a3566]">~Rp 7.000</span>
            </div>
          </Spot>
          <div className="flex h-9 items-center justify-center rounded-xl bg-[#0a3566] font-extrabold text-[#f7ca14] opacity-55">
            Pesan sekarang
          </div>
        </div>
      )}

      {/* Screen 3: Handshake PIN & Safety */}
      {stepIdx === 2 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
              Driver menuju lokasi
            </span>
            <span className="text-[10px] font-bold text-slate-400">Bima Sakti</span>
          </div>
          <Spot active onClick={onAdvance} className="rounded-xl border border-[#0a3566]/15 bg-[#f4f7fb] p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">Kode ketemu</p>
                <p className="num text-2xl font-extrabold tracking-[0.22em] text-[#0a3566]">4821</p>
              </div>
              <div className="space-y-1 text-right text-[10px] font-bold">
                <div className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[#0a3566]">Bagikan rute</div>
                <div className="rounded-lg bg-rose-50 px-2 py-1 text-rose-700">CS / Darurat</div>
              </div>
            </div>
          </Spot>
          <p className="text-center text-[10px] text-slate-400">Cocokkan PIN dengan driver saat bertemu</p>
        </div>
      )}

      {/* Screen 4: Dynamic QRIS & Chat */}
      {stepIdx === 3 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-center text-[10px] font-bold">
            <span className="rounded-lg py-1 text-slate-400">Ringkasan</span>
            <span className="rounded-lg bg-[#0a3566] py-1 text-white">Bayar</span>
            <span className="rounded-lg py-1 text-slate-400">Chat</span>
          </div>
          <Spot active onClick={onAdvance} className="flex flex-col items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] shadow-xs">
              <QrCode className="h-11 w-11" />
            </div>
            <span className="text-[10px] font-bold text-emerald-800">QRIS Dinamis · Nominal Terkunci</span>
            <span className="num text-base font-extrabold text-[#0a3566]">Rp 7.000</span>
          </Spot>
          <div className="flex items-center justify-center gap-1.5 rounded-xl bg-[#f4f7fb] py-1.5 text-[10px] font-bold text-[#0a3566] opacity-65">
            <MessageCircle className="h-3.5 w-3.5" /> Chat &amp; WA driver sudah terbuka
          </div>
        </div>
      )}

      {/* Screen 5: Complete & 2-Way Rating */}
      {stepIdx === 4 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span className="font-extrabold">Pesanan selesai!</span>
          </div>
          <Spot active onClick={onAdvance} className="space-y-2 rounded-xl border border-amber-200 bg-[#fffdf2] p-3">
            <p className="text-[11px] font-extrabold text-[#022638]">Beri rating untuk Bima Sakti</p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className="h-5 w-5 fill-[#f7ca14] text-[#d4a400]" />
              ))}
            </div>
            <div className="rounded-lg border border-amber-200/80 bg-white px-2.5 py-1.5 text-[10px] text-slate-600">
              “Cepat &amp; ramah banget!”
            </div>
          </Spot>
          <p className="text-center text-[10px] font-semibold text-slate-500">
            Ulasan tampil publik di kartu driver
          </p>
        </div>
      )}
    </div>
  );
}

function DriverMockup({ stepIdx, onAdvance }) {
  return (
    <div className="space-y-3 text-xs">
      {/* Step 1: Profile & WA + Optional UNNES */}
      {stepIdx === 0 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0a3566] text-[11px] font-extrabold text-[#f7ca14]">D</span>
            <div className="min-w-0">
              <p className="truncate font-extrabold text-[#022638]">Dimas Saputra</p>
              <p className="truncate text-[10px] text-slate-400">dimas@gmail.com (tetap bisa!)</p>
            </div>
          </div>
          <Spot active onClick={onAdvance} className="space-y-1.5 rounded-xl bg-[#f8fafc] p-2.5">
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10px]">
              <span className="font-bold text-slate-600">No. WhatsApp</span>
              <span className="num font-extrabold text-emerald-700">0856xxxx7264 ✓</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px]">
              <span className="font-bold text-slate-600">Kendaraan</span>
              <span className="font-extrabold text-[#022638]">Beat Hitam · H 4321 XY</span>
            </div>
          </Spot>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
            <span>Tidak wajib email UNNES · Data aman</span>
          </div>
        </div>
      )}

      {/* Step 2: Valid Dynamic QRIS */}
      {stepIdx === 1 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="font-extrabold text-[#022638]">QRIS Dinamis Driver</p>
          <Spot active onClick={onAdvance} className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566]">
              <QrCode className="h-9 w-9" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
              <Check className="h-3 w-3" /> QRIS Dinamis valid · DIMAS
            </span>
          </Spot>
          <div className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-center text-[10px] font-semibold text-rose-700 opacity-75">
            Foto buram / statis otomatis ditolak sistem
          </div>
        </div>
      )}

      {/* Step 3: Online & Push HP */}
      {stepIdx === 2 && (
        <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-[linear-gradient(135deg,#ffffff_0%,#f0fdf4_100%)] p-3.5">
          <Spot active onClick={onAdvance} className="flex items-center justify-between gap-2 rounded-xl bg-white p-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Bike className="h-4 w-4" />
              </span>
              <div>
                <p className="font-extrabold text-[#022638]">Siap Terima Order</p>
                <p className="text-[10px] text-emerald-700">• ONLINE</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-extrabold text-white">
              <Power className="h-3 w-3" /> ON
            </span>
          </Spot>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
            <div className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[#0a3566]">
              <Bell className="h-3 w-3" /> Suara Aktif
            </div>
            <div className="flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-emerald-800">
              <CheckCircle2 className="h-3 w-3" /> Push ON
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Order Board Take */}
      {stepIdx === 3 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[10px] font-extrabold text-[#0a3566]">
            <span>Anjem · QRIS · 1.4 km</span>
            <span className="rounded-full bg-[#fff9db] px-1.5 py-0.5 text-[#755800]">★ 5.0</span>
          </div>
          <div className="space-y-1 text-[11px] font-bold text-[#022638]">
            <p className="truncate">A · FMIPA Gedung D6</p>
            <p className="truncate text-slate-500">B · Kos Sekaran Gang Mangga</p>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <span className="num text-sm font-extrabold text-[#022638]">~Rp 7.000</span>
            <Spot active onClick={onAdvance}>
              <span className="inline-flex h-8 items-center rounded-xl bg-[#0a3566] px-4 text-[11px] font-extrabold text-[#f7ca14]">
                Ambil Order
              </span>
            </Spot>
          </div>
        </div>
      )}

      {/* Step 5: Complete & 2-Way Rating */}
      {stepIdx === 4 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="grid grid-cols-3 gap-1 text-center text-[10px] font-extrabold">
            <span className="rounded-lg bg-slate-100 py-1 text-slate-500">Otw</span>
            <span className="rounded-lg bg-slate-100 py-1 text-slate-500">Jalan</span>
            <span className="rounded-lg bg-emerald-600 py-1 text-white">Selesai ✓</span>
          </div>
          <Spot active onClick={onAdvance} className="space-y-1.5 rounded-xl border border-[#0a3566]/15 bg-[#f4f7fb] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#022638]">
              <UserCheck className="h-3.5 w-3.5 text-[#0a3566]" /> Nilai pemesan: Raka
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className="h-4 w-4 fill-[#f7ca14] text-[#d4a400]" />
              ))}
            </div>
            <p className="text-[10px] text-slate-500">Tersimpan di Riwayat Selesai · 0% potongan</p>
          </Spot>
        </div>
      )}
    </div>
  );
}

export function TutorialStudioModal({ open, initialTrack = 'customer', onClose, onStartOrder, onOpenProfile, onStartLiveTour }) {
  const [track, setTrack] = useState(initialTrack);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setTrack(initialTrack);
      setStepIdx(0);
    }
  }, [open, initialTrack]);

  const steps = track === 'driver' ? DRIVER_STEPS : CUSTOMER_STEPS;
  const current = steps[stepIdx] || steps[0];
  const isLast = stepIdx >= steps.length - 1;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      else if (e.key === 'ArrowRight') setStepIdx((v) => Math.min(steps.length - 1, v + 1));
      else if (e.key === 'ArrowLeft') setStepIdx((v) => Math.max(0, v - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, steps.length]);

  if (!open || typeof document === 'undefined') return null;

  const switchTrack = (nextTrack) => {
    setTrack(nextTrack);
    setStepIdx(0);
  };

  const handleNext = () => {
    if (!isLast) {
      setStepIdx((v) => v + 1);
      return;
    }
    onClose?.();
    if (track === 'driver') {
      onOpenProfile?.();
    } else {
      onStartOrder?.();
    }
  };

  return createPortal(
    <div
      className="anim-fade fixed inset-0 z-[80] flex items-end justify-center bg-[#022638]/65 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-studio-title"
    >
      <div className="anim-dialog flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 id="tutorial-studio-title" className="text-sm font-extrabold text-[#022638] sm:text-base">
                  Tutorial Interaktif Nesstip
                </h2>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  Mode Mockup Aman
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                Simulasi tanpa mengubah data asli — ketuk area emas untuk lanjut.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tutorial"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Track Switcher */}
        <div className="border-b border-slate-100 bg-[#f8fafc] px-5 py-2.5">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-white p-1">
            <button
              type="button"
              onClick={() => switchTrack('customer')}
              className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                track === 'customer'
                  ? 'bg-[#0a3566] text-[#f7ca14] shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Cara Cust Pesan</span>
            </button>
            <button
              type="button"
              onClick={() => switchTrack('driver')}
              className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                track === 'driver'
                  ? 'bg-[#0a3566] text-[#f7ca14] shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bike className="h-3.5 w-3.5" />
              <span>Cara Jadi Driver</span>
            </button>
          </div>
        </div>

        {/* Split Interactive Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-[1.05fr_0.95fr] md:items-center">
          {/* Mockup Phone Stage */}
          <div className="rounded-3xl bg-[linear-gradient(145deg,#022638_0%,#0a3566_100%)] p-4 shadow-inner">
            <div className="mx-auto max-w-[300px] overflow-hidden rounded-[24px] border border-white/15 bg-[#f5f7fa] p-3 shadow-2xl">
              <div className="mb-2.5 flex items-center justify-between px-1 text-[10px] font-bold text-slate-400">
                <span className="inline-flex items-center gap-1 text-[#022638]">
                  <span className="h-2 w-2 rounded-full bg-[#f7ca14]" />
                  Nesstip Demo
                </span>
                <span className="num">
                  Misi {stepIdx + 1}/{steps.length}
                </span>
              </div>
              {track === 'customer' ? (
                <CustomerMockup stepIdx={stepIdx} onAdvance={() => !isLast && setStepIdx((v) => v + 1)} />
              ) : (
                <DriverMockup stepIdx={stepIdx} onAdvance={() => !isLast && setStepIdx((v) => v + 1)} />
              )}
            </div>
            <p className="mt-2.5 text-center text-[10px] font-semibold text-blue-100/75">
              {isLast ? 'Semua misi selesai — siap dicoba beneran!' : 'Ketuk area yang menyala emas di atas untuk lanjut'}
            </p>
          </div>

          {/* Step Guide & Checklist */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0a3566] px-2.5 py-0.5 text-[10px] font-extrabold text-[#f7ca14]">
                  <Sparkles className="h-3 w-3" />
                  <span className="num">Misi {stepIdx + 1} / {steps.length}</span>
                </span>
                <span className="text-[11px] font-bold text-slate-400">
                  {track === 'customer' ? 'Pemesan' : 'Driver & Jastiper'}
                </span>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#f7ca14] transition-[width] duration-300"
                  style={{ width: `${Math.round(((stepIdx + 1) / steps.length) * 100)}%` }}
                />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#022638]">{current.title}</h3>
                <p className="text-xs leading-relaxed text-slate-600">{current.desc}</p>
                <p className="rounded-xl bg-[#fffdf2] px-3 py-2 text-[11px] font-semibold text-[#755800] border border-amber-200/80">
                  Tips: {current.tip}
                </p>
              </div>

              {/* Jumpable step list */}
              <div className="space-y-1 pt-1">
                {steps.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStepIdx(i)}
                    className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                      i === stepIdx
                        ? 'bg-[#eef3f8] font-extrabold text-[#0a3566]'
                        : i < stepIdx
                          ? 'font-semibold text-emerald-700 hover:bg-emerald-50/70'
                          : 'text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                        i < stepIdx
                          ? 'bg-emerald-600 text-white'
                          : i === stepIdx
                            ? 'bg-[#0a3566] text-[#f7ca14]'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {i < stepIdx ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    <span className="truncate">{s.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              Tutup
            </button>
            {onStartLiveTour && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onStartLiveTour();
                }}
                className="text-xs font-bold text-[#0a3566] underline decoration-[#0a3566]/35 underline-offset-2 hover:text-[#022638]"
              >
                Sorot layar asli
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((v) => Math.max(0, v - 1))}
                aria-label="Misi sebelumnya"
                className="anim-press inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              <span>
                {isLast
                  ? track === 'driver'
                    ? 'Buka Profil Driver'
                    : 'Coba Pesan'
                  : 'Lanjut'}
              </span>
              {isLast ? <Check className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
