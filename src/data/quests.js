import { validateQrisPayload } from '../lib/qris';
import { validateWaPhone } from './unnes';

/**
 * Mobile Legends-inspired competitive rank ladder for Nesstip.
 * Designed to be genuinely rewarding yet challenging to climb:
 * - Starter quests push you into Warrior/Elite
 * - Consistent real completed orders (+35 XP customer / +55 XP driver) + rating bonuses
 *   are required to break out of Epic and push Mythic / Honor / Glory.
 */
export const QUEST_RANKS = [
  {
    id: 'warrior',
    rank: 'W',
    label: 'Warrior',
    title: 'Warrior',
    divisions: ['III', 'II', 'I'],
    minXp: 0,
    maxXp: 300,
    starsPerDiv: 3,
    badgeCls: 'bg-[#92542b] text-[#fef3c7]',
    ringCls: 'border-[#d9935c]/70',
    accentCls: 'text-[#f5cfa0]',
    barCls: 'from-[#b45309] to-[#f59e0b]'
  },
  {
    id: 'elite',
    rank: 'E',
    label: 'Elite',
    title: 'Elite',
    divisions: ['III', 'II', 'I'],
    minXp: 300,
    maxXp: 750,
    starsPerDiv: 4,
    badgeCls: 'bg-slate-600 text-white',
    ringCls: 'border-slate-300/70',
    accentCls: 'text-slate-200',
    barCls: 'from-slate-400 to-sky-300'
  },
  {
    id: 'master',
    rank: 'M',
    label: 'Master',
    title: 'Master',
    divisions: ['IV', 'III', 'II', 'I'],
    minXp: 750,
    maxXp: 1550,
    starsPerDiv: 4,
    badgeCls: 'bg-amber-600 text-[#fffbeb]',
    ringCls: 'border-amber-300/80',
    accentCls: 'text-amber-300',
    barCls: 'from-amber-500 to-yellow-300'
  },
  {
    id: 'grandmaster',
    rank: 'GM',
    label: 'Grandmaster',
    title: 'Grandmaster',
    divisions: ['V', 'IV', 'III', 'II', 'I'],
    minXp: 1550,
    maxXp: 2800,
    starsPerDiv: 5,
    badgeCls: 'bg-sky-700 text-white',
    ringCls: 'border-sky-300/80',
    accentCls: 'text-sky-300',
    barCls: 'from-sky-500 to-[#f7ca14]'
  },
  {
    id: 'epic',
    rank: 'EP',
    label: 'Epic',
    title: 'Epic',
    divisions: ['V', 'IV', 'III', 'II', 'I'],
    minXp: 2800,
    maxXp: 4550,
    starsPerDiv: 5,
    badgeCls: 'bg-emerald-700 text-[#ecfdf5]',
    ringCls: 'border-emerald-300/80',
    accentCls: 'text-emerald-300',
    barCls: 'from-emerald-500 to-[#fde047]'
  },
  {
    id: 'legend',
    rank: 'LG',
    label: 'Legend',
    title: 'Legend',
    divisions: ['V', 'IV', 'III', 'II', 'I'],
    minXp: 4550,
    maxXp: 6800,
    starsPerDiv: 5,
    badgeCls: 'bg-orange-700 text-[#fef3c7]',
    ringCls: 'border-amber-300/90',
    accentCls: 'text-amber-200',
    barCls: 'from-orange-500 via-amber-400 to-yellow-200'
  },
  {
    id: 'mythic',
    rank: 'MY',
    label: 'Mythic',
    title: 'Mythic',
    divisions: null,
    minXp: 6800,
    maxXp: 9800,
    mythicStarXp: 120,
    badgeCls: 'bg-purple-800 text-[#fef08a]',
    ringCls: 'border-purple-300/90',
    accentCls: 'text-purple-200',
    barCls: 'from-purple-500 via-fuchsia-400 to-[#f7ca14]'
  },
  {
    id: 'honor',
    rank: 'MH',
    label: 'Mythical Honor',
    title: 'Mythical Honor',
    divisions: null,
    minXp: 9800,
    maxXp: 13000,
    mythicStarXp: 128,
    badgeCls: 'bg-blue-700 text-[#fef08a]',
    ringCls: 'border-sky-300',
    accentCls: 'text-sky-200',
    barCls: 'from-blue-500 via-sky-300 to-[#f7ca14]'
  },
  {
    id: 'glory',
    rank: 'MG',
    label: 'Mythical Glory',
    title: 'Mythical Glory',
    divisions: null,
    minXp: 13000,
    maxXp: null,
    mythicStarXp: 200,
    badgeCls: 'bg-rose-800 text-[#fef08a]',
    ringCls: 'border-[#f7ca14]',
    accentCls: 'text-[#fde047]',
    barCls: 'from-rose-500 via-amber-400 to-[#fef08a]'
  }
];

