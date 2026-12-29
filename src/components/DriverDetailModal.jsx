import { useEffect, useMemo, useState } from 'react';
import { Bike, Check, Clock, Copy, Heart, ShoppingBag, Star, X } from 'lucide-react';
import { getPublicDriverRank } from '../data/quests';
import { fmtDateRelative, formatDisplayName } from '../data/unnes';
import { fetchDriverPublicReviews } from '../lib/nesstipApi';
import { RankEmblem } from './RankEmblem';
import { VerificationBadges } from './VerificationBadges';

export function DriverDetailModal({
  driver,
  orders = [],
  isFavorite = false,
  onToggleFavorite,
  onOrderNow,
  onClose
}) {
  const [copiedPlate, setCopiedPlate] = useState(false);
  const [publicReviews, setPublicReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  useEffect(() => {
    if (!driver?.id) {
      setPublicReviews([]);
      return undefined;
    }
    let active = true;
    setLoadingReviews(true);
    fetchDriverPublicReviews(driver.id, 20)
      .then((rows) => {
        if (active) setPublicReviews(rows);
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [driver?.id]);

  useEffect(() => {
    if (!driver) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [driver, onClose]);

  const reviews = useMemo(() => {
    if (!driver) return [];
    const byId = new Map();
    for (const r of publicReviews) {
      byId.set(String(r.id), r);
    }
    for (const o of orders) {
      if (o.driver_id === driver.id && o.rating != null && !byId.has(String(o.id))) {
        byId.set(String(o.id), {
          id: String(o.id),
          customer_name: o.customer_name || 'Mahasiswa',
          rating: Number(o.rating || 0),
          review: o.review || '',
          service_type: o.service_type || 'anjem',
          created_at: o.updated_at || o.created_at,
          updated_at: o.updated_at || o.created_at
        });
      }
    }
    return [...byId.values()].sort(
      (a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime()
    );
  }, [driver, orders, publicReviews]);

  if (!driver) return null;

  const localDoneCount = orders.filter((o) => o.driver_id === driver.id && o.status === 'completed').length;
  const doneCount = Math.max(Number(driver.completed_count || 0), localDoneCount);
  const ratingCount = Math.max(Number(driver.rating_count || 0), reviews.length);
  const computedAvg = reviews.length
    ? reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) / reviews.length
    : 5;
  const ratingAvg = Number(ratingCount > 0 ? (driver.rating_count ? driver.rating_avg || computedAvg : computedAvg) : 5).toFixed(1);
  const isOnline = Boolean(driver.is_effectively_online ?? driver.is_online !== false);
  const fullName = formatDisplayName(driver.full_name);
  const rankInfo = getPublicDriverRank(driver, orders);

  const handleCopyVehicle = async () => {
    if (!driver.vehicle_info) return;
    try {
      await navigator.clipboard?.writeText(driver.vehicle_info);
      setCopiedPlate(true);
      setTimeout(() => setCopiedPlate(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="driver-detail-title"
        className="anim-dialog flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="shrink-0 border-b border-slate-100 px-5 pb-4 pt-2.5 sm:pt-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#0a3566] text-xl font-extrabold text-[#f7ca14] shadow-sm">
                {driver.avatar_url ? (
                  <img
                    src={driver.avatar_url}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  fullName.charAt(0).toUpperCase()
                )}
                <span
                  title={isOnline ? 'Online' : 'Offline'}
                  className={`absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                    isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <h2 id="driver-detail-title" className="truncate text-base font-extrabold text-[#022638]">
                  {fullName}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                      isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <VerificationBadges profile={driver} completedCount={doneCount} compact />
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup profil driver"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
          {/* Public Ranked Tier Card */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#f7ca14]/35 bg-[linear-gradient(125deg,#021523_0%,#0a3566_75%,#022235_100%)] px-3.5 py-3 text-white">
            <div className="flex min-w-0 items-center gap-3">
              <RankEmblem tierId={rankInfo.id} size="md" className="h-11 w-11" />
              <div className="min-w-0">
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#f7ca14]">
                  Ranked Season 1
                </div>
                <div className="truncate text-sm font-extrabold">{rankInfo.displayName}</div>
                <div className="num mt-0.5 text-[10px] font-semibold text-blue-100/80">
                  {rankInfo.xp.toLocaleString('id-ID')} XP · {rankInfo.starLabel}
                </div>
              </div>
            </div>
            {rankInfo.next && (
              <div className="w-20 shrink-0 text-right">
                <div className="text-[9px] font-bold text-blue-200/80">Ke {rankInfo.next.label}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${rankInfo.barCls}`}
                    style={{ width: `${Math.max(8, rankInfo.rankProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl border border-amber-200/70 bg-[#fffdf2] p-3">
              <div className="flex items-center justify-center gap-1 text-base font-extrabold text-[#755800]">
                <Star className="h-4 w-4 fill-[#f7ca14] text-[#d4a400]" />
                <span className="num">{ratingAvg}</span>
              </div>
              <div className="mt-0.5 text-[10px] font-bold text-slate-500">Rating</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-3">
              <div className="num text-base font-extrabold text-[#0a3566]">{doneCount}</div>
              <div className="mt-0.5 text-[10px] font-bold text-slate-500">Order selesai</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-3">
              <div className="num text-base font-extrabold text-[#022638]">{ratingCount}</div>
              <div className="mt-0.5 text-[10px] font-bold text-slate-500">Ulasan</div>
            </div>
          </div>

          {/* Info Kendaraan & Jam Aktif */}
          <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Bike className="h-4 w-4 shrink-0 text-[#0a3566]" />
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Kendaraan</span>
                  <span className="block break-words font-bold text-[#022638]">
                    {driver.vehicle_info || 'Belum dicantumkan'}
                  </span>
                </div>
              </div>
              {driver.vehicle_info && (
                <button
                  type="button"
                  onClick={handleCopyVehicle}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-[#0a3566]"
                >
                  {copiedPlate ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedPlate ? 'Disalin' : 'Salin'}
                </button>
              )}
            </div>
            {driver.bio && (
              <div className="flex items-start gap-2 border-t border-slate-200/70 pt-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Jam aktif / catatan</span>
                  <span className="font-medium text-slate-700">{driver.bio}</span>
                </div>
              </div>
            )}
          </div>

          {/* Reviews List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Ulasan pelanggan ({reviews.length})
              </h3>
            </div>

            {loadingReviews && reviews.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/70 bg-[#f8fafc] p-5 text-center text-xs text-slate-400">
                Memuat ulasan pelanggan...
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-5 text-center text-xs text-slate-400">
                Belum ada ulasan tertulis untuk driver ini.
              </div>
            ) : (
              <div className="space-y-2">
                {reviews.slice(0, 8).map((rev) => (
                  <div
                    key={rev.id}
                    className="space-y-1 rounded-2xl border border-slate-200/70 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-extrabold text-[#022638]">
                        {formatDisplayName(rev.customer_name || 'Mahasiswa').split(/\s+/)[0]}
                      </span>
                      <span className="flex shrink-0 items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`h-3 w-3 ${
                              idx < Number(rev.rating || 0)
                                ? 'fill-[#f7ca14] text-[#d4a400]'
                                : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </span>
                    </div>
                    {rev.review && (
                      <p className="leading-relaxed text-slate-600">{rev.review}</p>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        {rev.service_type === 'jastip' ? (
                          <ShoppingBag className="h-3 w-3 text-[#d4a400]" />
                        ) : (
                          <Bike className="h-3 w-3 text-[#0a3566]" />
                        )}
                        {rev.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
                      </span>
                      <span>{fmtDateRelative(rev.updated_at || rev.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="flex shrink-0 items-center gap-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(driver.id, fullName)}
              aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke driver favorit'}
              className={`anim-press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                isFavorite
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-500'
              }`}
            >
              <Heart className={`h-5 w-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onOrderNow?.('anjem');
            }}
            className="anim-press flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
          >
            <Bike className="h-4 w-4" />
            <span>Pesan sekarang</span>
          </button>
        </div>
      </div>
    </div>
  );
}
