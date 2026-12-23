export const UNNES_CENTER = { lat: -7.0505, lng: 110.3924 };

export const UNNES_SPOTS = [
  { id: 'rektorat', label: 'Rektorat / Utama', area: 'Kampus UNNES', lat: -7.0505, lng: 110.3924 },
  { id: 'fmipa', label: 'FMIPA (D6)', area: 'Kampus UNNES', lat: -7.0522, lng: 110.3901 },
  { id: 'fbs', label: 'FBS (B)', area: 'Kampus UNNES', lat: -7.0493, lng: 110.3903 },
  { id: 'fis', label: 'FIS / FH', area: 'Kampus UNNES', lat: -7.0497, lng: 110.3941 },
  { id: 'ft', label: 'FT (Teknik)', area: 'Kampus UNNES', lat: -7.0531, lng: 110.3947 },
  { id: 'fe', label: 'FEB / Ekonomi', area: 'Kampus UNNES', lat: -7.0518, lng: 110.3963 },
  { id: 'fik', label: 'FIK / Lap. Pancasila', area: 'Kampus UNNES', lat: -7.0481, lng: 110.3960 },
  { id: 'sekaran', label: 'Sekaran / Gg. Mangga', area: 'Sekaran', lat: -7.0454, lng: 110.3919 },
  { id: 'banaran', label: 'Banaran / Gg. Pete', area: 'Banaran', lat: -7.0558, lng: 110.3991 },
  { id: 'patemon', label: 'Patemon', area: 'Patemon', lat: -7.0616, lng: 110.3886 },
  { id: 'kalisegoro', label: 'Kalisegoro', area: 'Kalisegoro', lat: -7.0419, lng: 110.3845 },
  { id: 'nowosari', label: 'Nowosari / Sampangan', area: 'Nowosari', lat: -7.0315, lng: 110.3972 }
];

export const DEFAULT_ZONES = [
  { id: 'kampus', name: 'Kampus UNNES (Fakultas / Rektorat)', area_group: 'Inti', base_fare: 7000, jastip_fee: 6000, sort_order: 1, active: true },
  { id: 'sekaran', name: 'Sekaran / Gang Mangga / Gang Pisang', area_group: 'Sekaran', base_fare: 7000, jastip_fee: 6000, sort_order: 2, active: true },
  { id: 'banaran', name: 'Banaran / Gang Pete / Gang Waru', area_group: 'Sekaran', base_fare: 7000, jastip_fee: 6000, sort_order: 3, active: true },
  { id: 'patemon', name: 'Patemon / Gang Kedungmundu', area_group: 'Gunungpati', base_fare: 7000, jastip_fee: 7000, sort_order: 4, active: true },
  { id: 'kalisegoro', name: 'Kalisegoro / Ngijo', area_group: 'Gunungpati', base_fare: 8000, jastip_fee: 9000, sort_order: 5, active: true },
  { id: 'nowosari', name: 'Nowosari / Sukorejo / Sampangan', area_group: 'Sekitar', base_fare: 10000, jastip_fee: 11000, sort_order: 6, active: true },
  { id: 'ungaran', name: 'Gunungpati Kota / Ungaran', area_group: 'Luar', base_fare: 14000, jastip_fee: 15000, sort_order: 7, active: true },
  { id: 'tembalang', name: 'Tembalang / Banyumanik / Simpang Lima', area_group: 'Luar', base_fare: 18000, jastip_fee: 18000, sort_order: 8, active: true }
];

export const ANJEM_BASE_FEE = 7000;
export const JASTIP_BASE_FEE = 6000;
export const JASTIP_EXTRA_STOP_FEE = 2000;

