import { useEffect, useState } from 'react';
import {
  Award,
  Bike,
  Bot,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Eye,
  Lock,
  MapPin,
  Megaphone,
  MessageSquareHeart,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  fmtDateRelative,
  fmtRp,
  formatDisplayName,
  getDriverBadges,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META
} from '../data/unnes';
import {
  deleteMenfess,
  fetchBotSettings,
  fetchMenfess,
  getSignedKtmUrl,
  saveBotSettings,
  updateMenfessStatus
} from '../lib/nesstipApi';
import { formatMenfessForWa } from './MenfessPanel';
import { VerificationBadges } from './VerificationBadges';

export function AdminPanel({
  profile,
  profiles,
  zones,
  orders,
  announcements = [],
  onlineCount = 1,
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
  const [botNumberInput, setBotNumberInput] = useState('');
  const [botAutoPost, setBotAutoPost] = useState(true);
  const [botStatus, setBotStatus] = useState('offline');
  const [botLastSeen, setBotLastSeen] = useState('');
  const [waSaving, setWaSaving] = useState(false);

  useEffect(() => {
    if (tab !== 'menfess') return;
    fetchMenfess(true).then(setMenfessList).catch(() => {});
    fetchBotSettings()
      .then((cfg) => {
        setWaChannelInput(cfg.wa_channel_url || '');
        setBotNumberInput(cfg.wa_bot_number || '');
        setBotAutoPost(cfg.wa_bot_autopost !== 'false');
        setBotStatus(cfg.wa_bot_status || 'offline');
        setBotLastSeen(cfg.wa_bot_last_seen || '');
      })
      .catch(() => {});
  }, [tab]);

  const pendingDrivers = profiles.filter((p) => p.driver_status === 'pending');
  const pendingVerify = profiles.filter((p) => p.admin_verify_status === 'pending');
  const approvedDrivers = profiles
    .filter((p) => p.driver_status === 'approved' && p.role !== 'admin')
    .sort((a, b) => Number(Boolean(b.is_admin_recommended)) - Number(Boolean(a.is_admin_recommended)));
  const totalPending = pendingDrivers.length + pendingVerify.length;
  const openOrders = orders.filter((o) => o.status === 'open').length;

  const botOnlineFresh =
    botStatus === 'online' &&
    botLastSeen &&
    Date.now() - new Date(botLastSeen).getTime() < 120_000;

  const handleOpenKtm = async (driver) => {
    const url = await getSignedKtmUrl(driver.admin_verify_doc_url);
    if (!url) {
      onToast?.('Foto KTM gagal dimuat atau belum tersedia.', 'warning');
      return;
    }
    setKtmPreview({ name: driver.full_name, url });
  };

  const handleSaveBotConfig = async (e) => {
    e.preventDefault();
    setWaSaving(true);
    try {
      await saveBotSettings({
        wa_channel_url: waChannelInput,
        wa_bot_number: botNumberInput,
        wa_bot_autopost: botAutoPost
      });
      onToast?.('Pengaturan Saluran & Bot WA berhasil disimpan!', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menyimpan pengaturan Bot WA.', 'error');
    } finally {
      setWaSaving(false);
    }
  };

  const copyCommand = async (cmd, label) => {
    try {
      await navigator.clipboard?.writeText(cmd);
      onToast?.(`${label} disalin!`, 'success');
    } catch {
      onToast?.('Gagal menyalin otomatis.', 'warning');
    }
  };

  const tabs = [
    { id: 'drivers', label: 'Driver', icon: Bike, badge: totalPending },
    { id: 'zones', label: 'Tarif', icon: MapPin },
    { id: 'orders', label: 'Order', icon: ClipboardList, badge: openOrders },
    { id: 'info', label: 'Info Kampus', icon: Megaphone },
    { id: 'menfess', label: 'Menfess & Bot WA', icon: MessageSquareHeart },
    { id: 'security', label: 'Keamanan', icon: Lock }
  ];

  return (
    <div className="anim-dialog space-y-6 pb-8">
      {/* Spacious Admin Header Card */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
                <Shield className="h-5 w-5" />
              </span>
              <h1 className="text-xl font-extrabold tracking-tight text-[#022638] sm:text-2xl">
                Panel Admin Nesstip
              </h1>
              <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[11px] font-bold text-[#0a3566]">
                {profile?.email || 'Admin'}
              </span>
            </div>
            <p className="text-sm text-slate-500">
              Kelola verifikasi driver, tarif acuan, order aktif, info kampus, dan bot Saluran WhatsApp.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 lg:self-auto">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <Users className="h-3.5 w-3.5" />
            <span className="num">{Math.max(1, onlineCount)} online di web</span>
          </div>
        </div>

        {/* Roomy KPI Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Menunggu review', value: totalPending, accent: totalPending > 0 ? 'text-[#9a7200] bg-[#fffdf2] border-[#f7ca14]/70' : 'text-[#022638] bg-[#f8fafc] border-slate-200' },
            { label: 'Driver aktif', value: approvedDrivers.length, accent: 'text-[#0a3566] bg-[#f8fafc] border-slate-200' },
            { label: 'Total pesanan', value: orders.length, accent: 'text-[#022638] bg-[#f8fafc] border-slate-200' },
            { label: 'Total pengguna', value: profiles.length, accent: 'text-emerald-800 bg-[#f8fafc] border-slate-200' }
          ].map((stat) => (
            <div key={stat.label} className={`rounded-2xl border px-4 py-3.5 ${stat.accent}`}>
              <div className="text-xs font-semibold text-slate-500">{stat.label}</div>
              <div className="num mt-1 text-2xl font-extrabold">{stat.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Scrollable Pill Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Menu panel admin">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`anim-press inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-extrabold whitespace-nowrap ${
                active
                  ? 'border-[#0a3566] bg-[#0a3566] text-white'
                  : 'border-slate-200 bg-white text-[#333333] hover:bg-[#e9eff6]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-[#f7ca14]' : 'text-[#0a3566]'}`} />
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span className={`num rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${active ? 'bg-[#f7ca14] text-[#022638]' : 'bg-[#e9eff6] text-[#0a3566]'}`}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* DRIVERS TAB */}
      {tab === 'drivers' && (
        <div className="space-y-6">
          {pendingVerify.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-extrabold text-[#9a7200]">
                Pengajuan Rekomendasi Admin ({pendingVerify.length})
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {pendingVerify.map((d) => (
                  <div key={d.id} className="space-y-3 rounded-2xl border border-[#f7ca14] bg-[#fffdf4] p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="truncate text-base font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</div>
                        <div className="truncate text-xs text-slate-600">{d.email} · {d.phone || 'No. WA kosong'}</div>
                        <div className="text-xs font-semibold text-[#333333]">{d.vehicle_info || '-'}</div>
                        {d.admin_verify_note && (
                          <p className="rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-slate-600">
                            {d.admin_verify_note}
                          </p>
                        )}
                        <VerificationBadges profile={d} compact className="pt-1" />
                      </div>
                      {d.admin_verify_doc_url && (
                        <button
                          type="button"
                          onClick={() => handleOpenKtm(d)}
                          className="anim-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-white px-3 text-xs font-bold text-[#0a3566]"
                        >
                          <Eye className="h-4 w-4" /> Lihat KTM
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfile(d.id, {
                            admin_verify_status: 'approved',
                            is_admin_recommended: true
                          })
                        }
                        className="anim-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14]"
                      >
                        <Check className="h-4 w-4" /> Setujui Rekomendasi
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfile(d.id, {
                            admin_verify_status: 'rejected',
                            is_admin_recommended: false
                          })
                        }
                        className="anim-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700"
                      >
                        <X className="h-4 w-4" /> Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-[#022638]">
              Menunggu persetujuan ({pendingDrivers.length})
            </h2>
            {pendingDrivers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Tidak ada pendaftaran driver baru saat ini.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {pendingDrivers.map((d) => (
                  <div key={d.id} className="space-y-3 rounded-2xl border border-[#f7ca14]/70 bg-white p-5">
                    <div className="space-y-1">
                      <div className="text-base font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</div>
                      <div className="text-xs text-slate-500">{d.email} · {d.phone || 'No. HP kosong'}</div>
                      <div className="text-xs font-semibold text-[#333333]">{d.vehicle_info || 'Kendaraan kosong'}</div>
                    </div>
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'approved', role: 'driver' })}
                        className="anim-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]"
                      >
                        <Check className="h-4 w-4" /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected' })}
                        className="anim-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700"
                      >
                        <X className="h-4 w-4" /> Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-[#0a3566]">
              Driver aktif ({approvedDrivers.length})
            </h2>
            {approvedDrivers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Belum ada driver aktif.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {approvedDrivers.map((d) => {
                  const badges = getDriverBadges(d);
                  return (
                    <div
                      key={d.id}
                      className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-5 ${
                        badges.isAdminRecommended ? 'border-[#f7ca14]' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14]">
                          {d.avatar_url ? (
                            <img src={d.avatar_url} alt={d.full_name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                          ) : (
                            (d.full_name || 'D').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="truncate text-base font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</div>
                          <div className="truncate text-xs text-slate-500">{d.vehicle_info || d.email}</div>
                          <VerificationBadges profile={d} compact className="pt-0.5" />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateProfile(d.id, { is_admin_recommended: !badges.isAdminRecommended })}
                          className={`anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
                            badges.isAdminRecommended
                              ? 'border border-[#d4a400]/50 bg-[#fff6cf] text-[#755800]'
                              : 'bg-[#f7ca14] text-[#022638] hover:bg-[#f8ce31]'
                          }`}
                        >
                          <Award className="h-4 w-4" />
                          {badges.isAdminRecommended ? 'Cabut rekomendasi' : 'Beri Rekomendasi Admin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected', role: 'customer', is_admin_recommended: false })}
                          className="anim-press h-9 rounded-xl border border-slate-200 px-3.5 text-xs font-bold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          Nonaktifkan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ZONES TAB */}
      {tab === 'zones' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#f8fafc] text-xs font-bold text-slate-600">
                  <th className="px-5 py-3.5">Area</th>
                  <th className="px-5 py-3.5">Wilayah</th>
                  <th className="px-5 py-3.5 text-right">Acuan Anjem (Rp)</th>
                  <th className="px-5 py-3.5 text-right">Acuan Jastip (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {zones.map((z) => (
                  <tr key={z.id} className="hover:bg-[#f8fafc]">
                    <td className="px-5 py-3.5 font-bold text-[#022638]">{z.name}</td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-xs font-bold text-[#0a3566]">
                        {z.area_group}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <input
                        type="number"
                        defaultValue={z.base_fare}
                        onBlur={(e) => onUpdateZone(z.id, { base_fare: Math.max(2000, Number(e.target.value) || z.base_fare) })}
                        className="num h-9 w-28 rounded-xl border border-slate-300 px-3 text-right text-sm font-bold outline-none focus:border-[#0a3566]"
                      />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <input
                        type="number"
                        defaultValue={z.jastip_fee}
                        onBlur={(e) => onUpdateZone(z.id, { jastip_fee: Math.max(2000, Number(e.target.value) || z.jastip_fee) })}
                        className="num h-9 w-28 rounded-xl border border-slate-300 px-3 text-right text-sm font-bold outline-none focus:border-[#0a3566]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 bg-[#f8fafc] px-5 py-3 text-xs text-slate-500">
            Ubah angka lalu klik di luar kolom untuk menyimpan otomatis.
          </p>
        </div>
      )}

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="grid gap-3 lg:grid-cols-2">
          {orders.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 lg:col-span-2">
              Belum ada pesanan masuk.
            </p>
          ) : (
            orders.map((o) => {
              const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
              const pm = PAYMENT_STATUS_META[o.payment_status] || PAYMENT_STATUS_META.unpaid;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOrder(o)}
                  className="card-hover flex w-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-left"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.color}`}>{st.short}</span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pm.color}`}>{pm.label}</span>
                    </div>
                    <span className="num text-base font-extrabold text-[#0a3566]">{fmtRp(o.total_price)}</span>
                  </div>
                  <div className="truncate text-sm font-extrabold text-[#022638]">{o.pickup_detail} → {o.dropoff_detail}</div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="truncate">
                      {formatDisplayName(o.customer_name)} {o.driver_name ? `→ ${formatDisplayName(o.driver_name)}` : '(belum diambil)'}
                    </span>
                    <span className="shrink-0">{fmtDateRelative(o.created_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* ANNOUNCEMENTS TAB */}
      {tab === 'info' && (
        <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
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
            className="h-fit space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center gap-2 text-base font-extrabold text-[#022638]">
              <Megaphone className="h-5 w-5 text-[#0a3566]" /> Buat info / pengumuman kampus
            </div>
            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Judul singkat (cth: Promo hujan / Jadwal wisuda)"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-[#0a3566]"
            />
            <textarea
              rows={3}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Keterangan singkat untuk pengguna di lobby & beranda..."
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm outline-none focus:border-[#0a3566]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                {[
                  { id: 'info', label: 'Info' },
                  { id: 'promo', label: 'Promo' },
                  { id: 'alert', label: 'Penting' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnnTone(opt.id)}
                    className={`rounded-lg px-3 py-1.5 ${annTone === opt.id ? 'bg-[#0a3566] text-white' : 'text-slate-600'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={annBusy}
                className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" /> Publikasikan
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {announcements.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Belum ada pengumuman kampus.
              </p>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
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
                      <span className="text-sm font-extrabold text-[#022638]">{a.title}</span>
                    </div>
                    {a.body && <p className="text-xs leading-relaxed text-slate-600">{a.body}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleAnnouncement?.(a.id, !a.active)}
                      className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600"
                    >
                      {a.active ? 'Sembunyikan' : 'Tampilkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnnouncement?.(a.id)}
                      aria-label="Hapus pengumuman"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MENFESS & BOT WA TAB */}
      {tab === 'menfess' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <form
              onSubmit={handleSaveBotConfig}
              className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-extrabold text-[#022638]">
                  <Bot className="h-5 w-5 text-emerald-700" />
                  Saluran &amp; Bot WhatsApp Auto-Post
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    botOnlineFresh
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${botOnlineFresh ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  {botOnlineFresh ? 'Bot terhubung' : 'Belum terhubung'}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#022638]">Link Saluran WhatsApp</span>
                  <input
                    value={waChannelInput}
                    onChange={(e) => setWaChannelInput(e.target.value)}
                    placeholder="https://whatsapp.com/channel/..."
                    className="h-10 w-full rounded-xl border border-emerald-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#022638]">Nomor WA Khusus Bot (Admin Saluran)</span>
                  <input
                    value={botNumberInput}
                    onChange={(e) => setBotNumberInput(e.target.value)}
                    placeholder="Contoh: 6281234567890"
                    className="num h-10 w-full rounded-xl border border-emerald-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#022638]">
                  <input
                    type="checkbox"
                    checked={botAutoPost}
                    onChange={(e) => setBotAutoPost(e.target.checked)}
                    className="h-4 w-4 accent-[#0a3566]"
                  />
                  Auto-post menfess baru ke Saluran WA
                </label>
                <button
                  type="submit"
                  disabled={waSaving}
                  className="anim-press h-10 shrink-0 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white disabled:opacity-60"
                >
                  {waSaving ? 'Menyimpan...' : 'Simpan pengaturan bot'}
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600">
                Gunakan <strong>nomor WA kedua khusus bot</strong> yang sudah menjadi Admin di Saluran WA. Pengaturan nomor &amp; status auto-post ini otomatis dibaca oleh <code>bot-wa</code>.
              </p>
            </form>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs">
              <h3 className="text-sm font-extrabold text-[#022638]">Langkah Pairing QR Bot WA</h3>
              <p className="leading-relaxed text-slate-600">
                Server Vercel tidak bisa menyimpan koneksi WebSocket WhatsApp 24/7, jadi pairing QR dijalankan sekali dari PC/VPS/Railway lewat folder <code>bot-wa/</code>:
              </p>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f5f7fa] px-3 py-2 font-mono text-[11px] text-[#022638]">
                  <span className="truncate">cd bot-wa; npm run test-post</span>
                  <button
                    type="button"
                    onClick={() => copyCommand('cd bot-wa; npm run test-post', 'Perintah tes QR')}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2 py-1 font-sans text-[10px] font-bold text-[#0a3566]"
                  >
                    Salin
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f5f7fa] px-3 py-2 font-mono text-[11px] text-[#022638]">
                  <span className="truncate">npm start</span>
                  <button
                    type="button"
                    onClick={() => copyCommand('npm start', 'Perintah jalankan bot')}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2 py-1 font-sans text-[10px] font-bold text-[#0a3566]"
                  >
                    Salin
                  </button>
                </div>
              </div>
              {botLastSeen && (
                <p className="text-[11px] text-slate-500">
                  Terakhir terlihat: <strong>{fmtDateRelative(botLastSeen)}</strong>
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {menfessList.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 lg:col-span-2">
                Belum ada menfess masuk.
              </p>
            ) : (
              menfessList.map((m) => (
                <div key={m.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[10px] font-bold text-[#0a3566]">{m.category}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${m.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {m.status === 'approved' ? 'Tayang' : 'Disembunyikan'}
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
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white"
                      >
                        <Copy className="h-3.5 w-3.5" /> Salin &amp; WA <ExternalLink className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = m.status === 'approved' ? 'hidden' : 'approved';
                          const up = await updateMenfessStatus(m.id, next);
                          setMenfessList((prev) => prev.map((x) => (x.id === m.id ? up : x)));
                        }}
                        className="h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] font-bold text-slate-600"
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
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#022638]">{m.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECURITY AUDIT TAB */}
      {tab === 'security' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {[
              {
                title: 'Kunci Anti-Double-Accept Order',
                desc: 'Menggabungkan guard atomik `.eq("status","open").is("driver_id", null)` di frontend + trigger database `protect_order_transitions()` agar 2 driver tidak bisa mengambil pesanan yang sama.'
              },
              {
                title: 'Cegah Ambil Order Sendiri',
                desc: 'Diblokir di DriverPanel, OrderDetailModal, App.jsx, dan trigger PostgreSQL sehingga driver tidak dapat menerima order buatannya sendiri.'
              },
              {
                title: 'Proteksi Hak Akses Admin (RLS + Trigger)',
                desc: 'Non-admin tidak dapat menaikkan `role` menjadi admin, tidak dapat mengubah `rating_avg`/`rating_count`, dan tab Admin sekarang dikunci eksplisit di UI & database.'
              },
              {
                title: 'Privasi KTM & Anonimitas Menfess',
                desc: 'Foto KTM disimpan di bucket privat (`driver-ktm`) dengan Signed URL 1 jam. Tabel `menfess` & `menfess_replies` menyimpan 0 data pengirim.'
              },
              {
                title: 'Pengaturan Bot & Pengumuman Admin-Only',
                desc: 'Tabel `app_settings` & `announcements` hanya bisa ditulis oleh akun dengan `public.is_admin()`. Jangan pernah menaruh `service_role` key di frontend Vercel.'
              },
              {
                title: 'Aksi Wajib di Supabase SQL Editor',
                desc: 'Jalankan `supabase/migrate_v8_security_and_features.sql` agar trigger anti-double-accept, kunci rating, dan bucket `avatars` aktif di database live.'
              }
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-[#022638]">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-[#0a3566]/15 bg-[#f4f7fb] px-4 py-3 text-xs font-medium text-[#0a3566]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Kenaikan status admin hanya sah lewat Supabase SQL Editor (<code>update public.profiles set role = &apos;admin&apos; where email = &apos;...&apos;</code>), bukan lewat env frontend.
            </span>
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
