import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ClipboardList,
  LogOut,
  MessageCircle,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star
} from 'lucide-react';
import { AccountStatusScreen } from './components/AccountStatusScreen';
import { GuidedTour } from './components/GuidedTour';
import { LandingView } from './components/LandingView';
import { LdrsLoader, LoadingScreen } from './components/LoadingScreen';
import { LobbyFeed } from './components/LobbyFeed';
import { getInlineSearchTheme, readCachedLoadingSettings } from './data/loadingThemes';
import { DEFAULT_PATCH_NOTES } from './data/patchNotes';
import { trackEvent } from './lib/analytics';
import { Navbar } from './components/Navbar';
import { PatchNotesModal } from './components/PatchNotesModal';
import { SupportOwnerModal } from './components/SupportOwnerModal';
import { ToastBanner } from './components/ToastBanner';
import { VerificationBadges } from './components/VerificationBadges';
import { WhatsAppIcon } from './components/WhatsAppIcon';

// Resilient lazy loader: retries once on transient timeout, validates named/default export,
// and reloads cleanly once if a fresh Vercel deploy replaced hashed chunks mid-session.
function lazySafe(importer, exportName) {
  return lazy(async () => {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const mod = await importer();
        const Comp = mod?.[exportName] || mod?.default;
        if (typeof Comp === 'function' || (typeof Comp === 'object' && Comp !== null)) {
          return { default: Comp };
        }
        throw new Error(`Module ${exportName} tidak ditemukan (kemungkinan cache lama).`);
      } catch (err) {
        lastErr = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }
    try {
      if (!sessionStorage.getItem('nesstip_chunk_reloaded')) {
        sessionStorage.setItem('nesstip_chunk_reloaded', '1');
        window.location.reload();
        return { default: () => null };
      }
    } catch {
      // ignore storage errors
    }
    console.warn(`lazySafe failed for ${exportName}:`, lastErr);
    return {
      default: function LazyReloadCard() {
        return (
          <div className="mx-auto my-8 max-w-sm space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-[#022638]">
            <p className="font-extrabold">Halaman sedang diperbarui</p>
            <p className="text-slate-500">Koneksi sempat terputus atau ada versi baru. Muat ulang sebentar ya.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-9 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14]"
            >
              Muat ulang
            </button>
          </div>
        );
      }
    };
  });
}

// Lazy-load heavy tabs, routes, map & modals so initial page load stays fast
const AdminPanel = lazySafe(() => import('./components/AdminPanel'), 'AdminPanel');
const ArisanPanel = lazySafe(() => import('./components/ArisanPanel'), 'ArisanPanel');
const CreateOrderModal = lazySafe(() => import('./components/CreateOrderModal'), 'CreateOrderModal');
const DriverDetailModal = lazySafe(() => import('./components/DriverDetailModal'), 'DriverDetailModal');
const DriverPanel = lazySafe(() => import('./components/DriverPanel'), 'DriverPanel');
const LegalPage = lazySafe(() => import('./components/LegalPage'), 'LegalPage');
const MenfessPanel = lazySafe(() => import('./components/MenfessPanel'), 'MenfessPanel');
const OpenPoPanel = lazySafe(() => import('./components/OpenPoPanel'), 'OpenPoPanel');
const OrderDetailModal = lazySafe(() => import('./components/OrderDetailModal'), 'OrderDetailModal');
const ProfilePanel = lazySafe(() => import('./components/ProfilePanel'), 'ProfilePanel');
const QnaPage = lazySafe(() => import('./components/QnaPage'), 'QnaPage');
const ServiceLandingPage = lazySafe(() => import('./components/ServiceLandingPage'), 'ServiceLandingPage');
const TutorialStudioModal = lazySafe(() => import('./components/TutorialStudioModal'), 'TutorialStudioModal');
const UnnesMapPicker = lazySafe(() => import('./components/UnnesMapPicker'), 'UnnesMapPicker');
const WaRequiredModal = lazySafe(() => import('./components/WaRequiredModal'), 'WaRequiredModal');

const HOME_TOUR_STEPS = [
  {
    selector: '[data-tour="hero-actions"]',
    title: 'Pesan Anjem atau Jastip',
    desc: 'Pilih Anjem untuk antar-jemput atau Jastip untuk titip belanja sekitar UNNES. Estimasi tarif langsung tampil sebelum dikirim.'
  },
  {
    selector: '[data-tour="home-map"]',
    title: 'Peta Area UNNES',
    desc: 'Cek rute jemput–tujuan, ganti layer Jalan / Bersih / Satelit, atau zoom bebas sampai luar kota.'
  },
  {
    selector: '[data-tour="home-orders"]',
    title: 'Pantau Pesanan Terbaru',
    desc: 'Ketuk order aktif untuk melihat Kode Ketemu 4 digit, tab Bayar QRIS Dinamis, chat driver, dan tombol darurat.'
  },
  {
    selector: '[data-tour="home-drivers"]',
    title: 'Driver & Ulasan Asli',
    desc: 'Ketuk kartu driver mana pun untuk cek rata-rata rating, kendaraan, jam aktif, dan ulasan pelanggan sebelumnya.'
  },
  {
    selector: '[data-tour="home-driver-cta"]',
    title: 'Mau Jadi Driver?',
    desc: 'Tidak wajib email UNNES! Siapkan No. WA, info kendaraan, dan screenshot QRIS Dinamis valid di tab Profil.'
  }
];

