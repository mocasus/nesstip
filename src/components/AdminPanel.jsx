import { useEffect, useState } from 'react';
import { Award, Check, Copy, ExternalLink, Eye, MapPin, Megaphone, MessageSquareHeart, Plus, Shield, Trash2, X } from 'lucide-react';
import { fmtRp, getDriverBadges } from '../data/unnes';
import {
  deleteMenfess,
  fetchMenfess,
  fetchWaChannelUrl,
  getSignedKtmUrl,
  saveWaChannelUrl,
  updateMenfessStatus
} from '../lib/nesstipApi';
import { formatMenfessForWa } from './MenfessPanel';
import { VerificationBadges } from './VerificationBadges';

export function AdminPanel({
  profiles,
  zones,
  orders,
  announcements = [],
  onUpdateProfile,
  onUpdateZone,
  onSelectOrder,
  onCreateAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
  onToast
}) {
  const [tab, setTab] = useState('drivers');
  const [ktmPreview, setKtmPreview] = useState({ name: '', url: '' });
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTone, setAnnTone] = useState('info');
  const [annBusy, setAnnBusy] = useState(false);
  const [menfessList, setMenfessList] = useState([]);
  const [waChannelInput, setWaChannelInput] = useState('');
  const [waSaving, setWaSaving] = useState(false);

  useEffect(() => {
    if (tab !== 'menfess') return;
    fetchMenfess(true).then(setMenfessList).catch(() => {});
    fetchWaChannelUrl().then(setWaChannelInput).catch(() => {});
  }, [tab]);
  const pendingDrivers = profiles.filter((p) => p.driver_status === 'pending');
  const pendingVerify = profiles.filter((p) => p.admin_verify_status === 'pending');
  const approvedDrivers = profiles
    .filter((p) => p.driver_status === 'approved' && p.role !== 'admin')
    .sort((a, b) => Number(Boolean(b.is_admin_recommended)) - Number(Boolean(a.is_admin_recommended)));

  const handleOpenKtm = async (driver) => {
    const url = await getSignedKtmUrl(driver.admin_verify_doc_url);
    if (!url) return;
    setKtmPreview({ name: driver.full_name, url });
  };

  return (
    <div className="anim-dialog space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#0a3566]" />
          <h2 className="text-lg font-extrabold text-[#022638]">Panel admin</h2>
        </div>
        <div className="inline-flex rounded-xl bg-[#e9eff6] p-1">
          {[
            { id: 'drivers', label: `Driver (${pendingDrivers.length + pendingVerify.length})` },
            { id: 'zones', label: 'Tarif' },
            { id: 'orders', label: `Order (${orders.length})` },
            { id: 'info', label: `Info (${announcements.length})` },
            { id: 'menfess', label: 'Menfess' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`anim-press rounded-lg px-3 py-1.5 text-xs font-bold ${tab === t.id ? 'bg-[#0a3566] text-white' : 'text-[#0a3566]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'drivers' && (
        <div className="space-y-5">
          {pendingVerify.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-extrabold text-[#b78900]">Pengajuan Rekomendasi Admin ({pendingVerify.length})</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {pendingVerify.map((d) => (
                  <div key={d.id} className="space-y-2.5 rounded-2xl border border-[#f7ca14] bg-[#fffdf4] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-extrabold text-[#022638]">{d.full_name}</div>
                        <div className="truncate text-xs text-slate-500">{d.email} · {d.phone || '-'}</div>
                        <div className="mt-1 text-xs font-semibold text-[#333333]">{d.vehicle_info || '-'}</div>
                        {d.admin_verify_note && <p className="mt-1 text-[11px] text-slate-600">{d.admin_verify_note}</p>}
                        <VerificationBadges profile={d} compact className="mt-1.5" />
                      </div>
                      {d.admin_verify_doc_url && (
                        <button
                          type="button"
                          onClick={() => handleOpenKtm(d)}
                          className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#0a3566]/20 bg-white px-2.5 text-[11px] font-bold text-[#0a3566]"
                        >
                          <Eye className="h-3.5 w-3.5" /> KTM
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfile(d.id, {
                            admin_verify_status: 'approved',
                            is_admin_recommended: true
                          })
                        }
                        className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]"
                      >
                        <Check className="h-3.5 w-3.5" /> Setujui Rekomendasi
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfile(d.id, {
                            admin_verify_status: 'rejected',
                            is_admin_recommended: false
                          })
                        }
                        className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" /> Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-[#9a7200]">Menunggu persetujuan ({pendingDrivers.length})</h3>
            {pendingDrivers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                Tidak ada pendaftaran driver baru.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {pendingDrivers.map((d) => (
                  <div key={d.id} className="space-y-2.5 rounded-2xl border border-[#f7ca14]/60 bg-white p-4">
                    <div>
                      <div className="text-sm font-extrabold text-[#022638]">{d.full_name}</div>
                      <div className="text-xs text-slate-500">{d.email} · {d.phone || 'No. HP kosong'}</div>
                      <div className="mt-1 text-xs font-semibold text-[#333333]">{d.vehicle_info || 'Kendaraan kosong'}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'approved', role: 'driver' })}
                        className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]"
                      >
                        <Check className="h-3.5 w-3.5" /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected' })}
                        className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700"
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
            <h3 className="text-sm font-extrabold text-[#0a3566]">Driver aktif ({approvedDrivers.length})</h3>
            <div className="grid gap-2.5 md:grid-cols-2">
              {approvedDrivers.map((d) => {
                const badges = getDriverBadges(d);
                return (
                  <div
                    key={d.id}
                    className={`flex flex-col gap-3 rounded-2xl border bg-white p-3.5 ${
                      badges.isAdminRecommended ? 'border-[#f7ca14]' : 'border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="truncate text-sm font-bold text-[#022638]">{d.full_name}</div>
                      <div className="truncate text-xs text-slate-500">{d.vehicle_info || d.email}</div>
                      <VerificationBadges profile={d} compact className="pt-0.5" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { is_admin_recommended: !badges.isAdminRecommended })}
                        className={`anim-press inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold ${
                          badges.isAdminRecommended
                            ? 'border border-[#d4a400]/50 bg-[#fff6cf] text-[#755800]'
                            : 'bg-[#f7ca14] text-[#022638] hover:bg-[#f8ce31]'
                        }`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        {badges.isAdminRecommended ? 'Cabut rekomendasi' : 'Beri Rekomendasi Admin'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected', role: 'customer', is_admin_recommended: false })}
                        className="anim-press h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Nonaktifkan
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'zones' && (
        <div className="space-y-2.5">
          {zones.map((z) => (
            <div key={z.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
              <div className="flex min-w-[200px] items-center gap-2">
                <MapPin className="h-4 w-4 text-[#0a3566]" />
                <div>
                  <div className="text-sm font-bold text-[#022638]">{z.name}</div>
                  <div className="text-[11px] text-slate-500">{z.area_group}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <label className="space-y-0.5">
                  <span className="block text-[10px] font-bold text-slate-500">Anjem</span>
                  <input
                    type="number"
                    defaultValue={z.base_fare}
                    onBlur={(e) => onUpdateZone(z.id, { base_fare: Math.max(2000, Number(e.target.value) || z.base_fare) })}
                    className="num h-8 w-24 rounded-lg border border-slate-300 px-2 font-bold outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="block text-[10px] font-bold text-slate-500">Jastip</span>
                  <input
                    type="number"
                    defaultValue={z.jastip_fee}
                    onBlur={(e) => onUpdateZone(z.id, { jastip_fee: Math.max(2000, Number(e.target.value) || z.jastip_fee) })}
                    className="num h-8 w-24 rounded-lg border border-slate-300 px-2 font-bold outline-none focus:border-[#0a3566]"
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
              className="card-hover flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[#022638]">{o.pickup_detail} → {o.dropoff_detail}</div>
                <div className="text-xs text-slate-500">{o.customer_name} {o.driver_name ? `→ ${o.driver_name}` : '(terbuka)'}</div>
              </div>
              <div className="text-right">
                <div className="num text-sm font-extrabold text-[#0a3566]">{fmtRp(o.total_price)}</div>
                <div className="text-[11px] font-semibold text-slate-500">{o.status}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {tab === 'info' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!annTitle.trim() || !onCreateAnnouncement) return;
              setAnnBusy(true);
              try {
                await onCreateAnnouncement({ title: annTitle, body: annBody, tone: annTone });
                setAnnTitle('');
                setAnnBody('');
              } finally {
                setAnnBusy(false);
              }
            }}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
              <Megaphone className="h-4 w-4 text-[#0a3566]" /> Buat info / pengumuman kampus
            </div>
            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Judul singkat (cth: Promo hujan / Jadwal wisuda)"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0a3566]"
            />
            <textarea
              rows={2}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Keterangan singkat untuk pengguna di lobby & beranda..."
              className="w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-[#0a3566]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-bold">
                {[
                  { id: 'info', label: 'Info' },
                  { id: 'promo', label: 'Promo' },
                  { id: 'alert', label: 'Penting' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnnTone(opt.id)}
                    className={`rounded-lg px-3 py-1 ${annTone === opt.id ? 'bg-[#0a3566] text-white' : 'text-slate-600'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={annBusy}
                className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" /> Publikasikan
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            {announcements.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                Belum ada pengumuman kampus.
              </p>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          a.tone === 'promo'
                            ? 'bg-[#f7ca14] text-[#022638]'
                            : a.tone === 'alert'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-[#e9eff6] text-[#0a3566]'
                        }`}
                      >
                        {a.tone}
                      </span>
                      <span className="text-sm font-bold text-[#022638]">{a.title}</span>
                    </div>
                    {a.body && <p className="text-xs text-slate-600">{a.body}</p>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleAnnouncement?.(a.id, !a.active)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600"
                    >
                      {a.active ? 'Sembunyikan' : 'Tampilkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnnouncement?.(a.id)}
                      aria-label="Hapus pengumuman"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'menfess' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setWaSaving(true);
              try {
                await saveWaChannelUrl(waChannelInput);
                onToast?.('Link Saluran WA berhasil disimpan!', 'success');
              } catch (err) {
                onToast?.(err?.message || 'Gagal menyimpan link WA.', 'error');
              } finally {
                setWaSaving(false);
              }
            }}
            className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
              <MessageSquareHeart className="h-4 w-4 text-emerald-700" />
              Link Saluran WhatsApp Menfess
            </div>
            <p className="text-[11px] text-slate-600">
              Tempel URL Saluran WA (`https://whatsapp.com/channel/...`) agar tombol <strong>Ikuti Saluran WA</strong> muncul di halaman Menfess.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={waChannelInput}
                onChange={(e) => setWaChannelInput(e.target.value)}
                placeholder="https://whatsapp.com/channel/..."
                className="h-10 flex-1 rounded-xl border border-emerald-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
              />
              <button
                type="submit"
                disabled={waSaving}
                className="anim-press h-10 shrink-0 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white disabled:opacity-60"
              >
                {waSaving ? 'Menyimpan...' : 'Simpan link WA'}
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            {menfessList.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                Belum ada menfess masuk (atau migrate_v7_menfess.sql belum dijalankan).
              </p>
            ) : (
              menfessList.map((m) => (
                <div key={m.id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-[#e9eff6] px-2 py-0.5 text-[10px] font-bold text-[#0a3566]">{m.category}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${m.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {m.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard?.writeText(formatMenfessForWa(m));
                            onToast?.('Teks + link balas anonim disalin — tempel di Saluran WA!', 'success');
                          } catch {
                            onToast?.('Gagal menyalin otomatis.', 'warning');
                          }
                          if (waChannelInput.trim()) window.open(waChannelInput.trim(), '_blank', 'noreferrer');
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[10px] font-bold text-white"
                      >
                        <Copy className="h-3 w-3" /> Salin &amp; WA <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = m.status === 'approved' ? 'hidden' : 'approved';
                          const up = await updateMenfessStatus(m.id, next);
                          setMenfessList((prev) => prev.map((x) => (x.id === m.id ? up : x)));
                        }}
                        className="h-7 rounded-lg border border-slate-200 px-2 text-[10px] font-bold text-slate-600"
                      >
                        {m.status === 'approved' ? 'Sembunyikan' : 'Tampilkan'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteMenfess(m.id);
                          setMenfessList((prev) => prev.filter((x) => x.id !== m.id));
                        }}
                        aria-label="Hapus menfess"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-line text-[#022638]">{m.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {ktmPreview.url && (
        <div className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-[#022638]/70 p-4 backdrop-blur-xs">
          <div className="anim-dialog w-full max-w-lg space-y-3 rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#022638]">KTM / Identitas — {ktmPreview.name}</h3>
              <button
                type="button"
                onClick={() => setKtmPreview({ name: '', url: '' })}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img src={ktmPreview.url} alt={`KTM ${ktmPreview.name}`} className="max-h-[70vh] w-full rounded-2xl border border-slate-200 object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
