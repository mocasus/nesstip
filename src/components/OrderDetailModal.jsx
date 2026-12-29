import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bike,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Heart,
  LocateFixed,
  Lock,
  MessageCircle,
  Navigation,
  Phone,
  QrCode,
  ReceiptText,
  RotateCcw,
  Send,
  Share2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import { getInlineSearchTheme } from '../data/loadingThemes';
import {
  buildCsWaUrl,
  buildWaUrl,
  estimateEtaMinutes,
  extractGmapsUrl,
  fmtDateRelative,
  fmtRp,
  fmtSchedule,
  fmtTime,
  getCustomerCancelWaitSec,
  getCustomerRatingStats,
  getDriverBadges,
  getOrderHandshakeCode,
  MAX_CUSTOMER_DAILY_CANCELS,
  MIN_CUSTOMER_CANCEL_LABEL,
  MIN_CUSTOMER_CANCEL_MS,
  OPEN_ORDER_REMINDER_MS,
  ORDER_STATUS_META,
  parseGmapsCoords,
  PAYMENT_STATUS_META,
  resolveGmapsInput
} from '../data/unnes';
import { getGeoErrorInfo } from '../lib/geo';
import {
  createOrderReport,
  fetchCustomerPublicStats,
  fetchOrderCounterpartyContact,
  fetchOrderMessages,
  recordCustomerDailyCancelCooldown,
  sendConfirmDoneWaReminder,
  sendOrderMessage,
  triggerOpenOrderReminder,
  uploadImage
} from '../lib/nesstipApi';
import { scanReceiptTotalFromFile } from '../lib/receiptOcr';
import {
  buildDynamicQris,
  getEnvDefaultQrisPayload,
  isValidQrisPayload,
  renderQrDataUrl
} from '../lib/qris';
import { supabase } from '../lib/supabase';
import { ActionConfirmDialog } from './ActionConfirmDialog';
import { GeoHelpNotice } from './GeoHelpNotice';
import { LdrsLoader } from './LoadingScreen';
import { SlidingSegmented } from './SlidingSegmented';
import { UnnesMapPicker } from './UnnesMapPicker';
import { VerificationBadges } from './VerificationBadges';
import { WhatsAppIcon } from './WhatsAppIcon';

function getQuickTemplates({ isCustomer, isJastip }) {
  if (isCustomer) {
    return isJastip
      ? [
          'Halo kak, pesanan jastipnya sudah diproses?',
          'Boleh info total akhirnya ya kak?',
          'Sudah saya transfer via QRIS ya kak',
          'Patokan titik antar di dekat...',
          'Makasih banyak ya kak!'
        ]
      : [
          'Halo kak, saya sudah di titik jemput ya',
          'Patokan posisi saya di dekat...',
          'Sudah saya transfer via QRIS ya kak',
          'Sebentar ya kak, lagi jalan keluar',
          'Makasih banyak ya kak!'
        ];
  }
  return isJastip
    ? [
        'Siap kak, order diterima — lagi aku belikan ya',
        'Kak, salah satu item habis. Mau ganti apa?',
        'Sudah dibeli ya kak, total akhir sudah aku update',
        'Otw antar ke lokasimu sekarang ya',
        'Sudah sampai titik antar ya kak, makasih!'
      ]
    : [
        'Siap kak, order diterima — aku otw jemput ya',
        'Sudah sampai titik jemput kak, posisinya di mana?',
        'Maaf agak ramai di jalan, tunggu sebentar ya',
        'Sudah sampai tujuan ya kak, makasih!'
      ];
}

const DRIVER_NO_PENALTY_REASONS = [
  'Toko / tempat tutup',
  'Order lama / sudah tak berlaku',
  'Barang / menu habis semua',
  'Pemesan tak merespons / minta batal'
];

const RATING_LABELS = {
  1: 'Perlu evaluasi',
  2: 'Kurang',
  3: 'Cukup',
  4: 'Bagus',
  5: 'Mantap!'
};

const CUSTOMER_REVIEW_CHIPS = ['Ramah', 'Cepat', 'Aman', 'Tepat waktu', 'Komunikatif'];
const DRIVER_REVIEW_CHIPS = ['Ramah', 'Respon cepat', 'Alamat jelas', 'Tepat waktu', 'Bayar lancar'];

function fmtPrettyWa(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  const local = digits.startsWith('62') ? `0${digits.slice(2)}` : digits;
  if (local.length >= 10) {
    return `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`;
  }
  return local;
}

const STEPS = [
  { id: 'open', label: 'Mencari' },
  { id: 'accepted', label: 'Diterima' },
  { id: 'heading', label: 'Otw' },
  { id: 'in_progress', label: 'Jalan' },
  { id: 'completed', label: 'Selesai' }
];

