import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Flame,
  FlaskConical,
  ListChecks,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShoppingBag,
  Tag,
  Trash2,
  UploadCloud,
  Users,
  Wallet,
  X,
  ZoomIn
} from 'lucide-react';
import {
  aggregatePoShoppingList,
  buildPoShareMessage,
  buildPoShareUrl,
  buildWaUrl,
  calcPoItemsEstimate,
  calcPoServiceFee,
  fmtRp,
  formatDisplayName,
  formatPoCloseTimeWib,
  formatPoFeeLabel,
  formatPoItemsText,
  GACOAN_LEVELS,
  GACOAN_MENU_PRESETS,
  hasValidWaPhone,
  isGacoanPlace,
  isKopiKenanganPlace,
  isPoPerItemMode,
  isValidWaPhone,
  KOPI_KENANGAN_MENU_PRESETS,
  KOPI_KENANGAN_OPTIONS,
  parsePoItemsFromEntry,
  playSfx,
  POPULAR_JASTIP_SPOTS,
  UNNES_SPOTS
} from '../data/unnes';
import {
  createJastipPool,
  createOrderReport,
  fetchOpenPos,
  joinJastipPool,
  updateJastipPool,
  updateJastipPoolOrder,
  uploadImage
} from '../lib/nesstipApi';
import {
  buildDynamicQris,
  getEnvDefaultQrisPayload,
  isValidQrisPayload,
  renderQrDataUrl
} from '../lib/qris';
import { supabase } from '../lib/supabase';
import { formatPhonePretty, parseCoordsFromText, PoMapZoomModal, ReceiptZoomModal } from './PoBuyerTools';
import { SlidingSegmented } from './SlidingSegmented';
import { WhatsAppIcon } from './WhatsAppIcon';

const DEMO_POOL_ID = 'demo_po_gacoan_preview';

function canAccessPoDemo(profile) {
  return profile?.role === 'admin';
}

function isDemoId(id) {
  return String(id || '').startsWith('demo_');
}

function createDemoSeed(profile) {
  const now = Date.now();
  const closesAt = new Date(now + 2 * 60 * 60_000).toISOString();
  const pool = {
    id: DEMO_POOL_ID,
    host_id: profile?.id || 'demo_host',
    host_name: `${profile?.full_name || 'Admin'} (Demo Host)`,
    host_avatar: profile?.avatar_url || '',
    place_name: 'Mie Gacoan Banyumanik (Sukun Raya)',
    delivery_area: 'Sekaran / Banaran / Kampus UNNES',
    note: 'MODE DEMO — hanya terlihat di akun Admin. Aman untuk tes alur order, bayar QRIS, upload bukti, laporan & kelola host.',
    fee_per_person: 0,
    fee_per_item: 5000,
    max_slots: 5,
    closes_at: closesAt,
    status: 'open',
    created_at: new Date(now).toISOString(),
    is_demo: true
  };
  const order = {
    id: 'demo_order_1',
    pool_id: DEMO_POOL_ID,
    customer_id: profile?.id || 'demo_cust',
    customer_name: `${profile?.full_name || 'Pemesan'} (Demo)`,
    items_text: '2× Mie Gacoan (Lv 2), 1× Udang Keju',
    items_json: [
      { name: 'Mie Gacoan', qty: 2, variant: 'Lv 2', note: 'pangsit dipisah', est_price: 10000 },
      { name: 'Udang Keju', qty: 1, variant: '', note: '', est_price: 9000 }
    ],
    item_count: 3,
    dropoff_detail: 'FMIPA (D6), Sekaran (-7.05220, 110.39010)',
    payment_method: 'qris',
    item_total: 29000,
    receipt_url: '',
    status: 'joined',
    created_at: new Date(now).toISOString(),
    is_demo: true
  };
  return { pool, order };
}

const PO_REPORT_REASONS = [
  'Host tidak merespons / terlalu lama',
  'Harga tidak sesuai kesepakatan',
  'Pesanan salah atau kurang',
  'Stok habis tapi status belum berubah',
  'Dugaan penipuan / pelanggaran',
  'Lainnya'
];

