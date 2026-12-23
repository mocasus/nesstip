import { useState } from 'react';
import { Bike, CheckCircle2, MapPin, ShoppingBag } from 'lucide-react';
import { fmtDateRelative, fmtRp, ORDER_STATUS_META } from '../data/unnes';

export function DriverPanel({ profile, orders, onSelectOrder, onAcceptOrder, onUpdateProfile, onToast }) {
  const [filter, setFilter] = useState('all');
  const [onlineBusy, setOnlineBusy] = useState(false);
  const isOnline = profile.is_online !== false;

  const handleToggleOnline = async () => {
    if (onlineBusy || !onUpdateProfile) return;
    setOnlineBusy(true);
    try {
      await onUpdateProfile(profile.id, { is_online: !isOnline });
      onToast?.(!isOnline ? 'Kamu sekarang Online. Siap menerima order.' : 'Kamu sekarang Offline. Order baru tidak ditampilkan ke customer.');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengubah status online.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const openOrders = orders.filter(
    (o) => o.status === 'open' && (filter === 'all' || o.service_type === filter)
  );
  const myJobs = orders.filter(
    (o) => o.driver_id === profile.id && o.status !== 'completed' && o.status !== 'cancelled'
  );
  const myDone = orders.filter((o) => o.driver_id === profile.id && o.status === 'completed');
  const earnings = myDone.reduce((sum, o) => sum + (Number(o.service_fee) || 0), 0);

  return (
    <div className="anim-dialog space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <span className={`h-3 w-3 shrink-0 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`} />
          <div>
            <p className="text-sm font-extrabold text-[#022638]">{isOnline ? 'Kamu Online' : 'Kamu Offline'}</p>
            <p className="text-xs text-slate-500">
              {isOnline
                ? 'Customer dapat melihatmu sebagai driver aktif dan kamu dapat mengambil order.'
                : 'Kamu tidak ditampilkan sebagai driver aktif. Nyalakan saat siap menerima order.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          aria-label="Status online driver"
          disabled={onlineBusy}
          onClick={handleToggleOnline}
          className={`anim-press relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${isOnline ? 'left-7' : 'left-1'}`}
          />
        </button>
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
                      onClick={() => onAcceptOrder(o)}
                      className="anim-press h-9 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                    >
                      Ambil
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
