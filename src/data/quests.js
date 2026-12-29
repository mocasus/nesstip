import { validateQrisPayload } from '../lib/qris';
import { validateWaPhone } from './unnes';

export const QUEST_RANKS = [
  { rank: 'E', title: 'Pemula Kampus', minXp: 0, badgeCls: 'bg-slate-600 text-white', ringCls: 'border-slate-500/50' },
  { rank: 'D', title: 'Penjelajah Sekaran', minXp: 150, badgeCls: 'bg-emerald-600 text-white', ringCls: 'border-emerald-400/60' },
  { rank: 'C', title: 'Runner Andalan', minXp: 350, badgeCls: 'bg-sky-600 text-white', ringCls: 'border-sky-400/60' },
  { rank: 'B', title: 'Kapten Rute', minXp: 650, badgeCls: 'bg-indigo-600 text-white', ringCls: 'border-indigo-400/60' },
  { rank: 'A', title: 'Elit UNNES', minXp: 1050, badgeCls: 'bg-amber-500 text-[#022638]', ringCls: 'border-amber-300/70' },
  { rank: 'S', title: 'Shadow Monarch', minXp: 1550, badgeCls: 'bg-[#f7ca14] text-[#022638]', ringCls: 'border-[#f7ca14]' }
];

export function getQuestRank(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0);
  let curIdx = 0;
  for (let i = 0; i < QUEST_RANKS.length; i += 1) {
    if (safeXp >= QUEST_RANKS[i].minXp) curIdx = i;
  }
  const current = QUEST_RANKS[curIdx];
  const next = QUEST_RANKS[curIdx + 1] || null;
  const level = Math.floor(safeXp / 100) + 1;
  const intoLevel = safeXp % 100;
  const rankSpan = next ? next.minXp - current.minXp : 100;
  const rankProgress = next ? Math.min(100, Math.round(((safeXp - current.minXp) / rankSpan) * 100)) : 100;
  return {
    ...current,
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

/**
 * Compute distinct Customer & Driver quests from real account & order state.
 * Never fabricates fake progress or fake completions.
 */
export function buildUserQuests({ profile, orders = [], savedPlaces = [] }) {
  const uid = profile?.id || '';
  const allOrders = Array.isArray(orders) ? orders : [];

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

  const customerQuests = [
    {
      id: 'cust_profile_wa',
      role: 'customer',
      tier: 'E',
      kind: 'Harian',
      title: 'Siap Dihubungi',
      desc: 'Lengkapi nomor WhatsApp aktif di profil.',
      progress: hasValidWa ? 1 : 0,
      target: 1,
      xp: 40,
      actionLabel: 'Isi WA',
      actionType: 'profile_wa'
    },
    {
      id: 'cust_saved_place',
      role: 'customer',
      tier: 'E',
      kind: 'Persiapan',
      title: 'Simpan Titik Favorit',
      desc: 'Simpan minimal 1 lokasi (kos/fakultas) di profil.',
      progress: Math.min(1, (savedPlaces || []).length),
      target: 1,
      xp: 50,
      actionLabel: 'Simpan lokasi',
      actionType: 'profile_places'
    },
    {
      id: 'cust_first_order',
      role: 'customer',
      tier: 'D',
      kind: 'Utama',
      title: 'Langkah Pertama',
      desc: 'Selesaikan 1 pesanan Anjem atau Jastip.',
      progress: Math.min(1, custDone.length),
      target: 1,
      xp: 120,
      actionLabel: 'Buat order',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_try_jastip',
      role: 'customer',
      tier: 'D',
      kind: 'Eksplorasi',
      title: 'Misi Titip Kampus',
      desc: 'Buat 1 pesanan Jastip makanan atau barang.',
      progress: Math.min(1, custJastip.length),
      target: 1,
      xp: 90,
      actionLabel: 'Pesan jastip',
      actionType: 'create_jastip'
    },
    {
      id: 'cust_try_anjem',
      role: 'customer',
      tier: 'D',
      kind: 'Eksplorasi',
      title: 'Antar Cepat',
      desc: 'Buat 1 pesanan Anjem dari/ke area UNNES.',
      progress: Math.min(1, custAnjem.length),
      target: 1,
      xp: 90,
      actionLabel: 'Pesan anjem',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_map_pin',
      role: 'customer',
      tier: 'C',
      kind: 'Akurasi',
      title: 'Navigator Presisi',
      desc: 'Buat 1 pesanan dengan titik peta atau link Google Maps.',
      progress: Math.min(1, custMapOrders.length),
      target: 1,
      xp: 80,
      actionLabel: 'Buka order',
      actionType: 'create_anjem'
    },
    {
      id: 'cust_give_rating',
      role: 'customer',
      tier: 'C',
      kind: 'Komunitas',
      title: 'Apresiasi Driver',
      desc: 'Beri rating ke driver setelah pesanan selesai.',
      progress: Math.min(1, custRated.length),
      target: 1,
      xp: 70,
      actionLabel: 'Cek pesanan',
      actionType: 'orders'
    },
    {
      id: 'cust_three_done',
      role: 'customer',
      tier: 'B',
      kind: 'Milestone',
      title: 'Langganan Setia',
      desc: 'Selesaikan total 3 pesanan di Nesstip.',
      progress: Math.min(3, custDone.length),
      target: 3,
      xp: 220,
      actionLabel: 'Buat order',
      actionType: 'create_anjem'
    }
  ];

  const driverQuests = [
    {
      id: 'drv_setup_ready',
      role: 'driver',
      tier: 'E',
      kind: 'Persiapan',
      title: 'Perlengkapan Tempur',
      desc: 'Isi info kendaraan & nomor WA aktif di profil.',
      progress: (hasVehicle ? 1 : 0) + (hasValidWa ? 1 : 0),
      target: 2,
      xp: 60,
      actionLabel: 'Lengkapi',
      actionType: hasValidWa ? 'profile_vehicle' : 'profile_wa'
    },
    {
      id: 'drv_qris_dynamic',
      role: 'driver',
      tier: 'D',
      kind: 'Keamanan',
      title: 'QRIS Dinamis Tervalidasi',
      desc: 'Unggah QRIS asli yang lolos validasi dinamis.',
      progress: hasValidQris ? 1 : 0,
      target: 1,
      xp: 120,
      actionLabel: 'Upload QRIS',
      actionType: 'profile_qris'
    },
    {
      id: 'drv_go_online',
      role: 'driver',
      tier: 'E',
      kind: 'Harian',
      title: 'Masuk Arena',
      desc: 'Aktifkan status Online di tab Driver.',
      progress: isOnline ? 1 : 0,
      target: 1,
      xp: 45,
      actionLabel: 'Buka Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_first_done',
      role: 'driver',
      tier: 'D',
      kind: 'Utama',
      title: 'First Clear!',
      desc: 'Selesaikan 1 order sebagai driver.',
      progress: Math.min(1, drvCompletedTotal),
      target: 1,
      xp: 140,
      actionLabel: 'Cari order',
      actionType: 'driver'
    },
    {
      id: 'drv_jastip_pro',
      role: 'driver',
      tier: 'C',
      kind: 'Spesialis',
      title: 'Kurir Jastip Handal',
      desc: 'Selesaikan 2 order Jastip.',
      progress: Math.min(2, drvJastipDone.length),
      target: 2,
      xp: 160,
      actionLabel: 'Cari jastip',
      actionType: 'driver'
    },
    {
      id: 'drv_top_rating',
      role: 'driver',
      tier: 'B',
      kind: 'Reputasi',
      title: 'Rating Emas',
      desc: 'Pertahankan rating ≥ 4.7 (minimal 1 order selesai).',
      progress: drvCompletedTotal >= 1 && drvRating >= 4.7 ? 1 : 0,
      target: 1,
      xp: 200,
      actionLabel: 'Panel Driver',
      actionType: 'driver'
    },
    {
      id: 'drv_five_done',
      role: 'driver',
      tier: 'A',
      kind: 'Milestone',
      title: 'Veterannya Sekaran',
      desc: 'Selesaikan total 5 order sebagai driver.',
      progress: Math.min(5, drvCompletedTotal),
      target: 5,
      xp: 320,
      actionLabel: 'Panel Driver',
      actionType: 'driver'
    }
  ];

  return { customerQuests, driverQuests };
}

export function getQuestSummary({ profile, orders = [], savedPlaces = [], claimedIds = [] }) {
  const { customerQuests, driverQuests } = buildUserQuests({ profile, orders, savedPlaces });
  const all = [...customerQuests, ...driverQuests];
  const claimedSet = new Set(claimedIds);
  const xp = all.reduce((sum, q) => sum + (claimedSet.has(q.id) ? q.xp : 0), 0);
  const claimableCount = all.filter((q) => q.progress >= q.target && !claimedSet.has(q.id)).length;
  const completedCount = all.filter((q) => q.progress >= q.target).length;
  const claimedCount = all.filter((q) => claimedSet.has(q.id)).length;
  const claimableXp = all.reduce(
    (sum, q) => sum + (q.progress >= q.target && !claimedSet.has(q.id) ? q.xp : 0),
    0
  );
  return {
    customerQuests,
    driverQuests,
    rankInfo: getQuestRank(xp),
    claimableCount,
    claimableXp,
    completedCount,
    claimedCount,
    totalQuests: all.length
  };
}