export const ORDER_STATUS_META = {
  open: { label: 'Mencari driver', short: 'Terbuka', color: 'bg-amber-50 text-amber-900 border-amber-300' },
  accepted: { label: 'Diterima driver', short: 'Diterima', color: 'bg-sky-50 text-sky-900 border-sky-200' },
  heading: { label: 'Menuju lokasi', short: 'Otw', color: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  in_progress: { label: 'Sedang berjalan', short: 'Berjalan', color: 'bg-blue-50 text-[#0a3566] border-blue-200' },
  completed: { label: 'Selesai', short: 'Selesai', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', short: 'Batal', color: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const PAYMENT_STATUS_META = {
  unpaid: { label: 'Belum bayar', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  pending_verification: { label: 'Cek bukti', color: 'bg-amber-50 text-amber-900 border-amber-300' },
  paid: { label: 'Lunas', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Ditolak', color: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const POPULAR_JASTIP_SPOTS = [
  'Mie Gacoan Sekaran',
  'Burjo / Warmindo Sekaran',
  'Indomaret Banaran',
  'Mixue Sekaran',
  'Print Gg. Mangga',
  'Kantin FMIPA'
];

export function calcDistanceKm(a, b) {
  const aLat = Number(a?.lat);
  const aLng = Number(a?.lng);
  const bLat = Number(b?.lat);
  const bLng = Number(b?.lng);
  if (!Number.isFinite(aLat) || !Number.isFinite(aLng) || !Number.isFinite(bLat) || !Number.isFinite(bLng)) {
    return 0;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinLng * sinLng;
  const straight = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  if (straight < 0.02) return 0;
  // Road factor ~1.28x for Sekaran/Gunungpati hills
  return Math.max(0.2, +(straight * 1.28).toFixed(1));
}

export function estimateFeeFromDistance(serviceType, distanceKm, extraStops = 0) {
  const d = Math.max(0, Number(distanceKm) || 0);
  const stops = Math.max(0, Math.round(Number(extraStops) || 0));
  if (serviceType === 'jastip') {
    const base = d <= 1.5 ? JASTIP_BASE_FEE : Math.round((JASTIP_BASE_FEE + (d - 1.5) * 2000) / 1000) * 1000;
    return base + stops * JASTIP_EXTRA_STOP_FEE;
  }
  if (d <= 1.5) return ANJEM_BASE_FEE;
  return Math.round((ANJEM_BASE_FEE + (d - 1.5) * 2000) / 1000) * 1000;
}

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

export function makeId(prefix = 'ns') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const UNNES_EMAIL_RE = /@([a-z0-9-]+\.)*unnes\.ac\.id$/i;

export function isUnnesEmail(email) {
  return UNNES_EMAIL_RE.test(String(email || '').trim().toLowerCase());
}

export function getDriverBadges(profile) {
  if (!profile) return { isUnnesVerified: false, isAdminRecommended: false };
  return {
    isUnnesVerified: Boolean(profile.is_unnes_verified) || isUnnesEmail(profile.email),
    isAdminRecommended: Boolean(profile.is_admin_recommended)
  };
}

export function buildWaUrl(phone, message = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  let intl = digits;
  if (digits.startsWith('0')) intl = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) intl = `62${digits}`;
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${intl}${text}`;
}

export function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 880]; // E5 -> A5 gentle two-tone ding
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // ignore audio restriction errors before user gesture
  }
}

export async function geocodeUnnesPlace(query) {
  const clean = String(query || '').trim();
  if (clean.length < 3) return null;
  const q = /unnes|semarang|sekaran|gunungpati/i.test(clean)
    ? clean
    : `${clean}, Sekaran, Gunungpati, Semarang`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&viewbox=110.34,-7.01,110.46,-7.10&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || !rows.length) return null;
  const lat = Number(rows[0].lat);
  const lng = Number(rows[0].lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    label: clean,
    area: 'Area UNNES'
  };
}

export function getZoneFee(zones, zoneId, serviceType, extraStops = 0) {
  const list = Array.isArray(zones) && zones.length ? zones : DEFAULT_ZONES;
  const found = list.find((z) => z.id === zoneId) || list[0];
  const stops = Math.max(0, Math.round(Number(extraStops) || 0));
  if (serviceType === 'jastip') {
    return (Number(found?.jastip_fee) || JASTIP_BASE_FEE) + stops * JASTIP_EXTRA_STOP_FEE;
  }
  return Number(found?.base_fare) || ANJEM_BASE_FEE;
}
