import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ChevronDown,
  Crown,
  Flame,
  Gift,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X
} from 'lucide-react';
import {
  QUEST_RANKS,
  getQuestRank,
  getQuestSummary,
  loadClaimedQuestIds,
  loadQuestJoined,
  saveClaimedQuestIds,
  saveQuestJoined
} from '../data/quests';

const TIER_CLS = {
  E: 'border-slate-200 bg-slate-100 text-slate-600',
  D: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  C: 'border-sky-200 bg-sky-50 text-sky-700',
  B: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  A: 'border-amber-200 bg-amber-100 text-amber-800',
  S: 'border-[#e0b400] bg-[#f7ca14] text-[#022638]'
};

const FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'ready', label: 'Siap Klaim' },
  { id: 'done', label: 'Selesai' }
];

export function QuestModal({
  open,
  profile,
  orders = [],
  savedPlaces = [],
  totalParticipants = 0,
  onClose,
  onNavigateAction,
  onToast
}) {
  const uid = profile?.id || '';
  const isDriverCapable = Boolean(
    profile?.role === 'driver' || profile?.driver_status === 'approved' || profile?.vehicle_info
  );
  const [tab, setTab] = useState(isDriverCapable ? 'driver' : 'customer');
  const [filter, setFilter] = useState('all');
  const [showLadder, setShowLadder] = useState(false);
  const [claimedIds, setClaimedIds] = useState(() => loadClaimedQuestIds(uid));
  const [joined, setJoined] = useState(() => loadQuestJoined(uid));
  const [rankUpBanner, setRankUpBanner] = useState(null);
  const [recentlyClaimedId, setRecentlyClaimedId] = useState('');
  const bannerTimerRef = useRef(null);

  useEffect(() => {
    setClaimedIds(loadClaimedQuestIds(uid));
    setJoined(loadQuestJoined(uid));
  }, [uid]);

  useEffect(() => () => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
  }, []);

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

  const claimedSet = new Set(claimedIds);
  const activeList = tab === 'driver' ? summary.driverQuests : summary.customerQuests;
  const { rankInfo } = summary;
  const custClaimable = summary.customerQuests.filter((q) => q.progress >= q.target && !claimedSet.has(q.id));
  const drvClaimable = summary.driverQuests.filter((q) => q.progress >= q.target && !claimedSet.has(q.id));
  const tabClaimable = tab === 'driver' ? drvClaimable : custClaimable;
  const allClaimable = [...custClaimable, ...drvClaimable];
  const allClaimableXp = allClaimable.reduce((s, q) => s + q.xp, 0);

  const filteredList = activeList
    .filter((q) => {
      const done = q.progress >= q.target;
      const claimed = claimedSet.has(q.id);
      if (filter === 'ready') return done && !claimed;
      if (filter === 'done') return claimed;
      return true;
    })
    .sort((a, b) => {
      // Ready-to-claim first, then in-progress, then already claimed
      const score = (q) => {
        if (claimedSet.has(q.id)) return 2;
        if (q.progress >= q.target) return 0;
        return 1;
      };
      return score(a) - score(b);
    });

  const showRankCelebration = (prevRank, nextRank) => {
    if (nextRank.rank === prevRank.rank) return;
    setRankUpBanner(nextRank);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setRankUpBanner(null), 4200);
  };

  const commitClaim = (questsToClaim, toastText) => {
    if (!questsToClaim.length) return;
    if (!joined) {
      saveQuestJoined(uid);
      setJoined(true);
    }
    const prevRank = rankInfo;
    const addedXp = questsToClaim.reduce((s, q) => s + q.xp, 0);
    const nextIds = [...new Set([...claimedIds, ...questsToClaim.map((q) => q.id)])];
    const nextRank = getQuestRank(prevRank.xp + addedXp);

    setClaimedIds(nextIds);
    saveClaimedQuestIds(uid, nextIds);
    if (questsToClaim.length === 1) {
      setRecentlyClaimedId(questsToClaim[0].id);
      setTimeout(() => setRecentlyClaimedId(''), 900);
    }
    showRankCelebration(prevRank, nextRank);
    onToast?.(toastText, 'success');
  };

  const handleJoin = () => {
    saveQuestJoined(uid);
    setJoined(true);
    onToast?.('Sistem Quest aktif! Selesaikan misi untuk naik Rank.', 'success');
  };

  const handleClaim = (quest) => {
    if (claimedSet.has(quest.id) || quest.progress < quest.target) return;
    commitClaim([quest], `+${quest.xp} XP diklaim dari "${quest.title}"!`);
  };

  const handleClaimAll = () => {
    if (!allClaimable.length) return;
    commitClaim(
      allClaimable,
      `+${allClaimableXp} XP diklaim dari ${allClaimable.length} misi!`
    );
  };

  const handleQuickAction = (actionType) => {
    if (!actionType) return;
    onClose?.();
    onNavigateAction?.(actionType);
  };

  const participantsLabel = Math.max(1, Number(totalParticipants || 0)).toLocaleString('id-ID');

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="anim-fade fixed inset-0 z-[155] flex items-end justify-center bg-[#021523]/72 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-label="Sistem Quest Hunter"
        className="anim-dialog flex h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#f7ca14]/20 bg-[#f5f7fa] shadow-2xl sm:h-[85dvh] sm:rounded-3xl"
      >
        {/* System Window Header (Solo Leveling inspired, Nesstip palette) */}
        <div className="relative shrink-0 overflow-hidden bg-[linear-gradient(160deg,#021523_0%,#082d57_62%,#021e31_100%)] px-5 pb-3.5 pt-2.5 text-white sm:pt-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,transparent_0%,#f7ca14_40%,#38bdf8_75%,transparent_100%)]" aria-hidden="true" />
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 sm:hidden" aria-hidden="true" />

          {/* Top Identity Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 text-lg font-black shadow-md ${rankInfo.badgeCls} ${rankInfo.ringCls}`}>
                  {rankInfo.rank}
                </div>
                <span className="num absolute -bottom-1 -right-1 rounded-md border border-[#021523] bg-[#f7ca14] px-1 py-px text-[9px] font-black leading-none text-[#022638]">
                  L{rankInfo.level}
                </span>
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#f7ca14]">
                  <Swords className="h-3 w-3" />
                  <span>System · Hunter Quest</span>
                </div>
                <h2 className="truncate text-base font-extrabold leading-tight tracking-tight">
                  {rankInfo.title}
                </h2>
                <p className="mt-0.5 text-[10.5px] font-semibold text-sky-200/80">
                  Misi Customer &amp; Driver dihitung otomatis dari akunmu
                </p>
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

          {/* 3-Cell Mini Stat Strip */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-center">
              <div className="num text-xs font-extrabold text-[#f7ca14]">{rankInfo.xp} XP</div>
              <div className="text-[9.5px] font-semibold text-blue-100/70">Total XP</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-center">
              <div className="num text-xs font-extrabold text-white">
                {summary.completedCount}/{summary.totalQuests}
              </div>
              <div className="text-[9.5px] font-semibold text-blue-100/70">Misi Tercapai</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-center">
              <div className="num inline-flex items-center justify-center gap-1 text-xs font-extrabold text-sky-300">
                <Users className="h-3 w-3" />
                {participantsLabel}
              </div>
              <div className="text-[9.5px] font-semibold text-blue-100/70">Tergabung</div>
            </div>
          </div>

          {/* XP Progress Bar + Collapsible Rank Ladder Trigger */}
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
              <span className="text-blue-100/85">
                {rankInfo.next
                  ? `${rankInfo.xpToNextRank} XP ke Rank ${rankInfo.next.rank}`
                  : 'Rank Maksimum Tercapai'}
              </span>
              <button
                type="button"
                onClick={() => setShowLadder((v) => !v)}
                className="inline-flex items-center gap-0.5 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#f7ca14] hover:bg-white/15"
              >
                <span>Jenjang Rank</span>
                <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${showLadder ? 'rotate-180' : ''}`} />
              </button>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#f7ca14_0%,#fde047_65%,#38bdf8_100%)] transition-[width] duration-500 ease-out"
                style={{ width: `${Math.max(4, rankInfo.rankProgress)}%` }}
              />
            </div>

            {showLadder && (
              <div className="anim-fade mt-2 grid grid-cols-6 gap-1 rounded-xl border border-white/10 bg-black/25 p-1.5">
                {QUEST_RANKS.map((r) => {
                  const unlocked = rankInfo.xp >= r.minXp;
                  const isCurrent = rankInfo.rank === r.rank;
                  return (
                    <div
                      key={r.rank}
                      className={`rounded-lg px-1 py-1.5 text-center transition-colors ${
                        isCurrent
                          ? 'border border-[#f7ca14] bg-[#f7ca14]/20 text-white'
                          : unlocked
                            ? 'bg-white/10 text-blue-100'
                            : 'opacity-45 text-blue-200'
                      }`}
                    >
                      <div className="text-[11px] font-black">{r.rank}</div>
                      <div className="num text-[8.5px] font-bold opacity-85">{r.minXp}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Role Switcher */}
          <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/25 p-1">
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
              <span>Customer</span>
              {custClaimable.length > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white">
                  {custClaimable.length}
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
              <span>Driver</span>
              {drvClaimable.length > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white">
                  {drvClaimable.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Sub-toolbar: Filter Chips + Claim All */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              const count = f.id === 'ready' ? tabClaimable.length : null;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`anim-press inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors ${
                    active
                      ? 'bg-[#0a3566] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                  }`}
                >
                  <span>{f.label}</span>
                  {count !== null && count > 0 && (
                    <span className={`num rounded-full px-1 text-[9.5px] font-extrabold ${active ? 'bg-[#f7ca14] text-[#022638]' : 'bg-rose-600 text-white'}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {allClaimable.length > 0 && (
            <button
              type="button"
              onClick={handleClaimAll}
              className="anim-press inline-flex h-7 items-center gap-1 rounded-full bg-[#f7ca14] px-3 text-[11px] font-extrabold text-[#022638] shadow-xs hover:bg-[#f8ce31]"
            >
              <Gift className="h-3 w-3" />
              <span className="num">Klaim semua (+{allClaimableXp} XP)</span>
            </button>
          )}
        </div>

        {/* Scrollable Quests Body */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4">
          {rankUpBanner && (
            <div className="anim-dialog flex items-center gap-3 rounded-2xl border border-[#f7ca14] bg-[#021e31] px-4 py-3 text-white shadow-md">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-base font-black ${rankUpBanner.badgeCls} ${rankUpBanner.ringCls}`}>
                {rankUpBanner.rank}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#f7ca14]">
                  <Trophy className="h-3 w-3" />
                  Naik Rank!
                </div>
                <p className="text-xs font-extrabold">
                  Selamat, sekarang Rank {rankUpBanner.rank} · {rankUpBanner.title}
                </p>
              </div>
            </div>
          )}

          {!joined && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#f7ca14]/70 bg-[#fffdf2] p-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                  <Flame className="h-4 w-4 text-amber-500" />
                  Gabung Musim Perdana
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  Aktifkan status Hunter kamu untuk mulai mengklaim XP dari aktivitas asli.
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

          {filteredList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center">
              <Swords className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-xs font-bold text-slate-500">
                {filter === 'ready'
                  ? 'Belum ada misi siap klaim di tab ini.'
                  : filter === 'done'
                    ? 'Belum ada misi yang diklaim di tab ini.'
                    : 'Tidak ada misi tersedia.'}
              </p>
              {filter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-2 text-[11px] font-extrabold text-[#0a3566] underline"
                >
                  Lihat semua misi
                </button>
              )}
            </div>
          ) : (
            filteredList.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              const isDone = q.progress >= q.target;
              const isClaimed = claimedSet.has(q.id);
              const isJustClaimed = recentlyClaimedId === q.id;

              return (
                <article
                  key={q.id}
                  className={`rounded-2xl border p-3.5 transition-all ${
                    isClaimed
                      ? 'border-emerald-200/70 bg-emerald-50/35'
                      : isDone
                        ? 'border-[#f7ca14] bg-[#fffef4] shadow-[0_2px_10px_rgba(247,202,20,0.12)]'
                        : 'border-slate-200/90 bg-white'
                  } ${isJustClaimed ? 'scale-[1.01]' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-black leading-none ${TIER_CLS[q.tier] || TIER_CLS.E}`}>
                          {q.tier}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {q.kind}
                        </span>
                        {isDone && !isClaimed && (
                          <span className="rounded-full bg-[#f7ca14]/25 px-1.5 py-0.5 text-[9px] font-extrabold text-[#755800]">
                            Siap klaim
                          </span>
                        )}
                      </div>
                      <h3 className={`text-[13px] font-extrabold leading-snug ${isClaimed ? 'text-emerald-950/80' : 'text-[#022638]'}`}>
                        {q.title}
                      </h3>
                      <p className="text-[11px] leading-snug text-slate-500">{q.desc}</p>
                    </div>

                    <span className={`num inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold ${
                      isClaimed
                        ? 'bg-emerald-100/80 text-emerald-700'
                        : 'bg-[#0a3566]/[0.07] text-[#0a3566]'
                    }`}>
                      <Sparkles className={`h-3 w-3 ${isClaimed ? 'text-emerald-500' : 'text-[#d4a400]'}`} />
                      +{q.xp}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
                        <span>{isClaimed ? 'Tuntas' : isDone ? 'Target tercapai' : 'Progres'}</span>
                        <span className="num">
                          {Math.min(q.progress, q.target)}/{q.target}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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
                    ) : q.actionLabel && onNavigateAction ? (
                      <button
                        type="button"
                        onClick={() => handleQuickAction(q.actionType)}
                        className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[#0a3566]/20 bg-[#f5f7fa] px-2.5 text-[11px] font-extrabold text-[#0a3566] hover:bg-[#e9eff6]"
                      >
                        <span>{q.actionLabel}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ) : (
                      <span className="inline-flex h-8 shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-[10.5px] font-bold text-slate-400">
                        Proses
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-[10.5px] text-slate-500">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
            <Crown className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
            <span className="truncate">
              <span className="num font-bold text-[#022638]">{summary.claimedCount}</span> misi diklaim · Musim Beta (tersimpan lokal)
            </span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="anim-press shrink-0 rounded-lg px-2.5 py-1 font-extrabold text-[#0a3566] hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
