import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  MapPin,
  QrCode,
  ShoppingBag,
  Sparkles,
  Store,
  Users
} from 'lucide-react';
import {
  buildCsWaUrl,
  DEFAULT_ZONES,
  fmtRp,
  GACOAN_MENU_PRESETS,
  JASTIP_EXTRA_STOP_FEE,
  POPULAR_JASTIP_SPOTS,
  QUICK_ROUTE_TEMPLATES,
  UNNES_SPOTS
} from '../data/unnes';
import { WhatsAppIcon } from './WhatsAppIcon';

export function ServiceLandingPage({ service = 'anjem', onBack, onNavigate }) {
  const isJastip = service === 'jastip';
  const campusSpots = UNNES_SPOTS.filter((s) => s.area === 'Kampus UNNES');
  const outerSpots = UNNES_SPOTS.filter((s) => s.area !== 'Kampus UNNES');
  const otherPath = isJastip ? '/anjem-unnes' : '/jastip-unnes';

  const go = (e, path) => {
    e.preventDefault();
    if (onNavigate) onNavigate(path);
    else if (onBack) onBack();
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f5f7fa] text-[#022638]">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] hover:bg-slate-50"
              aria-label="Kembali ke beranda"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <img src="/logo-unnes-emblem.png" alt="Logo Nesstip UNNES" className="h-7 w-7 object-contain" />
            <span className="text-sm font-extrabold tracking-tight text-[#0a3566]">Nesstip UNNES</span>
          </div>
          <nav className="flex items-center gap-2 text-xs font-bold">
            <a
              href={otherPath}
              onClick={(e) => go(e, otherPath)}
              className="hidden rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0a3566] sm:inline-flex"
            >
              {isJastip ? 'Anjem UNNES' : 'Jastip UNNES'}
            </a>
            <a
              href="/qna"
              onClick={(e) => go(e, '/qna')}
              className="rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0a3566]"
            >
              QnA
            </a>
            <a
              href="/"
              onClick={(e) => go(e, '/')}
              className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              <span>Pesan</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-5 sm:py-10">
        {/* Hero */}
        <section className="rounded-3xl bg-[#0a3566] p-6 text-white sm:p-9">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#f7ca14] px-3 py-1 text-[11px] font-extrabold text-[#022638]">
            {isJastip ? <ShoppingBag className="h-3.5 w-3.5" /> : <Bike className="h-3.5 w-3.5" />}
            <span>{isJastip ? 'Jastip & Open PO UNNES' : 'Anjem Mahasiswa UNNES'}</span>
          </div>
          <h1 className="max-w-2xl text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {isJastip
              ? 'Jastip UNNES Sekaran & Open PO Bareng Tanpa Ribet'
              : 'Anjem UNNES Sekaran — Antar Jemput Kampus & Stasiun'}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-blue-100/90 sm:text-base">
            {isJastip
              ? 'Titip makan, minum, print tugas, atau gabung Open PO Mie Gacoan bareng mahasiswa UNNES. Ada acuan ongkir otomatis, foto struk belanja, dan pembayaran QRIS dinamis sesuai total akhir.'
              : 'Butuh antar jemput antar fakultas di UNNES, kos area Sekaran, Banaran, Patemon, Kalisegoro, sampai Stasiun Poncol atau Tawang? Pilih titik langsung lewat peta kampus dengan acuan tarif transparan.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="/"
              onClick={(e) => go(e, '/')}
              className="anim-press inline-flex h-11 items-center gap-2 rounded-xl bg-[#f7ca14] px-5 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31]"
            >
              <span>{isJastip ? 'Pesan Jastip Sekarang' : 'Pesan Anjem Sekarang'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="/qna"
              onClick={(e) => go(e, '/qna')}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20"
            >
              <span>Baca Panduan &amp; QnA</span>
            </a>
          </div>
        </section>

        {/* Acuan Tarif */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-[#022638]">
                {isJastip ? 'Acuan Ongkir Jastip per Zona' : 'Acuan Tarif Anjem per Zona'}
              </h2>
              <p className="text-sm text-slate-600">
                {isJastip
                  ? `Belum termasuk harga barang. Titik belanja tambahan sekitar ${fmtRp(JASTIP_EXTRA_STOP_FEE)}/stop.`
                  : 'Nominal adalah acuan berdasarkan zona dan jarak sekitar kampus UNNES Semarang.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
              <QrCode className="h-3.5 w-3.5 text-[#0a3566]" />
              QRIS Dinamis &amp; Tunai
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEFAULT_ZONES.map((z) => (
              <div
                key={z.id}
                className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    {z.area_group}
                  </div>
                  <div className="truncate text-sm font-bold text-[#022638]">{z.name}</div>
                </div>
                <div className="num shrink-0 rounded-xl bg-[#e9eff6] px-3 py-1.5 text-sm font-extrabold text-[#0a3566]">
                  {fmtRp(isJastip ? z.jastip_fee : z.base_fare)}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Catatan: harga yang ditampilkan merupakan acuan sistem.{' '}
            {isJastip
              ? 'Total akhir jastip dapat menyesuaikan struk belanja asli yang diunggah driver.'
              : 'Tarif akhir dapat disepakati bersama driver jika kondisi khusus (hujan deras, barang besar, atau jam malam).'}
          </p>
        </section>

        {/* Konten spesifik Anjem vs Jastip */}
        {isJastip ? (
          <section className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <Store className="h-4 w-4 text-[#0a3566]" />
                <h2 className="text-base font-extrabold">Titik Jastip Populer</h2>
              </div>
              <ul className="space-y-2 text-sm text-slate-700">
                {POPULAR_JASTIP_SPOTS.map((spot) => (
                  <li key={spot} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{spot}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-[#0a3566]" />
                <h2 className="text-base font-extrabold">Open PO Bareng (Hemat Ongkir)</h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                Host membuka slot Open PO ke tempat favorit (seperti Mie Gacoan Banyumanik atau Setiabudi), peserta memilih menu dan level pedas dengan rekap otomatis untuk kasir, lalu bayar sesuai struk masing-masing.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {GACOAN_MENU_PRESETS.slice(0, 8).map((item) => (
                  <span
                    key={item.id}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    {item.name}
                  </span>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <section className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0a3566]" />
                <h2 className="text-base font-extrabold">Rute Populer Sekali Ketuk</h2>
              </div>
              <div className="space-y-2.5">
                {QUICK_ROUTE_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-bold text-[#022638]">{tpl.label}</span>
                    <span className="num rounded-lg bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#0a3566]">
                      ~{tpl.tag}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#0a3566]" />
                <h2 className="text-base font-extrabold">Titik Jemput &amp; Area Layanan</h2>
              </div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Dalam Kampus</p>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {campusSpots.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    {s.label}
                  </span>
                ))}
              </div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Area Kos &amp; Stasiun</p>
              <div className="flex flex-wrap gap-1.5">
                {outerSpots.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    {s.label}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 3 Langkah */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-extrabold">Cara Pesan di Nesstip (3 Langkah)</h2>
          <ol className="grid gap-4 text-sm sm:grid-cols-3">
            {[
              {
                step: '1',
                title: 'Login & Lengkapi WhatsApp',
                desc: 'Masuk dengan Google atau email, lalu isi nomor WA aktif agar driver bisa menghubungi setelah pesanan diambil.'
              },
              {
                step: '2',
                title: isJastip ? 'Tulis Item & Titik Antar' : 'Pilih Titik Jemput & Tujuan',
                desc: isJastip
                  ? 'Tulis toko, daftar belanja, catatan khusus, serta lokasi antar lewat mode Ketik atau Peta Sekaran.'
                  : 'Gunakan lokasi terkini (GPS), ketik alamat, atau ketuk titik langsung di peta kampus UNNES.'
              },
              {
                step: '3',
                title: 'Ambil, Antar & Bayar',
                desc: 'Driver online menerima notif WA & Push HP. Pantau status, chat driver, dan bayar Tunai atau QRIS dinamis.'
              }
            ].map((item) => (
              <li key={item.step} className="space-y-1.5 rounded-xl bg-slate-50 p-4">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                  {item.step}
                </span>
                <div className="font-bold text-[#022638]">{item.title}</div>
                <p className="text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Cross-links + CS */}
        <footer className="flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-4 font-semibold">
            <a href="/" onClick={(e) => go(e, '/')} className="hover:text-[#0a3566]">
              Beranda
            </a>
            <a href={otherPath} onClick={(e) => go(e, otherPath)} className="font-bold text-[#0a3566] hover:underline">
              {isJastip ? 'Layanan Anjem UNNES' : 'Layanan Jastip & Open PO'}
            </a>
            <a href="/qna" onClick={(e) => go(e, '/qna')} className="hover:text-[#0a3566]">
              QnA &amp; Tutorial
            </a>
            <a href="/menfess" onClick={(e) => go(e, '/menfess')} className="hover:text-[#0a3566]">
              Menfess UNNES
            </a>
          </div>
          <a
            href={buildCsWaUrl()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#0a3566] hover:underline"
          >
            <WhatsAppIcon className="h-4 w-4" />
            <span>Hubungi CS Nesstip</span>
          </a>
        </footer>
      </main>
    </div>
  );
}