const POOL_ORDER_STATUS = {
  joined: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  bought: { label: 'Sudah dibeli', cls: 'bg-sky-50 text-sky-900 border-sky-200' },
  delivered: { label: 'Diterima', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'Batal', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

function formatTimeLeft(closesAt, nowMs) {
  const diff = new Date(closesAt).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'Waktu habis';
  const mins = Math.ceil(diff / 60_000);
  if (mins < 60) return `${mins} mnt lagi`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}j ${rem}m lagi` : `${hrs} jam lagi`;
}

function readCheckedKeys(poolId) {
  try {
    const raw = JSON.parse(localStorage.getItem(`nesstip_po_checked_${poolId}`) || '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function saveCheckedKeys(poolId, setObj) {
  try {
    localStorage.setItem(`nesstip_po_checked_${poolId}`, JSON.stringify([...setObj]));
  } catch {
    // ignore storage errors
  }
}

export function OpenPoPanel({
  profile,
  initialPoolId = '',
  initialSearch = '',
  onConsumeInitialPool,
  onConsumeInitialSearch,
  onRequireWa,
  onOpenCountChange,
  onToast
}) {
  const [pools, setPools] = useState([]);
  const [poolOrders, setPoolOrders] = useState([]);
  const [counts, setCounts] = useState({});
  const [missingTable, setMissingTable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveStatus, setLiveStatus] = useState('connecting'); // 'live' | 'connecting'
  const [tab, setTab] = useState('all'); // 'all' | 'hosted' | 'joined'
  const [searchPo, setSearchPo] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Create PO modal
  const [createOpen, setCreateOpen] = useState(false);
  const [placeName, setPlaceName] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('Sekaran / Banaran / Kampus UNNES');
  const [feeMode, setFeeMode] = useState('per_item'); // 'per_item' | 'flat'
  const [feePerPerson, setFeePerPerson] = useState(5000);
  const [feePerItem, setFeePerItem] = useState(5000);
  const [maxSlots, setMaxSlots] = useState(5);
  const [durationMins, setDurationMins] = useState(60);
  const [customDurMode, setCustomDurMode] = useState(false);
  const [customDurValue, setCustomDurValue] = useState('90');
  const [customDurUnit, setCustomDurUnit] = useState('minutes'); // 'minutes' | 'hours'
  const [note, setNote] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  // Share / Deep-link Dialog
  const [detailPool, setDetailPool] = useState(null);
  const [shareModalPool, setShareModalPool] = useState(null);

  // Join PO modal (per-item builder)
  const [joinTarget, setJoinTarget] = useState(null);
  const [joinItems, setJoinItems] = useState([]); // [{ id, name, qty, variant, note, est_price }]
  const [menuCategory, setMenuCategory] = useState('Mie');
  const [selectedLevel, setSelectedLevel] = useState('Lv 2');
  const [customItemName, setCustomItemName] = useState('');
  const [customItemNote, setCustomItemNote] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [joinDropoff, setJoinDropoff] = useState('');
  const [locLoading, setLocLoading] = useState(false);
  const [locNote, setLocNote] = useState({ tone: '', text: '' });
  const [joinPay, setJoinPay] = useState('qris');
  const [joinBusy, setJoinBusy] = useState(false);
  const [confirmJoinOpen, setConfirmJoinOpen] = useState(false);
  const [kenanganOption, setKenanganOption] = useState('Normal');

  // Report modal (pemesan tidak bisa batal sendiri, tapi bisa lapor dengan alasan jelas)
  const [reportTarget, setReportTarget] = useState(null); // { entry, pool }
  const [reportReason, setReportReason] = useState(PO_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  // Manage hosted PO modal
  const [managePoolId, setManagePoolId] = useState('');
  const [manageTab, setManageTab] = useState('aggregate'); // 'aggregate' | 'buyers'
  const [buyerFilter, setBuyerFilter] = useState('all'); // 'all' | 'joined' | 'bought' | 'delivered'
  const [buyerProfiles, setBuyerProfiles] = useState({});
  const [zoomMap, setZoomMap] = useState(null); // { lat, lng, label, buyerName }
  const [zoomProof, setZoomProof] = useState(null); // { url, title }
  const [payTarget, setPayTarget] = useState(null); // { entry, pool }
  const [hostQrisInfo, setHostQrisInfo] = useState(null); // { qris_payload, qris_url, name }
  const [payUploadBusy, setPayUploadBusy] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [checkedItems, setCheckedItems] = useState(() => new Set());
  const [copiedId, setCopiedId] = useState('');
  const [manualTotals, setManualTotals] = useState({});
  const [savingTotalId, setSavingTotalId] = useState('');

  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';
  const showDemoToggle = canAccessPoDemo(profile);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetchOpenPos();
      setPools(res.pools);
      setPoolOrders(res.orders);
      setCounts(res.counts);
      setMissingTable(res.missingTable);
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const tick = setInterval(() => setNowTick(Date.now()), 30_000);
    // Fallback silent poll every 20s when tab is visible (keeps campus Wi-Fi reliable)
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') void loadData();
    }, 20_000);
    const onFocus = () => void loadData();
    const onVis = () => {
      if (document.visibilityState === 'visible') void loadData();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);

    if (!supabase) {
      setLiveStatus('connecting');
      return () => {
        clearInterval(tick);
        clearInterval(poll);
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVis);
      };
    }

    const ch = supabase
      .channel('nesstip-open-po-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jastip_pools' }, (payload) => {
        if (payload.eventType === 'INSERT' && payload.new) {
          setPools((prev) => [payload.new, ...prev.filter((p) => p.id !== payload.new.id)]);
        } else if (payload.eventType === 'UPDATE' && payload.new) {
          setPools((prev) => prev.map((p) => (p.id === payload.new.id ? { ...p, ...payload.new } : p)));
        } else if (payload.eventType === 'DELETE' && payload.old?.id) {
          setPools((prev) => prev.filter((p) => p.id !== payload.old.id));
        }
        void loadData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jastip_pool_orders' }, (payload) => {
        if (payload.eventType === 'INSERT' && payload.new) {
          setPoolOrders((prev) => (prev.some((o) => o.id === payload.new.id) ? prev : [...prev, payload.new]));
        } else if (payload.eventType === 'UPDATE' && payload.new) {
          setPoolOrders((prev) => prev.map((o) => (o.id === payload.new.id ? { ...o, ...payload.new } : o)));
        } else if (payload.eventType === 'DELETE' && payload.old?.id) {
          setPoolOrders((prev) => prev.filter((o) => o.id !== payload.old.id));
        }
        void loadData();
      })
      .subscribe((status) => {
        setLiveStatus(status === 'SUBSCRIBED' ? 'live' : 'connecting');
      });

    return () => {
      clearInterval(tick);
      clearInterval(poll);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
      supabase.removeChannel(ch);
    };
  }, [loadData]);

  useEffect(() => {
    if (managePoolId) {
      setCheckedItems(readCheckedKeys(managePoolId));
      setManageTab('aggregate');
      setBuyerFilter('all');
    }
  }, [managePoolId]);

  useEffect(() => {
    if (!createOpen && !joinTarget && !managePoolId && !confirmJoinOpen && !reportTarget && !detailPool && !shareModalPool && !payTarget) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (zoomMap || zoomProof) return;
      if (payTarget && !payUploadBusy) setPayTarget(null);
      else if (confirmJoinOpen && !joinBusy) setConfirmJoinOpen(false);
      else if (reportTarget && !reportBusy) setReportTarget(null);
      else if (shareModalPool) setShareModalPool(null);
      else if (detailPool) setDetailPool(null);
      else if (createOpen && !createBusy) setCreateOpen(false);
      else if (joinTarget && !joinBusy) setJoinTarget(null);
      else if (managePoolId) setManagePoolId('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [createOpen, createBusy, joinTarget, joinBusy, managePoolId, zoomMap, zoomProof, payTarget, payUploadBusy, confirmJoinOpen, reportTarget, reportBusy, detailPool, shareModalPool]);

  // Auto-filter pencarian jika diarahkan dari form Jastip (mis. Mie Gacoan)
  useEffect(() => {
    const q = String(initialSearch || '').trim();
    if (!q) return;
    setTab('all');
    setSearchPo(q);
    onConsumeInitialSearch?.();
  }, [initialSearch, onConsumeInitialSearch]);

  // Buka dialog otomatis jika user masuk lewat link share /po/<poolId>
  useEffect(() => {
    const targetId = String(initialPoolId || '').trim();
    if (!targetId || loading) return;
    const localFound = pools.find((p) => p.id === targetId);
    if (localFound) {
      setDetailPool(localFound);
      playSfx('pop');
      onConsumeInitialPool?.();
      return;
    }
    if (!supabase) {
      onConsumeInitialPool?.();
      return;
    }
    let active = true;
    supabase
      .from('jastip_pools')
      .select('*')
      .eq('id', targetId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        if (data) {
          setPools((prev) => (prev.some((p) => p.id === data.id) ? prev : [data, ...prev]));
          setDetailPool(data);
          playSfx('pop');
        } else {
          onToast?.('Link Open PO tidak ditemukan atau sudah dihapus.', 'warning');
        }
        onConsumeInitialPool?.();
      });
    return () => {
      active = false;
    };
  }, [initialPoolId, loading, pools, onConsumeInitialPool, onToast]);

  const ordersByPool = useMemo(() => {
    const map = {};
    for (const o of poolOrders) {
      if (!map[o.pool_id]) map[o.pool_id] = [];
      map[o.pool_id].push(o);
    }
    return map;
  }, [poolOrders]);

  const myJoinedPoolIds = useMemo(
    () => new Set(poolOrders.filter((o) => o.customer_id === profile?.id && o.status !== 'cancelled').map((o) => o.pool_id)),
    [poolOrders, profile?.id]
  );

  const visiblePools = useMemo(() => {
    const q = searchPo.trim().toLowerCase();
    return pools.filter((p) => {
      if (tab === 'hosted' && p.host_id !== profile?.id) return false;
      else if (tab === 'joined' && !myJoinedPoolIds.has(p.id)) return false;
      else if (tab === 'all' && !(p.status === 'open' && new Date(p.closes_at).getTime() > nowTick)) {
        if (!q) return false;
      }
      if (!q) return true;
      return (
        String(p.id || '').toLowerCase().includes(q) ||
        buildPoShareUrl(p.id).toLowerCase().includes(q) ||
        String(p.place_name || '').toLowerCase().includes(q) ||
        String(p.host_name || '').toLowerCase().includes(q)
      );
    });
  }, [pools, tab, profile?.id, myJoinedPoolIds, nowTick, searchPo]);

  const managedPool = useMemo(
    () => pools.find((p) => p.id === managePoolId) || null,
    [pools, managePoolId]
  );

  const managedActiveOrders = useMemo(
    () => (managedPool ? (ordersByPool[managedPool.id] || []).filter((o) => o.status !== 'cancelled') : []),
    [managedPool, ordersByPool]
  );

  const managedAggregate = useMemo(
    () => aggregatePoShoppingList(managedActiveOrders),
    [managedActiveOrders]
  );

  // Ambil nomor WA & avatar pemesan khusus saat Host/Admin membuka modal Kelola Peserta
  useEffect(() => {
    if (!managedPool || !supabase) return undefined;
    const canSeeBuyers = managedPool.host_id === profile?.id || profile?.role === 'admin';
    if (!canSeeBuyers) return undefined;
    const ids = [...new Set(managedActiveOrders.map((o) => o.customer_id).filter(Boolean))];
    if (ids.length === 0) return undefined;
    let active = true;
    supabase
      .from('profiles')
      .select('id,phone,full_name,avatar_url')
      .in('id', ids)
      .then(({ data }) => {
        if (!active || !Array.isArray(data)) return;
        setBuyerProfiles((prev) => {
          const next = { ...prev };
          for (const row of data) {
            if (row?.id) next[row.id] = row;
          }
          return next;
        });
      });
    return () => {
      active = false;
    };
  }, [managedPool, managedActiveOrders, profile?.id, profile?.role]);

  const managedBuyerStats = useMemo(() => {
    if (!managedPool) return { bought: 0, delivered: 0, totalBill: 0 };
    let bought = 0;
    let delivered = 0;
    let totalBill = 0;
    for (const o of managedActiveOrders) {
      if (o.status === 'bought') bought += 1;
      if (o.status === 'delivered') delivered += 1;
      const items = parsePoItemsFromEntry(o);
      const est = calcPoItemsEstimate(items);
      const fee = calcPoServiceFee(managedPool, est.totalQty || o.item_count || 1);
      const goods = Number(o.item_total || 0) > 0 ? Number(o.item_total) : est.estSubtotal;
      totalBill += goods + fee;
    }
    return { bought, delivered, totalBill };
  }, [managedPool, managedActiveOrders]);

  const filteredManagedOrders = useMemo(
    () => managedActiveOrders.filter((o) => (buyerFilter === 'all' ? true : o.status === buyerFilter)),
    [managedActiveOrders, buyerFilter]
  );

  const copyPlainText = async (text, key, msg) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(key);
      onToast?.(msg, 'success');
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      onToast?.('Gagal menyalin otomatis.', 'warning');
    }
  };

  const joinSummary = useMemo(() => {
    const { totalQty, estSubtotal } = calcPoItemsEstimate(joinItems);
    const serviceFee = joinTarget ? calcPoServiceFee(joinTarget, totalQty) : 0;
    const perItemMode = isPoPerItemMode(joinTarget);
    return { totalQty, estSubtotal, serviceFee, estTotal: estSubtotal + serviceFee, perItemMode };
  }, [joinItems, joinTarget]);

  const openPoolsCount = useMemo(
    () => pools.filter((p) => !isDemoId(p.id) && p.status === 'open' && new Date(p.closes_at).getTime() > nowTick).length,
    [pools, nowTick]
  );

  useEffect(() => {
    onOpenCountChange?.(openPoolsCount);
  }, [openPoolsCount, onOpenCountChange]);

  const isJoinGacoan = isGacoanPlace(joinTarget?.place_name);
  const isJoinKenangan = isKopiKenanganPlace(joinTarget?.place_name);
  const activeMenuPresets = isJoinGacoan ? GACOAN_MENU_PRESETS : isJoinKenangan ? KOPI_KENANGAN_MENU_PRESETS : [];
  const activeMenuCategories = isJoinGacoan ? ['Mie', 'Dimsum', 'Minuman'] : isJoinKenangan ? ['Kopi', 'Non-Kopi', 'Pastry'] : [];

  const handleOpenCreate = () => {
    if (!hasValidWaPhone(profile)) {
      onRequireWa?.('driver', () => setCreateOpen(true));
      return;
    }
    setFeeMode('per_item');
    setFeePerItem(5000);
    setFeePerPerson(5000);
    setCreateOpen(true);
  };

  const effectiveDurationMins = useMemo(() => {
    if (!customDurMode) return durationMins;
    const raw = Math.max(1, Number(customDurValue) || 60);
    const mins = customDurUnit === 'hours' ? raw * 60 : raw;
    return Math.max(10, Math.min(72 * 60, Math.round(mins)));
  }, [customDurMode, durationMins, customDurValue, customDurUnit]);

  const handleSharePool = async (pool) => {
    const url = buildPoShareUrl(pool.id);
    const text = buildPoShareMessage(pool);
    playSfx('pop');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Open PO · ${pool.place_name}`, text, url });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(`share-${pool.id}`);
      onToast?.('Pesan & link Open PO disalin — siap tempel di WA!', 'success');
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      setShareModalPool(pool);
    }
  };

  const handleCreatePool = async (e) => {
    e.preventDefault();
    if (!placeName.trim()) {
      onToast?.('Isi nama tempat / toko tujuan dulu.', 'warning');
      return;
    }
    const cleanFeePerItem = Math.round(Number(feePerItem) || 0);
    const cleanFeePerPerson = Math.round(Number(feePerPerson) || 0);
    const cleanSlots = Math.round(Number(maxSlots) || 0);
    if (feeMode === 'per_item' && cleanFeePerItem < 500) {
      onToast?.('Biaya per item minimal Rp 500.', 'warning');
      return;
    }
    if (feeMode !== 'per_item' && cleanFeePerPerson < 1000) {
      onToast?.('Jasa dasar minimal Rp 1.000.', 'warning');
      return;
    }
    if (cleanSlots < 1 || cleanSlots > 20) {
      onToast?.('Maks. slot orang harus antara 1 sampai 20.', 'warning');
      return;
    }
    setCreateBusy(true);
    try {
      const closesAt = new Date(Date.now() + effectiveDurationMins * 60_000).toISOString();
      const sendFeePerPerson = feeMode === 'per_item' ? 0 : cleanFeePerPerson;
      const sendFeePerItem = feeMode === 'per_item' ? cleanFeePerItem : Math.max(0, cleanFeePerItem);
      const created = await createJastipPool({
        host: profile,
        place_name: placeName,
        delivery_area: deliveryArea,
        note,
        fee_per_person: sendFeePerPerson,
        fee_per_item: sendFeePerItem,
        max_slots: cleanSlots,
        closes_at: closesAt
      });
      setPools((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setPlaceName('');
      setNote('');
      setFeeMode('per_item');
      setFeePerItem(5000);
      setCustomDurMode(false);
      setDurationMins(60);
      setCreateOpen(false);
      setTab('hosted');
      setShareModalPool(created);
      playSfx('success');
      onToast?.(
        `Open PO "${created.place_name}" aktif (${formatPoFeeLabel(created)})!`,
        'success'
      );
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal membuka PO. Coba ulangi beberapa saat lagi.', 'error');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleOpenJoin = (pool) => {
    if (!hasValidWaPhone(profile)) {
      onRequireWa?.('order', () => handleOpenJoin(pool));
      return;
    }
    setJoinItems([]);
    setMenuCategory(isKopiKenanganPlace(pool?.place_name) ? 'Kopi' : 'Mie');
    setSelectedLevel('Lv 2');
    setKenanganOption('Normal');
    setCustomItemName('');
    setCustomItemNote('');
    setCustomItemPrice('');
    setJoinDropoff('');
    setLocNote({ tone: '', text: '' });
    setLocLoading(false);
    setJoinPay('qris');
    setConfirmJoinOpen(false);
    setJoinTarget(pool);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocNote({ tone: 'err', text: 'Perangkat ini belum mendukung GPS. Ketik alamat manual atau pilih chip lokasi.' });
      return;
    }
    setLocLoading(true);
    setLocNote({ tone: '', text: '' });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const coordLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        let resolvedLabel = `Lokasi terkini (${coordLabel})`;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=id`,
            { headers: { Accept: 'application/json' } }
          );
          if (res.ok) {
            const json = await res.json();
            const addr = json?.address || {};
            const shortParts = [
              addr.amenity || addr.building || addr.shop || addr.road,
              addr.neighbourhood || addr.suburb || addr.village
            ].filter(Boolean);
            const clean = shortParts.length > 0
              ? shortParts.join(', ')
              : String(json?.display_name || '').split(',').slice(0, 2).join(', ').trim();
            if (clean) resolvedLabel = `${clean} (${coordLabel})`;
          }
        } catch {
          // fallback cleanly to GPS coordinates
        }
        setJoinDropoff(resolvedLabel);
        setLocNote({ tone: 'ok', text: 'Lokasi terkini berhasil terisi. Kamu bisa tambah patokan kamar/gang bila perlu.' });
        setLocLoading(false);
        onToast?.('Lokasi terkini dipakai untuk titik antar.', 'success');
      },
      (err) => {
        setLocLoading(false);
        const denied = err?.code === 1;
        setLocNote({
          tone: 'err',
          text: denied
            ? 'Izin lokasi ditolak browser. Aktifkan izin GPS atau ketik titik antar manual.'
            : 'Lokasi belum terbaca. Pastikan GPS aktif lalu coba lagi.'
        });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  };

  const addPresetItem = (preset) => {
    const variant = preset.hasLevel ? selectedLevel : preset.hasOption ? kenanganOption : '';
    const normNote = customItemNote.trim();
    playSfx('tap');
    setJoinItems((prev) => {
      const idx = prev.findIndex(
        (it) =>
          it.name.toLowerCase() === preset.name.toLowerCase() &&
          (it.variant || '').toLowerCase() === variant.toLowerCase() &&
          (it.note || '').toLowerCase() === normNote.toLowerCase()
      );
      if (idx >= 0) {
        return prev.map((it, i) => (i === idx ? { ...it, qty: Math.min(50, it.qty + 1) } : it));
      }
      return [
        ...prev,
        {
          id: `${preset.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: preset.name,
          qty: 1,
          variant,
          note: normNote,
          est_price: preset.est_price || 0
        }
      ];
    });
    if (normNote) setCustomItemNote('');
  };

  const addCustomItem = () => {
    const name = customItemName.trim();
    if (!name) return;
    playSfx('pop');
    const estPrice = Math.max(0, parseInt(String(customItemPrice || '').replace(/\D/g, ''), 10) || 0);
    setJoinItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        qty: 1,
        variant: '',
        note: customItemNote.trim(),
        est_price: estPrice
      }
    ]);
    setCustomItemName('');
    setCustomItemNote('');
    setCustomItemPrice('');
  };

  const updateJoinQty = (id, delta) => {
    playSfx('tap');
    setJoinItems((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const updateJoinItemNote = (id, value) => {
    setJoinItems((prev) => prev.map((it) => (it.id === id ? { ...it, note: value.slice(0, 80) } : it)));
  };

  // Lapis 1 -> buka dialog konfirmasi akhir (lapis 2)
  const handleJoinStepOne = (e) => {
    e.preventDefault();
    if (!joinTarget || joinItems.length === 0 || !joinDropoff.trim()) return;
    playSfx('pop');
    setConfirmJoinOpen(true);
  };

  const handleToggleDemo = () => {
    if (!showDemoToggle) return;
    if (demoEnabled) {
      setDemoEnabled(false);
      setPools((prev) => prev.filter((p) => !isDemoId(p.id)));
      setPoolOrders((prev) => prev.filter((o) => !isDemoId(o.id) && !isDemoId(o.pool_id)));
      setCounts((prev) => {
        const next = { ...prev };
        delete next[DEMO_POOL_ID];
        return next;
      });
      if (isDemoId(managePoolId)) setManagePoolId('');
      if (isDemoId(detailPool?.id)) setDetailPool(null);
      if (isDemoId(payTarget?.pool?.id)) setPayTarget(null);
      onToast?.('Mode Demo dimatikan.', 'info');
      return;
    }
    const { pool, order } = createDemoSeed(profile);
    setDemoEnabled(true);
    setPools((prev) => [pool, ...prev.filter((p) => !isDemoId(p.id))]);
    setPoolOrders((prev) => [order, ...prev.filter((o) => !isDemoId(o.id))]);
    setCounts((prev) => ({ ...prev, [DEMO_POOL_ID]: 1 }));
    setTab('all');
    playSfx('pop');
    onToast?.('Mode Demo aktif! Hanya terlihat di akun Admin.', 'success');
  };

  // Ambil QRIS host saat customer membuka dialog Bayar QRIS Open PO
  useEffect(() => {
    if (!payTarget?.pool) {
      setHostQrisInfo(null);
      return undefined;
    }
    const { pool } = payTarget;
    if (isDemoId(pool.id)) {
      setHostQrisInfo({
        qris_payload: profile?.qris_payload || getEnvDefaultQrisPayload() || '',
        qris_url: profile?.qris_url || '',
        name: pool.host_name
      });
      return undefined;
    }
    if (!supabase || !pool.host_id) return undefined;
    let active = true;
    supabase
      .from('profiles')
      .select('id,full_name,qris_payload,qris_url')
      .eq('id', pool.host_id)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setHostQrisInfo({
          qris_payload: data?.qris_payload || getEnvDefaultQrisPayload() || '',
          qris_url: data?.qris_url || '',
          name: data?.full_name || pool.host_name
        });
      });
    return () => {
      active = false;
    };
  }, [payTarget, profile?.qris_payload, profile?.qris_url]);

  const handleUploadPaymentProof = async (entry, pool, file) => {
    if (!file) return;
    setPayUploadBusy(true);
    try {
      let proofUrl = '';
      if (isDemoId(pool.id) || isDemoId(entry.id)) {
        proofUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca gambar bukti bayar.'));
          reader.readAsDataURL(file);
        });
        setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? { ...x, receipt_url: proofUrl } : x)));
        setPayTarget((cur) => (cur ? { ...cur, entry: { ...cur.entry, receipt_url: proofUrl } } : cur));
      } else {
        proofUrl = await uploadImage('payment-proofs', file, `po-pay-${entry.id}`);
        const up = await updateJastipPoolOrder(entry.id, { receipt_url: proofUrl });
        setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
        setPayTarget((cur) => (cur ? { ...cur, entry: up } : cur));
      }
      playSfx('success');
      onToast?.('Bukti pembayaran berhasil dikirim! Host bisa langsung cek & zoom.', 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal mengunggah bukti bayar.', 'error');
    } finally {
      setPayUploadBusy(false);
    }
  };

  // Lapis 2 -> kirim titipan final ke Supabase (atau lokal bila demo)
  const executeJoinSubmit = async () => {
    if (!joinTarget || joinItems.length === 0 || !joinDropoff.trim()) return;
    setJoinBusy(true);
    try {
      const cleanItems = joinItems.map(({ name, qty, variant, note: n, est_price }) => ({
        name,
        qty,
        variant: variant || '',
        note: n || '',
        est_price: Number(est_price) || 0
      }));
      const itemsText = formatPoItemsText(cleanItems);
      const { totalQty } = calcPoItemsEstimate(cleanItems);
      let created;
      if (isDemoId(joinTarget.id)) {
        created = {
          id: `demo_order_${Date.now()}`,
          pool_id: joinTarget.id,
          customer_id: profile?.id || 'demo_cust',
          customer_name: profile?.full_name || 'Pemesan Demo',
          items_text: itemsText,
          items_json: cleanItems,
          item_count: totalQty,
          dropoff_detail: joinDropoff,
          payment_method: joinPay,
          item_total: 0,
          receipt_url: '',
          status: 'joined',
          created_at: new Date().toISOString(),
          is_demo: true
        };
      } else {
        created = await joinJastipPool({
          poolId: joinTarget.id,
          customer: profile,
          items_text: itemsText,
          items_json: cleanItems,
          item_count: totalQty,
          dropoff_detail: joinDropoff,
          payment_method: joinPay
        });
      }
      setPoolOrders((prev) => [...prev.filter((o) => o.id !== created.id), created]);
      setCounts((prev) => ({ ...prev, [joinTarget.id]: (prev[joinTarget.id] || 0) + 1 }));
      setConfirmJoinOpen(false);
      setJoinTarget(null);
      setTab('joined');
      playSfx('success');
      onToast?.(`Titipan (${totalQty} item) masuk ke Open PO!${joinPay === 'qris' ? ' Klik Bayar QRIS untuk upload bukti.' : ''}`, 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal bergabung ke PO.', 'error');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleSubmitPoReport = async (e) => {
    e.preventDefault();
    if (!reportTarget?.pool || !reportTarget?.entry) return;
    const detailClean = reportDetails.trim();
    if (!reportReason) {
      onToast?.('Pilih alasan laporan terlebih dahulu.', 'warning');
      return;
    }
    if (reportReason === 'Lainnya' && detailClean.length < 10) {
      onToast?.('Jelaskan kronologi laporan minimal 10 karakter.', 'warning');
      return;
    }
    setReportBusy(true);
    try {
      const { pool, entry } = reportTarget;
      if (isDemoId(pool.id) || isDemoId(entry.id)) {
        setReportTarget(null);
        setReportDetails('');
        setReportReason(PO_REPORT_REASONS[0]);
        playSfx('success');
        onToast?.(`[DEMO] Laporan "${reportReason}" berhasil disimulasikan (tidak masuk DB).`, 'success');
        return;
      }
      if (pool.host_id === profile?.id) {
        onToast?.('Tidak dapat melaporkan Open PO milik sendiri.', 'warning');
        return;
      }
      await createOrderReport({
        orderId: null,
        reporter: profile,
        reportedUserId: pool.host_id,
        reportedName: pool.host_name || 'Host PO',
        reportedRole: 'host_po',
        reason: `[Open PO] ${reportReason}`,
        details: [
          `PO: ${pool.place_name} (${pool.id})`,
          `Pesanan: ${entry.items_text}`,
          `Titik antar: ${entry.dropoff_detail}`,
          detailClean ? `Kronologi: ${detailClean}` : ''
        ].filter(Boolean).join('\n')
      });
      setReportTarget(null);
      setReportDetails('');
      setReportReason(PO_REPORT_REASONS[0]);
      playSfx('success');
      onToast?.('Laporan terkirim ke admin untuk ditinjau.', 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal mengirim laporan. Coba lagi.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const handleHostCancelBuyer = async (entry, pool) => {
    try {
      if (isDemoId(pool.id) || isDemoId(entry.id)) {
        setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? { ...x, status: 'cancelled' } : x)));
      } else {
        const up = await updateJastipPoolOrder(entry.id, { status: 'cancelled' });
        setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
      }
      setCounts((prev) => ({ ...prev, [pool.id]: Math.max(0, (prev[pool.id] || 1) - 1) }));
      playSfx('alert');
      onToast?.('Pesanan peserta ditutup karena stok habis.', 'info');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menutup pesanan peserta.', 'error');
    }
  };

  const toggleCheckedItem = (poolId, key) => {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveCheckedKeys(poolId, next);
      return next;
    });
  };

  const handleCopyAggregateList = async (pool) => {
    const active = (ordersByPool[pool.id] || []).filter((o) => o.status !== 'cancelled');
    const agg = aggregatePoShoppingList(active);
    const lines = [
      `Rekap Belanja Per Item: ${pool.place_name}`,
      `Total: ${agg.totalQty} pcs dari ${active.length} pemesan`,
      '',
      ...agg.items.map((it) => {
        const mark = checkedItems.has(it.key) ? '[x]' : '[ ]';
        const varTxt = it.variant ? ` (${it.variant})` : '';
        const noteTxt = it.note ? ` [${it.note}]` : '';
        const buyers = it.buyers.map((b) => `${b.name}×${b.qty}`).join(', ');
        return `${mark} ${it.qty}× ${it.name}${varTxt}${noteTxt} — ${buyers}`;
      })
    ];
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      setCopiedId(`agg-${pool.id}`);
      onToast?.('Rekap belanja per item disalin!', 'success');
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      onToast?.('Gagal menyalin rekap belanja.', 'warning');
    }
  };

  const handleCopyShoppingList = async (pool) => {
    const items = (ordersByPool[pool.id] || []).filter((o) => o.status !== 'cancelled');
    const lines = [
      `Daftar Per Pemesan PO: ${pool.place_name}`,
      `Total peserta: ${items.length} orang`,
      '',
      ...items.map((o, idx) => {
        const parsed = parsePoItemsFromEntry(o);
        const pcs = calcPoItemsEstimate(parsed).totalQty;
        return `${idx + 1}. ${formatDisplayName(o.customer_name)} (${pcs} item · ${o.dropoff_detail}): ${o.items_text}`;
      })
    ];
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      setCopiedId(pool.id);
      onToast?.('Daftar per pemesan disalin!', 'success');
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      onToast?.('Gagal menyalin daftar belanja.', 'warning');
    }
  };

  return (
    <div className="anim-panel min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header Banner */}
      <section className="surface-card relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#022638_0%,#0a3566_65%,#f7ca14_100%)]" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ca14] text-[#022638]">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <h2 className="text-lg font-extrabold tracking-tight text-[#022638] sm:text-xl">
                Open PO Jastip Bareng
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  liveStatus === 'live'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                <span className="relative flex h-1.5 w-1.5">
                  {liveStatus === 'live' && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${liveStatus === 'live' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                </span>
                {liveStatus === 'live' ? 'Live' : 'Sinkron...'}
              </span>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-600 sm:text-sm">
              Titip bareng biar hemat ongkir — tersedia menu cepat untuk <strong>Mie Gacoan</strong> &amp; <strong>Kopi Kenangan</strong> Banyumanik/Setiabudi. Harga dihitung transparan per item atau flat sesuai pengaturan host.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="num rounded-full bg-[#eef3f8] px-2.5 py-1 text-[#0a3566]">
                {openPoolsCount} PO terbuka
              </span>
              <span className="num rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">
                {myJoinedPoolIds.size} titipanku
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {showDemoToggle && (
              <button
                type="button"
                onClick={handleToggleDemo}
                title="Mode Demo khusus akun Admin"
                className={`anim-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-extrabold ${
                  demoEnabled
                    ? 'border-violet-400 bg-violet-600 text-white'
                    : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>{demoEnabled ? 'Demo Aktif' : 'Demo PO'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData(true)}
              title="Muat ulang Open PO"
              aria-label="Muat ulang daftar Open PO"
              className="anim-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            {isDriver ? (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="anim-press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0a3566] px-5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
              >
                <Plus className="h-4 w-4" />
                <span>Buka PO Jastip</span>
              </button>
            ) : (
              <span className="rounded-xl border border-slate-200 bg-[#f8fafc] px-3 py-2 text-[11px] font-semibold text-slate-500">
                Mau buka PO? Aktifkan driver di <strong>Profil</strong>.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Filter + Search Kode PO Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {[
            { id: 'all', label: 'PO Aktif' },
            ...(isDriver ? [{ id: 'hosted', label: 'PO yang Kubuka' }] : []),
            { id: 'joined', label: `Titipanku (${myJoinedPoolIds.size})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`anim-press shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                tab === t.id
                  ? 'border-[#0a3566] bg-[#0a3566] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-[#eef3f8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <label className="relative flex w-full items-center sm:w-64">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            value={searchPo}
            onChange={(e) => setSearchPo(e.target.value)}
            placeholder="Cari tempat / host / link PO..."
            className="h-9 w-full rounded-full border border-slate-200 bg-white pl-8 pr-3 text-xs outline-none placeholder:text-slate-400 focus:border-[#0a3566]"
          />
        </label>
      </div>

      {/* Content */}
      {missingTable ? (
        <div className="rounded-3xl border border-amber-300 bg-[#fffdf2] p-6 text-center text-xs leading-relaxed text-[#6b5000] sm:text-sm">
          <strong>Database Open PO belum diaktifkan.</strong> Jalankan{' '}
          <code>supabase/migrate_v18_receipt_and_open_po.sql</code> lalu{' '}
          <code>supabase/migrate_v20_open_po_items.sql</code> di Supabase SQL Editor.
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-3xl border border-slate-200 bg-white/70" />
          ))}
        </div>
      ) : visiblePools.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          <ShoppingBag className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          {tab === 'joined'
            ? 'Kamu belum ikut PO Jastip mana pun.'
            : tab === 'hosted'
              ? 'Belum ada PO yang kamu buka. Tekan "Buka PO Jastip" saat mau ke Gacoan atau tempat makan lain!'
              : 'Belum ada Open PO aktif saat ini. Jadilah yang pertama membuka slot!'}
        </div>
      ) : (
        <div className="anim-stagger grid min-w-0 grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {visiblePools.map((pool) => {
            const activeEntries = (ordersByPool[pool.id] || []).filter((o) => o.status !== 'cancelled');
            const filled = counts[pool.id] ?? activeEntries.length;
            const pct = Math.min(100, Math.round((filled / Math.max(1, pool.max_slots)) * 100));
            const expired = new Date(pool.closes_at).getTime() <= nowTick;
            const isFull = filled >= pool.max_slots;
            const isOpen = pool.status === 'open' && !expired && !isFull;
            const isHost = pool.host_id === profile?.id;
            const myJoin = activeEntries.find((o) => o.customer_id === profile?.id);
            const myItems = myJoin ? parsePoItemsFromEntry(myJoin) : [];
            const myEst = calcPoItemsEstimate(myItems);
            const myFee = myJoin ? calcPoServiceFee(pool, myEst.totalQty) : Number(pool.fee_per_person || 0);
            const gacoanTag = isGacoanPlace(pool.place_name);

            return (
              <article
                key={pool.id}
                className="surface-card anim-card-press flex min-w-0 flex-col justify-between gap-3.5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                        {pool.host_avatar ? (
                          <img src={pool.host_avatar} alt={pool.host_name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                        ) : (
                          formatDisplayName(pool.host_name).charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-[#022638]">{formatDisplayName(pool.host_name)}</div>
                        <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                          <Clock className="h-3 w-3 text-[#d4a400]" />
                          {pool.status !== 'open' ? 'Ditutup' : formatTimeLeft(pool.closes_at, nowTick)}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="num inline-flex items-center gap-1 rounded-full border border-amber-200 bg-[#fff6cf] px-2.5 py-1 text-[11px] font-extrabold text-[#755800]">
                        <Tag className="h-3 w-3" />
                        {formatPoFeeLabel(pool)}
                      </span>
                      <span className="text-[9px] font-semibold text-slate-500">
                        {isPoPerItemMode(pool) ? 'Biaya dihitung per item' : 'Di luar harga barang'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="break-words text-base font-extrabold leading-snug text-[#022638]">
                        {pool.place_name}
                      </h3>
                      {isDemoId(pool.id) && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-violet-300 bg-violet-100 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-800">
                          <FlaskConical className="h-2.5 w-2.5" /> DEMO
                        </span>
                      )}
                      {gacoanTag && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-700">
                          <Flame className="h-2.5 w-2.5" /> Gacoan
                        </span>
                      )}
                      {isKopiKenanganPlace(pool.place_name) && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
                          <Coffee className="h-2.5 w-2.5" /> Kopi Kenangan
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => copyPlainText(buildPoShareUrl(pool.id), `url-${pool.id}`, 'Link Open PO disalin!')}
                        title="Salin link Open PO"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-bold text-[#0a3566] hover:bg-[#eef3f8]"
                      >
                        {copiedId === `url-${pool.id}` ? <Check className="h-2.5 w-2.5 text-emerald-600" /> : <Copy className="h-2.5 w-2.5" />}
                        {copiedId === `url-${pool.id}` ? 'Link disalin' : 'Salin link'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareModalPool(pool)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#0a3566]/20 bg-[#eef3f8] px-2 py-0.5 font-bold text-[#0a3566] hover:bg-[#dce6f2]"
                      >
                        <Share2 className="h-2.5 w-2.5" />
                        Bagikan
                      </button>
                    </div>
                    <p className="inline-flex max-w-full items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                      <span className="truncate">Antar: {pool.delivery_area}</span>
                    </p>
                  </div>

                  {pool.note && (
                    <p className="rounded-xl bg-[#f8fafc] px-3 py-2 text-xs text-slate-600">{pool.note}</p>
                  )}

                  {/* Slot Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <Users className="h-3.5 w-3.5 text-[#0a3566]" />
                        <span className="num">{filled}/{pool.max_slots} slot terisi</span>
                      </span>
                      <span className={isFull ? 'text-rose-600' : 'text-emerald-700'}>
                        {isFull ? 'Penuh' : `${pool.max_slots - filled} sisa`}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${isFull ? 'bg-rose-500' : 'bg-[#0a3566]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* My join status if joined */}
                  {myJoin && (
                    <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-emerald-900">
                          Titipanmu ({myEst.totalQty || myJoin.item_count || 1} item)
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${(POOL_ORDER_STATUS[myJoin.status] || POOL_ORDER_STATUS.joined).cls}`}>
                          {(POOL_ORDER_STATUS[myJoin.status] || POOL_ORDER_STATUS.joined).label}
                        </span>
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-emerald-950">
                        {myItems.map((it, idx) => (
                          <li key={idx} className="break-words">
                            • <strong className="num">{it.qty}×</strong> {it.name}
                            {it.variant ? ` (${it.variant})` : ''}
                            {it.note ? ` — ${it.note}` : ''}
                          </li>
                        ))}
                      </ul>
                      {myJoin.item_total > 0 ? (
                        <p className="num text-[11px] font-bold text-emerald-800">
                          Barang {fmtRp(myJoin.item_total)} + {isPoPerItemMode(pool) ? `Biaya ${myEst.totalQty || 1}×${fmtRp(pool.fee_per_item)}` : 'Jasa'} {fmtRp(myFee)} = {fmtRp(myJoin.item_total + myFee)}
                        </p>
                      ) : myEst.estSubtotal > 0 ? (
                        <p className="num text-[10px] font-semibold text-emerald-700">
                          Est. barang ~{fmtRp(myEst.estSubtotal)} + {isPoPerItemMode(pool) ? `Biaya ${myEst.totalQty || 1}×${fmtRp(pool.fee_per_item)}` : 'Jasa'} {fmtRp(myFee)} = ~{fmtRp(myEst.estSubtotal + myFee)} (tunggu struk)
                        </p>
                      ) : null}
                      <div className="space-y-1.5 pt-1">
                        {myJoin.payment_method === 'qris' ? (
                          <button
                            type="button"
                            onClick={() => setPayTarget({ entry: myJoin, pool })}
                            className={`anim-press inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-extrabold ${
                              myJoin.receipt_url
                                ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                                : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
                            }`}
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>{myJoin.receipt_url ? 'Bukti terkirim · Lihat / Ganti' : 'Bayar QRIS & Upload Bukti'}</span>
                          </button>
                        ) : (
                          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-900">
                            Bayar Tunai (COD) — siapkan uang pas saat host mengantar.
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-medium text-emerald-800/80">
                            Tidak dapat dibatalkan sendiri
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setReportReason(PO_REPORT_REASONS[0]);
                              setReportDetails('');
                              setReportTarget({ entry: myJoin, pool });
                            }}
                            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50"
                          >
                            <Flag className="h-3 w-3" /> Laporkan kendala
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Button */}
                <div className="flex gap-2 border-t border-slate-100 pt-3">
                  {isHost || profile?.role === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => setManagePoolId(pool.id)}
                      className="anim-press h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                    >
                      Kelola peserta ({filled})
                    </button>
                  ) : myJoin ? (
                    <button
                      type="button"
                      disabled
                      className="h-10 flex-1 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-extrabold text-emerald-800"
                    >
                      Sudah ikut nitip
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!isOpen}
                      onClick={() => handleOpenJoin(pool)}
                      className="anim-press h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      {expired || pool.status !== 'open' ? 'PO Ditutup' : isFull ? 'Slot Penuh' : 'Ikut Nitip'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Buka PO Jastip */}
      {createOpen && (
        <div
          onClick={(e) => e.target === e.currentTarget && !createBusy && setCreateOpen(false)}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleCreatePool}
            className="anim-dialog flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-extrabold">Buka Slot Open PO</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
              <label className="block space-y-1">
                <span className="font-bold">Lokasi / Cabang Jastip</span>
                <input
                  required
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  placeholder="cth: Mie Gacoan Banyumanik (Sukun Raya)"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm outline-none focus:border-[#0a3566] focus:bg-white"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {POPULAR_JASTIP_SPOTS.slice(0, 5).map((spot) => (
                    <button
                      key={spot}
                      type="button"
                      onClick={() => setPlaceName(spot)}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-[#eef3f8]"
                    >
                      {spot}
                    </button>
                  ))}
                </div>
                {isGacoanPlace(placeName) && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[10px] font-semibold text-rose-800">
                    Cabang terdekat dari UNNES Sekaran: <strong>Banyumanik (Jl. Sukun Raya)</strong> atau <strong>Setiabudi (Tembalang)</strong>. Pemesan otomatis dapat menu Gacoan per item!
                  </p>
                )}
                {isKopiKenanganPlace(placeName) && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-semibold text-amber-900">
                    Cabang terdekat: <strong>Kopi Kenangan Ruko Banyumanik (Jl. Prof. Sudarto)</strong>. Pemesan otomatis dapat menu Kopi Kenangan!
                  </p>
                )}
              </label>

              <label className="block space-y-1">
                <span className="font-bold">Area Pengantaran</span>
                <input
                  required
                  value={deliveryArea}
                  onChange={(e) => setDeliveryArea(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
                />
              </label>

              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#022638]">Skema Harga Titip</span>
                  <div className="w-[184px]">
                    <SlidingSegmented
                      size="sm"
                      tone="navy"
                      ariaLabel="Skema harga Open PO"
                      value={feeMode}
                      onChange={setFeeMode}
                      options={[
                        { value: 'per_item', label: 'Per item' },
                        { value: 'flat', label: 'Flat / org' }
                      ]}
                    />
                  </div>
                </div>

                {feeMode === 'per_item' ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="font-bold text-[#022638]">Biaya per item (Rp)</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={feePerItem === 0 ? '' : String(feePerItem)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 7);
                            setFeePerItem(digits ? Number(digits) : 0);
                          }}
                          placeholder="cth: 5000"
                          className="num h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold outline-none focus:border-[#0a3566]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[#022638]">Maks. slot orang</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={maxSlots === 0 ? '' : String(maxSlots)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                            setMaxSlots(digits ? Number(digits) : 0);
                          }}
                          placeholder="1–20"
                          className="num h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold outline-none focus:border-[#0a3566]"
                        />
                      </label>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] leading-relaxed text-[#6b5000]">
                      Contoh: menu <strong>Rp 10.000</strong> + <strong>{fmtRp(feePerItem)}/item</strong> → 1× <strong>{fmtRp(10000 + Number(feePerItem || 0))}</strong> · 3× <strong>{fmtRp(3 * (10000 + Number(feePerItem || 0)))}</strong> total.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block space-y-1">
                        <span className="font-bold">Jasa dasar</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={feePerPerson === 0 ? '' : String(feePerPerson)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 7);
                            setFeePerPerson(digits ? Number(digits) : 0);
                          }}
                          placeholder="5000"
                          className="num h-10 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold">+Item ekstra</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={feePerItem === 0 ? '' : String(feePerItem)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 7);
                            setFeePerItem(digits ? Number(digits) : 0);
                          }}
                          placeholder="0"
                          className="num h-10 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold">Maks. slot</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={maxSlots === 0 ? '' : String(maxSlots)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                            setMaxSlots(digits ? Number(digits) : 0);
                          }}
                          placeholder="5"
                          className="num h-10 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                        />
                      </label>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Isi <strong>+Item ekstra = 0</strong> untuk tarif flat per pemesan di luar harga barang.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Berapa lama PO dibuka?</span>
                  <span className="num text-[10px] font-bold text-[#0a3566]">
                    {effectiveDurationMins >= 60
                      ? `${(effectiveDurationMins / 60).toFixed(effectiveDurationMins % 60 === 0 ? 0 : 1)} jam`
                      : `${effectiveDurationMins} mnt`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { m: 15, label: '15 mnt' },
                    { m: 30, label: '30 mnt' },
                    { m: 60, label: '1 jam' },
                    { m: 120, label: '2 jam' },
                    { m: 180, label: '3 jam' },
                    { m: 360, label: '6 jam' },
                    { m: 720, label: '12 jam' },
                    { m: 'custom', label: 'Custom' }
                  ].map((opt) => {
                    const active = opt.m === 'custom' ? customDurMode : !customDurMode && durationMins === opt.m;
                    return (
                      <button
                        key={String(opt.m)}
                        type="button"
                        onClick={() => {
                          playSfx('tap');
                          if (opt.m === 'custom') setCustomDurMode(true);
                          else {
                            setCustomDurMode(false);
                            setDurationMins(opt.m);
                          }
                        }}
                        className={`anim-press h-9 rounded-xl border text-[11px] font-bold ${
                          active
                            ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {customDurMode && (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] p-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customDurValue}
                      onChange={(e) => setCustomDurValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={customDurUnit === 'hours' ? '1–72' : '10–4320'}
                      className="num h-9 w-24 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-extrabold outline-none focus:border-[#0a3566]"
                    />
                    <div className="flex flex-1 gap-1">
                      {[
                        { id: 'minutes', label: 'Menit' },
                        { id: 'hours', label: 'Jam' }
                      ].map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setCustomDurUnit(u.id)}
                          className={`h-9 flex-1 rounded-lg border text-xs font-bold ${
                            customDurUnit === u.id
                              ? 'border-[#0a3566] bg-[#0a3566] text-white'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {u.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[10px] font-semibold text-slate-500">
                  Tutup otomatis: <strong className="text-[#022638]">{formatPoCloseTimeWib(Date.now() + effectiveDurationMins * 60_000)}</strong>
                </p>
              </div>

              <label className="block space-y-1">
                <span className="font-bold">Catatan opsional</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="cth: otw Banyumanik jam 16.00, estimasi sampai Sekaran 16.45"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-3 text-xs outline-none focus:border-[#0a3566]"
                />
              </label>
            </div>

            <div className="border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="submit"
                disabled={createBusy}
                className="anim-press h-11 w-full rounded-2xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
              >
                {createBusy ? 'Membuka PO...' : 'Publikasikan Open PO'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Ikut Nitip (Per-Item Builder) */}
      {joinTarget && (
        <div
          onClick={(e) => e.target === e.currentTarget && !joinBusy && setJoinTarget(null)}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleJoinStepOne}
            className="anim-dialog flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold">Ikut Nitip · {joinTarget.place_name}</h3>
                <p className="text-xs text-slate-500">
                  Host: {formatDisplayName(joinTarget.host_name)} · {formatPoFeeLabel(joinTarget)}
                </p>
              </div>
              <button type="button" onClick={() => setJoinTarget(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              {/* Quick-Add Menu Mie Gacoan / Kopi Kenangan */}
              {(isJoinGacoan || isJoinKenangan) && (
                <div
                  className={`space-y-2.5 rounded-2xl border p-3.5 ${
                    isJoinGacoan
                      ? 'border-rose-200/80 bg-[linear-gradient(180deg,#fff5f5_0%,#ffffff_100%)]'
                      : 'border-amber-200/80 bg-[linear-gradient(180deg,#fffbeb_0%,#ffffff_100%)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                      {isJoinGacoan ? (
                        <Flame className="h-4 w-4 text-rose-600" />
                      ) : (
                        <Coffee className="h-4 w-4 text-amber-800" />
                      )}
                      {isJoinGacoan ? 'Menu Mie Gacoan' : 'Menu Kopi Kenangan'}
                    </span>
                    <div className="flex gap-1">
                      {activeMenuCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            playSfx('tap');
                            setMenuCategory(cat);
                          }}
                          className={`anim-press rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                            menuCategory === cat
                              ? isJoinGacoan
                                ? 'bg-rose-600 text-white shadow-2xs'
                                : 'bg-amber-800 text-white shadow-2xs'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {isJoinGacoan && menuCategory === 'Mie' && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold text-slate-500">Pilih level pedas lalu ketuk menu:</span>
                      <div className="flex flex-wrap gap-1">
                        {GACOAN_LEVELS.map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            onClick={() => {
                              playSfx('tap');
                              setSelectedLevel(lv);
                            }}
                            className={`anim-press rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                              selectedLevel === lv
                                ? 'bg-rose-600 text-white'
                                : 'border border-rose-200 bg-white text-rose-800 hover:bg-rose-50'
                            }`}
                          >
                            {lv}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {isJoinKenangan && menuCategory === 'Kopi' && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold text-slate-500">Opsi es &amp; gula:</span>
                      <div className="flex flex-wrap gap-1">
                        {KOPI_KENANGAN_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              playSfx('tap');
                              setKenanganOption(opt);
                            }}
                            className={`anim-press rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                              kenanganOption === opt
                                ? 'bg-amber-800 text-white'
                                : 'border border-amber-200 bg-white text-amber-900 hover:bg-amber-50'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {activeMenuPresets
                      .filter((m) => m.category === menuCategory)
                      .map((preset) => {
                        const selectedQty = joinItems
                          .filter((it) => it.name.toLowerCase() === preset.name.toLowerCase())
                          .reduce((acc, it) => acc + it.qty, 0);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => addPresetItem(preset)}
                            className={`anim-press relative flex min-h-[58px] flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors ${
                              selectedQty > 0
                                ? isJoinGacoan
                                  ? 'border-rose-400 bg-rose-50/70'
                                  : 'border-amber-500 bg-amber-50/70'
                                : 'border-slate-200 bg-white hover:border-[#0a3566] hover:bg-[#f4f7fb]'
                            }`}
                          >
                            {selectedQty > 0 && (
                              <span
                                className={`anim-badge-pop num absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white shadow-sm ${
                                  isJoinGacoan ? 'bg-rose-600' : 'bg-amber-800'
                                }`}
                              >
                                ×{selectedQty}
                              </span>
                            )}
                            <span className="pr-2 text-[11px] font-extrabold leading-tight text-[#022638]">
                              {preset.name}
                            </span>
                            <span className="num text-[10px] font-bold text-slate-500">
                              ~{fmtRp(preset.est_price)}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500">
                    *Referensi harga dine-in Semarang (bukan API live resmi) — harga akhir dapat berbeda tipis per cabang/pajak kasir.
                  </p>
                </div>
              )}

              {/* Custom item add row */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3">
                <span className="font-bold text-[#022638]">
                  {isJoinGacoan ? 'Atau tambah item / catatan lain' : 'Tambah item titipan'}
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder={isJoinGacoan ? 'Menu lain (opsional)' : 'cth: Nasi Goreng Spesial'}
                    className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566] sm:col-span-2"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value.replace(/\D/g, '').slice(0, 7))}
                    placeholder="Est. harga (Rp)"
                    className="num h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={customItemNote}
                    onChange={(e) => setCustomItemNote(e.target.value)}
                    placeholder="Catatan (cth: tanpa daun bawang / es sedikit)"
                    className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                  />
                  <button
                    type="button"
                    onClick={addCustomItem}
                    disabled={!customItemName.trim()}
                    className="anim-press inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#0a3566] px-3 text-xs font-extrabold text-[#f7ca14] disabled:bg-slate-300 disabled:text-slate-500"
                  >
                    <Plus className="h-3.5 w-3.5" /> Tambah
                  </button>
                </div>
              </div>

              {/* Cart items list */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#022638]">Daftar item kamu ({joinSummary.totalQty} pcs)</span>
                  {joinItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setJoinItems([])}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>

                {joinItems.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-[11px] text-slate-400">
                    {isJoinGacoan
                      ? 'Ketuk menu Gacoan di atas atau tambahkan item manual.'
                      : 'Tambahkan minimal 1 item titipan.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {joinItems.map((it) => (
                      <div key={it.id} className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-extrabold text-[#022638]">
                              {it.name}
                              {it.variant && (
                                <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                  {it.variant}
                                </span>
                              )}
                            </div>
                            {it.est_price > 0 && (
                              <div className="num text-[10px] text-slate-500">
                                {joinSummary.perItemMode ? (
                                  <>
                                    ({fmtRp(it.est_price)} + {fmtRp(joinTarget.fee_per_item)}) × {it.qty} ={' '}
                                    <strong className="text-[#0a3566]">~{fmtRp((it.est_price + Number(joinTarget.fee_per_item || 0)) * it.qty)}</strong>
                                  </>
                                ) : (
                                  <>
                                    {fmtRp(it.est_price)} × {it.qty} = ~{fmtRp(it.est_price * it.qty)}
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateJoinQty(it.id, -1)}
                              aria-label="Kurangi jumlah"
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700"
                            >
                              {it.qty === 1 ? <Trash2 className="h-3.5 w-3.5 text-rose-500" /> : <Minus className="h-3.5 w-3.5" />}
                            </button>
                            <span className="num w-6 text-center text-xs font-extrabold">{it.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateJoinQty(it.id, 1)}
                              aria-label="Tambah jumlah"
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-[#eef3f8] text-[#0a3566]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <input
                          value={it.note || ''}
                          onChange={(e) => updateJoinItemNote(it.id, e.target.value)}
                          placeholder="Catatan item (opsional)"
                          className="h-7 w-full rounded-lg border border-slate-100 bg-[#f8fafc] px-2 text-[11px] outline-none focus:border-[#0a3566]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="po-dropoff-input" className="font-bold text-[#022638]">
                    Antar ke mana?
                  </label>
                  <button
                    type="button"
                    disabled={locLoading}
                    onClick={handleUseCurrentLocation}
                    className="anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#0a3566]/25 bg-white px-2.5 text-[11px] font-extrabold text-[#0a3566] hover:bg-[#eef3f8] disabled:opacity-60"
                  >
                    {locLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
                    <span>{locLoading ? 'Mencari GPS...' : 'Pakai lokasi terkini'}</span>
                  </button>
                </div>
                <input
                  id="po-dropoff-input"
                  required
                  value={joinDropoff}
                  onChange={(e) => {
                    setJoinDropoff(e.target.value);
                    if (locNote.text) setLocNote({ tone: '', text: '' });
                  }}
                  placeholder="cth: Kos Gg. Mangga No. 12 / Kantin FMIPA"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                />
                {locNote.text && (
                  <p className={`text-[10px] font-semibold ${locNote.tone === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {locNote.text}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {UNNES_SPOTS.filter((s) => ['fmipa', 'fbs', 'ft', 'sekaran', 'banaran', 'patemon'].includes(s.id)).map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => {
                        setJoinDropoff(spot.label);
                        setLocNote({ tone: '', text: '' });
                      }}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600 hover:border-[#0a3566] hover:text-[#0a3566]"
                    >
                      {spot.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="font-bold">Metode bayar</span>
                <SlidingSegmented
                  ariaLabel="Metode bayar Open PO"
                  value={joinPay}
                  onChange={(next) => {
                    if (next === joinPay) return;
                    setJoinPay(next);
                    onToast?.(
                      next === 'qris'
                        ? 'QRIS dipilih — bayar sesuai struk + jasa PO ke host.'
                        : 'Tunai dipilih — siapkan uang pas saat titipan sampai.',
                      'info'
                    );
                  }}
                  options={[
                    { value: 'qris', label: 'QRIS', icon: QrCode },
                    { value: 'cod', label: 'Tunai', icon: Wallet }
                  ]}
                />
              </div>

              {/* Transparent Estimate Breakdown */}
              <div className="space-y-1 rounded-xl border border-amber-200 bg-[#fffdf2] px-3.5 py-2.5 text-[11px] text-[#6b5000]">
                <div className="flex justify-between">
                  <span>Harga barang ({joinSummary.totalQty} pcs)</span>
                  <strong className="num">{joinSummary.estSubtotal > 0 ? `~${fmtRp(joinSummary.estSubtotal)}` : 'Sesuai struk'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>
                    {joinSummary.perItemMode
                      ? `Biaya titip (${joinSummary.totalQty} × ${fmtRp(joinTarget.fee_per_item)}/item)`
                      : `Jasa PO${Number(joinTarget.fee_per_item) > 0 && joinSummary.totalQty > 1 ? ` (termasuk ${joinSummary.totalQty - 1} item ekstra)` : ''}`}
                  </span>
                  <strong className="num">{fmtRp(joinSummary.serviceFee)}</strong>
                </div>
                <div className="flex justify-between border-t border-amber-200/80 pt-1 text-xs font-extrabold text-[#022638]">
                  <span>Perkiraan total</span>
                  <span className="num">{joinSummary.estSubtotal > 0 ? `~${fmtRp(joinSummary.estTotal)}` : `${fmtRp(joinSummary.serviceFee)} + struk`}</span>
                </div>
                <p className="pt-0.5 text-[10px] text-[#7a5d08]">
                  Total akhir tetap mengikuti foto struk asli dari host.
                </p>
              </div>
            </div>

            <div className="border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="submit"
                disabled={joinBusy || joinItems.length === 0}
                className="anim-press h-11 w-full rounded-2xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:bg-slate-200 disabled:text-slate-500"
              >
                {joinBusy
                  ? 'Mengirim...'
                  : joinSummary.estSubtotal > 0
                    ? `Kirim Titipan (${joinSummary.totalQty} item · ~${fmtRp(joinSummary.estTotal)})`
                    : `Kirim Titipan (${joinSummary.totalQty} item)`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Kelola Peserta PO (Host / Admin) */}
      {managedPool && (
        <div
          onClick={(e) => e.target === e.currentTarget && setManagePoolId('')}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div className="anim-dialog flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold">{managedPool.place_name}</h3>
                <p className="text-xs text-slate-500">
                  {managedActiveOrders.length}/{managedPool.max_slots} slot · {managedAggregate.totalQty} pcs · {formatPoFeeLabel(managedPool)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShareModalPool(managedPool)}
                  className="anim-press inline-flex h-8 items-center gap-1 rounded-xl border border-[#0a3566]/20 bg-[#eef3f8] px-2.5 text-[11px] font-extrabold text-[#0a3566]"
                >
                  <Share2 className="h-3.5 w-3.5" /> Bagikan
                </button>
                <button type="button" onClick={() => setManagePoolId('')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Manage Tabs (sliding pill!) */}
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <SlidingSegmented
                  tone="navy"
                  size="sm"
                  ariaLabel="Tampilan daftar belanja PO"
                  value={manageTab}
                  onChange={setManageTab}
                  options={[
                    { value: 'aggregate', label: `Rekap (${managedAggregate.totalQty})`, icon: ListChecks },
                    { value: 'buyers', label: `Pemesan (${managedActiveOrders.length})`, icon: ClipboardList }
                  ]}
                />
              </div>
              {managedPool.status === 'open' && (
                <button
                  type="button"
                  onClick={async () => {
                    const up = await updateJastipPool(managedPool.id, { status: 'closed' });
                    setPools((prev) => prev.map((p) => (p.id === managedPool.id ? up : p)));
                    onToast?.('PO ditutup — tidak menerima peserta baru.', 'info');
                  }}
                  className="h-8 shrink-0 rounded-lg border border-amber-300 bg-[#fff9db] px-2.5 text-[11px] font-extrabold text-[#755800]"
                >
                  Tutup PO
                </button>
              )}
            </div>

            <div key={manageTab} className="anim-panel flex-1 space-y-3 overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {manageTab === 'aggregate' ? (
                managedAggregate.items.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-xs text-slate-500">
                    Belum ada item masuk. Saat ada yang ikut nitip, daftar otomatis tergabung per item di sini secara live.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500">
                        Ketuk item untuk menandai sudah dipesan di kasir.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyAggregateList(managedPool)}
                        className="anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#0a3566]/20 bg-[#eef3f8] px-3 text-[11px] font-extrabold text-[#0a3566]"
                      >
                        {copiedId === `agg-${managedPool.id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        Salin Rekap Item
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {managedAggregate.items.map((it) => {
                        const done = checkedItems.has(it.key);
                        return (
                          <button
                            key={it.key}
                            type="button"
                            onClick={() => toggleCheckedItem(managedPool.id, it.key)}
                            className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-xs transition-colors ${
                              done
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                : 'border-slate-200 bg-white text-[#022638] hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white'
                              }`}
                            >
                              {done && <Check className="h-3.5 w-3.5" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className={`font-extrabold ${done ? 'line-through opacity-75' : ''}`}>
                                <span className="num mr-1 text-[#0a3566]">{it.qty}×</span>
                                {it.name}
                                {it.variant && (
                                  <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                    {it.variant}
                                  </span>
                                )}
                              </div>
                              {it.note && <div className="text-[11px] text-slate-600">Catatan: {it.note}</div>}
                              <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                                Untuk: {it.buyers.map((b) => `${b.name}×${b.qty}`).join(', ')}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-3.5">
                  {/* Summary Strip */}
                  {managedActiveOrders.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl border border-slate-200 bg-[#f8fafc] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Pemesan</div>
                        <div className="num text-base font-extrabold text-[#022638]">{managedActiveOrders.length}</div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-[#f8fafc] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Est. Tagihan</div>
                        <div className="num truncate text-sm font-extrabold text-[#0a3566] sm:text-base">{fmtRp(managedBuyerStats.totalBill)}</div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-[#f8fafc] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Progress</div>
                        <div className="num text-xs font-extrabold text-emerald-700 sm:text-sm">
                          {managedBuyerStats.bought} beli · {managedBuyerStats.delivered} beres
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Filter + Copy row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: `Semua (${managedActiveOrders.length})` },
                        { id: 'joined', label: 'Menunggu' },
                        { id: 'bought', label: 'Dibeli' },
                        { id: 'delivered', label: 'Diterima' }
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBuyerFilter(f.id)}
                          className={`anim-press rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                            buyerFilter === f.id
                              ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyShoppingList(managedPool)}
                      className="anim-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#0a3566]/20 bg-[#eef3f8] px-3 text-[11px] font-extrabold text-[#0a3566]"
                    >
                      {copiedId === managedPool.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      Salin semua
                    </button>
                  </div>

                  {managedActiveOrders.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-xs text-slate-500">
                      Belum ada yang ikut nitip di PO ini.
                    </p>
                  ) : filteredManagedOrders.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-xs text-slate-500">
                      Tidak ada pemesan dengan status ini.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {filteredManagedOrders.map((entry) => {
                        const st = POOL_ORDER_STATUS[entry.status] || POOL_ORDER_STATUS.joined;
                        const items = parsePoItemsFromEntry(entry);
                        const est = calcPoItemsEstimate(items);
                        const qtyCount = est.totalQty || entry.item_count || 1;
                        const fee = calcPoServiceFee(managedPool, qtyCount);
                        const finalGoods = Number(entry.item_total || 0);
                        const billGoods = finalGoods > 0 ? finalGoods : est.estSubtotal;
                        const billTotal = billGoods + fee;
                        const buyerName = formatDisplayName(entry.customer_name);
                        const buyerProf = buyerProfiles[entry.customer_id];
                        const buyerPhone = buyerProf?.phone || '';
                        const hasWa = isValidWaPhone(buyerPhone);
                        const waMessage = [
                          `Halo ${buyerName}, ini host Open PO *${managedPool.place_name}* dari Nesstip.`,
                          `Pesananmu (${qtyCount} item): ${entry.items_text}`,
                          finalGoods > 0
                            ? `Total akhir: *${fmtRp(finalGoods + fee)}* (belanja ${fmtRp(finalGoods)} + biaya ${fmtRp(fee)})`
                            : est.estSubtotal > 0
                              ? `Estimasi sementara: *~${fmtRp(billTotal)}* (tunggu struk asli)`
                              : `Biaya titip: *${fmtRp(fee)}* + total sesuai struk asli`,
                          `Titik antar: ${entry.dropoff_detail}`
                        ].join('\n');
                        const waUrl = hasWa ? buildWaUrl(buyerPhone, waMessage) : '';
                        const coords = parseCoordsFromText(entry.dropoff_detail);
                        const gmapsUrl = coords
                          ? `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`
                          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(entry.dropoff_detail)}`;

                        return (
                          <article
                            key={entry.id}
                            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                          >
                            {/* Card Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#f8fafc] px-4 py-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                                  {buyerProf?.avatar_url ? (
                                    <img
                                      src={buyerProf.avatar_url}
                                      alt={buyerName}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    buyerName.charAt(0).toUpperCase()
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-extrabold text-[#022638]">{buyerName}</div>
                                  <div className="num text-[11px] font-semibold text-slate-500">
                                    {qtyCount} item · {entry.payment_method === 'qris' ? 'QRIS' : 'Tunai (COD)'}
                                  </div>
                                </div>
                              </div>
                              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>
                                {st.label}
                              </span>
                            </div>

                            <div className="space-y-3 p-4 text-xs">
                              {/* Contact & Location (2 clean cards) */}
                              <div className="grid gap-2 sm:grid-cols-2">
                                {/* WhatsApp Block */}
                                <div className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/40 p-2.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-800">
                                      <WhatsAppIcon className="h-3.5 w-3.5 text-[#16A34A]" />
                                      WhatsApp Pemesan
                                    </span>
                                    {hasWa && (
                                      <button
                                        type="button"
                                        onClick={() => copyPlainText(buyerPhone, `wa-${entry.id}`, 'Nomor WA disalin!')}
                                        className="text-[10px] font-bold text-emerald-700 hover:underline"
                                      >
                                        {copiedId === `wa-${entry.id}` ? 'Disalin' : 'Salin'}
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="num truncate font-extrabold text-[#022638]">
                                      {hasWa ? formatPhonePretty(buyerPhone) : 'Belum tercantum'}
                                    </span>
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="anim-press inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 text-[10px] font-extrabold text-white hover:bg-[#128C7E]"
                                      >
                                        Chat WA
                                      </a>
                                    )}
                                  </div>
                                </div>

                                {/* Location Block */}
                                <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#f8fafc] p-2.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                                      <MapPin className="h-3.5 w-3.5 text-[#0a3566]" />
                                      Lokasi Antar
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => copyPlainText(entry.dropoff_detail, `loc-${entry.id}`, 'Alamat antar disalin!')}
                                      className="text-[10px] font-bold text-[#0a3566] hover:underline"
                                    >
                                      {copiedId === `loc-${entry.id}` ? 'Disalin' : 'Salin'}
                                    </button>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="truncate font-bold text-[#022638]" title={entry.dropoff_detail}>
                                      {coords ? coords.label : entry.dropoff_detail}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1">
                                      {coords && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setZoomMap({
                                              lat: coords.lat,
                                              lng: coords.lng,
                                              label: coords.label,
                                              buyerName
                                            })
                                          }
                                          className="anim-press inline-flex h-7 items-center gap-1 rounded-lg bg-[#0a3566] px-2 text-[10px] font-extrabold text-[#f7ca14]"
                                        >
                                          Zoom
                                        </button>
                                      )}
                                      <a
                                        href={gmapsUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        aria-label="Buka di Google Maps"
                                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-[#0a3566] hover:bg-slate-50"
                                      >
                                        Maps <ExternalLink className="h-2.5 w-2.5" />
                                      </a>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Items Box */}
                              <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
                                <ul className="space-y-1 text-[11px] text-slate-700">
                                  {items.map((it, idx) => (
                                    <li key={idx} className="flex items-start justify-between gap-2">
                                      <span className="break-words">
                                        <strong className="num text-[#0a3566]">{it.qty}×</strong> {it.name}
                                        {it.variant && (
                                          <span className="ml-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                            {it.variant}
                                          </span>
                                        )}
                                        {it.note && <span className="text-slate-500"> — {it.note}</span>}
                                      </span>
                                      {it.est_price > 0 && (
                                        <span className="num shrink-0 text-[10px] font-semibold text-slate-500">
                                          ~{fmtRp(it.est_price * it.qty)}
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              {/* Bukti Transfer Pembayaran Customer (bila sudah diupload — klik untuk zoom) */}
                              {entry.receipt_url && (
                                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/55 p-2.5">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setZoomProof({
                                          url: entry.receipt_url,
                                          title: `Bukti Bayar · ${buyerName}`
                                        })
                                      }
                                      className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-emerald-200 bg-white"
                                      title="Zoom bukti pembayaran"
                                    >
                                      <img
                                        src={entry.receipt_url}
                                        alt={`Bukti bayar ${buyerName}`}
                                        className="h-full w-full object-cover"
                                      />
                                      <span className="absolute inset-0 flex items-center justify-center bg-[#022638]/40 text-white">
                                        <ZoomIn className="h-3.5 w-3.5" />
                                      </span>
                                    </button>
                                    <div className="min-w-0">
                                      <div className="text-[11px] font-extrabold text-emerald-900">Bukti transfer masuk</div>
                                      <div className="text-[10px] text-emerald-700">Ketuk foto untuk memperbesar &amp; cek nominal.</div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setZoomProof({
                                        url: entry.receipt_url,
                                        title: `Bukti Bayar · ${buyerName}`
                                      })
                                    }
                                    className="anim-press h-8 shrink-0 rounded-lg bg-emerald-600 px-2.5 text-[10px] font-extrabold text-white hover:bg-emerald-700"
                                  >
                                    Zoom
                                  </button>
                                </div>
                              )}

                              {/* Total Editor */}
                              <div className="space-y-2 rounded-xl border border-slate-200 bg-[#f8fafc] p-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <label className="flex min-w-[140px] flex-1 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                                    <span className="shrink-0 text-[10px] font-bold text-slate-500">Belanja Rp</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={manualTotals[entry.id] ?? String(entry.item_total || '')}
                                      onChange={(e) =>
                                        setManualTotals((prev) => ({
                                          ...prev,
                                          [entry.id]: e.target.value.replace(/\D/g, '').slice(0, 7)
                                        }))
                                      }
                                      placeholder={est.estSubtotal > 0 ? String(est.estSubtotal) : '0'}
                                      className="num w-full min-w-0 bg-transparent text-xs font-extrabold text-[#022638] outline-none"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    disabled={savingTotalId === entry.id}
                                    onClick={async () => {
                                      const raw = manualTotals[entry.id] ?? String(entry.item_total || 0);
                                      const amt = Math.max(0, parseInt(raw || '0', 10) || 0);
                                      setSavingTotalId(entry.id);
                                      try {
                                        if (isDemoId(managedPool.id) || isDemoId(entry.id)) {
                                          setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? { ...x, item_total: amt } : x)));
                                        } else {
                                          const up = await updateJastipPoolOrder(entry.id, { item_total: amt });
                                          setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
                                        }
                                        playSfx('success');
                                        onToast?.(`Tagihan ${buyerName}: ${fmtRp(amt)} + ${fmtRp(fee)} = ${fmtRp(amt + fee)}.`, 'success');
                                      } catch (err) {
                                        playSfx('alert');
                                        onToast?.(err?.message || 'Gagal menyimpan total belanja.', 'error');
                                      } finally {
                                        setSavingTotalId('');
                                      }
                                    }}
                                    className="anim-press h-8 shrink-0 rounded-lg bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] disabled:opacity-60"
                                  >
                                    {savingTotalId === entry.id ? '...' : 'Simpan'}
                                  </button>
                                </div>

                                <div className="num text-[11px] font-bold text-[#0a3566]">
                                  {finalGoods > 0 ? (
                                    <>
                                      {fmtRp(finalGoods)} + {isPoPerItemMode(managedPool) ? `${qtyCount}×${fmtRp(managedPool.fee_per_item)}` : 'jasa'} ({fmtRp(fee)}) = <strong>{fmtRp(finalGoods + fee)}</strong>
                                    </>
                                  ) : est.estSubtotal > 0 ? (
                                    <span className="text-slate-500">
                                      Est. ~{fmtRp(billTotal)} (menunggu konfirmasi belanja host)
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">Biaya {fmtRp(fee)} + harga belanja asli</span>
                                  )}
                                </div>
                              </div>

                              {/* Action Footer */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                                {entry.status === 'joined' ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleHostCancelBuyer(entry, managedPool)}
                                      className="text-[11px] font-bold text-rose-600 hover:underline"
                                    >
                                      Tutup (stok habis)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (isDemoId(managedPool.id) || isDemoId(entry.id)) {
                                          setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? { ...x, status: 'bought' } : x)));
                                        } else {
                                          const up = await updateJastipPoolOrder(entry.id, { status: 'bought' });
                                          setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
                                        }
                                        playSfx('success');
                                        onToast?.(`Pesanan ${buyerName} ditandai sudah dibeli.`, 'success');
                                      }}
                                      className="anim-press h-9 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                                    >
                                      Tandai sudah dibeli
                                    </button>
                                  </>
                                ) : entry.status === 'bought' ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (isDemoId(managedPool.id) || isDemoId(entry.id)) {
                                        setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? { ...x, status: 'delivered' } : x)));
                                      } else {
                                        const up = await updateJastipPoolOrder(entry.id, { status: 'delivered' });
                                        setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
                                      }
                                      onToast?.(`Pesanan ${buyerName} selesai diterima!`, 'success');
                                    }}
                                    className="anim-press ml-auto inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Tandai diterima
                                  </button>
                                ) : (
                                  <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Selesai diserahkan
                                  </span>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Lapis 2 (sebelum titipan benar-benar dikirim) */}
      {confirmJoinOpen && joinTarget && (
        <div
          onClick={(e) => e.target === e.currentTarget && !joinBusy && setConfirmJoinOpen(false)}
          className="anim-fade fixed inset-0 z-[120] flex items-end justify-center bg-[#022638]/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="anim-dialog w-full max-w-md space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold leading-snug">Konfirmasi akhir titipan</h4>
                <p className="text-xs leading-relaxed text-slate-600">
                  Cek sekali lagi sebelum dikirim. Setelah masuk ke <strong>{joinTarget.place_name}</strong>, titipan <strong>tidak dapat dibatalkan sendiri</strong> (hanya bisa lapor bila ada kendala).
                </p>
              </div>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Jumlah item</span>
                <strong className="num">{joinSummary.totalQty} pcs</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Titik antar</span>
                <strong className="max-w-[65%] truncate text-right">{joinDropoff}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Pembayaran</span>
                <strong>{joinPay === 'qris' ? 'QRIS' : 'Tunai (COD)'}</strong>
              </div>
              <div className="flex justify-between gap-2 border-t border-slate-200 pt-1.5 text-sm font-extrabold text-[#0a3566]">
                <span>Perkiraan total</span>
                <span className="num">
                  {joinSummary.estSubtotal > 0 ? `~${fmtRp(joinSummary.estTotal)}` : `${fmtRp(joinSummary.serviceFee)} + belanja`}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={joinBusy}
                onClick={() => setConfirmJoinOpen(false)}
                className="anim-press h-11 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cek lagi
              </button>
              <button
                type="button"
                disabled={joinBusy}
                onClick={() => void executeJoinSubmit()}
                className="anim-press h-11 flex-1 rounded-xl bg-[#0a3566] px-4 text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
              >
                {joinBusy ? 'Mengirim...' : 'Ya, kirim titipan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Laporan Kendala Open PO */}
      {reportTarget && (
        <div
          onClick={(e) => e.target === e.currentTarget && !reportBusy && setReportTarget(null)}
          className="anim-fade fixed inset-0 z-[135] flex items-end justify-center bg-[#022638]/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleSubmitPoReport}
            className="anim-dialog w-full max-w-md space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                  <Flag className="h-3 w-3" /> Laporan Open PO
                </span>
                <h4 className="text-base font-extrabold">Laporkan kendala ke admin</h4>
                <p className="text-xs text-slate-500">
                  PO: <strong>{reportTarget.pool.place_name}</strong> · Host: {formatDisplayName(reportTarget.pool.host_name)}
                </p>
              </div>
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportTarget(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <span className="block font-bold">Pilih alasan laporan</span>
              <div className="space-y-1.5">
                {PO_REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReportReason(r)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left font-semibold ${
                      reportReason === r
                        ? 'border-rose-400 bg-rose-50 text-rose-900'
                        : 'border-slate-200 bg-[#f8fafc] text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span>{r}</span>
                    {reportReason === r && <Check className="h-3.5 w-3.5 shrink-0 text-rose-600" />}
                  </button>
                ))}
              </div>

              <label className="block space-y-1 pt-1">
                <span className="font-bold">
                  Penjelasan {reportReason === 'Lainnya' ? '(wajib min. 10 karakter)' : '(opsional)'}
                </span>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  required={reportReason === 'Lainnya'}
                  placeholder="Tulis kronologi singkat agar admin mudah membantu..."
                  className="w-full rounded-xl border border-slate-300 bg-[#f8fafc] p-2.5 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportTarget(null)}
                className="anim-press h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="anim-press h-10 flex-1 rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {reportBusy ? 'Mengirim...' : 'Kirim laporan ke admin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dialog Detail Open PO (otomatis muncul saat membuka link /po/<id>) */}
      {detailPool && (() => {
        const filled = counts[detailPool.id] ?? (ordersByPool[detailPool.id] || []).filter((o) => o.status !== 'cancelled').length;
        const expired = new Date(detailPool.closes_at).getTime() <= nowTick;
        const isFull = filled >= detailPool.max_slots;
        const isOpen = detailPool.status === 'open' && !expired && !isFull;
        const isHost = detailPool.host_id === profile?.id;
        const joined = myJoinedPoolIds.has(detailPool.id);
        return (
          <div
            onClick={(e) => e.target === e.currentTarget && setDetailPool(null)}
            className="anim-fade fixed inset-0 z-[115] flex items-end justify-center bg-[#022638]/65 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              className="anim-dialog w-full max-w-md space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fff6cf] px-2.5 py-0.5 text-[10px] font-extrabold text-[#755800]">
                    Open PO Jastip
                  </span>
                  <h3 className="text-lg font-extrabold leading-snug">{detailPool.place_name}</h3>
                  <p className="text-xs text-slate-500">
                    Host: <strong>{formatDisplayName(detailPool.host_name)}</strong> · {formatPoFeeLabel(detailPool)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailPool(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Area antar</span>
                  <strong className="text-right">{detailPool.delivery_area}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Slot terisi</span>
                  <strong className="num">{filled}/{detailPool.max_slots} orang</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tutup otomatis</span>
                  <strong className="num">{formatPoCloseTimeWib(detailPool.closes_at)}</strong>
                </div>
                {detailPool.note && (
                  <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">{detailPool.note}</p>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShareModalPool(detailPool)}
                  className="anim-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-[#0a3566] hover:bg-[#eef3f8]"
                >
                  <Share2 className="h-4 w-4" /> Bagikan
                </button>
                {isHost || profile?.role === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailPool.id;
                      setDetailPool(null);
                      setManagePoolId(id);
                    }}
                    className="anim-press h-11 flex-1 rounded-xl bg-[#0a3566] px-4 text-sm font-extrabold text-[#f7ca14]"
                  >
                    Kelola Peserta ({filled})
                  </button>
                ) : joined ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailPool(null);
                      setTab('joined');
                    }}
                    className="anim-press h-11 flex-1 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-extrabold text-emerald-800"
                  >
                    Lihat Titipanku
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isOpen}
                    onClick={() => {
                      const target = detailPool;
                      setDetailPool(null);
                      handleOpenJoin(target);
                    }}
                    className="anim-press h-11 flex-1 rounded-xl bg-[#0a3566] px-4 text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {expired || detailPool.status !== 'open' ? 'PO Sudah Ditutup' : isFull ? 'Slot Penuh' : 'Ikut Nitip Sekarang'}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Dialog Bagikan Link Open PO */}
      {shareModalPool && (() => {
        const shareUrl = buildPoShareUrl(shareModalPool.id);
        const waShareUrl = `https://wa.me/?text=${encodeURIComponent(buildPoShareMessage(shareModalPool))}`;
        return (
          <div
            onClick={(e) => e.target === e.currentTarget && setShareModalPool(null)}
            className="anim-fade fixed inset-0 z-[130] flex items-end justify-center bg-[#022638]/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              className="anim-dialog w-full max-w-md space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3f8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0a3566]">
                    <Share2 className="h-3 w-3" /> Link Open PO
                  </span>
                  <h4 className="text-base font-extrabold">{shareModalPool.place_name}</h4>
                  <p className="text-xs text-slate-500">
                    Bagikan link ini ke grup WA/IG — saat diklik, dialog PO ini langsung terbuka otomatis.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShareModalPool(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 rounded-2xl border border-[#f7ca14] bg-[#fffdf2] p-2.5 pl-3.5">
                <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-[#022638]">{shareUrl}</span>
                <button
                  type="button"
                  onClick={() => copyPlainText(shareUrl, `murl-${shareModalPool.id}`, 'Link Open PO disalin!')}
                  className="anim-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#0a3566] px-3 text-xs font-extrabold text-[#f7ca14]"
                >
                  {copiedId === `murl-${shareModalPool.id}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === `murl-${shareModalPool.id}` ? 'Disalin' : 'Salin link'}
                </button>
              </div>

              <div className="flex gap-2">
                <a
                  href={waShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="anim-press inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-extrabold text-white hover:bg-[#128C7E]"
                >
                  <WhatsAppIcon className="h-4 w-4" />
                  Bagikan ke WA
                </a>
                <button
                  type="button"
                  onClick={() => void handleSharePool(shareModalPool)}
                  className="anim-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14]"
                >
                  <Share2 className="h-4 w-4" /> Lainnya
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Dialog Pembayaran QRIS & Upload Bukti Transfer Open PO */}
      {payTarget && (() => {
        const { entry, pool } = payTarget;
        const items = parsePoItemsFromEntry(entry);
        const est = calcPoItemsEstimate(items);
        const qtyCount = est.totalQty || entry.item_count || 1;
        const fee = calcPoServiceFee(pool, qtyCount);
        const finalGoods = Number(entry.item_total || 0);
        const totalToPay = (finalGoods > 0 ? finalGoods : est.estSubtotal) + fee;
        const isFinal = finalGoods > 0;
        const staticPayload = hostQrisInfo?.qris_payload || '';
        let qrDataUrl = '';
        let merchantName = hostQrisInfo?.name || formatDisplayName(pool.host_name);
        if (staticPayload && isValidQrisPayload(staticPayload) && totalToPay > 0) {
          try {
            const dyn = buildDynamicQris(staticPayload, totalToPay);
            const payloadStr = typeof dyn === 'string' ? dyn : dyn.payload;
            if (typeof dyn === 'object' && dyn.merchantName) merchantName = dyn.merchantName;
            qrDataUrl = renderQrDataUrl(payloadStr, 6, 3);
          } catch {
            qrDataUrl = '';
          }
        }
        return (
          <div
            onClick={(e) => e.target === e.currentTarget && !payUploadBusy && setPayTarget(null)}
            className="anim-fade fixed inset-0 z-[132] flex items-end justify-center bg-[#022638]/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              className="anim-dialog flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3f8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0a3566]">
                    <QrCode className="h-3 w-3" /> Pembayaran Open PO
                  </span>
                  <h4 className="mt-1 truncate text-base font-extrabold">{pool.place_name}</h4>
                  <p className="text-[11px] text-slate-500">Host: {formatDisplayName(pool.host_name)}</p>
                </div>
                <button
                  type="button"
                  disabled={payUploadBusy}
                  onClick={() => setPayTarget(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs">
                {/* Total tagihan */}
                <div className="rounded-2xl border border-[#f7ca14] bg-[#fffdf2] p-3.5 text-center">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-[#755800]">
                    {isFinal ? 'Total akhir (terkonfirmasi host)' : 'Perkiraan sementara'}
                  </div>
                  <div className="num mt-0.5 text-2xl font-extrabold text-[#022638]">
                    {fmtRp(totalToPay)}
                  </div>
                  <div className="num mt-0.5 text-[11px] text-[#6b5000]">
                    Barang {isFinal ? fmtRp(finalGoods) : `~${fmtRp(est.estSubtotal)}`} + Biaya {fmtRp(fee)}
                  </div>
                </div>

                {/* QRIS Display */}
                {qrDataUrl ? (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4">
                    <img src={qrDataUrl} alt="QRIS Dinamis Open PO" className="h-52 w-52 rounded-xl border border-slate-100 object-contain" />
                    <div className="text-center">
                      <div className="text-[11px] font-extrabold text-[#022638]">{merchantName}</div>
                      <div className="text-[10px] text-slate-500">QRIS dinamis — nominal otomatis terkunci {fmtRp(totalToPay)}</div>
                    </div>
                    <a
                      href={qrDataUrl}
                      download={`qris-po-${pool.id}.png`}
                      className="anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-[#f8fafc] px-3 text-[11px] font-bold text-[#0a3566] hover:bg-[#eef3f8]"
                    >
                      <Download className="h-3.5 w-3.5" /> Simpan QRIS
                    </a>
                  </div>
                ) : hostQrisInfo?.qris_url ? (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4">
                    <img src={hostQrisInfo.qris_url} alt="QRIS Host Open PO" className="h-52 w-52 rounded-xl border border-slate-100 object-contain" />
                    <span className="text-[10px] text-slate-500">Scan QRIS host lalu masukkan nominal {fmtRp(totalToPay)}</span>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-[#f8fafc] p-4 text-center text-[11px] text-slate-500">
                    Host belum mengunggah QRIS di Profil. Hubungi host via WA atau bayar tunai saat titipan tiba.
                  </div>
                )}

                {/* Upload Bukti Transfer */}
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#022638]">Bukti transfer</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${entry.receipt_url ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {entry.receipt_url ? 'Sudah diupload' : 'Belum diupload'}
                    </span>
                  </div>

                  {entry.receipt_url && (
                    <button
                      type="button"
                      onClick={() => setZoomProof({ url: entry.receipt_url, title: 'Bukti Transfer Saya' })}
                      className="relative block h-36 w-full overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <img src={entry.receipt_url} alt="Bukti transfer" className="h-full w-full object-contain" />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-[#022638]/80 px-2 py-1 text-[10px] font-bold text-white">
                        <ZoomIn className="h-3 w-3" /> Zoom
                      </span>
                    </button>
                  )}

                  <label className="anim-press flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]">
                    <UploadCloud className="h-4 w-4" />
                    <span>
                      {payUploadBusy
                        ? 'Mengunggah bukti...'
                        : entry.receipt_url
                          ? 'Ganti foto bukti bayar'
                          : 'Upload foto bukti bayar'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={payUploadBusy}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadPaymentProof(entry, pool, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {zoomProof && (
        <ReceiptZoomModal
          url={zoomProof.url}
          title={zoomProof.title}
          onClose={() => setZoomProof(null)}
        />
      )}

      {zoomMap && (
        <PoMapZoomModal
          lat={zoomMap.lat}
          lng={zoomMap.lng}
          label={zoomMap.label}
          buyerName={zoomMap.buyerName}
          onClose={() => setZoomMap(null)}
        />
      )}
    </div>
  );
}
