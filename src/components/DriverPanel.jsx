import { useState } from 'react';
import { Bike, CheckCircle2, MapPin, ShoppingBag } from 'lucide-react';
import { fmtDateRelative, fmtRp, ORDER_STATUS_META } from '../data/unnes';

export function DriverPanel({ profile, orders, onSelectOrder, onAcceptOrder }) {
  const [filter, setFilter] = useState('all');

  const openOrders = orders.filter(
    (o) => o.status === 'open' && (filter === 'all' || o.service_type === filter)
  );
  const myJobs = orders.filter(
    (o) => o.driver_id === profile.id && o.status !== 'completed' && o.status !== 'cancelled'
  );
  const myDone = orders.filter((o) => o.driver_id === profile.id && o.status === 'completed');
  const earnings = myDone.reduce((sum, o) => sum + (Number(o.service_fee) || 0), 0);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-semibold text-stone-500">Order Terbuka</p>
          <p className="num mt-1 text-2xl font-extrabold text-[#e89d1e]">{openOrders.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-semibold text-stone-500">Sedang Kamu Kerjakan</p>
          <p className="num mt-1 text-2xl font-extrabold text-[#0f5c4d]">{myJobs.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-semibold text-stone-500">Total Jasa ({myDone.length} order)</p>
          <p className="num mt-1 text-2xl font-extrabold text-[#14201d]">{fmtRp(earnings)}</p>
        </div>
      </div>

      {myJobs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-extrabold">Order Aktif Kamu</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {myJobs.map((o) => {
              const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.accepted;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOrder(o)}
                  className="rounded-2xl border border-[#0f5c4d]/30 bg-white p-4 text-left shadow-sm transition-all hover:border-[#0f5c4d]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0f5c4d]">
                      {o.service_type === 'jastip' ? <ShoppingBag className="h-3.5 w-3.5 text-[#e89d1e]" /> : <Bike className="h-3.5 w-3.5" />}
                      {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'} · {o.customer_name}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>
                      {st.short}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-extrabold">{o.pickup_detail} → {o.dropoff_detail}</p>
                  <p className="num mt-1 text-xs font-bold text-[#0f5c4d]">{fmtRp(o.total_price)}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">Order Board Kampus UNNES</h2>
          <div className="inline-flex rounded-xl bg-stone-100 p-1">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'anjem', label: 'Anjem' },
              { id: 'jastip', label: 'Jastip' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${filter === tab.id ? 'bg-white text-[#14201d] shadow-sm' : 'text-stone-500'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {openOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
            <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-stone-300" />
            Belum ada order terbuka saat ini.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {openOrders.map((o) => (
              <div key={o.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold">
                      {o.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#e89d1e]" /> : <Bike className="h-3 w-3 text-[#0f5c4d]" />}
                      {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                    </span>
                    <span className="text-[11px] text-stone-400">{fmtDateRelative(o.created_at)}</span>
                  </div>
                  <p className="text-sm font-extrabold">{o.pickup_detail} → {o.dropoff_detail}</p>
                  <p className="inline-flex items-center gap-1 text-xs text-stone-500">
                    <MapPin className="h-3 w-3" /> {o.customer_name}
                  </p>
                  {o.item_notes && <p className="line-clamp-2 rounded-xl bg-[#f6f7f4] px-2.5 py-1.5 text-xs text-stone-600">{o.item_notes}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-stone-400">Jasa / Total</div>
                    <div className="num text-sm font-extrabold text-[#0f5c4d]">{fmtRp(o.service_fee)} <span className="text-xs font-medium text-stone-400">/ {fmtRp(o.total_price)}</span></div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectOrder(o)}
                      className="h-9 rounded-xl border border-stone-200 px-3 text-xs font-bold text-stone-700 hover:bg-stone-50"
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => onAcceptOrder(o)}
                      className="h-9 rounded-xl bg-[#0f5c4d] px-3.5 text-xs font-bold text-white hover:bg-[#0a463a]"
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
