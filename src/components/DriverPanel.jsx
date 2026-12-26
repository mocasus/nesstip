import { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Bell, BellOff, Bike, BookOpen, CalendarClock, CheckCircle2, ChevronDown, Clock, MapPin, MessageCircle, Power, ShoppingBag } from 'lucide-react';
import { fmtDateRelative, fmtRp, fmtSchedule, formatDisplayName, hasValidWaPhone, ORDER_STATUS_META, playOrderChime } from '../data/unnes';
import { formatCooldownMmSs, isOrderExpired } from '../lib/nesstipApi';
import { ActionConfirmDialog } from './ActionConfirmDialog';
import { PushToggleButton } from './PushToggleButton';

const TAKEN_NOTICE_TTL_MS = 15 * 60 * 1000;

export function DriverPanel({
  profile,
  orders,
  recentlyTakenOrders = [],
  soundEnabled = true,
  penaltyLeftMs = 0,
  onToggleSound,
  onSelectOrder,
  onAcceptOrder,
  onRequireWa,
  onToggleOnline,
  onCreateOrder,
  onToast
}) {
  const [filter, setFilter] = useState('all');
  const [toggling, setToggling] = useState(false);
  const [acceptBusyId, setAcceptBusyId] = useState(null);
  const [confirmTakeOrder, setConfirmTakeOrder] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const isOnline = profile.is_online !== false;
  const hasWa = hasValidWaPhone(profile);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Merge orders in state that were taken by other drivers with persisted 15-min notices
  const takenByOthers = (() => {
    const byId = new Map();
    for (const o of orders) {
      if (
        o?.id &&
        o.driver_id &&
        o.driver_id !== profile.id &&
        o.customer_id !== profile.id &&
        o.status !== 'open' &&
        o.status !== 'cancelled' &&
        (filter === 'all' || o.service_type === filter)
      ) {
        const ts = new Date(o.updated_at || o.created_at || 0).getTime();
        if (Number.isFinite(ts) && nowTick - ts <= TAKEN_NOTICE_TTL_MS) {
          byId.set(o.id, {
            id: o.id,
            service_type: o.service_type,
            pickup_detail: o.pickup_detail,
            dropoff_detail: o.dropoff_detail,
            driver_name: o.driver_name || 'Driver lain',
            service_fee: o.service_fee,
            taken_at: ts
          });
        }
      }
    }
    for (const notice of recentlyTakenOrders) {
      if (!notice?.id || byId.has(notice.id)) continue;
      if (notice.driver_id === profile.id || notice.customer_id === profile.id) continue;
      if (filter !== 'all' && notice.service_type !== filter) continue;
      const ts = Number(notice.taken_at || 0);
      if (Number.isFinite(ts) && nowTick - ts <= TAKEN_NOTICE_TTL_MS) {
        byId.set(notice.id, notice);
      }
    }
    return [...byId.values()].sort((a, b) => b.taken_at - a.taken_at);
  })();

  const openOrders = orders.filter(
    (o) =>
      o.status === 'open' &&
      !isOrderExpired(o) &&
      o.customer_id !== profile.id &&
      (filter === 'all' || o.service_type === filter)
  );
  const myJobs = orders.filter(
    (o) => o.driver_id === profile.id && o.status !== 'completed' && o.status !== 'cancelled'
  );
  const myDone = orders.filter((o) => o.driver_id === profile.id && o.status === 'completed');
  const earnings = myDone.reduce((sum, o) => sum + (Number(o.service_fee) || 0), 0);

  // Real 7-day earnings breakdown & peak hour computed from completed orders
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
        count: 0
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

  return (
    <div className="anim-dialog space-y-6">
      {!hasWa && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-[#fff9db] px-4 py-3 text-xs font-semibold text-[#6b5000]">
          <div className="flex items-start gap-2">
            <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b78900]" />
            <div>
              <strong>Lengkapi No. WhatsApp dulu untuk jadi driver aktif.</strong>{' '}
              Kamu baru bisa mengambil order atau mengubah status ke Online setelah nomor WA tersimpan.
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
      {penaltyLeftMs > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-[#fff9db] px-4 py-3 text-xs font-semibold text-[#6b5000]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>Jeda sanksi pembatalan aktif ({formatCooldownMmSs(penaltyLeftMs)}).</strong>{' '}
            Kamu sementara belum bisa mengambil order baru sampai waktu tunggu selesai.
          </div>
        </div>
      )}
      {/* Driver Online / Offline Status Toggle */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
          isOnline
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className={`relative flex h-3 w-3 shrink-0`}>
            {isOnline && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span className={`relative inline-flex h-3 w-3 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
          </span>
          <div>
            <div className="text-sm font-extrabold text-[#022638]">
              {isOnline ? 'Online · Siap terima order' : 'Offline · Sedang istirahat'}
            </div>
            <p className="text-[11px] text-slate-600">
              {isOnline
                ? 'Profilmu tampil sebagai driver aktif di beranda.'
                : 'Aktifkan kembali kapan saja saat siap mengambil order.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onCreateOrder && (
            <button
              type="button"
              onClick={() => onCreateOrder('anjem')}
              className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#f7ca14] px-3.5 text-xs font-extrabold text-[#022638] hover:bg-[#f8ce31]"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> Pesan juga
            </button>
          )}
          {onToggleSound && (
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                onToggleSound(next);
                if (next) playOrderChime();
              }}
              className={`anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                soundEnabled
                  ? 'border-[#0a3566]/25 bg-white text-[#0a3566]'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {soundEnabled ? <Bell className="h-3.5 w-3.5 text-[#0a3566]" /> : <BellOff className="h-3.5 w-3.5" />}
              <span>{soundEnabled ? 'Bunyi ON' : 'Bunyi OFF'}</span>
            </button>
          )}
          <PushToggleButton userId={profile.id} compact onToast={onToast} />
          <button
            type="button"
            disabled={toggling || !onToggleOnline}
            onClick={async () => {
              setToggling(true);
              try {
                await onToggleOnline(!isOnline);
              } finally {
                setToggling(false);
              }
            }}
            className={`anim-press inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-60 ${
              isOnline
                ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100'
                : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {isOnline ? 'Set Offline' : 'Set Online'}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Order terbuka</p>
          <p className="num mt-1 text-2xl font-extrabold text-[#d4a400]">{openOrders.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Sedang dikerjakan</p>
          <p className="num mt-1 text-2xl font-extrabold text-[#0a3566]">{myJobs.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Total jasa ({myDone.length})</p>
          <p className="num mt-1 text-2xl font-extrabold text-[#022638]">{fmtRp(earnings)}</p>
        </div>
      </div>

      {/* Real 7-day Earnings & Peak Hour Recap */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
            <BarChart3 className="h-4 w-4 text-[#0a3566]" />
            <span>Rekap pendapatan 7 hari</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="num rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[#0a3566]">
              {weeklyStats.countWeek} order · {fmtRp(weeklyStats.totalWeek)}
            </span>
            {weeklyStats.peakHour !== null && (
              <span className="rounded-full bg-[#fff6cf] px-2.5 py-0.5 text-[#755800]">
                Ramai ±{String(weeklyStats.peakHour).padStart(2, '0')}:00
              </span>
            )}
          </div>
        </div>
        <div className="grid h-24 grid-cols-7 items-end gap-2 pt-2">
          {weeklyStats.days.map((d) => {
            const pct = d.amount > 0 ? Math.max(12, Math.round((d.amount / weeklyStats.maxAmount) * 100)) : 4;
            return (
              <div
                key={d.key}
                title={`${d.label}: ${d.count} order (${fmtRp(d.amount)})`}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <div
                  className={`w-full max-w-[34px] rounded-t-lg transition-all ${
                    d.amount > 0 ? 'bg-[#0a3566]' : 'bg-slate-100'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="truncate text-[10px] font-semibold text-slate-500">{d.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {myJobs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-[#022638]">Order aktif kamu</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {myJobs.map((o) => {
              const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.accepted;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOrder(o)}
                  className="card-hover w-full min-w-0 overflow-hidden rounded-2xl border border-[#0a3566]/30 bg-white p-4 text-left"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1 text-xs font-bold text-[#0a3566]">
                      {o.service_type === 'jastip' ? <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" /> : <Bike className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{o.service_type === 'jastip' ? 'Jastip' : 'Anjem'} · {o.customer_name}</span>
                    </span>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>
                      {st.short}
                    </span>
                  </div>
                  <p className="mt-2 break-words text-sm font-extrabold text-[#022638]">{o.pickup_detail} → {o.dropoff_detail}</p>
                  <p className="num mt-1 text-xs font-bold text-[#0a3566]">{fmtRp(o.total_price)}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        {/* Collapsible Driver Tutorial */}
        <div className="overflow-hidden rounded-2xl border border-[#0a3566]/15 bg-white">
          <button
            type="button"
            onClick={toggleGuide}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-extrabold text-[#0a3566] hover:bg-[#f8fafc]"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#d4a400]" />
              Cara cepat mengambil orderan
            </span>
            <ChevronDown className={`h-4 w-4 transition-transform ${guideOpen ? 'rotate-180' : ''}`} />
          </button>
          {guideOpen && (
            <div className="grid gap-2.5 border-t border-slate-100 bg-[#f8fafc] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                { n: '1', title: 'Set Online & Bunyi ON', desc: 'Aktifkan status Online agar muncul di beranda & dapat notif saat ada order masuk.' },
                { n: '2', title: 'Cek Rute & Detail', desc: 'Lihat titik jemput/beli, tujuan, dan catatan. Klik Detail kalau mau cek peta dulu.' },
                { n: '3', title: 'Klik Ambil Cepat', desc: 'Order langsung terkunci untukmu. Kalau kalah cepat, notif akan muncul otomatis.' },
                { n: '4', title: 'Antar & Update Status', desc: 'Chat/WA pemesan, geser Otw → Jalan → Selesai. Jastip: isi total belanja akhir agar QRIS pas.' }
              ].map((step) => (
                <div key={step.n} className="space-y-1 rounded-xl border border-slate-200 bg-white p-3">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0a3566] text-[10px] font-extrabold text-[#f7ca14]">
                    {step.n}
                  </span>
                  <div className="font-extrabold text-[#022638]">{step.title}</div>
                  <p className="text-[11px] leading-relaxed text-slate-600">{step.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#022638]">Order board UNNES</h2>
          <div className="inline-flex rounded-xl bg-[#e9eff6] p-1">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'anjem', label: 'Anjem' },
              { id: 'jastip', label: 'Jastip' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`anim-press rounded-lg px-3 py-1 text-xs font-bold ${filter === tab.id ? 'bg-[#0a3566] text-white' : 'text-[#0a3566]'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {openOrders.length === 0 && takenByOthers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />
            Belum ada order terbuka saat ini.
          </div>
        ) : (
          <div className="space-y-4">
            {openOrders.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                {openOrders.map((o) => (
              <div key={o.id} className="card-hover flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[11px] font-bold text-[#0a3566]">
                      {o.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                      {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                    </span>
                    <span className="text-[11px] text-slate-400">{fmtDateRelative(o.created_at)}</span>
                  </div>
                  <p className="break-words text-sm font-extrabold text-[#022638]">{o.pickup_detail} → {o.dropoff_detail}</p>
                  {o.scheduled_at && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff6cf] px-2.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                      <CalendarClock className="h-3 w-3" />
                      Jadwal: {fmtSchedule(o.scheduled_at)}
                    </span>
                  )}
                  <p className="inline-flex max-w-full items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{o.customer_name}{o.distance_km > 0 ? ` · ${o.distance_km} km` : ''}</span>
                  </p>
                  {o.item_notes && <p className="line-clamp-2 break-words rounded-xl bg-[#f5f7fa] px-2.5 py-1.5 text-xs text-[#333333]">{o.item_notes}</p>}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-slate-400">Acuan jasa / total</div>
                    <div className="num text-sm font-extrabold text-[#0a3566]">{fmtRp(o.service_fee)} <span className="text-xs font-medium text-slate-400">/ {fmtRp(o.total_price)}</span></div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectOrder(o)}
                      className="anim-press h-9 rounded-xl border border-slate-200 px-3 text-xs font-bold text-[#333333] hover:bg-slate-50"
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      disabled={acceptBusyId === o.id || penaltyLeftMs > 0}
                      onClick={() => {
                        if (!hasWa) {
                          onRequireWa?.('driver', () => setConfirmTakeOrder(o));
                          return;
                        }
                        setConfirmTakeOrder(o);
                      }}
                      className="anim-press h-9 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {acceptBusyId === o.id
                        ? 'Mengambil...'
                        : penaltyLeftMs > 0
                          ? `Jeda ${formatCooldownMmSs(penaltyLeftMs)}`
                          : !hasWa
                            ? 'Isi WA & Ambil'
                            : 'Ambil'}
                    </button>
                  </div>
                </div>
              </div>
                ))}
              </div>
            )}

            {takenByOthers.length > 0 && (
              <div className="space-y-2.5 rounded-2xl border border-amber-200/80 bg-[#fffdf5] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#6b5000]">
                    <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>Baru diambil driver lain</span>
                  </div>
                  <span className="rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[10px] font-bold text-[#755800]">
                    Tampil 15 menit · {takenByOthers.length} order
                  </span>
                </div>

                <div className="grid gap-2.5 md:grid-cols-2">
                  {takenByOthers.map((o) => {
                    const minsAgo = Math.max(0, Math.floor((nowTick - o.taken_at) / 60_000));
                    const minsLeft = Math.max(1, Math.ceil((TAKEN_NOTICE_TTL_MS - (nowTick - o.taken_at)) / 60_000));
                    return (
                      <div
                        key={o.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-amber-200/70 bg-white/90 px-3.5 py-3 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {o.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                              {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                            </span>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              Sudah diambil
                            </span>
                          </div>
                          <p className="truncate font-extrabold text-[#022638]/80 line-through decoration-slate-300">
                            {o.pickup_detail} → {o.dropoff_detail}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Oleh <strong className="text-[#022638]">{formatDisplayName(o.driver_name)}</strong>
                            {' · '}
                            {minsAgo < 1 ? 'baru saja' : `${minsAgo} mnt lalu`}
                            {' · '}
                            <span className="num text-slate-400">hilang {minsLeft} mnt lagi</span>
                          </p>
                        </div>
                        <span className="num shrink-0 text-xs font-extrabold text-slate-400">
                          {fmtRp(o.service_fee)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <ActionConfirmDialog
        open={Boolean(confirmTakeOrder)}
        title="Ambil pesanan ini?"
        description={
          confirmTakeOrder
            ? `${confirmTakeOrder.pickup_detail} → ${confirmTakeOrder.dropoff_detail} (${fmtRp(confirmTakeOrder.service_fee)})`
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
    </div>
  );
}