export function OrderDetailModal({
  order,
  allOrders = [],
  profile,
  profiles = [],
  loadingSettings,
  favoriteDriverIds = [],
  onToggleFavoriteDriver,
  onClose,
  onAcceptOrder,
  onUpdateOrder,
  onApplyPenalty,
  onRepeatOrder,
  onToast
}) {
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [ratingVal, setRatingVal] = useState(order?.rating || 5);
  const [ratingHover, setRatingHover] = useState(0);
  const [reviewText, setReviewText] = useState(order?.review || '');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [custRatingVal, setCustRatingVal] = useState(order?.customer_rating || 5);
  const [custRatingHover, setCustRatingHover] = useState(0);
  const [custReviewText, setCustReviewText] = useState(order?.customer_review || '');
  const [custRatingBusy, setCustRatingBusy] = useState(false);
  const [counterpartyLive, setCounterpartyLive] = useState(null);
  const [customerStatsLive, setCustomerStatsLive] = useState(null);
  const [resolvedLinkPickup, setResolvedLinkPickup] = useState(null);
  const [resolvedLinkDropoff, setResolvedLinkDropoff] = useState(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [searchNowMs, setSearchNowMs] = useState(() => Date.now());
  const [reminderNotice, setReminderNotice] = useState(Boolean(order?.open_reminder_sent_at));
  const remindedIdsRef = useRef(new Set());
  const [editFee, setEditFee] = useState(String(order?.service_fee || 0));
  const [editBudget, setEditBudget] = useState(String(order?.item_budget || 0));
  const [savingFee, setSavingFee] = useState(false);
  const [customQrisOpen, setCustomQrisOpen] = useState(false);
  const [customQrisVal, setCustomQrisVal] = useState(String(order?.total_price || 0));
  const [customQrisNote, setCustomQrisNote] = useState('');
  const [customQrisBusy, setCustomQrisBusy] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrResult, setOcrResult] = useState(null);
  const [showReceiptFullscreen, setShowReceiptFullscreen] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [sharingLive, setSharingLive] = useState(false);
  const [geoInfo, setGeoInfo] = useState(null);
  const [showWaTemplates, setShowWaTemplates] = useState(false);
  const [showProofFullscreen, setShowProofFullscreen] = useState(false);
  const [cancelWaitSec, setCancelWaitSec] = useState(() => getCustomerCancelWaitSec(order));
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Order fiktif / troll');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [priceCancelOpen, setPriceCancelOpen] = useState(false);
  const [priceCancelReason, setPriceCancelReason] = useState('Ongkir terlalu tinggi');
  const [priceCancelNote, setPriceCancelNote] = useState('');
  const [priceCancelCd, setPriceCancelCd] = useState(5);
  const [priceCancelBusy, setPriceCancelBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmRemindBusy, setConfirmRemindBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);
  const [copiedPlate, setCopiedPlate] = useState(false);
  const [copiedRoute, setCopiedRoute] = useState(false);
  const [qrisPulse, setQrisPulse] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [unreadChat, setUnreadChat] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const prevStatusRef = useRef(order?.status);
  const liveWatchRef = useRef(null);
  const lastLivePushRef = useRef(0);
  const msgInputRef = useRef(null);
  const bodyScrollRef = useRef(null);
  const chatScrollRef = useRef(null);
  const qrisSectionRef = useRef(null);
  const initialChatLoadedRef = useRef(false);

  const isCustomer = order?.customer_id === profile?.id;
  const isAssignedDriver = Boolean(order?.driver_id && order.driver_id === profile?.id);
  const isAdmin = profile?.role === 'admin';
  // Admin yang sedang MEMESAN sebagai customer TIDAK boleh melihat tombol driver (Otw/Selesai/Total akhir/Lunas)
  const isActingDriver = isAssignedDriver || (isAdmin && !isCustomer);
  const canDrive = (profile?.driver_status === 'approved' || isAdmin) && order?.status === 'open' && !isCustomer;
  const canChat = isCustomer || isAssignedDriver || isAdmin;
  const chatClosed = order?.status === 'completed' || order?.status === 'cancelled';

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = order?.status;
    if (order?.status === 'completed' && prev && prev !== 'completed') {
      setCelebrate(true);
      const t = setTimeout(() => setCelebrate(false), 3200);
      return () => clearTimeout(t);
    }
    if (order?.status !== 'completed') setCelebrate(false);
    return undefined;
  }, [order?.id, order?.status]);

  useEffect(() => {
    if (!order?.id || !supabase) return undefined;
    setRatingVal(order.rating || 5);
    setReviewText(order.review || '');
    setCustRatingVal(order.customer_rating || 5);
    setCustReviewText(order.customer_review || '');
    setReminderNotice(Boolean(order.open_reminder_sent_at));
    setEditFee(String(order.service_fee || 0));
    setEditBudget(String(order.item_budget || 0));
    fetchOrderMessages(order.id).then(setMessages).catch(() => {});

    const channel = supabase
      .channel(`order-chat:${order.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `order_id=eq.${order.id}` },
        (payload) => {
          if (!payload.new) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === payload.new.id)) return prev;
            if (payload.new.sender_id !== profile?.id && activeTabRef.current !== 'chat') {
              setUnreadChat((c) => c + 1);
            }
            return [...prev, payload.new];
          });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [order?.id]);

  // 5-minute (300s) cooldown before customer can cancel ANY active order (anti-troll)
  useEffect(() => {
    if (
      !order?.id ||
      !isCustomer ||
      !['open', 'accepted', 'heading', 'in_progress'].includes(order.status)
    ) {
      setCancelWaitSec(0);
      return undefined;
    }
    const calcLeft = () => getCustomerCancelWaitSec(order);
    setCancelWaitSec(calcLeft());
    const t = setInterval(() => {
      const left = calcLeft();
      setCancelWaitSec(left);
      if (left <= 0) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
  }, [order?.id, order?.created_at, order?.status, isCustomer]);

  const fmtCancelWait = (sec) => {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    if (m > 0) return `${m}m ${String(r).padStart(2, '0')}d`;
    return `${r} dtk`;
  };

  // 5-second confirmation countdown inside the "Harga tidak cocok" cancel dialog
  useEffect(() => {
    if (!priceCancelOpen) return undefined;
    setPriceCancelCd(5);
    const t = setInterval(() => {
      setPriceCancelCd((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [priceCancelOpen]);

  // Reset modal scroll & local UI state whenever switching orders
  useEffect(() => {
    if (!order?.id) return;
    setAvatarErr(false);
    setCopiedPlate(false);
    setQrisPulse(false);
    setShowWaTemplates(false);
    setUnreadChat(0);
    if (order.driver_id && order.payment_method === 'qris' && order.payment_status === 'rejected' && order.customer_id === profile?.id) {
      setActiveTab('payment');
    } else {
      setActiveTab('overview');
    }
    initialChatLoadedRef.current = false;
    if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
  }, [order?.id]);

  // Keep chat scrolled to bottom and clear unread badge when switching to Chat tab
  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadChat(0);
      requestAnimationFrame(() => {
        const el = chatScrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } else if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  // Live 1s timer & auto-reminder trigger saat customer menunggu driver (> 10 menit)
  useEffect(() => {
    if (!order?.id || !isCustomer || order.status !== 'open') return undefined;
    const tick = () => {
      const now = Date.now();
      setSearchNowMs(now);
      const refMs = new Date(order.scheduled_at || order.created_at || 0).getTime();
      if (
        refMs > 0 &&
        !Number.isNaN(refMs) &&
        now - refMs >= OPEN_ORDER_REMINDER_MS &&
        !order.open_reminder_sent_at &&
        !remindedIdsRef.current.has(order.id)
      ) {
        remindedIdsRef.current.add(order.id);
        triggerOpenOrderReminder(order.id).then((res) => {
          if (res?.ok && !res?.result?.skipped) {
            setReminderNotice(true);
            onToast?.('Pengingat otomatis dikirim ke driver online.', 'info');
          }
        });
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [order?.id, order?.status, order?.created_at, order?.scheduled_at, order?.open_reminder_sent_at, isCustomer, onToast]);

  // Keep relative GPS freshness label accurate while modal stays open
  useEffect(() => {
    if (!order?.id) return undefined;
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, [order?.id]);

  // Lock background page scroll while modal is open (mobile-friendly)
  useEffect(() => {
    if (!order?.id || typeof document === 'undefined') return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [order?.id]);

  // Escape key closes topmost dialog first
  useEffect(() => {
    if (!order?.id) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (confirmAction) return; // handled by ActionConfirmDialog
      if (reportOpen) {
        if (!reportBusy) setReportOpen(false);
        return;
      }
      if (priceCancelOpen) {
        if (!priceCancelBusy) setPriceCancelOpen(false);
        return;
      }
      if (showReceiptFullscreen) {
        setShowReceiptFullscreen(false);
        return;
      }
      if (showProofFullscreen) {
        setShowProofFullscreen(false);
        return;
      }
      onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [order?.id, confirmAction, reportOpen, reportBusy, priceCancelOpen, priceCancelBusy, showReceiptFullscreen, showProofFullscreen, onClose]);

  // Scroll ONLY the inner chat container (never hijack outer modal body scroll!)
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (messages.length === 0) return;
    if (!initialChatLoadedRef.current) {
      initialChatLoadedRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (liveWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(liveWatchRef.current);
        liveWatchRef.current = null;
      }
    };
  }, [order?.id]);

  const stopLiveShare = () => {
    if (liveWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(liveWatchRef.current);
      liveWatchRef.current = null;
    }
    setSharingLive(false);
  };

  const toggleLiveShare = () => {
    if (!order) return;
    if (sharingLive) {
      stopLiveShare();
      onToast?.('Berbagi lokasi live dihentikan.');
      return;
    }
    if (!navigator.geolocation || !window.isSecureContext) {
      setGeoInfo(getGeoErrorInfo(null));
      return;
    }
    setGeoInfo(null);
    setSharingLive(true);
    onToast?.('Mengirim lokasi live ke driver...');
    liveWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastLivePushRef.current < 5000) return;
        lastLivePushRef.current = now;
        onUpdateOrder(order.id, {
          customer_live_lat: pos.coords.latitude,
          customer_live_lng: pos.coords.longitude,
          customer_live_updated_at: new Date().toISOString()
        }).catch(() => {});
      },
      (err) => {
        stopLiveShare();
        setGeoInfo(getGeoErrorInfo(err));
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  };

  const dynamicQris = useMemo(() => {
    if (!order || order.payment_method !== 'qris') return null;
    const basePayload =
      (order.driver_qris_payload && isValidQrisPayload(order.driver_qris_payload)
        ? order.driver_qris_payload
        : getEnvDefaultQrisPayload());
    if (!basePayload || !isValidQrisPayload(basePayload)) return null;
    try {
      const built = buildDynamicQris(basePayload, order.total_price);
      const dataUrl = renderQrDataUrl(built.payload, 7, 4);
      return { dataUrl, merchantName: built.merchantName, amount: order.total_price };
    } catch {
      return null;
    }
  }, [order]);

  useEffect(() => {
    setCustomQrisVal(String(order?.total_price || 0));
  }, [order?.id, order?.total_price]);

  const counterpartyId = order ? (isCustomer ? order.driver_id : order.customer_id) : null;
  const isWaHiddenAfterDone = order?.status === 'completed' && !isAdmin;
  const canViewCounterpartyWa = Boolean(
    order?.driver_id &&
    (isAdmin
      ? ['accepted', 'heading', 'in_progress', 'completed'].includes(order?.status)
      : ['accepted', 'heading', 'in_progress'].includes(order?.status)) &&
    (isCustomer || isAssignedDriver || isAdmin)
  );

  useEffect(() => {
    if (!order?.id || !canViewCounterpartyWa || !counterpartyId) {
      setCounterpartyLive(null);
      return undefined;
    }
    let active = true;
    fetchOrderCounterpartyContact(order.id, counterpartyId).then((res) => {
      if (active && res) setCounterpartyLive(res);
    });
    return () => {
      active = false;
    };
  }, [order?.id, canViewCounterpartyWa, counterpartyId]);

  useEffect(() => {
    if (!order?.customer_id || isCustomer) {
      setCustomerStatsLive(null);
      return undefined;
    }
    let active = true;
    fetchCustomerPublicStats(order.customer_id).then((res) => {
      if (active && res) setCustomerStatsLive(res);
    });
    return () => {
      active = false;
    };
  }, [order?.customer_id, isCustomer, order?.customer_rating]);

  useEffect(() => {
    if (!order) {
      setResolvedLinkPickup(null);
      setResolvedLinkDropoff(null);
      return undefined;
    }
    let active = true;
    const hasSavedPickup = Number.isFinite(Number(order.pickup_lat)) && Number(order.pickup_lat) !== 0;
    const hasSavedDropoff = Number.isFinite(Number(order.dropoff_lat)) && Number(order.dropoff_lat) !== 0;
    const pUrl = !hasSavedPickup ? extractGmapsUrl(order.pickup_detail) : '';
    const dUrl = !hasSavedDropoff ? extractGmapsUrl(order.dropoff_detail) : '';

    if (pUrl) {
      resolveGmapsInput(order.pickup_detail).then((res) => {
        if (active && res?.lat != null && res?.lng != null) {
          setResolvedLinkPickup({ lat: Number(res.lat), lng: Number(res.lng), label: res.label || order.pickup_detail });
        }
      }).catch(() => {});
    } else {
      setResolvedLinkPickup(null);
    }

    if (dUrl) {
      resolveGmapsInput(order.dropoff_detail).then((res) => {
        if (active && res?.lat != null && res?.lng != null) {
          setResolvedLinkDropoff({ lat: Number(res.lat), lng: Number(res.lng), label: res.label || order.dropoff_detail });
        }
      }).catch(() => {});
    } else {
      setResolvedLinkDropoff(null);
    }

    return () => {
      active = false;
    };
  }, [order?.id, order?.pickup_detail, order?.dropoff_detail, order?.pickup_lat, order?.dropoff_lat]);

  if (!order) return null;

  const statusMeta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.open;
  const payMeta = PAYMENT_STATUS_META[order.payment_status] || PAYMENT_STATUS_META.unpaid;
  const currentStepIdx = Math.max(0, STEPS.findIndex((s) => s.id === order.status));
  const hasMapCoords =
    Number.isFinite(Number(order.pickup_lat)) &&
    Number.isFinite(Number(order.dropoff_lat)) &&
    Number(order.pickup_lat) !== 0;

  const hasLiveCustomer =
    Number.isFinite(Number(order.customer_live_lat)) &&
    Number.isFinite(Number(order.customer_live_lng)) &&
    Number(order.customer_live_lat) !== 0;

  const liveAgeMs =
    hasLiveCustomer && order.customer_live_updated_at
      ? Math.max(0, nowTick - new Date(order.customer_live_updated_at).getTime())
      : Infinity;
  const isLiveFresh = hasLiveCustomer && liveAgeMs <= 5 * 60 * 1000;
  const liveFreshLabel = hasLiveCustomer
    ? order.customer_live_updated_at
      ? isLiveFresh
        ? `Lokasi live aktif · ${fmtDateRelative(order.customer_live_updated_at)}`
        : `Lokasi terakhir · ${fmtDateRelative(order.customer_live_updated_at)} (${fmtTime(order.customer_live_updated_at)})`
      : 'Lokasi live tersedia'
    : '';

  const parsedPickupLink = !hasMapCoords ? (resolvedLinkPickup || parseGmapsCoords(order.pickup_detail)) : null;
  const parsedDropoffLink = !hasMapCoords ? (resolvedLinkDropoff || parseGmapsCoords(order.dropoff_detail)) : null;
  const rawPickupUrl = !hasMapCoords ? extractGmapsUrl(order.pickup_detail) : '';
  const rawDropoffUrl = !hasMapCoords ? extractGmapsUrl(order.dropoff_detail) : '';

  const effectivePickupPoint = hasMapCoords
    ? { lat: Number(order.pickup_lat), lng: Number(order.pickup_lng), label: order.pickup_detail }
    : parsedPickupLink
      ? { lat: Number(parsedPickupLink.lat), lng: Number(parsedPickupLink.lng), label: parsedPickupLink.label || order.pickup_detail }
      : Number.isFinite(Number(order.pickup_lat)) && Number(order.pickup_lat) !== 0
        ? { lat: Number(order.pickup_lat), lng: Number(order.pickup_lng), label: order.pickup_detail }
        : hasLiveCustomer
          ? { lat: Number(order.customer_live_lat), lng: Number(order.customer_live_lng), label: order.pickup_detail }
          : null;

  const effectiveDropoffPoint = hasMapCoords
    ? { lat: Number(order.dropoff_lat), lng: Number(order.dropoff_lng), label: order.dropoff_detail }
    : parsedDropoffLink
      ? { lat: Number(parsedDropoffLink.lat), lng: Number(parsedDropoffLink.lng), label: parsedDropoffLink.label || order.dropoff_detail }
      : Number.isFinite(Number(order.dropoff_lat)) && Number(order.dropoff_lat) !== 0
        ? { lat: Number(order.dropoff_lat), lng: Number(order.dropoff_lng), label: order.dropoff_detail }
        : null;

  const hasAnyRouteCoords = Boolean(effectivePickupPoint && effectiveDropoffPoint);

  const gmapsUrl = hasLiveCustomer && isActingDriver && !effectiveDropoffPoint
    ? `https://www.google.com/maps/dir/?api=1&destination=${order.customer_live_lat},${order.customer_live_lng}`
    : hasAnyRouteCoords
      ? `https://www.google.com/maps/dir/?api=1&origin=${effectivePickupPoint.lat},${effectivePickupPoint.lng}&destination=${effectiveDropoffPoint.lat},${effectiveDropoffPoint.lng}`
      : effectiveDropoffPoint
        ? `https://www.google.com/maps/dir/?api=1&destination=${effectiveDropoffPoint.lat},${effectiveDropoffPoint.lng}`
        : rawDropoffUrl || rawPickupUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.pickup_detail}, UNNES Sekaran Semarang`)}`;

  const needsQrisPayment =
    order.payment_method === 'qris' &&
    order.payment_status !== 'paid' &&
    order.status !== 'cancelled';

  const unpaidFinishNote =
    order.payment_method === 'qris' && order.payment_status !== 'paid'
      ? ' Perhatian: status pembayaran masih Belum bayar — pastikan dana sudah diterima sebelum menutup pesanan.'
      : '';

  const showPostAcceptTabs = Boolean(order.driver_id) || (isAdmin && !isCustomer && order.status !== 'open') || messages.length > 0;
  const effectiveTab = showPostAcceptTabs ? activeTab : 'overview';

  const jumpToQris = () => {
    if (showPostAcceptTabs) {
      setActiveTab('payment');
      setQrisPulse(false);
      requestAnimationFrame(() => setQrisPulse(true));
      setTimeout(() => setQrisPulse(false), 1600);
      return;
    }
    if (!qrisSectionRef.current) return;
    qrisSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setQrisPulse(false);
    requestAnimationFrame(() => setQrisPulse(true));
    setTimeout(() => setQrisPulse(false), 1900);
  };

  const counterpartyFromList = counterpartyId ? profiles.find((p) => p.id === counterpartyId) : null;
  const counterparty = counterpartyLive?.phone
    ? { ...counterpartyFromList, ...counterpartyLive }
    : (counterpartyFromList || counterpartyLive || null);
  const counterpartyPhone = canViewCounterpartyWa ? String(counterparty?.phone || '').trim() : '';
  const counterpartyPhonePretty = fmtPrettyWa(counterpartyPhone);

  const waUrl = canViewCounterpartyWa && counterpartyPhone
    ? buildWaUrl(
        counterpartyPhone,
        `Halo ${counterparty?.full_name || ''}, terkait order Nesstip (${order.pickup_detail} → ${order.dropoff_detail}).`
      )
    : '';

  const isJastipAwaitingTotal =
    order.service_type === 'jastip' &&
    order.payment_status !== 'paid' &&
    order.status !== 'cancelled' &&
    !(Number(order.item_budget) > 0) &&
    !order.receipt_url;

  const handleCopyPhone = async () => {
    if (!counterpartyPhone) return;
    try {
      await navigator.clipboard?.writeText(counterpartyPhonePretty || counterpartyPhone);
      setCopiedPhone(true);
      onToast?.('Nomor WhatsApp disalin.', 'success');
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      onToast?.('Gagal menyalin nomor WhatsApp.', 'error');
    }
  };

  const sendChatText = async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean || sending || chatClosed) return;
    setSending(true);
    try {
      const sent = await sendOrderMessage({ orderId: order.id, sender: profile, body: clean });
      if (sent) {
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      }
      setMsgText('');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengirim pesan.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    await sendChatText(msgText);
  };

  const quickTemplates = getQuickTemplates({
    isCustomer,
    isJastip: order.service_type === 'jastip'
  });

  const handleTemplateTap = (tpl) => {
    if (tpl.endsWith('...')) {
      setMsgText(tpl.replace(/\.\.\.$/, ' '));
      msgInputRef.current?.focus();
      return;
    }
    void sendChatText(tpl);
  };

  const handleUploadProof = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage('payment-proofs', file, `proof-${order.id}`);
      await onUpdateOrder(order.id, {
        payment_proof_url: url,
        payment_status: 'pending_verification'
      });
      onToast?.('Bukti transfer diunggah. Menunggu konfirmasi driver.');
    } catch (err) {
      onToast?.(err?.message || 'Gagal upload bukti transfer.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAccept = async () => {
    if (order.customer_id === profile.id) {
      onToast?.('Kamu tidak bisa mengambil pesanan sendiri.', 'error');
      return;
    }
    if (order.driver_id && order.driver_id !== profile.id) {
      onToast?.('Pesanan ini sudah diambil driver lain.', 'warning');
      return;
    }
    setAccepting(true);
    try {
      if (onAcceptOrder) {
        await onAcceptOrder(order);
      } else {
        const badges = getDriverBadges(profile);
        await onUpdateOrder(order.id, {
          driver_id: profile.id,
          driver_name: profile.full_name,
          driver_qris_url: profile.qris_url || '',
          driver_qris_payload: profile.qris_payload || '',
          driver_is_unnes_verified: badges.isUnnesVerified,
          driver_is_admin_recommended: badges.isAdminRecommended,
          status: 'accepted'
        });
        onToast?.('Order berhasil diambil!', 'success');
      }
    } catch (err) {
      if (!onAcceptOrder) {
        onToast?.(err?.message || 'Pesanan sudah diambil driver lain atau gagal diperbarui.', 'error');
      }
    } finally {
      setAccepting(false);
    }
  };

  const handleMutualComplete = async (actor) => {
    const nextCust = actor === 'customer' ? true : Boolean(order.customer_confirmed_done);
    const nextDrv = actor === 'driver' ? true : Boolean(order.driver_confirmed_done);
    const bothDone = nextCust && nextDrv;
    const patch = {
      ...(actor === 'customer' ? { customer_confirmed_done: true } : { driver_confirmed_done: true }),
      ...(bothDone ? { status: 'completed' } : {})
    };
    await onUpdateOrder(order.id, patch);
    if (bothDone) {
      setCelebrate(true);
      onToast?.('Kedua pihak konfirmasi — pesanan selesai!', 'success');
    } else {
      onToast?.(
        actor === 'customer'
          ? 'Menunggu konfirmasi selesai dari driver.'
          : 'Menunggu konfirmasi selesai dari customer.',
        'info'
      );
    }
  };

  const openConfirm = (cfg) => setConfirmAction(cfg);

  const runConfirmAction = async () => {
    if (!confirmAction?.run) return;
    setActionBusy(true);
    try {
      await confirmAction.run();
      setConfirmAction(null);
    } catch (err) {
      onToast?.(err?.message || 'Aksi gagal diproses.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const driverProfileObj = order.driver_id ? profiles.find((p) => p.id === order.driver_id) : null;
  const driverRatingAvg = Number(driverProfileObj?.rating_avg || 0);
  const driverCompletedCnt = Number(driverProfileObj?.completed_count || 0);
  const showDriverPhoto = Boolean(driverProfileObj?.avatar_url) && !avatarErr;
  const custConfirmed = Boolean(order.customer_confirmed_done);
  const drvConfirmed = Boolean(order.driver_confirmed_done);
  const showCompletedHero = order.status === 'completed';

  const handleCopyPlate = async () => {
    const text = driverProfileObj?.vehicle_info;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPlate(true);
      onToast?.('Info kendaraan disalin.', 'success');
      setTimeout(() => setCopiedPlate(false), 1800);
    } catch {
      onToast?.('Gagal menyalin info kendaraan.', 'error');
    }
  };

  const qrisCard = order.payment_method === 'qris' ? (
    <div
      ref={qrisSectionRef}
      className={`space-y-3 rounded-2xl border border-[#0a3566]/15 bg-white p-4 shadow-sm transition-shadow duration-200 ${
        qrisPulse ? 'qris-focus-ring border-[#f7ca14]' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#022638]">
          <QrCode className="h-4 w-4 text-[#0a3566]" />
          {dynamicQris ? 'QRIS Dinamis (Nominal Terkunci)' : 'Pembayaran QRIS'}
        </h3>
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${payMeta.color}`}>
          {payMeta.label}
        </span>
      </div>

      {isJastipAwaitingTotal ? (
        <div className="space-y-3 rounded-2xl border border-amber-300 bg-[#fffdf2] p-4 text-left">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ReceiptText className="h-5 w-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h4 className="text-xs font-extrabold text-[#022638]">
                {isActingDriver
                  ? 'Totalin semua belanjaan dulu sebelum customer bayar'
                  : 'Menunggu driver totalin semua harga'}
              </h4>
              <p className="text-[11px] leading-relaxed text-[#6b5000]">
                {isActingDriver ? (
                  <>
                    QRIS untuk customer <strong>sengaja dikunci</strong> sampai kamu upload foto struk atau mengisi nominal <strong>Belanja struk</strong> lalu klik <strong>Simpan total</strong> di atas.
                  </>
                ) : (
                  <>
                    QRIS sengaja dikunci dulu agar kamu tidak transfer ongkos jasa saja sebelum semua harga barang + jasa dihitung penuh. QRIS nominal pas akan otomatis muncul setelah driver menyimpan total belanja.
                  </>
                )}
              </p>
            </div>
          </div>
          {isCustomer && (
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className="anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-3 text-xs font-extrabold text-[#f7ca14]"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Tanya total belanja lewat Chat
            </button>
          )}
        </div>
      ) : dynamicQris ? (
        <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-slate-200 bg-[#f5f7fa] p-4 text-center">
          <div className="rounded-2xl bg-white p-3 shadow-sm">
            <img
              src={dynamicQris.dataUrl}
              alt={`QRIS Dinamis ${fmtRp(dynamicQris.amount)}`}
              className="h-48 w-48 object-contain"
            />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">{dynamicQris.merchantName}</div>
            <div className="num text-xl font-extrabold text-[#0a3566]">{fmtRp(dynamicQris.amount)}</div>
            <p className="text-[11px] text-slate-500">Nominal otomatis terisi saat dipindai di DANA, GoPay, OVO, m-Banking.</p>
          </div>
          <a
            href={dynamicQris.dataUrl}
            download={`QRIS-Nesstip-${order.id}.gif`}
            className="anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#0a3566]/20 bg-white px-3 text-xs font-bold text-[#0a3566] hover:bg-[#e9eff6]"
          >
            <Download className="h-3.5 w-3.5" /> Simpan gambar QRIS
          </a>

          {/* Satu pintu penyesuaian nominal — tanpa form dobel */}
          {order.payment_status !== 'paid' && order.status !== 'cancelled' && (isCustomer || isAssignedDriver || isAdmin) && (
            <button
              type="button"
              onClick={() => {
                setCustomQrisVal(String(order.total_price || 0));
                setCustomQrisOpen(true);
                const el = document.getElementById(`price-adjust-${order.id}`);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="anim-press inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0a3566] hover:bg-[#eef3f8]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Nominal beda? Sesuaikan di rincian tagihan</span>
            </button>
          )}
        </div>
      ) : order.driver_qris_url ? (
        <div className="space-y-1.5 text-center">
          <p className="mx-auto max-w-xs rounded-lg bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800">
            QRIS statis (order lama) — driver baru wajib memakai QRIS Dinamis nominal pas.
          </p>
          <img
            src={order.driver_qris_url}
            alt="QRIS Driver"
            className="mx-auto max-h-56 rounded-xl border border-slate-200 object-contain"
          />
          <p className="text-xs font-semibold text-slate-600">
            Transfer nominal tepat <strong className="num text-[#0a3566]">{fmtRp(order.total_price)}</strong>
          </p>
        </div>
      ) : (
        <p className="rounded-xl bg-[#fff9db] px-3 py-2 text-xs text-[#755800]">
          QRIS driver belum tersedia. Minta lewat chat atau tunggu driver mengunggah QRIS di menu Profil.
        </p>
      )}

      {order.payment_proof_url && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500">Bukti transfer terunggah:</span>
            <button
              type="button"
              onClick={() => setShowProofFullscreen(true)}
              className="anim-press inline-flex h-7 items-center gap-1 rounded-lg bg-[#0a3566] px-2.5 text-[11px] font-extrabold text-[#f7ca14]"
            >
              <Eye className="h-3.5 w-3.5" /> Tunjukkan ke driver
            </button>
          </div>
          <img
            src={order.payment_proof_url}
            alt="Bukti Transfer"
            onClick={() => setShowProofFullscreen(true)}
            className="max-h-52 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 object-contain"
          />
        </div>
      )}

      <div className="space-y-2">
        {isCustomer && !isJastipAwaitingTotal && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="anim-press inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#0a3566] bg-[#e9eff6] px-3 text-xs font-extrabold text-[#0a3566]">
              <Upload className="h-4 w-4 shrink-0" />
              <span className="truncate">{uploading ? 'Mengunggah...' : order.payment_proof_url ? 'Ganti bukti TF' : 'Upload bukti TF'}</span>
              <input type="file" accept="image/*" hidden disabled={uploading} onChange={handleUploadProof} />
            </label>
            {order.payment_status !== 'pending_verification' && (
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    title: 'Tandai sudah bayar langsung?',
                    description: 'Gunakan opsi ini jika kamu menunjukkan bukti transfer langsung di HP kepada driver. Driver tetap akan mengonfirmasi lunas.',
                    confirmLabel: 'Ya, sudah bayar',
                    tone: 'emerald',
                    run: () =>
                      onUpdateOrder(order.id, {
                        payment_status: 'pending_verification',
                        payment_claimed_at: new Date().toISOString()
                      }).then(() => onToast?.('Tercatat sudah bayar — tunjukkan bukti ke driver.', 'info'))
                  })
                }
                className="anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="truncate">Sudah bayar (cek HP)</span>
              </button>
            )}
          </div>
        )}

        {isActingDriver && order.payment_status === 'pending_verification' && (
          <div className="w-full space-y-2">
            {!order.payment_proof_url && (
              <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] font-semibold text-[#755800]">
                Customer mencentang <strong>Sudah bayar</strong> — cek bukti transfer langsung di HP customer sebelum menekan Lunas.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    title: 'Konfirmasi pembayaran lunas?',
                    description: `Pastikan dana sebesar ${fmtRp(order.total_price)} sudah benar-benar masuk.`,
                    confirmLabel: 'Ya, lunas',
                    tone: 'emerald',
                    run: () =>
                      onUpdateOrder(order.id, { payment_status: 'paid' }).then(() =>
                        onToast?.('Pembayaran dikonfirmasi lunas.', 'success')
                      )
                  })
                }
                className="anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
              >
                <CheckCircle2 className="h-4 w-4" /> Konfirmasi lunas
              </button>
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    title: 'Tolak bukti pembayaran?',
                    description: 'Status pembayaran akan dikembalikan agar customer mengirim ulang bukti yang benar.',
                    confirmLabel: 'Ya, tolak',
                    tone: 'rose',
                    run: () =>
                      onUpdateOrder(order.id, { payment_status: 'rejected' }).then(() =>
                        onToast?.('Bukti ditolak.', 'warning')
                      )
                  })
                }
                className="anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700"
              >
                <XCircle className="h-4 w-4" /> Tolak bukti
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="anim-dialog flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#f8fafc] shadow-2xl sm:rounded-3xl">
        {/* Compact Sticky Header */}
        <div className="shrink-0 border-b border-slate-200/80 bg-white px-4 pb-3 pt-2 sm:px-5 sm:pt-3.5">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e9eff6] px-2 py-0.5 text-[10px] font-bold text-[#0a3566]">
                  {order.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                  {order.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.color}`}>
                  {statusMeta.label}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${payMeta.color}`}>
                  {payMeta.label}
                </span>
              </div>
              <h2 className="mt-1.5 truncate text-[15px] font-extrabold leading-snug text-[#022638]">
                {order.pickup_detail} <span className="text-slate-400">→</span> {order.dropoff_detail}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                <span className="truncate">
                  Pemesan: <strong className="text-slate-700">{order.customer_name}</strong>
                </span>
                {order.distance_km > 0 && (
                  <span className="num font-semibold text-[#0a3566]">
                    · {order.distance_km} km · ~{estimateEtaMinutes(order.distance_km, order.service_type)} mnt
                  </span>
                )}
                {order.scheduled_at && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fff6cf] px-2 py-0.5 text-[10px] font-extrabold text-[#755800]">
                    <CalendarClock className="h-3 w-3" />
                    {fmtSchedule(order.scheduled_at)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail pesanan"
              className="anim-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-[#022638]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Dedicated Sliding Segmented Tabs (Ringkasan | Bayar | Chat) once an order is taken */}
          {showPostAcceptTabs && (
            <div className="mt-3">
              <SlidingSegmented
                tone="navy"
                rounded="xl"
                size="md"
                ariaLabel="Bagian pesanan"
                value={effectiveTab}
                onChange={setActiveTab}
                options={[
                  { value: 'overview', label: 'Ringkasan', icon: Navigation },
                  {
                    value: 'payment',
                    label: 'Bayar',
                    icon: order.payment_method === 'qris' ? QrCode : CreditCard,
                    extra:
                      order.payment_status === 'paid' ? (
                        <span className="h-2 w-2 rounded-full bg-emerald-500" title="Lunas" />
                      ) : order.status !== 'cancelled' ? (
                        <span
                          className={`h-2 w-2 rounded-full ${
                            order.payment_status === 'rejected'
                              ? 'bg-rose-500'
                              : order.payment_status === 'pending_verification'
                                ? 'bg-amber-400'
                                : 'bg-[#f7ca14]'
                          }`}
                          title={payMeta.label}
                        />
                      ) : null
                  },
                  {
                    value: 'chat',
                    label: 'Chat',
                    icon: MessageCircle,
                    extra:
                      unreadChat > 0 ? (
                        <span className="anim-badge-pop num flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
                          {unreadChat}
                        </span>
                      ) : messages.length > 0 ? (
                        <span
                          className={`num flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold ${
                            effectiveTab === 'chat' ? 'bg-white/20 text-[#f7ca14]' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {messages.length}
                        </span>
                      ) : null
                  }
                ]}
              />
            </div>
          )}
        </div>

        {/* Scrollable body — Chat tab uses dedicated full-height layout */}
        {effectiveTab === 'chat' ? (
          <div className="flex min-h-[340px] flex-1 flex-col overflow-hidden bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#f5f7fa] px-4 py-2.5 text-xs font-extrabold text-[#022638]">
              <span className="inline-flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#0a3566]" />
                Chat dengan {isCustomer ? (order.driver_name || 'driver') : (order.customer_name || 'pemesan')}
              </span>
              <div className="flex items-center gap-1.5">
                {isAdmin && !isCustomer && !isAssignedDriver && (
                  <span className="rounded-full bg-[#0a3566] px-2 py-0.5 text-[10px] font-bold text-[#f7ca14]">
                    Mode pantau Admin
                  </span>
                )}
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="anim-press inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#25D366] px-2.5 text-[11px] font-extrabold text-[#022638] hover:bg-[#20bd5a]"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5" /> WA
                  </a>
                )}
              </div>
            </div>

            <div ref={chatScrollRef} className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4">
              {messages.length === 0 ? (
                <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-center text-xs text-slate-400">
                  <MessageCircle className="h-8 w-8 text-slate-200" />
                  <p>Belum ada pesan. Sapa {isCustomer ? 'driver' : 'pemesan'} atau pilih template cepat di bawah.</p>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.sender_id === profile?.id;
                  return (
                    <div key={m.id} className={`anim-msg flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <span className="mb-0.5 text-[10px] font-semibold text-slate-400">
                        {mine ? 'Kamu' : m.sender_name} · {fmtTime(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          mine
                            ? 'rounded-tr-sm bg-[#0a3566] text-white'
                            : 'rounded-tl-sm bg-[#eef2f6] text-[#022638]'
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {canChat && (
              chatClosed ? (
                <div className="shrink-0 border-t border-slate-100 bg-slate-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs font-semibold text-slate-500">
                  {order.status === 'cancelled'
                    ? 'Pesanan dibatalkan — ruang chat ditutup.'
                    : 'Pesanan selesai — ruang chat sudah ditutup.'}
                </div>
              ) : (
                <div className="shrink-0 border-t border-slate-100 bg-[#fafbfd] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                  <div className="flex gap-1.5 overflow-x-auto px-3 pb-1 pt-2 [scrollbar-width:none]">
                    {quickTemplates.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        disabled={sending}
                        onClick={() => handleTemplateTap(tpl)}
                        className="anim-press shrink-0 rounded-full border border-[#0a3566]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0a3566] hover:border-[#0a3566] hover:bg-[#e9eff6] disabled:opacity-50"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleSend} className="flex gap-2 px-3 pb-1.5 pt-1.5">
                    <input
                      ref={msgInputRef}
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      placeholder="Tulis pesan atau ketuk template di atas..."
                      className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                    />
                    <button
                      type="submit"
                      disabled={sending || !msgText.trim()}
                      className="anim-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14] disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              )
            )}
          </div>
        ) : (
          <div
            ref={bodyScrollRef}
            className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-5"
          >
          {effectiveTab === 'payment' ? (
            <>
              {/* Dedicated Payment Breakdown Header */}
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
                      {order.payment_status === 'paid' ? 'Total dibayar' : 'Acuan tagihan'} ({order.payment_method === 'qris' ? 'QRIS Dinamis' : 'Tunai / COD'})
                    </span>
                    <div className="num text-2xl font-extrabold text-[#0a3566]">{fmtRp(order.total_price)}</div>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Harga dari Nesstip hanya acuan — nominal akhir sesuai kesepakatan bersama driver.
                    </p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${payMeta.color}`}>
                    {payMeta.label}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  <div className="rounded-xl bg-[#f5f7fa] px-3 py-2">
                    <span className="block text-[10px] font-bold text-slate-500">Jasa / Ongkir</span>
                    <strong className="num text-[#022638]">{fmtRp(order.service_fee)}</strong>
                  </div>
                  <div className="rounded-xl bg-[#f5f7fa] px-3 py-2">
                    <span className="block text-[10px] font-bold text-slate-500">
                      {order.service_type === 'jastip' ? 'Belanja barang' : 'Tambahan'}
                    </span>
                    <strong className="num text-[#022638]">{fmtRp(order.item_budget || 0)}</strong>
                  </div>
                </div>

                {/* Uploaded Jastip Receipt (visible to BOTH driver & customer) */}
                {order.service_type === 'jastip' && order.receipt_url && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                        <ReceiptText className="h-4 w-4 text-[#0a3566]" />
                        Foto Struk / Nota Belanja
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowReceiptFullscreen(true)}
                        className="anim-press inline-flex h-7 items-center gap-1 rounded-lg border border-[#0a3566]/20 bg-[#eef3f8] px-2.5 text-[11px] font-bold text-[#0a3566]"
                      >
                        <Eye className="h-3.5 w-3.5" /> Perbesar
                      </button>
                    </div>
                    <img
                      src={order.receipt_url}
                      alt="Foto Struk Belanja Jastip"
                      onClick={() => setShowReceiptFullscreen(true)}
                      className="max-h-48 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 object-contain"
                    />
                  </div>
                )}

                {isActingDriver && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
                  <div className="space-y-2.5 border-t border-slate-100 pt-3 text-xs">
                    {isJastipAwaitingTotal && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-[#fff9db] px-3 py-2 text-[11px] font-semibold text-[#6b5000]">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>
                          <strong>Wajib sebelum customer bayar:</strong> upload struk atau isi nominal <strong>Belanja struk</strong> lalu tekan <strong>Simpan total</strong> agar QRIS nominal pas terbuka.
                        </span>
                      </div>
                    )}
                    {order.service_type === 'jastip' && (
                      <div className="space-y-2 rounded-2xl border border-[#0a3566]/15 bg-[#f4f7fb] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-extrabold text-[#022638]">
                              <Sparkles className="h-3.5 w-3.5 text-[#b78900]" />
                              <span>Scan Struk Otomatis</span>
                            </div>
                            <p className="text-[10px] text-slate-600">
                              Total nota otomatis mengisi kolom belanja <strong>(belum termasuk jasa driver)</strong>.
                            </p>
                          </div>
                          <label className="anim-press inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] hover:bg-[#022638]">
                            <ReceiptText className="h-3.5 w-3.5" />
                            <span>
                              {receiptBusy
                                ? (ocrProgress > 0 ? `Membaca ${ocrProgress}%` : 'Memindai...')
                                : order.receipt_url
                                  ? 'Ganti struk'
                                  : 'Upload struk'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              hidden
                              disabled={receiptBusy}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                setReceiptBusy(true);
                                setOcrProgress(0);
                                setOcrResult(null);
                                try {
                                  const [receiptUrl, scanned] = await Promise.all([
                                    uploadImage('jastip-receipts', file, `rcpt-${order.id}`),
                                    scanReceiptTotalFromFile(file, (pct) => setOcrProgress(pct))
                                  ]);
                                  const fee = Math.max(0, parseInt(editFee || String(order.service_fee || 0), 10));
                                  const detected = Number(scanned?.amount || 0);
                                  setOcrResult(scanned);
                                  if (detected > 0) {
                                    setEditBudget(String(detected));
                                    await onUpdateOrder(order.id, {
                                      receipt_url: receiptUrl,
                                      item_budget: detected,
                                      service_fee: fee,
                                      total_price: fee + detected
                                    });
                                    onToast?.(
                                      `Struk terbaca! Belanja ${fmtRp(detected)} + Jasa ${fmtRp(fee)} = ${fmtRp(fee + detected)}.`,
                                      'success'
                                    );
                                  } else {
                                    await onUpdateOrder(order.id, { receipt_url: receiptUrl });
                                    onToast?.('Struk terunggah. Total belum terbaca otomatis — silakan isi nominal belanja di bawah.', 'warning');
                                  }
                                } catch (err) {
                                  onToast?.(err?.message || 'Gagal mengunggah/memindai struk.', 'error');
                                } finally {
                                  setReceiptBusy(false);
                                  setOcrProgress(0);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                        </div>

                        {ocrResult && ocrResult.amount > 0 && (
                          <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-[11px] text-emerald-900">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="font-extrabold">
                                Terdeteksi: <span className="num">{fmtRp(ocrResult.amount)}</span>
                              </span>
                              <span className="text-[10px] font-semibold text-emerald-700">
                                {ocrResult.confidence === 'high' ? 'Akurasi tinggi' : 'Cek ulang bila perlu'}
                              </span>
                            </div>
                            <p className="num text-[10px] font-semibold text-emerald-800">
                              Belanja ({fmtRp(Number(editBudget || 0))}) + Jasa driver ({fmtRp(Number(editFee || 0))}) ={' '}
                              <strong>{fmtRp(Number(editBudget || 0) + Number(editFee || 0))}</strong>
                            </p>
                            {ocrResult.candidates?.length > 1 && (
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                <span className="text-[10px] text-emerald-700">Pilihan lain:</span>
                                {ocrResult.candidates.map((cand) => (
                                  <button
                                    key={cand}
                                    type="button"
                                    onClick={() => setEditBudget(String(cand))}
                                    className={`num rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                      Number(editBudget) === cand
                                        ? 'bg-emerald-700 text-white'
                                        : 'border border-emerald-300 bg-white text-emerald-800'
                                    }`}
                                  >
                                    {fmtRp(cand)}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {(() => {
                      const nextFee = Math.max(0, parseInt(editFee || '0', 10) || 0);
                      const nextBdg = order.service_type === 'jastip' ? Math.max(0, parseInt(editBudget || '0', 10) || 0) : 0;
                      const nextSum = nextFee + nextBdg;
                      const prevSum = Number(order.total_price || 0);
                      const delta = nextSum - prevSum;
                      const hasNote = Boolean(customQrisNote.trim());
                      const isDirty = delta !== 0 || hasNote;

                      return (
                        <div
                          id={`price-adjust-${order.id}`}
                          className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(2,38,56,0.04)]"
                        >
                          {/* Header */}
                          <div className="flex items-start justify-between gap-2.5 border-b border-slate-100 bg-slate-50/70 px-3.5 py-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0a3566]/10 text-[#0a3566]">
                                <ShieldCheck className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-[12px] font-extrabold leading-tight text-[#022638]">
                                  Penyesuaian Total
                                </div>
                                <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                                  Kesepakatan bersama · tercatat di chat
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!isDirty}
                              onClick={() => {
                                setEditFee(String(order.service_fee || 0));
                                setEditBudget(String(order.item_budget || 0));
                                setCustomQrisNote('');
                              }}
                              className="anim-press inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-bold text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reset
                            </button>
                          </div>

                          {/* Body */}
                          <div className="space-y-3 p-3.5">
                            {/* Quick delta chips (equal-width 4-col grid) */}
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { label: '−2rb', delta: -2000, neg: true },
                                { label: '+2rb', delta: 2000, neg: false },
                                { label: '+5rb', delta: 5000, neg: false },
                                { label: '+10rb', delta: 10000, neg: false }
                              ].map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => {
                                    const curFee = Math.max(0, parseInt(editFee || '0', 10) || 0);
                                    setEditFee(String(Math.max(1000, curFee + chip.delta)));
                                  }}
                                  className={`anim-press num inline-flex h-8.5 items-center justify-center rounded-xl border text-[11px] font-extrabold transition-colors ${
                                    chip.neg
                                      ? 'border-rose-200/80 bg-rose-50/70 text-rose-700 hover:bg-rose-100/80'
                                      : 'border-[#0a3566]/15 bg-[#f5f8fc] text-[#0a3566] hover:bg-[#e8eff7]'
                                  }`}
                                >
                                  {chip.label}
                                </button>
                              ))}
                            </div>

                            {/* Numeric inputs with clean Rp prefix */}
                            <div className={`grid gap-2.5 ${order.service_type === 'jastip' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                              <label className="block space-y-1">
                                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                  Jasa driver
                                </span>
                                <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50/50 px-3 transition-colors focus-within:border-[#0a3566] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0a3566]/10">
                                  <span className="mr-2 select-none text-xs font-extrabold text-slate-400">Rp</span>
                                  <input
                                    inputMode="numeric"
                                    value={editFee ? Number(editFee).toLocaleString('id-ID') : ''}
                                    onChange={(e) => setEditFee(e.target.value.replace(/\D/g, '').slice(0, 7))}
                                    placeholder="0"
                                    className="num w-full bg-transparent text-sm font-extrabold text-[#022638] outline-none placeholder:text-slate-300"
                                  />
                                </div>
                              </label>
                              {order.service_type === 'jastip' && (
                                <label className="block space-y-1">
                                  <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                    Belanja struk
                                  </span>
                                  <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50/50 px-3 transition-colors focus-within:border-[#0a3566] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0a3566]/10">
                                    <span className="mr-2 select-none text-xs font-extrabold text-slate-400">Rp</span>
                                    <input
                                      inputMode="numeric"
                                      value={editBudget ? Number(editBudget).toLocaleString('id-ID') : ''}
                                      onChange={(e) => setEditBudget(e.target.value.replace(/\D/g, '').slice(0, 7))}
                                      placeholder="0"
                                      className="num w-full bg-transparent text-sm font-extrabold text-[#022638] outline-none placeholder:text-slate-300"
                                    />
                                  </div>
                                </label>
                              )}
                            </div>

                            {/* Optional reason input */}
                            <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/40 px-3 transition-colors focus-within:border-[#0a3566] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0a3566]/10">
                              <MessageCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <input
                                type="text"
                                maxLength={80}
                                value={customQrisNote}
                                onChange={(e) => setCustomQrisNote(e.target.value)}
                                placeholder="Catatan opsional (cth: tambah parkir, nego jarak)"
                                className="min-w-0 flex-1 bg-transparent text-[11.5px] font-medium text-[#022638] outline-none placeholder:text-slate-400"
                              />
                              {customQrisNote.length > 0 && (
                                <span className="num shrink-0 text-[9.5px] font-bold text-slate-400">
                                  {customQrisNote.length}/80
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Summary Footer */}
                          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                  {delta !== 0 ? 'Total baru' : 'Total saat ini'}
                                </span>
                                {delta !== 0 && (
                                  <span
                                    className={`num rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                                      delta > 0
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-700'
                                    }`}
                                  >
                                    {delta > 0 ? `+${fmtRp(delta)}` : `−${fmtRp(Math.abs(delta))}`}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-baseline gap-1.5">
                                {delta !== 0 && (
                                  <span className="num text-[11px] font-semibold text-slate-400 line-through">
                                    {fmtRp(prevSum)}
                                  </span>
                                )}
                                <strong className="num text-[15px] font-extrabold text-[#0a3566]">
                                  {fmtRp(nextSum)}
                                </strong>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={savingFee || !isDirty || nextSum < 1000}
                              onClick={async () => {
                                const fee = Math.max(0, parseInt(editFee || '0', 10));
                                const bdg = order.service_type === 'jastip' ? Math.max(0, parseInt(editBudget || '0', 10)) : 0;
                                const total = fee + bdg;
                                if (total < 1000) {
                                  onToast?.('Total tagihan minimal Rp 1.000.', 'warning');
                                  return;
                                }
                                setSavingFee(true);
                                try {
                                  await onUpdateOrder(order.id, {
                                    service_fee: fee,
                                    item_budget: bdg,
                                    total_price: total
                                  });
                                  if (total !== prevSum || customQrisNote.trim()) {
                                    const noteTxt = customQrisNote.trim();
                                    await sendOrderMessage({
                                      orderId: order.id,
                                      sender: profile,
                                      body: `Total disepakati bersama: ${fmtRp(prevSum)} → ${fmtRp(total)} (Jasa ${fmtRp(fee)}${bdg > 0 ? ` + Belanja ${fmtRp(bdg)}` : ''}${noteTxt ? ` · ${noteTxt}` : ''}).`
                                    }).catch(() => {});
                                  }
                                  setCustomQrisNote('');
                                  onToast?.(`Total disimpan: ${fmtRp(total)}.`, 'success');
                                } finally {
                                  setSavingFee(false);
                                }
                              }}
                              className="anim-press inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] transition-colors hover:bg-[#022638] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            >
                              {savingFee ? 'Menyimpan...' : (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  Simpan total
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Customer-only collapsible single adjuster (never duplicated with driver form!) */}
                {!isActingDriver && isCustomer && order.payment_status !== 'paid' && order.status !== 'cancelled' && !isJastipAwaitingTotal && (
                  <div id={`price-adjust-${order.id}`} className="border-t border-slate-100 pt-3 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomQrisVal(String(order.total_price || 0));
                        setCustomQrisOpen((v) => !v);
                      }}
                      className="anim-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0a3566]/15 bg-[#f8fafc] px-3 py-2 text-[11px] font-bold text-[#0a3566] hover:bg-[#eef3f8]"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>{customQrisOpen ? 'Tutup penyesuaian nominal' : 'Ajukan penyesuaian nominal (kesepakatan bersama)'}</span>
                    </button>
                    {customQrisOpen && (() => {
                      const prevTotal = Number(order.total_price || 0);
                      const nextTotal = Math.round(Number(String(customQrisVal).replace(/\D/g, '')) || 0);
                      const delta = nextTotal - prevTotal;
                      const isDirty = delta !== 0 || Boolean(customQrisNote.trim());
                      return (
                        <div className="anim-panel mt-2.5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(2,38,56,0.04)]">
                          <div className="flex items-start justify-between gap-2.5 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                            <p className="text-[10.5px] leading-snug text-slate-600">
                              Pastikan nominal baru sudah disepakati bersama driver. Perubahan otomatis tercatat di chat.
                            </p>
                            <button
                              type="button"
                              disabled={!isDirty}
                              onClick={() => {
                                setCustomQrisVal(String(prevTotal));
                                setCustomQrisNote('');
                              }}
                              className="anim-press inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reset
                            </button>
                          </div>

                          <div className="space-y-2.5 p-3.5">
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { label: '−2rb', delta: -2000, neg: true },
                                { label: '+2rb', delta: 2000, neg: false },
                                { label: '+5rb', delta: 5000, neg: false },
                                { label: '+10rb', delta: 10000, neg: false }
                              ].map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => {
                                    const base = Math.round(Number(String(customQrisVal).replace(/\D/g, '')) || prevTotal);
                                    setCustomQrisVal(String(Math.max(1000, base + chip.delta)));
                                  }}
                                  className={`anim-press num inline-flex h-8.5 items-center justify-center rounded-xl border text-[11px] font-extrabold transition-colors ${
                                    chip.neg
                                      ? 'border-rose-200/80 bg-rose-50/70 text-rose-700 hover:bg-rose-100/80'
                                      : 'border-[#0a3566]/15 bg-[#f5f8fc] text-[#0a3566] hover:bg-[#e8eff7]'
                                  }`}
                                >
                                  {chip.label}
                                </button>
                              ))}
                            </div>

                            <label className="block space-y-1">
                              <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                <span>Nominal baru</span>
                                {delta !== 0 && (
                                  <span
                                    className={`num rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold normal-case ${
                                      delta > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                                    }`}
                                  >
                                    {delta > 0 ? `+${fmtRp(delta)}` : `−${fmtRp(Math.abs(delta))}`}
                                  </span>
                                )}
                              </span>
                              <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50/50 px-3 transition-colors focus-within:border-[#0a3566] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0a3566]/10">
                                <span className="mr-2 select-none text-xs font-extrabold text-slate-400">Rp</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={nextTotal > 0 ? nextTotal.toLocaleString('id-ID') : ''}
                                  onChange={(e) => setCustomQrisVal(e.target.value.replace(/\D/g, '').slice(0, 8))}
                                  placeholder="0"
                                  className="num w-full bg-transparent text-sm font-extrabold text-[#022638] outline-none placeholder:text-slate-300"
                                />
                              </div>
                            </label>

                            <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/40 px-3 transition-colors focus-within:border-[#0a3566] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0a3566]/10">
                              <MessageCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <input
                                type="text"
                                maxLength={80}
                                value={customQrisNote}
                                onChange={(e) => setCustomQrisNote(e.target.value)}
                                placeholder="Catatan singkat (opsional)"
                                className="min-w-0 flex-1 bg-transparent text-[11.5px] font-medium text-[#022638] outline-none placeholder:text-slate-400"
                              />
                            </div>

                            <button
                              type="button"
                              disabled={customQrisBusy || !isDirty || nextTotal < 1000}
                              onClick={async () => {
                                if (nextTotal < 1000) {
                                  onToast?.('Nominal minimal Rp 1.000.', 'warning');
                                  return;
                                }
                                setCustomQrisBusy(true);
                                try {
                                  const feeVal = Math.max(0, nextTotal - Math.max(0, Number(order.item_budget || 0)));
                                  await onUpdateOrder(order.id, {
                                    total_price: nextTotal,
                                    service_fee: Number(order.item_budget || 0) > 0 ? feeVal : nextTotal
                                  });
                                  const noteTxt = customQrisNote.trim();
                                  await sendOrderMessage({
                                    orderId: order.id,
                                    sender: profile,
                                    body: `Total disepakati bersama: ${fmtRp(prevTotal)} → ${fmtRp(nextTotal)}${noteTxt ? ` · ${noteTxt}` : ''}.`
                                  }).catch(() => {});
                                  setCustomQrisNote('');
                                  setCustomQrisOpen(false);
                                  onToast?.(`Total diperbarui ke ${fmtRp(nextTotal)}.`, 'success');
                                } catch (err) {
                                  onToast?.(err?.message || 'Gagal memperbarui nominal.', 'error');
                                } finally {
                                  setCustomQrisBusy(false);
                                }
                              }}
                              className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] transition-colors hover:bg-[#022638] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            >
                              {customQrisBusy ? 'Memperbarui...' : (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  Terapkan {fmtRp(nextTotal)}
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {order.payment_method === 'qris' ? qrisCard : (
                <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
                  <div className="flex items-center gap-2 font-extrabold">
                    <CreditCard className="h-4 w-4 text-emerald-700" />
                    Pembayaran Tunai (COD)
                  </div>
                  <p className="leading-relaxed text-emerald-900">
                    Bayar uang pas sebesar <strong className="num">{fmtRp(order.total_price)}</strong> langsung ke driver saat bertemu / pesanan diterima.
                  </p>
                  {isActingDriver && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() =>
                        openConfirm({
                          title: 'Konfirmasi tunai sudah diterima?',
                          description: `Pastikan uang tunai sebesar ${fmtRp(order.total_price)} sudah kamu terima.`,
                          confirmLabel: 'Ya, lunas',
                          tone: 'emerald',
                          run: () =>
                            onUpdateOrder(order.id, { payment_status: 'paid' }).then(() =>
                              onToast?.('Pembayaran tunai dikonfirmasi lunas.', 'success')
                            )
                        })
                      }
                      className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Konfirmasi tunai diterima
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-white px-4 text-xs font-extrabold text-[#0a3566] hover:bg-[#e9eff6]"
              >
                <MessageCircle className="h-4 w-4" />
                {isCustomer ? 'Kirim info transfer lewat Chat' : 'Buka Chat pesanan'}
              </button>
            </>
          ) : (
            <>
          {/* Alert banners when driver lost the race or order was cancelled */}
          {!isCustomer && !isAssignedDriver && !isAdmin && order.driver_id && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-[#fff9db] px-3.5 py-2.5 text-xs font-semibold text-[#6b5000]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Yah, kalah cepat!</strong> Pesanan ini sudah diambil driver lain ({order.driver_name || 'driver'}).
              </span>
            </div>
          )}
          {!isCustomer && order.status === 'cancelled' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Pesanan dibatalkan.</strong>{' '}
                {order.cancel_reason || 'Pemesan sudah membatalkan order ini.'}
              </span>
            </div>
          )}

          {/* Animated Progress Stepper */}
          {order.status !== 'cancelled' && (
            <div className="rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-sm">
              <div className="relative">
                <div className="absolute left-[10%] right-[10%] top-[10px] h-1 rounded-full bg-slate-200" aria-hidden="true" />
                <div
                  className="stepper-fill absolute left-[10%] right-[10%] top-[10px] h-1 rounded-full bg-[#0a3566]"
                  style={{ transform: `scaleX(${currentStepIdx / (STEPS.length - 1)})` }}
                  aria-hidden="true"
                />
                <div className="relative grid grid-cols-5">
                  {STEPS.map((s, idx) => {
                    const done = idx < currentStepIdx || order.status === 'completed';
                    const active = idx === currentStepIdx && order.status !== 'completed';
                    return (
                      <div key={s.id} className="flex flex-col items-center gap-1.5 text-center">
                        <span
                          className={`relative flex h-5 w-5 items-center justify-center rounded-full border-2 text-[9px] font-extrabold transition-colors duration-300 ${
                            done
                              ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                              : active
                                ? 'border-[#0a3566] bg-white text-[#0a3566] ring-4 ring-[#0a3566]/12'
                                : 'border-slate-200 bg-white text-slate-300'
                          }`}
                        >
                          {done ? (
                            <Check className="h-3 w-3" strokeWidth={3} />
                          ) : (
                            <span className={`h-2 w-2 rounded-full ${active ? 'bg-[#0a3566]' : 'bg-slate-200'}`} />
                          )}
                        </span>
                        <span
                          className={`text-[10px] leading-none ${
                            done || active ? 'font-extrabold text-[#0a3566]' : 'font-semibold text-slate-400'
                          }`}
                        >
                          {s.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Driver Take Card (when open & eligible) */}
          {canDrive && (
            <div className="space-y-3 rounded-2xl border border-[#f7ca14] bg-[#fffdf2] p-4 shadow-sm">
              <div className="space-y-0.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#9a7200]">
                  Order terbuka siap diambil
                </span>
                <p className="text-sm font-extrabold text-[#022638]">
                  {order.pickup_detail} → {order.dropoff_detail}
                </p>
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                  <span>
                    Pemesan: <strong>{order.customer_name}</strong>
                  </span>
                  {(() => {
                    const cr = getCustomerRatingStats(allOrders, order.customer_id);
                    if (!cr.count) return null;
                    return (
                      <span className="num inline-flex items-center gap-0.5 rounded-full bg-[#fff9db] px-1.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                        <Star className="h-2.5 w-2.5 fill-[#f7ca14] text-[#d4a400]" />
                        {cr.avg.toFixed(1)} ({cr.count})
                      </span>
                    );
                  })()}
                  <span>
                    · Acuan jasa <strong className="num text-[#0a3566]">{fmtRp(order.service_fee)}</strong>
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={accepting}
                onClick={() =>
                  openConfirm({
                    title: 'Ambil pesanan ini?',
                    description: `${order.pickup_detail} → ${order.dropoff_detail} (${fmtRp(order.service_fee)})`,
                    confirmLabel: 'Ya, ambil order',
                    tone: 'navy',
                    run: handleAccept
                  })
                }
                className="anim-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0a3566] px-4 text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
              >
                <Bike className="h-4 w-4" />
                {accepting ? 'Mengambil order...' : 'Ambil order ini'}
              </button>
            </div>
          )}

          {/* Customer Waiting Card — harmoniously adapted to global theme inside OrderDetailModal */}
          {isCustomer && order.status === 'open' && (() => {
            const activeThemeId = loadingSettings?.theme || 'unnes-classic';
            const st = getInlineSearchTheme(activeThemeId);
            const createdMs = order.created_at ? new Date(order.created_at).getTime() : 0;
            const elapsedSec = createdMs && !Number.isNaN(createdMs) ? Math.max(0, Math.floor((searchNowMs - createdMs) / 1000)) : 0;
            const elMin = Math.floor(elapsedSec / 60);
            const elSec = elapsedSec % 60;
            const elapsedStr = `${String(elMin).padStart(2, '0')}:${String(elSec).padStart(2, '0')}`;
            const isPast10m = elapsedSec * 1000 >= OPEN_ORDER_REMINDER_MS || reminderNotice || Boolean(order.open_reminder_sent_at);
            const isPast2m = elapsedSec >= 120;
            const titleText = isPast10m
              ? 'Pengingat WA dikirim ke driver'
              : isPast2m
                ? 'Masih mencarikan driver...'
                : 'Mencari driver UNNES...';
            const descText = isPast10m
              ? 'Sudah menunggu >10 menit. Kami sudah mengingatkan driver online — kamu bisa lanjut menunggu atau batalkan.'
              : isPast2m
                ? 'Ordermu masih terbuka di papan driver. Halaman otomatis berubah begitu ada yang menerima.'
                : 'Menghubungi driver online di sekitar kampus. Halaman otomatis berubah saat ada yang mengambil.';
            return (
              <div className={`relative overflow-hidden rounded-2xl border p-4 shadow-sm ${st.cardClass}`}>
                <div className="flex items-center gap-3.5">
                  <div
                    className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${st.boxClass}`}
                  >
                    <LdrsLoader
                      themeId={activeThemeId}
                      size={st.loaderSize}
                      color={st.loaderColor}
                    />
                    <span
                      className="absolute -right-0.5 -top-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white shadow-sm"
                      aria-hidden="true"
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-500 live-dot-pulse text-emerald-500" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`truncate text-sm font-extrabold ${st.titleClass}`}>{titleText}</div>
                      <span className={`num inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${st.timerClass}`}>
                        {elapsedStr}
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${st.descClass || 'text-slate-600'}`}>{descText}</p>
                  </div>
                </div>

                {/* Theme-matched GPU-only shimmer progress track */}
                <div className={`relative mt-3 h-1 w-full overflow-hidden rounded-full ${st.trackClass}`} aria-hidden="true">
                  <span
                    className="splash-route-sweep-bar absolute inset-y-0 left-0 w-2/5 rounded-full"
                    style={{ background: st.sweepStyle }}
                  />
                </div>

                <div
                  className={`mt-2.5 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                    st.reminderClass || 'border-amber-200 bg-[#fffdf2] text-[#6b5000]'
                  }`}
                >
                  <strong className={st.reminderStrongClass || 'text-[#022638]'}>Pengingat pemesan:</strong> pastikan WhatsApp aktif. Tab <strong>Bayar</strong> &amp; <strong>Chat</strong> otomatis terbuka setelah driver menerima order.
                </div>
              </div>
            );
          })()}

          {/* Matched Driver Card (consolidated badges, rating, copyable vehicle plate & WA phone) */}
          {isCustomer && order.driver_id && order.status !== 'cancelled' && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#0a3566] text-base font-extrabold text-[#f7ca14] ring-2 ring-emerald-100">
                    {showDriverPhoto ? (
                      <img
                        src={driverProfileObj.avatar_url}
                        alt={order.driver_name}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarErr(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (order.driver_name || 'D').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
                      <span className="live-dot-pulse h-1.5 w-1.5 rounded-full bg-emerald-500 text-emerald-500" />
                      {order.status === 'completed'
                        ? 'Diantar oleh'
                        : order.status === 'heading'
                          ? 'Menuju lokasimu'
                          : order.status === 'in_progress'
                            ? 'Sedang mengantar'
                            : 'Driver ditemukan'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold text-[#022638]">
                        {order.driver_name}
                      </span>
                      {driverRatingAvg > 0 && (
                        <span className="num inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#fff9db] px-1.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                          <Star className="h-2.5 w-2.5 fill-[#f7ca14] text-[#d4a400]" />
                          {driverRatingAvg.toFixed(1)}
                        </span>
                      )}
                    </div>
                    {driverProfileObj?.vehicle_info && (
                      <button
                        type="button"
                        onClick={handleCopyPlate}
                        title="Ketuk untuk salin kendaraan / plat"
                        className="anim-press inline-flex max-w-full items-center gap-1 rounded-md text-left text-[11px] font-semibold text-slate-600 hover:text-[#0a3566]"
                      >
                        <span className="truncate">{driverProfileObj.vehicle_info}</span>
                        {copiedPlate ? (
                          <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3 shrink-0 text-slate-400" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="anim-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-xs font-extrabold text-[#022638] shadow-sm hover:bg-[#20bd5a]"
                  >
                    <WhatsAppIcon className="h-4 w-4" /> WA
                  </a>
                )}
              </div>
              {counterpartyPhonePretty ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span className="text-[11px] font-semibold text-emerald-900">WA Driver:</span>
                    <strong className="num truncate font-extrabold text-[#022638]">{counterpartyPhonePretty}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPhone}
                    className="anim-press inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 text-[10px] font-bold text-emerald-800"
                  >
                    {copiedPhone ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedPhone ? 'Disalin' : 'Salin'}
                  </button>
                </div>
              ) : isWaHiddenAfterDone ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Demi privasi, nomor WA disembunyikan setelah pesanan selesai.</span>
                </div>
              ) : null}
              {(order.driver_is_unnes_verified || order.driver_is_admin_recommended || driverCompletedCnt >= 1) && (
                <VerificationBadges
                  isUnnesVerified={Boolean(order.driver_is_unnes_verified)}
                  isAdminRecommended={Boolean(order.driver_is_admin_recommended)}
                  completedCount={driverCompletedCnt}
                  compact
                />
              )}
              {order.status !== 'completed' && (
                <div className="rounded-xl bg-[#f5f7fa] px-3 py-2 text-[11px] text-slate-600">
                  <strong className="text-[#022638]">Pengingat:</strong> tetap siaga di titik jemput &amp; aktifkan WhatsApp. Cek tab <strong>Bayar</strong> untuk {order.payment_method === 'qris' ? (isJastipAwaitingTotal ? 'menunggu total belanja' : 'scan QRIS dinamis') : 'nominal tunai'}.
                </div>
              )}
            </div>
          )}

          {/* Matched Customer Card for Assigned Driver / Admin (shows WA phone + customer rating!) */}
          {!isCustomer && Boolean(order.driver_id) && order.status !== 'cancelled' && (isAssignedDriver || isAdmin) && (
            <div className="space-y-2.5 rounded-2xl border border-[#0a3566]/20 bg-white p-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#eef3f8] text-sm font-extrabold text-[#0a3566]">
                    {counterparty?.avatar_url ? (
                      <img
                        src={counterparty.avatar_url}
                        alt={order.customer_name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (order.customer_name || 'C').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[#0a3566]">
                      Pemesan {order.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold text-[#022638]">
                        {order.customer_name}
                      </span>
                      {(() => {
                        const localCr = getCustomerRatingStats(allOrders, order.customer_id);
                        const avg = customerStatsLive?.rating_count > 0 ? customerStatsLive.rating_avg : localCr.avg;
                        const cnt = Math.max(Number(customerStatsLive?.rating_count || 0), localCr.count);
                        if (!cnt) return null;
                        return (
                          <span className="num inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#fff9db] px-1.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                            <Star className="h-2.5 w-2.5 fill-[#f7ca14] text-[#d4a400]" />
                            {Number(avg).toFixed(1)} ({cnt})
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="anim-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-xs font-extrabold text-[#022638] shadow-sm hover:bg-[#20bd5a]"
                  >
                    <WhatsAppIcon className="h-4 w-4" /> WA
                  </a>
                )}
              </div>

              {counterpartyPhonePretty ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span className="text-[11px] font-semibold text-emerald-900">WA Pemesan:</span>
                    <strong className="num truncate font-extrabold text-[#022638]">{counterpartyPhonePretty}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPhone}
                    className="anim-press inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 text-[10px] font-bold text-emerald-800"
                  >
                    {copiedPhone ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedPhone ? 'Disalin' : 'Salin'}
                  </button>
                </div>
              ) : isWaHiddenAfterDone ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Demi privasi, nomor WA disembunyikan setelah pesanan selesai.</span>
                </div>
              ) : (
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  Nomor WA pemesan belum tersedia. Gunakan tab <strong>Chat</strong> untuk koordinasi.
                </p>
              )}
            </div>
          )}

          {/* Embedded Route Map + Integrated Freshness Strip + Balanced Full-Width Map Actions */}
          <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
            {(effectivePickupPoint || effectiveDropoffPoint || hasLiveCustomer) && (
              <UnnesMapPicker
                pickup={effectivePickupPoint}
                dropoff={effectiveDropoffPoint}
                liveCustomerPoint={
                  hasLiveCustomer
                    ? {
                        lat: Number(order.customer_live_lat),
                        lng: Number(order.customer_live_lng),
                        label: `Lokasi live ${order.customer_name}`
                      }
                    : null
                }
                readOnly
                height={158}
              />
            )}

            {hasLiveCustomer && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                  isLiveFresh
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-900'
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isLiveFresh ? 'live-dot-pulse bg-emerald-500 text-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span className="truncate">{liveFreshLabel}</span>
              </div>
            )}

            <div className={`grid gap-2 ${isCustomer && order.status !== 'completed' && order.status !== 'cancelled' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {isCustomer && order.status !== 'completed' && order.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={toggleLiveShare}
                  className={`anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold ${
                    sharingLive
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'border border-[#0a3566]/20 bg-[#e9eff6] text-[#0a3566] hover:bg-[#dce6f2]'
                  }`}
                >
                  <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{sharingLive ? 'Stop GPS live' : 'Bagikan GPS live'}</span>
                </button>
              )}
              <a
                href={gmapsUrl}
                target="_blank"
                rel="noreferrer"
                className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-extrabold text-[#0a3566] hover:bg-[#f4f7fb]"
              >
                {hasLiveCustomer && isActingDriver ? (
                  <Navigation className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {hasLiveCustomer && isActingDriver && !effectiveDropoffPoint
                    ? 'Navigasi ke live GPS'
                    : hasAnyRouteCoords
                      ? 'Rute Google Maps'
                      : effectiveDropoffPoint
                        ? 'Arahkan ke tujuan'
                        : 'Cari di Google Maps'}
                </span>
              </a>
            </div>

            {geoInfo && (
              <GeoHelpNotice
                info={geoInfo}
                compact
                onRetry={toggleLiveShare}
                onDismiss={() => setGeoInfo(null)}
              />
            )}
          </div>

          {/* Route Timeline & Price Summary */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="relative min-w-0 flex-1 pl-6">
                <div className="absolute bottom-2 left-[7px] top-2.5 w-px border-l-2 border-dashed border-slate-200" aria-hidden="true" />
                <div className="relative pb-2.5">
                  <span className="absolute -left-6 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0a3566] text-[9px] font-extrabold text-[#f7ca14]">
                    A
                  </span>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Jemput / Beli</div>
                  <div className="break-words text-xs font-bold text-[#022638]">
                    {resolvedLinkPickup?.label && extractGmapsUrl(order.pickup_detail)
                      ? resolvedLinkPickup.label
                      : order.pickup_detail}
                  </div>
                  {rawPickupUrl && (
                    <a
                      href={rawPickupUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#0a3566] underline underline-offset-2"
                    >
                      <ExternalLink className="h-2.5 w-2.5" /> Buka link Maps asal
                    </a>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute -left-6 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#f7ca14] text-[9px] font-extrabold text-[#022638]">
                    B
                  </span>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Tujuan</div>
                  <div className="break-words text-xs font-bold text-[#022638]">
                    {resolvedLinkDropoff?.label && extractGmapsUrl(order.dropoff_detail)
                      ? resolvedLinkDropoff.label
                      : order.dropoff_detail}
                  </div>
                  {rawDropoffUrl && (
                    <a
                      href={rawDropoffUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#0a3566] underline underline-offset-2"
                    >
                      <ExternalLink className="h-2.5 w-2.5" /> Buka link Maps tujuan
                    </a>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const text = [
                    `${order.service_type === 'jastip' ? 'Jastip' : 'Anjem'} Nesstip`,
                    `A: ${order.pickup_detail}`,
                    `B: ${order.dropoff_detail}`,
                    order.item_notes ? `Catatan: ${order.item_notes}` : ''
                  ].filter(Boolean).join('\n');
                  try {
                    await navigator.clipboard?.writeText(text);
                    setCopiedRoute(true);
                    onToast?.('Rute disalin ke clipboard.', 'success');
                    setTimeout(() => setCopiedRoute(false), 1600);
                  } catch {
                    onToast?.('Gagal menyalin rute.', 'warning');
                  }
                }}
                className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-bold text-[#0a3566] hover:bg-[#eef3f8]"
              >
                {copiedRoute ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                {copiedRoute ? 'Disalin' : 'Salin'}
              </button>
            </div>

            {order.item_notes && (() => {
              const rawNote = String(order.item_notes || '');
              const extraMatch = rawNote.match(/\(\+(\d+)\s*tempat beli\)/i);
              const cleanNote = rawNote.replace(/\s*\(\+\d+\s*tempat beli\)\s*/i, '').trim();
              return (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f5f7fa] px-3 py-2 text-xs text-slate-700">
                  {cleanNote && (
                    <span>
                      <strong className="text-[#022638]">Catatan:</strong> {cleanNote}
                    </span>
                  )}
                  {extraMatch && (
                    <span className="rounded-full bg-[#fff6cf] px-2 py-0.5 text-[10px] font-extrabold text-[#755800]">
                      +{extraMatch[1]} tempat beli
                    </span>
                  )}
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">
                  {order.payment_method === 'qris' ? 'QRIS Dinamis' : 'Bayar di tempat'}
                  {order.item_budget > 0 && ` · Barang ${fmtRp(order.item_budget)}`}
                  {` · Jasa ${fmtRp(order.service_fee)}`}
                </div>
                <p className="text-[10px] text-slate-500">
                  Harga dari Nesstip hanya acuan — tarif akhir bisa disepakati bersama driver.
                </p>
                {!showPostAcceptTabs && order.status === 'open' ? (
                  <p className="text-[10px] font-semibold text-slate-400">
                    Pembayaran {order.payment_method === 'qris' ? 'QRIS' : 'tunai'} &amp; chat aktif setelah driver mengambil pesanan.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('payment')}
                      className={`anim-press inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        order.payment_status === 'paid'
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-[#0a3566]/8 text-[#0a3566] hover:bg-[#0a3566]/14'
                      }`}
                    >
                      {order.payment_method === 'qris' ? <QrCode className="h-3 w-3" /> : <CreditCard className="h-3 w-3" />}
                      {order.payment_status === 'paid'
                        ? 'Lihat bukti lunas →'
                        : isActingDriver && order.payment_status === 'pending_verification'
                          ? 'Cek bukti bayar →'
                          : `Buka pembayaran ${order.payment_method === 'qris' ? 'QRIS' : 'Tunai'} →`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('chat')}
                      className="anim-press inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-700 hover:bg-[#e9eff6] hover:text-[#0a3566]"
                    >
                      <MessageCircle className="h-3 w-3" />
                      Chat{unreadChat > 0 ? ` (${unreadChat} baru)` : messages.length > 0 ? ` (${messages.length})` : ''} →
                    </button>
                  </div>
                )}
              </div>
              <span className="num text-lg font-extrabold text-[#0a3566]">{fmtRp(order.total_price)}</span>
            </div>

            {['accepted', 'heading', 'in_progress'].includes(order.status) &&
              (isCustomer || isAssignedDriver || isAdmin) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0a3566]/15 bg-[#f7f9fc] px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-[#0a3566]">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Kode ketemu {order.service_type === 'jastip' ? '/ serah terima' : '/ jemput'}
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Cocokkan kode ini saat bertemu {isCustomer ? 'driver' : 'pemesan'} agar tidak salah orang.
                    </p>
                  </div>
                  <span className="num shrink-0 rounded-lg bg-[#0a3566] px-2.5 py-1 text-sm font-extrabold tracking-[0.2em] text-[#f7ca14]">
                    {getOrderHandshakeCode(order.id)}
                  </span>
                </div>
              )}
          </div>

          {/* Celebratory Completed Banner with GPU-only Confetti */}
          {showCompletedHero && (
            <div className="relative overflow-hidden rounded-3xl border border-emerald-200 bg-[linear-gradient(135deg,#ecfdf5_0%,#fffdf2_100%)] p-5 text-center">
              {celebrate && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  {[
                    { left: '10%', bg: '#f7ca14', delay: '0ms' },
                    { left: '22%', bg: '#0a3566', delay: '90ms' },
                    { left: '35%', bg: '#10b981', delay: '40ms' },
                    { left: '48%', bg: '#f7ca14', delay: '140ms' },
                    { left: '61%', bg: '#0a3566', delay: '60ms' },
                    { left: '74%', bg: '#10b981', delay: '110ms' },
                    { left: '86%', bg: '#f7ca14', delay: '20ms' }
                  ].map((c, idx) => (
                    <span
                      key={idx}
                      className="confetti-piece"
                      style={{ left: c.left, backgroundColor: c.bg, animationDelay: c.delay }}
                    />
                  ))}
                </div>
              )}
              <div className="anim-pop-check mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/25">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h3 className="text-base font-extrabold text-[#022638]">Pesanan Selesai!</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Terima kasih sudah memakai Nesstip UNNES. Semoga harimu lancar!
              </p>
            </div>
          )}

          {/* Mutual Confirmation Banner when the OTHER party clicked Selesai */}
          {order.status !== 'completed' && order.status !== 'cancelled' && isCustomer && drvConfirmed && !custConfirmed && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
              <p className="font-extrabold">Driver sudah menandai pesanan selesai.</p>
              <p className="text-[11px]">Apakah kamu sudah sampai / menerima barang titipan dengan baik?</p>
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    title: 'Konfirmasi pesanan selesai?',
                    description: 'Pesanan akan resmi ditutup dan selesai.',
                    confirmLabel: 'Ya, sudah selesai',
                    tone: 'emerald',
                    run: () => handleMutualComplete('customer')
                  })
                }
                className="anim-press h-9 w-full rounded-xl bg-emerald-600 font-extrabold text-white"
              >
                Konfirmasi Selesai
              </button>
            </div>
          )}

          {order.status !== 'completed' && order.status !== 'cancelled' && isActingDriver && custConfirmed && !drvConfirmed && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
              <p className="font-extrabold">Customer sudah menandai pesanan selesai.</p>
              <p className="text-[11px]">Konfirmasi jika pengantaran dan pembayaran sudah beres.</p>
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    title: 'Konfirmasi pesanan selesai?',
                    description: 'Pesanan akan resmi ditutup dan masuk hitungan selesai kamu.',
                    confirmLabel: 'Ya, selesai',
                    tone: 'emerald',
                    run: () => handleMutualComplete('driver')
                  })
                }
                className="anim-press h-9 w-full rounded-xl bg-emerald-600 font-extrabold text-white"
              >
                Konfirmasi Selesai
              </button>
            </div>
          )}

          {/* Driver Controls — HANYA untuk driver yang bertugas (atau admin yang bukan pemesan!) */}
          {isActingDriver && order.status !== 'completed' && order.status !== 'cancelled' && (
            <div className="space-y-1.5">
              {isAdmin && !isAssignedDriver && (
                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Aksi Override Admin
                </span>
              )}
              <div className="flex flex-wrap gap-2">
                {order.status === 'accepted' && (
                  <button
                    type="button"
                    onClick={() =>
                      openConfirm({
                        title: 'Mulai jalan menuju lokasi?',
                        description: 'Status order akan berubah menjadi Otw menuju lokasi.',
                        confirmLabel: 'Ya, Otw',
                        tone: 'navy',
                        run: () => onUpdateOrder(order.id, { status: 'heading' })
                      })
                    }
                    className="anim-press h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-white"
                  >
                    Otw menuju lokasi
                  </button>
                )}
                {order.status === 'heading' && (
                  <button
                    type="button"
                    onClick={() =>
                      openConfirm({
                        title: 'Mulai pengantaran?',
                        description: 'Status order akan berubah menjadi Sedang berjalan.',
                        confirmLabel: 'Ya, sedang mengantar',
                        tone: 'navy',
                        run: () => onUpdateOrder(order.id, { status: 'in_progress' })
                      })
                    }
                    className="anim-press h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-white"
                  >
                    Sedang mengantar
                  </button>
                )}
                {(order.status === 'in_progress' || order.status === 'heading') && (
                  <button
                    type="button"
                    disabled={drvConfirmed}
                    onClick={() =>
                      openConfirm({
                        title: 'Tandai pesanan selesai?',
                        description:
                          (custConfirmed
                            ? 'Customer sudah mengonfirmasi — pesanan langsung resmi selesai.'
                            : 'Customer akan menerima dialog konfirmasi selesai untuk menutup order.') + unpaidFinishNote,
                        confirmLabel: 'Ya, tandai selesai',
                        tone: 'emerald',
                        run: () => handleMutualComplete('driver')
                      })
                    }
                    className="anim-press h-10 flex-1 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="mr-1 inline h-4 w-4" />
                    {drvConfirmed ? 'Menunggu konfirmasi customer...' : 'Selesaikan order'}
                  </button>
                )}
              </div>
              {drvConfirmed && !custConfirmed && (
                <button
                  type="button"
                  disabled={confirmRemindBusy}
                  onClick={async () => {
                    setConfirmRemindBusy(true);
                    try {
                      await sendConfirmDoneWaReminder(order.id);
                      onToast?.('Pengingat konfirmasi selesai terkirim ke WA customer!', 'success');
                    } catch (err) {
                      onToast?.(err?.message || 'Gagal mengirim pengingat WA.', 'warning');
                    } finally {
                      setConfirmRemindBusy(false);
                    }
                  }}
                  className="anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                >
                  <WhatsAppIcon className="h-3.5 w-3.5" />
                  <span>{confirmRemindBusy ? 'Mengirim pengingat WA...' : 'Ingatkan Customer via WA'}</span>
                </button>
              )}
            </div>
          )}

          {/* Balanced Action Bar: Mutual Complete / Open Cancel / Price-Mismatch Cancel */}
          {((isCustomer && ['accepted', 'heading', 'in_progress'].includes(order.status) && !drvConfirmed) ||
            (isCustomer && order.status === 'open') ||
            ((isCustomer || isAssignedDriver) && ['accepted', 'heading', 'in_progress'].includes(order.status) && order.payment_status !== 'paid')) && (
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
              {isCustomer && order.status === 'accepted' && !drvConfirmed && (
                <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-900">
                  Tombol <strong>Tandai pesanan selesai</strong> akan aktif setelah driver mulai <strong>Otw</strong> atau <strong>Jalan</strong>.
                </p>
              )}

              {isCustomer &&
                ['heading', 'in_progress'].includes(order.status) &&
                !drvConfirmed && (
                  <button
                    type="button"
                    disabled={custConfirmed}
                    onClick={() =>
                      openConfirm({
                        title: 'Tandai pesanan sudah selesai?',
                        description:
                          'Driver akan diminta konfirmasi balik agar order resmi selesai.' + unpaidFinishNote,
                        confirmLabel: 'Ya, sudah selesai',
                        tone: 'emerald',
                        run: () => handleMutualComplete('customer')
                      })
                    }
                    className="anim-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {custConfirmed ? 'Menunggu konfirmasi driver...' : 'Tandai pesanan selesai'}
                  </button>
                )}
              {isCustomer && custConfirmed && !drvConfirmed && ['heading', 'in_progress'].includes(order.status) && (
                <button
                  type="button"
                  disabled={confirmRemindBusy}
                  onClick={async () => {
                    setConfirmRemindBusy(true);
                    try {
                      await sendConfirmDoneWaReminder(order.id);
                      onToast?.('Pengingat konfirmasi selesai terkirim ke WA driver!', 'success');
                    } catch (err) {
                      onToast?.(err?.message || 'Gagal mengirim pengingat WA.', 'warning');
                    } finally {
                      setConfirmRemindBusy(false);
                    }
                  }}
                  className="anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                >
                  <WhatsAppIcon className="h-3.5 w-3.5" />
                  <span>{confirmRemindBusy ? 'Mengirim pengingat WA...' : 'Ingatkan Driver via WA'}</span>
                </button>
              )}

              {isCustomer && order.status === 'open' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={cancelWaitSec > 0}
                    onClick={() => {
                      const createdMs = order.created_at ? new Date(order.created_at).getTime() : 0;
                      if (createdMs && !Number.isNaN(createdMs) && Math.max(0, Date.now() - createdMs) < MIN_CUSTOMER_CANCEL_MS) {
                        onToast?.(`Tunggu ${MIN_CUSTOMER_CANCEL_LABEL} setelah order dibuat sebelum membatalkan.`, 'warning');
                        return;
                      }
                      openConfirm({
                        title: 'Yakin ingin membatalkan pesanan?',
                        description:
                          'Peringatan: pesanan terbuka ini akan langsung dihapus dari papan order. Membatalkan order secara sembarangan dapat merugikan driver yang sudah bersiap dan tercatat oleh admin.',
                        confirmLabel: 'Ya, tetap batalkan',
                        tone: 'rose',
                        run: () => {
                          const ms = order.created_at ? new Date(order.created_at).getTime() : 0;
                          if (ms && !Number.isNaN(ms) && Math.max(0, Date.now() - ms) < MIN_CUSTOMER_CANCEL_MS) {
                            onToast?.(`Tunggu ${MIN_CUSTOMER_CANCEL_LABEL} setelah order dibuat sebelum membatalkan.`, 'warning');
                            return Promise.resolve();
                          }
                          return onUpdateOrder(order.id, {
                            status: 'cancelled',
                            cancelled_by: 'customer',
                            cancel_reason: 'Dibatalkan pemesan sebelum diambil driver'
                          }).then(async () => {
                            const lim = await recordCustomerDailyCancelCooldown(profile?.id);
                            if (lim?.limited) {
                              onToast?.(
                                `Pesanan dibatalkan. Batas batal harian (${MAX_CUSTOMER_DAILY_CANCELS}×/24 jam) tercapai — jeda otomatis 30 menit aktif.`,
                                'warning'
                              );
                            } else {
                              onToast?.('Pesanan dibatalkan.', 'warning');
                            }
                          });
                        }
                      });
                    }}
                    className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {cancelWaitSec > 0 ? `Batalkan pesanan (${fmtCancelWait(cancelWaitSec)})` : 'Batalkan pesanan'}
                  </button>
                  <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] leading-relaxed text-[#755800]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      {cancelWaitSec > 0
                        ? <>Pesanan baru bisa dibatalkan setelah <strong>{MIN_CUSTOMER_CANCEL_LABEL}</strong> untuk mencegah pembatalan iseng / salah pencet.</>
                        : <><strong>Peringatan:</strong> maks <strong>{MAX_CUSTOMER_DAILY_CANCELS}× batal / 24 jam</strong>. Melebihi batas memicu jeda otomatis <strong>30 menit</strong>.</>}
                    </span>
                  </p>
                </div>
              )}

              {(isCustomer || isAssignedDriver || (isAdmin && !isCustomer)) &&
                ['accepted', 'heading', 'in_progress'].includes(order.status) &&
                order.payment_status !== 'paid' && (
                  <button
                    type="button"
                    disabled={isCustomer && !isAssignedDriver && !isAdmin && cancelWaitSec > 0}
                    onClick={() => {
                      if (isCustomer && !isAssignedDriver && !isAdmin && cancelWaitSec > 0) {
                        onToast?.(`Tunggu ${MIN_CUSTOMER_CANCEL_LABEL} setelah order dibuat sebelum membatalkan.`, 'warning');
                        return;
                      }
                      setPriceCancelReason(
                        isAssignedDriver ? 'Toko / tempat tutup' : 'Ongkir terlalu tinggi'
                      );
                      setPriceCancelNote('');
                      setPriceCancelOpen(true);
                    }}
                    className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-[#fff9db] px-3 text-xs font-extrabold text-[#755800] hover:bg-[#fff3bf] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    {isAssignedDriver || isAdmin
                      ? 'Batalkan order (toko tutup / harga)'
                      : cancelWaitSec > 0
                        ? `Batalkan (harga tak cocok) (${fmtCancelWait(cancelWaitSec)})`
                        : 'Batalkan (harga tak cocok)'}
                  </button>
                )}
            </div>
          )}

          {/* Matched Payment / Chat Shortcut replaces inline QRIS block */}

          {/* Quick Actions: WhatsApp + Templates, Repeat Order & Report */}
          {(waUrl || (isCustomer && onRepeatOrder && (order.status === 'completed' || order.status === 'cancelled')) || (counterpartyId && counterpartyId !== profile?.id && (isCustomer || isAssignedDriver))) && (
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
              <div className="grid grid-cols-2 gap-2">
                {waUrl && !(isCustomer && order.driver_id && order.status !== 'cancelled') && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="anim-press col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-xs font-extrabold text-[#022638] hover:bg-[#20bd5a]"
                  >
                    <WhatsAppIcon className="h-4 w-4" /> Hubungi {isCustomer ? 'driver' : 'pemesan'} via WhatsApp
                  </a>
                )}
                {waUrl && (
                  <button
                    type="button"
                    onClick={() => setShowWaTemplates((v) => !v)}
                    className="anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#25D366]/35 bg-[#f0fdf4] px-3 text-xs font-bold text-[#128C7E] hover:bg-[#25D366]/15"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5 text-[#16A34A]" />
                    {showWaTemplates ? 'Tutup template WA' : 'Template WA'}
                  </button>
                )}
                {counterpartyId && counterpartyId !== profile?.id && (isCustomer || isAssignedDriver) && (
                  <button
                    type="button"
                    onClick={() => {
                      setReportReason(isCustomer ? 'Tidak merespons' : 'Order fiktif / troll');
                      setReportDetails('');
                      setReportOpen(true);
                    }}
                    className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 ${
                      waUrl ? '' : 'col-span-2'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" /> Laporkan {isCustomer ? 'driver' : 'customer'}
                  </button>
                )}
                {['accepted', 'heading', 'in_progress'].includes(order.status) &&
                  (isCustomer || isAssignedDriver) && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const code = getOrderHandshakeCode(order.id);
                          const plate = driverProfileObj?.vehicle_info ? ` (${driverProfileObj.vehicle_info})` : '';
                          const text = [
                            `Info perjalanan Nesstip (${order.service_type === 'jastip' ? 'Jastip' : 'Anjem'})`,
                            `Kode: ${code}`,
                            order.driver_name ? `Driver: ${order.driver_name}${plate}` : '',
                            `A: ${order.pickup_detail}`,
                            `B: ${order.dropoff_detail}`,
                            `Status: ${(ORDER_STATUS_META[order.status] || ORDER_STATUS_META.accepted).label}`,
                            typeof window !== 'undefined' ? window.location.origin : 'https://nesstip.my.id'
                          ].filter(Boolean).join('\n');
                          try {
                            if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                              await navigator.share({ title: `Perjalanan Nesstip #${code}`, text });
                              return;
                            }
                            await navigator.clipboard?.writeText(text);
                            onToast?.('Info perjalanan disalin untuk dibagikan.', 'success');
                          } catch (err) {
                            if (err?.name !== 'AbortError') {
                              onToast?.('Gagal membagikan info perjalanan.', 'warning');
                            }
                          }
                        }}
                        className="anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-[#f7f9fc] px-3 text-xs font-bold text-[#0a3566] hover:bg-[#e9eff6]"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Bagikan rute
                      </button>
                      <a
                        href={buildCsWaUrl(
                          `Halo CS Nesstip, butuh bantuan darurat/kendala order ${order.id} (Kode ${getOrderHandshakeCode(order.id)}): ${order.pickup_detail} → ${order.dropoff_detail} | Status: ${(ORDER_STATUS_META[order.status] || ORDER_STATUS_META.accepted).label}`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-[#fff9db] px-3 text-xs font-bold text-[#755800] hover:bg-[#fff3bf]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-amber-700" /> CS / Darurat
                      </a>
                    </>
                  )}
                {isCustomer && onRepeatOrder && (order.status === 'completed' || order.status === 'cancelled') && (
                  <button
                    type="button"
                    onClick={() => onRepeatOrder(order)}
                    className="anim-press col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#0a3566]/25 bg-[#e9eff6] px-3.5 text-xs font-extrabold text-[#0a3566] hover:bg-[#dce6f2]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Pesan ulang rute ini
                  </button>
                )}
              </div>

              {showWaTemplates && waUrl && counterparty?.phone && (
                <div className="anim-fade flex flex-wrap gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
                  {quickTemplates.map((tpl) => {
                    const text = `Halo ${counterparty.full_name || ''}, ${tpl} (Order Nesstip: ${order.pickup_detail} → ${order.dropoff_detail})`;
                    return (
                      <a
                        key={tpl}
                        href={buildWaUrl(counterparty.phone, text)}
                        target="_blank"
                        rel="noreferrer"
                        className="anim-press rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        {tpl}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Customer Favorite Driver Button */}
          {isCustomer && order.driver_id && order.status === 'completed' && onToggleFavoriteDriver && (
            <button
              type="button"
              onClick={() => onToggleFavoriteDriver(order.driver_id, order.driver_name)}
              className={`anim-press inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold ${
                favoriteDriverIds.includes(order.driver_id)
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-white text-[#0a3566] hover:bg-rose-50'
              }`}
            >
              <Heart className={`h-4 w-4 ${favoriteDriverIds.includes(order.driver_id) ? 'fill-rose-500 text-rose-500' : ''}`} />
              {favoriteDriverIds.includes(order.driver_id)
                ? `${order.driver_name} ada di Driver Favorit`
                : `Simpan ${order.driver_name} sebagai Driver Favorit`}
            </button>
          )}

          {/* Polished 2-Way Rating: Customer → Driver */}
          {isCustomer && order.status === 'completed' && !order.rating && (
            <div className="space-y-3 rounded-2xl border border-[#f7ca14]/70 bg-[linear-gradient(180deg,#fffdf0_0%,#ffffff_100%)] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#022638]">Beri rating untuk {order.driver_name}</div>
                  <p className="text-[11px] text-slate-500">Bantu mahasiswa lain memilih driver terbaik.</p>
                </div>
                <span className="rounded-full bg-[#fff3bf] px-2.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                  {RATING_LABELS[ratingHover || ratingVal]}
                </span>
              </div>
              <div className="flex items-center gap-1" onMouseLeave={() => setRatingHover(0)}>
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= (ratingHover || ratingVal);
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setRatingHover(star)}
                      onClick={() => setRatingVal(star)}
                      className="anim-press rounded-lg p-1 transition-transform hover:scale-110"
                    >
                      <Star className={`h-7 w-7 transition-colors ${active ? 'fill-[#f7ca14] text-[#d4a400]' : 'text-slate-200'}`} />
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOMER_REVIEW_CHIPS.map((chip) => {
                  const active = reviewText.toLowerCase().includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        setReviewText((prev) => {
                          if (prev.toLowerCase().includes(chip.toLowerCase())) return prev;
                          return prev.trim() ? `${prev.trim()}, ${chip}` : chip;
                        })
                      }
                      className={`anim-press rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-[#0a3566] text-[#f7ca14]'
                          : 'border border-amber-200 bg-white text-[#755800] hover:bg-amber-50'
                      }`}
                    >
                      + {chip}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  maxLength={240}
                  placeholder="Tulis ulasan singkat..."
                  className="h-10 flex-1 rounded-xl border border-amber-200 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                />
                <button
                  type="button"
                  disabled={ratingBusy}
                  onClick={async () => {
                    setRatingBusy(true);
                    try {
                      await onUpdateOrder(order.id, { rating: ratingVal, review: reviewText.trim() });
                      onToast?.('Terima kasih atas ratingnya untuk driver!', 'success');
                    } catch (err) {
                      onToast?.(err?.message || 'Gagal menyimpan rating.', 'error');
                    } finally {
                      setRatingBusy(false);
                    }
                  }}
                  className="anim-press h-10 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
                >
                  {ratingBusy ? '...' : 'Kirim'}
                </button>
              </div>
            </div>
          )}

          {/* Submitted Customer → Driver Rating Summary (visible to BOTH sides!) */}
          {order.status === 'completed' && Number(order.rating) > 0 && (isCustomer || isAssignedDriver || isAdmin) && (
            <div className="space-y-1.5 rounded-2xl border border-amber-200/80 bg-[#fffdf2] px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[#022638]">
                  Rating untuk {order.driver_name || 'driver'}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className={`h-3.5 w-3.5 ${s <= Number(order.rating) ? 'fill-[#f7ca14] text-[#d4a400]' : 'text-slate-200'}`} />
                  ))}
                  <strong className="num ml-1 text-[11px] font-extrabold text-[#755800]">{Number(order.rating).toFixed(1)}</strong>
                </span>
              </div>
              {order.review && <p className="text-[11px] leading-relaxed text-slate-600">“{order.review}”</p>}
            </div>
          )}

          {/* Polished 2-Way Rating: Driver → Customer */}
          {isActingDriver && order.status === 'completed' && !order.customer_rating && (
            <div className="space-y-3 rounded-2xl border border-[#0a3566]/20 bg-[linear-gradient(180deg,#f4f7fb_0%,#ffffff_100%)] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#022638]">
                    Nilai pemesan: {order.customer_name}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Bantu driver lain mengenali pemesan kooperatif.
                  </p>
                </div>
                <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0a3566]">
                  {RATING_LABELS[custRatingHover || custRatingVal]}
                </span>
              </div>
              <div className="flex items-center gap-1" onMouseLeave={() => setCustRatingHover(0)}>
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= (custRatingHover || custRatingVal);
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setCustRatingHover(star)}
                      onClick={() => setCustRatingVal(star)}
                      className="anim-press rounded-lg p-1 transition-transform hover:scale-110"
                    >
                      <Star className={`h-7 w-7 transition-colors ${active ? 'fill-[#f7ca14] text-[#d4a400]' : 'text-slate-200'}`} />
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DRIVER_REVIEW_CHIPS.map((chip) => {
                  const active = custReviewText.toLowerCase().includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        setCustReviewText((prev) => {
                          if (prev.toLowerCase().includes(chip.toLowerCase())) return prev;
                          return prev.trim() ? `${prev.trim()}, ${chip}` : chip;
                        })
                      }
                      className={`anim-press rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-[#0a3566] text-[#f7ca14]'
                          : 'border border-slate-200 bg-white text-[#0a3566] hover:bg-[#e9eff6]'
                      }`}
                    >
                      + {chip}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  value={custReviewText}
                  onChange={(e) => setCustReviewText(e.target.value)}
                  maxLength={240}
                  placeholder="Catatan singkat pemesan (opsional)..."
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                />
                <button
                  type="button"
                  disabled={custRatingBusy}
                  onClick={async () => {
                    setCustRatingBusy(true);
                    try {
                      await onUpdateOrder(order.id, {
                        customer_rating: custRatingVal,
                        customer_review: custReviewText.trim()
                      });
                      onToast?.('Penilaian pemesan tersimpan. Makasih!', 'success');
                    } catch (err) {
                      onToast?.(err?.message || 'Gagal menyimpan penilaian. Jalankan migrate_v30_two_way_rating_and_phone.sql di Supabase.', 'warning');
                    } finally {
                      setCustRatingBusy(false);
                    }
                  }}
                  className="anim-press h-10 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
                >
                  {custRatingBusy ? '...' : 'Kirim'}
                </button>
              </div>
            </div>
          )}

          {/* Submitted Driver → Customer Rating Summary (visible to BOTH sides!) */}
          {order.status === 'completed' && Number(order.customer_rating) > 0 && (isAssignedDriver || isAdmin || isCustomer) && (
            <div className="space-y-1.5 rounded-2xl border border-[#0a3566]/15 bg-[#f7f9fc] px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[#022638]">
                  Rating untuk {order.customer_name || 'pemesan'}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className={`h-3.5 w-3.5 ${s <= Number(order.customer_rating) ? 'fill-[#f7ca14] text-[#d4a400]' : 'text-slate-200'}`} />
                  ))}
                  <strong className="num ml-1 text-[11px] font-extrabold text-[#0a3566]">{Number(order.customer_rating).toFixed(1)}</strong>
                </span>
              </div>
              {order.customer_review && (
                <p className="text-[11px] leading-relaxed text-slate-600">“{order.customer_review}”</p>
              )}
            </div>
          )}

            </>
          )}
          </div>
        )}

        {/* Persistent Slim Bottom Quick-Switch Bar on Ringkasan tab (only after driver is matched & not open) */}
        {Boolean(order.driver_id) && order.status !== 'open' && effectiveTab === 'overview' && order.status !== 'cancelled' && (
          <div className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setActiveTab('payment')}
              className={`anim-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
                isActingDriver && order.payment_status === 'pending_verification'
                  ? 'bg-amber-500 text-white'
                  : order.payment_status === 'paid'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
              }`}
            >
              {order.payment_method === 'qris' ? <QrCode className="h-4 w-4 shrink-0" /> : <CreditCard className="h-4 w-4 shrink-0" />}
              <span className="truncate">
                {order.payment_status === 'paid'
                  ? 'Lunas · Lihat bukti'
                  : isJastipAwaitingTotal
                    ? isActingDriver
                      ? 'Isi total belanja jastip'
                      : 'Menunggu total belanja'
                    : isActingDriver && order.payment_status === 'pending_verification'
                      ? 'Cek bukti bayar'
                      : order.payment_method === 'qris'
                        ? `Bayar QRIS · ${fmtRp(order.total_price)}`
                        : `Tunai · ${fmtRp(order.total_price)}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className="anim-press relative inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-[#f4f7fb] px-4 text-xs font-extrabold text-[#0a3566] hover:bg-[#e9eff6]"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Chat</span>
              {unreadChat > 0 && (
                <span className="num flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
                  {unreadChat}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Fullscreen Receipt Viewer */}
      {showReceiptFullscreen && order.receipt_url && typeof document !== 'undefined' && createPortal(
        <div className="anim-fade fixed inset-0 z-[125] flex flex-col justify-between bg-[#022638] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold">Foto Struk / Nota Belanja</h3>
              <p className="text-xs text-blue-100">
                Belanja {fmtRp(order.item_budget || 0)} + Jasa driver {fmtRp(order.service_fee || 0)} = <strong className="text-[#f7ca14]">{fmtRp(order.total_price)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReceiptFullscreen(false)}
              className="anim-press flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="my-4 flex flex-1 items-center justify-center overflow-hidden rounded-3xl bg-white p-3">
            <img src={order.receipt_url} alt="Struk Belanja Layar Penuh" className="max-h-full max-w-full object-contain" />
          </div>
          <button
            type="button"
            onClick={() => setShowReceiptFullscreen(false)}
            className="anim-press h-11 w-full rounded-xl bg-[#f7ca14] text-sm font-extrabold text-[#022638]"
          >
            Tutup struk
          </button>
        </div>,
        document.body
      )}

      {/* Fullscreen Proof Card to Show Directly to Driver */}
      {showProofFullscreen && order.payment_proof_url && typeof document !== 'undefined' && createPortal(
        <div className="anim-fade fixed inset-0 z-[120] flex flex-col justify-between bg-[#022638] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${payMeta.color}`}>
                {payMeta.label}
              </span>
              <h3 className="mt-1 text-base font-extrabold">Bukti Pembayaran Nesstip</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowProofFullscreen(false)}
              className="anim-press flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="my-4 flex flex-1 items-center justify-center overflow-hidden rounded-3xl bg-white p-3">
            <img
              src={order.payment_proof_url}
              alt="Bukti Pembayaran Layar Penuh"
              className="max-h-full max-w-full object-contain"
            />
          </div>

          <div className="space-y-3 rounded-2xl bg-white/10 p-4 text-center backdrop-blur-sm">
            <div className="num text-3xl font-extrabold text-[#f7ca14]">{fmtRp(order.total_price)}</div>
            <p className="truncate text-xs text-blue-100">
              {order.pickup_detail} → {order.dropoff_detail}
            </p>
            <button
              type="button"
              onClick={() => setShowProofFullscreen(false)}
              className="anim-press h-11 w-full rounded-xl bg-[#f7ca14] text-sm font-extrabold text-[#022638]"
            >
              Tutup tampilan bukti
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Cancel / Release Order Dialog (fair: no penalty for closed shop / stale order!) */}
      {priceCancelOpen && typeof document !== 'undefined' && (() => {
        const isForceCancel = (isAssignedDriver || (isAdmin && !isCustomer)) && DRIVER_NO_PENALTY_REASONS.includes(priceCancelReason);
        const customerCancelBlock = isCustomer && !isAssignedDriver && !isAdmin ? cancelWaitSec : 0;
        const effectiveCd = isForceCancel ? 0 : Math.max(priceCancelCd, customerCancelBlock);
        const reasonList = isAssignedDriver || (isAdmin && !isCustomer)
          ? [
              ...DRIVER_NO_PENALTY_REASONS,
              'Harga belanja / ongkir tidak sepakat',
              'Tarif jauh dari acuan',
              'Lainnya'
            ]
          : [
              'Ongkir terlalu tinggi',
              'Harga belanja / ongkir tidak sepakat',
              'Tarif jauh dari acuan',
              'Lainnya'
            ];

        return createPortal(
        <div
          onClick={() => !priceCancelBusy && setPriceCancelOpen(false)}
          className="anim-fade fixed inset-0 z-[135] flex items-end justify-center bg-[#022638]/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (effectiveCd > 0) return;
              if (isCustomer && !isAssignedDriver && !isAdmin) {
                const ms = order.created_at ? new Date(order.created_at).getTime() : 0;
                if (ms && !Number.isNaN(ms) && Math.max(0, Date.now() - ms) < MIN_CUSTOMER_CANCEL_MS) {
                  onToast?.(`Tunggu ${MIN_CUSTOMER_CANCEL_LABEL} setelah order dibuat sebelum membatalkan.`, 'warning');
                  return;
                }
              }
              setPriceCancelBusy(true);
              const reasonFull = [priceCancelReason, priceCancelNote.trim()].filter(Boolean).join(' — ');
              try {
                if (isForceCancel) {
                  await onUpdateOrder(order.id, {
                    status: 'cancelled',
                    cancel_reason: `[Batal driver] ${reasonFull}`,
                    cancelled_by: isAdmin && !isAssignedDriver ? 'admin' : 'driver'
                  });
                  onToast?.('Pesanan dibatalkan & ditutup agar tidak diambil driver lain (tanpa sanksi).', 'success');
                } else if (isAssignedDriver) {
                  await onUpdateOrder(order.id, {
                    status: 'open',
                    driver_id: null,
                    driver_name: '',
                    driver_qris_url: '',
                    driver_qris_payload: '',
                    driver_is_unnes_verified: false,
                    driver_is_admin_recommended: false,
                    cancel_reason: `[Driver lepas] ${reasonFull}`,
                    cancelled_by: 'driver'
                  });
                  await onApplyPenalty?.('driver');
                  onToast?.('Order dilepas ke driver lain. Sanksi jeda 5 menit diterapkan.', 'warning');
                } else {
                  await onUpdateOrder(order.id, {
                    status: 'cancelled',
                    cancel_reason: `[Customer batal] ${reasonFull}`,
                    cancelled_by: 'customer'
                  });
                  await onApplyPenalty?.('customer');
                  onToast?.('Pesanan dibatalkan. Sanksi jeda 3 menit diterapkan.', 'warning');
                }
                setPriceCancelOpen(false);
              } catch (err) {
                onToast?.(
                  err?.message || 'Gagal membatalkan. Pastikan migrate_v19 / v21 sudah dijalankan di Supabase.',
                  'error'
                );
              } finally {
                setPriceCancelBusy(false);
              }
            }}
            className="anim-dialog w-full max-w-md space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="flex items-center gap-2 text-base font-extrabold">
                  <AlertTriangle className={`h-4 w-4 ${isForceCancel ? 'text-rose-600' : 'text-amber-600'}`} />
                  {isForceCancel ? 'Batalkan & tutup pesanan?' : isAssignedDriver ? 'Lepas atau batalkan pesanan?' : 'Batalkan karena harga tak cocok?'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isForceCancel
                    ? 'Pesanan langsung ditutup (tidak dilempar ke driver lain) dan kamu TIDAK kena sanksi jeda.'
                    : isAssignedDriver
                      ? 'Order akan dilepas kembali agar driver lain bisa mengambil.'
                      : 'Pesanan ini akan dibatalkan dan tidak dilanjutkan.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriceCancelOpen(false)}
                aria-label="Tutup dialog"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isForceCancel ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
                <strong>Tanpa sanksi:</strong> Alasan seperti <em>toko tutup</em>, <em>order lama dari kemarin</em>, atau <em>pemesan tak merespons</em> tidak terkena jeda 5 menit.
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-300 bg-[#fff9db] p-3 text-xs leading-relaxed text-[#6b5000]">
                <strong>Sanksi anti-iseng:</strong>{' '}
                {isAssignedDriver
                  ? 'Kamu akan terkena jeda 5 menit tidak bisa mengambil order baru, dan tercatat di riwayat evaluasi admin.'
                  : 'Kamu akan terkena jeda 3 menit tidak bisa membuat order baru, dan tercatat di riwayat evaluasi admin.'}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {reasonList.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPriceCancelReason(preset)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    priceCancelReason === preset
                      ? DRIVER_NO_PENALTY_REASONS.includes(preset)
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#0a3566] text-[#f7ca14]'
                      : 'border border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <input
              maxLength={200}
              value={priceCancelNote}
              onChange={(e) => setPriceCancelNote(e.target.value)}
              placeholder={isForceCancel ? 'Info singkat (cth: toko sudah tutup sejak jam 21.00)...' : 'Catatan tambahan opsional...'}
              className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
            />

            <div className="flex gap-2">
              <button
                type="button"
                disabled={priceCancelBusy}
                onClick={() => setPriceCancelOpen(false)}
                className="h-10 flex-1 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={priceCancelBusy || effectiveCd > 0}
                className="anim-press h-10 flex-1 rounded-xl bg-rose-600 text-xs font-extrabold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {priceCancelBusy
                  ? 'Memproses...'
                  : effectiveCd > 0
                    ? `Tunggu ${effectiveCd} dtk`
                    : isForceCancel
                      ? 'Batalkan & tutup order'
                      : isAssignedDriver
                        ? 'Lepas order'
                        : 'Batalkan order'}
              </button>
            </div>
          </form>
        </div>,
        document.body
        );
      })()}

      {/* Report Modal (Driver / Customer Abuse Protection) */}
      {reportOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => !reportBusy && setReportOpen(false)}
          className="anim-fade fixed inset-0 z-[130] flex items-end justify-center bg-[#022638]/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setReportBusy(true);
              try {
                await createOrderReport({
                  orderId: order.id,
                  reporter: profile,
                  reportedUserId: counterpartyId,
                  reportedName: isCustomer ? order.driver_name : order.customer_name,
                  reportedRole: isCustomer ? 'driver' : 'customer',
                  reason: reportReason,
                  details: reportDetails
                });
                setReportOpen(false);
                setReportDetails('');
                onToast?.('Laporan terkirim ke Admin Nesstip untuk ditinjau.', 'success');
              } catch (err) {
                onToast?.(err?.message || 'Gagal mengirim laporan. Jalankan migrate_v10_reports.sql dulu.', 'error');
              } finally {
                setReportBusy(false);
              }
            }}
            className="anim-dialog w-full max-w-md space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold">
                  <Flag className="h-4 w-4 text-rose-600" />
                  Laporkan {isCustomer ? 'driver' : 'customer'}
                </h3>
                <p className="text-xs text-slate-500">
                  Terlapor: <strong>{isCustomer ? order.driver_name : order.customer_name}</strong> · hanya dilihat Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Tutup form laporan"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Order fiktif / troll',
                'Tidak merespons',
                'Salah tarif / curang',
                'Bukti bayar palsu',
                'Perilaku tidak sopan',
                'Lainnya'
              ].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setReportReason(reason)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    reportReason === reason
                      ? 'bg-rose-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-rose-50'
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              maxLength={800}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Ceritakan kronologi singkat agar admin mudah mengecek (percakapan order ikut bisa diperiksa admin)..."
              className="w-full rounded-2xl border border-slate-300 bg-[#f8fafc] p-3 text-xs outline-none focus:border-rose-500 focus:bg-white"
            />

            <div className="flex gap-2">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportOpen(false)}
                className="h-10 flex-1 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="anim-press h-10 flex-1 rounded-xl bg-rose-600 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {reportBusy ? 'Mengirim...' : 'Kirim laporan'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
      <ActionConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Ya, lanjutkan'}
        tone={confirmAction?.tone || 'navy'}
        busy={actionBusy}
        onCancel={() => !actionBusy && setConfirmAction(null)}
        onConfirm={runConfirmAction}
      />
    </div>
  );
}
