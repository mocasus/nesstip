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
  { id: 'nowosari', label: 'Nowosari / Sampangan', area: 'Nowosari', lat: -7.0315, lng: 110.3972 },
  { id: 'poncol', label: 'Stasiun Semarang Poncol', area: 'Stasiun', lat: -6.9737, lng: 110.4146 },
  { id: 'tawang', label: 'Stasiun Semarang Tawang', area: 'Stasiun', lat: -6.9646, lng: 110.4278 }
];

export const DEFAULT_ZONES = [
  { id: 'kampus', name: 'Kampus UNNES (Fakultas / Rektorat)', area_group: 'Inti', base_fare: 7000, jastip_fee: 6000, sort_order: 1, active: true },
  { id: 'sekaran', name: 'Sekaran / Gang Mangga / Gang Pisang', area_group: 'Sekaran', base_fare: 7000, jastip_fee: 6000, sort_order: 2, active: true },
  { id: 'banaran', name: 'Banaran / Gang Pete / Gang Waru', area_group: 'Sekaran', base_fare: 7000, jastip_fee: 6000, sort_order: 3, active: true },
  { id: 'patemon', name: 'Patemon / Gang Kedungmundu', area_group: 'Gunungpati', base_fare: 7000, jastip_fee: 7000, sort_order: 4, active: true },
  { id: 'kalisegoro', name: 'Kalisegoro / Ngijo', area_group: 'Gunungpati', base_fare: 8000, jastip_fee: 9000, sort_order: 5, active: true },
  { id: 'nowosari', name: 'Nowosari / Sukorejo / Sampangan', area_group: 'Sekitar', base_fare: 10000, jastip_fee: 11000, sort_order: 6, active: true },
  { id: 'ungaran', name: 'Gunungpati Kota / Ungaran', area_group: 'Luar', base_fare: 14000, jastip_fee: 15000, sort_order: 7, active: true },
  { id: 'tembalang', name: 'Tembalang / Banyumanik / Simpang Lima', area_group: 'Luar', base_fare: 18000, jastip_fee: 18000, sort_order: 8, active: true },
  { id: 'stasiun', name: 'Stasiun Tawang / Stasiun Poncol', area_group: 'Stasiun', base_fare: 23000, jastip_fee: 25000, sort_order: 9, active: true }
];

export const QUICK_ROUTE_TEMPLATES = [
  {
    id: 'tpl-tawang',
    label: 'Ke Stasiun Tawang',
    tag: '23k',
    service_type: 'anjem',
    pickup: null,
    useCurrentPickup: true,
    dropoff: 'Stasiun Semarang Tawang',
    zone_id: 'stasiun'
  },
  {
    id: 'tpl-poncol',
    label: 'Ke Stasiun Poncol',
    tag: '23k',
    service_type: 'anjem',
    pickup: null,
    useCurrentPickup: true,
    dropoff: 'Stasiun Semarang Poncol',
    zone_id: 'stasiun'
  },
  {
    id: 'tpl-fmipa',
    label: 'FMIPA ↔ Sekaran',
    tag: '7k',
    service_type: 'anjem',
    pickup: 'FMIPA (D6)',
    dropoff: 'Sekaran / Gg. Mangga',
    zone_id: 'sekaran'
  },
  {
    id: 'tpl-banaran',
    label: 'Rektorat ↔ Banaran',
    tag: '7k',
    service_type: 'anjem',
    pickup: 'Rektorat / Utama',
    dropoff: 'Banaran / Gg. Pete',
    zone_id: 'banaran'
  }
];

export const ANJEM_BASE_FEE = 7000;
export const JASTIP_BASE_FEE = 6000;
export const JASTIP_EXTRA_STOP_FEE = 2000;
export const CS_WA_PHONE = '083191853153';
export const MIN_CUSTOMER_CANCEL_SEC = 300;
export const MIN_CUSTOMER_CANCEL_MS = MIN_CUSTOMER_CANCEL_SEC * 1000;
export const MIN_CUSTOMER_CANCEL_LABEL = '5 menit';
export const MAX_CUSTOMER_DAILY_CANCELS = 3;
export const DAILY_CANCEL_SUSPEND_MS = 30 * 60 * 1000;
export const OPEN_ORDER_REMINDER_MS = 10 * 60 * 1000;

export function getCustomerRatingStats(orders = [], customerId) {
  if (!customerId || !Array.isArray(orders)) return { avg: 0, count: 0 };
  let sum = 0;
  let count = 0;
  for (const o of orders) {
    if (o?.customer_id !== customerId) continue;
    const r = Number(o.customer_rating);
    if (Number.isFinite(r) && r >= 1 && r <= 5) {
      sum += r;
      count += 1;
    }
  }
  return count > 0 ? { avg: sum / count, count } : { avg: 0, count: 0 };
}

export function getCustomerCancelWaitSec(order, nowMs = Date.now()) {
  if (!order?.created_at) return 0;
  if (!['open', 'accepted', 'heading', 'in_progress'].includes(order.status)) return 0;
  const createdMs = new Date(order.created_at).getTime();
  if (!createdMs || Number.isNaN(createdMs)) return 0;
  const elapsed = Math.max(0, nowMs - createdMs);
  const diff = MIN_CUSTOMER_CANCEL_MS - elapsed;
  return diff > 0 ? Math.min(MIN_CUSTOMER_CANCEL_SEC, Math.ceil(diff / 1000)) : 0;
}

export function getOrderHandshakeCode(orderId) {
  const s = String(orderId || '');
  if (!s) return '0000';
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = 1000 + (Math.abs(h) % 9000);
  return String(num);
}

