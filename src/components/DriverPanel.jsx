import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Bike,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  HelpCircle,
  MapPin,
  Power,
  QrCode,
  ShoppingBag,
  Sparkles,
  Star,
  X
} from 'lucide-react';
import {
  estimateEtaMinutes,
  fmtDateRelative,
  fmtRp,
  fmtSchedule,
  formatDisplayName,
  getCustomerRatingStats,
  hasValidWaPhone,
  ORDER_STATUS_META,
  playOrderChime
} from '../data/unnes';
import { formatCooldownMmSs, isOrderExpired, ORDER_EXPIRE_MS } from '../lib/nesstipApi';
import { isValidQrisPayload } from '../lib/qris';
import { ActionConfirmDialog } from './ActionConfirmDialog';
import { GuidedTour } from './GuidedTour';
import { PushToggleButton } from './PushToggleButton';
import { QrisGuideDialog } from './QrisGuideDialog';
import { WhatsAppIcon } from './WhatsAppIcon';

const TAKEN_NOTICE_TTL_MS = 15 * 60 * 1000;

const DRIVER_TOUR_STEPS = [
  {
    selector: '[data-tour="driver-toggle"]',
    title: 'Nyalakan Mode Online',
    desc: 'Tekan tombol ini saat siap narik supaya profilmu tampil di Beranda dan notifikasi order baru langsung masuk.'
  },
  {
    selector: '[data-tour="driver-utils"]',
    title: 'Suara, Push HP & QRIS',
    desc: 'Pastikan Suara Aktif dan Push HP menyala agar tidak ketinggalan order. Badge hijau menandakan QRIS Dinamis siap dipakai.'
  },
  {
    selector: '[data-tour="driver-metrics"]',
    title: 'Ringkasan Cepat',
    desc: 'Pantau jumlah order terbuka, order yang sedang kamu antar, dan total jasa terkumpul langsung dari satu baris.'
  },
  {
    selector: '[data-tour="driver-board"]',
    title: 'Ambil Order dari Papan Ini',
    desc: 'Filter Anjem/Jastip, cek rute A→B & rating pemesan, lalu tekan Ambil untuk mengunci pesanan dan membuka chat + WA pemesan.'
  }
];

function formatCompactRp(v) {
  const n = Number(v) || 0;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return n > 0 ? String(n) : '';
}