export function getQuestRank(xp = 0) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  let curIdx = 0;
  for (let i = 0; i < QUEST_RANKS.length; i += 1) {
    if (safeXp >= QUEST_RANKS[i].minXp) curIdx = i;
  }
  const current = QUEST_RANKS[curIdx];
  const next = QUEST_RANKS[curIdx + 1] || null;
  const level = Math.floor(safeXp / 200) + 1;
  const intoLevel = safeXp % 200;

  let division = '';
  let stars = 0;
  let maxStars = 0;
  let displayName = current.label;
  let starLabel = '';

  if (Array.isArray(current.divisions) && current.divisions.length > 0 && current.maxXp) {
    const span = current.maxXp - current.minXp;
    const divSpan = span / current.divisions.length;
    const rel = Math.max(0, safeXp - current.minXp);
    const divIdx = Math.min(current.divisions.length - 1, Math.floor(rel / divSpan));
    division = current.divisions[divIdx];
    const inDiv = rel - divIdx * divSpan;
    maxStars = current.starsPerDiv || 5;
    stars = Math.min(maxStars - 1, Math.floor((inDiv / divSpan) * maxStars));
    displayName = `${current.label} ${division}`;
    starLabel = `${stars}/${maxStars}★`;
  } else {
    // Mythic+ uses cumulative Star count (0–24 Mythic, 25–49 Honor, 50+ Glory)
    const baseStars = current.id === 'mythic' ? 0 : current.id === 'honor' ? 25 : 50;
    const starXp = current.mythicStarXp || 125;
    const extraStars = Math.floor((safeXp - current.minXp) / starXp);
    stars = baseStars + extraStars;
    maxStars = current.id === 'glory' ? 0 : baseStars + 25;
    displayName = `${current.label} · ${stars}★`;
    starLabel = `${stars}★`;
  }

  const rankSpan = next ? next.minXp - current.minXp : current.mythicStarXp || 200;
  const rankProgress = next
    ? Math.min(100, Math.round(((safeXp - current.minXp) / rankSpan) * 100))
    : Math.min(100, Math.round((((safeXp - current.minXp) % rankSpan) / rankSpan) * 100));

  return {
    ...current,
    rank: current.id, // keep tier identifier readable
    shortCode: current.rank,
    division,
    stars,
    maxStars,
    starLabel,
    displayName,
    next,
    level,
    intoLevel,
    xpToNextRank: next ? Math.max(0, next.minXp - safeXp) : 0,
    rankProgress,
    xp: safeXp
  };
}