export function buildCsWaUrl(message = 'Halo CS Nesstip, saya butuh bantuan terkait layanan anjem/jastip.') {
  return buildWaUrl(CS_WA_PHONE, message);
}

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
  'Mie Gacoan Banyumanik (Sukun Raya)',
  'Mie Gacoan Setiabudi (Tembalang)',
  'Kopi Kenangan Banyumanik (Jl. Prof. Sudarto)',
  'Burjo / Warmindo Sekaran',
  'Indomaret Banaran',
  'Mixue Sekaran',
  'Print Gg. Mangga',
  'Kantin FMIPA'
];

export const GACOAN_LEVELS = ['Lv 0', 'Lv 1', 'Lv 2', 'Lv 3', 'Lv 4', 'Lv 6', 'Lv 8'];

// Referensi menu & estimasi harga dine-in Mie Gacoan Semarang
// Catatan: bukan API harga live resmi — harga akhir dapat berbeda per cabang / pajak daerah
export const GACOAN_MENU_PRESETS = [
  { id: 'mie-gacoan', name: 'Mie Gacoan', category: 'Mie', est_price: 10000, hasLevel: true, defaultLevel: 'Lv 2' },
  { id: 'mie-hompimpa', name: 'Mie Hompimpa', category: 'Mie', est_price: 10000, hasLevel: true, defaultLevel: 'Lv 2' },
  { id: 'mie-suit', name: 'Mie Suit', category: 'Mie', est_price: 10000, hasLevel: false },
  { id: 'udang-keju', name: 'Udang Keju', category: 'Dimsum', est_price: 9000, hasLevel: false },
  { id: 'udang-rambutan', name: 'Udang Rambutan', category: 'Dimsum', est_price: 9000, hasLevel: false },
  { id: 'lumpia-udang', name: 'Lumpia Udang', category: 'Dimsum', est_price: 9000, hasLevel: false },
  { id: 'siomay-ayam', name: 'Siomay Ayam', category: 'Dimsum', est_price: 9000, hasLevel: false },
  { id: 'pangsit-goreng', name: 'Pangsit Goreng', category: 'Dimsum', est_price: 9500, hasLevel: false },
  { id: 'es-gobak-sodor', name: 'Es Gobak Sodor', category: 'Minuman', est_price: 9500, hasLevel: false },
  { id: 'es-petak-umpet', name: 'Es Petak Umpet', category: 'Minuman', est_price: 9500, hasLevel: false },
  { id: 'es-sluku-bathok', name: 'Es Sluku Bathok', category: 'Minuman', est_price: 7000, hasLevel: false },
  { id: 'es-teklek', name: 'Es Teklek', category: 'Minuman', est_price: 7000, hasLevel: false },
  { id: 'thai-tea', name: 'Thai Tea', category: 'Minuman', est_price: 9500, hasLevel: false },
  { id: 'green-tea', name: 'Green Tea', category: 'Minuman', est_price: 9500, hasLevel: false },
  { id: 'es-teh', name: 'Es Teh', category: 'Minuman', est_price: 5000, hasLevel: false },
  { id: 'air-mineral', name: 'Air Mineral', category: 'Minuman', est_price: 5000, hasLevel: false }
];

export const KOPI_KENANGAN_OPTIONS = [
  'Normal',
  'Less Ice',
  'Less Sugar',
  'Less Ice + Sugar',
  'Hot'
];

// Referensi menu & estimasi harga Kopi Kenangan (Ruko Banyumanik / Jl. Prof. Sudarto)
export const KOPI_KENANGAN_MENU_PRESETS = [
  { id: 'kk-mantan', name: 'Kopi Kenangan Mantan', category: 'Kopi', est_price: 22000, hasOption: true },
  { id: 'kk-americano', name: 'Americano', category: 'Kopi', est_price: 20000, hasOption: true },
  { id: 'kk-creamy-aren', name: 'Creamy Aren Latte', category: 'Kopi', est_price: 24000, hasOption: true },
  { id: 'kk-black-aren', name: 'Kopi Susu Black Aren', category: 'Kopi', est_price: 24000, hasOption: true },
  { id: 'kk-latte', name: 'Latte / Cappuccino', category: 'Kopi', est_price: 25000, hasOption: true },
  { id: 'kk-caramel', name: 'Caramel Macchiato', category: 'Kopi', est_price: 30000, hasOption: true },
  { id: 'kk-vanilla', name: 'Vanilla Latte', category: 'Kopi', est_price: 28000, hasOption: true },
  { id: 'kk-mocha', name: 'Mocha Latte', category: 'Kopi', est_price: 31000, hasOption: true },
  { id: 'kk-frappe-vanilla', name: 'Vanilla Frappe', category: 'Non-Kopi', est_price: 29000, hasOption: false },
  { id: 'kk-frappe-mantan', name: 'Mantan Frappe', category: 'Non-Kopi', est_price: 31000, hasOption: false },
  { id: 'kk-frappe-choco', name: 'Dutch Choco Frappe', category: 'Non-Kopi', est_price: 33000, hasOption: false },
  { id: 'kk-frappe-matcha', name: 'Matcha Frappe', category: 'Non-Kopi', est_price: 35000, hasOption: false },
  { id: 'kk-roti-susu', name: 'Roti Susu Manis', category: 'Pastry', est_price: 12000, hasOption: false },
  { id: 'kk-roti-keju', name: 'Roti Keju Manis', category: 'Pastry', est_price: 15000, hasOption: false },
  { id: 'kk-bagel-cheese', name: 'Triple Cheese Bagel', category: 'Pastry', est_price: 21000, hasOption: false },
  { id: 'kk-bagel-choco', name: 'Double Choco Bagel', category: 'Pastry', est_price: 21000, hasOption: false }
];