export function DriverPanel({
  profile,
  orders,
  recentlyTakenOrders = [],
  soundEnabled = true,
  penaltyLeftMs = 0,
  onToggleSound,
  onDismissTakenOrder,
  onClearTakenOrders,
  onSelectOrder,
  onAcceptOrder,
  onRequireWa,
  onToggleOnline,
  onGoProfile,
  onCreateOrder,
  onToast
}) {
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'highest' | 'nearest'
  const [toggling, setToggling] = useState(false);
  const [acceptBusyId, setAcceptBusyId] = useState(null);
  const [confirmTakeOrder, setConfirmTakeOrder] = useState(null);
  const [qrisGuideOpen, setQrisGuideOpen] = useState(false);
  const [driverTourOpen, setDriverTourOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const isOnline = profile.is_online !== false;
  const hasWa = hasValidWaPhone(profile);
  const hasValidQris = isValidQrisPayload(profile?.qris_payload);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const openOrders = orders
    .filter(
      (o) =>
        o.status === 'open' &&
        !isOrderExpired(o, nowTick) &&
        o.customer_id !== profile.id &&
        (filter === 'all' || o.service_type === filter)
    )
    .sort((a, b) => {
      if (sortBy === 'highest') return (Number(b.service_fee) || 0) - (Number(a.service_fee) || 0);
      if (sortBy === 'nearest') {
        const da = Number(a.distance_km) > 0 ? Number(a.distance_km) : 9999;
        const db = Number(b.distance_km) > 0 ? Number(b.distance_km) : 9999;
        return da - db;
      }
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

  // Purely driven by immutable `taken_at` entries in recentlyTakenOrders (never flickers or resets on later order updates)
  const takenByOthers = recentlyTakenOrders
    .filter((notice) => {
      if (!notice?.id) return false;
      if (notice.driver_id === profile.id || notice.customer_id === profile.id) return false;
      if (filter !== 'all' && notice.service_type !== filter) return false;
      const ts = Number(notice.taken_at || 0);
      return Number.isFinite(ts) && ts > 0 && nowTick - ts <= TAKEN_NOTICE_TTL_MS;
    })
    .sort((a, b) => Number(b.taken_at) - Number(a.taken_at));

  const myJobs = orders.filter(
    (o) => o.driver_id === profile.id && o.status !== 'completed' && o.status !== 'cancelled'
  );
  const myDone = orders.filter((o) => o.driver_id === profile.id && o.status === 'completed');
  const earnings = myDone.reduce((sum, o) => sum + (Number(o.service_fee) || 0), 0);

  // Real 7-day earnings breakdown & peak hour
  const weeklyStats = (() => {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      days.push({
        key,
        label: i === 0 ? 'Hari ini' : d.toLocaleDateString('id-ID', { weekday: 'short' }).replace('.', ''),
        amount: 0,
        count: 0,
        isToday: i === 0
      });
    }
    const hourBuckets = {};
    let totalWeek = 0;
    let countWeek = 0;
    for (const o of myDone) {
      const dt = new Date(o.created_at || o.updated_at || Date.now());
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
      const slot = days.find((x) => x.key === key);
      const fee = Number(o.service_fee) || 0;
      if (slot) {
        slot.amount += fee;
        slot.count += 1;
        totalWeek += fee;
        countWeek += 1;
      }
      const h = dt.getHours();
      hourBuckets[h] = (hourBuckets[h] || 0) + 1;
    }
    let peakHour = null;
    let peakCount = 0;
    for (const [h, c] of Object.entries(hourBuckets)) {
      if (c > peakCount) {
        peakCount = c;
        peakHour = Number(h);
      }
    }
    const maxAmount = Math.max(1000, ...days.map((d) => d.amount));
    return { days, totalWeek, countWeek, maxAmount, peakHour };
  })();

  const [guideOpen, setGuideOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('nesstip_driver_guide');
      if (saved === 'closed') return false;
      if (saved === 'open') return true;
      return myDone.length === 0;
    } catch {
      return myDone.length === 0;
    }
  });

  const toggleGuide = () => {
    setGuideOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nesstip_driver_guide', next ? 'open' : 'closed');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const hasVehicle = Boolean(String(profile?.vehicle_info || '').trim());
  const readyCount = [hasWa, hasVehicle, hasValidQris].filter(Boolean).length;

  return (
    <div className="anim-dialog min-w-0 max-w-full space-y-4 overflow-x-clip pb-4">
      {/* Unified Driver Cockpit Header */}
      <section
        className={`surface-card relative overflow-hidden rounded-3xl border p-4 sm:p-5 transition-colors ${
          isOnline && hasValidQris && hasWa
            ? 'border-emerald-200/90 bg-[linear-gradient(135deg,#ffffff_0%,#f0fdf4_100%)]'
            : 'border-slate-200/80 bg-white'
        }`}
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-xs transition-colors ${
                  isOnline && hasValidQris && hasWa
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0a3566] text-[#f7ca14]'
                }`}
              >
                <Bike className="h-6 w-6" />
              </div>
              {isOnline && hasValidQris && hasWa && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                </span>
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold tracking-tight text-[#022638] sm:text-lg">
                  {isOnline && hasValidQris && hasWa
                    ? 'Siap Terima Order'
                    : isOnline
                      ? 'Perlu Lengkapi Syarat'
                      : 'Sedang Offline'}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                    isOnline && hasValidQris && hasWa
                      ? 'bg-emerald-100 text-emerald-800'
                      : isOnline
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isOnline && hasValidQris && hasWa
                        ? 'bg-emerald-500'
                        : isOnline
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                    }`}
                  />
                  {isOnline && hasValidQris && hasWa ? 'Online' : isOnline ? `${readyCount}/3 siap` : 'Istirahat'}
                </span>
                <button
                  type="button"
                  onClick={() => setDriverTourOpen(true)}
                  className="anim-press inline-flex items-center gap-1 rounded-full border border-[#0a3566]/15 bg-[#eef3f8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0a3566] hover:bg-[#dce6f2]"
                >
                  <Sparkles className="h-3 w-3 text-[#b78900]" />
                  <span>Tur</span>
                </button>
              </div>
              <p className="truncate text-xs text-slate-500">
                {!hasValidQris
                  ? 'Upload QRIS Dinamis valid agar bisa mulai terima order.'
                  : !hasWa
                    ? 'Lengkapi No. WhatsApp aktif sebelum narik.'
                    : isOnline
                      ? `Profil tampil di beranda · Suara ${soundEnabled ? 'aktif' : 'mati'}`
                      : 'Nyalakan Online kapan saja saat siap menerima order.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-tour="driver-toggle"
            disabled={toggling || !onToggleOnline}
            onClick={async () => {
              setToggling(true);
              try {
                await onToggleOnline(!isOnline);
              } finally {
                setToggling(false);
              }
            }}
            className={`anim-press inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold shadow-xs disabled:opacity-60 sm:h-11 sm:rounded-2xl ${
              isOnline
                ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>{isOnline ? 'Matikan Online' : 'Mulai Online'}</span>
          </button>
        </div>

        {/* Symmetric Utility Chips (clean 2x2 grid on mobile, single baseline row on desktop) */}
        <div
          data-tour="driver-utils"
          className="mt-3.5 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-3 sm:flex sm:flex-wrap sm:items-center"
        >
          {onToggleSound && (
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                onToggleSound(next);
                if (next) playOrderChime();
              }}
              className={`anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors sm:w-auto ${
                soundEnabled
                  ? 'border-[#0a3566]/20 bg-white text-[#0a3566]'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {soundEnabled ? <Bell className="h-3.5 w-3.5 shrink-0" /> : <BellOff className="h-3.5 w-3.5 shrink-0" />}
              <span>{soundEnabled ? 'Suara Aktif' : 'Suara Mati'}</span>
            </button>
          )}
          <PushToggleButton userId={profile.id} compact className="h-9 w-full sm:w-auto" onToast={onToast} />
          {hasValidQris && (
            <button
              type="button"
              onClick={() => setQrisGuideOpen(true)}
              className="anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100/70 sm:w-auto"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" />
              <span>QRIS Dinamis OK</span>
            </button>
          )}
          {onCreateOrder && (
            <button
              type="button"
              onClick={() => onCreateOrder('anjem')}
              className={`anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#f7ca14] px-3.5 text-xs font-extrabold text-[#022638] hover:bg-[#f8ce31] sm:ml-auto sm:w-auto ${
                !hasValidQris ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
              <span>Pesan juga</span>
            </button>
          )}
        </div>
      </section>

      {/* Compact Readiness Alert (only appears if WA or Dynamic QRIS is missing) */}
      {!hasWa && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#25D366]/35 bg-[#f0fdf4] px-4 py-3 text-xs font-semibold text-[#14532d]">
          <div className="flex items-start gap-2.5">
            <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#25D366]" />
            <div>
              <strong>Lengkapi No. WhatsApp dulu untuk jadi driver aktif.</strong>{' '}
              Diperlukan agar kamu bisa mengambil order dan mengubah status ke Online.
            </div>
          </div>
          {onRequireWa && (
            <button
              type="button"
              onClick={() => onRequireWa('driver')}
              className="anim-press h-8 shrink-0 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              Isi No. WA
            </button>
          )}
        </div>
      )}

      {!hasValidQris && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
          <div className="flex items-start gap-2.5">
            <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <strong>
                {profile?.qris_url
                  ? 'QRIS kamu masih statis / belum terbaca otomatis.'
                  : 'QRIS Dinamis belum terpasang.'}
              </strong>{' '}
              Semua pesanan wajib memakai QRIS Dinamis nominal pas. Upload ulang screenshot QRIS yang jelas di Profil.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQrisGuideOpen(true)}
              className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-800 hover:bg-rose-100"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Tata cara</span>
            </button>
            {onGoProfile && (
              <button
                type="button"
                onClick={onGoProfile}
                className="anim-press h-8 shrink-0 rounded-xl bg-rose-700 px-3.5 text-xs font-extrabold text-white hover:bg-rose-800"
              >
                Upload QRIS
              </button>
            )}
          </div>
        </div>
      )}

      {penaltyLeftMs > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-[#fff9db] px-4 py-3 text-xs font-semibold text-[#6b5000]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>Jeda sanksi pembatalan aktif ({formatCooldownMmSs(penaltyLeftMs)}).</strong>{' '}
            Kamu sementara belum bisa mengambil order baru sampai waktu tunggu selesai.
          </div>
        </div>
      )}

      {/* Balanced 3-Metric Strip (identical heights & baselines on mobile and desktop) */}
      <div
        data-tour="driver-metrics"
        className="grid min-w-0 grid-cols-3 items-stretch gap-2 sm:gap-3"
      >
        <div className="surface-card flex h-full min-w-0 flex-col justify-between gap-1.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:p-4">
          <p className="truncate text-[10px] font-semibold leading-4 text-slate-500 sm:text-[11px]">Order terbuka</p>
          <p className="num text-lg font-extrabold leading-none tracking-tight text-[#b78900] sm:text-2xl">
            {openOrders.length}
          </p>
        </div>
        <div className="surface-card flex h-full min-w-0 flex-col justify-between gap-1.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:p-4">
          <p className="truncate text-[10px] font-semibold leading-4 text-slate-500 sm:text-[11px]">Sedang jalan</p>
          <p className="num text-lg font-extrabold leading-none tracking-tight text-[#0a3566] sm:text-2xl">
            {myJobs.length}
          </p>
        </div>
        <div className="surface-card flex h-full min-w-0 flex-col justify-between gap-1.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="truncate text-[10px] font-semibold leading-4 text-slate-500 sm:text-[11px]">Total jasa</p>
            <span className="num hidden shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold leading-none text-emerald-700 sm:inline">
              {myDone.length} selesai
            </span>
          </div>
          <p className="num truncate text-lg font-extrabold leading-none tracking-tight text-[#022638] sm:text-2xl">
            {fmtRp(earnings)}
          </p>
        </div>
      </div>

      {/* Active Jobs (highlighted right above Order Board) */}
      {myJobs.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-[#022638] sm:text-base">
              Order aktif kamu ({myJobs.length})
            </h2>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
            {myJobs.map((o) => {
              const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.accepted;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOrder(o)}
                  className="surface-card card-hover flex w-full min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-l-4 border-[#0a3566]/20 border-l-[#0a3566] bg-white p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-[#0a3566]">
                      {o.service_type === 'jastip' ? (
                        <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
                      ) : (
                        <Bike className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate">{o.service_type === 'jastip' ? 'Jastip' : 'Anjem'} · {o.customer_name}</span>
                    </span>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>
                      {st.short}
                    </span>
                  </div>

                  <div className="relative pl-5 text-xs">
                    <span className="absolute bottom-2 left-[5px] top-2.5 border-l border-dashed border-slate-300" aria-hidden="true" />
                    <div className="relative pb-1">
                      <span className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-[#0a3566] ring-2 ring-white" aria-hidden="true" />
                      <p className="truncate font-extrabold text-[#022638]">{o.pickup_detail}</p>
                    </div>
                    <div className="relative">
                      <span className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-[#f7ca14] ring-2 ring-white" aria-hidden="true" />
                      <p className="truncate font-bold text-slate-600">{o.dropoff_detail}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0a3566]">
                      <span>Ketuk kelola / chat →</span>
                      <span className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${o.payment_method === 'qris' ? 'bg-[#eef3f8] text-[#0a3566]' : 'bg-emerald-50 text-emerald-700'}`}>
                        {o.payment_method === 'qris' ? 'QRIS' : 'Tunai'}
                      </span>
                    </span>
                    <strong className="num text-sm font-extrabold text-[#022638]">{fmtRp(o.total_price)}</strong>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Order Board Section */}
      <section data-tour="driver-board" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-tight text-[#022638]">
            Order board UNNES
            {openOrders.length > 0 && (
              <span className="num ml-1.5 inline-flex items-center rounded-full bg-[#0a3566] px-2 py-0.5 text-[10px] font-extrabold text-[#f7ca14]">
                {openOrders.length}
              </span>
            )}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {openOrders.length > 1 && (
              <select
                aria-label="Urutkan order"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-8 rounded-xl border border-slate-200/80 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#0a3566]"
              >
                <option value="newest">Terbaru</option>
                <option value="highest">Jasa tertinggi</option>
                <option value="nearest">Terdekat</option>
              </select>
            )}
            <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'anjem', label: 'Anjem' },
                { id: 'jastip', label: 'Jastip' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`anim-press rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                    filter === tab.id ? 'bg-[#0a3566] text-white' : 'text-slate-600 hover:text-[#0a3566]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {openOrders.length === 0 && takenByOthers.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-9 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />
            <p className="text-sm font-bold text-[#022638]">Belum ada order terbuka</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
              {isOnline && hasValidQris && hasWa
                ? 'Status Online aktif — order baru akan langsung muncul di sini dengan bunyi notifikasi.'
                : 'Nyalakan Online setelah No. WA & QRIS Dinamis siap agar langsung menerima notifikasi.'}
            </p>
            {!isOnline && hasValidQris && hasWa && onToggleOnline && (
              <button
                type="button"
                disabled={toggling}
                onClick={async () => {
                  setToggling(true);
                  try {
                    await onToggleOnline(true);
                  } finally {
                    setToggling(false);
                  }
                }}
                className="anim-press mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                <Power className="h-3.5 w-3.5" />
                <span>Mulai Online sekarang</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {openOrders.length > 0 && (
              <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                {openOrders.map((o) => (
                  <div
                    key={o.id}
                    className="surface-card card-hover flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4"
                  >
                    <div className="min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              o.service_type === 'jastip'
                                ? 'bg-[#fff6cf] text-[#755800]'
                                : 'bg-[#eef3f8] text-[#0a3566]'
                            }`}
                          >
                            {o.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3" /> : <Bike className="h-3 w-3" />}
                            {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              o.payment_method === 'qris'
                                ? 'bg-[#e9eff6] text-[#0a3566]'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {o.payment_method === 'qris' ? 'QRIS' : 'Tunai'}
                          </span>
                          {(() => {
                            const extraMatch = String(o.item_notes || '').match(/\(\+(\d+)\s*tempat beli\)/i);
                            if (!extraMatch) return null;
                            return (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                +{extraMatch[1]} tempat
                              </span>
                            );
                          })()}
                          {o.distance_km > 0 && (
                            <span className="num rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {o.distance_km} km · ~{estimateEtaMinutes(o.distance_km, o.service_type)} mnt
                            </span>
                          )}
                          {(() => {
                            const refMs = new Date(o.scheduled_at || o.created_at || 0).getTime();
                            const ageHrs = refMs > 0 ? Math.floor((nowTick - refMs) / 3600_000) : 0;
                            if (ageHrs < 3) return null;
                            const leftMin = Math.max(0, Math.floor((ORDER_EXPIRE_MS - (nowTick - refMs)) / 60_000));
                            const leftLabel = leftMin > 0 && leftMin < 240
                              ? leftMin >= 60 ? ` · sisa ${Math.ceil(leftMin / 60)}j` : ` · sisa ${leftMin}m`
                              : '';
                            return (
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                  leftMin > 0 && leftMin < 120
                                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                                    : 'border-amber-300 bg-amber-50 text-amber-800'
                                }`}
                              >
                                Order lama ({ageHrs >= 24 ? `${Math.floor(ageHrs / 24)}h+` : `${ageHrs}j lalu`}{leftLabel})
                              </span>
                            );
                          })()}
                        </div>
                        <span className="text-[11px] text-slate-400">{fmtDateRelative(o.created_at)}</span>
                      </div>

                      {/* Route A -> B Timeline */}
                      <div className="relative pl-5 text-xs">
                        <span className="absolute bottom-2 left-[5px] top-2.5 border-l border-dashed border-slate-300" aria-hidden="true" />
                        <div className="relative pb-1.5">
                          <span className="absolute -left-5 top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-[#0a3566] text-[7px] font-extrabold text-[#f7ca14] ring-2 ring-white" aria-hidden="true">A</span>
                          <p className="break-words text-sm font-extrabold leading-snug text-[#022638]">{o.pickup_detail}</p>
                        </div>
                        <div className="relative">
                          <span className="absolute -left-5 top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-[#f7ca14] text-[7px] font-extrabold text-[#022638] ring-2 ring-white" aria-hidden="true">B</span>
                          <p className="break-words text-sm font-bold leading-snug text-slate-700">{o.dropoff_detail}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex max-w-full items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 text-[#0a3566]" />
                          <span className="truncate font-semibold text-slate-700">{o.customer_name}</span>
                        </span>
                        {(() => {
                          const cr = getCustomerRatingStats(orders, o.customer_id);
                          if (!cr.count) return null;
                          return (
                            <span className="num inline-flex items-center gap-0.5 rounded-full bg-[#fff9db] px-1.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                              <Star className="h-2.5 w-2.5 fill-[#f7ca14] text-[#d4a400]" />
                              {cr.avg.toFixed(1)} ({cr.count})
                            </span>
                          );
                        })()}
                        {o.scheduled_at && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#fff6cf] px-2 py-0.5 text-[10px] font-extrabold text-[#755800]">
                            <CalendarClock className="h-3 w-3" />
                            {fmtSchedule(o.scheduled_at)}
                          </span>
                        )}
                      </div>

                      {o.item_notes && (
                        <p className="line-clamp-2 break-words rounded-xl bg-[#f8fafc] px-3 py-2 text-xs text-slate-600">
                          {o.item_notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Acuan jasa
                        </div>
                        <div className="num text-base font-extrabold leading-tight text-[#0a3566]">
                          ~{fmtRp(o.service_fee)}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectOrder(o)}
                          className="anim-press h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={acceptBusyId === o.id || penaltyLeftMs > 0}
                          onClick={() => {
                            if (!hasWa) {
                              onRequireWa?.('driver', () => {
                                if (!hasValidQris) {
                                  onToast?.('Upload ulang foto QRIS yang jelas di menu Profil agar QRIS Dinamis aktif.', 'warning');
                                  onGoProfile?.();
                                  return;
                                }
                                setConfirmTakeOrder(o);
                              });
                              return;
                            }
                            if (!hasValidQris) {
                              onToast?.('QRIS Dinamis belum valid! Upload ulang foto QRIS yang jelas di menu Profil.', 'error');
                              onGoProfile?.();
                              return;
                            }
                            setConfirmTakeOrder(o);
                          }}
                          className={`anim-press h-10 rounded-xl px-4 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-55 ${
                            !hasValidQris
                              ? 'bg-rose-700 text-white hover:bg-rose-800'
                              : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
                          }`}
                        >
                          {acceptBusyId === o.id
                            ? 'Mengambil...'
                            : penaltyLeftMs > 0
                              ? `Jeda ${formatCooldownMmSs(penaltyLeftMs)}`
                              : !hasWa
                                ? 'Isi WA & Ambil'
                                : !hasValidQris
                                  ? 'Upload QRIS'
                                  : 'Ambil'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 15-Minute Recently Taken by Other Drivers Notice (strictly contained, zero overflow) */}
            {takenByOthers.length > 0 && (
              <div className="min-w-0 overflow-hidden rounded-2xl border border-amber-200/80 bg-[#fffdf5] p-3.5 sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-[#6b5000]">
                    <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                    <span className="truncate">Baru diambil driver lain</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="num rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[10px] font-bold text-[#755800]">
                      {takenByOthers.length} · 15 mnt
                    </span>
                    {onClearTakenOrders && (
                      <button
                        type="button"
                        onClick={onClearTakenOrders}
                        className="rounded-full border border-amber-200 bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#755800] hover:bg-amber-50"
                      >
                        Bersihkan
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-2">
                  {takenByOthers.map((o) => {
                    const minsAgo = Math.max(0, Math.floor((nowTick - o.taken_at) / 60_000));
                    const minsLeft = Math.max(1, Math.ceil((TAKEN_NOTICE_TTL_MS - (nowTick - o.taken_at)) / 60_000));
                    return (
                      <div
                        key={o.id}
                        className="flex min-w-0 w-full flex-col gap-2 overflow-hidden rounded-xl border border-amber-200/75 bg-white p-3 text-xs shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {o.service_type === 'jastip' ? (
                                <ShoppingBag className="h-3 w-3 shrink-0 text-[#d4a400]" />
                              ) : (
                                <Bike className="h-3 w-3 shrink-0" />
                              )}
                              {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                            </span>
                            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              Sudah diambil
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="num text-[11px] font-bold text-slate-400">
                              ~{fmtRp(o.service_fee)}
                            </span>
                            {onDismissTakenOrder && (
                              <button
                                type="button"
                                onClick={() => onDismissTakenOrder(o.id)}
                                title="Tutup notifikasi ini"
                                aria-label="Tutup notifikasi order sudah diambil"
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="break-words text-xs font-bold leading-snug text-[#022638]/75 line-through decoration-slate-300">
                          {o.pickup_detail} → {o.dropoff_detail}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                          <span className="min-w-0 break-words">
                            Oleh <strong className="text-[#022638]">{formatDisplayName(o.driver_name)}</strong>
                            {' · '}
                            {minsAgo < 1 ? 'baru saja' : `${minsAgo} mnt lalu`}
                          </span>
                          <span className="num shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                            {minsLeft} mnt lagi
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 7-Day Earnings Chart */}
      <section className="surface-card min-w-0 space-y-3 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
            <BarChart3 className="h-4 w-4 text-[#0a3566]" />
            <span>Rekap 7 hari terakhir</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="num rounded-full bg-[#eef3f8] px-2.5 py-0.5 text-[#0a3566]">
              {weeklyStats.countWeek} order · {fmtRp(weeklyStats.totalWeek)}
            </span>
            {weeklyStats.peakHour !== null && (
              <span className="rounded-full bg-[#fff6cf] px-2.5 py-0.5 text-[#755800]">
                Ramai ±{String(weeklyStats.peakHour).padStart(2, '0')}:00
              </span>
            )}
          </div>
        </div>
        <div className="grid h-28 min-w-0 grid-cols-7 items-end gap-1 pt-4 sm:gap-2">
          {weeklyStats.days.map((d) => {
            const pct = d.amount > 0 ? Math.max(16, Math.round((d.amount / weeklyStats.maxAmount) * 100)) : 6;
            return (
              <div
                key={d.key}
                title={`${d.label}: ${d.count} order (${fmtRp(d.amount)})`}
                className="flex h-full flex-col items-center justify-end gap-1"
              >
                <span className="num h-3 text-[9px] font-bold text-slate-500">
                  {formatCompactRp(d.amount)}
                </span>
                <div
                  className={`w-full max-w-[36px] rounded-t-xl transition-[height,background-color] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    d.amount > 0
                      ? d.isToday
                        ? 'bg-[#f7ca14]'
                        : 'bg-[#0a3566]'
                      : 'bg-slate-100'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className={`truncate text-[10px] ${d.isToday ? 'font-extrabold text-[#022638]' : 'font-semibold text-slate-500'}`}>
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Completed Driver History (re-openable for 2-way customer rating & chat transcript) */}
      {myDone.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold tracking-tight text-[#022638] sm:text-base">
              Riwayat selesai ({myDone.length})
            </h2>
            {myDone.some((o) => !o.customer_rating) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                Belum dirating: {myDone.filter((o) => !o.customer_rating).length}
              </span>
            )}
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-2">
            {[...myDone]
              .sort((a, b) => new Date(b.completed_at || b.created_at) - new Date(a.completed_at || a.created_at))
              .slice(0, 6)
              .map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOrder(o)}
                  className="surface-card card-hover flex w-full min-w-0 flex-col gap-2 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                      {o.service_type === 'jastip' ? (
                        <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
                      ) : (
                        <Bike className="h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                      )}
                      <span className="truncate">
                        {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'} · {formatDisplayName(o.customer_name)}
                      </span>
                    </span>
                    <span className="num shrink-0 text-xs font-extrabold text-[#022638]">
                      {fmtRp(o.service_fee)}
                    </span>
                  </div>
                  <p className="truncate text-xs font-semibold text-slate-600">
                    {o.pickup_detail} → {o.dropoff_detail}
                  </p>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                    <span className="text-slate-400">
                      {fmtDateRelative(o.completed_at || o.created_at)}
                    </span>
                    {o.customer_rating ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                        Rating {o.customer_rating}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                        <Star className="h-3 w-3 text-amber-700" />
                        Nilai pemesan
                      </span>
                    )}
                  </div>
                </button>
              ))}
          </div>
        </section>
      )}

      {/* Collapsible Driver Guide */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <button
          type="button"
          onClick={toggleGuide}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-extrabold text-[#0a3566] hover:bg-[#f8fafc]"
        >
          <span className="inline-flex flex-wrap items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0 text-[#d4a400]" />
            <span>Panduan cepat mengambil orderan</span>
            {myDone.length === 0 && (
              <span className="rounded-full bg-[#fff6cf] px-2 py-0.5 text-[10px] font-extrabold text-[#755800]">
                Driver baru
              </span>
            )}
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${guideOpen ? 'rotate-180' : ''}`} />
        </button>
        {guideOpen && (
          <div className="grid gap-2.5 border-t border-slate-100 bg-[#f8fafc] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: '1', title: 'Set Online & Suara', desc: 'Aktifkan Online agar muncul di beranda & terima notif order masuk.', ok: isOnline && soundEnabled },
              { n: '2', title: 'Cek Rute & Detail', desc: 'Lihat titik A → B, jarak, rating pemesan, dan catatan sebelum mengambil.', ok: false },
              { n: '3', title: 'Tekan Ambil', desc: 'Order langsung terkunci untukmu, kode ketemu 4 digit & WA pemesan terbuka.', ok: false },
              { n: '4', title: 'Antar & Selesai', desc: 'Geser Otw → Jalan → Selesai. Jastip: isi total belanja akhir di tab Bayar.', ok: myDone.length > 0 }
            ].map((step) => (
              <div
                key={step.n}
                className={`space-y-1 rounded-xl border p-3 ${
                  step.ok ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200/80 bg-white'
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    step.ok ? 'bg-emerald-600 text-white' : 'bg-[#0a3566] text-[#f7ca14]'
                  }`}
                >
                  {step.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : step.n}
                </span>
                <div className="font-extrabold text-[#022638]">{step.title}</div>
                <p className="text-[11px] leading-relaxed text-slate-600">{step.desc}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <ActionConfirmDialog
        open={Boolean(confirmTakeOrder)}
        title="Ambil pesanan ini?"
        description={
          confirmTakeOrder
            ? `${confirmTakeOrder.pickup_detail} → ${confirmTakeOrder.dropoff_detail} (~${fmtRp(confirmTakeOrder.service_fee)})`
            : ''
        }
        confirmLabel="Ya, ambil order"
        cancelLabel="Batal"
        tone="navy"
        busy={Boolean(confirmTakeOrder && acceptBusyId === confirmTakeOrder.id)}
        onCancel={() => setConfirmTakeOrder(null)}
        onConfirm={async () => {
          if (!confirmTakeOrder) return;
          const target = confirmTakeOrder;
          setAcceptBusyId(target.id);
          try {
            await onAcceptOrder(target);
            setConfirmTakeOrder(null);
          } finally {
            setAcceptBusyId(null);
          }
        }}
      />
      <QrisGuideDialog
        open={qrisGuideOpen}
        onClose={() => setQrisGuideOpen(false)}
        onPickFile={onGoProfile || undefined}
      />

      <GuidedTour
        open={driverTourOpen}
        steps={DRIVER_TOUR_STEPS}
        storageKey="nesstip_tour_driver_v1"
        title="Tur Panel Driver"
        onClose={() => setDriverTourOpen(false)}
      />
    </div>
  );
}

export default DriverPanel;
