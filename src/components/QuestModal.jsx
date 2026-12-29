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
  Star,
  Swords,
  Trophy,
  Users,
  X
} from 'lucide-react';
import {
  QUEST_RANKS,
  buildRankLeaderboard,
  getQuestRank,
  getQuestSummary,
  isDriverQuestProfile,
  loadClaimedQuestIds,
  loadQuestJoined,
  saveClaimedQuestIds,
  saveQuestJoined
} from '../data/quests';
import { RankEmblem } from './RankEmblem';

const TIER_CLS = {
  warrior: 'border-[#d9935c]/60 bg-[#fdf3ea] text-[#92542b]',
  elite: 'border-slate-300 bg-slate-100 text-slate-700',
  master: 'border-amber-300 bg-amber-50 text-amber-800',
  grandmaster: 'border-sky-300 bg-sky-50 text-sky-800',
  epic: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  legend: 'border-orange-300 bg-orange-50 text-orange-800',
  mythic: 'border-purple-300 bg-purple-50 text-purple-800',
  honor: 'border-blue-300 bg-blue-50 text-blue-800',
  glory: 'border-[#e0b400] bg-[#fff9d6] text-[#881337]'
};

const FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'ready', label: 'Siap Klaim' },
  { id: 'done', label: 'Selesai' }
];