export function isGacoanPlace(placeName) {
  return /\bgacoan\b/i.test(String(placeName || ''));
}

export function isKopiKenanganPlace(placeName) {
  return /kopi\s*kenangan|\bkenangan\b/i.test(String(placeName || ''));
}

// Micro sound effects (Web Audio API, 0 kB external files)
export function playSfx(kind = 'pop') {
  try {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem('nesstip_driver_sound') === 'off') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tone = (freq, start, dur, gainVal = 0.06, type = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };
    if (kind === 'success') {
      tone(587.33, 0, 0.14, 0.06, 'triangle');
      tone(783.99, 0.09, 0.18, 0.07, 'triangle');
      tone(1046.5, 0.19, 0.24, 0.06, 'sine');
    } else if (kind === 'alert') {
      tone(440, 0, 0.14, 0.06, 'triangle');
      tone(392, 0.12, 0.18, 0.05, 'triangle');
    } else if (kind === 'tap') {
      tone(660, 0, 0.06, 0.035, 'sine');
    } else {
      tone(520, 0, 0.07, 0.045, 'triangle');
      tone(740, 0.04, 0.09, 0.035, 'sine');
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 650);
  } catch {
    // ignore autoplay restriction
  }
}

export function normalizePoItem(raw) {
  const name = String(raw?.name || '').trim().slice(0, 80);
  if (!name) return null;
  const qty = Math.max(1, Math.min(50, Math.round(Number(raw?.qty) || 1)));
  const variant = String(raw?.variant || '').trim().slice(0, 24);
  const note = String(raw?.note || '').trim().slice(0, 80);
  const est_price = Math.max(0, Math.round(Number(raw?.est_price) || 0));
  return { name, qty, variant, note, est_price };
}

export function formatPoItemsText(items) {
  return (Array.isArray(items) ? items : [])
    .map(normalizePoItem)
    .filter(Boolean)
    .map((it) => {
      const v = it.variant ? ` (${it.variant})` : '';
      const n = it.note ? ` [${it.note}]` : '';
      return `${it.qty}× ${it.name}${v}${n}`;
    })
    .join(', ');
}

export function calcPoItemsEstimate(items) {
  let totalQty = 0;
  let estSubtotal = 0;
  for (const raw of Array.isArray(items) ? items : []) {
    const it = normalizePoItem(raw);
    if (!it) continue;
    totalQty += it.qty;
    estSubtotal += it.qty * it.est_price;
  }
  return { totalQty, estSubtotal };
}

export function isPoPerItemMode(pool) {
  return Number(pool?.fee_per_person || 0) === 0 && Number(pool?.fee_per_item || 0) > 0;
}

export function buildPoShareUrl(poolId) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://nesstip.my.id';
  return `${origin}/po/${encodeURIComponent(String(poolId || '').trim())}`;
}

export function formatPoCloseTimeWib(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const time = d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    });
    const date = d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Jakarta'
    });
    return `${time} WIB (${date})`;
  } catch {
    return d.toLocaleString('id-ID');
  }
}

export function buildPoShareMessage(pool) {
  if (!pool?.id) return '';
  const url = buildPoShareUrl(pool.id);
  const feeLabel = formatPoFeeLabel(pool);
  const closeTxt = formatPoCloseTimeWib(pool.closes_at);
  return [
    `*Open PO Jastip · ${pool.place_name}*`,
    `Host: ${formatDisplayName(pool.host_name)}`,
    `Biaya: *${feeLabel}* · Slot maks. ${pool.max_slots || 5} orang`,
    closeTxt ? `Tutup: ${closeTxt}` : null,
    '',
    `Ikut nitip langsung di sini:\n${url}`
  ].filter((l) => l !== null).join('\n');
}

export function formatPoFeeLabel(pool) {
  const base = Math.max(0, Number(pool?.fee_per_person) || 0);
  const perItem = Math.max(0, Number(pool?.fee_per_item) || 0);
  if (base === 0 && perItem > 0) return `${fmtRp(perItem)}/item`;
  if (perItem > 0) return `${fmtRp(base)} (+${fmtRp(perItem)}/eks)`;
  return `Jasa ${fmtRp(base)}`;
}

export function calcPoServiceFee(pool, totalQty) {
  const base = Math.max(0, Number(pool?.fee_per_person) || 0);
  const perItem = Math.max(0, Number(pool?.fee_per_item) || 0);
  const qty = Math.max(0, Math.round(Number(totalQty) || 0));
  // Mode harga per item murni: fee_per_person = 0 & fee_per_item > 0
  // contoh: 5.000/item × 3 item = 15.000 (ditambah barang 3 × 10.000 = 45.000 total)
  if (base === 0 && perItem > 0) return qty * perItem;
  if (perItem <= 0 || qty <= 1) return base;
  return base + (qty - 1) * perItem;
}

