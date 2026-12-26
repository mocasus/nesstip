import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ListChecks,
  MapPin,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Users,
  Wallet,
  X
} from 'lucide-react';
import {
  aggregatePoShoppingList,
  calcPoItemsEstimate,
  calcPoServiceFee,
  fmtRp,
  formatDisplayName,
  formatPoItemsText,
  GACOAN_LEVELS,
  GACOAN_MENU_PRESETS,
  hasValidWaPhone,
  isGacoanPlace,
  parsePoItemsFromEntry,
  POPULAR_JASTIP_SPOTS
} from '../data/unnes';
import {
  createJastipPool,
  fetchOpenPos,
  joinJastipPool,
  updateJastipPool,
  updateJastipPoolOrder,
  uploadImage
} from '../lib/nesstipApi';
import { scanReceiptTotalFromFile } from '../lib/receiptOcr';
import { supabase } from '../lib/supabase';
import { SlidingSegmented } from './SlidingSegmented';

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

export function OpenPoPanel({ profile, onRequireWa, onToast }) {
  const [pools, setPools] = useState([]);
  const [poolOrders, setPoolOrders] = useState([]);
  const [counts, setCounts] = useState({});
  const [missingTable, setMissingTable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveStatus, setLiveStatus] = useState('connecting'); // 'live' | 'connecting'
  const [tab, setTab] = useState('all'); // 'all' | 'hosted' | 'joined'
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Create PO modal
  const [createOpen, setCreateOpen] = useState(false);
  const [placeName, setPlaceName] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('Sekaran / Banaran / Kampus UNNES');
  const [feePerPerson, setFeePerPerson] = useState(5000);
  const [feePerItem, setFeePerItem] = useState(0);
  const [maxSlots, setMaxSlots] = useState(5);
  const [durationMins, setDurationMins] = useState(60);
  const [note, setNote] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  // Join PO modal (per-item builder)
  const [joinTarget, setJoinTarget] = useState(null);
  const [joinItems, setJoinItems] = useState([]); // [{ id, name, qty, variant, note, est_price }]
  const [menuCategory, setMenuCategory] = useState('Mie');
  const [selectedLevel, setSelectedLevel] = useState('Lv 2');
  const [customItemName, setCustomItemName] = useState('');
  const [customItemNote, setCustomItemNote] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [joinDropoff, setJoinDropoff] = useState('');
  const [joinPay, setJoinPay] = useState('qris');
  const [joinBusy, setJoinBusy] = useState(false);

  // Manage hosted PO modal
  const [managePoolId, setManagePoolId] = useState('');
  const [manageTab, setManageTab] = useState('aggregate'); // 'aggregate' | 'buyers'
  const [checkedItems, setCheckedItems] = useState(() => new Set());
  const [copiedId, setCopiedId] = useState('');
  const [ocrBusyId, setOcrBusyId] = useState('');
  const [manualTotals, setManualTotals] = useState({});
  const [savingTotalId, setSavingTotalId] = useState('');

  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';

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
    }
  }, [managePoolId]);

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
    return pools.filter((p) => {
      if (tab === 'hosted') return p.host_id === profile?.id;
      if (tab === 'joined') return myJoinedPoolIds.has(p.id);
      return p.status === 'open' && new Date(p.closes_at).getTime() > nowTick;
    });
  }, [pools, tab, profile?.id, myJoinedPoolIds, nowTick]);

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

  const joinSummary = useMemo(() => {
    const { totalQty, estSubtotal } = calcPoItemsEstimate(joinItems);
    const serviceFee = joinTarget ? calcPoServiceFee(joinTarget, totalQty) : 0;
    return { totalQty, estSubtotal, serviceFee, estTotal: estSubtotal + serviceFee };
  }, [joinItems, joinTarget]);

  const isJoinGacoan = isGacoanPlace(joinTarget?.place_name);

  const handleOpenCreate = () => {
    if (!hasValidWaPhone(profile)) {
      onRequireWa?.('driver', () => setCreateOpen(true));
      return;
    }
    setCreateOpen(true);
  };

  const handleCreatePool = async (e) => {
    e.preventDefault();
    if (!placeName.trim()) return;
    setCreateBusy(true);
    try {
      const closesAt = new Date(Date.now() + durationMins * 60_000).toISOString();
      const created = await createJastipPool({
        host: profile,
        place_name: placeName,
        delivery_area: deliveryArea,
        note,
        fee_per_person: feePerPerson,
        fee_per_item: feePerItem,
        max_slots: maxSlots,
        closes_at: closesAt
      });
      setPools((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setPlaceName('');
      setNote('');
      setFeePerItem(0);
      setCreateOpen(false);
      setTab('hosted');
      onToast?.(`Open PO "${created.place_name}" berhasil dibuka!`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal membuka PO. Pastikan migrate_v18 & v20 sudah dijalankan.', 'error');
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
    setMenuCategory('Mie');
    setSelectedLevel('Lv 2');
    setCustomItemName('');
    setCustomItemNote('');
    setCustomItemPrice('');
    setJoinDropoff('');
    setJoinPay('qris');
    setJoinTarget(pool);
  };

  const addPresetItem = (preset) => {
    const variant = preset.hasLevel ? selectedLevel : '';
    const normNote = customItemNote.trim();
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
    setJoinItems((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const updateJoinItemNote = (id, value) => {
    setJoinItems((prev) => prev.map((it) => (it.id === id ? { ...it, note: value.slice(0, 80) } : it)));
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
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
      const created = await joinJastipPool({
        poolId: joinTarget.id,
        customer: profile,
        items_text: itemsText,
        items_json: cleanItems,
        item_count: totalQty,
        dropoff_detail: joinDropoff,
        payment_method: joinPay
      });
      setPoolOrders((prev) => [...prev.filter((o) => o.id !== created.id), created]);
      setCounts((prev) => ({ ...prev, [joinTarget.id]: (prev[joinTarget.id] || 0) + 1 }));
      setJoinTarget(null);
      setTab('joined');
      onToast?.(`Titipan (${totalQty} item) masuk ke Open PO!`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal bergabung ke PO.', 'error');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleCancelMyJoin = async (entry, pool) => {
    try {
      const up = await updateJastipPoolOrder(entry.id, { status: 'cancelled' });
      setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
      setCounts((prev) => ({ ...prev, [pool.id]: Math.max(0, (prev[pool.id] || 1) - 1) }));
      onToast?.('Titipan berhasil dibatalkan.', 'info');
    } catch (err) {
      onToast?.(err?.message || 'Gagal membatalkan titipan.', 'error');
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

  const handleParticipantReceipt = async (entry, file) => {
    if (!file) return;
    setOcrBusyId(entry.id);
    try {
      const [receiptUrl, ocr] = await Promise.all([
        uploadImage('jastip-receipts', file, `po-rcpt-${entry.id}`),
        scanReceiptTotalFromFile(file)
      ]);
      const patch = { receipt_url: receiptUrl };
      if (ocr.amount > 0) {
        patch.item_total = ocr.amount;
        setManualTotals((prev) => ({ ...prev, [entry.id]: String(ocr.amount) }));
      }
      const updated = await updateJastipPoolOrder(entry.id, patch);
      setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? updated : x)));
      onToast?.(
        ocr.amount > 0
          ? `Struk terunggah — total barang terdeteksi ${fmtRp(ocr.amount)} (belum jasa PO).`
          : 'Struk terunggah — isi nominal belanja manual bila belum terbaca.',
        'success'
      );
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengunggah struk.', 'error');
    } finally {
      setOcrBusyId('');
    }
  };

  return (
    <div className="anim-panel min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header Banner */}
      <section className="surface-card flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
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
            Titip bareng per item — cocok untuk <strong>Mie Gacoan Banyumanik / Setiabudi</strong> (tidak ada di Sekaran), Mixue, atau tempat makan lain. Host otomatis dapat rekap belanja per item!
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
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
            <span className="rounded-xl bg-[#f8fafc] px-3 py-2 text-[11px] font-semibold text-slate-500">
              Ingin buka PO? Aktifkan driver di <strong>Profil</strong>.
            </span>
          )}
        </div>
      </section>

      {/* Filter Bar */}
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
                      <span className="num rounded-full bg-[#fff6cf] px-2.5 py-1 text-[11px] font-extrabold text-[#755800]">
                        Jasa {fmtRp(pool.fee_per_person)}
                      </span>
                      {Number(pool.fee_per_item) > 0 && (
                        <span className="num text-[9px] font-bold text-slate-500">
                          +{fmtRp(pool.fee_per_item)}/item ekstra
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="break-words text-base font-extrabold leading-snug text-[#022638]">
                        {pool.place_name}
                      </h3>
                      {gacoanTag && (
                        <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-700 border border-rose-200">
                          Menu Gacoan
                        </span>
                      )}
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
                          Barang {fmtRp(myJoin.item_total)} + Jasa {fmtRp(myFee)} = {fmtRp(myJoin.item_total + myFee)}
                        </p>
                      ) : myEst.estSubtotal > 0 ? (
                        <p className="num text-[10px] font-semibold text-emerald-700">
                          Est. barang ~{fmtRp(myEst.estSubtotal)} + Jasa {fmtRp(myFee)} = ~{fmtRp(myEst.estSubtotal + myFee)} (tunggu struk)
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        {myJoin.receipt_url && (
                          <a href={myJoin.receipt_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0a3566] hover:underline">
                            <ReceiptText className="h-3.5 w-3.5" /> Lihat foto struk
                          </a>
                        )}
                        {myJoin.status === 'joined' && (
                          <button
                            type="button"
                            onClick={() => void handleCancelMyJoin(myJoin, pool)}
                            className="ml-auto text-[10px] font-bold text-rose-600 hover:underline"
                          >
                            Batalkan titipan
                          </button>
                        )}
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

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-bold">Jasa dasar (Rp)</span>
                  <input
                    type="number"
                    min={1000}
                    step={500}
                    value={feePerPerson}
                    onChange={(e) => setFeePerPerson(Number(e.target.value) || 5000)}
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold">+Item ekstra</span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={feePerItem}
                    onChange={(e) => setFeePerItem(Math.max(0, Number(e.target.value) || 0))}
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold">Maks. slot</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={maxSlots}
                    onChange={(e) => setMaxSlots(Number(e.target.value) || 5)}
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-2.5 text-xs font-bold outline-none focus:border-[#0a3566]"
                  />
                </label>
              </div>
              <p className="text-[10px] text-slate-500">
                Isi <strong>+Item ekstra = 0</strong> untuk tarif flat per orang, atau mis. <strong>1000</strong> bila tambah biaya per item ke-2 dst.
              </p>

              <div className="space-y-1">
                <span className="font-bold">Buka sampai</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { m: 30, label: '30 mnt' },
                    { m: 60, label: '1 jam' },
                    { m: 120, label: '2 jam' },
                    { m: 180, label: '3 jam' }
                  ].map((opt) => (
                    <button
                      key={opt.m}
                      type="button"
                      onClick={() => setDurationMins(opt.m)}
                      className={`h-9 rounded-xl border text-[11px] font-bold ${
                        durationMins === opt.m
                          ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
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
            onSubmit={handleJoinSubmit}
            className="anim-dialog flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold">Ikut Nitip · {joinTarget.place_name}</h3>
                <p className="text-xs text-slate-500">
                  Host: {formatDisplayName(joinTarget.host_name)} · Jasa {fmtRp(joinTarget.fee_per_person)}
                  {Number(joinTarget.fee_per_item) > 0 ? ` (+${fmtRp(joinTarget.fee_per_item)}/item ekstra)` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setJoinTarget(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              {/* Quick-Add Menu Mie Gacoan */}
              {isJoinGacoan && (
                <div className="space-y-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#022638]">Pilih Menu Mie Gacoan</span>
                    <div className="flex gap-1">
                      {['Mie', 'Dimsum', 'Minuman'].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setMenuCategory(cat)}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            menuCategory === cat ? 'bg-[#0a3566] text-[#f7ca14]' : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {menuCategory === 'Mie' && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-500">Pilih level pedas sebelum ketuk menu:</span>
                      <div className="flex flex-wrap gap-1">
                        {GACOAN_LEVELS.map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            onClick={() => setSelectedLevel(lv)}
                            className={`rounded-lg px-2 py-1 text-[10px] font-extrabold ${
                              selectedLevel === lv
                                ? 'bg-rose-600 text-white'
                                : 'border border-rose-200 bg-white text-rose-800'
                            }`}
                          >
                            {lv}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {GACOAN_MENU_PRESETS.filter((m) => m.category === menuCategory).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => addPresetItem(preset)}
                        className="anim-press flex flex-col items-start rounded-xl border border-slate-200 bg-white p-2 text-left hover:border-[#0a3566] hover:bg-[#f4f7fb]"
                      >
                        <span className="text-[11px] font-extrabold text-[#022638] leading-tight">
                          + {preset.name}
                        </span>
                        <span className="num text-[10px] text-slate-500">~{fmtRp(preset.est_price)}</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    *Harga menu di atas estimasi dine-in — nominal akhir mengikuti struk/nota asli.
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
                    type="number"
                    min={0}
                    step={500}
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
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
                                {fmtRp(it.est_price)} × {it.qty} = ~{fmtRp(it.est_price * it.qty)}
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

              <label className="block space-y-1">
                <span className="font-bold">Antar ke mana?</span>
                <input
                  required
                  value={joinDropoff}
                  onChange={(e) => setJoinDropoff(e.target.value)}
                  placeholder="cth: Kos Gg. Mangga / Kantin FMIPA"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm outline-none focus:border-[#0a3566]"
                />
              </label>

              <div className="space-y-1.5">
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
                <p
                  key={joinPay}
                  className="anim-hint-swap flex items-center gap-1 text-[10px] font-semibold text-slate-500"
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      joinPay === 'qris' ? 'bg-[#0a3566]' : 'bg-emerald-500'
                    }`}
                  />
                  <span>
                    {joinPay === 'qris'
                      ? 'Transfer via QRIS setelah host mengunggah foto struk.'
                      : 'Bayar tunai langsung ke host saat pesanan diterima.'}
                  </span>
                </p>
              </div>

              {/* Transparent Estimate Breakdown */}
              <div className="space-y-1 rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2.5 text-[11px] text-[#6b5000]">
                <div className="flex justify-between">
                  <span>Estimasi barang ({joinSummary.totalQty} pcs)</span>
                  <strong className="num">{joinSummary.estSubtotal > 0 ? `~${fmtRp(joinSummary.estSubtotal)}` : 'Sesuai struk'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Jasa PO{Number(joinTarget.fee_per_item) > 0 && joinSummary.totalQty > 1 ? ` (termasuk ${joinSummary.totalQty - 1} item ekstra)` : ''}</span>
                  <strong className="num">{fmtRp(joinSummary.serviceFee)}</strong>
                </div>
                <div className="flex justify-between border-t border-amber-200/80 pt-1 text-xs font-extrabold text-[#022638]">
                  <span>Perkiraan total</span>
                  <span className="num">{joinSummary.estSubtotal > 0 ? `~${fmtRp(joinSummary.estTotal)}` : `${fmtRp(joinSummary.serviceFee)} + struk`}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="submit"
                disabled={joinBusy || joinItems.length === 0}
                className="anim-press h-11 w-full rounded-2xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:bg-slate-200 disabled:text-slate-500"
              >
                {joinBusy ? 'Mengirim...' : `Konfirmasi Titipan (${joinSummary.totalQty} item)`}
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
          <div className="anim-dialog flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold">{managedPool.place_name}</h3>
                <p className="text-xs text-slate-500">
                  {managedActiveOrders.length}/{managedPool.max_slots} slot · {managedAggregate.totalQty} pcs total · Jasa {fmtRp(managedPool.fee_per_person)}
                  {Number(managedPool.fee_per_item) > 0 ? ` (+${fmtRp(managedPool.fee_per_item)}/eks)` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setManagePoolId('')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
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
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleCopyShoppingList(managedPool)}
                      className="anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#0a3566]/20 bg-[#eef3f8] px-3 text-[11px] font-extrabold text-[#0a3566]"
                    >
                      {copiedId === managedPool.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      Salin per Pemesan
                    </button>
                  </div>

                  {managedActiveOrders.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-xs text-slate-500">
                      Belum ada yang ikut nitip di PO ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {managedActiveOrders.map((entry) => {
                        const st = POOL_ORDER_STATUS[entry.status] || POOL_ORDER_STATUS.joined;
                        const items = parsePoItemsFromEntry(entry);
                        const est = calcPoItemsEstimate(items);
                        const fee = calcPoServiceFee(managedPool, est.totalQty || entry.item_count || 1);
                        return (
                          <div key={entry.id} className="space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-extrabold text-[#022638]">{formatDisplayName(entry.customer_name)}</span>
                                <span className="ml-1.5 text-[11px] text-slate-500">· {entry.dropoff_detail} · {est.totalQty} pcs</span>
                              </div>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                            </div>
                            <ul className="space-y-0.5 rounded-xl bg-white px-3 py-2 text-[11px] text-slate-700">
                              {items.map((it, idx) => (
                                <li key={idx} className="break-words">
                                  <strong className="num text-[#0a3566]">{it.qty}×</strong> {it.name}
                                  {it.variant ? ` (${it.variant})` : ''}
                                  {it.note ? ` — ${it.note}` : ''}
                                </li>
                              ))}
                            </ul>
                            {entry.receipt_url && (
                              <a
                                href={entry.receipt_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0a3566] hover:underline"
                              >
                                <ReceiptText className="h-3.5 w-3.5" /> Lihat foto struk
                              </a>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
                                <span className="shrink-0 text-[10px] font-bold text-slate-500">Belanja Rp</span>
                                <input
                                  type="number"
                                  min={0}
                                  step={500}
                                  value={manualTotals[entry.id] ?? String(entry.item_total || '')}
                                  onChange={(e) => setManualTotals((prev) => ({ ...prev, [entry.id]: e.target.value }))}
                                  placeholder={est.estSubtotal > 0 ? String(est.estSubtotal) : '0'}
                                  className="num w-full min-w-0 bg-transparent text-xs font-bold text-[#022638] outline-none"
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
                                    const up = await updateJastipPoolOrder(entry.id, { item_total: amt });
                                    setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
                                    onToast?.(`Total belanja disimpan: ${fmtRp(amt)} + Jasa ${fmtRp(fee)} = ${fmtRp(amt + fee)}.`, 'success');
                                  } catch (err) {
                                    onToast?.(err?.message || 'Gagal menyimpan total belanja.', 'error');
                                  } finally {
                                    setSavingTotalId('');
                                  }
                                }}
                                className="anim-press h-8 shrink-0 rounded-lg bg-[#eef3f8] px-2.5 text-[11px] font-extrabold text-[#0a3566] disabled:opacity-60"
                              >
                                {savingTotalId === entry.id ? '...' : 'Simpan'}
                              </button>
                            </div>
                            {entry.item_total > 0 && (
                              <div className="num text-[11px] font-bold text-[#0a3566]">
                                Belanja {fmtRp(entry.item_total)} + Jasa {fmtRp(fee)} = {fmtRp(entry.item_total + fee)}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="anim-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#0a3566]/20 bg-white px-2.5 text-[11px] font-bold text-[#0a3566]">
                                <ReceiptText className="h-3.5 w-3.5" />
                                {ocrBusyId === entry.id ? 'Membaca struk...' : entry.receipt_url ? 'Ganti struk' : 'Scan struk'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  hidden
                                  disabled={ocrBusyId === entry.id}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void handleParticipantReceipt(entry, f);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {entry.status === 'joined' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const up = await updateJastipPoolOrder(entry.id, { status: 'bought' });
                                    setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
                                  }}
                                  className="anim-press h-8 rounded-lg bg-[#0a3566] px-2.5 text-[11px] font-bold text-[#f7ca14]"
                                >
                                  Tandai dibeli
                                </button>
                              )}
                              {entry.status === 'bought' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const up = await updateJastipPoolOrder(entry.id, { status: 'delivered' });
                                    setPoolOrders((prev) => prev.map((x) => (x.id === entry.id ? up : x)));
                                  }}
                                  className="anim-press inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Diterima
                                </button>
                              )}
                            </div>
                          </div>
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
    </div>
  );
}