export function QuestModal({
  open,
  profile,
  profiles = [],
  orders = [],
  savedPlaces = [],
  totalParticipants = 0,
  onClose,
  onNavigateAction,
  onToast
}) {
  const uid = profile?.id || '';
  const isDriverTrack = isDriverQuestProfile(profile);
  const [tab, setTab] = useState(isDriverTrack ? 'driver' : 'customer');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    setTab((cur) => (cur === 'leaderboard' ? 'leaderboard' : isDriverTrack ? 'driver' : 'customer'));
  }, [isDriverTrack]);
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

  const leaderboard = useMemo(
    () => buildRankLeaderboard({ profiles, orders, currentUserId: uid, limit: 15 }),
    [profiles, orders, uid]
  );

  if (!open || typeof document === 'undefined') return null;

  const claimedSet = new Set(claimedIds);
  const activeList = summary.activeQuests;
  const { rankInfo } = summary;
  const tabClaimable = activeList.filter((q) => !q.isRepeatable && q.progress >= q.target && !claimedSet.has(q.id));
  const allClaimable = tabClaimable;
  const allClaimableXp = allClaimable.reduce((s, q) => s + q.xp, 0);

  const filteredList = activeList
    .filter((q) => {
      if (q.isRepeatable) return filter === 'all';
      const done = q.progress >= q.target;
      const claimed = done && claimedSet.has(q.id);
      if (filter === 'ready') return done && !claimed;
      if (filter === 'done') return claimed;
      return true;
    })
    .sort((a, b) => {
      const score = (q) => {
        if (q.isRepeatable) return -1; // Pin forever quest cleanly at top!
        if (q.progress >= q.target && claimedSet.has(q.id)) return 2;
        if (q.progress >= q.target) return 0;
        return 1;
      };
      return score(a) - score(b);
    });

  const showRankCelebration = (prevRank, nextRank) => {
    if (nextRank.displayName === prevRank.displayName) return;
    setRankUpBanner(nextRank);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setRankUpBanner(null), 4500);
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
    onToast?.('Musim Ranked aktif! Selesaikan misi & order untuk push rank.', 'success');
  };

  const handleClaim = (quest) => {
    if (claimedSet.has(quest.id) || quest.progress < quest.target) return;
    commitClaim([quest], `+${quest.xp} XP diklaim dari "${quest.title}"!`);
  };

  const handleClaimAll = () => {
    if (!allClaimable.length) return;
    commitClaim(allClaimable, `+${allClaimableXp} XP diklaim dari ${allClaimable.length} misi!`);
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
      className="anim-fade fixed inset-0 z-[155] flex items-end justify-center bg-[#021523]/75 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-label="Sistem Quest & Rank Nesstip"
        className="anim-dialog flex h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#f7ca14]/25 bg-[#f5f7fa] shadow-2xl sm:h-[86dvh] sm:rounded-3xl"
      >
        {/* Ranked Header (Mobile Legends inspired) */}
        <div className="relative shrink-0 overflow-hidden bg-[linear-gradient(160deg,#021523_0%,#082a52_58%,#021b2d_100%)] px-4 pb-3.5 pt-2.5 text-white sm:px-5 sm:pt-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,transparent_0%,#f7ca14_45%,#38bdf8_80%,transparent_100%)]" aria-hidden="true" />
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 sm:hidden" aria-hidden="true" />

          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <RankEmblem tierId={rankInfo.id} size="md" />
                <span className="num absolute -bottom-0.5 -right-0.5 rounded-md border border-[#021523] bg-[#f7ca14] px-1 py-px text-[9px] font-black leading-none text-[#022638]">
                  L{rankInfo.level}
                </span>
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#f7ca14]">
                  <Swords className="h-3 w-3 shrink-0" />
                  <span>Season 1 · Ranked</span>
                </div>
                <h2 className="truncate text-base font-extrabold leading-tight tracking-tight sm:text-lg">
                  {rankInfo.displayName}
                </h2>
                {/* ML-style Stars indicator */}
                {Array.isArray(rankInfo.divisions) ? (
                  <div className="mt-1 flex items-center gap-0.5" aria-label={`${rankInfo.stars} dari ${rankInfo.maxStars} bintang`}>
                    {Array.from({ length: rankInfo.maxStars }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`h-3 w-3 ${
                          idx < rankInfo.stars
                            ? 'fill-[#f7ca14] text-[#f7ca14]'
                            : 'fill-white/10 text-white/25'
                        }`}
                      />
                    ))}
                    <span className="num ml-1 text-[10px] font-bold text-blue-100/80">
                      ({rankInfo.stars}/{rankInfo.maxStars})
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f7ca14]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#fde047]">
                    <Star className="h-3 w-3 fill-[#f7ca14] text-[#f7ca14]" />
                    <span className="num">{rankInfo.stars} Bintang Mythic</span>
                  </div>
                )}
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
          <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-2 py-1.5 text-center">
              <div className="num text-xs font-extrabold text-[#f7ca14]">{rankInfo.xp.toLocaleString('id-ID')}</div>
              <div className="text-[9.5px] font-semibold text-blue-100/70">Total XP</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-2 py-1.5 text-center">
              <div className="num text-xs font-extrabold text-white">
                {summary.endlessPoints} Poin
              </div>
              <div className="text-[9.5px] font-semibold text-blue-100/70">Poin Abadi</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-2 py-1.5 text-center">
              <div className="num inline-flex items-center justify-center gap-1 text-xs font-extrabold text-sky-300">
                <Users className="h-3 w-3" />
                {participantsLabel}
              </div>
              <div className="text-[9.5px] font-semibold text-blue-100/70">Tergabung</div>
            </div>
          </div>

          {/* XP Progress + Collapsible 9-Tier Rank Ladder */}
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
              <span className="truncate text-blue-100/85">
                {rankInfo.next
                  ? `${rankInfo.xpToNextRank.toLocaleString('id-ID')} XP ke ${rankInfo.next.label}`
                  : 'Puncak Mythical Glory!'}
              </span>
              <button
                type="button"
                onClick={() => setShowLadder((v) => !v)}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#f7ca14] hover:bg-white/15"
              >
                <span>Semua Rank</span>
                <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${showLadder ? 'rotate-180' : ''}`} />
              </button>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ease-out ${rankInfo.barCls}`}
                style={{ width: `${Math.max(4, rankInfo.rankProgress)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[9.5px] font-semibold text-blue-200/70">
              <span className="num">XP order selesai: +{summary.activityXp.toLocaleString('id-ID')}</span>
              <span className="num">Klaim misi: +{summary.claimedQuestXp.toLocaleString('id-ID')}</span>
            </div>

            {showLadder && (
              <div className="anim-fade mt-2 space-y-2 rounded-xl border border-white/10 bg-black/30 p-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {QUEST_RANKS.map((r) => {
                    const unlocked = rankInfo.xp >= r.minXp;
                    const isCurrent = rankInfo.id === r.id;
                    return (
                      <div
                        key={r.id}
                        className={`flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 transition-colors ${
                          isCurrent
                            ? 'border border-[#f7ca14] bg-[#f7ca14]/15 text-white'
                            : unlocked
                              ? 'bg-white/10 text-blue-100'
                              : 'opacity-45 text-blue-200'
                        }`}
                      >
                        <RankEmblem tierId={r.id} size="sm" className="h-6 w-6" />
                        <div className="min-w-0 leading-tight">
                          <div className="truncate text-[10px] font-extrabold">{r.label}</div>
                          <div className="num text-[8.5px] font-semibold opacity-80">
                            {r.minXp.toLocaleString('id-ID')} XP
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2 text-[9px] text-blue-100/85">
                  <div className="rounded-lg bg-white/5 px-2 py-1 text-center">
                    <div className="font-extrabold text-[#f5cfa0]">Warrior–Master</div>
                    <div>Badge di profil</div>
                  </div>
                  <div className="rounded-lg bg-white/5 px-2 py-1 text-center">
                    <div className="font-extrabold text-emerald-300">GM–Epic</div>
                    <div>Tampil di kartu Driver</div>
                  </div>
                  <div className="rounded-lg bg-white/5 px-2 py-1 text-center">
                    <div className="font-extrabold text-[#fde047]">Legend–Glory</div>
                    <div>Sorotan Papan Rank</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Balanced 2-Mode Switcher: Role Quests (strictly 1 role!) | Top Rank */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/25 p-1">
            <button
              type="button"
              onClick={() => setTab(isDriverTrack ? 'driver' : 'customer')}
              className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                tab !== 'leaderboard'
                  ? 'bg-[#f7ca14] text-[#022638] shadow-sm'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              {isDriverTrack ? <Bike className="h-3.5 w-3.5 shrink-0" /> : <ShoppingBag className="h-3.5 w-3.5 shrink-0" />}
              <span>{isDriverTrack ? 'Misi Driver' : 'Misi Customer'}</span>
              {tabClaimable.length > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white">
                  {tabClaimable.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                tab === 'leaderboard'
                  ? 'bg-[#f7ca14] text-[#022638] shadow-sm'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 shrink-0" />
              <span>Top Rank</span>
            </button>
          </div>
        </div>

        {/* Sub-toolbar: Filter Chips + Claim All (hidden on leaderboard) */}
        {tab !== 'leaderboard' && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2">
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
        )}

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3.5 sm:p-4">
          {tab === 'leaderboard' ? (
            <div className="space-y-3">
              {/* Personal standing motivator */}
              {leaderboard.myEntry && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#f7ca14]/70 bg-[linear-gradient(120deg,#021523_0%,#0a3566_100%)] px-4 py-3 text-white">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ca14] text-sm font-black text-[#022638]">
                      #{leaderboard.myEntry.position}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-[#f7ca14]">
                        Peringkatmu dari {leaderboard.totalRanked} Hunter
                      </div>
                      <div className="truncate text-[11px] text-blue-100/90">
                        {leaderboard.aboveEntry
                          ? `Kurang ${leaderboard.xpToOvertake.toLocaleString('id-ID')} XP salip ${leaderboard.aboveEntry.name}`
                          : 'Kamu sedang memimpin puncak klasemen!'}
                      </div>
                    </div>
                  </div>
                  <span className="num rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-[#fde047]">
                    {leaderboard.myEntry.xp.toLocaleString('id-ID')} XP
                  </span>
                </div>
              )}

              {/* Top 3 Podium */}
              {leaderboard.top.length >= 1 && (
                <div className="grid grid-cols-3 items-end gap-2 pt-2">
                  {[leaderboard.top[1], leaderboard.top[0], leaderboard.top[2]].map((entry, slot) => {
                    if (!entry) return <div key={`empty-${slot}`} />;
                    const isFirst = slot === 1;
                    const podiumCls = isFirst
                      ? 'border-[#f7ca14] bg-[#fffdf0] pb-4 pt-3 shadow-sm'
                      : slot === 0
                        ? 'border-slate-300 bg-white pb-3 pt-2.5'
                        : 'border-amber-300/70 bg-[#fffaf4] pb-2.5 pt-2';
                    const medalCls = isFirst
                      ? 'bg-[#f7ca14] text-[#022638]'
                      : slot === 0
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-[#d9935c] text-white';
                    return (
                      <div
                        key={entry.id}
                        className={`flex flex-col items-center rounded-2xl border px-2 text-center ${podiumCls} ${entry.isMe ? 'ring-2 ring-[#0a3566]/30' : ''}`}
                      >
                        <span className={`num mb-1.5 rounded-full px-2 py-0.5 text-[9.5px] font-black ${medalCls}`}>
                          #{entry.position}
                        </span>
                        <RankEmblem tierId={entry.rankInfo.id} size={isFirst ? 'md' : 'sm'} />
                        <div className="mt-1.5 w-full truncate text-[11px] font-extrabold text-[#022638]">
                          {entry.name}
                          {entry.isMe ? ' (Kamu)' : ''}
                        </div>
                        <div className="text-[9.5px] font-bold text-slate-500">
                          {entry.rankInfo.label}
                        </div>
                        <div className="num mt-0.5 text-[10px] font-extrabold text-[#0a3566]">
                          {entry.xp.toLocaleString('id-ID')} XP
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rest of Leaderboard (#4+) */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {leaderboard.top.length <= 3 ? (
                  <p className="p-4 text-center text-[11px] text-slate-500">
                    Selesaikan order untuk masuk &amp; naik di papan peringkat kampus!
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {leaderboard.top.slice(3).map((entry) => (
                      <div
                        key={entry.id}
                        className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 ${
                          entry.isMe ? 'bg-[#eef4fb]' : ''
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span className="num w-6 shrink-0 text-center text-xs font-extrabold text-slate-400">
                            {entry.position}
                          </span>
                          <RankEmblem tierId={entry.rankInfo.id} size="sm" className="h-7 w-7" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-extrabold text-[#022638]">
                                {entry.name}
                              </span>
                              <span className={`shrink-0 rounded px-1 py-px text-[8.5px] font-bold ${entry.isDriver ? 'bg-[#e9eff6] text-[#0a3566]' : 'bg-slate-100 text-slate-500'}`}>
                                {entry.isDriver ? 'Driver' : 'Cust'}
                              </span>
                              {entry.isMe && (
                                <span className="rounded bg-[#0a3566] px-1 py-px text-[8.5px] font-extrabold text-[#f7ca14]">
                                  Kamu
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              {entry.rankInfo.displayName} · <span className="num">{entry.completedTotal} order</span>
                            </div>
                          </div>
                        </div>
                        <span className="num shrink-0 text-xs font-extrabold text-[#0a3566]">
                          {entry.xp.toLocaleString('id-ID')} XP
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-center text-[10px] leading-relaxed text-slate-400">
                Peringkat dihitung transparan dari aktivitas order selesai &amp; kesiapan akun (tanpa menampilkan nomor WA atau email).
              </p>
            </div>
          ) : (
          <>
          {/* Next Rank Quick Motivator */}
          {rankInfo.next && (
            <div className="flex items-center gap-2 rounded-xl border border-[#0a3566]/15 bg-[#eef4fb] px-3 py-2 text-[10.5px] font-semibold text-[#0a3566]">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-[#c99700]" />
              <span>
                {isDriverTrack ? (
                  <>Tinggal sekitar <strong>{Math.ceil(rankInfo.xpToNextRank / 55)} order driver</strong> lagi menuju <strong>{rankInfo.next.label}</strong>!</>
                ) : (
                  <>Tinggal sekitar <strong>{Math.ceil(rankInfo.xpToNextRank / 35)} order customer</strong> lagi menuju <strong>{rankInfo.next.label}</strong>!</>
                )}
              </span>
            </div>
          )}

          {rankUpBanner && (
            <div className="anim-dialog flex items-center gap-3 rounded-2xl border border-[#f7ca14] bg-[#021e31] px-4 py-3 text-white shadow-md">
              <RankEmblem tierId={rankUpBanner.id} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#f7ca14]">
                  <Trophy className="h-3 w-3" />
                  Naik Rank!
                </div>
                <p className="text-xs font-extrabold">
                  Sekarang kamu {rankUpBanner.displayName}!
                </p>
              </div>
            </div>
          )}

          {/* Real Match XP Info Bar */}
          <div className="flex items-center gap-2 rounded-xl border border-[#0a3566]/10 bg-white px-3 py-2 text-[10.5px] text-slate-600">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
            <span>
              {isDriverTrack ? (
                <>Jalur <strong>Driver</strong>: dapat <strong className="text-[#0a3566]">+55 XP/order</strong> selesai (+15 bonus rating ≥4.7). Tidak dobel dengan misi Customer agar adil.</>
              ) : (
                <>Jalur <strong>Customer</strong>: dapat <strong className="text-[#0a3566]">+35 XP/order</strong> selesai (+10 XP rating driver). Khusus misi Customer.</>
              )}
            </span>
          </div>

          {!joined && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#f7ca14]/70 bg-[#fffdf2] p-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                  <Flame className="h-4 w-4 text-amber-500" />
                  Gabung Season 1 Ranked
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  Mulai dari Warrior III dan push rank sampai Mythical Glory.
                </p>
              </div>
              <button
                type="button"
                onClick={handleJoin}
                className="anim-press h-9 shrink-0 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
              >
                Aktifkan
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
              if (q.isRepeatable) {
                const cycleProgress = q.progress % 5;
                const cyclePct = Math.round((cycleProgress / 5) * 100);
                return (
                  <article
                    key={q.id}
                    className="rounded-2xl border border-[#f7ca14]/70 bg-[linear-gradient(135deg,#021523_0%,#0a3566_100%)] p-3.5 text-white shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[#f7ca14]/60 bg-[#f7ca14]/20 px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#fde047]">
                            ∞ Selamanya
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-wide text-sky-200/80">
                            Otomatis tiap selesai
                          </span>
                        </div>
                        <h3 className="text-[13px] font-extrabold leading-snug text-white">
                          {q.title}
                        </h3>
                        <p className="text-[11px] leading-snug text-blue-100/85">{q.desc}</p>
                      </div>

                      <span className="num inline-flex shrink-0 flex-col items-end rounded-xl bg-white/10 px-2.5 py-1.5 text-right">
                        <span className="text-sm font-black leading-none text-[#f7ca14]">
                          {q.pointsEarned} Poin
                        </span>
                        <span className="mt-0.5 text-[9px] font-bold text-blue-100/80">
                          +1 / selesai
                        </span>
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-blue-100/85">
                          <span>Tonggak berikutnya</span>
                          <span className="num">{q.progress}/{q.target} order</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-[linear-gradient(90deg,#f7ca14_0%,#fde047_60%,#38bdf8_100%)] transition-[width] duration-300"
                            style={{ width: `${Math.max(cyclePct, q.progress > 0 ? 12 : 4)}%` }}
                          />
                        </div>
                      </div>

                      {q.actionLabel && onNavigateAction && (
                        <button
                          type="button"
                          onClick={() => handleQuickAction(q.actionType)}
                          className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[#f7ca14] px-3 text-[11px] font-extrabold text-[#022638] hover:bg-[#f8ce31]"
                        >
                          <span>{q.actionLabel}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              }

              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              const isDone = q.progress >= q.target;
              const isClaimed = isDone && claimedSet.has(q.id);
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
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none ${TIER_CLS[q.tier] || TIER_CLS.warrior}`}>
                          {q.tierLabel || q.tier}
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
          </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-[10.5px] text-slate-500">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
            <Crown className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
            <span className="truncate">
              <span className="num font-bold text-[#022638]">{summary.claimedCount}</span> diklaim · Klaim tersimpan di perangkat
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