export function loadClaimedQuestIds(userId) {
  if (!userId || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`nesstip_quests_claimed_${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveClaimedQuestIds(userId, ids) {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`nesstip_quests_claimed_${userId}`, JSON.stringify([...new Set(ids)]));
  } catch {
    // ignore storage quota errors
  }
}

export function loadQuestJoined(userId) {
  if (!userId || typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(`nesstip_quest_joined_${userId}`) === '1';
  } catch {
    return false;
  }
}

export function saveQuestJoined(userId) {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`nesstip_quest_joined_${userId}`, '1');
  } catch {
    // ignore
  }
}

export function isDriverQuestProfile(profile) {
  return Boolean(profile?.driver_status === 'approved' || profile?.role === 'driver');
}

/**
 * Compute repeatable match XP (like ML stars per match) + distinct Customer & Driver quests.
 * STRICT SINGLE-ROLE TRACK: Driver only earns Driver XP/quests, Customer only earns Customer XP/quests
 * so drivers never double-dip and rank climbing stays fair & balanced.
 */
export function buildUserQuests({ profile, orders = [], savedPlaces = [] }) {
  const uid = profile?.id || '';
  const allOrders = Array.isArray(orders) ? orders : [];
  const isDriverTrack = isDriverQuestProfile(profile);

  const custOrders = allOrders.filter((o) => o.customer_id === uid);
  const custDone = custOrders.filter((o) => o.status === 'completed');
  const custJastip = custOrders.filter((o) => o.service_type === 'jastip');
  const custAnjem = custOrders.filter((o) => o.service_type === 'anjem');
  const custRated = custOrders.filter((o) => Number(o.rating) >= 1);
  const custMapOrders = custOrders.filter((o) => Number.isFinite(Number(o.pickup_lat)) && Number(o.pickup_lat) !== 0);

  const drvOrders = allOrders.filter((o) => o.driver_id === uid);
  const drvDone = drvOrders.filter((o) => o.status === 'completed');
  const drvJastipDone = drvDone.filter((o) => o.service_type === 'jastip');
  const drvCompletedTotal = Math.max(drvDone.length, Number(profile?.completed_count || 0));
  const drvRating = Number(profile?.rating_avg || 0);
  const hasValidWa = validateWaPhone(profile?.phone || '').ok;
  const hasValidQris = validateQrisPayload(profile?.qris_payload || '').ok;
  const hasVehicle = String(profile?.vehicle_info || '').trim().length >= 3;
  const isOnline = Boolean(profile?.is_online);
  const savedCount = (savedPlaces || []).length;

  const endlessPoints = isDriverTrack ? drvCompletedTotal : custDone.length;

  // Strictly single-role match XP (no double-counting for drivers who also place orders!)
  // Includes +10 XP bonus per endless point (displayed transparently as +1 Poin/selesai).
  const activityXp = isDriverTrack
    ? drvCompletedTotal * 55 + (drvCompletedTotal >= 5 && drvRating >= 4.7 ? drvCompletedTotal * 15 : 0)
    : custDone.length * 35 + custRated.length * 10;

  const customerQuests = [
    {
      id: 'cust_endless_order',
      role: 'customer',
      tier: 'glory',
      tierLabel: '∞ Abadi',
      kind: 'Selamanya',
      title: 'Pelanggan Abadi (+1 Poin/selesai)',
      desc: 'Aktif selamanya — setiap 1 pesanan selesai otomatis menambah +1 Poin & +35 XP tanpa batas.',
      progress: custDone.length,
      target: Math.max(1, (Math.floor(custDone.length / 5) + 1) * 5),
      pointPerDone: 1,
      pointsEarned: custDone.length,
      xp: 35,
      isRepeatable: true,
      actionLabel: 'Pesan lagi',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_profile_wa',
      role: 'customer',
      tier: 'warrior',
      tierLabel: 'Warrior',
      kind: 'Dasar',
      title: 'Siap Dihubungi',
      desc: 'Lengkapi nomor WhatsApp aktif di profil.',
      progress: hasValidWa ? 1 : 0,
      target: 1,
      xp: 30,
      actionLabel: 'Isi WA',
      actionType: 'profile_wa'
    },
    {
      id: 'cust_saved_place',
      role: 'customer',
      tier: 'warrior',
      tierLabel: 'Warrior',
      kind: 'Persiapan',
      title: 'Simpan Titik Favorit',
      desc: 'Simpan minimal 1 lokasi (kos/fakultas) di profil.',
      progress: Math.min(1, savedCount),
      target: 1,
      xp: 40,
      actionLabel: 'Simpan',
      actionType: 'profile_places'
    },
    {
      id: 'cust_try_anjem',
      role: 'customer',
      tier: 'elite',
      tierLabel: 'Elite',
      kind: 'Eksplorasi',
      title: 'Antar Cepat',
      desc: 'Buat 1 pesanan Anjem area UNNES.',
      progress: Math.min(1, custAnjem.length),
      target: 1,
      xp: 75,
      actionLabel: 'Pesan',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_try_jastip',
      role: 'customer',
      tier: 'elite',
      tierLabel: 'Elite',
      kind: 'Eksplorasi',
      title: 'Misi Titip Kampus',
      desc: 'Buat 1 pesanan Jastip makanan atau barang.',
      progress: Math.min(1, custJastip.length),
      target: 1,
      xp: 75,
      actionLabel: 'Pesan',
      actionType: 'create_jastip'
    },
    {
      id: 'cust_first_order',
      role: 'customer',
      tier: 'elite',
      tierLabel: 'Elite',
      kind: 'Utama',
      title: 'First Clear',
      desc: 'Selesaikan 1 pesanan Anjem atau Jastip.',
      progress: Math.min(1, custDone.length),
      target: 1,
      xp: 100,
      actionLabel: 'Order',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_saved_three',
      role: 'customer',
      tier: 'elite',
      tierLabel: 'Elite',
      kind: 'Persiapan',
      title: 'Penjelajah Sekaran',
      desc: 'Simpan minimal 3 lokasi favorit.',
      progress: Math.min(3, savedCount),
      target: 3,
      xp: 90,
      actionLabel: 'Tambah',
      actionType: 'profile_places'
    },
    {
      id: 'cust_map_pin',
      role: 'customer',
      tier: 'master',
      tierLabel: 'Master',
      kind: 'Akurasi',
      title: 'Navigator Presisi',
      desc: 'Buat 1 pesanan dengan titik peta / link Google Maps.',
      progress: Math.min(1, custMapOrders.length),
      target: 1,
      xp: 60,
      actionLabel: 'Order',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_give_rating',
      role: 'customer',
      tier: 'master',
      tierLabel: 'Master',
      kind: 'Komunitas',
      title: 'Apresiasi Driver',
      desc: 'Beri rating ke driver setelah pesanan selesai.',
      progress: Math.min(1, custRated.length),
      target: 1,
      xp: 60,
      actionLabel: 'Cek',
      actionType: 'orders'
    },
    {
      id: 'cust_three_done',
      role: 'customer',
      tier: 'master',
      tierLabel: 'Master',
      kind: 'Push Rank',
      title: 'Langganan Kampus',
      desc: 'Selesaikan total 3 pesanan di Nesstip.',
      progress: Math.min(3, custDone.length),
      target: 3,
      xp: 180,
      actionLabel: 'Order',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_ten_done',
      role: 'customer',
      tier: 'grandmaster',
      tierLabel: 'GM',
      kind: 'Hard',
      title: 'Pejuang Rutin',
      desc: 'Selesaikan total 10 pesanan di Nesstip.',
      progress: Math.min(10, custDone.length),
      target: 10,
      xp: 380,
      actionLabel: 'Order',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_twentyfive_done',
      role: 'customer',
      tier: 'epic',
      tierLabel: 'Epic',
      kind: 'Hard',
      title: 'Raja Titip Sekaran',
      desc: 'Selesaikan total 25 pesanan di Nesstip.',
      progress: Math.min(25, custDone.length),
      target: 25,
      xp: 650,
      actionLabel: 'Order',
      actionType: 'create_jastip'
    },
    {
      id: 'cust_fifty_done',
      role: 'customer',
      tier: 'legend',
      tierLabel: 'Legend',
      kind: 'Endgame',
      title: 'Mitos Kampus',
      desc: 'Selesaikan total 50 pesanan di Nesstip.',
      progress: Math.min(50, custDone.length),
      target: 50,
      xp: 900,
      actionLabel: 'Order',
      actionType: 'create_anjem'
    }
  ];

  const driverQuests = [
    {
      id: 'drv_endless_order',
      role: 'driver',
      tier: 'glory',
      tierLabel: '∞ Abadi',
      kind: 'Selamanya',
      title: 'Driver Abadi (+1 Poin/selesai)',
      desc: 'Aktif selamanya — setiap 1 order selesai otomatis menambah +1 Poin & +55 XP tanpa batas.',
      progress: drvCompletedTotal,
      target: Math.max(1, (Math.floor(drvCompletedTotal / 5) + 1) * 5),
      pointPerDone: 1,
      pointsEarned: drvCompletedTotal,
      xp: 55,
      isRepeatable: true,
      actionLabel: 'Cari order',
      actionType: 'driver'
    },
    {
      id: 'drv_setup_ready',
      role: 'driver',
      tier: 'warrior',
      tierLabel: 'Warrior',
      kind: 'Persiapan',
      title: 'Perlengkapan Tempur',
      desc: 'Isi info kendaraan & nomor WA aktif di profil.',
      progress: (hasVehicle ? 1 : 0) + (hasValidWa ? 1 : 0),
      target: 2,
      xp: 50,
      actionLabel: 'Lengkapi',
      actionType: hasValidWa ? 'profile_vehicle' : 'profile_wa'
    },
    {
      id: 'drv_go_online',
      role: 'driver',
      tier: 'warrior',
      tierLabel: 'Warrior',
      kind: 'Harian',
      title: 'Masuk Land of Sekaran',
      desc: 'Aktifkan status Online di tab Driver.',
      progress: isOnline ? 1 : 0,
      target: 1,
      xp: 35,
      actionLabel: 'Online',
      actionType: 'driver'
    },
    {
      id: 'drv_qris_dynamic',
      role: 'driver',
      tier: 'elite',
      tierLabel: 'Elite',
      kind: 'Keamanan',
      title: 'QRIS Dinamis Valid',
      desc: 'Unggah QRIS asli yang lolos validasi dinamis.',
      progress: hasValidQris ? 1 : 0,
      target: 1,
      xp: 100,
      actionLabel: 'Upload',
      actionType: 'profile_qris'
    },
    {
      id: 'drv_first_done',
      role: 'driver',
      tier: 'elite',
      tierLabel: 'Elite',
      kind: 'Utama',
      title: 'First Blood!',
      desc: 'Selesaikan 1 order sebagai driver.',
      progress: Math.min(1, drvCompletedTotal),
      target: 1,
      xp: 120,
      actionLabel: 'Cari order',
      actionType: 'driver'
    },
    {
      id: 'drv_jastip_pro',
      role: 'driver',
      tier: 'master',
      tierLabel: 'Master',
      kind: 'Spesialis',
      title: 'Kurir Jastip Handal',
      desc: 'Selesaikan 2 order Jastip.',
      progress: Math.min(2, drvJastipDone.length),
      target: 2,
      xp: 150,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_top_rating',
      role: 'driver',
      tier: 'master',
      tierLabel: 'Master',
      kind: 'Reputasi',
      title: 'Rating Emas',
      desc: 'Pertahankan rating ≥ 4.7 (min. 3 order selesai).',
      progress: drvCompletedTotal >= 3 && drvRating >= 4.7 ? 1 : 0,
      target: 1,
      xp: 180,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_five_done',
      role: 'driver',
      tier: 'grandmaster',
      tierLabel: 'GM',
      kind: 'Push Rank',
      title: 'MVP Mingguan',
      desc: 'Selesaikan total 5 order sebagai driver.',
      progress: Math.min(5, drvCompletedTotal),
      target: 5,
      xp: 260,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_fifteen_done',
      role: 'driver',
      tier: 'grandmaster',
      tierLabel: 'GM',
      kind: 'Hard',
      title: 'Kapten Rute',
      desc: 'Selesaikan total 15 order sebagai driver.',
      progress: Math.min(15, drvCompletedTotal),
      target: 15,
      xp: 450,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_perfect_ten',
      role: 'driver',
      tier: 'epic',
      tierLabel: 'Epic',
      kind: 'Hard',
      title: 'Savage Reputasi',
      desc: 'Rating ≥ 4.85 dengan min. 10 order selesai.',
      progress: drvCompletedTotal >= 10 && drvRating >= 4.85 ? 1 : 0,
      target: 1,
      xp: 480,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_thirty_done',
      role: 'driver',
      tier: 'epic',
      tierLabel: 'Epic',
      kind: 'Hard',
      title: 'Penguasa Sekaran',
      desc: 'Selesaikan total 30 order sebagai driver.',
      progress: Math.min(30, drvCompletedTotal),
      target: 30,
      xp: 700,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_fifty_done',
      role: 'driver',
      tier: 'legend',
      tierLabel: 'Legend',
      kind: 'Endgame',
      title: 'Legenda UNNES',
      desc: 'Selesaikan total 50 order sebagai driver.',
      progress: Math.min(50, drvCompletedTotal),
      target: 50,
      xp: 950,
      actionLabel: 'Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_hundred_done',
      role: 'driver',
      tier: 'mythic',
      tierLabel: 'Mythic',
      kind: 'Mythic',
      title: 'Top Global Sekaran',
      desc: 'Selesaikan total 100 order sebagai driver.',
      progress: Math.min(100, drvCompletedTotal),
      target: 100,
      xp: 1300,
      actionLabel: 'Driver',
      actionType: 'driver'
    }
  ];

  return { customerQuests, driverQuests, activityXp, endlessPoints, roleTrack: isDriverTrack ? 'driver' : 'customer' };
}

export function getQuestSummary({ profile, orders = [], savedPlaces = [], claimedIds = [] }) {
  const { customerQuests, driverQuests, activityXp, endlessPoints, roleTrack } = buildUserQuests({
    profile,
    orders,
    savedPlaces
  });
  // Balanced single-role track: only active role's quests count toward XP, progress & claims
  const activeQuests = roleTrack === 'driver' ? driverQuests : customerQuests;
  const finiteQuests = activeQuests.filter((q) => !q.isRepeatable);
  const claimedSet = new Set(claimedIds);
  // Anti-tamper guard: a quest ID in localStorage ONLY counts if the real progress actually meets target
  const isLegitClaimed = (q) => q.progress >= q.target && claimedSet.has(q.id);
  const claimedQuestXp = finiteQuests.reduce((sum, q) => sum + (isLegitClaimed(q) ? q.xp : 0), 0);
  const xp = claimedQuestXp + activityXp;
  const claimableCount = finiteQuests.filter((q) => q.progress >= q.target && !claimedSet.has(q.id)).length;
  const completedCount = finiteQuests.filter((q) => q.progress >= q.target).length;
  const claimedCount = finiteQuests.filter(isLegitClaimed).length;
  const claimableXp = finiteQuests.reduce(
    (sum, q) => sum + (q.progress >= q.target && !claimedSet.has(q.id) ? q.xp : 0),
    0
  );
  return {
    roleTrack,
    activeQuests,
    customerQuests,
    driverQuests,
    activityXp,
    endlessPoints,
    claimedQuestXp,
    rankInfo: getQuestRank(xp),
    claimableCount,
    claimableXp,
    completedCount,
    claimedCount,
    totalQuests: finiteQuests.length
  };
}

/**
 * Compute a driver's public rank strictly from real public profile & order metrics.
 * No fake XP — lets every user see a driver's rank badge in Lobby & Driver Detail.
 */
export function getPublicDriverRank(driver, extraOrders = []) {
  if (!driver) return getQuestRank(0);
  const uid = driver.id || '';
  const allOrders = Array.isArray(extraOrders) ? extraOrders : [];
  const drvLocalDone = uid
    ? allOrders.filter((o) => o.driver_id === uid && o.status === 'completed').length
    : 0;
  const drvDone = Math.max(drvLocalDone, Number(driver.completed_count || 0));
  const drvRating = Number(driver.rating_avg || 0);
  const ratingBonus = drvDone >= 5 && drvRating >= 4.7 ? drvDone * 15 : 0;
  const setupXp =
    (String(driver.vehicle_info || '').trim().length >= 3 ? 35 : 0) +
    (validateQrisPayload(driver.qris_payload || '').ok ? 65 : 0) +
    (validateWaPhone(driver.phone || '').ok ? 30 : 0);

  // Also include earned milestone quest XP equivalent so public badge aligns closely with personal rank
  const milestoneXp =
    (drvDone >= 1 ? 120 : 0) +
    (drvDone >= 5 ? 260 : 0) +
    (drvDone >= 15 ? 450 : 0) +
    (drvDone >= 30 ? 700 : 0) +
    (drvDone >= 50 ? 950 : 0) +
    (drvDone >= 100 ? 1300 : 0) +
    (drvDone >= 3 && drvRating >= 4.7 ? 180 : 0) +
    (drvDone >= 10 && drvRating >= 4.85 ? 480 : 0);

  const xp = drvDone * 55 + ratingBonus + setupXp + milestoneXp;
  return getQuestRank(xp);
}

/**
 * Build a live, privacy-safe Leaderboard strictly from real profiles & orders in memory.
 * Exposes ONLY first/display name, role badge, completed count, and rank XP (zero WA/email).
 */
export function buildRankLeaderboard({ profiles = [], orders = [], currentUserId = '', limit = 15 }) {
  const allProfiles = Array.isArray(profiles) ? profiles : [];
  const allOrders = Array.isArray(orders) ? orders : [];

  const custDoneMap = new Map();
  const custRateMap = new Map();
  const drvDoneMap = new Map();

  for (const o of allOrders) {
    if (o.status === 'completed') {
      if (o.customer_id) custDoneMap.set(o.customer_id, (custDoneMap.get(o.customer_id) || 0) + 1);
      if (o.driver_id) drvDoneMap.set(o.driver_id, (drvDoneMap.get(o.driver_id) || 0) + 1);
    }
    if (o.customer_id && Number(o.rating) >= 1) {
      custRateMap.set(o.customer_id, (custRateMap.get(o.customer_id) || 0) + 1);
    }
  }

  const rows = allProfiles
    .filter((p) => p?.id && p.role !== 'admin')
    .map((p) => {
      const custDone = custDoneMap.get(p.id) || 0;
      const custRated = custRateMap.get(p.id) || 0;
      const drvDone = Math.max(drvDoneMap.get(p.id) || 0, Number(p.completed_count || 0));
      const drvRating = Number(p.rating_avg || 0);
      const isDriver = isDriverQuestProfile(p);
      // Single-role track XP so drivers do NOT double-dip customer XP on the leaderboard
      const activityXp = isDriver
        ? drvDone * 55 + (drvDone >= 5 && drvRating >= 4.7 ? drvDone * 15 : 0)
        : custDone * 35 + custRated * 10;
      const milestoneXp = isDriver
        ? (drvDone >= 1 ? 120 : 0) +
          (drvDone >= 5 ? 260 : 0) +
          (drvDone >= 15 ? 450 : 0) +
          (drvDone >= 30 ? 700 : 0) +
          (drvDone >= 50 ? 950 : 0) +
          (drvDone >= 100 ? 1300 : 0) +
          (drvDone >= 3 && drvRating >= 4.7 ? 180 : 0) +
          (drvDone >= 10 && drvRating >= 4.85 ? 480 : 0)
        : (custDone >= 1 ? 100 : 0) +
          (custDone >= 3 ? 180 : 0) +
          (custDone >= 10 ? 380 : 0) +
          (custDone >= 25 ? 650 : 0) +
          (custDone >= 50 ? 900 : 0);
      const setupXp = isDriver
        ? (validateWaPhone(p.phone || '').ok && String(p.vehicle_info || '').trim().length >= 3 ? 50 : 0) +
          (validateQrisPayload(p.qris_payload || '').ok ? 100 : 0)
        : (validateWaPhone(p.phone || '').ok ? 30 : 0);

      const xp = activityXp + milestoneXp + setupXp;
      const rankInfo = getQuestRank(xp);
      const rawName = String(p.full_name || 'Mahasiswa').trim();
      const shortName = rawName.split(/\s+/).slice(0, 2).join(' ');

      return {
        id: p.id,
        name: shortName,
        avatarUrl: p.avatar_url || '',
        isDriver,
        isOnline: Boolean(p.is_online),
        completedTotal: isDriver ? drvDone : custDone,
        ratingAvg: drvRating,
        xp,
        rankInfo,
        isMe: p.id === currentUserId
      };
    })
    .filter((r) => r.xp > 0 || r.isMe)
    .sort((a, b) => {
      if (b.xp !== a.xp) return b.xp - a.xp;
      return b.completedTotal - a.completedTotal;
    });

  const ranked = rows.map((row, idx) => ({
    ...row,
    position: idx + 1
  }));

  const meIndex = ranked.findIndex((r) => r.isMe);
  const myEntry = meIndex >= 0 ? ranked[meIndex] : null;
  const aboveEntry = meIndex > 0 ? ranked[meIndex - 1] : null;
  const xpToOvertake = aboveEntry && myEntry ? Math.max(1, aboveEntry.xp - myEntry.xp + 1) : 0;

  return {
    top: ranked.slice(0, limit),
    totalRanked: ranked.length,
    myEntry,
    aboveEntry,
    xpToOvertake
  };
}