function LazyFallback({ compact = false, themeId }) {
  const resolved = themeId || readCachedLoadingSettings().theme;
  const st = getInlineSearchTheme(resolved);
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 ${compact ? 'h-[240px]' : 'min-h-[40vh]'}`}
      role="status"
      aria-label="Memuat..."
    >
      <LdrsLoader
        themeId={resolved}
        size={resolved === 'emerald-speed' ? 46 : resolved === 'neo-brutal' ? 24 : 30}
        color={st.fallbackColor || st.loaderColor}
      />
      <span className="text-[11px] font-semibold tracking-wide text-slate-400">Memuat...</span>
    </div>
  );
}
import {
  DEFAULT_ZONES,
  fmtDateRelative,
  fmtRp,
  formatDisplayName,
  getDriverBadges,
  hasValidWaPhone,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  playOrderChime,
  UNNES_SPOTS
} from './data/unnes';
import { isValidQrisPayload } from './lib/qris';
import {
  acceptOrder,
  applyCancelPenalty,
  checkGoogleAuthEnabled,
  createAnnouncement,
  createOrder,
  deleteAnnouncement,
  fetchDriverPublicStats,
  fetchFavoriteDriverIds,
  fetchInitialData,
  fetchLoadingSettings,
  fetchNotificationReadIds,
  fetchNotifications,
  fetchPatchNotes,
  fetchSavedPlaces,
  formatCooldownMmSs,
  getCancelCooldownUntilMs,
  getOrCreateProfile,
  isOrderExpired,
  isProfileSuspended,
  isRecentlyOnline,
  markNotificationsRead,
  ONLINE_GRACE_MS,
  saveProfilePhone,
  signInWithEmailOtp,
  signInWithGoogle,
  signOutAccount,
  toggleAnnouncement,
  toggleFavoriteDriver,
  touchPresence,
  updateOrder,
  updateProfile,
  updateZone,
  verifyEmailOtp
} from './lib/nesstipApi';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { showLocalNotification } from './lib/push';

export function App() {
  const [authReady, setAuthReady] = useState(() => {
    try {
      const hasToken = Object.keys(localStorage).some(
        (k) => k.startsWith('sb-') && k.includes('auth-token')
      );
      return !hasToken;
    } catch {
      return false;
    }
  });
  const [minLoadDone, setMinLoadDone] = useState(() => {
    try {
      const hasToken = Object.keys(localStorage).some(
        (k) => k.startsWith('sb-') && k.includes('auth-token')
      );
      return !hasToken || sessionStorage.getItem('nesstip_boot_done') === '1';
    } catch {
      return false;
    }
  });
  const [loadingSettings, setLoadingSettings] = useState(() => readCachedLoadingSettings());
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [profile, setProfile] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [zones, setZones] = useState(DEFAULT_ZONES);
  const [orders, setOrders] = useState([]);
  const [driverStats, setDriverStats] = useState({});
  const [totalOrdersCount, setTotalOrdersCount] = useState(0);
  const [totalProfilesCount, setTotalProfilesCount] = useState(0);
  const [announcements, setAnnouncements] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationReadIds, setNotificationReadIds] = useState([]);
  const [patchNotes, setPatchNotes] = useState(DEFAULT_PATCH_NOTES);
  const [patchNotesOpen, setPatchNotesOpen] = useState(false);
  const [patchNotesFocusVersion, setPatchNotesFocusVersion] = useState('');
  const [patchNotesLoading, setPatchNotesLoading] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [createOpen, setCreateOpen] = useState(false);
  const [createType, setCreateType] = useState('anjem');
  const [repeatOrder, setRepeatOrder] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem('nesstip_driver_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const selectedOrderIdRef = useRef(selectedOrderId);
  selectedOrderIdRef.current = selectedOrderId;
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [showOfflineDrivers, setShowOfflineDrivers] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('nesstip_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nesstip_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!logoutOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !logoutBusy) setLogoutOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [logoutOpen, logoutBusy]);
  const [onlineCount, setOnlineCount] = useState(1);
  const [livePresenceIds, setLivePresenceIds] = useState(() => new Set());
  const [presenceTick, setPresenceTick] = useState(() => Date.now());
  const [penaltyLeftMs, setPenaltyLeftMs] = useState(0);
  const [favoriteDriverIds, setFavoriteDriverIds] = useState([]);
  const [savedPlaces, setSavedPlaces] = useState([]);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [recentlyTakenOrders, setRecentlyTakenOrders] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('nesstip_recently_taken_orders') || '[]');
      if (!Array.isArray(saved)) return [];
      const now = Date.now();
      return saved.filter((x) => x?.id && now - Number(x.taken_at || 0) <= 15 * 60 * 1000);
    } catch {
      return [];
    }
  });
  const [waGate, setWaGate] = useState({ open: false, context: 'general' });
  const [waModalMounted, setWaModalMounted] = useState(false);
  const [openPoCount, setOpenPoCount] = useState(0);
  const [poSearchSeed, setPoSearchSeed] = useState('');
  const [openArisanCount, setOpenArisanCount] = useState(0);
  const [deepLinkArisanId, setDeepLinkArisanId] = useState(() => {
    try {
      const m = window.location.pathname.match(/^\/arisan\/([^/?#]+)/i);
      if (m?.[1]) {
        const id = decodeURIComponent(m[1]).trim();
        if (id) {
          sessionStorage.setItem('nesstip_pending_arisan_id', id);
          return id;
        }
      }
      return sessionStorage.getItem('nesstip_pending_arisan_id') || '';
    } catch {
      return '';
    }
  });
  const [deepLinkPoId, setDeepLinkPoId] = useState(() => {
    try {
      const m = window.location.pathname.match(/^\/po\/([^/?#]+)/i);
      if (m?.[1]) {
        const id = decodeURIComponent(m[1]).trim();
        if (id) {
          sessionStorage.setItem('nesstip_pending_po_id', id);
          return id;
        }
      }
      const qp = new URLSearchParams(window.location.search).get('po');
      if (qp) {
        sessionStorage.setItem('nesstip_pending_po_id', qp.trim());
        return qp.trim();
      }
      return sessionStorage.getItem('nesstip_pending_po_id') || '';
    } catch {
      return '';
    }
  });
  const dismissedTakenIdsRef = useRef(new Set());
  const waGateActionRef = useRef(null);
  const autoPromptedWaRef = useRef(null);
  const recentSeenRef = useRef({});
  const [toast, setToast] = useState(null);
  const [homeTourOpen, setHomeTourOpen] = useState(false);
  const [tutorialStudioOpen, setTutorialStudioOpen] = useState(false);
  const toastTimer = useRef(null);

  const showToast = useCallback((msg, tone) => {
    setToast(typeof msg === 'object' ? msg : { message: msg, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const activeId = profileRef.current?.id;
      const [data, selfRes] = await Promise.all([
        fetchInitialData(),
        activeId && isSupabaseConfigured && supabase
          ? supabase.from('profiles').select('*').eq('id', activeId).maybeSingle()
          : Promise.resolve({ data: null })
      ]);
      if (data.zones?.length) setZones(data.zones);
      setOrders(data.orders || []);
      if (data.driverStats && typeof data.driverStats === 'object') {
        setDriverStats(data.driverStats);
      }
      const freshSelf = selfRes?.data || (activeId ? (data.profiles || []).find((p) => p.id === activeId) : null);
      const mergedProfiles = data.profiles || [];
      if (freshSelf && !mergedProfiles.some((p) => p.id === freshSelf.id)) {
        setProfiles([freshSelf, ...mergedProfiles]);
      } else {
        setProfiles(freshSelf ? mergedProfiles.map((p) => (p.id === freshSelf.id ? freshSelf : p)) : mergedProfiles);
      }
      setTotalOrdersCount(Number(data.totalOrdersCount || (data.orders || []).length));
      setTotalProfilesCount(Number(data.totalProfilesCount || mergedProfiles.length));
      setAnnouncements(data.announcements || []);
      if (freshSelf) {
        profileRef.current = freshSelf;
        setProfile((prev) => (prev && prev.id === freshSelf.id ? freshSelf : prev));
      }
    } catch {
      // ignore transient network error
    }
  }, []);

  useEffect(() => {
    // Hanya tampilkan splash singkat sekali per sesi tab (tidak berulang 2x saat refresh/redirect OAuth)
    const alreadyBooted = (() => {
      try {
        return sessionStorage.getItem('nesstip_boot_done') === '1';
      } catch {
        return false;
      }
    })();
    const cachedDur = Number(readCachedLoadingSettings().duration_ms) || 450;
    const initialDur = alreadyBooted ? 0 : Math.max(250, Math.min(450, cachedDur));
    const timer = alreadyBooted
      ? null
      : setTimeout(() => {
          setMinLoadDone(true);
          try {
            sessionStorage.setItem('nesstip_boot_done', '1');
          } catch {
            // ignore
          }
        }, initialDur);

    let active = true;
    const syncRemoteLoading = () => {
      fetchLoadingSettings().then((remote) => {
        if (active && remote) setLoadingSettings(remote);
      });
    };
    syncRemoteLoading();

    const onVis = () => {
      if (document.visibilityState === 'visible') syncRemoteLoading();
    };
    document.addEventListener('visibilitychange', onVis);

    if (!isSupabaseConfigured || !supabase) {
      return () => {
        active = false;
        if (timer) clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVis);
      };
    }
    const ch = supabase
      .channel('nesstip-loading-settings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        (payload) => {
          const k = payload?.new?.key;
          if (!k || k.startsWith('loading_')) {
            syncRemoteLoading();
          }
        }
      )
      .subscribe();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
      supabase.removeChannel(ch);
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthReady(true);
      setGoogleEnabled(false);
      return undefined;
    }

    let mounted = true;
    let initialResolved = false;
    let inFlightUid = '';
    // Safety timeout: JANGAN pernah biarkan user terjebak di layar loading selamanya
    const authFailSafe = setTimeout(() => {
      if (mounted) setAuthReady(true);
    }, 3500);

    const loadUserSession = async (session, eventName = '') => {
      if (!mounted) return;
      if (session?.user) {
        const uid = session.user.id;
        // Hindari load ganda saat getSession() + INITIAL_SESSION terpicu bersamaan
        if (inFlightUid === uid) return;
        // Avoid redundant profile/data reload on silent background token refresh
        if ((eventName === 'TOKEN_REFRESHED' || eventName === 'INITIAL_SESSION') && profileRef.current?.id === uid) {
          if (mounted) setAuthReady(true);
          return;
        }
        inFlightUid = uid;
        try {
          const prof = await getOrCreateProfile(session.user);
          if (mounted) {
            profileRef.current = prof;
            setProfile(prof);
            setAuthReady(true);
            // Tarik data beranda di background agar tidak pernah menahan user di layar loading!
            void refreshData();
          }
        } catch (err) {
          if (mounted) setLoginErr(err?.message || 'Gagal memuat profil.');
        } finally {
          if (inFlightUid === uid) inFlightUid = '';
        }
      } else if (eventName === 'SIGNED_OUT' || (initialResolved && !profileRef.current)) {
        // Never wipe profile on transient null during tab wake/refresh
        setProfile(null);
      }
      if (mounted) setAuthReady(true);
    };

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        initialResolved = true;
        clearTimeout(authFailSafe);
        if (error) {
          if (mounted) setAuthReady(true);
          return;
        }
        void loadUserSession(data.session, data.session ? 'INITIAL_SESSION' : '');
      })
      .catch(() => {
        initialResolved = true;
        clearTimeout(authFailSafe);
        if (mounted) setAuthReady(true);
      });

    // Defer async DB calls outside onAuthStateChange so Supabase's auth lock never deadlocks
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        // Double-check before wiping profile in case another tab rotated the token momentarily
        setTimeout(() => {
          supabase.auth
            .getSession()
            .then(({ data }) => {
              if (!mounted) return;
              if (!data?.session?.user) {
                setProfile(null);
              }
              setAuthReady(true);
            })
            .catch(() => {
              if (mounted) setAuthReady(true);
            });
        }, 120);
        return;
      }
      setTimeout(() => {
        void loadUserSession(session, event);
      }, 0);
    });

    return () => {
      mounted = false;
      clearTimeout(authFailSafe);
      sub.subscription.unsubscribe();
    };
  }, [refreshData]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !profile) return undefined;
    const channel = supabase
      .channel('nesstip-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        if (payload.eventType === 'DELETE' && payload.old?.id) {
          setOrders((prev) => prev.filter((o) => o.id !== payload.old.id));
          setTotalOrdersCount((c) => Math.max(0, c - 1));
          return;
        }
        const row = payload.new;
        if (!row?.id) return;
        if (payload.eventType === 'INSERT') {
          setTotalOrdersCount((c) => c + 1);
        }
        setOrders((prev) => {
          const prevOrder = prev.find((o) => o.id === row.id);
          const exists = Boolean(prevOrder);
          const me = profileRef.current;
          const isDriver = me && (me.driver_status === 'approved' || me.role === 'admin');
          const viewingThis = selectedOrderIdRef.current === row.id;

          if (!exists && payload.eventType === 'INSERT' && row.status === 'open') {
            if (isDriver && me.is_online !== false && row.customer_id !== me.id) {
              if (soundEnabledRef.current) playOrderChime();
              showToast(`Order baru masuk: ${row.pickup_detail} → ${row.dropoff_detail}`, 'info');
              void showLocalNotification(
                `Order ${row.service_type === 'jastip' ? 'Jastip' : 'Anjem'} Baru · ${fmtRp(row.total_price)}`,
                `${row.pickup_detail} → ${row.dropoff_detail} (${row.customer_name || 'Mahasiswa UNNES'})`
              );
            }
          }

          // Notify customer in real-time when a driver takes their order
          if (payload.eventType === 'UPDATE' && prevOrder?.status === 'open' && row.status === 'accepted' && row.driver_id) {
            if (row.customer_id === me?.id) {
              if (soundEnabledRef.current) playOrderChime();
              const drvLabel = row.driver_name || 'Driver UNNES';
              showToast(`Driver ditemukan! ${drvLabel} sudah mengambil pesananmu.`, 'success');
              void showLocalNotification(
                'Pesanan Sudah Diambil Driver!',
                `${drvLabel} akan segera menuju titik jemput (${row.pickup_detail}).`
              );
            }
          }

          // Notify driver if an open order they're looking at was just taken by someone else or cancelled
          if (payload.eventType === 'UPDATE' && prevOrder?.status === 'open' && isDriver && row.customer_id !== me.id) {
            if (row.driver_id && row.driver_id !== me.id && (viewingThis || me.is_online !== false)) {
              if (!dismissedTakenIdsRef.current.has(row.id)) {
                const takenNotice = {
                  id: row.id,
                  service_type: row.service_type,
                  pickup_detail: row.pickup_detail,
                  dropoff_detail: row.dropoff_detail,
                  driver_id: row.driver_id,
                  driver_name: row.driver_name || 'Driver lain',
                  customer_id: row.customer_id,
                  service_fee: row.service_fee,
                  taken_at: Date.now()
                };
                setRecentlyTakenOrders((prevList) => {
                  if (prevList.some((x) => x.id === row.id)) return prevList;
                  const now = Date.now();
                  const next = [takenNotice, ...prevList.filter((x) => now - Number(x.taken_at || 0) <= 15 * 60 * 1000)].slice(0, 12);
                  try {
                    sessionStorage.setItem('nesstip_recently_taken_orders', JSON.stringify(next));
                  } catch {
                    // ignore storage errors
                  }
                  return next;
                });
              }
              showToast(
                `Yah, kalah cepat! Order "${row.pickup_detail} → ${row.dropoff_detail}" sudah diambil driver lain.`,
                'warning'
              );
            } else if (row.status === 'cancelled' && viewingThis) {
              showToast(
                `Order "${row.pickup_detail} → ${row.dropoff_detail}" baru saja dibatalkan pemesan.`,
                'warning'
              );
            }
          }

          // Mutual completion confirmation toast
          if (payload.eventType === 'UPDATE' && prevOrder && row.status !== 'completed' && row.status !== 'cancelled') {
            if (row.status !== prevOrder.status && row.customer_id === me?.id) {
              const stLabel = ORDER_STATUS_META[row.status]?.label || row.status;
              void showLocalNotification(`Update Pesanan: ${stLabel}`, `${row.pickup_detail} → ${row.dropoff_detail}`);
            }
            if (row.customer_confirmed_done && !prevOrder.customer_confirmed_done && row.driver_id === me?.id) {
              showToast('Customer menekan Selesai — buka pesanan untuk konfirmasi!', 'info');
              void showLocalNotification('Konfirmasi Pesanan Selesai', 'Customer sudah menandai pesanan selesai.');
            } else if (row.driver_confirmed_done && !prevOrder.driver_confirmed_done && row.customer_id === me?.id) {
              showToast('Driver menekan Selesai — buka pesanan untuk konfirmasi!', 'info');
              void showLocalNotification('Konfirmasi Pesanan Selesai', 'Driver sudah menandai pesanan selesai.');
            }
          }
          if (payload.eventType === 'UPDATE' && prevOrder?.status !== 'completed' && row.status === 'completed') {
            if (row.customer_id === me?.id || row.driver_id === me?.id) {
              showToast('Pesanan selesai! Terima kasih sudah memakai Nesstip.', 'success');
            }
          }

          return exists ? prev.map((o) => (o.id === row.id ? row : o)) : [row, ...prev];
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
        if (payload.eventType === 'DELETE' && payload.old?.id) {
          setProfiles((prev) => prev.filter((p) => p.id !== payload.old.id));
          setTotalProfilesCount((c) => Math.max(0, c - 1));
          return;
        }
        const row = payload.new;
        if (!row?.id) return;
        if (payload.eventType === 'INSERT') {
          setProfiles((prev) => {
            if (prev.some((p) => p.id === row.id)) return prev;
            setTotalProfilesCount((c) => Math.max(c + 1, prev.length + 1));
            return [row, ...prev];
          });
        } else {
          setProfiles((prev) => {
            const exists = prev.some((p) => p.id === row.id);
            return exists ? prev.map((p) => (p.id === row.id ? row : p)) : [row, ...prev];
          });
        }
        setProfile((cur) => {
          if (!cur || cur.id !== row.id) return cur;
          profileRef.current = row;
          return row;
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  // Track all online users with a 15-minute grace period after closing the tab
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !profile?.id) return undefined;

    try {
      const saved = JSON.parse(localStorage.getItem('nesstip_recent_seen') || '{}');
      if (saved && typeof saved === 'object') recentSeenRef.current = saved;
    } catch {
      // ignore storage errors
    }

    const persistRecent = () => {
      const now = Date.now();
      const cleaned = {};
      for (const [k, ts] of Object.entries(recentSeenRef.current)) {
        if (now - Number(ts) <= ONLINE_GRACE_MS) cleaned[k] = Number(ts);
      }
      recentSeenRef.current = cleaned;
      try {
        localStorage.setItem('nesstip_recent_seen', JSON.stringify(cleaned));
      } catch {
        // ignore storage errors
      }
    };

    const presenceChannel = supabase.channel('nesstip-presence', {
      config: { presence: { key: profile.id } }
    });

    const syncCount = () => {
      const state = presenceChannel.presenceState() || {};
      const now = Date.now();
      const activeKeys = new Set(Object.keys(state));
      activeKeys.add(profile.id);
      for (const key of activeKeys) {
        recentSeenRef.current[key] = now;
      }
      persistRecent();
      setLivePresenceIds(activeKeys);
      setPresenceTick(now);
    };

    presenceChannel
      .on('presence', { event: 'sync' }, syncCount)
      .on('presence', { event: 'join' }, syncCount)
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (key) recentSeenRef.current[key] = Date.now();
        persistRecent();
        syncCount();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            user_id: profile.id,
            name: profile.full_name || 'Pengguna',
            online_at: new Date().toISOString()
          });
          recentSeenRef.current[profile.id] = Date.now();
          persistRecent();
          syncCount();
        }
      });

    // Heartbeat last_seen_at to DB every 2 min so 15-min grace persists across devices
    void touchPresence(profile.id);
    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible') {
        recentSeenRef.current[profile.id] = Date.now();
        persistRecent();
        void touchPresence(profile.id);
      }
      setPresenceTick(Date.now());
    }, 120_000);

    // Recompute expiry every 30s so users drop to offline cleanly after >15 minutes
    const expiryTimer = setInterval(() => {
      persistRecent();
      setPresenceTick(Date.now());
    }, 30_000);

    return () => {
      clearInterval(heartbeat);
      clearInterval(expiryTimer);
      supabase.removeChannel(presenceChannel);
    };
  }, [profile?.id]);

  // Compute unified 15-minute online user count across Presence + DB last_seen_at
  useEffect(() => {
    const now = presenceTick;
    const ids = new Set();
    if (profile?.id) ids.add(profile.id);
    for (const id of livePresenceIds) ids.add(id);
    for (const [id, ts] of Object.entries(recentSeenRef.current)) {
      if (isRecentlyOnline(Number(ts), now)) ids.add(id);
    }
    for (const p of profiles) {
      if (p?.id && p.last_seen_at && isRecentlyOnline(p.last_seen_at, now)) {
        ids.add(p.id);
      }
    }
    setOnlineCount(Math.max(1, ids.size));
  }, [profile?.id, livePresenceIds, profiles, presenceTick]);

  useEffect(() => {
    if (!profile?.id) {
      setFavoriteDriverIds([]);
      return;
    }
    fetchFavoriteDriverIds(profile.id).then(setFavoriteDriverIds).catch(() => {});
    fetchSavedPlaces(profile.id).then(setSavedPlaces).catch(() => {});
  }, [profile?.id]);

  // Keep profiles & orders synced when switching back to tab or device
  useEffect(() => {
    if (!profile) return undefined;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void touchPresence(profile.id);
        refreshData();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [profile?.id, refreshData]);

  useEffect(() => {
    const m = pathname.match(/^\/po\/([^/?#]+)/i);
    if (m?.[1]) {
      const id = decodeURIComponent(m[1]).trim();
      if (id) {
        setDeepLinkPoId(id);
        try {
          sessionStorage.setItem('nesstip_pending_po_id', id);
        } catch {
          // ignore
        }
      }
    }
  }, [pathname]);

  // Begitu user login lewat link /po/<id>, otomatis buka tab Open PO & tampilkan dialog PO
  useEffect(() => {
    if (!profile?.id || !deepLinkPoId) return;
    setActiveTab('open_po');
    if (/^\/po\//i.test(window.location.pathname)) {
      window.history.replaceState({}, '', '/');
      setPathname('/');
    }
  }, [profile?.id, deepLinkPoId]);

  const handleConsumeDeepLinkPo = useCallback(() => {
    setDeepLinkPoId('');
    try {
      sessionStorage.removeItem('nesstip_pending_po_id');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const m = pathname.match(/^\/arisan\/([^/?#]+)/i);
    if (m?.[1]) {
      const id = decodeURIComponent(m[1]).trim();
      if (id) {
        setDeepLinkArisanId(id);
        try {
          sessionStorage.setItem('nesstip_pending_arisan_id', id);
        } catch {
          // ignore
        }
      }
    }
  }, [pathname]);

  useEffect(() => {
    if (!profile?.id || !deepLinkArisanId) return;
    setActiveTab('arisan');
    if (/^\/arisan\//i.test(window.location.pathname)) {
      window.history.replaceState({}, '', '/');
      setPathname('/');
    }
  }, [profile?.id, deepLinkArisanId]);

  const handleConsumeDeepLinkArisan = useCallback(() => {
    setDeepLinkArisanId('');
    try {
      sessionStorage.removeItem('nesstip_pending_arisan_id');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const metaByPath = {
      '/': {
        title: 'Nesstip — Anjem & Jastip UNNES',
        description:
          'Nesstip — Layanan antar jemput (anjem) dan jasa titip (jastip) mahasiswa UNNES Sekaran dengan peta kampus, tarif otomatis, QRIS dinamis, dan chat driver.'
      },
      '/qna': {
        title: 'Panduan & Tanya Jawab — Nesstip UNNES',
        description:
          'Cara pesan anjem & jastip UNNES, Open PO bareng, pembayaran QRIS dinamis, panduan driver, dan solusi kendala di Nesstip.'
      },
      '/anjem-unnes': {
        title: 'Anjem UNNES Sekaran — Antar Jemput Mahasiswa | Nesstip',
        description:
          'Layanan anjem mahasiswa UNNES Sekaran, Banaran, Patemon, Kalisegoro, hingga Stasiun Poncol & Tawang. Pilih titik di peta kampus dengan acuan tarif jelas.'
      },
      '/jastip-unnes': {
        title: 'Jastip UNNES Sekaran & Open PO Bareng | Nesstip',
        description:
          'Jasa titip makan, minum, print tugas, dan Open PO Mie Gacoan untuk mahasiswa UNNES Sekaran dengan foto struk & QRIS dinamis otomatis.'
      },
      '/menfess': {
        title: 'Menfess UNNES — Nesstip',
        description:
          'Kirim menfess anonim mahasiswa Universitas Negeri Semarang (UNNES) secara mudah dan terpantau lewat Nesstip.'
      },
      '/privacy': {
        title: 'Kebijakan Privasi — Nesstip UNNES',
        description: 'Kebijakan privasi dan pengelolaan data pengguna platform Nesstip UNNES.'
      },
      '/terms': {
        title: 'Syarat & Ketentuan — Nesstip UNNES',
        description: 'Syarat dan ketentuan penggunaan layanan anjem, jastip, dan Open PO di Nesstip UNNES.'
      }
    };
    const meta = metaByPath[pathname] || metaByPath['/'];
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    const canonicalPath = metaByPath[pathname] ? pathname : '/';
    if (canonicalEl) canonicalEl.setAttribute('href', `https://nesstip.my.id${canonicalPath}`);
  }, [pathname]);

  const navigatePath = useCallback((nextPath) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoogleLogin = async () => {
    setLoginBusy(true);
    setLoginErr('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setLoginErr(err?.message || 'Gagal membuka login Google.');
      setLoginBusy(false);
    }
  };

  const handleSendOtp = async (email) => {
    setLoginErr('');
    return signInWithEmailOtp(email);
  };

  const handleVerifyOtp = async (email, token) => {
    setLoginErr('');
    await verifyEmailOtp(email, token);
  };

  const handleSignOut = async () => {
    setLogoutBusy(true);
    try {
      await signOutAccount();
      setLogoutOpen(false);
      setProfile(null);
      setSelectedOrderId(null);
      setActiveTab('home');
    } finally {
      setLogoutBusy(false);
    }
  };

  useEffect(() => {
    if (waGate.open) setWaModalMounted(true);
  }, [waGate.open]);

  const openWaGate = useCallback((context = 'general', nextAction = null) => {
    waGateActionRef.current = nextAction;
    setWaGate({ open: true, context });
  }, []);

  useEffect(() => {
    if (!profile?.id) return;
    if (hasValidWaPhone(profile)) return;
    if (autoPromptedWaRef.current === profile.id) return;
    autoPromptedWaRef.current = profile.id;
    setWaGate({ open: true, context: 'general' });
  }, [profile?.id, profile?.phone]);

  const handleCreateOrder = async (payload) => {
    const activeProf = profileRef.current || profile;
    if (!hasValidWaPhone(activeProf)) {
      openWaGate('order');
      throw new Error('Wajib mengisi No. WhatsApp aktif dulu sebelum memesan.');
    }
    const created = await createOrder({
      ...payload,
      customer_id: activeProf.id,
      customer_name: activeProf.full_name,
      customer_avatar: activeProf.avatar_url || '',
      driver_id: null,
      driver_name: '',
      driver_qris_url: '',
      driver_qris_payload: '',
      driver_is_unnes_verified: false,
      driver_is_admin_recommended: false
    });
    setOrders((prev) => [created, ...prev.filter((o) => o.id !== created.id)]);
    setSelectedOrderId(created.id);
    trackEvent('order_created', { service_type: created.service_type || 'anjem' });
    showToast('Pesanan terkirim. Menunggu driver UNNES.');
  };

  const handleUpdateOrder = async (orderId, patch) => {
    const updated = await updateOrder(orderId, patch);
    if (updated) {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      if (patch?.status === 'completed' || patch?.rating != null) {
        void fetchDriverPublicStats().then((nextStats) => {
          if (nextStats && Object.keys(nextStats).length) setDriverStats(nextStats);
        });
      }
    }
    return updated;
  };

  const handleUpdateProfile = useCallback(async (profileId, patch) => {
    const updated = await updateProfile(profileId, patch);
    if (updated) {
      setProfiles((prev) => prev.map((p) => (p.id === profileId ? updated : p)));
      setProfile((cur) => (cur && cur.id === profileId ? updated : cur));
      if (profileRef.current?.id === profileId) {
        profileRef.current = updated;
      }
    }
    return updated;
  }, []);

  const handleSaveWaPhone = useCallback(async (cleanPhone) => {
    const activeProf = profileRef.current;
    if (!activeProf?.id) throw new Error('Sesi belum siap. Muat ulang halaman.');
    const saved = await saveProfilePhone(activeProf.id, cleanPhone);
    const updated = { ...activeProf, phone: saved.phone || cleanPhone, updated_at: saved.updated_at || new Date().toISOString() };
    profileRef.current = updated;
    setProfile((cur) => (cur && cur.id === activeProf.id ? { ...cur, phone: updated.phone, updated_at: updated.updated_at } : cur));
    setProfiles((prev) => prev.map((p) => (p.id === activeProf.id ? { ...p, phone: updated.phone, updated_at: updated.updated_at } : p)));
    const pending = waGateActionRef.current;
    waGateActionRef.current = null;
    setWaGate({ open: false, context: 'general' });
    showToast('No. WhatsApp tersimpan! Sekarang kamu bisa memesan & jadi driver.', 'success');
    if (typeof pending === 'function') {
      void Promise.resolve().then(() => pending(updated));
    }
  }, [showToast]);

  const handleUpdateZone = async (zoneId, patch) => {
    const updated = await updateZone(zoneId, patch);
    if (updated) {
      setZones((prev) => prev.map((z) => (z.id === zoneId ? updated : z)));
      showToast(`Tarif ${updated.area_group} diperbarui.`);
    }
  };

  const handleToggleSound = useCallback((nextVal) => {
    setSoundEnabled(nextVal);
    try {
      localStorage.setItem('nesstip_driver_sound', nextVal ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
    showToast(nextVal ? 'Notifikasi suara order aktif.' : 'Notifikasi suara dimatikan.');
  }, [showToast]);

  // Live ticker for cancel sanction cooldown (only active while > 0)
  useEffect(() => {
    const checkLeft = () => {
      if (!profile) return 0;
      return Math.max(0, getCancelCooldownUntilMs(profile) - Date.now());
    };
    const initial = checkLeft();
    setPenaltyLeftMs(initial);
    if (initial <= 0) return undefined;
    const t = setInterval(() => {
      const left = checkLeft();
      setPenaltyLeftMs(left);
      if (left <= 0) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [profile?.id, profile?.cancel_cooldown_until, profile?.cancel_penalty_count]);

  // Auto-prune expired 15-min "taken by other driver" notices cleanly
  useEffect(() => {
    const prune = () => {
      const now = Date.now();
      setRecentlyTakenOrders((prev) => {
        const next = prev.filter((x) => x?.id && now - Number(x.taken_at || 0) <= 15 * 60 * 1000);
        if (next.length === prev.length) return prev;
        try {
          sessionStorage.setItem('nesstip_recently_taken_orders', JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    };
    prune();
    const timer = setInterval(prune, 30_000);
    return () => clearInterval(timer);
  }, []);

  const handleDismissTakenOrder = useCallback((orderId) => {
    dismissedTakenIdsRef.current.add(orderId);
    setRecentlyTakenOrders((prev) => {
      const next = prev.filter((x) => x.id !== orderId);
      try {
        sessionStorage.setItem('nesstip_recently_taken_orders', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleClearTakenOrders = useCallback(() => {
    setRecentlyTakenOrders((prev) => {
      for (const x of prev) {
        if (x?.id) dismissedTakenIdsRef.current.add(x.id);
      }
      try {
        sessionStorage.setItem('nesstip_recently_taken_orders', '[]');
      } catch {
        // ignore storage errors
      }
      return [];
    });
  }, []);

  const handleToggleFavoriteDriver = useCallback(async (driverId, driverName) => {
    if (!profile?.id || !driverId) return;
    const isFav = favoriteDriverIds.includes(driverId);
    const next = await toggleFavoriteDriver(profile.id, driverId, !isFav);
    setFavoriteDriverIds(next);
    showToast(
      !isFav
        ? `${driverName || 'Driver'} ditambahkan ke Driver Favorit!`
        : `${driverName || 'Driver'} dihapus dari Driver Favorit.`,
      !isFav ? 'success' : 'info'
    );
  }, [profile?.id, favoriteDriverIds, showToast]);

  const openCreateWithCheck = useCallback((type, repeat = null) => {
    const proceed = () => {
      const activeProf = profileRef.current;
      if (isProfileSuspended(activeProf)) {
        showToast(
          `Akunmu disuspend sementara.${activeProf?.suspend_reason ? ` Alasan: ${activeProf.suspend_reason}` : ''}`,
          'error'
        );
        return;
      }
      const left = activeProf ? Math.max(0, getCancelCooldownUntilMs(activeProf) - Date.now()) : 0;
      if (left > 0) {
        showToast(`Kamu masih dalam jeda sanksi batal (${formatCooldownMmSs(left)} lagi).`, 'warning');
        return;
      }
      setRepeatOrder(repeat);
      setCreateType(type);
      setCreateOpen(true);
    };

    if (!hasValidWaPhone(profileRef.current)) {
      openWaGate('order', proceed);
      return;
    }
    proceed();
  }, [openWaGate, showToast]);

  const handleApplyCancelPenalty = useCallback(async (roleKey) => {
    if (!profile) return;
    const { updated, untilMs } = await applyCancelPenalty(profile, roleKey);
    if (updated) {
      setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setProfile(updated);
    }
    setPenaltyLeftMs(Math.max(0, untilMs - Date.now()));
  }, [profile]);

  const handleRepeatOrder = useCallback((order) => {
    setSelectedOrderId(null);
    openCreateWithCheck(order.service_type || 'anjem', order);
  }, [openCreateWithCheck]);

  const handleAcceptOrder = async (order) => {
    const activeProf = profileRef.current || profile;
    if (!hasValidWaPhone(activeProf)) {
      openWaGate('driver', () => handleAcceptOrder(order));
      return;
    }
    if (isProfileSuspended(activeProf)) {
      showToast('Akunmu sedang disuspend sementara dan belum bisa mengambil order.', 'error');
      return;
    }
    const left = Math.max(0, getCancelCooldownUntilMs(activeProf) - Date.now());
    if (left > 0) {
      showToast(`Kamu masih dalam jeda sanksi batal (${formatCooldownMmSs(left)} lagi).`, 'warning');
      return;
    }
    if (order.customer_id === activeProf.id) {
      showToast('Kamu tidak bisa mengambil pesanan sendiri.', 'error');
      return;
    }
    if (order.driver_id && order.driver_id !== activeProf.id) {
      showToast('Pesanan ini sudah diambil driver lain.', 'warning');
      await refreshData();
      return;
    }
    try {
      const badges = getDriverBadges(activeProf);
      const updated = await acceptOrder(order.id, activeProf, badges);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setSelectedOrderId(order.id);
      trackEvent('order_accepted', { service_type: order.service_type || 'anjem' });
      showToast(`Order ${order.customer_name} berhasil diambil!`, 'success');
      return updated;
    } catch (err) {
      await refreshData();
      showToast(err?.message || 'Gagal mengambil order. Coba lagi.', 'error');
      throw err;
    }
  };

  const handleCreateAnnouncement = async (payload) => {
    const created = await createAnnouncement(payload);
    setAnnouncements((prev) => [created, ...prev]);
    showToast('Pengumuman dipublikasikan ke lobby.');
  };

  const handleToggleAnnouncement = async (id, active) => {
    const updated = await toggleAnnouncement(id, active);
    setAnnouncements((prev) => prev.map((a) => (a.id === id ? updated : a)));
  };

  const handleDeleteAnnouncement = async (id) => {
    await deleteAnnouncement(id);
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    showToast('Pengumuman dihapus.');
  };

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const myOrders = useMemo(
    () => orders.filter((o) => o.customer_id === profile?.id),
    [orders, profile?.id]
  );

  const openOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'open' && !isOrderExpired(o)).length,
    [orders]
  );

  // Hitung Open PO aktif realtime agar pill angka di sidebar menyala otomatis
  useEffect(() => {
    if (!profile?.id || !supabase) {
      setOpenPoCount(0);
      return undefined;
    }
    let active = true;
    const syncPoCount = async () => {
      try {
        const { count, error } = await supabase
          .from('jastip_pools')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'open')
          .gt('closes_at', new Date().toISOString());
        if (active && !error && typeof count === 'number') setOpenPoCount(count);
      } catch {
        // ignore if Open PO table not migrated yet
      }
    };
    void syncPoCount();
    const ch = supabase
      .channel('nesstip-open-po-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jastip_pools' }, () => {
        void syncPoCount();
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [profile?.id]);

  // Hitung grup Arisan terbuka realtime untuk seluruh pengguna login agar pill angka di sidebar menyala otomatis
  useEffect(() => {
    if (!profile?.id || !supabase) {
      setOpenArisanCount(0);
      return undefined;
    }
    let active = true;
    const syncArisanCount = async () => {
      try {
        const { count, error } = await supabase
          .from('arisan_groups')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'open');
        if (active && !error && typeof count === 'number') setOpenArisanCount(count);
      } catch {
        // ignore if migrate_v23 not run yet
      }
    };
    void syncArisanCount();
    const ch = supabase
      .channel('nesstip-arisan-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arisan_groups' }, () => {
        void syncArisanCount();
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [profile?.id]);

  const activeDrivers = useMemo(() => {
    const doneMap = {};
    for (const o of orders) {
      if (o.status === 'completed' && o.driver_id) {
        doneMap[o.driver_id] = (doneMap[o.driver_id] || 0) + 1;
      }
    }
    return profiles
      .filter((p) => p.driver_status === 'approved' && p.role !== 'admin' && !isProfileSuspended(p))
      .map((p) => {
        const pub = driverStats[p.id];
        const withinGrace =
          livePresenceIds.has(p.id) ||
          isRecentlyOnline(recentSeenRef.current[p.id], presenceTick) ||
          (p.last_seen_at ? isRecentlyOnline(p.last_seen_at, presenceTick) : true);
        const completedCount = Math.max(Number(pub?.completed_count || 0), doneMap[p.id] || 0);
        const ratingCount = Math.max(Number(pub?.rating_count || 0), Number(p.rating_count || 0));
        const ratingAvg = pub?.rating_count
          ? Number(pub.rating_avg || 5)
          : Number(p.rating_avg || 5);
        return {
          ...p,
          completed_count: completedCount,
          rating_count: ratingCount,
          rating_avg: ratingAvg,
          is_effectively_online: p.is_online !== false && withinGrace
        };
      })
      .sort((a, b) => {
        const onlineDiff = Number(b.is_effectively_online) - Number(a.is_effectively_online);
        if (onlineDiff !== 0) return onlineDiff;
        const recDiff = Number(Boolean(b.is_admin_recommended)) - Number(Boolean(a.is_admin_recommended));
        if (recDiff !== 0) return recDiff;
        const rateDiff = Number(b.rating_avg || 5) - Number(a.rating_avg || 5);
        if (rateDiff !== 0) return rateDiff;
        return Number(b.completed_count || 0) - Number(a.completed_count || 0);
      });
  }, [profiles, orders, driverStats, livePresenceIds, presenceTick]);

  const onlineHomeDrivers = useMemo(
    () => activeDrivers.filter((d) => d.is_effectively_online),
    [activeDrivers]
  );
  const offlineHomeDrivers = useMemo(
    () => activeDrivers.filter((d) => !d.is_effectively_online),
    [activeDrivers]
  );
  const visibleHomeDrivers = useMemo(() => {
    if (onlineHomeDrivers.length > 0 && !showOfflineDrivers) {
      return onlineHomeDrivers.slice(0, 6);
    }
    return activeDrivers.slice(0, showOfflineDrivers ? 12 : 6);
  }, [activeDrivers, onlineHomeDrivers, showOfflineDrivers]);

  const refreshUpdatesData = useCallback(async () => {
    if (!profile?.id) return;
    setPatchNotesLoading(true);
    try {
      const [nRes, rIds, pRes] = await Promise.all([
        fetchNotifications(40),
        fetchNotificationReadIds(profile.id),
        fetchPatchNotes(false)
      ]);
      setNotifications(nRes.rows);
      setNotificationReadIds(rIds);
      setPatchNotes(pRes.rows);
    } finally {
      setPatchNotesLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    if (!profile?.id) return undefined;
    void refreshUpdatesData();
    if (!supabase) return undefined;
    const ch = supabase
      .channel('nesstip-updates-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => void refreshUpdatesData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'patch_notes' }, () => void refreshUpdatesData())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [profile?.id, refreshUpdatesData]);

  const handleMarkNotificationRead = useCallback(
    async (id) => {
      if (!profile?.id || !id) return;
      setNotificationReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      await markNotificationsRead(profile.id, [id]);
    },
    [profile?.id]
  );

  // Auto-surface MAJOR patch notes (`notify: true`) inside NotificationCenter with ZERO manual SQL!
  const mergedNotifications = useMemo(() => {
    const dbNotifs = Array.isArray(notifications) ? notifications : [];
    const existingText = dbNotifs.map((n) => `${n.title || ''} ${n.body || ''}`.toLowerCase()).join(' ');
    const autoFromMajor = (Array.isArray(patchNotes) ? patchNotes : [])
      .filter((pn) => pn && pn.published !== false && pn.notify === true && pn.version)
      .filter((pn) => !existingText.includes(String(pn.version).toLowerCase()))
      .slice(0, 4)
      .map((pn) => ({
        id: `pn_auto_notif_${pn.version}`,
        category: 'update',
        title: `Update Besar ${pn.version} — ${pn.title}`,
        body: pn.summary || 'Ketuk untuk melihat detail pembaruan terbaru di Patch Notes.',
        link_tab: 'patch_notes',
        created_at: pn.released_at || new Date().toISOString()
      }));
    return [...autoFromMajor, ...dbNotifs].sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }, [notifications, patchNotes]);

  const effectiveNotificationReadIds = useMemo(() => {
    let localIds = [];
    if (profile?.id && typeof localStorage !== 'undefined') {
      try {
        localIds = JSON.parse(localStorage.getItem(`nesstip_local_notif_read_${profile.id}`) || '[]');
      } catch {
        localIds = [];
      }
    }
    return Array.from(new Set([...notificationReadIds, ...(Array.isArray(localIds) ? localIds : [])]));
  }, [notificationReadIds, profile?.id]);

  const handleMarkNotificationReadSafe = useCallback(
    async (id) => {
      if (!profile?.id || !id) return;
      setNotificationReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      if (String(id).startsWith('pn_auto_notif_')) {
        try {
          const localKey = `nesstip_local_notif_read_${profile.id}`;
          const prevLocal = JSON.parse(localStorage.getItem(localKey) || '[]');
          localStorage.setItem(localKey, JSON.stringify([...new Set([...prevLocal, id])]));
        } catch {
          // ignore
        }
        return;
      }
      await markNotificationsRead(profile.id, [id]);
    },
    [profile?.id]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    if (!profile?.id || !mergedNotifications.length) return;
    const ids = mergedNotifications.map((n) => n.id);
    setNotificationReadIds((prev) => Array.from(new Set([...prev, ...ids])));
    try {
      const localKey = `nesstip_local_notif_read_${profile.id}`;
      const localIds = ids.filter((id) => String(id).startsWith('pn_auto_notif_'));
      const prevLocal = JSON.parse(localStorage.getItem(localKey) || '[]');
      localStorage.setItem(localKey, JSON.stringify([...new Set([...prevLocal, ...localIds])]));
    } catch {
      // ignore
    }
    const dbIds = ids.filter((id) => !String(id).startsWith('pn_auto_notif_'));
    if (dbIds.length) await markNotificationsRead(profile.id, dbIds);
  }, [profile?.id, mergedNotifications]);

  const activeAnnouncements = useMemo(
    () => announcements.filter((a) => a.active !== false),
    [announcements]
  );

  if (pathname === '/privacy') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <LegalPage type="privacy" onBack={() => navigatePath('/')} />
      </Suspense>
    );
  }
  if (pathname === '/terms') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <LegalPage type="terms" onBack={() => navigatePath('/')} />
      </Suspense>
    );
  }
  if (pathname === '/qna') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <QnaPage onBack={() => navigatePath('/')} onNavigate={navigatePath} />
      </Suspense>
    );
  }
  if (pathname === '/anjem-unnes') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <ServiceLandingPage service="anjem" onBack={() => navigatePath('/')} onNavigate={navigatePath} />
      </Suspense>
    );
  }
  if (pathname === '/jastip-unnes') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <ServiceLandingPage service="jastip" onBack={() => navigatePath('/')} onNavigate={navigatePath} />
      </Suspense>
    );
  }
  if (pathname === '/menfess') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <MenfessPanel standalone onBack={() => navigatePath('/')} onToast={showToast} />
        {tutorialStudioOpen && (
        <Suspense fallback={null}>
          <TutorialStudioModal
            open={tutorialStudioOpen}
            initialTrack="customer"
            onClose={() => setTutorialStudioOpen(false)}
            onStartOrder={() => openCreateWithCheck('anjem')}
            onOpenProfile={() => setActiveTab('profile')}
            onStartLiveTour={() => setHomeTourOpen(true)}
          />
        </Suspense>
      )}

      <GuidedTour
        open={homeTourOpen}
        steps={HOME_TOUR_STEPS}
        storageKey="nesstip_tour_home_v1"
        title="Tur Beranda Nesstip"
        onClose={() => setHomeTourOpen(false)}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </Suspense>
    );
  }

  if (!authReady || !minLoadDone) {
    return <LoadingScreen settings={loadingSettings} />;
  }

  if (!profile) {
    return (
      <>
        {deepLinkPoId && (
          <div className="bg-[#0a3566] px-4 py-2.5 text-center text-xs font-bold text-white">
            Kamu membuka undangan <span className="text-[#f7ca14]">Open PO</span> — silakan masuk dulu di bawah, detail PO akan langsung terbuka otomatis.
          </div>
        )}
        {deepLinkArisanId && (
          <div className="bg-[#0a3566] px-4 py-2.5 text-center text-xs font-bold text-white">
            Kamu membuka undangan <span className="text-[#f7ca14]">Arisan Nesstip</span> — silakan masuk dulu di bawah, grup arisan akan langsung terbuka otomatis.
          </div>
        )}
        <LandingView
          onGoogleLogin={handleGoogleLogin}
          onSendOtp={handleSendOtp}
          onVerifyOtp={handleVerifyOtp}
          onNavigate={navigatePath}
          googleEnabled={googleEnabled}
          busy={loginBusy}
          error={loginErr}
        />
      </>
    );
  }

  // Fullscreen lock for permanently banned accounts (admins are never locked out)
  if (
    profile.role !== 'admin' &&
    isProfileSuspended(profile) &&
    new Date(profile.suspended_until).getFullYear() >= 2090
  ) {
    return <AccountStatusScreen profile={profile} onLogout={handleSignOut} />;
  }

  const activeOrder = myOrders.find((o) => o.status !== 'completed' && o.status !== 'cancelled') || null;

  return (
    <div className="min-h-screen bg-[#f5f7fa] pb-24 lg:pb-12">
      <Navbar
        profile={profile}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenQna={() => navigatePath('/qna')}
        onOpenPatchNotes={(ver) => {
          setPatchNotesFocusVersion(typeof ver === 'string' ? ver : '');
          setPatchNotesOpen(true);
        }}
        onOpenSupport={() => setSupportOpen(true)}
        onSignOut={() => setLogoutOpen(true)}
        notifications={mergedNotifications}
        notificationReadIds={effectiveNotificationReadIds}
        onMarkNotificationRead={handleMarkNotificationReadSafe}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        openCount={openOrderCount}
        openPoCount={openPoCount}
        openArisanCount={openArisanCount}
        onlineCount={onlineCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
      />

      <main className={`transition-[padding-left] duration-[280ms] ease-[cubic-bezier(0.77,0,0.175,1)] ${sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'}`}>
        <div className={`mx-auto px-4 pt-5 sm:px-6 ${activeTab === 'admin' ? 'max-w-7xl' : 'max-w-6xl'}`}>
        {!hasValidWaPhone(profile) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#25D366]/35 bg-[#f0fdf4] px-4 py-3 text-xs font-semibold text-[#14532d]">
            <div className="flex min-w-0 items-center gap-2">
              <WhatsAppIcon className="h-4 w-4 shrink-0 text-[#25D366]" />
              <span>
                <strong>Wajib isi No. WhatsApp dulu</strong> sebelum memesan atau mengambil order sebagai driver.
              </span>
            </div>
            <button
              type="button"
              onClick={() => openWaGate(activeTab === 'driver' ? 'driver' : 'general')}
              className="anim-press h-8 shrink-0 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              Isi No. WA
            </button>
          </div>
        )}
        {isProfileSuspended(profile) && (
          <AccountStatusScreen profile={profile} />
        )}
        {activeTab === 'home' && (
          <div className="anim-panel space-y-6">
            {/* Bold UNNES Navy + Gold Command Hero */}
            <section className="surface-card relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#022638_0%,#0a3566_68%,#0d417d_100%)] p-6 text-white sm:p-8">
              <div
                className="bg-grid-hero pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_right,black_10%,transparent_70%)]"
                aria-hidden="true"
              />
              <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-xl space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-full border border-white/10 bg-white/10 px-3 py-1 text-[#f7ca14] backdrop-blur-sm">
                      Halo, {formatDisplayName(profile.full_name)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/15 px-3 py-1 text-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      <span className="num">{Math.max(1, onlineCount)} online</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setTutorialStudioOpen(true)}
                      className="anim-press inline-flex items-center gap-1 rounded-full border border-[#f7ca14]/40 bg-[#f7ca14]/15 px-3 py-1 text-[#f7ca14] hover:bg-[#f7ca14]/25"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Tur</span>
                    </button>
                  </div>
                  <h1 className="text-2xl font-extrabold leading-[1.15] tracking-[-0.025em] sm:text-[2rem]">
                    Mau dijemput atau nitip apa di UNNES hari ini?
                  </h1>
                  <p className="max-w-[48ch] text-sm leading-relaxed text-blue-100/85">
                    {activeDrivers.length} driver siap bantu area Sekaran, Banaran, Patemon, dan Kampus.
                  </p>
                </div>

                <div
                  data-tour="hero-actions"
                  className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:flex sm:flex-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => openCreateWithCheck('anjem')}
                    className="anim-press inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#f7ca14] px-5 text-sm font-extrabold text-[#022638] shadow-md shadow-black/15 hover:bg-[#f8ce31]"
                  >
                    <Bike className="h-4 w-4 shrink-0" />
                    <span>Anjem</span>
                    <span className="num rounded-md bg-[#022638]/12 px-1.5 py-0.5 text-[10px] font-bold">~7rb</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateWithCheck('jastip')}
                    className="anim-press inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-white px-5 text-sm font-extrabold text-[#022638] shadow-md shadow-black/10 hover:bg-blue-50"
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0 text-[#b78900]" />
                    <span>Jastip</span>
                    <span className="num rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">~6rb</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Campus Events Carousel */}
            {activeAnnouncements.length > 0 && (
              <LobbyFeed announcements={activeAnnouncements} compact />
            )}

            {/* Balanced 2-Col Bento: Campus Map + Recent Orders */}
            <section className="grid min-w-0 gap-5 lg:grid-cols-[1.1fr_0.9fr]">
              <div
                data-tour="home-map"
                className="surface-card flex min-w-0 flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#022638]">Peta area UNNES</h2>
                    <p className="text-[11px] text-slate-500">
                      {activeOrder ? 'Rute pesanan aktif kamu' : 'Sekaran, Banaran, Patemon & Kampus'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateWithCheck('anjem')}
                    className="anim-press rounded-xl bg-[#eef3f8] px-3 py-1.5 text-xs font-bold text-[#0a3566] hover:bg-[#dce6f2]"
                  >
                    Pilih titik
                  </button>
                </div>
                <Suspense fallback={<LazyFallback compact />}>
                  <UnnesMapPicker
                    pickup={activeOrder?.pickup_lat ? { lat: Number(activeOrder.pickup_lat), lng: Number(activeOrder.pickup_lng), label: activeOrder.pickup_detail } : UNNES_SPOTS[1]}
                    dropoff={activeOrder?.dropoff_lat ? { lat: Number(activeOrder.dropoff_lat), lng: Number(activeOrder.dropoff_lng), label: activeOrder.dropoff_detail } : UNNES_SPOTS[7]}
                    readOnly
                    height={240}
                  />
                </Suspense>
              </div>

              <div
                data-tour="home-orders"
                className="surface-card flex min-w-0 flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#022638]">Pesanan terbaru</h2>
                    <p className="text-[11px] text-slate-500">{myOrders.length} riwayat tersimpan</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-[#0a3566] hover:bg-[#eef3f8]"
                  >
                    Semua <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {myOrders.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-xs text-slate-500">
                    <ClipboardList className="mb-2 h-7 w-7 text-slate-300" />
                    <p className="font-bold text-[#022638]">Belum ada pesanan</p>
                    <p className="mt-0.5 text-[11px]">Mulai pesan anjem atau jastip pertamamu.</p>
                    <button
                      type="button"
                      onClick={() => openCreateWithCheck('anjem')}
                      className="anim-press mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14]"
                    >
                      + Buat pesanan
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {myOrders.slice(0, 3).map((o) => {
                      const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                      const pm = PAYMENT_STATUS_META[o.payment_status] || PAYMENT_STATUS_META.unpaid;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setSelectedOrderId(o.id)}
                          className="card-hover flex w-full min-w-0 flex-col gap-2 overflow-hidden rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-3.5 text-left hover:bg-white"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>{st.short}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.color}`}>{pm.label}</span>
                            </div>
                            <span className="num shrink-0 text-sm font-extrabold text-[#0a3566]">~{fmtRp(o.total_price)}</span>
                          </div>
                          <div className="relative pl-4 text-xs">
                            <span className="absolute bottom-1.5 left-[4px] top-2 border-l border-dashed border-slate-300" aria-hidden="true" />
                            <p className="relative truncate font-extrabold text-[#022638]">
                              <span className="absolute -left-4 top-1 h-2 w-2 rounded-full bg-[#0a3566]" aria-hidden="true" />
                              {o.pickup_detail}
                            </p>
                            <p className="relative mt-0.5 truncate font-semibold text-slate-600">
                              <span className="absolute -left-4 top-1 h-2 w-2 rounded-full bg-[#f7ca14]" aria-hidden="true" />
                              {o.dropoff_detail}
                            </p>
                          </div>
                          <div className="text-[10px] font-medium text-slate-400">
                            {fmtDateRelative(o.created_at)}
                            {o.driver_name ? ` · ${formatDisplayName(o.driver_name)}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Favorite Drivers Strip */}
            {favoriteDriverIds.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-sm font-extrabold text-[#022638]">Driver favorit kamu</h2>
                <div className="flex flex-wrap gap-2">
                  {favoriteDriverIds
                    .map((id) => activeDrivers.find((d) => d.id === id))
                    .filter(Boolean)
                    .sort((a, b) => Number(b.is_effectively_online) - Number(a.is_effectively_online))
                    .map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => openCreateWithCheck('anjem')}
                        className="anim-press inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50/70 px-3.5 py-1.5 text-xs font-bold text-[#022638] hover:bg-rose-100"
                      >
                        <span className={`h-2 w-2 rounded-full ${d.is_effectively_online ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span>{formatDisplayName(d.full_name)}</span>
                        <span className="text-[10px] font-extrabold text-[#0a3566]">Pesan</span>
                      </button>
                    ))}
                </div>
              </section>
            )}

            {/* Full-Width Drivers Grid (prioritizes online drivers; offline automatically replaced!) */}
            <section data-tour="home-drivers" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold tracking-tight text-[#022638]">Driver &amp; jastiper aktif</h2>
                  <p className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span className={`h-2 w-2 rounded-full ${onlineHomeDrivers.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    {onlineHomeDrivers.length > 0
                      ? `${onlineHomeDrivers.length} sedang online · driver offline otomatis digantikan`
                      : `Belum ada driver online · ${activeDrivers.length} driver terdaftar`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {onlineHomeDrivers.length > 0 && offlineHomeDrivers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOfflineDrivers((v) => !v)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                    >
                      {showOfflineDrivers ? 'Online saja' : `+${offlineHomeDrivers.length} offline`}
                    </button>
                  )}
                  {profile.driver_status !== 'approved' && profile.role !== 'admin' && (
                    <button
                      type="button"
                      data-tour="home-driver-cta"
                      onClick={() => setActiveTab('profile')}
                      className="anim-press rounded-xl border border-[#0a3566]/20 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0a3566] hover:bg-[#eef3f8]"
                    >
                      Daftar driver
                    </button>
                  )}
                </div>
              </div>

              {activeDrivers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                  Belum ada driver terverifikasi. Daftar lewat tab <strong>Profil</strong>.
                </div>
              ) : (
                <>
                  {onlineHomeDrivers.length === 0 && (
                    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-3.5 py-2 text-xs font-medium text-slate-600">
                      Saat ini belum ada driver yang berstatus online — menampilkan driver siaga. Begitu ada driver online, mereka otomatis tampil paling atas.
                    </p>
                  )}
                  <div className="anim-stagger grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleHomeDrivers.map((d) => {
                      const badges = getDriverBadges(d);
                      const isOnline = Boolean(d.is_effectively_online);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedDriver(d)}
                          className={`surface-card anim-card-press flex h-full min-w-0 flex-col justify-between gap-3 rounded-2xl border bg-white p-4 text-left ${
                            !isOnline
                              ? 'border-slate-200/70 opacity-80'
                              : badges.isAdminRecommended
                                ? 'border-[#f7ca14] bg-[#fffdf4]'
                                : 'border-slate-200/80'
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14]">
                              {d.avatar_url ? (
                                <img
                                  src={d.avatar_url}
                                  alt={d.full_name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full rounded-xl object-cover"
                                />
                              ) : (
                                (d.full_name || 'D').charAt(0).toUpperCase()
                              )}
                              <span
                                title={isOnline ? 'Online' : 'Offline'}
                                className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                                  isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex min-w-0 items-center justify-between gap-1.5">
                                <div className="flex min-w-0 items-center gap-1 text-sm font-extrabold text-[#022638]">
                                  <span className="truncate">{formatDisplayName(d.full_name)}</span>
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                                </div>
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                                    isOnline
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {isOnline ? 'Online' : 'Off'}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-slate-500">{d.vehicle_info || 'Driver UNNES'}</p>
                              <div className="min-h-[20px]">
                                <VerificationBadges profile={d} completedCount={d.completed_count || 0} compact />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#fff6cf] px-2 py-0.5 font-bold text-[#755800]">
                              <Star className="h-3 w-3 fill-[#f7ca14] text-[#d4a400]" />
                              <span className="num">{Number(d.rating_avg || 5).toFixed(1)}</span>
                              {Number(d.rating_count || 0) > 0 && (
                                <span className="font-medium text-[#755800]/75">({d.rating_count})</span>
                              )}
                            </span>
                            <span className="num truncate font-semibold text-slate-500">
                              {d.completed_count || 0} selesai · ulasan
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="anim-panel space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#022638]">Pesanan saya ({myOrders.length})</h2>
              <button
                type="button"
                onClick={() => openCreateWithCheck('anjem')}
                className="anim-press h-9 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14]"
              >
                + Pesan baru
              </button>
            </div>
            {myOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                Belum ada riwayat pesanan.
              </div>
            ) : (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                {myOrders.map((o) => {
                  const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                  const pm = PAYMENT_STATUS_META[o.payment_status] || PAYMENT_STATUS_META.unpaid;
                  return (
                    <div
                      key={o.id}
                      className="card-hover flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(o.id)}
                        className="w-full min-w-0 space-y-2.5 text-left"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e9eff6] px-2 py-0.5 text-[10px] font-bold text-[#0a3566]">
                              {o.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                              {o.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                            </span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>{st.label}</span>
                          </div>
                          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.color}`}>{pm.label}</span>
                        </div>

                        <div className="relative pl-5 text-xs">
                          <span className="absolute bottom-2 left-[5px] top-2.5 border-l border-dashed border-slate-300" aria-hidden="true" />
                          <div className="relative pb-1">
                            <span className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-[#0a3566] ring-2 ring-white" aria-hidden="true" />
                            <p className="break-words font-extrabold text-[#022638]">{o.pickup_detail}</p>
                          </div>
                          <div className="relative">
                            <span className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-[#f7ca14] ring-2 ring-white" aria-hidden="true" />
                            <p className="break-words font-bold text-slate-700">{o.dropoff_detail}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                          <span className="min-w-0 truncate">
                            {fmtDateRelative(o.created_at)}
                            {o.driver_name ? <> · <strong className="text-emerald-700">{formatDisplayName(o.driver_name)}</strong></> : ''}
                          </span>
                          <strong className="num shrink-0 text-sm font-extrabold text-[#0a3566]">{fmtRp(o.total_price)}</strong>
                        </div>
                      </button>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleRepeatOrder(o)}
                          className="anim-press inline-flex h-8 items-center gap-1 rounded-lg bg-[#e9eff6] px-3 text-[11px] font-bold text-[#0a3566] hover:bg-[#dce6f2]"
                        >
                          <RotateCcw className="h-3 w-3" /> Pesan lagi
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(o.id)}
                          className="anim-press inline-flex h-8 items-center rounded-lg bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14]"
                        >
                          Detail
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <Suspense fallback={<LazyFallback />}>
        {activeTab === 'open_po' && (
          <OpenPoPanel
            profile={profile}
            initialPoolId={deepLinkPoId}
            initialSearch={poSearchSeed}
            onConsumeInitialPool={handleConsumeDeepLinkPo}
            onConsumeInitialSearch={() => setPoSearchSeed('')}
            onRequireWa={openWaGate}
            onOpenCountChange={setOpenPoCount}
            onToast={showToast}
          />
        )}

        {activeTab === 'arisan' && (
          <ArisanPanel
            profile={profile}
            initialGroupId={deepLinkArisanId}
            onConsumeInitialGroup={handleConsumeDeepLinkArisan}
            onRequireWa={openWaGate}
            onOpenCountChange={setOpenArisanCount}
            onToast={showToast}
          />
        )}

        {activeTab === 'driver' && (
          <DriverPanel
            profile={profile}
            orders={orders}
            recentlyTakenOrders={recentlyTakenOrders}
            soundEnabled={soundEnabled}
            penaltyLeftMs={penaltyLeftMs}
            onToggleSound={handleToggleSound}
            onDismissTakenOrder={handleDismissTakenOrder}
            onClearTakenOrders={handleClearTakenOrders}
            onSelectOrder={(o) => setSelectedOrderId(o.id)}
            onAcceptOrder={handleAcceptOrder}
            onRequireWa={openWaGate}
            onGoProfile={() => setActiveTab('profile')}
            onCreateOrder={(type) => openCreateWithCheck(type)}
            onToast={showToast}
            onToggleOnline={async (nextOnline) => {
              if (nextOnline && !hasValidWaPhone(profileRef.current)) {
                openWaGate('driver', async () => {
                  if (!isValidQrisPayload(profileRef.current?.qris_payload)) {
                    showToast('Upload ulang foto QRIS yang jelas di Profil agar QRIS Dinamis aktif sebelum Online.', 'warning');
                    setActiveTab('profile');
                    return;
                  }
                  await handleUpdateProfile(profileRef.current.id, { is_online: true });
                  showToast('Status driver: Online.', 'success');
                });
                return;
              }
              if (nextOnline && !isValidQrisPayload(profileRef.current?.qris_payload)) {
                showToast('QRIS Dinamis belum valid! Upload ulang foto QRIS yang jelas di menu Profil sebelum Online.', 'error');
                setActiveTab('profile');
                return;
              }
              await handleUpdateProfile(profile.id, { is_online: nextOnline });
              showToast(nextOnline ? 'Status driver: Online.' : 'Status driver: Offline.');
            }}
          />
        )}

        {activeTab === 'admin' && profile.role === 'admin' && (
          <AdminPanel
            profile={profile}
            profiles={profiles}
            zones={zones}
            orders={orders}
            totalOrdersCount={totalOrdersCount}
            totalProfilesCount={totalProfilesCount}
            announcements={announcements}
            onlineCount={onlineCount}
            onUpdateProfile={handleUpdateProfile}
            onUpdateZone={handleUpdateZone}
            onSelectOrder={(o) => setSelectedOrderId(o.id)}
            onCreateAnnouncement={handleCreateAnnouncement}
            onToggleAnnouncement={handleToggleAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            onRefreshUpdates={refreshUpdatesData}
            loadingSettings={loadingSettings}
            onLoadingSettingsChange={setLoadingSettings}
            onToast={showToast}
          />
        )}

        {activeTab === 'menfess' && (
          <MenfessPanel onToast={showToast} />
        )}

        {activeTab === 'profile' && (
          <ProfilePanel
            profile={profile}
            profiles={profiles}
            savedPlaces={savedPlaces}
            orders={orders}
            totalParticipants={Math.max(totalProfilesCount || 0, profiles.length || 0)}
            onSavedPlacesChange={setSavedPlaces}
            onUpdateProfile={handleUpdateProfile}
            onOpenQna={() => navigatePath('/qna')}
            onOpenPatchNotes={() => setPatchNotesOpen(true)}
            onOpenSupport={() => setSupportOpen(true)}
            onGoDriver={() => setActiveTab('driver')}
            onGoOrders={() => setActiveTab('orders')}
            onCreateOrder={(type) => openCreateWithCheck(type)}
            onToast={showToast}
          />
        )}
        </Suspense>
        </div>
      </main>

      <PatchNotesModal
        open={patchNotesOpen}
        notes={patchNotes}
        loading={patchNotesLoading}
        focusVersion={patchNotesFocusVersion}
        onClose={() => {
          setPatchNotesOpen(false);
          setPatchNotesFocusVersion('');
        }}
      />

      <SupportOwnerModal
        open={supportOpen}
        profile={profile}
        onClose={() => setSupportOpen(false)}
      />

      {createOpen && (
        <Suspense fallback={null}>
          <CreateOrderModal
            open={createOpen}
            initialType={createType}
            initialOrder={repeatOrder}
            zones={zones}
            profile={profile}
            savedPlaces={savedPlaces}
            onSavedPlacesChange={setSavedPlaces}
            onOpenPo={({ poolId = '', search = '' } = {}) => {
              setCreateOpen(false);
              setRepeatOrder(null);
              if (poolId) setDeepLinkPoId(poolId);
              if (search) setPoSearchSeed(search);
              setActiveTab('open_po');
            }}
            onClose={() => { setCreateOpen(false); setRepeatOrder(null); }}
            onSubmit={handleCreateOrder}
            onToast={showToast}
          />
        </Suspense>
      )}

      {selectedOrder && (
        <Suspense fallback={null}>
          <OrderDetailModal
            order={selectedOrder}
            allOrders={orders}
            profile={profile}
            profiles={profiles}
            loadingSettings={loadingSettings}
            favoriteDriverIds={favoriteDriverIds}
            onToggleFavoriteDriver={handleToggleFavoriteDriver}
            onClose={() => setSelectedOrderId(null)}
            onAcceptOrder={handleAcceptOrder}
            onUpdateOrder={handleUpdateOrder}
            onApplyPenalty={handleApplyCancelPenalty}
            onRepeatOrder={handleRepeatOrder}
            onToast={showToast}
          />
        </Suspense>
      )}

      {logoutOpen && (
        <div
          className="anim-fade fixed inset-0 z-[100] flex items-end justify-center bg-[#022638]/55 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[3px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !logoutBusy) setLogoutOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            className="anim-dialog w-full max-w-sm space-y-4 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 text-[#022638] shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <h2 id="logout-title" className="text-base font-extrabold leading-snug text-[#022638]">
                  Keluar dari Nesstip?
                </h2>
                <p className="text-xs leading-relaxed text-slate-500">
                  Sesi perangkat ini akan diakhiri. Pesanan, riwayat, dan pengaturan profilmu tetap aman.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-[#f8fafc] px-3.5 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={formatDisplayName(profile.full_name)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  formatDisplayName(profile.full_name).charAt(0).toUpperCase()
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-extrabold text-[#022638]">
                  {formatDisplayName(profile.full_name)}
                </div>
                <div className="truncate text-[11px] text-slate-500">{profile.email}</div>
              </div>
            </div>

            <div className="flex gap-2.5 pt-0.5">
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => setLogoutOpen(false)}
                className="anim-press h-11 flex-1 rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Tetap masuk
              </button>
              <button
                type="button"
                disabled={logoutBusy}
                onClick={handleSignOut}
                className="anim-press h-11 flex-1 rounded-2xl bg-rose-600 text-xs font-extrabold text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700 disabled:opacity-60"
              >
                {logoutBusy ? 'Keluar...' : 'Ya, keluar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedDriver && (
        <Suspense fallback={null}>
          <DriverDetailModal
            driver={selectedDriver}
            orders={orders}
            isFavorite={Boolean(selectedDriver && favoriteDriverIds.includes(selectedDriver.id))}
            onToggleFavorite={handleToggleFavoriteDriver}
            onOrderNow={(type) => openCreateWithCheck(type)}
            onClose={() => setSelectedDriver(null)}
          />
        </Suspense>
      )}

      {waModalMounted && (
        <Suspense fallback={null}>
          <WaRequiredModal
            open={waGate.open}
            initialPhone={profile.phone || ''}
            context={waGate.context}
            onSave={handleSaveWaPhone}
            onClose={() => {
              waGateActionRef.current = null;
              setWaGate({ open: false, context: 'general' });
            }}
            onExited={() => setWaModalMounted(false)}
          />
        </Suspense>
      )}

      {tutorialStudioOpen && (
        <Suspense fallback={null}>
          <TutorialStudioModal
            open={tutorialStudioOpen}
            initialTrack="customer"
            onClose={() => setTutorialStudioOpen(false)}
            onStartOrder={() => openCreateWithCheck('anjem')}
            onOpenProfile={() => setActiveTab('profile')}
            onStartLiveTour={() => setHomeTourOpen(true)}
          />
        </Suspense>
      )}

      <GuidedTour
        open={homeTourOpen}
        steps={HOME_TOUR_STEPS}
        storageKey="nesstip_tour_home_v1"
        title="Tur Beranda Nesstip"
        onClose={() => setHomeTourOpen(false)}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
export default App;
