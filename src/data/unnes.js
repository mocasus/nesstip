export const DEFAULT_ZONES = [
  { id: 'kampus', name: 'Kampus UNNES (Fakultas / Rektorat)', area_group: 'Inti', base_fare: 4000, jastip_fee: 5000, sort_order: 1, active: true },
  { id: 'sekaran', name: 'Sekaran / Gang Mangga / Gang Pisang', area_group: 'Sekaran', base_fare: 5000, jastip_fee: 6000, sort_order: 2, active: true },
  { id: 'banaran', name: 'Banaran / Gang Pete / Gang Waru', area_group: 'Sekaran', base_fare: 5000, jastip_fee: 6000, sort_order: 3, active: true },
  { id: 'patemon', name: 'Patemon / Gang Kedungmundu', area_group: 'Gunungpati', base_fare: 7000, jastip_fee: 8000, sort_order: 4, active: true },
  { id: 'kalisegoro', name: 'Kalisegoro / Ngijo', area_group: 'Gunungpati', base_fare: 8000, jastip_fee: 9000, sort_order: 5, active: true },
  { id: 'nowosari', name: 'Nowosari / Sukorejo / Sampangan', area_group: 'Sekitar', base_fare: 10000, jastip_fee: 11000, sort_order: 6, active: true },
  { id: 'ungaran', name: 'Gunungpati Kota / Ungaran', area_group: 'Luar', base_fare: 14000, jastip_fee: 15000, sort_order: 7, active: true },
  { id: 'tembalang', name: 'Tembalang / Banyumanik / Simpang Lima', area_group: 'Luar', base_fare: 18000, jastip_fee: 18000, sort_order: 8, active: true }
];

export const ORDER_STATUS_META = {
  open: { label: 'Mencari Driver', short: 'Terbuka', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  accepted: { label: 'Diterima Driver', short: 'Diterima', color: 'bg-sky-50 text-sky-800 border-sky-200' },
  heading: { label: 'Menuju Lokasi', short: 'Otw Jemput', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  in_progress: { label: 'Sedang Berjalan', short: 'Berjalan', color: 'bg-teal-50 text-teal-800 border-teal-200' },
  completed: { label: 'Selesai', short: 'Selesai', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', short: 'Batal', color: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const PAYMENT_STATUS_META = {
  unpaid: { label: 'Belum Dibayar', color: 'bg-stone-100 text-stone-700 border-stone-200' },
  pending_verification: { label: 'Menunggu Konfirmasi', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  paid: { label: 'Lunas', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Bukti Ditolak', color: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const POPULAR_JASTIP_SPOTS = [
  'Kantin FMIPA / FBS / FIS',
  'Warmindo / Burjo Sekaran',
  'Indomaret / Alfamart Banaran',
  'Mie Gacoan / Mixue Sekaran',
  'Fotokopi & Print Gang Mangga',
  'Pasar / Apotek Gunungpati'
];

export function fmtRp(value) {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(Number(value) || 0)));
}

export function fmtTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(/\./g, ':');
}

export function fmtDateRelative(ts) {
  if (!ts) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function estimateFee({ serviceType, pickupZoneId, dropoffZoneId, zones = DEFAULT_ZONES }) {
  const pickup = zones.find((z) => z.id === pickupZoneId || z.name === pickupZoneId) || zones[0];
  const dropoff = zones.find((z) => z.id === dropoffZoneId || z.name === dropoffZoneId) || zones[1] || zones[0];
  if (serviceType === 'jastip') {
    return Math.max(pickup?.jastip_fee || 5000, dropoff?.jastip_fee || 5000);
  }
  const maxBase = Math.max(pickup?.base_fare || 4000, dropoff?.base_fare || 4000);
  const sameZone = pickup?.id === dropoff?.id;
  return sameZone ? Math.max(4000, maxBase - 1000) : maxBase;
}

export function makeId(prefix = 'ns') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