export function parsePoItemsFromEntry(entry) {
  if (Array.isArray(entry?.items_json) && entry.items_json.length > 0) {
    const normalized = entry.items_json.map(normalizePoItem).filter(Boolean);
    if (normalized.length > 0) return normalized;
  }
  const text = String(entry?.items_text || '').trim();
  if (!text) return [];
  return text
    .split(/[\n,;]+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      let qty = 1;
      let rest = chunk;
      const prefix = rest.match(/^(\d{1,2})\s*[x×]\s*(.+)$/i);
      const suffix = !prefix ? rest.match(/^(.+?)\s*\((\d{1,2})\)\s*$/) : null;
      if (prefix) {
        qty = Math.max(1, parseInt(prefix[1], 10));
        rest = prefix[2].trim();
      } else if (suffix) {
        rest = suffix[1].trim();
        qty = Math.max(1, parseInt(suffix[2], 10));
      }
      let note = '';
      const noteMatch = rest.match(/\[([^\]]+)\]\s*$/);
      if (noteMatch) {
        note = noteMatch[1].trim();
        rest = rest.slice(0, noteMatch.index).trim();
      }
      let variant = '';
      const varMatch = rest.match(/\((Lv\s*\d+|[^)]{1,20})\)\s*$/i);
      if (varMatch) {
        variant = varMatch[1].trim();
        rest = rest.slice(0, varMatch.index).trim();
      }
      const preset = GACOAN_MENU_PRESETS.find((m) => m.name.toLowerCase() === rest.toLowerCase());
      return normalizePoItem({
        name: rest,
        qty,
        variant,
        note,
        est_price: preset?.est_price || 0
      });
    })
    .filter(Boolean);
}

