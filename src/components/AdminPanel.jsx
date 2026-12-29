import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Ban,
  Bike,
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  ExternalLink,
  Eye,
  Flag,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareHeart,
  Plus,
  QrCode,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  buildWaUrl,
  fmtDateRelative,
  fmtRp,
  fmtTime,
  formatDisplayName,
  getDriverBadges,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META
} from '../data/unnes';
import {
  callInactiveReminder,
  deleteMenfess,
  fetchAllOrderMessages,
  fetchBotSettings,
  fetchMenfess,
  fetchOrderReports,
  getSignedKtmUrl,
  isProfileSuspended,
  saveBotSettings,
  searchAdminProfiles,
  updateMenfessStatus,
  updateOrderReport
} from '../lib/nesstipApi';
import { isValidQrisPayload } from '../lib/qris';
import { supabase } from '../lib/supabase';
import { ActionConfirmDialog } from './ActionConfirmDialog';
import { AdminLoadingTab } from './AdminLoadingTab';
import { AdminUpdatesTab } from './AdminUpdatesTab';
import { formatMenfessForWa } from './MenfessPanel';
import { VerificationBadges } from './VerificationBadges';
import { WhatsAppIcon } from './WhatsAppIcon';

export function AdminPanel({
  profile,
  profiles,
  zones,
  orders,
  totalOrdersCount = 0,
  totalProfilesCount = 0,
  announcements = [],
  onlineCount = 1,
  onUpdateProfile,
  onUpdateZone,
  onSelectOrder,
  onCreateAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
  onRefreshUpdates,
  loadingSettings,
  onLoadingSettingsChange,
  onToast
}) {
  const [tab, setTab] = useState('drivers');
  const [ktmPreview, setKtmPreview] = useState({ name: '', url: '' });
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTone, setAnnTone] = useState('event');
  const [annEventDate, setAnnEventDate] = useState('');
  const [annLocation, setAnnLocation] = useState('');
  const [annCtaLabel, setAnnCtaLabel] = useState('');
  const [annCtaUrl, setAnnCtaUrl] = useState('');
  const [annBusy, setAnnBusy] = useState(false);

  const [rejectingId, setRejectingId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendHours, setSuspendHours] = useState(24);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendReportId, setSuspendReportId] = useState('');
  const [suspendDisableDriver, setSuspendDisableDriver] = useState(false);
  const [suspendBusy, setSuspendBusy] = useState(false);

  const [menfessList, setMenfessList] = useState([]);
  const [waChannelInput, setWaChannelInput] = useState('');
  const [botNumberInput, setBotNumberInput] = useState('');
  const [botAutoPost, setBotAutoPost] = useState(true);
  const [botStatus, setBotStatus] = useState('offline');
  const [botLastSeen, setBotLastSeen] = useState('');
  const [waSaving, setWaSaving] = useState(false);

  const [allMessages, setAllMessages] = useState([]);
  const [reports, setReports] = useState([]);
  const [liveProfilesCount, setLiveProfilesCount] = useState(null);
  const [liveOrdersCount, setLiveOrdersCount] = useState(null);
  const [livePendingDriversCount, setLivePendingDriversCount] = useState(null);
  const [livePendingVerifyCount, setLivePendingVerifyCount] = useState(null);
  const [liveApprovedDriversCount, setLiveApprovedDriversCount] = useState(null);
  const [liveSuspendedCount, setLiveSuspendedCount] = useState(0);
  const [adminDriverProfiles, setAdminDriverProfiles] = useState([]);
  const [userQuery, setUserQuery] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [adminUsersList, setAdminUsersList] = useState([]);
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const [adminUsersErr, setAdminUsersErr] = useState('');
  const [remChannel, setRemChannel] = useState('email');
  const [remDays, setRemDays] = useState(3);
  const [remBatchLimit, setRemBatchLimit] = useState(50);
  const [remCooldownDays, setRemCooldownDays] = useState(7);
  const [remCustomNote, setRemCustomNote] = useState('');
  const [remPreview, setRemPreview] = useState(null);
  const [remPreviewLoading, setRemPreviewLoading] = useState(false);
  const [remBusy, setRemBusy] = useState(false);
  const [remConfirmOpen, setRemConfirmOpen] = useState(false);
  const [remResult, setRemResult] = useState(null);
  const [remOpen, setRemOpen] = useState(false);
  const [orderFilter, setOrderFilter] = useState('all');
  const [orderQuery, setOrderQuery] = useState('');
  const [reportFilter, setReportFilter] = useState('all');
  const [menfessFilter, setMenfessFilter] = useState('all');
  const [driverFilter, setDriverFilter] = useState('all');
  const [driverQuery, setDriverQuery] = useState('');
  const [zoneAreaFilter, setZoneAreaFilter] = useState('all');
  const [savedZoneId, setSavedZoneId] = useState('');
  const [chatFilter, setChatFilter] = useState('with_chat');
  const [chatQuery, setChatQuery] = useState('');
  const [selectedChatOrderId, setSelectedChatOrderId] = useState('');
  const [mobileChatView, setMobileChatView] = useState('list');

  // Selaraskan hitungan & daftar driver/review asli langsung dari DB (tanpa terpotong limit 300 profil di App.jsx)
  useEffect(() => {
    if (profile?.role !== 'admin' || !supabase) return undefined;
    let active = true;
    const syncCountsAndDrivers = async () => {
      try {
        const nowIso = new Date().toISOString();
        const [pRes, oRes, pdRes, pvRes, adRes, susRes, driverRowsRes] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('orders').select('id', { count: 'exact', head: true }),
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('driver_status', 'pending'),
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('admin_verify_status', 'pending'),
          supabase
            .from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('driver_status', 'approved')
            .or('role.is.null,role.neq.admin'),
          supabase.from('profiles').select('id', { count: 'exact', head: true }).gt('suspended_until', nowIso),
          supabase
            .from('profiles')
            .select('*')
            .or('driver_status.in.(pending,approved),admin_verify_status.eq.pending')
            .order('created_at', { ascending: false })
        ]);
        if (!active) return;
        if (!pRes.error && typeof pRes.count === 'number') setLiveProfilesCount(pRes.count);
        if (!oRes.error && typeof oRes.count === 'number') setLiveOrdersCount(oRes.count);
        if (!pdRes.error && typeof pdRes.count === 'number') setLivePendingDriversCount(pdRes.count);
        if (!pvRes.error && typeof pvRes.count === 'number') setLivePendingVerifyCount(pvRes.count);
        if (!adRes.error && typeof adRes.count === 'number') setLiveApprovedDriversCount(adRes.count);
        if (!susRes.error && typeof susRes.count === 'number') setLiveSuspendedCount(susRes.count);
        if (!driverRowsRes.error && Array.isArray(driverRowsRes.data)) {
          setAdminDriverProfiles(driverRowsRes.data);
        }
      } catch {
        // ignore transient count error
      }
    };
    void syncCountsAndDrivers();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void syncCountsAndDrivers();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [profile?.role, tab]);

  // Muat seluruh percakapan order & laporan khusus Admin (dilindungi RLS)
  useEffect(() => {
    if (profile?.role !== 'admin') return undefined;
    let mounted = true;
    fetchAllOrderMessages(500).then((rows) => {
      if (mounted) setAllMessages(rows);
    });
    fetchOrderReports().then((rows) => {
      if (mounted) setReports(rows);
    });

    if (!supabase) return () => { mounted = false; };
    const ch = supabase
      .channel('admin-all-order-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages' },
        (payload) => {
          if (!payload.new?.id) return;
          setAllMessages((prev) =>
            prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]
          );
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, [profile?.role]);

  useEffect(() => {
    if (profile?.role !== 'admin' || tab !== 'users' || !supabase) return undefined;
    let active = true;
    setAdminUsersLoading(true);
    setAdminUsersErr('');
    const timer = setTimeout(() => {
      searchAdminProfiles({ query: userQuery, filter: userFilter, limit: 80 })
        .then((rows) => {
          if (active) setAdminUsersList(rows);
        })
        .catch((err) => {
          if (active) setAdminUsersErr(err?.message || 'Gagal memuat daftar pengguna.');
        })
        .finally(() => {
          if (active) setAdminUsersLoading(false);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [profile?.role, tab, userQuery, userFilter]);

  const loadReminderPreview = async (nextDays = remDays, nextChannel = remChannel, nextCooldown = remCooldownDays) => {
    if (profile?.role !== 'admin') return;
    setRemPreviewLoading(true);
    try {
      const data = await callInactiveReminder({
        action: 'preview',
        channel: nextChannel,
        days: nextDays,
        cooldownDays: nextCooldown
      });
      setRemPreview(data);
    } catch (err) {
      onToast?.(err?.message || 'Gagal memuat preview reminder.', 'warning');
    } finally {
      setRemPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.role !== 'admin' || tab !== 'users') return;
    void loadReminderPreview(remDays, remChannel, remCooldownDays);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.role, tab, remDays, remChannel, remCooldownDays]);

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

  if (profile?.role !== 'admin') return null;

  const messagesByOrder = {};
  for (const m of allMessages) {
    if (!m?.order_id) continue;
    if (!messagesByOrder[m.order_id]) messagesByOrder[m.order_id] = [];
    messagesByOrder[m.order_id].push(m);
  }
  const chatOrderCount = orders.filter((o) => (messagesByOrder[o.id]?.length || 0) > 0).length;

  const qOrder = orderQuery.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    const matchStatus =
      orderFilter === 'all'
        ? true
        : orderFilter === 'active'
          ? ['accepted', 'heading', 'in_progress'].includes(o.status)
          : o.status === orderFilter;
    if (!matchStatus) return false;
    if (!qOrder) return true;
    return [o.id, o.customer_name, o.driver_name, o.pickup_detail, o.dropoff_detail, o.service_type]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(qOrder));
  });

  const filteredReports = reports.filter((r) =>
    reportFilter === 'all' ? true : r.status === reportFilter
  );

  const pendingMenfessCount = menfessList.filter((m) => m.status === 'pending').length;
  const filteredMenfess = menfessList
    .filter((m) => (menfessFilter === 'all' ? true : m.status === menfessFilter))
    .slice()
    .sort((a, b) => {
      const rank = (s) => (s === 'pending' ? 0 : s === 'approved' ? 1 : 2);
      return rank(a.status) - rank(b.status);
    });

  const qChat = chatQuery.trim().toLowerCase();
  const chatOrderList = orders.filter((o) => {
    const msgs = messagesByOrder[o.id] || [];
    if (chatFilter === 'with_chat' && msgs.length === 0) return false;
    if (!qChat) return true;
    const hitOrder = [o.id, o.customer_name, o.driver_name, o.pickup_detail, o.dropoff_detail]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(qChat));
    if (hitOrder) return true;
    return msgs.some((m) => String(m.body || '').toLowerCase().includes(qChat));
  });
  const completedOrderGmv = orders
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + (Number(o.total_price) || 0), 0);
  const activeOrdersCount = orders.filter((o) => ['accepted', 'heading', 'in_progress'].includes(o.status)).length;
  const activeChatOrder =
    orders.find((o) => o.id === selectedChatOrderId) ||
    chatOrderList[0] ||
    null;
  const activeChatMessages = activeChatOrder ? (messagesByOrder[activeChatOrder.id] || []) : [];
  const activeCustomerProfile = activeChatOrder?.customer_id
    ? profiles.find((p) => p.id === activeChatOrder.customer_id)
    : null;
  const activeDriverProfile = activeChatOrder?.driver_id
    ? profiles.find((p) => p.id === activeChatOrder.driver_id)
    : null;

  // Gabungkan daftar driver/review lengkap dari DB dengan state terbaru di memori (tanpa hilang di limit 300)
  const mergedProfilesMap = new Map();
  for (const p of adminDriverProfiles) {
    if (p?.id) mergedProfilesMap.set(p.id, p);
  }
  for (const p of profiles) {
    if (p?.id) mergedProfilesMap.set(p.id, p);
  }
  const mergedProfiles = Array.from(mergedProfilesMap.values());

  const pendingDrivers = mergedProfiles.filter((p) => p.driver_status === 'pending');
  const pendingVerify = mergedProfiles.filter((p) => p.admin_verify_status === 'pending');
  const approvedDrivers = mergedProfiles
    .filter((p) => p.driver_status === 'approved' && p.role !== 'admin')
    .sort((a, b) => Number(Boolean(b.is_admin_recommended)) - Number(Boolean(a.is_admin_recommended)));
  const suspendedDriversCount = approvedDrivers.filter((d) => isProfileSuspended(d)).length;
  const totalPending = pendingDrivers.length + pendingVerify.length;
  const realReviewCount =
    livePendingDriversCount !== null && livePendingVerifyCount !== null
      ? livePendingDriversCount + livePendingVerifyCount
      : totalPending;
  const realDriverCount = liveApprovedDriversCount !== null ? liveApprovedDriversCount : approvedDrivers.length;
  const realOrderCount =
    liveOrdersCount !== null ? liveOrdersCount : Number(totalOrdersCount || 0) || orders.length;
  const realUserCount =
    liveProfilesCount !== null ? liveProfilesCount : Number(totalProfilesCount || 0) || profiles.length;
  const openOrders = orders.filter((o) => o.status === 'open').length;

  const qDriver = driverQuery.trim().toLowerCase();
  const matchDriver = (d) => {
    if (!qDriver) return true;
    return [d.full_name, d.email, d.phone, d.vehicle_info]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(qDriver));
  };
  const filteredPendingVerify = pendingVerify.filter(matchDriver);
  const filteredPendingDrivers = pendingDrivers.filter(matchDriver);
  const filteredApprovedDrivers = approvedDrivers
    .filter(matchDriver)
    .filter((d) => (driverFilter === 'suspended' ? isProfileSuspended(d) : true));

  const zoneAreas = ['all', ...new Set(zones.map((z) => z.area_group).filter(Boolean))];
  const filteredZones = zones.filter((z) => (zoneAreaFilter === 'all' ? true : z.area_group === zoneAreaFilter));

  const handleSaveZoneField = async (zoneId, patch) => {
    try {
      await onUpdateZone(zoneId, patch);
      setSavedZoneId(zoneId);
      setTimeout(() => setSavedZoneId((cur) => (cur === zoneId ? '' : cur)), 1600);
    } catch {
      // handled upstream
    }
  };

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

  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  const tabs = [
    { id: 'drivers', label: 'Driver', icon: Bike, badge: totalPending },
    { id: 'users', label: 'Pengguna', icon: Users, badge: liveSuspendedCount },
    { id: 'zones', label: 'Tarif', icon: MapPin },
    { id: 'orders', label: 'Order', icon: ClipboardList, badge: openOrders },
    { id: 'chats', label: 'Chat', icon: MessageCircle, badge: chatOrderCount },
    { id: 'reports', label: 'Laporan', icon: Flag, badge: openReportsCount },
    { id: 'info', label: 'Event', icon: CalendarDays },
    { id: 'updates', label: 'Update', icon: ScrollText },
    { id: 'menfess', label: 'Menfess', icon: MessageSquareHeart, badge: pendingMenfessCount },
    { id: 'loading', label: 'Loading', icon: Sparkles },
    { id: 'security', label: 'Keamanan', icon: Lock }
  ];

  return (
    <div className="anim-dialog min-w-0 max-w-full space-y-4 overflow-x-clip pb-8">
      {/* Compact Admin Header & KPI Strip (minimizes vertical scrolling) */}
      <section className="surface-card relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 sm:px-5 sm:py-4">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#022638_0%,#0a3566_65%,#f7ca14_100%)]" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14] shadow-xs">
              <Shield className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold tracking-[-0.02em] text-[#022638] sm:text-lg">
                  Panel Admin
                </h1>
                <span className="max-w-full truncate rounded-full border border-[#0a3566]/10 bg-[#eef3f8] px-2 py-0.5 text-[10px] font-bold text-[#0a3566]">
                  {profile?.email || 'Admin'}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                  <span className="num">{Math.max(1, onlineCount)} online</span>
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-500">
                Verifikasi driver, tarif acuan, order aktif, chat, laporan &amp; bot Saluran WA.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 lg:shrink-0">
            {[
              {
                label: 'Review',
                value: realReviewCount,
                onClick: () => { setTab('drivers'); setDriverFilter('pending'); },
                accent: realReviewCount > 0 ? 'text-[#9a7200] bg-[#fffdf2] border-[#f7ca14]/70 hover:bg-[#fff6cf]' : 'text-[#022638] bg-[#f8fafc] border-slate-200/80 hover:bg-slate-100'
              },
              {
                label: 'Driver',
                value: realDriverCount,
                onClick: () => { setTab('drivers'); setDriverFilter('approved'); },
                accent: 'text-[#0a3566] bg-[#f8fafc] border-slate-200/80 hover:bg-[#eef3f8]'
              },
              {
                label: 'Order',
                value: realOrderCount,
                onClick: () => { setTab('orders'); setOrderFilter('all'); },
                accent: 'text-[#022638] bg-[#f8fafc] border-slate-200/80 hover:bg-slate-100'
              },
              {
                label: 'User',
                value: realUserCount,
                onClick: () => { setTab('users'); setUserFilter('all'); },
                accent: 'text-emerald-800 bg-[#f8fafc] border-slate-200/80 hover:bg-emerald-50'
              }
            ].map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={stat.onClick}
                className={`anim-press rounded-xl border px-2 py-2 text-center transition-colors lg:min-w-[76px] lg:px-2.5 ${stat.accent}`}
              >
                <div className="num text-base font-extrabold leading-tight sm:text-lg">{stat.value}</div>
                <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">{stat.label}</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Sticky Compact Pill Tabs with subtle scroll cue */}
      <div className="sticky top-14 z-10 lg:top-16">
        <div className="surface-card flex gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-white/95 p-1 backdrop-blur-md [scrollbar-width:none]" role="tablist" aria-label="Menu panel admin">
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
                className={`anim-press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-extrabold transition-colors sm:px-3 ${
                  active
                    ? 'bg-[#0a3566] text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-[#f1f5f9] hover:text-[#0a3566]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#f7ca14]' : 'text-[#0a3566]'}`} />
                <span>{t.label}</span>
                {t.badge > 0 && (
                  <span className={`num rounded-full px-1.5 py-0.5 text-[9px] font-extrabold leading-none ${active ? 'bg-[#f7ca14] text-[#022638]' : 'bg-[#eef3f8] text-[#0a3566]'}`}>
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div key={tab} className="anim-panel min-w-0">
      {/* DRIVERS TAB (compact toolbar + zero excessive scrolling) */}
      {tab === 'drivers' && (
        <div className="space-y-4">
          {/* Compact Search & Filter Bar */}
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                value={driverQuery}
                onChange={(e) => setDriverQuery(e.target.value)}
                placeholder="Cari nama, email, WA, atau kendaraan..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] pl-8 pr-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
              />
            </label>
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {[
                { id: 'all', label: `Semua (${totalPending + approvedDrivers.length})` },
                { id: 'pending', label: `Review (${totalPending})` },
                { id: 'approved', label: `Aktif (${approvedDrivers.length})` },
                ...(suspendedDriversCount > 0 ? [{ id: 'suspended', label: `Suspend (${suspendedDriversCount})` }] : [])
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDriverFilter(f.id)}
                  className={`anim-press h-8 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold ${
                    driverFilter === f.id
                      ? 'bg-[#0a3566] text-[#f7ca14]'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {(driverFilter === 'all' || driverFilter === 'pending') && filteredPendingVerify.length > 0 && (
            <section className="space-y-2.5">
              {/* Compact Attention Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f7ca14] bg-[linear-gradient(135deg,#fffdf2_0%,#fff6cf_100%)] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 shrink-0 text-[#0a3566]" />
                  <h2 className="text-xs font-extrabold text-[#022638] sm:text-sm">
                    {filteredPendingVerify.length} Pengajuan Badge Rekomendasi Admin
                  </h2>
                </div>
                <span className="rounded-full bg-[#0a3566] px-2.5 py-0.5 text-[10px] font-extrabold text-[#f7ca14]">
                  Perlu review
                </span>
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                {filteredPendingVerify.map((d) => {
                  const hasQris = isValidQrisPayload(d.qris_payload);
                  const hasPhone = Boolean((d.phone || '').trim());
                  const hasVehicle = Boolean((d.vehicle_info || '').trim());
                  const doneCount = orders.filter((o) => o.driver_id === d.id && o.status === 'completed').length;
                  const isRejecting = rejectingId === d.id;

                  return (
                    <article
                      key={d.id}
                      className="flex min-w-0 flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-[#f7ca14] bg-white p-4 shadow-sm sm:p-5"
                    >
                      {/* Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#f7ca14]/60 bg-[#0a3566] text-base font-extrabold text-[#f7ca14]">
                            {d.avatar_url ? (
                              <img
                                src={d.avatar_url}
                                alt={d.full_name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              (d.full_name || 'D').charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <h3 className="break-words text-base font-extrabold leading-snug text-[#022638]">
                              {formatDisplayName(d.full_name)}
                            </h3>
                            <p className="break-all text-xs text-slate-500">{d.email}</p>
                            {d.admin_verify_requested_at && (
                              <p className="text-[11px] font-semibold text-[#9a7200]">
                                Diajukan {fmtDateRelative(d.admin_verify_requested_at)}
                              </p>
                            )}
                          </div>
                        </div>

                        {d.admin_verify_doc_url && (
                          <button
                            type="button"
                            onClick={() => handleOpenKtm(d)}
                            className="anim-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#0a3566]/20 bg-[#f4f7fb] px-3 text-xs font-extrabold text-[#0a3566] hover:bg-[#e9eff6]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>Lihat KTM</span>
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Badges on dedicated un-clipped row */}
                      {(Boolean(d.is_unnes_verified) || Boolean(d.is_admin_recommended)) && (
                        <div className="flex flex-wrap items-center gap-2">
                          <VerificationBadges profile={d} />
                        </div>
                      )}

                      {/* Structured Info Grid */}
                      <div className="grid gap-3 rounded-2xl border border-slate-100 bg-[#f8fafc] p-3.5 text-xs sm:grid-cols-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">WhatsApp</span>
                            <span className="block break-all font-bold text-[#022638]">{d.phone || 'Belum diisi'}</span>
                          </div>
                          {hasPhone && (
                            <a
                              href={buildWaUrl(d.phone, `Halo ${formatDisplayName(d.full_name)}, saya Admin Nesstip terkait pengajuan badge Rekomendasi Admin.`)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-[10px] font-bold text-white"
                            >
                              <WhatsAppIcon className="h-3 w-3" /> WA
                            </a>
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Kendaraan</span>
                          <span className="block break-words font-bold text-[#022638]">{d.vehicle_info || 'Belum diisi'}</span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Reputasi</span>
                          <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 font-bold text-[#755800]">
                            <Star className="h-3.5 w-3.5 shrink-0 fill-[#f7ca14] text-[#d4a400]" />
                            <span className="num">{Number(d.rating_avg || 5).toFixed(1)}</span>
                            <span className="text-slate-500">({Number(d.rating_count || 0)}) · {doneCount} selesai</span>
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">QRIS Driver</span>
                          <span className={`inline-flex flex-wrap items-center gap-1 font-bold ${hasQris ? 'text-emerald-700' : 'text-rose-600'}`}>
                            <QrCode className="h-3.5 w-3.5 shrink-0" />
                            <span>{hasQris ? 'QRIS siap dipakai' : 'Belum upload QRIS'}</span>
                          </span>
                        </div>
                      </div>

                      {/* Uniform 4-item Verification Checklist */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] font-bold sm:grid-cols-4">
                        {[
                          { ok: hasPhone, label: 'WA aktif' },
                          { ok: hasVehicle, label: 'Kendaraan' },
                          { ok: Boolean(d.admin_verify_doc_url), label: 'Foto KTM' },
                          { ok: hasQris, label: 'QRIS' }
                        ].map((chk) => (
                          <span
                            key={chk.label}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-center ${
                              chk.ok
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-rose-200 bg-rose-50 text-rose-600'
                            }`}
                          >
                            {chk.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <X className="h-3.5 w-3.5 shrink-0" />}
                            <span className="whitespace-nowrap">{chk.label}</span>
                          </span>
                        ))}
                      </div>

                      {d.admin_verify_note && (
                        <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-xs text-slate-700">
                          <strong className="text-[#755800]">Catatan pengaju:</strong> {d.admin_verify_note}
                        </p>
                      )}

                      {/* Optional Reject Reason Drawer */}
                      {isRejecting && (
                        <div className="anim-fade space-y-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-3">
                          <span className="block text-[11px] font-extrabold text-rose-800">
                            Pilih / tulis alasan penolakan (tampil ke driver):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              'Foto KTM buram / terpotong',
                              'No. WA belum aktif',
                              'Info kendaraan belum lengkap',
                              'QRIS belum valid'
                            ].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setRejectReason(preset)}
                                className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <input
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Alasan singkat..."
                            className="h-9 w-full rounded-xl border border-rose-200 bg-white px-3 text-xs outline-none focus:border-rose-400"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateProfile(d.id, {
                                  admin_verify_status: 'rejected',
                                  is_admin_recommended: false,
                                  admin_verify_note: rejectReason.trim() || 'Pengajuan belum memenuhi kriteria.'
                                });
                                setRejectingId('');
                                setRejectReason('');
                                onToast?.(`Pengajuan ${formatDisplayName(d.full_name)} ditolak.`, 'info');
                              }}
                              className="anim-press h-9 flex-1 rounded-xl bg-rose-600 text-xs font-extrabold text-white"
                            >
                              Konfirmasi tolak
                            </button>
                            <button
                              type="button"
                              onClick={() => { setRejectingId(''); setRejectReason(''); }}
                              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Primary Action Bar */}
                      {!isRejecting && (
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateProfile(d.id, {
                                admin_verify_status: 'approved',
                                is_admin_recommended: true
                              });
                              onToast?.(`Badge Rekomendasi Admin diberikan ke ${formatDisplayName(d.full_name)}!`, 'success');
                            }}
                            className="anim-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                          >
                            <Check className="h-4 w-4" /> Setujui &amp; Beri Badge
                          </button>
                          <button
                            type="button"
                            onClick={() => { setRejectingId(d.id); setRejectReason(''); }}
                            className="anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            <X className="h-4 w-4" /> Tolak
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {(driverFilter === 'all' || driverFilter === 'pending') && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                  Menunggu persetujuan ({filteredPendingDrivers.length})
                </h2>
              </div>
              {filteredPendingDrivers.length === 0 ? (
                driverFilter === 'pending' && filteredPendingVerify.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                    Tidak ada pengajuan atau pendaftaran driver baru saat ini.
                  </p>
                ) : null
              ) : (
                <div className="grid gap-2.5 lg:grid-cols-2">
                  {filteredPendingDrivers.map((d) => (
                    <div key={d.id} className="flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border border-[#f7ca14]/70 bg-white p-3.5">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-sm font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</div>
                        <div className="truncate text-[11px] text-slate-500">{d.phone || d.email}</div>
                        <div className="truncate text-[11px] font-semibold text-[#333333]">{d.vehicle_info || 'Kendaraan kosong'}</div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateProfile(d.id, { driver_status: 'approved', role: 'driver' })}
                          className="anim-press inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[#0a3566] px-2.5 text-[11px] font-extrabold text-[#f7ca14]"
                        >
                          <Check className="h-3.5 w-3.5" /> Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected' })}
                          className="anim-press inline-flex h-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(driverFilter === 'all' || driverFilter === 'approved' || driverFilter === 'suspended') && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Driver aktif ({filteredApprovedDrivers.length})
              </h2>
              {filteredApprovedDrivers.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                  Tidak ada driver yang cocok dengan filter ini.
                </p>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="divide-y divide-slate-100">
                    {filteredApprovedDrivers.map((d) => {
                      const badges = getDriverBadges(d);
                      const doneCount = orders.filter((o) => o.driver_id === d.id && o.status === 'completed').length;
                      const suspended = isProfileSuspended(d);
                      return (
                        <div
                          key={d.id}
                          className={`flex flex-col justify-between gap-2.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:px-4 ${
                            badges.isAdminRecommended ? 'bg-[#fffdf4]' : ''
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                              {d.avatar_url ? (
                                <img src={d.avatar_url} alt={d.full_name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                              ) : (
                                (d.full_name || 'D').charAt(0).toUpperCase()
                              )}
                              <span
                                className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                                  suspended ? 'bg-rose-500' : d.is_online ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</span>
                                <VerificationBadges profile={d} completedCount={doneCount} compact />
                                {suspended && (
                                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-extrabold text-rose-700">
                                    Suspend s/d {new Date(d.suspended_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                <span className="truncate">{d.vehicle_info || d.email}</span>
                                <span className="num font-bold text-[#755800]">
                                  ★ {Number(d.rating_avg || 5).toFixed(1)} · {doneCount} selesai
                                </span>
                                {d.phone && <span className="num hidden sm:inline">{d.phone}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                            {d.phone && (
                              <a
                                href={buildWaUrl(d.phone, `Halo ${formatDisplayName(d.full_name)}, ini Admin Nesstip.`)}
                                target="_blank"
                                rel="noreferrer"
                                title="Chat WA"
                                aria-label={`Chat WA ${formatDisplayName(d.full_name)}`}
                                className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700"
                              >
                                <WhatsAppIcon className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => onUpdateProfile(d.id, { is_admin_recommended: !badges.isAdminRecommended })}
                              title={badges.isAdminRecommended ? 'Cabut Rekomendasi Admin' : 'Beri Rekomendasi Admin'}
                              className={`anim-press inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold ${
                                badges.isAdminRecommended
                                  ? 'border border-[#d4a400]/50 bg-[#fff6cf] text-[#755800]'
                                  : 'bg-[#f7ca14] text-[#022638] hover:bg-[#f8ce31]'
                              }`}
                            >
                              <Award className="h-3.5 w-3.5" />
                              <span>{badges.isAdminRecommended ? 'Cabut' : 'Rekomendasi'}</span>
                            </button>
                            {suspended ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onUpdateProfile(d.id, { suspended_until: null, suspend_reason: '' });
                                  setLiveSuspendedCount((c) => Math.max(0, c - 1));
                                  setAdminUsersList((prev) => prev.map((x) => (x.id === d.id ? { ...x, suspended_until: null, suspend_reason: '' } : x)));
                                  onToast?.(`Suspend ${formatDisplayName(d.full_name)} dicabut.`, 'success');
                                }}
                                className="anim-press h-8 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-700"
                              >
                                Unban
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(d);
                                  setSuspendHours(24);
                                  setSuspendReason('');
                                }}
                                className="anim-press h-8 rounded-lg border border-amber-300 bg-[#fff9db] px-2.5 text-[11px] font-bold text-[#755800]"
                              >
                                Suspend
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onUpdateProfile(d.id, { driver_status: 'rejected', role: 'customer', is_admin_recommended: false })}
                              title="Nonaktifkan mode driver"
                              className="anim-press h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] font-bold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                            >
                              Off
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* USERS TAB — Direct Suspend/Ban/Unban + Safe Re-engagement Reminder */}
      {tab === 'users' && (
        <div className="space-y-4">
          {/* Collapsible Safe Re-engagement Reminder Card (Email Resend → Brevo + Anti-Ban DM WA) */}
          <section className="overflow-hidden rounded-2xl border border-[#0a3566]/20 bg-white shadow-xs">
            <button
              type="button"
              onClick={() => setRemOpen((v) => !v)}
              className="flex w-full flex-wrap items-center justify-between gap-2 bg-[#f4f7fb] px-4 py-3 text-left transition-colors hover:bg-[#eaf0f7]"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
                  {remChannel === 'wa' ? <WhatsAppIcon className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold text-[#022638] sm:text-sm">
                    Reminder Pengguna Belum Order ({remDays}+ hari)
                  </h3>
                  <p className="truncate text-[11px] text-slate-600">
                    {remPreview?.stats
                      ? `Siap kirim: ${remPreview.stats.eligibleEmail} Email · ${remPreview.stats.eligibleWa} WA`
                      : 'Kirim bertahap anti-spam via Resend → Brevo atau DM WA.'}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0a3566]">
                <span>{remOpen ? 'Tutup' : 'Atur & Kirim'}</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${remOpen ? 'rotate-180' : ''}`} />
              </span>
            </button>

            {remOpen && (
            <div className="anim-fade space-y-3.5 border-t border-slate-100 p-4 text-xs">
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={remPreviewLoading}
                  onClick={() => void loadReminderPreview(remDays, remChannel, remCooldownDays)}
                  className="h-7 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-[#0a3566] hover:bg-slate-50 disabled:opacity-50"
                >
                  {remPreviewLoading ? 'Menghitung...' : 'Hitung ulang'}
                </button>
              </div>
              {/* Channel toggle + live counts */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setRemChannel('email');
                    setRemBatchLimit(50);
                    setRemCooldownDays(7);
                    setRemResult(null);
                  }}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    remChannel === 'email'
                      ? 'border-[#0a3566] bg-[#0a3566] text-white'
                      : 'border-slate-200 bg-slate-50 text-[#022638] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Mail className={`h-4 w-4 ${remChannel === 'email' ? 'text-[#f7ca14]' : 'text-[#0a3566]'}`} />
                    <div>
                      <div className="font-extrabold">Email (Resend → Brevo)</div>
                      <div className={`text-[10px] ${remChannel === 'email' ? 'text-blue-100' : 'text-slate-500'}`}>
                        Auto-fallback Brevo bila kuota habis
                      </div>
                    </div>
                  </div>
                  <span className={`num rounded-full px-2 py-0.5 text-[11px] font-extrabold ${remChannel === 'email' ? 'bg-[#f7ca14] text-[#022638]' : 'bg-white text-[#0a3566]'}`}>
                    {remPreview?.stats ? remPreview.stats.eligibleEmail : '—'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRemChannel('wa');
                    setRemBatchLimit(15);
                    setRemCooldownDays(14);
                    setRemResult(null);
                  }}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    remChannel === 'wa'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-[#022638] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <WhatsAppIcon className={`h-4 w-4 ${remChannel === 'wa' ? 'text-white' : 'text-emerald-600'}`} />
                    <div>
                      <div className="font-extrabold">DM WA (Anti-Blokir)</div>
                      <div className={`text-[10px] ${remChannel === 'wa' ? 'text-emerald-100' : 'text-slate-500'}`}>
                        5 variasi pesan + jeda acak · maks 25/batch
                      </div>
                    </div>
                  </div>
                  <span className={`num rounded-full px-2 py-0.5 text-[11px] font-extrabold ${remChannel === 'wa' ? 'bg-white text-emerald-700' : 'bg-white text-emerald-700'}`}>
                    {remPreview?.stats ? remPreview.stats.eligibleWa : '—'}
                  </span>
                </button>
              </div>

              {remPreview && !remPreview.hasTrackingColumns && (
                <div className="rounded-xl border border-amber-300 bg-[#fffdf2] px-3 py-2 text-[11px] font-semibold text-[#755800]">
                  Jalankan <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[#022638]">supabase/migrate_v31_reengagement_reminders.sql</code> di Supabase SQL Editor dulu agar pengiriman tidak dobel.
                </div>
              )}

              {/* Controls */}
              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">Belum order selama</span>
                  <select
                    value={remDays}
                    onChange={(e) => setRemDays(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                  >
                    <option value={3}>≥ 3 hari</option>
                    <option value={7}>≥ 7 hari</option>
                    <option value={14}>≥ 14 hari</option>
                    <option value={30}>≥ 30 hari</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">Ukuran batch sekali klik</span>
                  <select
                    value={remBatchLimit}
                    onChange={(e) => setRemBatchLimit(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                  >
                    {remChannel === 'email' ? (
                      <>
                        <option value={25}>25 email</option>
                        <option value={50}>50 email (disarankan)</option>
                        <option value={100}>100 email (maks/hari gratis)</option>
                      </>
                    ) : (
                      <>
                        <option value={5}>5 DM (uji coba)</option>
                        <option value={10}>10 DM (sangat aman)</option>
                        <option value={15}>15 DM (disarankan)</option>
                        <option value={20}>20 DM</option>
                        <option value={25}>25 DM (batas aman)</option>
                      </>
                    )}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">Jeda anti-dobel kirim (giliran adil)</span>
                  <select
                    value={remCooldownDays}
                    onChange={(e) => setRemCooldownDays(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                  >
                    <option value={3}>3 hari (rotasi cepat merata)</option>
                    <option value={7}>7 hari (disarankan email)</option>
                    <option value={14}>14 hari (disarankan WA)</option>
                    <option value={30}>30 hari</option>
                  </select>
                </label>
              </div>

              <p className="rounded-xl border border-[#0a3566]/10 bg-[#f4f7fb] px-3 py-2 text-[11px] leading-relaxed text-[#0a3566]">
                <strong>Rotasi adil aktif:</strong> batch otomatis memprioritaskan akun yang <strong>belum pernah</strong> atau paling lama belum dikirimi. Akun yang sudah dinotif dalam {remCooldownDays} hari terakhir &amp; yang membalas <strong>STOP</strong> otomatis dilewati.
              </p>

              <label className="block space-y-1">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Catatan / promo tambahan (opsional)</span>
                <input
                  value={remCustomNote}
                  onChange={(e) => setRemCustomNote(e.target.value.slice(0, 220))}
                  placeholder="Contoh: Sore ini ada banyak driver online sekitar FEB & Sekaran, yuk gas!"
                  className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
                />
              </label>

              {remPreview?.stats && (
                <div className="num flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">
                  <span>Total: <strong className="text-[#022638]">{remPreview.stats.totalProfiles}</strong></span>
                  <span>·</span>
                  <span>Aktif {remDays} hr: <strong className="text-emerald-700">{remPreview.stats.activeRecentCount}</strong></span>
                  <span>·</span>
                  <span>Belum pernah: <strong className="text-[#0a3566]">{remChannel === 'wa' ? remPreview.stats.neverSentWa : remPreview.stats.neverSentEmail}</strong></span>
                  <span>·</span>
                  <span>Opt-out (STOP): <strong className="text-rose-700">{remPreview.stats.optedOutCount || 0}</strong></span>
                  {remChannel === 'wa' && (
                    <>
                      <span>·</span>
                      <span>Provider: <strong className="text-[#022638]">{remPreview.waProviders?.length ? remPreview.waProviders.join(' → ') : 'belum aktif'}</strong></span>
                    </>
                  )}
                  {remChannel === 'email' && (
                    <>
                      <span>·</span>
                      <span>Resend: <strong className={remPreview.resendReady ? 'text-emerald-700' : 'text-rose-600'}>{remPreview.resendReady ? 'siap' : 'belum aktif'}</strong></span>
                    </>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={remBusy || (remChannel === 'email' ? remPreview && !remPreview.resendReady : remPreview && !remPreview.waProviders?.length)}
                  onClick={async () => {
                    setRemBusy(true);
                    try {
                      const out = await callInactiveReminder({
                        action: 'test',
                        channel: remChannel,
                        days: remDays,
                        customNote: remCustomNote
                      });
                      onToast?.(
                        `Tes ${remChannel === 'wa' ? 'DM WA' : 'email'} terkirim ke ${out.target || 'Admin'}!`,
                        'success'
                      );
                    } catch (err) {
                      onToast?.(err?.message || 'Gagal kirim tes reminder.', 'error');
                    } finally {
                      setRemBusy(false);
                    }
                  }}
                  className="anim-press h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0a3566] hover:bg-slate-50 disabled:opacity-50"
                >
                  {remBusy ? 'Mengirim...' : 'Tes ke Admin'}
                </button>

                <button
                  type="button"
                  disabled={
                    remBusy ||
                    !remPreview?.hasTrackingColumns ||
                    (remChannel === 'email'
                      ? !remPreview?.resendReady || !remPreview?.stats?.eligibleEmail
                      : !remPreview?.waProviders?.length || !remPreview?.stats?.eligibleWa)
                  }
                  onClick={() => setRemConfirmOpen(true)}
                  className={`anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-50 ${
                    remChannel === 'wa'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
                  }`}
                >
                  {remChannel === 'wa' ? <WhatsAppIcon className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
                  <span>
                    Kirim batch ({Math.min(
                      remBatchLimit,
                      remChannel === 'wa'
                        ? remPreview?.stats?.eligibleWa || 0
                        : remPreview?.stats?.eligibleEmail || 0
                    )} orang)
                  </span>
                </button>
              </div>

              {remResult && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                  Selesai ({remResult.channel === 'wa' ? 'DM WA' : 'Email Resend → Brevo'}):{' '}
                  <strong>{remResult.sent} terkirim</strong>
                  {remResult.failed > 0 ? ` · ${remResult.failed} gagal` : ''}
                  {remResult.stoppedEarly ? ' (berhenti lebih awal karena batas waktu server)' : ''}
                  {' · '}sisa belum dikirimi: <strong>{remResult.remaining}</strong>.
                </div>
              )}
            </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0a3566]/15 bg-[#f4f7fb] px-4 py-3 text-xs text-[#022638]">
            <span className="inline-flex items-center gap-2 font-bold">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#0a3566]" />
              Moderasi langsung semua akun (customer, driver, pending) — bisa suspend/banned tanpa menunggu laporan masuk.
            </span>
            <span className="num rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-rose-700">
              {liveSuspendedCount} sedang disuspend/ban
            </span>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Cari nama, email, no. WA, atau kendaraan (langsung ke database)..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] pl-8 pr-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
              />
            </label>
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'never_reminded', label: 'Belum dinotif' },
                { id: 'opt_out', label: 'STOP/Opt-out' },
                { id: 'suspended', label: `Suspend/Ban (${liveSuspendedCount})` },
                { id: 'customer', label: 'Customer' },
                { id: 'driver', label: 'Driver' },
                { id: 'admin', label: 'Admin' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`anim-press h-8 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold ${
                    userFilter === f.id
                      ? f.id === 'suspended'
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#0a3566] text-[#f7ca14]'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {adminUsersErr && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {adminUsersErr}
            </p>
          )}

          {adminUsersLoading ? (
            <div className="grid gap-2.5 lg:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl border border-slate-200 bg-white" />
              ))}
            </div>
          ) : adminUsersList.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              {userFilter === 'suspended'
                ? 'Tidak ada akun yang sedang disuspend atau dibanned.'
                : 'Tidak ada akun yang cocok dengan pencarian.'}
            </p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="divide-y divide-slate-100">
                {adminUsersList.map((u) => {
                  const suspended = isProfileSuspended(u);
                  const isBanned =
                    suspended && u.suspended_until && new Date(u.suspended_until).getFullYear() >= 2090;
                  const isSelfOrAdmin = u.role === 'admin' || u.id === profile?.id;
                  return (
                    <div
                      key={u.id}
                      className={`flex flex-col justify-between gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:px-4 ${
                        suspended ? 'bg-rose-50/40' : ''
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xs font-extrabold ${suspended ? 'bg-rose-600 text-white' : 'bg-[#0a3566] text-[#f7ca14]'}`}>
                          {u.avatar_url ? (
                            <img src={u.avatar_url} alt={u.full_name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                          ) : (
                            (u.full_name || u.email || 'U').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-extrabold text-[#022638]">
                              {formatDisplayName(u.full_name || u.email || 'Pengguna')}
                            </span>
                            {u.role === 'admin' ? (
                              <span className="rounded-full bg-[#0a3566] px-2 py-0.5 text-[9px] font-extrabold text-[#f7ca14]">Admin</span>
                            ) : u.driver_status === 'approved' ? (
                              <span className="rounded-full bg-[#e9eff6] px-2 py-0.5 text-[9px] font-extrabold text-[#0a3566]">Driver</span>
                            ) : u.driver_status === 'pending' ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-extrabold text-amber-800">Calon driver</span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">Customer</span>
                            )}
                            {suspended && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-extrabold text-rose-700">
                                <Ban className="h-2.5 w-2.5" />
                                {isBanned
                                  ? 'Banned permanen'
                                  : `Suspend s/d ${new Date(u.suspended_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                              </span>
                            )}
                            {u.reminder_opt_out ? (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[9px] font-extrabold text-slate-700">
                                STOP reminder
                              </span>
                            ) : (u.reminder_email_sent_at || u.reminder_wa_sent_at) ? (
                              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-bold text-sky-700">
                                Pernah dinotif {fmtDateRelative(u.reminder_wa_sent_at || u.reminder_email_sent_at)}
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                                Belum dinotif
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                            <span className="truncate">{u.email}</span>
                            {u.phone && <span className="num font-semibold text-slate-600">· {u.phone}</span>}
                            {u.created_at && <span className="hidden sm:inline">· Daftar {fmtDateRelative(u.created_at)}</span>}
                          </div>
                          {suspended && u.suspend_reason && (
                            <p className="truncate text-[11px] font-semibold text-rose-700">
                              Alasan: {u.suspend_reason}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                        {!isSelfOrAdmin && (
                          <button
                            type="button"
                            onClick={async () => {
                              const nextOpt = !u.reminder_opt_out;
                              await onUpdateProfile(u.id, { reminder_opt_out: nextOpt });
                              setAdminUsersList((prev) =>
                                prev.map((x) => (x.id === u.id ? { ...x, reminder_opt_out: nextOpt } : x))
                              );
                              void loadReminderPreview(remDays, remChannel, remCooldownDays);
                              onToast?.(
                                nextOpt
                                  ? `Reminder ${formatDisplayName(u.full_name)} dinonaktifkan (STOP).`
                                  : `Reminder ${formatDisplayName(u.full_name)} diaktifkan kembali.`,
                                'info'
                              );
                            }}
                            title={u.reminder_opt_out ? 'Aktifkan reminder' : 'Tandai STOP reminder'}
                            className={`anim-press h-8 rounded-lg border px-2 text-[10px] font-bold ${
                              u.reminder_opt_out
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-white text-slate-500 hover:text-rose-700'
                            }`}
                          >
                            {u.reminder_opt_out ? 'On Notif' : 'STOP'}
                          </button>
                        )}
                        {u.phone && (
                          <a
                            href={buildWaUrl(u.phone, `Halo ${formatDisplayName(u.full_name)}, ini Admin Nesstip.`)}
                            target="_blank"
                            rel="noreferrer"
                            title="Chat WA"
                            aria-label={`Chat WA ${formatDisplayName(u.full_name)}`}
                            className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700"
                          >
                            <WhatsAppIcon className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {!isSelfOrAdmin && (
                          suspended ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const up = await onUpdateProfile(u.id, { suspended_until: null, suspend_reason: '' });
                                setAdminUsersList((prev) =>
                                  prev
                                    .map((x) => (x.id === u.id ? { ...x, ...(up || {}), suspended_until: null, suspend_reason: '' } : x))
                                    .filter((x) => (userFilter === 'suspended' ? isProfileSuspended(x) : true))
                                );
                                setLiveSuspendedCount((c) => Math.max(0, c - 1));
                                onToast?.(`Suspend / banned ${formatDisplayName(u.full_name)} dicabut.`, 'success');
                              }}
                              className="anim-press inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" /> Unban
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(u);
                                  setSuspendHours(24);
                                  setSuspendReason('');
                                  setSuspendReportId('');
                                  setSuspendDisableDriver(u.driver_status === 'approved');
                                }}
                                className="anim-press h-8 rounded-lg border border-amber-300 bg-[#fff9db] px-2.5 text-[11px] font-extrabold text-[#755800] hover:bg-[#fff3bf]"
                              >
                                Suspend
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(u);
                                  setSuspendHours('permanent');
                                  setSuspendReason('');
                                  setSuspendReportId('');
                                  setSuspendDisableDriver(u.driver_status === 'approved');
                                }}
                                className="anim-press h-8 rounded-lg bg-rose-600 px-2.5 text-[11px] font-extrabold text-white hover:bg-rose-700"
                              >
                                Banned
                              </button>
                            </>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {adminUsersList.length >= 80 && !userQuery.trim() && (
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-center text-[11px] text-slate-500">
                  Menampilkan 80 akun terbaru. Gunakan kolom pencarian di atas untuk mencari akun lama.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ZONES TAB (responsive: zero horizontal scroll on mobile, compact rows on desktop) */}
      {tab === 'zones' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5">
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {zoneAreas.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setZoneAreaFilter(area)}
                  className={`anim-press h-7 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold ${
                    zoneAreaFilter === area
                      ? 'bg-[#0a3566] text-[#f7ca14]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {area === 'all' ? `Semua (${zones.length})` : area}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Auto-simpan saat keluar kolom / Enter
            </span>
          </div>

          {/* Mobile Compact Cards (no horizontal table scrolling!) */}
          <div className="grid gap-2.5 md:hidden">
            {filteredZones.map((z) => (
              <div key={z.id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-snug text-[#022638]">{z.name}</div>
                    <span className="mt-0.5 inline-flex rounded-full bg-[#e9eff6] px-2 py-0.5 text-[10px] font-bold text-[#0a3566]">
                      {z.area_group}
                    </span>
                  </div>
                  {savedZoneId === z.id && (
                    <span className="anim-badge-pop inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" /> Tersimpan
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="block text-[10px] font-bold text-slate-500">Anjem (Rp)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      defaultValue={z.base_fare}
                      onInput={(e) => {
                        e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 7);
                      }}
                      onBlur={(e) => {
                        const next = Math.max(2000, Number(e.currentTarget.value) || z.base_fare);
                        e.currentTarget.value = String(next);
                        if (next !== Number(z.base_fare)) void handleSaveZoneField(z.id, { base_fare: next });
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      className="num h-9 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-2.5 text-right text-xs font-bold outline-none focus:border-[#0a3566] focus:bg-white"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="block text-[10px] font-bold text-slate-500">Jastip (Rp)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      defaultValue={z.jastip_fee}
                      onInput={(e) => {
                        e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 7);
                      }}
                      onBlur={(e) => {
                        const next = Math.max(2000, Number(e.currentTarget.value) || z.jastip_fee);
                        e.currentTarget.value = String(next);
                        if (next !== Number(z.jastip_fee)) void handleSaveZoneField(z.id, { jastip_fee: next });
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      className="num h-9 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-2.5 text-right text-xs font-bold outline-none focus:border-[#0a3566] focus:bg-white"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Compact Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#f8fafc] text-[11px] font-bold text-slate-600">
                  <th className="px-4 py-2.5">Area</th>
                  <th className="px-4 py-2.5">Wilayah</th>
                  <th className="px-4 py-2.5 text-right">Acuan Anjem (Rp)</th>
                  <th className="px-4 py-2.5 text-right">Acuan Jastip (Rp)</th>
                  <th className="w-24 px-4 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredZones.map((z) => (
                  <tr key={z.id} className="hover:bg-[#f8fafc]">
                    <td className="px-4 py-2 font-bold text-[#022638]">{z.name}</td>
                    <td className="px-4 py-2">
                      <span className="rounded-full bg-[#e9eff6] px-2 py-0.5 text-[10px] font-bold text-[#0a3566]">
                        {z.area_group}
                      </span>
                    </td>
                    <td className="px-4 py-1.5 text-right">
                      <input
                        type="text"
                        inputMode="numeric"
                        defaultValue={z.base_fare}
                        onInput={(e) => {
                          e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 7);
                        }}
                        onBlur={(e) => {
                          const next = Math.max(2000, Number(e.currentTarget.value) || z.base_fare);
                          e.currentTarget.value = String(next);
                          if (next !== Number(z.base_fare)) void handleSaveZoneField(z.id, { base_fare: next });
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        className="num h-8 w-28 rounded-lg border border-slate-300 px-2.5 text-right text-xs font-bold outline-none focus:border-[#0a3566]"
                      />
                    </td>
                    <td className="px-4 py-1.5 text-right">
                      <input
                        type="text"
                        inputMode="numeric"
                        defaultValue={z.jastip_fee}
                        onInput={(e) => {
                          e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 7);
                        }}
                        onBlur={(e) => {
                          const next = Math.max(2000, Number(e.currentTarget.value) || z.jastip_fee);
                          e.currentTarget.value = String(next);
                          if (next !== Number(z.jastip_fee)) void handleSaveZoneField(z.id, { jastip_fee: next });
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        className="num h-8 w-28 rounded-lg border border-slate-300 px-2.5 text-right text-xs font-bold outline-none focus:border-[#0a3566]"
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      {savedZoneId === z.id ? (
                        <span className="anim-badge-pop inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <Check className="h-3 w-3" /> OK
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORDERS TAB (polished scannable cards + status accent stripe + summary KPI) */}
      {tab === 'orders' && (
        <div className="min-w-0 space-y-3">
          {/* Mini Summary Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-amber-200/80 bg-[#fffdf4] px-3 py-2">
              <div className="num text-base font-extrabold text-[#9a7200]">{openOrders}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Terbuka</div>
            </div>
            <div className="rounded-2xl border border-sky-200/80 bg-[#f4f9ff] px-3 py-2">
              <div className="num text-base font-extrabold text-[#0a3566]">{activeOrdersCount}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Sedang Jalan</div>
            </div>
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2">
              <div className="num truncate text-sm font-extrabold text-emerald-800 sm:text-base">{fmtRp(completedOrderGmv)}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Total Selesai</div>
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="Cari nama customer, driver, lokasi, atau ID order..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-[#f8fafc] pl-8 pr-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
              />
            </label>
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {[
                { id: 'all', label: `Semua (${orders.length})` },
                { id: 'open', label: `Terbuka (${openOrders})` },
                { id: 'active', label: `Jalan (${activeOrdersCount})` },
                { id: 'completed', label: `Selesai (${orders.filter((o) => o.status === 'completed').length})` },
                { id: 'cancelled', label: `Batal (${orders.filter((o) => o.status === 'cancelled').length})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`anim-press h-8 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                    orderFilter === f.id
                      ? 'bg-[#0a3566] text-[#f7ca14]'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center lg:col-span-2">
                <ClipboardList className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-500">Tidak ada pesanan pada filter ini.</p>
              </div>
            ) : (
              filteredOrders.map((o) => {
                const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                const pm = PAYMENT_STATUS_META[o.payment_status] || PAYMENT_STATUS_META.unpaid;
                const msgCount = messagesByOrder[o.id]?.length || 0;
                const driverProf = o.driver_id ? profiles.find((p) => p.id === o.driver_id) : null;
                const customerProf = o.customer_id ? profiles.find((p) => p.id === o.customer_id) : null;
                const stripeCls =
                  o.status === 'open'
                    ? 'border-l-[#f7ca14]'
                    : ['accepted', 'heading', 'in_progress'].includes(o.status)
                      ? 'border-l-[#0a3566]'
                      : o.status === 'completed'
                        ? 'border-l-emerald-500'
                        : 'border-l-slate-300';
                const shortId = String(o.id || '').slice(-6);

                return (
                  <article
                    key={o.id}
                    className={`flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-l-4 border-slate-200/90 bg-white p-4 shadow-2xs transition-shadow hover:shadow-sm ${stripeCls}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectOrder(o)}
                      className="w-full min-w-0 space-y-2.5 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="num rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-500">
                            #{shortId}
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            o.service_type === 'jastip'
                              ? 'bg-[#fff6cf] text-[#755800]'
                              : 'bg-[#e9eff6] text-[#0a3566]'
                          }`}>
                            {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                          </span>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>{st.short}</span>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.color}`}>{pm.label}</span>
                        </div>
                        <span className="num shrink-0 text-sm font-extrabold text-[#022638] sm:text-base">{fmtRp(o.total_price)}</span>
                      </div>

                      <div className="relative pl-5 text-xs">
                        <span className="absolute bottom-2 left-[5px] top-2.5 border-l border-dashed border-slate-300" aria-hidden="true" />
                        <div className="relative pb-1.5">
                          <span className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-[#0a3566] ring-2 ring-white" aria-hidden="true" />
                          <p className="truncate font-extrabold text-[#022638]">{o.pickup_detail}</p>
                        </div>
                        <div className="relative">
                          <span className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-[#f7ca14] ring-2 ring-white" aria-hidden="true" />
                          <p className="truncate font-semibold text-slate-600">{o.dropoff_detail}</p>
                        </div>
                      </div>

                      <div className="grid gap-2 rounded-xl border border-slate-100 bg-[#f8fafc] p-2.5 text-xs sm:grid-cols-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#e9eff6] text-[10px] font-extrabold text-[#0a3566]">
                            {formatDisplayName(o.customer_name || 'P').charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">Pemesan</span>
                            <span className="block truncate font-bold text-[#022638]">{formatDisplayName(o.customer_name)}</span>
                          </div>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold ${
                            o.driver_name ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {o.driver_name ? formatDisplayName(o.driver_name).charAt(0).toUpperCase() : '?'}
                          </span>
                          <div className="min-w-0">
                            <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">Driver</span>
                            {o.driver_name ? (
                              <span className="block truncate font-extrabold text-emerald-700">
                                {formatDisplayName(o.driver_name)}
                              </span>
                            ) : (
                              <span className="block truncate font-semibold text-amber-700">Belum diambil</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                      <span className="text-[11px] font-medium text-slate-400">
                        {fmtDateRelative(o.created_at)}
                        {o.distance_km > 0 ? ` · ${o.distance_km} km` : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {customerProf?.phone && (
                          <a
                            href={buildWaUrl(customerProf.phone, `Halo ${formatDisplayName(o.customer_name)}, ini Admin Nesstip terkait order #${shortId}.`)}
                            target="_blank"
                            rel="noreferrer"
                            title="WA Pemesan"
                            aria-label="WA Pemesan"
                            className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          >
                            <WhatsAppIcon className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {driverProf?.phone && (
                          <a
                            href={buildWaUrl(driverProf.phone, `Halo ${formatDisplayName(o.driver_name)}, ini Admin Nesstip terkait order #${shortId}.`)}
                            target="_blank"
                            rel="noreferrer"
                            title="WA Driver"
                            aria-label="WA Driver"
                            className="anim-press inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2 text-[10px] font-bold text-white hover:bg-emerald-700"
                          >
                            <WhatsAppIcon className="h-3 w-3" /> Drv
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChatOrderId(o.id);
                            setChatFilter(msgCount > 0 ? 'with_chat' : 'all');
                            setMobileChatView('chat');
                            setTab('chats');
                          }}
                          className={`anim-press inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold ${
                            msgCount > 0
                              ? 'border border-[#0a3566]/20 bg-[#eef4fb] text-[#0a3566] hover:bg-[#dfe9f6]'
                              : 'border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span className="num">{msgCount > 0 ? msgCount : 'Chat'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectOrder(o)}
                          className="anim-press h-8 rounded-lg bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                        >
                          Detail
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ADMIN-ONLY CONVERSATIONS TAB (polished inbox & clean chatroom) */}
      {tab === 'chats' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0a3566]/15 bg-[#f4f7fb] px-4 py-2.5 text-xs text-[#0a3566]">
            <span className="inline-flex items-center gap-2 font-bold">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              Pantauan percakapan order live (khusus Admin)
            </span>
            <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setChatFilter('with_chat')}
                className={`rounded-lg px-2.5 py-1 transition-colors ${chatFilter === 'with_chat' ? 'bg-[#0a3566] text-[#f7ca14]' : 'text-slate-600 hover:text-[#022638]'}`}
              >
                Ada chat ({chatOrderCount})
              </button>
              <button
                type="button"
                onClick={() => setChatFilter('all')}
                className={`rounded-lg px-2.5 py-1 transition-colors ${chatFilter === 'all' ? 'bg-[#0a3566] text-[#f7ca14]' : 'text-slate-600 hover:text-[#022638]'}`}
              >
                Semua ({orders.length})
              </button>
            </div>
          </div>

          <div className="grid min-w-0 gap-3 lg:grid-cols-[320px_1fr]">
            {/* Inbox Order List */}
            <div className={`flex max-h-[600px] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white ${mobileChatView === 'chat' ? 'hidden lg:flex' : 'flex'}`}>
              <div className="shrink-0 border-b border-slate-100 p-2.5">
                <label className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={chatQuery}
                    onChange={(e) => setChatQuery(e.target.value)}
                    placeholder="Cari nama, rute, atau isi pesan..."
                    className="h-8 w-full rounded-xl border border-slate-200 bg-[#f8fafc] pl-8 pr-3 text-[11px] outline-none focus:border-[#0a3566] focus:bg-white"
                  />
                </label>
              </div>

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain">
                {chatOrderList.length === 0 ? (
                  <div className="p-8 text-center">
                    <MessageCircle className="mx-auto h-6 w-6 text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-slate-500">
                      {qChat ? 'Tidak ada percakapan yang cocok.' : 'Belum ada percakapan di order mana pun.'}
                    </p>
                  </div>
                ) : (
                  chatOrderList.map((o) => {
                    const msgs = messagesByOrder[o.id] || [];
                    const lastMsg = msgs[msgs.length - 1];
                    const active = activeChatOrder?.id === o.id;
                    const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          setSelectedChatOrderId(o.id);
                          setMobileChatView('chat');
                        }}
                        className={`flex w-full min-w-0 flex-col gap-1 border-l-3 px-3.5 py-3 text-left transition-colors ${
                          active
                            ? 'border-l-[#0a3566] bg-[#eef4fb]/80'
                            : 'border-l-transparent bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className={`shrink-0 rounded-full border px-1.5 py-px text-[9px] font-bold ${st.color}`}>
                              {st.short}
                            </span>
                            <span className="truncate text-[11px] font-extrabold text-[#022638]">
                              {formatDisplayName(o.customer_name)}
                            </span>
                          </div>
                          {msgs.length > 0 && (
                            <span className="num shrink-0 rounded-full bg-[#0a3566] px-1.5 py-px text-[9px] font-extrabold text-[#f7ca14]">
                              {msgs.length}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] font-medium text-slate-500">
                          {o.pickup_detail} → {o.dropoff_detail}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          {lastMsg ? (
                            <p className="min-w-0 flex-1 truncate text-slate-600">
                              <strong className="text-[#022638]">{formatDisplayName(lastMsg.sender_name).split(/\s+/)[0]}:</strong>{' '}
                              {lastMsg.body}
                            </p>
                          ) : (
                            <span className="italic text-slate-400">Belum ada pesan</span>
                          )}
                          {lastMsg?.created_at && (
                            <span className="shrink-0 text-[9.5px] font-medium text-slate-400">
                              {fmtTime(lastMsg.created_at)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Clean Chatroom Viewer */}
            <div className={`flex max-h-[600px] min-h-[420px] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white ${mobileChatView === 'list' ? 'hidden lg:flex' : 'flex'}`}>
              {!activeChatOrder ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center text-slate-400">
                  <MessageCircle className="h-8 w-8 text-slate-200" />
                  <p className="text-xs font-semibold">Pilih salah satu order di sebelah kiri untuk membaca chat.</p>
                </div>
              ) : (
                <>
                  <div className="shrink-0 space-y-2.5 border-b border-slate-200/80 bg-white px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMobileChatView('list')}
                          className="inline-flex h-8 shrink-0 items-center rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-[11px] font-bold text-[#0a3566] lg:hidden"
                        >
                          ← Inbox
                        </button>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-extrabold text-[#022638]">
                            {activeChatOrder.pickup_detail} → {activeChatOrder.dropoff_detail}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-500">
                            <span className="num font-mono text-[10px]">#{String(activeChatOrder.id || '').slice(-6)}</span>
                            <span>·</span>
                            <span className="num font-bold text-[#0a3566]">{fmtRp(activeChatOrder.total_price)}</span>
                            <span>·</span>
                            <span>{ORDER_STATUS_META[activeChatOrder.status]?.short || activeChatOrder.status}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectOrder(activeChatOrder)}
                        className="anim-press h-8 shrink-0 rounded-xl bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                      >
                        Buka order
                      </button>
                    </div>

                    {/* Compact Participants Row */}
                    <div className="grid gap-2 text-xs sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#f8fafc] px-2.5 py-1.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#e9eff6] text-[10px] font-extrabold text-[#0a3566]">
                            C
                          </span>
                          <span className="truncate text-[11.5px] font-bold text-[#022638]">
                            {formatDisplayName(activeChatOrder.customer_name)}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {activeCustomerProfile?.phone && (
                            <a
                              href={buildWaUrl(activeCustomerProfile.phone, `Halo ${activeCustomerProfile.full_name}, ini Admin Nesstip.`)}
                              target="_blank"
                              rel="noreferrer"
                              title="WA Pemesan"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            >
                              <WhatsAppIcon className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {activeCustomerProfile && activeCustomerProfile.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSuspendTarget(activeCustomerProfile);
                                setSuspendHours(24);
                                setSuspendReason('');
                                setSuspendReportId('');
                                setSuspendDisableDriver(activeCustomerProfile.driver_status === 'approved');
                              }}
                              title="Suspend / Banned akun ini"
                              className="inline-flex h-7 items-center rounded-lg border border-amber-300 bg-[#fff9db] px-2 text-[10px] font-extrabold text-[#755800]"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-2.5 py-1.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-[10px] font-extrabold text-white">
                            D
                          </span>
                          <span className="truncate text-[11.5px] font-bold text-[#022638]">
                            {activeChatOrder.driver_name ? formatDisplayName(activeChatOrder.driver_name) : 'Belum diambil'}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {activeDriverProfile?.phone && (
                            <a
                              href={buildWaUrl(activeDriverProfile.phone, `Halo ${activeDriverProfile.full_name}, ini Admin Nesstip.`)}
                              target="_blank"
                              rel="noreferrer"
                              title="WA Driver"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <WhatsAppIcon className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {activeDriverProfile && activeDriverProfile.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSuspendTarget(activeDriverProfile);
                                setSuspendHours(24);
                                setSuspendReason('');
                                setSuspendReportId('');
                                setSuspendDisableDriver(activeDriverProfile.driver_status === 'approved');
                              }}
                              title="Suspend / Banned driver ini"
                              className="inline-flex h-7 items-center rounded-lg border border-amber-300 bg-[#fff9db] px-2 text-[10px] font-extrabold text-[#755800]"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Message Canvas with Date Dividers */}
                  <div className="flex-1 space-y-2 overflow-y-auto overscroll-contain bg-[#f3f6fa] p-4">
                    {activeChatMessages.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center gap-1.5 py-12 text-center text-slate-400">
                        <MessageCircle className="h-7 w-7 text-slate-300" />
                        <p className="text-xs font-semibold">Belum ada pesan chat pada pesanan ini.</p>
                      </div>
                    ) : (
                      activeChatMessages.map((m, idx) => {
                        const isDriverMsg =
                          m.sender_role === 'driver' ||
                          (activeChatOrder.driver_id && m.sender_id === activeChatOrder.driver_id);
                        const isAdminMsg = m.sender_role === 'admin';
                        const curDay = m.created_at ? new Date(m.created_at).toDateString() : '';
                        const prevDay =
                          idx > 0 && activeChatMessages[idx - 1]?.created_at
                            ? new Date(activeChatMessages[idx - 1].created_at).toDateString()
                            : '';
                        const showDatePill = curDay && curDay !== prevDay;
                        const dayLabel = showDatePill
                          ? new Date(m.created_at).toLocaleDateString('id-ID', {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short'
                            })
                          : '';

                        return (
                          <div key={m.id} className="space-y-1.5">
                            {showDatePill && (
                              <div className="my-2 flex justify-center">
                                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-500 shadow-2xs">
                                  {dayLabel}
                                </span>
                              </div>
                            )}
                            <div className={`flex flex-col ${isDriverMsg ? 'items-end' : 'items-start'}`}>
                              <div className="mb-0.5 flex items-center gap-1.5 px-1 text-[10px] text-slate-500">
                                <span className="font-bold text-[#022638]">{formatDisplayName(m.sender_name)}</span>
                                <span
                                  className={`rounded px-1.5 py-px text-[8.5px] font-extrabold uppercase ${
                                    isAdminMsg
                                      ? 'bg-[#0a3566] text-[#f7ca14]'
                                      : isDriverMsg
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-slate-200/80 text-slate-600'
                                  }`}
                                >
                                  {isAdminMsg ? 'Admin' : isDriverMsg ? 'Driver' : 'Pemesan'}
                                </span>
                              </div>
                              <div
                                className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                                  isAdminMsg
                                    ? 'bg-[#0a3566] text-white'
                                    : isDriverMsg
                                      ? 'rounded-tr-sm bg-emerald-600 text-white'
                                      : 'rounded-tl-sm border border-slate-200/70 bg-white text-[#022638]'
                                }`}
                              >
                                <p className="whitespace-pre-line break-words">{m.body}</p>
                                <span
                                  className={`num mt-1 block text-right text-[9.5px] ${
                                    isAdminMsg || isDriverMsg ? 'text-white/75' : 'text-slate-400'
                                  }`}
                                >
                                  {fmtTime(m.created_at)}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50/60 px-4 py-3 text-xs text-rose-900">
            <span className="inline-flex items-center gap-2 font-bold">
              <Flag className="h-4 w-4 shrink-0 text-rose-600" />
              Laporan driver / customer — khusus Admin.
            </span>
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {[
                { id: 'all', label: `Semua (${reports.length})` },
                { id: 'open', label: `Terbuka (${openReportsCount})` },
                { id: 'resolved', label: `Selesai (${reports.filter((r) => r.status === 'resolved').length})` },
                { id: 'dismissed', label: `Diabaikan (${reports.filter((r) => r.status === 'dismissed').length})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReportFilter(f.id)}
                  className={`anim-press h-7 shrink-0 whitespace-nowrap rounded-full px-2.5 text-[10.5px] font-extrabold ${
                    reportFilter === f.id
                      ? 'bg-rose-600 text-white'
                      : 'border border-rose-200/80 bg-white text-rose-800 hover:bg-rose-100/60'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {reports.length === 0
                ? 'Belum ada laporan masuk.'
                : 'Tidak ada laporan pada filter ini.'}
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredReports.map((r) => {
                const linkedOrder = r.order_id ? orders.find((o) => o.id === r.order_id) : null;
                const reportedProf = r.reported_user_id ? profiles.find((p) => p.id === r.reported_user_id) : null;
                return (
                  <div
                    key={r.id}
                    className={`min-w-0 space-y-3 overflow-hidden rounded-3xl border bg-white p-4 text-xs sm:p-5 ${
                      r.status === 'open' ? 'border-rose-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800">
                        {r.reason}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          r.status === 'open'
                            ? 'bg-amber-100 text-amber-800'
                            : r.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>

                    <div className="grid gap-2 rounded-2xl bg-[#f8fafc] p-3 sm:grid-cols-2">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-400">Pelapor</span>
                        <span className="font-bold text-[#022638]">{formatDisplayName(r.reporter_name)}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-rose-500">
                          Terlapor ({r.reported_role || 'user'})
                        </span>
                        <span className="font-extrabold text-[#022638]">{formatDisplayName(r.reported_name)}</span>
                        {reportedProf && isProfileSuspended(reportedProf) && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                            <Ban className="h-3 w-3" />
                            {new Date(reportedProf.suspended_until).getFullYear() >= 2090
                              ? 'Banned permanen'
                              : `Suspend s/d ${new Date(reportedProf.suspended_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`}
                          </span>
                        )}
                      </div>
                    </div>

                    {r.details && (
                      <p className="whitespace-pre-line rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-[#022638]">
                        {r.details}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{fmtDateRelative(r.created_at)}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {linkedOrder && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedChatOrderId(linkedOrder.id);
                                setChatFilter('all');
                                setTab('chats');
                              }}
                              className="h-7 rounded-lg border border-[#0a3566]/20 bg-[#e9eff6] px-2.5 font-bold text-[#0a3566]"
                            >
                              Lihat chat
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectOrder(linkedOrder)}
                              className="h-7 rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-[#022638]"
                            >
                              Order
                            </button>
                          </>
                        )}
                        {reportedProf?.phone && (
                          <a
                            href={buildWaUrl(reportedProf.phone, `Halo ${formatDisplayName(reportedProf.full_name)}, saya Admin Nesstip ingin mengonfirmasi laporan pada pesanan.`)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 font-bold text-white"
                          >
                            <WhatsAppIcon className="h-3 w-3" /> WA
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      {/* Primary Moderation Actions */}
                      {reportedProf && reportedProf.role !== 'admin' && (
                        <div className="flex flex-wrap gap-2">
                          {isProfileSuspended(reportedProf) ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateProfile(reportedProf.id, { suspended_until: null, suspend_reason: '' });
                                setLiveSuspendedCount((c) => Math.max(0, c - 1));
                                setAdminUsersList((prev) => prev.map((x) => (x.id === reportedProf.id ? { ...x, suspended_until: null, suspend_reason: '' } : x)));
                                onToast?.(`Suspend / banned ${formatDisplayName(reportedProf.full_name)} dicabut.`, 'success');
                              }}
                              className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" /> Cabut suspend / unban
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(reportedProf);
                                  setSuspendHours(24);
                                  setSuspendReason(`Laporan: ${r.reason}`);
                                  setSuspendReportId(r.id);
                                  setSuspendDisableDriver(reportedProf.driver_status === 'approved');
                                }}
                                className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-[#fff9db] px-3 text-[11px] font-extrabold text-[#755800] hover:bg-[#fff3bf]"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" /> Suspend
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(reportedProf);
                                  setSuspendHours('permanent');
                                  setSuspendReason(`Banned permanen — ${r.reason}`);
                                  setSuspendReportId(r.id);
                                  setSuspendDisableDriver(reportedProf.driver_status === 'approved');
                                }}
                                className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-[11px] font-extrabold text-white hover:bg-rose-700"
                              >
                                <Ban className="h-3.5 w-3.5" /> Banned
                              </button>
                            </>
                          )}
                          {reportedProf.driver_status === 'approved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateProfile(reportedProf.id, {
                                  driver_status: 'rejected',
                                  role: 'customer',
                                  is_online: false,
                                  is_admin_recommended: false
                                });
                                onToast?.(`Mode driver ${formatDisplayName(reportedProf.full_name)} dicabut.`, 'warning');
                              }}
                              className="anim-press inline-flex h-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
                            >
                              Cabut driver
                            </button>
                          )}
                        </div>
                      )}

                      {/* Report Resolution Controls */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const up = await updateOrderReport(r.id, { status: 'resolved' });
                            setReports((prev) => prev.map((x) => (x.id === r.id ? up : x)));
                            onToast?.('Laporan ditandai selesai.', 'success');
                          }}
                          className="anim-press h-8 flex-1 rounded-xl bg-emerald-600 px-3 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                        >
                          Selesai
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const up = await updateOrderReport(r.id, { status: 'dismissed' });
                            setReports((prev) => prev.map((x) => (x.id === r.id ? up : x)));
                            onToast?.('Laporan diabaikan.', 'info');
                          }}
                          className="anim-press h-8 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                        >
                          Abaikan
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* EVENTS & ANNOUNCEMENTS TAB */}
      {tab === 'info' && (
        <div className="grid gap-5 lg:grid-cols-[0.98fr_1.02fr]">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!annTitle.trim() || !onCreateAnnouncement) return;
              setAnnBusy(true);
              try {
                await onCreateAnnouncement({
                  title: annTitle,
                  body: annBody,
                  tone: annTone,
                  event_date: annTone === 'event' && annEventDate ? new Date(annEventDate).toISOString() : null,
                  location: annTone === 'event' ? annLocation : '',
                  cta_label: annTone === 'event' ? annCtaLabel : '',
                  cta_url: annTone === 'event' ? annCtaUrl : ''
                });
                setAnnTitle('');
                setAnnBody('');
                setAnnEventDate('');
                setAnnLocation('');
                setAnnCtaLabel('');
                setAnnCtaUrl('');
              } finally {
                setAnnBusy(false);
              }
            }}
            className="h-fit space-y-4 rounded-3xl border border-slate-200 bg-white p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-base font-extrabold text-[#022638]">
                {annTone === 'event' ? (
                  <CalendarDays className="h-5 w-5 text-[#0a3566]" />
                ) : (
                  <Megaphone className="h-5 w-5 text-[#0a3566]" />
                )}
                <span>{annTone === 'event' ? 'Buat Event Kampus' : 'Buat Info / Pengumuman'}</span>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
                {[
                  { id: 'event', label: 'Event' },
                  { id: 'promo', label: 'Promo' },
                  { id: 'info', label: 'Info' },
                  { id: 'alert', label: 'Penting' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnnTone(opt.id)}
                    className={`rounded-lg px-2 py-2 ${annTone === opt.id ? 'bg-[#0a3566] text-[#f7ca14] shadow-2xs' : 'text-slate-600 hover:text-[#022638]'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder={annTone === 'event' ? 'Nama event (cth: Festival Kampus UNNES / Gratis Ongkir Wisuda)' : 'Judul singkat (cth: Promo hujan / Jadwal operasional)'}
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-[#0a3566]"
            />

            {annTone === 'event' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Tanggal &amp; jam (opsional)</span>
                  <input
                    type="datetime-local"
                    value={annEventDate}
                    onChange={(e) => setAnnEventDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Lokasi (opsional)</span>
                  <input
                    value={annLocation}
                    onChange={(e) => setAnnLocation(e.target.value)}
                    placeholder="Cth: GSG / Auditorium UNNES"
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Teks tombol (opsional)</span>
                  <input
                    value={annCtaLabel}
                    onChange={(e) => setAnnCtaLabel(e.target.value)}
                    placeholder="Cth: Daftar sekarang"
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Link pendaftaran / info (opsional)</span>
                  <input
                    value={annCtaUrl}
                    onChange={(e) => setAnnCtaUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </label>
              </div>
            )}

            <textarea
              rows={3}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder={annTone === 'event' ? 'Deskripsi singkat event, syarat promo, atau agenda...' : 'Keterangan singkat untuk pengguna di lobby & beranda...'}
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm outline-none focus:border-[#0a3566]"
            />

            {/* Live Card Preview */}
            {annTitle.trim() && (
              <div className="space-y-1.5 rounded-2xl border border-dashed border-[#0a3566]/25 bg-[#f8fafc] p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Pratinjau di Lobby &amp; Beranda</span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${annTone === 'event' ? 'bg-[#0a3566] text-[#f7ca14]' : annTone === 'promo' ? 'bg-[#f7ca14] text-[#022638]' : annTone === 'alert' ? 'bg-rose-600 text-white' : 'bg-[#0a3566] text-white'}`}>
                    {annTone === 'event' && <CalendarDays className="h-3 w-3" />}
                    {annTone === 'event' ? 'Event' : annTone === 'promo' ? 'Promo' : annTone === 'alert' ? 'Penting' : 'Info'}
                  </span>
                  <span className="text-sm font-extrabold text-[#022638]">{annTitle}</span>
                </div>
                {annTone === 'event' && (annEventDate || annLocation) && (
                  <p className="text-[11px] font-semibold text-[#0a3566]">
                    {annEventDate ? new Date(annEventDate).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                    {annEventDate && annLocation ? ' · ' : ''}
                    {annLocation}
                  </p>
                )}
                {annBody && <p className="text-xs text-slate-600">{annBody}</p>}
              </div>
            )}

            <button
              type="submit"
              disabled={annBusy}
              className="anim-press inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-sm font-extrabold text-[#f7ca14] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {annBusy ? 'Mempublikasikan...' : annTone === 'event' ? 'Publikasikan Event' : 'Publikasikan Pengumuman'}
            </button>
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1 text-xs font-bold text-slate-500">
              <span>Daftar terpublikasi ({announcements.length})</span>
              <span className="num text-emerald-700">
                {announcements.filter((a) => a.active !== false).length} aktif
              </span>
            </div>
            {announcements.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Belum ada event atau pengumuman kampus.
              </p>
            ) : (
              announcements.map((a) => {
                const isEvent = a.tone === 'event';
                const isActive = a.active !== false;
                const stripeCls = isEvent
                  ? 'border-l-[#0a3566]'
                  : a.tone === 'promo'
                    ? 'border-l-[#f7ca14]'
                    : a.tone === 'alert'
                      ? 'border-l-rose-600'
                      : 'border-l-[#0a3566]/60';
                return (
                  <div
                    key={a.id}
                    className={`space-y-3 rounded-2xl border border-l-4 bg-white p-4 ${stripeCls} ${
                      isActive ? 'border-slate-200' : 'border-slate-200 opacity-70'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              isEvent
                                ? 'bg-[#0a3566] text-[#f7ca14]'
                                : a.tone === 'promo'
                                  ? 'bg-[#f7ca14] text-[#022638]'
                                  : a.tone === 'alert'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-[#e9eff6] text-[#0a3566]'
                            }`}
                          >
                            {isEvent && <CalendarDays className="h-3 w-3" />}
                            {a.tone}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {isActive ? 'Aktif' : 'Disembunyikan'}
                          </span>
                        </div>
                        {a.created_at && (
                          <span className="text-[11px] text-slate-400">{fmtDateRelative(a.created_at)}</span>
                        )}
                      </div>

                      <h3 className="text-sm font-extrabold leading-snug text-[#022638]">{a.title}</h3>

                      {(a.event_date || a.location) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#0a3566]">
                          {a.event_date && (
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5 text-[#d4a400]" />
                              {new Date(a.event_date).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                          {a.location && (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <MapPin className="h-3.5 w-3.5 text-[#0a3566]" />
                              {a.location}
                            </span>
                          )}
                        </div>
                      )}

                      {a.body && <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600">{a.body}</p>}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div>
                        {a.cta_url && /^https?:\/\//i.test(a.cta_url) && (
                          <a
                            href={a.cta_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0a3566] hover:underline"
                          >
                            {a.cta_label || 'Buka tautan'}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleAnnouncement?.(a.id, !isActive)}
                          className="anim-press h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          {isActive ? 'Sembunyikan' : 'Tampilkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAnnouncement?.(a.id)}
                          aria-label="Hapus pengumuman"
                          className="anim-press flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MENFESS & BOT WA TAB */}
      {tab === 'menfess' && (
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-start gap-2.5 rounded-2xl border border-[#0a3566]/15 bg-[#f4f7fb] px-4 py-3 text-xs text-[#022638]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
            <div className="min-w-0 flex-1 leading-relaxed">
              <strong>Bedakan 2 layanan WA:</strong> Notif order ke driver sudah berjalan <strong>24/7 di cloud Vercel</strong> via <strong>WACatalyst</strong> &amp; <strong>Resend</strong> (tidak butuh laptop menyala dan <em>tidak</em> memakai indikator status bot di bawah). Status di bawah khusus untuk <strong>bot lokal Saluran WA Menfess</strong> (<code>bot-wa/</code>).
            </div>
          </div>

          <div className="grid min-w-0 gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <form
              onSubmit={handleSaveBotConfig}
              className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-extrabold text-[#022638]">
                  <Bot className="h-5 w-5 shrink-0 text-emerald-700" />
                  Saluran Menfess WA (Bot Lokal)
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    botOnlineFresh
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${botOnlineFresh ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  {botOnlineFresh ? 'Bot Menfess aktif' : 'Bot Menfess offline'}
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

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5">
            <span className="text-xs font-extrabold text-[#022638]">
              Moderasi Menfess ({menfessList.length})
            </span>
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {[
                { id: 'all', label: `Semua (${menfessList.length})` },
                { id: 'pending', label: `Menunggu (${pendingMenfessCount})` },
                { id: 'approved', label: `Tayang (${menfessList.filter((m) => m.status === 'approved').length})` },
                { id: 'hidden', label: `Sembunyi (${menfessList.filter((m) => m.status !== 'approved' && m.status !== 'pending').length})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMenfessFilter(f.id)}
                  className={`anim-press h-7 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold ${
                    menfessFilter === f.id
                      ? f.id === 'pending' && pendingMenfessCount > 0
                        ? 'bg-amber-500 text-white'
                        : 'bg-[#0a3566] text-[#f7ca14]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {filteredMenfess.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 lg:col-span-2">
                {menfessList.length === 0 ? 'Belum ada menfess masuk.' : 'Tidak ada menfess pada filter ini.'}
              </p>
            ) : (
              filteredMenfess.map((m) => (
                <div key={m.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[10px] font-bold text-[#0a3566]">{m.category}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        m.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : m.status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}>
                        {m.status === 'approved' ? 'Tayang' : m.status === 'pending' ? 'Menunggu' : 'Disembunyikan'}
                      </span>
                      {!m.author_id && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          Anonim lama
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.author_id && (
                        <button
                          type="button"
                          onClick={async () => {
                            let target = (profiles || []).find((p) => p.id === m.author_id) || null;
                            if (!target && supabase) {
                              const { data } = await supabase
                                .from('profiles')
                                .select('*')
                                .eq('id', m.author_id)
                                .maybeSingle();
                              target = data || null;
                            }
                            if (!target) {
                              onToast?.('Akun pengirim tidak ditemukan atau sudah dihapus.', 'warning');
                              return;
                            }
                            setSuspendTarget(target);
                            setSuspendHours(720);
                            setSuspendReason(`Spam di Menfess: "${String(m.body || '').slice(0, 60)}"`);
                            setSuspendReportId('');
                            setSuspendDisableDriver(false);
                          }}
                          className="anim-press inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Ban pengirim
                        </button>
                      )}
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
                        className={`h-8 rounded-lg px-2.5 text-[11px] font-bold ${
                          m.status === 'pending'
                            ? 'bg-[#0a3566] text-[#f7ca14]'
                            : 'border border-slate-200 text-slate-600'
                        }`}
                      >
                        {m.status === 'approved' ? 'Sembunyikan' : m.status === 'pending' ? 'Tayangkan' : 'Tampilkan'}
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

      {/* PATCH NOTES & IN-APP NOTIFICATIONS TAB */}
      {tab === 'updates' && (
        <AdminUpdatesTab
          profile={profile}
          onRefreshGlobal={onRefreshUpdates}
          onToast={onToast}
        />
      )}

      {/* GLOBAL LOADING SCREEN & 10 THEMES TAB */}
      {tab === 'loading' && (
        <AdminLoadingTab
          loadingSettings={loadingSettings}
          onLoadingSettingsChange={onLoadingSettingsChange}
          onToast={onToast}
        />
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
                title: 'Notifikasi & Fallback Email + Monitoring',
                desc: 'Notif order memakai Resend dengan fallback otomatis ke Brevo (`noreply@nesstip.my.id`), OneSignal cadangan push, Sentry error tracking, dan Upstash Redis rate limiting.'
              },
              {
                title: 'Edge Trap Firewall & Migrasi Terbaru',
                desc: 'Proteksi honeypot/canary aktif di Vercel Edge Middleware bersama migrasi RLS & moderasi v36–v38 untuk memblokir pemindai otomatis & akses ilegal.'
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
      </div>

      <ActionConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendHours === 'permanent'
            ? `Banned permanen ${formatDisplayName(suspendTarget?.full_name || 'akun')}?`
            : `Suspend ${formatDisplayName(suspendTarget?.full_name || 'akun')}?`
        }
        description={
          suspendHours === 'permanent'
            ? 'Akun ini diblokir permanen dari membuat atau mengambil pesanan di Nesstip sampai admin mencabutnya.'
            : 'Akun ini sementara tidak dapat membuat atau mengambil pesanan hingga masa suspend selesai.'
        }
        confirmLabel={suspendHours === 'permanent' ? 'Banned permanen' : 'Terapkan suspend'}
        cancelLabel="Batal"
        tone="rose"
        busy={suspendBusy}
        onCancel={() => {
          if (suspendBusy) return;
          setSuspendTarget(null);
          setSuspendReportId('');
          setSuspendDisableDriver(false);
        }}
        onConfirm={async () => {
          if (!suspendTarget) return;
          setSuspendBusy(true);
          try {
            const isPermanent = suspendHours === 'permanent';
            const until = isPermanent
              ? '2099-12-31T23:59:59.000Z'
              : new Date(Date.now() + Number(suspendHours) * 3600_000).toISOString();
            const patch = {
              suspended_until: until,
              suspend_reason: suspendReason.trim() || (isPermanent ? 'Banned permanen karena pelanggaran berat.' : 'Pelanggaran aturan Nesstip.'),
              is_online: false
            };
            if (suspendDisableDriver && suspendTarget.driver_status === 'approved') {
              patch.driver_status = 'rejected';
              patch.role = 'customer';
              patch.is_admin_recommended = false;
            }
            await onUpdateProfile(suspendTarget.id, patch);
            setAdminUsersList((prev) =>
              prev.map((x) => (x.id === suspendTarget.id ? { ...x, ...patch } : x))
            );
            setLiveSuspendedCount((c) => (isProfileSuspended(suspendTarget) ? c : c + 1));

            if (suspendReportId) {
              const up = await updateOrderReport(suspendReportId, { status: 'resolved' }).catch(() => null);
              if (up) {
                setReports((prev) => prev.map((x) => (x.id === suspendReportId ? up : x)));
              }
            }

            onToast?.(
              isPermanent
                ? `Akun ${formatDisplayName(suspendTarget.full_name)} dibanned permanen.`
                : `Akun ${formatDisplayName(suspendTarget.full_name)} disuspend ${suspendHours} jam.`,
              'warning'
            );
            setSuspendTarget(null);
            setSuspendReportId('');
            setSuspendDisableDriver(false);
          } catch (err) {
            onToast?.(err?.message || 'Gagal menerapkan suspend atau ban akun.', 'error');
          } finally {
            setSuspendBusy(false);
          }
        }}
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 text-xs font-bold sm:grid-cols-5">
            {[
              { h: 1, label: '1 jam' },
              { h: 24, label: '24 jam' },
              { h: 168, label: '7 hari' },
              { h: 720, label: '30 hari' },
              { h: 'permanent', label: 'Permanen' }
            ].map((opt) => (
              <button
                key={opt.h}
                type="button"
                onClick={() => setSuspendHours(opt.h)}
                className={`h-9 rounded-xl border ${
                  suspendHours === opt.h
                    ? opt.h === 'permanent'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {suspendTarget?.driver_status === 'approved' && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#022638]">
              <input
                type="checkbox"
                checked={suspendDisableDriver}
                onChange={(e) => setSuspendDisableDriver(e.target.checked)}
                className="h-4 w-4 rounded accent-rose-600"
              />
              <span>Sekaligus cabut mode driver &amp; set Offline</span>
            </label>
          )}
          <input
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            placeholder="Alasan suspend / banned (tampil ke user)..."
            className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-xs outline-none focus:border-rose-500"
          />
          {suspendReportId && (
            <p className="text-[11px] font-semibold text-emerald-700">
              Laporan terkait akan otomatis ditandai <strong>selesai</strong>.
            </p>
          )}
        </div>
      </ActionConfirmDialog>

      <ActionConfirmDialog
        open={remConfirmOpen}
        title={`Kirim reminder ${remChannel === 'wa' ? 'DM WhatsApp' : 'Email (Resend → Brevo)'}?`}
        description={
          remChannel === 'wa'
            ? `Akan mengirim maksimal ${remBatchLimit} DM WA dengan 5 variasi kalimat & jeda acak 0.7–1.4 dtk agar aman dari blokir. Jangan kirim terlalu sering dalam 1 hari.`
            : `Akan mengirim maksimal ${remBatchLimit} email personal lewat Resend (otomatis fallback ke Brevo jika kuota habis) kepada pengguna yang belum order ${remDays}+ hari.`
        }
        confirmLabel="Ya, kirim batch"
        cancelLabel="Batal"
        tone={remChannel === 'wa' ? 'emerald' : 'navy'}
        busy={remBusy}
        onCancel={() => !remBusy && setRemConfirmOpen(false)}
        onConfirm={async () => {
          setRemBusy(true);
          try {
            const out = await callInactiveReminder({
              action: 'send',
              channel: remChannel,
              days: remDays,
              cooldownDays: remCooldownDays,
              limit: remBatchLimit,
              customNote: remCustomNote
            });
            setRemResult(out);
            setRemConfirmOpen(false);
            onToast?.(
              `Berhasil mengirim ${out.sent} reminder (${remChannel === 'wa' ? 'DM WA' : 'Email'}). Sisa: ${out.remaining}.`,
              out.failed > 0 ? 'warning' : 'success'
            );
            void loadReminderPreview(remDays, remChannel, remCooldownDays);
          } catch (err) {
            onToast?.(err?.message || 'Gagal mengirim batch reminder.', 'error');
          } finally {
            setRemBusy(false);
          }
        }}
      />

      {ktmPreview.url && typeof document !== 'undefined' && createPortal(
        <div
          className="anim-fade fixed inset-0 z-[100] flex items-center justify-center bg-[#022638]/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setKtmPreview({ name: '', url: '' });
          }}
        >
          <div className="anim-dialog w-full max-w-lg space-y-3 rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="truncate text-sm font-extrabold text-[#022638]">KTM / Identitas — {ktmPreview.name}</h3>
              <button
                type="button"
                onClick={() => setKtmPreview({ name: '', url: '' })}
                aria-label="Tutup pratinjau KTM"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img src={ktmPreview.url} alt={`KTM ${ktmPreview.name}`} className="max-h-[70vh] w-full rounded-2xl border border-slate-200 object-contain" />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
