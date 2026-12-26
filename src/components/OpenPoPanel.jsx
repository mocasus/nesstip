import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Plus,
  QrCode,
  ReceiptText,
  ShoppingBag,
  Users,
  Wallet,
  X
} from 'lucide-react';
import {
  fmtRp,
  formatDisplayName,
  hasValidWaPhone,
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

export function OpenPoPanel({ profile, onRequireWa, onToast }) {
  const [pools, setPools] = useState([]);
  const [poolOrders, setPoolOrders] = useState([]);
  const [counts, setCounts] = useState({});
  const [missingTable, setMissingTable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all'); // 'all' | 'hosted' | 'joined'
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Create PO modal
  const [createOpen, setCreateOpen] = useState(false);
  const [placeName, setPlaceName] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('Sekaran / Banaran / Kampus UNNES');
  const [feePerPerson, setFeePerPerson] = useState(4000);
  const [maxSlots, setMaxSlots] = useState(5);
  const [durationMins, setDurationMins] = useState(60);
  const [note, setNote] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  // Join PO modal
  const [joinTarget, setJoinTarget] = useState(null);
  const [joinItems, setJoinItems] = useState('');
  const [joinDropoff, setJoinDropoff] = useState('');
  const [joinPay, setJoinPay] = useState('qris');
  const [joinBusy, setJoinBusy] = useState(false);

  // Manage hosted PO modal
  const [managePoolId, setManagePoolId] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [ocrBusyId, setOcrBusyId] = useState('');
  const [manualTotals, setManualTotals] = useState({});
  const [savingTotalId, setSavingTotalId] = useState('');

  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';

  const loadData = useCallback(async () => {
    try {
      const res = await fetchOpenPos();
      setPools(res.pools);
      setPoolOrders(res.orders);
      setCounts(res.counts);
      setMissingTable(res.missingTable);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const tick = setInterval(() => setNowTick(Date.now()), 30_000);
    if (!supabase) return () => clearInterval(tick);
    const ch = supabase
      .channel('nesstip-open-po')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jastip_pools' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jastip_pool_orders' }, () => void loadData())
      .subscribe();
    return () => {
      clearInterval(tick);
      supabase.removeChannel(ch);
    };
  }, [loadData]);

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
        max_slots: maxSlots,
        closes_at: closesAt
      });
      setPools((prev) => [created, ...prev]);
      setPlaceName('');
      setNote('');
      setCreateOpen(false);
      setTab('hosted');
      onToast?.(`Open PO "${created.place_name}" berhasil dibuka!`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal membuka PO. Pastikan migrate_v18 sudah dijalankan.', 'error');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleOpenJoin = (pool) => {
    if (!hasValidWaPhone(profile)) {
      onRequireWa?.('order', () => setJoinTarget(pool));
      return;
    }
    setJoinItems('');
    setJoinDropoff('');
    setJoinPay('qris');
    setJoinTarget(pool);
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    if (!joinTarget || !joinItems.trim() || !joinDropoff.trim()) return;
    setJoinBusy(true);
    try {
      const created = await joinJastipPool({
        poolId: joinTarget.id,
        customer: profile,
        items_text: joinItems,
        dropoff_detail: joinDropoff,
        payment_method: joinPay
      });
      setPoolOrders((prev) => [...prev, created]);
      setCounts((prev) => ({ ...prev, [joinTarget.id]: (prev[joinTarget.id] || 0) + 1 }));
      setJoinTarget(null);
      setTab('joined');
      onToast?.('Berhasil ikut titip bareng! Tunggu konfirmasi dari host PO.', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal bergabung ke PO.', 'error');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleCopyShoppingList = async (pool) => {
    const items = (ordersByPool[pool.id] || []).filter((o) => o.status !== 'cancelled');
    const lines = [
      `Daftar Belanja PO: ${pool.place_name}`,
      `Total peserta: ${items.length} orang`,
      '',
      ...items.map((o, idx) => `${idx + 1}. ${formatDisplayName(o.customer_name)} (${o.dropoff_detail}): ${o.items_text}`)
    ];
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      setCopiedId(pool.id);
      onToast?.('Daftar belanja disalin!', 'success');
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
    <div className="anim-dialog min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header Banner */}
      <section className="surface-card flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ca14] text-[#022638]">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight text-[#022638] sm:text-xl">
              Open PO Jastip Bareng
            </h2>
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-slate-600 sm:text-sm">
            Driver/jastiper yang sedang di lokasi makan bisa buka slot titip bareng — hemat ongkir buat pemesan, cuan berlipat buat driver.
          </p>
        </div>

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
            Ingin buka PO? Aktifkan mode driver di tab <strong>Profil</strong>.
          </span>
        )}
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
          <strong>Database Open PO belum diaktifkan.</strong> Jalankan file{' '}
          <code>supabase/migrate_v18_receipt_and_open_po.sql</code> di Supabase SQL Editor untuk menyalakan fitur ini.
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
              ? 'Belum ada PO yang kamu buka. Tekan "Buka PO Jastip" saat sedang di tempat makan!'
              : 'Belum ada Open PO aktif saat ini. Jadilah yang pertama membuka slot!'}
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {visiblePools.map((pool) => {
            const filled = counts[pool.id] ?? (ordersByPool[pool.id] || []).filter((o) => o.status !== 'cancelled').length;
            const pct = Math.min(100, Math.round((filled / Math.max(1, pool.max_slots)) * 100));
            const expired = new Date(pool.closes_at).getTime() <= nowTick;
            const isFull = filled >= pool.max_slots;
            const isOpen = pool.status === 'open' && !expired && !isFull;
            const isHost = pool.host_id === profile?.id;
            const myJoin = (ordersByPool[pool.id] || []).find((o) => o.customer_id === profile?.id && o.status !== 'cancelled');

            return (
              <article
                key={pool.id}
                className="surface-card card-hover flex min-w-0 flex-col justify-between gap-3.5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5"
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

                    <span className="num shrink-0 rounded-full bg-[#fff6cf] px-2.5 py-1 text-[11px] font-extrabold text-[#755800]">
                      Jasa {fmtRp(pool.fee_per_person)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="break-words text-base font-extrabold leading-snug text-[#022638]">
                      {pool.place_name}
                    </h3>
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
                        className={`h-full rounded-full transition-all ${isFull ? 'bg-rose-500' : 'bg-[#0a3566]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* My join status if joined */}
                  {myJoin && (
                    <div className="space-y-1 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-emerald-900">Titipanmu</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${(POOL_ORDER_STATUS[myJoin.status] || POOL_ORDER_STATUS.joined).cls}`}>
                          {(POOL_ORDER_STATUS[myJoin.status] || POOL_ORDER_STATUS.joined).label}
                        </span>
                      </div>
                      <p className="break-words text-emerald-950">{myJoin.items_text}</p>
                      {myJoin.item_total > 0 && (
                        <p className="num text-[11px] font-bold text-emerald-800">
                          Barang {fmtRp(myJoin.item_total)} + Jasa {fmtRp(pool.fee_per_person)} = {fmtRp(myJoin.item_total + pool.fee_per_person)}
                        </p>
                      )}
                      {myJoin.receipt_url && (
                        <a href={myJoin.receipt_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0a3566] hover:underline">
                          <ReceiptText className="h-3.5 w-3.5" /> Lihat foto struk
                        </a>
                      )}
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
                <span className="font-bold">Lokasi / Toko Jastip</span>
                <input
                  required
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  placeholder="cth: Mie Gacoan Sekaran"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm outline-none focus:border-[#0a3566] focus:bg-white"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {POPULAR_JASTIP_SPOTS.slice(0, 4).map((spot) => (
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

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-bold">Jasa per orang (Rp)</span>
                  <input
                    type="number"
                    min={1000}
                    step={500}
                    value={feePerPerson}
                    onChange={(e) => setFeePerPerson(Number(e.target.value) || 4000)}
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm font-bold outline-none focus:border-[#0a3566]"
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
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm font-bold outline-none focus:border-[#0a3566]"
                  />
                </label>
              </div>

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
                  placeholder="cth: estimasi antar jam 13.15"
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

      {/* Modal: Ikut Nitip */}
      {joinTarget && (
        <div
          onClick={(e) => e.target === e.currentTarget && !joinBusy && setJoinTarget(null)}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleJoinSubmit}
            className="anim-dialog flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold">Ikut Nitip · {joinTarget.place_name}</h3>
                <p className="text-xs text-slate-500">Host: {formatDisplayName(joinTarget.host_name)} · Jasa {fmtRp(joinTarget.fee_per_person)}</p>
              </div>
              <button type="button" onClick={() => setJoinTarget(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
              <label className="block space-y-1">
                <span className="font-bold">Daftar barang / makanan yang dititip</span>
                <textarea
                  rows={3}
                  required
                  value={joinItems}
                  onChange={(e) => setJoinItems(e.target.value)}
                  placeholder="cth: Mie Gacoan Lv 2 (1), Udang Keju (1)"
                  className="w-full rounded-xl border border-amber-200 bg-[#fffdf4] p-3 text-sm outline-none focus:border-[#0a3566]"
                />
              </label>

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

              <div className="space-y-1">
                <span className="font-bold">Metode bayar</span>
                <div className="grid h-10 grid-cols-2 rounded-xl bg-slate-100 p-0.5 font-bold">
                  <button
                    type="button"
                    onClick={() => setJoinPay('qris')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg ${joinPay === 'qris' ? 'bg-white text-[#0a3566] shadow-xs' : 'text-slate-500'}`}
                  >
                    <QrCode className="h-3.5 w-3.5" /> QRIS
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinPay('cod')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg ${joinPay === 'cod' ? 'bg-white text-[#0a3566] shadow-xs' : 'text-slate-500'}`}
                  >
                    <Wallet className="h-3.5 w-3.5" /> Tunai
                  </button>
                </div>
              </div>

              <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] leading-relaxed text-[#6b5000]">
                Total akhir = <strong>harga barang (sesuai nota/struk)</strong> + <strong>jasa PO {fmtRp(joinTarget.fee_per_person)}</strong>.
              </p>
            </div>

            <div className="border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="submit"
                disabled={joinBusy}
                className="anim-press h-11 w-full rounded-2xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
              >
                {joinBusy ? 'Mengirim...' : 'Konfirmasi Ikut Nitip'}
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
          <div className="anim-dialog flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold">{managedPool.place_name}</h3>
                <p className="text-xs text-slate-500">
                  Jasa {fmtRp(managedPool.fee_per_person)}/orang · {(ordersByPool[managedPool.id] || []).filter((o) => o.status !== 'cancelled').length}/{managedPool.max_slots} slot
                </p>
              </div>
              <button type="button" onClick={() => setManagePoolId('')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyShoppingList(managedPool)}
                  className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-[#eef3f8] px-3 text-xs font-extrabold text-[#0a3566]"
                >
                  {copiedId === managedPool.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Salin Daftar Belanja
                </button>
                {managedPool.status === 'open' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const up = await updateJastipPool(managedPool.id, { status: 'closed' });
                      setPools((prev) => prev.map((p) => (p.id === managedPool.id ? up : p)));
                      onToast?.('PO ditutup — tidak menerima peserta baru.', 'info');
                    }}
                    className="anim-press h-9 rounded-xl border border-amber-300 bg-[#fff9db] px-3 text-xs font-extrabold text-[#755800]"
                  >
                    Tutup Slot PO
                  </button>
                )}
              </div>

              {(ordersByPool[managedPool.id] || []).length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-xs text-slate-500">
                  Belum ada yang ikut nitip di PO ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(ordersByPool[managedPool.id] || []).map((entry) => {
                    const st = POOL_ORDER_STATUS[entry.status] || POOL_ORDER_STATUS.joined;
                    return (
                      <div key={entry.id} className="space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-extrabold text-[#022638]">{formatDisplayName(entry.customer_name)}</span>
                            <span className="ml-1.5 text-[11px] text-slate-500">· {entry.dropoff_detail}</span>
                          </div>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                        </div>
                        <p className="break-words rounded-xl bg-white px-3 py-2 font-medium text-slate-700">{entry.items_text}</p>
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
                              placeholder="0"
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
                                onToast?.(`Total belanja disimpan: ${fmtRp(amt)} + Jasa ${fmtRp(managedPool.fee_per_person)} = ${fmtRp(amt + managedPool.fee_per_person)}.`, 'success');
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
                            Belanja {fmtRp(entry.item_total)} + Jasa {fmtRp(managedPool.fee_per_person)} = {fmtRp(entry.item_total + managedPool.fee_per_person)}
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
          </div>
        </div>
      )}
    </div>
  );
}
