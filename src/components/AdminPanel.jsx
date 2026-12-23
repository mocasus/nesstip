import { useState } from 'react';
import { Check, MapPin, Shield, X } from 'lucide-react';
import { fmtRp } from '../data/unnes';

export function AdminPanel({ profiles, zones, orders, onUpdateProfile, onUpdateZone, onSelectOrder }) {
  const [tab, setTab] = useState('drivers');
  const pendingDrivers = profiles.filter((p) => p.driver_status === 'pending');
  const approvedDrivers = profiles.filter((p) => p.driver_status === 'approved' && p.role !== 'admin');

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#0f5c4d]" />
          <h2 className="text-lg font-extrabold">Panel Admin Nesstip</h2>
        </div>
        <div className="inline-flex rounded-xl bg-stone-100 p-1">
          {[
            { id: 'drivers', label: `Driver (${pendingDrivers.length} antre)` },
            { id: 'zones', label: 'Tarif Zona' },
            { id: 'orders', label: `Order (${orders.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === t.id ? 'bg-white text-[#14201d] shadow-sm' : 'text-stone-500'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'drivers' && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-amber-800">Menunggu Persetujuan ({pendingDrivers.length})</h3>
            {pendingDrivers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-xs text-stone-500">
                Tidak ada pendaftaran driver baru saat ini.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {pendingDrivers.map((d) => (
                  <div key={d.id} className="rounded-2xl border border-amber-200 bg-white p-4 space-y-2.5">
                    <div>
                      <div className="text-sm font-extrabold">{d.full_name}</div>
                      <div className="text-xs text-stone-500">{d.email} · {d.phone || 'No. HP belum diisi'}</div>
                      <div className="mt-1 text-xs font-semibold text-stone-700">{d.vehicle_info || 'Kendaraan belum diisi'}</div>
                      {d.bio && <div className="mt-0.5 text-xs text-stone-500">{d.bio}</div>}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'approved', role: 'driver' })}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-bold text-white"
                      >
                        <Check className="h-3.5 w-3.5" /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected' })}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" /> Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-[#0f5c4d]">Driver &amp; Jastiper Aktif ({approvedDrivers.length})</h3>
            <div className="grid gap-2.5 md:grid-cols-2">
              {approvedDrivers.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white p-3.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">{d.full_name}</div>
                    <div className="truncate text-xs text-stone-500">{d.vehicle_info || d.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected', role: 'customer' })}
                    className="rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-bold text-stone-600 hover:bg-rose-50 hover:text-rose-700"
                  >
                    Nonaktifkan
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'zones' && (
        <div className="space-y-2.5">
          {zones.map((z) => (
            <div key={z.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5">
              <div className="flex items-center gap-2 min-w-[200px]">
                <MapPin className="h-4 w-4 text-[#0f5c4d]" />
                <div>
                  <div className="text-sm font-bold">{z.name}</div>
                  <div className="text-[11px] text-stone-500">Area {z.area_group}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <label className="space-y-0.5">
                  <span className="block text-[10px] font-bold text-stone-400">Anjem (Rp)</span>
                  <input
                    type="number"
                    defaultValue={z.base_fare}
                    onBlur={(e) => onUpdateZone(z.id, { base_fare: Math.max(2000, Number(e.target.value) || z.base_fare) })}
                    className="num h-8 w-24 rounded-lg border border-stone-300 px-2 font-bold outline-none focus:border-[#0f5c4d]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="block text-[10px] font-bold text-stone-400">Jastip (Rp)</span>
                  <input
                    type="number"
                    defaultValue={z.jastip_fee}
                    onBlur={(e) => onUpdateZone(z.id, { jastip_fee: Math.max(2000, Number(e.target.value) || z.jastip_fee) })}
                    className="num h-8 w-24 rounded-lg border border-stone-300 px-2 font-bold outline-none focus:border-[#0f5c4d]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-2.5">
          {orders.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onSelectOrder(o)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 text-left hover:border-[#0f5c4d]"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{o.pickup_detail} → {o.dropoff_detail}</div>
                <div className="text-xs text-stone-500">{o.customer_name} {o.driver_name ? `→ ${o.driver_name}` : '(belum diambil)'}</div>
              </div>
              <div className="text-right">
                <div className="num text-sm font-extrabold text-[#0f5c4d]">{fmtRp(o.total_price)}</div>
                <div className="text-[11px] font-semibold text-stone-500">{o.status}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
