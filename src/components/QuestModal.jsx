import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bike,
  CheckCircle2,
  Crown,
  Flame,
  Gift,
  ShoppingBag,
  Sparkles,
  Swords,
  Users,
  X
} from 'lucide-react';
import {
  getQuestSummary,
  loadClaimedQuestIds,
  loadQuestJoined,
  saveClaimedQuestIds,
  saveQuestJoined
} from '../data/quests';

const TIER_CLS = {
  E: 'bg-slate-100 text-slate-600',
  D: 'bg-emerald-50 text-emerald-700',
  C: 'bg-sky-50 text-sky-700',
  B: 'bg-indigo-50 text-indigo-700',
  A: 'bg-amber-100 text-amber-800',
  S: 'bg-[#f7ca14] text-[#022638]'
};

export function QuestModal({
  open,
  profile,
  orders = [],
  savedPlaces = [],
  totalParticipants = 0,
  onClose,
  onToast
}) {
  const uid = profile?.id || '';
  const isDriverCapable = Boolean(profile?.role === 'driver' || profile?.is_driver || profile?.vehicle_info);
  const [tab, setTab] = useState(isDriverCapable ? 'driver' : 'customer');
  const [claimedIds, setClaimedIds] = useState(() => loadClaimedQuestIds(uid));
  const [joined, setJoined] = useState(() => loadQuestJoined(uid));

  useEffect(() => {
    setClaimedIds(loadClaimedQuestIds(uid));
    setJoined(loadQuestJoined(uid));
  }, [uid]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const summary = useMemo(
    () => getQuestSummary({ profile, orders, savedPlaces, claimedIds }),
    [profile, orders, savedPlaces, claimedIds]
  );

  if (!open || typeof document === 'undefined') return null;

  const list = tab === 'driver' ? summary.driverQuests : summary.customerQuests;
  const claimedSet = new Set(claimedIds);
  const { rankInfo } = summary;
  const custClaimable = summary.customerQuests.filter((q) => q.progress >= q.target && !claimedSet.has(q.id)).length;
  const drvClaimable = summary.driverQuests.filter((q) => q.progress >= q.target && !claimedSet.has(q.id)).length;

  const handleJoin = () => {
    saveQuestJoined(uid);
    setJoined(true);
    onToast?.('Sistem Quest aktif! Selesaikan misi untuk naik Rank.', 'success');
  };

  const handleClaim = (quest) => {
    if (claimedSet.has(quest.id) || quest.progress < quest.target) return;
    if (!joined) {
      saveQuestJoined(uid);
      setJoined(true);
    }
    const next = [...claimedIds, quest.id];
    setClaimedIds(next);
    saveClaimedQuestIds(uid, next);
    onToast?.(`+${quest.xp} XP diklaim dari "${quest.title}"!`, 'success');
  };

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="anim-fade fixed inset-0 z-[155] flex items-end justify-center bg-[#022638]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-label="Sistem Quest Hunter"
        className="anim-dialog flex h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#0a3566]/30 bg-[#f7f9fc] shadow-2xl sm:h-[84dvh] sm:rounded-3xl"
      >
        {/* Solo Leveling-inspired System Header */}
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#021b2b] via-[#0a3566] to-[#022638] px-5 pb-4 pt-3 text-white sm:pt-5">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 text-lg font-black shadow-lg ${rankInfo.badgeCls} ${rankInfo.ringCls}`}>
                {rankInfo.rank}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#f7ca14]">
                  <Swords className="h-3 w-3" />
                  SYSTEM · HUNTER QUEST
                </div>
                <h2 className="truncate text-base font-extrabold leading-tight">
                  Level {rankInfo.level} · {rankInfo.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] font-semibold text-blue-100/90">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3 text-[#f7ca14]" />
                    <span className="num">{Math.max(1, Number(totalParticipants || 0)).toLocaleString('id-ID')}</span> peserta tergabung
                  </span>
                  <span>·</span>
                  <span className="num">{summary.completedCount}/{summary.totalQuests} misi siap/selesai</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Quest"
              className="anim-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* XP Progress Bar */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] font-bold">
              <span className="num text-[#f7ca14]">{rankInfo.xp} XP</span>
              <span className="text-blue-100/80">
                {rankInfo.next ? `${rankInfo.xpToNextRank} XP menuju Rank ${rankInfo.next.rank}` : 'Rank Maksimum Tercapai'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f7ca14] to-amber-300 transition-[width] duration-500 ease-out"
                style={{ width: `${Math.max(4, rankInfo.rankProgress)}%` }}
              />
            </div>
          </div>

          {/* Role Tabs */}
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-black/20 p-1">
            <button
              type="button"
              onClick={() => setTab('customer')}
              className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                tab === 'customer'
                  ? 'bg-[#f7ca14] text-[#022638] shadow-sm'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Customer
              {custClaimable > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  {custClaimable}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('driver')}
              className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                tab === 'driver'
                  ? 'bg-[#f7ca14] text-[#022638] shadow-sm'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              <Bike className="h-3.5 w-3.5" />
              Driver
              {drvClaimable > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  {drvClaimable}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Quests Body */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4">
          {!joined && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#f7ca14]/60 bg-[#fffdf2] p-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                  <Flame className="h-4 w-4 text-amber-500" />
                  Gabung Musim Perdana
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Misi Customer &amp; Driver berbeda dan dihitung otomatis dari aktivitas aslimu.
                </p>
              </div>
              <button
                type="button"
                onClick={handleJoin}
                className="anim-press h-9 shrink-0 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
              >
                Aktifkan Quest
              </button>
            </div>
          )}

          {list.map((q) => {
            const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
            const isDone = q.progress >= q.target;
            const isClaimed = claimedSet.has(q.id);

            return (
              <article
                key={q.id}
                className={`rounded-2xl border p-3.5 transition-colors ${
                  isClaimed
                    ? 'border-emerald-200/70 bg-emerald-50/40'
                    : isDone
                      ? 'border-[#f7ca14] bg-[#fffef5] shadow-xs'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-black ${TIER_CLS[q.tier] || TIER_CLS.E}`}>
                        Rank {q.tier}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        {q.kind}
                      </span>
                    </div>
                    <h3 className="text-[13px] font-extrabold text-[#022638]">{q.title}</h3>
                    <p className="text-[11px] leading-snug text-slate-500">{q.desc}</p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="num inline-flex items-center gap-1 rounded-full bg-[#0a3566]/8 px-2.5 py-1 text-[10.5px] font-extrabold text-[#0a3566]">
                      <Sparkles className="h-3 w-3 text-[#d4a400]" />
                      +{q.xp} XP
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
                      <span>Progres</span>
                      <span className="num">{Math.min(q.progress, q.target)}/{q.target}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          isClaimed ? 'bg-emerald-500' : isDone ? 'bg-[#f7ca14]' : 'bg-[#0a3566]'
                        }`}
                        style={{ width: `${Math.max(isDone ? 100 : pct, pct > 0 ? 8 : 0)}%` }}
                      />
                    </div>
                  </div>

                  {isClaimed ? (
                    <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-emerald-100 px-3 text-[11px] font-extrabold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Diklaim
                    </span>
                  ) : isDone ? (
                    <button
                      type="button"
                      onClick={() => handleClaim(q)}
                      className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      Klaim
                    </button>
                  ) : (
                    <span className="inline-flex h-8 shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-[10.5px] font-bold text-slate-400">
                      Belum
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-[10.5px] text-slate-500">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Crown className="h-3.5 w-3.5 text-[#d4a400]" />
            Progres tersimpan di perangkat ini (Musim Beta)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="anim-press rounded-lg px-2.5 py-1 font-extrabold text-[#0a3566] hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