export function aggregatePoShoppingList(poolOrders) {
  const map = new Map();
  let totalQty = 0;
  for (const entry of Array.isArray(poolOrders) ? poolOrders : []) {
    if (!entry || entry.status === 'cancelled') continue;
    const customer = formatDisplayName(entry.customer_name || 'Mahasiswa');
    const items = parsePoItemsFromEntry(entry);
    for (const it of items) {
      totalQty += it.qty;
      const key = `${it.name.toLowerCase()}|${(it.variant || '').toLowerCase()}|${(it.note || '').toLowerCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: it.name,
          variant: it.variant || '',
          note: it.note || '',
          est_price: it.est_price || 0,
          qty: 0,
          buyers: []
        });
      }
      const bucket = map.get(key);
      bucket.qty += it.qty;
      if (!bucket.est_price && it.est_price) bucket.est_price = it.est_price;
      const existingBuyer = bucket.buyers.find((b) => b.orderId === entry.id);
      if (existingBuyer) {
        existingBuyer.qty += it.qty;
      } else {
        bucket.buyers.push({ orderId: entry.id, name: customer.split(/\s+/)[0], qty: it.qty });
      }
    }
  }
  const items = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'id') || a.variant.localeCompare(b.variant, 'id'));
  return { items, totalQty };
}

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
  const baseStart = serviceType === 'jastip' ? JASTIP_BASE_FEE : ANJEM_BASE_FEE;
  let fare = baseStart;
  if (d > 1.5) {
    // Smooth tiered curve aligned with UNNES Sekaran -> Semarang zones:
    // <= 1.5 km: base (7k anjem / 6k jastip)
    // 1.5 - 4 km: +2.000/km (Patemon/Kalisegoro/Nowosari)
    // > 4 km: +1.500/km (Tembalang ~18k, Stasiun Poncol/Tawang ~22-25k)
    const midKm = Math.min(d, 4) - 1.5;
    const farKm = Math.max(0, d - 4);
    fare = Math.round((baseStart + midKm * 2000 + farKm * 1500) / 1000) * 1000;
  }
  return serviceType === 'jastip' ? fare + stops * JASTIP_EXTRA_STOP_FEE : fare;
}

export function estimateEtaMinutes(distanceKm, serviceType = 'anjem', extraStops = 0) {
  const d = Math.max(0, Number(distanceKm) || 0);
  const stops = Math.max(0, Math.round(Number(extraStops) || 0));
  if (d <= 0) return serviceType === 'jastip' ? 15 + stops * 5 : 8;
  // ~25 km/h average around Gunungpati/Semarang traffic + pickup/prep buffer
  const travelMins = Math.max(3, Math.round(d * 2.2));
  const prepMins = serviceType === 'jastip' ? 8 + stops * 5 : 2;
  return travelMins + prepMins;
}

const ZONE_KEYWORD_RULES = [
  { id: 'stasiun', re: /\b(stasiun|tawang|poncol|kai)\b/i },
  { id: 'tembalang', re: /\b(tembalang|banyumanik|setiabudi|sukun\s*raya|gacoan|undip|simpang\s*lima|tugu\s*muda|kota\s*lama|pandanaran|pleburan)\b/i },
  { id: 'ungaran', re: /\b(ungaran|gunungpati\s*kota|alun-?alun\s*ungaran|pudak\s*payung)\b/i },
  { id: 'nowosari', re: /\b(nowosari|sukorejo|sampangan|kalipancur|trangkil|jatibarang)\b/i },
  { id: 'kalisegoro', re: /\b(kalisegoro|ngijo|nongkosawit|mangunsari)\b/i },
  { id: 'patemon', re: /\b(patemon|kedungmundu|atas\s*kota|akhtara)\b/i },
  { id: 'banaran', re: /\b(banaran|gg\.?\s*pete|gang\s*pete|gg\.?\s*waru|gang\s*waru)\b/i },
  { id: 'sekaran', re: /\b(sekaran|gg\.?\s*mangga|gang\s*mangga|gg\.?\s*pisang|gang\s*pisang|mixue|pasar\s*sekaran|spbu\s*sekaran|taman\s*siswa|cempaka)\b/i },
  { id: 'kampus', re: /\b(unnes|rektorat|fmipa|fbs|fis|fh|ft|feb|fik|fip|fpp|kampus|auditorium|perpustakaan|ulul\s*albab)\b/i }
];

export function inferZoneIdFromText(pickupText, dropoffText, zones = DEFAULT_ZONES) {
  const list = Array.isArray(zones) && zones.length ? zones : DEFAULT_ZONES;
  const combined = `${String(pickupText || '')} ${String(dropoffText || '')}`.trim();
  if (!combined) return list[0]?.id || 'kampus';
  for (const rule of ZONE_KEYWORD_RULES) {
    if (rule.re.test(combined) && list.some((z) => z.id === rule.id)) {
      return rule.id;
    }
  }
  return list[0]?.id || 'kampus';
}

export function calculateOrderEstimate({
  serviceType = 'anjem',
  mode = 'manual',
  pickup = null,
  dropoff = null,
  pickupText = '',
  dropoffText = '',
  zones = DEFAULT_ZONES,
  zoneId = 'kampus',
  manualZoneSelected = false,
  extraStops = 0
} = {}) {
  const list = Array.isArray(zones) && zones.length ? zones : DEFAULT_ZONES;
  const distanceKm = pickup?.lat && dropoff?.lat ? calcDistanceKm(pickup, dropoff) : 0;

  // Explicit distance calculation works consistently across BOTH Maps & Ketik when coordinates exist
  if (distanceKm > 0) {
    const inferredZoneId = inferZoneIdFromText(pickup?.label || pickupText, dropoff?.label || dropoffText, list);
    // Keep Stasiun Tawang / Poncol aligned with the official zone tariff when matching station routes
    const touchesStation =
      inferredZoneId === 'stasiun' &&
      list.some((z) => z.id === 'stasiun');
    const fee = touchesStation && distanceKm >= 8 && distanceKm <= 15
      ? getZoneFee(list, 'stasiun', serviceType, extraStops)
      : estimateFeeFromDistance(serviceType, distanceKm, extraStops);
    return {
      distanceKm,
      serviceFee: fee,
      zoneId: touchesStation ? 'stasiun' : inferredZoneId,
      source: mode === 'map' ? 'map_distance' : 'text_distance'
    };
  }

  // Fallback for Ketik mode before coordinates are picked: infer zone from typed text unless user overrode it
  const resolvedZoneId = manualZoneSelected
    ? zoneId
    : inferZoneIdFromText(pickupText, dropoffText, list);

  return {
    distanceKm: 0,
    serviceFee: getZoneFee(list, resolvedZoneId, serviceType, extraStops),
    zoneId: resolvedZoneId,
    source: manualZoneSelected ? 'zone_preset' : 'zone_inferred'
  };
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

export function fmtSchedule(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export function makeId(prefix = 'ns') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatDisplayName(name) {
  const s = String(name || '').trim();
  if (!s) return 'Pengguna Nesstip';
  // Only title-case shouty ALL-CAPS names (e.g. Google identity "ANDIKA PRATAMA")
  if (s === s.toUpperCase() && /[A-Z]{2,}/.test(s)) {
    return s
      .toLowerCase()
      .replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
  }
  return s;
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

export function normalizeWaPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

const ID_MOBILE_LOCAL_RE = /^08(?:1[1-9]|2[1-3]|3[1-8]|5[1-35-9]|7[78]|8[1-9]|9[5-9])\d{6,9}$/;

function isObviousFakeWaLocal(local) {
  if (!local || !local.startsWith('08')) return true;
  const tail = local.slice(2); // 8..11 digit setelah 08
  const sub = local.slice(4); // 6..9 digit setelah kode operator

  // Semua digit setelah 08 atau setelah prefix sama (cth: 081111111111, 081200000000)
  if (/^(\d)\1+$/.test(tail) || /^(\d)\1+$/.test(sub)) return true;

  // 6+ digit berurutan sama (cth: 08129999990)
  if (/(\d)\1{5,}/.test(tail)) return true;

  // Pola 2 digit berulang penuh (cth: 081212121212, 085656565656)
  if (/^(\d{2})\1{3,}\d?$/.test(tail) || (sub.length >= 6 && /^(\d{2})\1{2,}\d?$/.test(sub))) return true;

  // Pola 3 digit berulang penuh (cth: 08123123123, 081200100100)
  if (tail.length >= 9 && /^(\d{3})\1{2,}\d{0,2}$/.test(tail)) return true;
  if (sub.length >= 6 && /^(\d{3})\1+$/.test(sub)) return true;

  // Deret naik/turun berurutan 7+ digit (cth: 081234567890, 089876543210)
  const seqAsc = '01234567890123456789';
  const seqDesc = '98765432109876543210';
  for (let i = 0; i <= tail.length - 7; i += 1) {
    const chunk = tail.slice(i, i + 7);
    if (seqAsc.includes(chunk) || seqDesc.includes(chunk)) return true;
  }

  return false;
}

export function validateWaPhone(phone) {
  const rawDigits = String(phone || '').replace(/\D/g, '');
  if (!rawDigits) {
    return {
      ok: false,
      normalized: '',
      local: '',
      error: 'Nomor WhatsApp wajib diisi.'
    };
  }
  const normalized = normalizeWaPhone(rawDigits);
  if (!normalized.startsWith('628')) {
    return {
      ok: false,
      normalized,
      local: '',
      error: 'Gunakan nomor seluler Indonesia (awalan 08 atau 628).'
    };
  }
  const local = `0${normalized.slice(2)}`;
  if (local.length < 10) {
    return {
      ok: false,
      normalized,
      local,
      error: 'Nomor terlalu pendek (minimal 10 digit, contoh: 081234567890).'
    };
  }
  if (local.length > 13) {
    return {
      ok: false,
      normalized,
      local,
      error: 'Nomor terlalu panjang (maksimal 13 digit untuk nomor Indonesia).'
    };
  }
  if (!ID_MOBILE_PREFIX_RE_CHECK(local)) {
    return {
      ok: false,
      normalized,
      local,
      error: `Kode operator "${local.slice(0, 4)}" bukan prefix seluler Indonesia yang valid.`
    };
  }
  if (isObviousFakeWaLocal(local)) {
    return {
      ok: false,
      normalized,
      local,
      error: 'Nomor terdeteksi pola acak/spam. Masukkan nomor WhatsApp asli yang aktif.'
    };
  }
  return {
    ok: true,
    normalized,
    local,
    error: ''
  };
}

function ID_MOBILE_PREFIX_RE_CHECK(local) {
  return ID_MOBILE_LOCAL_RE.test(local);
}

export function isValidWaPhone(phone) {
  return validateWaPhone(phone).ok;
}

export function formatWaLocal(phone) {
  const norm = normalizeWaPhone(phone);
  if (!norm) return '';
  if (norm.startsWith('628')) return `0${norm.slice(2)}`;
  return norm;
}

export function hasValidWaPhone(profile) {
  return isValidWaPhone(profile?.phone);
}

const SHORT_CODE_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHORT_CODE_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const SHORT_CODE_DIGIT = '23456789';
const SHORT_CODE_ALL = `${SHORT_CODE_UPPER}${SHORT_CODE_LOWER}${SHORT_CODE_DIGIT}`;

function randomIndex(max) {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/**
 * Buat kode acak bersih kombinasi huruf besar, huruf kecil, dan angka
 * (tanpa karakter membingungkan 0/O/1/l/I) untuk link unik seperti /arisan/kP7mX2qR9a.
 */
export function makeShortCode(length = 10) {
  const len = Math.max(6, Math.min(20, Math.round(Number(length) || 10)));
  const chars = [
    SHORT_CODE_UPPER[randomIndex(SHORT_CODE_UPPER.length)],
    SHORT_CODE_LOWER[randomIndex(SHORT_CODE_LOWER.length)],
    SHORT_CODE_DIGIT[randomIndex(SHORT_CODE_DIGIT.length)]
  ];
  while (chars.length < len) {
    chars.push(SHORT_CODE_ALL[randomIndex(SHORT_CODE_ALL.length)]);
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function makeArisanSlug() {
  return makeShortCode(10);
}

export function buildWaUrl(phone, message = '') {
  const intl = normalizeWaPhone(phone);
  if (!isValidWaPhone(intl)) return '';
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

export const LOCAL_PLACE_SUGGESTIONS = [
  ...UNNES_SPOTS,
  // Titik penting & landmark kampus UNNES
  { id: 'gerbang-utama', label: 'Gerbang Utama / Bundaran Tugu UNNES', area: 'Kampus UNNES', lat: -7.0488, lng: 110.3922 },
  { id: 'masjid-ulul-albab', label: 'Masjid Ulul Albab UNNES', area: 'Kampus UNNES', lat: -7.0508, lng: 110.3913 },
  { id: 'auditorium-unnes', label: 'Auditorium Prof. Wuryanto UNNES', area: 'Kampus UNNES', lat: -7.0496, lng: 110.3926 },
  { id: 'perpustakaan-unnes', label: 'Perpustakaan Pusat UNNES', area: 'Kampus UNNES', lat: -7.0502, lng: 110.3932 },
  { id: 'embung-fbs', label: 'Embung FBS UNNES', area: 'Kampus UNNES', lat: -7.0491, lng: 110.3894 },
  { id: 'kantin-fmipa', label: 'Kantin FMIPA', area: 'Kampus UNNES', lat: -7.0524, lng: 110.3905 },
  // Kuliner, warung & kafe populer Sekaran / Banaran / Patemon
  { id: 'warung-lek-drat', label: 'Warung Makan Lek Drat', area: 'Sekaran', lat: -7.0509, lng: 110.3910 },
  { id: 'warung-bu-darmo', label: 'Warung Bu Darmo', area: 'Sekaran', lat: -7.0462, lng: 110.3916 },
  { id: 'warung-bu-tun', label: 'Warung Bu Tun', area: 'Sekaran', lat: -7.0459, lng: 110.3919 },
  { id: 'warung-pak-matori', label: 'Warung Pak Matori', area: 'Banaran', lat: -7.0554, lng: 110.3985 },
  { id: 'burjo-inyong', label: 'Burjo Inyong Sekaran', area: 'Sekaran', lat: -7.0460, lng: 110.3922 },
  { id: 'burjo-murio', label: 'Burjo Murio Sekaran', area: 'Sekaran', lat: -7.0464, lng: 110.3928 },
  { id: 'bomah-resto', label: 'Bomah Resto (Jl. Taman Siswa)', area: 'Sekaran', lat: -7.0472, lng: 110.3919 },
  { id: 'doteko', label: 'DoTeko UNNES (Jl. Taman Siswa)', area: 'Sekaran', lat: -7.0469, lng: 110.3917 },
  { id: 'atas-kota-coffee', label: 'Atas Kota Coffee and Space (Patemon)', area: 'Patemon', lat: -7.0609, lng: 110.3889 },
  { id: 'akhtara-coffee', label: 'Akhtara Coffee and Eatery', area: 'Gunungpati', lat: -7.0628, lng: 110.3902 },
  { id: 'kopi-sumbing', label: 'Kedai Kopi Sumbing', area: 'Sekaran', lat: -7.0456, lng: 110.3912 },
  { id: 'tritikan-omah', label: 'Tritikan Omah', area: 'Gunungpati', lat: -7.0619, lng: 110.3879 },
  { id: 'gacoan-banyumanik', label: 'Mie Gacoan Banyumanik (Jl. Sukun Raya)', area: 'Banyumanik', lat: -7.0650, lng: 110.4154 },
  { id: 'mixue-sekaran', label: 'Mixue Sekaran', area: 'Sekaran', lat: -7.0458, lng: 110.3921 },
  // Fasilitas umum & pusat ramai Sekaran
  { id: 'pasar-sekaran', label: 'Pasar Sekaran', area: 'Sekaran', lat: -7.0449, lng: 110.3926 },
  { id: 'spbu-sekaran', label: 'SPBU Sekaran', area: 'Sekaran', lat: -7.0443, lng: 110.3931 },
  { id: 'cempaka-sari', label: 'Cempaka Sari Sekaran', area: 'Sekaran', lat: -7.0476, lng: 110.3948 },
  { id: 'indomaret-banaran', label: 'Indomaret Banaran', area: 'Banaran', lat: -7.0552, lng: 110.3982 },
  { id: 'alfamart-sekaran', label: 'Alfamart Sekaran', area: 'Sekaran', lat: -7.0452, lng: 110.3914 },
  { id: 'print-mangga', label: 'Fotokopi / Print Gg. Mangga', area: 'Sekaran', lat: -7.0455, lng: 110.3922 }
];

export function extractGmapsUrl(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  const m = s.match(/https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/(?:kgs|maps)|(?:www\.)?google\.(?:com|co\.id)\/maps|maps\.google\.(?:com|co\.id))[^\s"'<>]*/i);
  return m ? m[0].replace(/[),.;]+$/, '') : '';
}

export function isShortGmapsUrl(url) {
  return /^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/(?:kgs|maps))/i.test(String(url || '').trim());
}

function cleanGmapsLabel(raw) {
  if (!raw) return '';
  let s = String(raw);
  try {
    s = decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    s = s.replace(/\+/g, ' ');
  }
  s = s
    .replace(/\s*[-–|]\s*Google Maps.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || /^google maps$/i.test(s) || /^https?:\/\//i.test(s)) return '';
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(s)) return '';
  return s.slice(0, 120);
}

export function parseGmapsRoute(text) {
  const urlStr = extractGmapsUrl(text);
  if (!urlStr) return null;
  try {
    const u = new URL(urlStr);
    const sp = u.searchParams;
    const parseEndpoint = (val) => {
      const s = String(val || '').trim();
      if (!s) return null;
      const cm = s.match(/^(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})$/);
      if (cm) {
        const lat = Number(cm[1]);
        const lng = Number(cm[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          return { lat, lng, label: 'Titik dari link Maps', area: 'Area UNNES' };
        }
      }
      const label = cleanGmapsLabel(s);
      return label ? { lat: null, lng: null, label, area: 'Area UNNES' } : null;
    };

    const qOrigin = sp.get('origin') || sp.get('saddr') || '';
    const qDest = sp.get('destination') || sp.get('daddr') || '';
    if (qOrigin && qDest) {
      const origin = parseEndpoint(qOrigin);
      const destination = parseEndpoint(qDest);
      if (origin && destination) {
        return { isRoute: true, origin, destination, url: urlStr };
      }
    }

    const dm = u.pathname.match(/\/maps\/dir\/([^@]+?)(?:\/@|\/data=|$)/i);
    if (dm) {
      const segs = dm[1]
        .split('/')
        .map((seg) => seg.trim())
        .filter((seg) => seg && !/^data=/i.test(seg) && !/^am=/i.test(seg));
      if (segs.length >= 2) {
        const origin = parseEndpoint(cleanGmapsLabel(segs[0]) || segs[0]);
        const destination = parseEndpoint(cleanGmapsLabel(segs[1]) || segs[1]);
        if (origin && destination) {
          return { isRoute: true, origin, destination, url: urlStr };
        }
      }
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function parseGmapsCoords(text) {
  const s = String(text || '').trim();
  if (!s) return null;

  let decoded = s;
  try {
    decoded = decodeURIComponent(s);
  } catch {
    // keep raw string
  }

  // Extract optional place name from /maps/place/Nama+Tempat/
  const placeMatch = s.match(/\/maps\/place\/([^/@?#]+)/i);
  const placeLabel = placeMatch ? cleanGmapsLabel(placeMatch[1]) : '';

  // Also capture friendly prefix text if user pasted "Kos Melati https://..."
  const urlInText = extractGmapsUrl(s);
  const prefixLabel = urlInText
    ? cleanGmapsLabel(s.replace(urlInText, '').replace(/[,·|-]+\s*$/, ''))
    : '';

  // Prefer exact pin coords (!3d/!4d) before viewport center (@lat,lng)
  const patterns = [
    { re: /!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/, swap: false },
    { re: /!2d(-?\d{1,2}\.\d{3,})!1d(-?\d{1,3}\.\d{3,})/, swap: false },
    { re: /!1d(-?\d{1,3}\.\d{3,})!2d(-?\d{1,2}\.\d{3,})/, swap: true },
    { re: /[?&](?:q|ll|query|destination|daddr|saddr|center|viewpoint)=(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/i, swap: false },
    { re: /@(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/, swap: false },
    { re: /^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/, swap: false }
  ];

  for (const { re, swap } of patterns) {
    const m = decoded.match(re);
    if (m) {
      const lat = Number(swap ? m[2] : m[1]);
      const lng = Number(swap ? m[1] : m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return {
          lat,
          lng,
          label: prefixLabel || placeLabel || 'Titik dari link Maps',
          area: 'Area UNNES'
        };
      }
    }
  }
  return null;
}

export async function resolveGmapsInput(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // 1. Instant local check for route links (/dir/)
  const localRoute = parseGmapsRoute(raw);
  if (localRoute) {
    // If origin/destination lack numeric coords, still return route so caller can geocode text names!
    return { ok: true, ...localRoute, lat: localRoute.destination?.lat ?? null, lng: localRoute.destination?.lng ?? null };
  }

  // 2. Instant local check for full Google Maps URLs or raw coords
  const localCoords = parseGmapsCoords(raw);
  if (localCoords) {
    return { ok: true, isRoute: false, ...localCoords };
  }

  // 3. Short links (maps.app.goo.gl, goo.gl/maps, g.co/kgs) or /place/ without coords -> server resolver
  const url = extractGmapsUrl(raw);
  if (!url) return null;

  try {
    const res = await fetch(`/api/resolve-maps?url=${encodeURIComponent(url)}`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
    const prefixLabel = cleanGmapsLabel(raw.replace(url, '').replace(/[,·|-]+\s*$/, ''));
    return {
      ok: true,
      isRoute: Boolean(data.isRoute),
      lat: data.lat != null ? Number(data.lat) : null,
      lng: data.lng != null ? Number(data.lng) : null,
      label: prefixLabel || data.label || 'Titik dari link Maps',
      area: data.area || 'Area UNNES',
      origin: data.origin || null,
      destination: data.destination || null,
      resolvedUrl: data.resolvedUrl || url
    };
  } catch {
    return null;
  }
}

export async function searchUnnesPlaces(query) {
  const clean = String(query || '').trim();
  if (clean.length < 2) return [];

  const parsed = parseGmapsCoords(clean);
  if (parsed) return [parsed];

  const lower = clean.toLowerCase();
  const localHits = LOCAL_PLACE_SUGGESTIONS.filter(
    (p) => p.label.toLowerCase().includes(lower) || p.area.toLowerCase().includes(lower)
  ).slice(0, 4);

  const remoteHits = [];
  // Primary: Photon Komoot (fast, fuzzy, CORS-friendly around UNNES)
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&lat=-7.0505&lon=110.3924&limit=5&lang=default`;
    const res = await fetch(photonUrl, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      for (const f of data?.features || []) {
        const coords = f?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        // Keep results within reasonable Semarang/Gunungpati radius (~25 km)
        if (Math.hypot(lat - -7.0505, lng - 110.3924) > 0.25) continue;
        const props = f.properties || {};
        const name = props.name || props.street || props.district || clean;
        const sub = [props.street && props.street !== name ? props.street : '', props.district || props.city || 'Semarang']
          .filter(Boolean)
          .join(', ');
        remoteHits.push({
          id: `ph_${props.osm_id || `${lat}_${lng}`}`,
          label: name,
          subtitle: sub,
          area: props.district || 'Semarang',
          lat,
          lng
        });
      }
    }
  } catch {
    // fall through to Nominatim
  }

  // Fallback: OpenStreetMap Nominatim without overly strict suffix
  if (remoteHits.length === 0) {
    try {
      const q = /unnes|semarang|sekaran|gunungpati/i.test(clean) ? clean : `${clean} Semarang`;
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=id&q=${encodeURIComponent(q)}`;
      const res = await fetch(nomUrl, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const rows = await res.json();
        for (const r of rows || []) {
          const lat = Number(r.lat);
          const lng = Number(r.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const label = String(r.display_name || clean).split(',')[0].trim();
          const subtitle = String(r.display_name || '').split(',').slice(1, 3).join(',').trim();
          remoteHits.push({
            id: `nm_${r.place_id}`,
            label,
            subtitle,
            area: 'Semarang',
            lat,
            lng
          });
        }
      }
    } catch {
      // keep localHits only
    }
  }

  const seen = new Set();
  const merged = [];
  for (const item of [...localHits, ...remoteHits]) {
    const key = `${item.label.toLowerCase()}_${item.lat.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= 6) break;
  }
  return merged;
}

export async function geocodeUnnesPlace(query) {
  const hits = await searchUnnesPlaces(query);
  return hits[0] || null;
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

export const WA_IN_NOTES_ERROR =
  'Dilarang keras mencantumkan nomor WA/HP atau tautan WhatsApp di catatan maupun alamat. Nomor WA akan tampil otomatis setelah order diambil driver.';

export function containsWaOrPhone(text) {
  const raw = String(text || '');
  if (!raw.trim()) return false;
  if (/(?:wa\.me\/|(?:api|chat)\.whatsapp\.com|whatsapp\.com\/)/i.test(raw)) return true;
  if (/\b(?:kosong|nol)\s*delapan\b/i.test(raw)) return true;
  if (/(?:^|[^\d])8[1235789](?:[\s.\-()_]*\d){7,11}(?:[^\d]|$)/.test(raw)) return true;
  const compact = raw.replace(/[\s.\-()_/*#]+/g, '');
  if (/(?:\+?62|[0oO])8\d{7,13}/.test(compact)) return true;
  return false;
}
