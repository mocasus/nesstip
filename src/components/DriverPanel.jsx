import { useState } from 'react';
import { AlertTriangle, Bell, BellOff, Bike, BookOpen, CheckCircle2, ChevronDown, MapPin, Power, ShoppingBag } from 'lucide-react';
import { fmtDateRelative, fmtRp, ORDER_STATUS_META, playOrderChime } from '../data/unnes';
import { formatCooldownMmSs } from '../lib/nesstipApi';
import { ActionConfirmDialog } from './ActionConfirmDialog';

export function DriverPanel({
  profile,
  orders,
  soundEnabled = true,
  penaltyLeftMs = 0,
  onToggleSound,
  onSelectOrder,
  onAcceptOrder,
  onToggleOnline,
  onCreateOrder
}) {
  const [filter, setFilter] = useState('all');
  const [toggling, setToggling] = useState(false);
  const [acceptBusyId, setAcceptBusyId] = useState(null);
  const [confirmTakeOrder, setConfirmTakeOrder] = useState(null);
  const isOnline = profile.is_online !== false;

  const openOrders = orders.filter(
    (o) =>
      o.status === 'open' &&
      o.customer_id !== profile.id &&
      (filter === 'all' || o.service_type === filter)
  );
  const myJobs = orders.filter(
    (o) => o.driver_id === profile.id && o.status !== 'completed' && o.status !== 'cancelled'
  );
  const myDone = orders.filter((o) => o.driver_id === profile.id && o.status === 'completed');
  const earnings = myDone.reduce((sum, o) => sum + (Number(o.service_fee) || 0), 0);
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
                  className="card-hover rounded-2xl border border-[#0a3566]/30 bg-white p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0a3566]">
                      {o.service_type === 'jastip' ? <ShoppingBag className="h-3.5 w-3.5 text-[#d4a400]" /> : <Bike className="h-3.5 w-3.5" />}
                      {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'} · {o.customer_name}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>
                      {st.short}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-extrabold text-[#022638]">{o.pickup_detail} → {o.dropoff_detail}</p>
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

        {openOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />
            Belum ada order terbuka saat ini.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {openOrders.map((o) => (
              <div key={o.id} className="card-hover flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[11px] font-bold text-[#0a3566]">
                      {o.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                      {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                    </span>
                    <span className="text-[11px] text-slate-400">{fmtDateRelative(o.created_at)}</span>
                  </div>
                  <p className="text-sm font-extrabold text-[#022638]">{o.pickup_detail} → {o.dropoff_detail}</p>
                  <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3" /> {o.customer_name}{o.distance_km > 0 ? ` · ${o.distance_km} km` : ''}
                  </p>
                  {o.item_notes && <p className="line-clamp-2 rounded-xl bg-[#f5f7fa] px-2.5 py-1.5 text-xs text-[#333333]">{o.item_notes}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">Jasa / Total</div>
                    <div className="num text-sm font-extrabold text-[#0a3566]">{fmtRp(o.service_fee)} <span className="text-xs font-medium text-slate-400">/ {fmtRp(o.total_price)}</span></div>
                  </div>
                  <div className="flex gap-1.5">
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
                      onClick={() => setConfirmTakeOrder(o)}
                      className="anim-press h-9 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {acceptBusyId === o.id
                        ? 'Mengambil...'
                        : penaltyLeftMs > 0
                          ? `Jeda ${formatCooldownMmSs(penaltyLeftMs)}`
                          : 'Ambil'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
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
