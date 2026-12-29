import { isCloudinaryConfigured, uploadToCloudinary } from './cloudinary';
import {
  DEFAULT_LOADING_SETTINGS,
  normalizeLoadingSettings,
  readCachedLoadingSettings,
  writeCachedLoadingSettings
} from '../data/loadingThemes';
import { mergePatchNotes } from '../data/patchNotes';
import {
  containsWaOrPhone,
  DAILY_CANCEL_SUSPEND_MS,
  DEFAULT_ZONES,
  isUnnesEmail,
  makeArisanSlug,
  makeId,
  MAX_CUSTOMER_DAILY_CANCELS,
  MIN_CUSTOMER_CANCEL_LABEL,
  MIN_CUSTOMER_CANCEL_MS,
  WA_IN_NOTES_ERROR
} from '../data/unnes';
import { validateQrisPayload } from './qris';
import { isSupabaseConfigured, supabase } from './supabase';

const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || '').trim().toLowerCase();

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY di Vercel / .env.local.');
  }
}

/**
 * Detect missing column errors from BOTH PostgreSQL ("column X does not exist")
 * and PostgREST schema cache ("Could not find the 'X' column of 'table' in the schema cache").
 */
function extractMissingColumn(err) {
  const msg = String(err?.message || '');
  const postgrest = msg.match(/could not find the '([^']+)' column/i);
  if (postgrest) return postgrest[1];
  const pg = msg.match(/column (?:[a-z0-9_]+\.)?"?([a-z0-9_]+)"? does not exist/i);
  if (pg) return pg[1];
  return null;
}

async function runWithMissingColumnRetry(initialPayload, execFn, maxRetries = 10) {
  const payload = { ...initialPayload };
  let res = await execFn(payload);
  let tries = 0;
  while (res.error && tries < maxRetries) {
    const col = extractMissingColumn(res.error);
    if (!col || !(col in payload)) break;
    delete payload[col];
    tries += 1;
    res = await execFn(payload);
  }
  return res;
}

export async function checkGoogleAuthEnabled() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key }
    });
    if (!res.ok) return true;
    const json = await res.json();
    return Boolean(json?.external?.google);
  } catch {
    return true;
  }
}

export async function signInWithGoogle() {
  requireSupabase();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`
    }
  });
  if (error) {
    if (/provider is not enabled|unsupported provider/i.test(error.message || '')) {
      throw new Error('Login Google belum diaktifkan di Supabase Dashboard. Gunakan login Email di atas.');
    }
    throw error;
  }
}

export async function signInWithEmailOtp(email) {
  requireSupabase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Masukkan alamat email yang valid.');
  }
  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      emailRedirectTo: `${window.location.origin}/`
    }
  });
  if (error) {
    const msg = String(error.message || '');
    if (/rate limit|over_email_send_rate_limit|too many|429/i.test(msg)) {
      throw new Error(
        'Batas kirim email sementara penuh (SMTP bawaan Supabase terbatas ±2 email/jam). Langsung pakai tombol Google di atas yang tanpa batas, atau coba lagi nanti.'
      );
    }
    throw error;
  }
  return cleanEmail;
}

export async function verifyEmailOtp(email, token) {
  requireSupabase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanToken = String(token || '').replace(/\s+/g, '');
  if (!cleanEmail || cleanToken.length < 6) {
    throw new Error('Masukkan kode OTP 6 digit dari email kamu.');
  }
  const { data, error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email'
  });
  if (error) throw error;
  return data;
}

export async function signOutAccount() {
  if (!supabase) return;
  // scope: 'local' agar keluar di 1 perangkat tidak ikut me-logout semua HP/tab lain
  await supabase.auth.signOut({ scope: 'local' });
}

export async function getOrCreateProfile(user) {
  requireSupabase();
  const email = (user.email || '').trim().toLowerCase();
  const metaAvatar = user.user_metadata?.avatar_url || user.user_metadata?.picture || '';
  const metaName = user.user_metadata?.full_name || user.user_metadata?.name || '';
  const isAdmin = Boolean(ADMIN_EMAIL && email === ADMIN_EMAIL);
  const isUnnes = isUnnesEmail(email);

  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (data) {
    const patch = {};
    const hasCustomAvatar =
      typeof data.avatar_url === 'string' &&
      (data.avatar_url.includes('/avatars/') || data.avatar_url.startsWith('data:image/'));
    if (metaAvatar && !hasCustomAvatar && metaAvatar !== data.avatar_url) {
      patch.avatar_url = metaAvatar;
    }
    if (metaName && (!data.full_name || data.full_name === email.split('@')[0])) {
      patch.full_name = metaName;
    }
    if (isAdmin && data.role !== 'admin') {
      patch.role = 'admin';
      patch.driver_status = 'approved';
    } else if (isUnnes && !data.is_unnes_verified) {
      // Akun UNNES tetap otomatis dapat badge Terverifikasi UNNES,
      // tapi aktivasi driver tetap manual setelah upload QRIS valid di Profil.
      patch.is_unnes_verified = true;
    }
    if (Object.keys(patch).length > 0) {
      const res = await runWithMissingColumnRetry(patch, (p) =>
        Object.keys(p).length > 0
          ? supabase.from('profiles').update(p).eq('id', user.id).select('*').single()
          : Promise.resolve({ data, error: null })
      );
      return res.data || { ...data, ...patch };
    }
    return data;
  }

  const insertRow = {
    id: user.id,
    email,
    full_name: metaName || email.split('@')[0] || 'Mahasiswa UNNES',
    avatar_url: metaAvatar,
    role: isAdmin ? 'admin' : 'customer',
    driver_status: isAdmin ? 'approved' : 'none',
    is_unnes_verified: isUnnes,
    is_admin_recommended: false
  };
  const createdRes = await runWithMissingColumnRetry(insertRow, (p) =>
    supabase.from('profiles').upsert(p).select('*').single()
  );
  if (createdRes.error) throw createdRes.error;
  return createdRes.data;
}

export const ORDER_EXPIRE_MS = 24 * 60 * 60 * 1000;

export function isOrderExpired(order, nowMs = Date.now()) {
  if (!order || order.status !== 'open' || order.driver_id) return false;
  const ref = new Date(order.scheduled_at || order.created_at || 0).getTime();
  if (!Number.isFinite(ref) || ref <= 0) return false;
  return nowMs - ref > ORDER_EXPIRE_MS;
}

export async function expireStaleOpenOrders() {
  if (!isSupabaseConfigured || !supabase) return 0;
  try {
    const { data, error } = await supabase.rpc('expire_stale_open_orders');
    if (!error) return Number(data || 0);
  } catch {
    // fallback if migrate_v17 hasn't run yet
  }
  return 0;
}

export async function fetchDriverPublicStats() {
  if (!isSupabaseConfigured || !supabase) return {};
  try {
    const { data, error } = await supabase.rpc('get_driver_public_stats');
    if (error || !Array.isArray(data)) return {};
    const map = {};
    for (const row of data) {
      if (!row?.driver_id) continue;
      map[row.driver_id] = {
        completed_count: Number(row.completed_count || 0),
        rating_count: Number(row.rating_count || 0),
        rating_avg: Number(row.rating_avg || 5)
      };
    }
    return map;
  } catch {
    return {};
  }
}

export async function fetchDriverPublicReviews(driverId, limit = 20) {
  if (!driverId || !isSupabaseConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase.rpc('get_driver_public_reviews', {
      p_driver_id: driverId,
      p_limit: limit
    });
    if (error || !Array.isArray(data)) return [];
    return data.map((row) => ({
      id: String(row.id),
      driver_id: driverId,
      customer_name: row.customer_name || 'Mahasiswa',
      rating: Number(row.rating || 0),
      review: row.review || '',
      service_type: row.service_type || 'anjem',
      created_at: row.created_at,
      updated_at: row.created_at
    }));
  } catch {
    return [];
  }
}

export async function fetchOrderCounterpartyContact(orderId, fallbackId = null) {
  if (!isSupabaseConfigured || !supabase) return null;
  if (orderId) {
    try {
      const { data, error } = await supabase.rpc('get_order_counterparty_contact', {
        p_order_id: String(orderId)
      });
      if (!error && Array.isArray(data) && data[0]) {
        return data[0];
      }
    } catch {
      // fallback if migrate_v30 belum dijalankan
    }
  }
  if (fallbackId) {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id,full_name,phone,vehicle_info,avatar_url')
        .eq('id', fallbackId)
        .maybeSingle();
      return data || null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function fetchCustomerPublicStats(customerId) {
  if (!customerId || !isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc('get_customer_public_stats', {
      p_customer_id: customerId
    });
    if (!error && Array.isArray(data) && data[0]) {
      return {
        completed_count: Number(data[0].completed_count || 0),
        rating_count: Number(data[0].rating_count || 0),
        rating_avg: Number(data[0].rating_avg || 0)
      };
    }
  } catch {
    // fallback quietly
  }
  return null;
}

export async function fetchInitialData() {
  requireSupabase();
  // Jalankan pembersihan order kedaluwarsa di background (maks 1× per 10 mnt) agar tidak menahan loading awal
  try {
    const lastExp = Number(sessionStorage.getItem('nesstip_last_expire_ms') || 0);
    if (Date.now() - lastExp > 10 * 60 * 1000) {
      sessionStorage.setItem('nesstip_last_expire_ms', String(Date.now()));
      void expireStaleOpenOrders();
    }
  } catch {
    void expireStaleOpenOrders();
  }

  const [zonesRes, ordersRes, profilesRes, annRes, ordersCountRes, profilesCountRes, driverStats] = await Promise.all([
    supabase.from('zones').select('*').order('sort_order', { ascending: true }),
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(150),
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(20),
    supabase.from('orders').select('id', { count: 'estimated', head: true }),
    supabase.from('profiles').select('id', { count: 'estimated', head: true }),
    fetchDriverPublicStats()
  ]);

  if (zonesRes.error) console.warn('Nesstip zones warning:', zonesRes.error.message);
  if (ordersRes.error) console.warn('Nesstip orders warning:', ordersRes.error.message);
  if (profilesRes.error) console.warn('Nesstip profiles warning:', profilesRes.error.message);
  if (ordersCountRes.error) console.warn('Nesstip orders count warning:', ordersCountRes.error.message);
  if (profilesCountRes.error) console.warn('Nesstip profiles count warning:', profilesCountRes.error.message);

  const orders = ordersRes.data || [];
  const profiles = profilesRes.data || [];

  return {
    zones: zonesRes.data?.length ? zonesRes.data : DEFAULT_ZONES,
    orders,
    profiles,
    driverStats: driverStats || {},
    totalOrdersCount: typeof ordersCountRes.count === 'number' ? ordersCountRes.count : orders.length,
    totalProfilesCount: typeof profilesCountRes.count === 'number' ? profilesCountRes.count : profiles.length,
    announcements: annRes.data || []
  };
}

export const ONLINE_GRACE_MS = 15 * 60 * 1000;

export function isRecentlyOnline(timestamp, nowMs = Date.now(), graceMs = ONLINE_GRACE_MS) {
  if (!timestamp) return false;
  const ms = typeof timestamp === 'number' ? timestamp : new Date(timestamp).getTime();
  if (!Number.isFinite(ms)) return false;
  return nowMs - ms <= graceMs;
}

export async function touchPresence(profileId) {
  if (!profileId || !isSupabaseConfigured || !supabase) return;
  try {
    const res = await runWithMissingColumnRetry(
      { last_seen_at: new Date().toISOString() },
      (p) => (Object.keys(p).length ? supabase.from('profiles').update(p).eq('id', profileId) : Promise.resolve({ error: null })),
      2
    );
    if (res?.error) {
      // ignore quietly before v11 migration
    }
  } catch {
    // ignore transient error
  }
}

let _lobbyCache = null;
let _lobbyCacheAt = 0;
let _lobbyInFlight = null;

export async function fetchLobbySnapshot(force = false) {
  if (!isSupabaseConfigured || !supabase) {
    return { online_15m: 0, drivers: [], recent_orders: [], announcements: [] };
  }
  const now = Date.now();
  if (!force && _lobbyCache && now - _lobbyCacheAt < 15_000) {
    return _lobbyCache;
  }
  if (_lobbyInFlight) return _lobbyInFlight;

  _lobbyInFlight = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_lobby_snapshot');
      if (error || !data) {
        return _lobbyCache || { online_15m: 0, drivers: [], recent_orders: [], announcements: [] };
      }
      const snap = {
        online_15m: Number(data.online_15m || 0),
        drivers: Array.isArray(data.drivers) ? data.drivers : [],
        recent_orders: Array.isArray(data.recent_orders) ? data.recent_orders : [],
        announcements: Array.isArray(data.announcements) ? data.announcements : []
      };
      _lobbyCache = snap;
      _lobbyCacheAt = Date.now();
      return snap;
    } catch {
      return _lobbyCache || { online_15m: 0, drivers: [], recent_orders: [], announcements: [] };
    } finally {
      _lobbyInFlight = null;
    }
  })();

  return _lobbyInFlight;
}

export async function createAnnouncement({
  title,
  body = '',
  tone = 'info',
  event_date = null,
  location = '',
  cta_label = '',
  cta_url = ''
}) {
  requireSupabase();
  const safeTone = ['info', 'promo', 'alert', 'event'].includes(tone) ? tone : 'info';
  const row = {
    id: makeId('ann'),
    title: String(title || '').trim(),
    body: String(body || '').trim(),
    tone: safeTone,
    event_date: event_date || null,
    location: String(location || '').trim(),
    cta_label: String(cta_label || '').trim(),
    cta_url: String(cta_url || '').trim(),
    active: true,
    created_at: new Date().toISOString()
  };

  let res = await runWithMissingColumnRetry(row, (p) =>
    supabase.from('announcements').insert(p).select('*').single()
  );

  // Fallback ramah jika migrasi v9 (tone='event') belum dijalankan di DB
  if (res.error && safeTone === 'event' && /check constraint|announcements_tone_check/i.test(res.error.message || '')) {
    const metaLines = [];
    if (event_date) metaLines.push(`Jadwal: ${new Date(event_date).toLocaleString('id-ID')}`);
    if (location) metaLines.push(`Lokasi: ${location}`);
    if (cta_url) metaLines.push(`Link: ${cta_url}`);
    const fallbackRow = {
      id: row.id,
      title: `[EVENT] ${row.title}`,
      body: [...metaLines, row.body].filter(Boolean).join('\n'),
      tone: 'promo',
      active: true,
      created_at: row.created_at
    };
    res = await runWithMissingColumnRetry(fallbackRow, (p) =>
      supabase.from('announcements').insert(p).select('*').single()
    );
  }

  if (res.error) throw res.error;
  return res.data;
}

export async function toggleAnnouncement(id, active) {
  requireSupabase();
  const { data, error } = await supabase
    .from('announcements')
    .update({ active })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteAnnouncement(id) {
  requireSupabase();
  const { error } = await supabase.from('announcements').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchOrderMessages(orderId) {
  if (!orderId || !supabase) return [];
  const { data } = await supabase
    .from('order_messages')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });
  return data || [];
}

export async function fetchAllOrderMessages(limit = 500) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('order_messages')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) return [];
  return data || [];
}

export async function createOrder(payload) {
  requireSupabase();
  if (
    containsWaOrPhone(payload?.item_notes) ||
    containsWaOrPhone(payload?.pickup_detail) ||
    containsWaOrPhone(payload?.dropoff_detail)
  ) {
    throw new Error(WA_IN_NOTES_ERROR);
  }
  // Guard lapis aplikasi: batas batal harian (maks 3x/24 jam → jeda otomatis 30 menit)
  if (payload?.customer_id) {
    try {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [profRes, cancRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('cancel_cooldown_until')
          .eq('id', payload.customer_id)
          .maybeSingle(),
        supabase
          .from('orders')
          .select('id,cancelled_by,created_at')
          .eq('customer_id', payload.customer_id)
          .eq('status', 'cancelled')
          .gte('created_at', since24h)
          .limit(20)
      ]);
      const cooldownMs = profRes?.data?.cancel_cooldown_until
        ? new Date(profRes.data.cancel_cooldown_until).getTime()
        : 0;
      if (cooldownMs > Date.now()) {
        const leftMin = Math.max(1, Math.ceil((cooldownMs - Date.now()) / 60_000));
        throw new Error(`Akun sedang jeda pembatalan otomatis (${leftMin} menit lagi).`);
      }
      const cancels24h = (cancRes?.data || []).filter(
        (o) => !['driver', 'system', 'admin'].includes(String(o.cancelled_by || 'customer'))
      ).length;
      if (cancels24h >= MAX_CUSTOMER_DAILY_CANCELS) {
        const untilMs = Date.now() + DAILY_CANCEL_SUSPEND_MS;
        supabase
          .from('profiles')
          .update({ cancel_cooldown_until: new Date(untilMs).toISOString() })
          .eq('id', payload.customer_id)
          .then(() => {})
          .catch(() => {});
        throw new Error(
          `Batas batal harian tercapai (${MAX_CUSTOMER_DAILY_CANCELS}× dalam 24 jam). Tunggu 30 menit sebelum membuat order baru.`
        );
      }
    } catch (err) {
      if (/jeda pembatalan|Batas batal harian/i.test(String(err?.message || ''))) throw err;
    }
  }
  // Biarkan PostgreSQL default now() menetapkan created_at agar jam HP tidak bisa memperpendek jeda batal 5 menit
  const row = {
    id: makeId('ns'),
    ...payload,
    status: 'open',
    payment_status: 'unpaid',
    payment_proof_url: '',
    updated_at: new Date().toISOString()
  };

  const res = await runWithMissingColumnRetry(row, (p) =>
    supabase.from('orders').insert(p).select('*').single()
  );
  if (res.error) throw res.error;

  // Trigger non-blocking WA / email / Web Push notification to online drivers
  try {
    fetch('/api/notify-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order: res.data })
    })
      .then(async (notifyRes) => {
        if (!notifyRes.ok) {
          console.warn('Nesstip notify-order HTTP error:', notifyRes.status, await notifyRes.text().catch(() => ''));
          return;
        }
        const info = await notifyRes.json().catch(() => null);
        if (info?.skipped || info?.warnings?.length) {
          console.warn('Nesstip notify-order warning:', info);
        }
      })
      .catch((err) => {
        console.warn('Nesstip notify-order fetch error:', err?.message || err);
      });
  } catch {
    // ignore background notify error
  }

  return res.data;
}

export async function recordCustomerDailyCancelCooldown(customerId) {
  if (!isSupabaseConfigured || !supabase || !customerId) return { limited: false, count: 0, untilMs: 0 };
  try {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data } = await supabase
      .from('orders')
      .select('id,cancelled_by')
      .eq('customer_id', customerId)
      .eq('status', 'cancelled')
      .gte('created_at', since24h)
      .limit(20);
    const count = (data || []).filter(
      (o) => !['driver', 'system', 'admin'].includes(String(o.cancelled_by || 'customer'))
    ).length;
    if (count >= MAX_CUSTOMER_DAILY_CANCELS) {
      const untilMs = Date.now() + DAILY_CANCEL_SUSPEND_MS;
      const untilIso = new Date(untilMs).toISOString();
      try {
        localStorage.setItem(`nesstip_penalty_${customerId}`, String(untilMs));
      } catch {
        // ignore storage errors
      }
      await updateProfile(customerId, { cancel_cooldown_until: untilIso }).catch(() => {});
      return { limited: true, count, untilMs };
    }
    return { limited: false, count, untilMs: 0 };
  } catch {
    return { limited: false, count: 0, untilMs: 0 };
  }
}

export function triggerOpenOrderReminder(orderId) {
  if (!orderId || typeof fetch !== 'function') return Promise.resolve(null);
  return fetch('/api/remind-open-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId })
  })
    .then((r) => (r.ok ? r.json().catch(() => null) : null))
    .catch(() => null);
}

export async function updateOrder(orderId, patch) {
  requireSupabase();
  if (
    ('item_notes' in (patch || {}) && containsWaOrPhone(patch.item_notes)) ||
    ('pickup_detail' in (patch || {}) && containsWaOrPhone(patch.pickup_detail)) ||
    ('dropoff_detail' in (patch || {}) && containsWaOrPhone(patch.dropoff_detail))
  ) {
    throw new Error(WA_IN_NOTES_ERROR);
  }
  if (
    patch?.status === 'cancelled' &&
    (!patch.cancelled_by || patch.cancelled_by === 'customer')
  ) {
    const checkRes = await supabase
      .from('orders')
      .select('created_at')
      .eq('id', orderId)
      .maybeSingle();
    const createdMs = checkRes?.data?.created_at ? new Date(checkRes.data.created_at).getTime() : 0;
    if (createdMs && !Number.isNaN(createdMs)) {
      const elapsed = Math.max(0, Date.now() - createdMs);
      if (elapsed < MIN_CUSTOMER_CANCEL_MS) {
        const waitSec = Math.max(1, Math.ceil((MIN_CUSTOMER_CANCEL_MS - elapsed) / 1000));
        const waitMin = Math.floor(waitSec / 60);
        const remSec = waitSec % 60;
        const waitLabel = waitMin > 0 ? `${waitMin}m ${String(remSec).padStart(2, '0')}d` : `${remSec} detik`;
        throw new Error(`Pesanan baru bisa dibatalkan setelah ${MIN_CUSTOMER_CANCEL_LABEL} (tunggu ${waitLabel} lagi).`);
      }
    }
  }
  const nextPatch = { ...patch, updated_at: new Date().toISOString() };
  const res = await runWithMissingColumnRetry(nextPatch, (p) =>
    supabase.from('orders').update(p).eq('id', orderId).select('*').maybeSingle()
  );
  if (res.error) throw res.error;
  if (!res.data) {
    throw new Error('Perubahan pesanan ditolak server atau order sudah berubah. Coba muat ulang.');
  }
  return res.data;
}

export async function acceptOrder(orderId, driverProfile, badges) {
  requireSupabase();
  const qrisCheck = validateQrisPayload(driverProfile?.qris_payload);
  if (!qrisCheck.ok) {
    throw new Error(
      `QRIS Dinamis belum valid (${qrisCheck.reason}) Upload ulang screenshot QRIS yang jelas di menu Profil sebelum mengambil order.`
    );
  }
  const patch = {
    driver_id: driverProfile.id,
    driver_name: driverProfile.full_name,
    driver_qris_url: driverProfile.qris_url || '',
    driver_qris_payload: String(driverProfile.qris_payload).trim(),
    driver_is_unnes_verified: Boolean(badges?.isUnnesVerified),
    driver_is_admin_recommended: Boolean(badges?.isAdminRecommended),
    status: 'accepted',
    updated_at: new Date().toISOString()
  };

  const res = await runWithMissingColumnRetry(patch, (p) =>
    supabase
      .from('orders')
      .update(p)
      .eq('id', orderId)
      .eq('status', 'open')
      .is('driver_id', null)
      .select('*')
      .maybeSingle()
  );

  if (res.error) {
    const code = res.error.code || '';
    const msg = String(res.error.message || '');
    if (code === '42501' || /row-level security/i.test(msg)) {
      throw new Error('Izin ambil order ditolak database (RLS). Jalankan supabase/fix_accept_order.sql atau pastikan mode driver aktif.');
    }
    if (/sudah diambil|tidak tersedia|ditutup/i.test(msg)) {
      throw new Error('Yah, pesanan ini barusan sudah diambil driver lain.');
    }
    throw new Error(msg || 'Gagal mengambil order.');
  }
  if (!res.data) {
    throw new Error('Yah, pesanan ini sudah diambil driver lain atau dibatalkan. Daftar order diperbarui.');
  }
  return res.data;
}

export async function sendOrderMessage({ orderId, sender, body }) {
  requireSupabase();
  const row = {
    id: makeId('msg'),
    order_id: orderId,
    sender_id: sender.id,
    sender_name: sender.full_name,
    sender_role: sender.role === 'admin' ? 'admin' : sender.driver_status === 'approved' ? 'driver' : 'customer',
    body: body.trim().slice(0, 600),
    created_at: new Date().toISOString()
  };
  if (!row.body) return null;
  const { data, error } = await supabase.from('order_messages').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function verifyWaNumberOnline(phone, timeoutMs = 5000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch('/api/check-wa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
      signal: controller?.signal
    });
    if (!res.ok) return { ok: true, exists: null, skipped: true };
    const data = await res.json().catch(() => null);
    if (!data) return { ok: true, exists: null, skipped: true };
    return data;
  } catch {
    // Graceful fail-open saat dev lokal tanpa serverless API atau koneksi lambat
    return { ok: true, exists: null, skipped: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function saveProfilePhone(profileId, phone, timeoutMs = 10000) {
  requireSupabase();
  if (!profileId) throw new Error('Sesi belum siap. Muat ulang halaman lalu coba lagi.');
  const nowIso = new Date().toISOString();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    let query = supabase
      .from('profiles')
      .update({ phone, updated_at: nowIso })
      .eq('id', profileId)
      .select('id,phone,updated_at');
    if (controller && typeof query.abortSignal === 'function') {
      query = query.abortSignal(controller.signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Profil tidak ditemukan. Muat ulang halaman lalu coba lagi.');
    return data;
  } catch (err) {
    if (err?.name === 'AbortError' || /aborted|timeout/i.test(String(err?.message || ''))) {
      throw new Error('Koneksi ke server lambat (timeout 10 dtk). Periksa sinyal lalu tekan Simpan & lanjut lagi.');
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function updateProfile(profileId, patch) {
  requireSupabase();
  const nextPatch = { ...patch, updated_at: new Date().toISOString() };
  const res = await runWithMissingColumnRetry(nextPatch, (p) =>
    supabase.from('profiles').update(p).eq('id', profileId).select('*').single()
  );
  if (res.error) throw res.error;
  return res.data;
}

export async function updateZone(zoneId, patch) {
  requireSupabase();
  const { data, error } = await supabase.from('zones').update(patch).eq('id', zoneId).select('*').single();
  if (error) throw error;
  return data;
}

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

export async function fileToCompressedDataUrl(file, maxDim = 1080, quality = 0.8, targetMaxBytes = 240_000) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = async () => {
        const originalSize = file?.size || 0;
        const dimSteps = [maxDim, Math.min(maxDim, 900), Math.min(maxDim, 720)];
        const qualSteps = [quality, 0.68, 0.56, 0.44, 0.34];
        let bestBlob = null;
        let bestCanvas = null;

        for (const dim of dimSteps) {
          const scale = Math.min(1, dim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

          for (const q of qualSteps) {
            const blob = await canvasToBlob(canvas, 'image/webp', q);
            if (!blob) continue;
            bestBlob = blob;
            bestCanvas = canvas;
            if (blob.size <= targetMaxBytes) {
              resolve({
                blob,
                dataUrl: canvas.toDataURL('image/webp', q),
                originalSize,
                compressedSize: blob.size
              });
              return;
            }
          }
        }

        if (!bestBlob || !bestCanvas) {
          return reject(new Error('Gagal mengompres gambar.'));
        }
        resolve({
          blob: bestBlob,
          dataUrl: bestCanvas.toDataURL('image/webp', 0.34),
          originalSize,
          compressedSize: bestBlob.size
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImage(bucket, file, prefix = 'img') {
  requireSupabase();
  const isQris = bucket === 'driver-qris';
  const { blob, dataUrl } = await fileToCompressedDataUrl(
    file,
    isQris ? 1200 : 1080,
    isQris ? 0.82 : 0.78,
    isQris ? 320_000 : 220_000
  );
  // Gunakan Cloudinary bila env dikonfigurasi (hemat storage Supabase + auto-kompres f_auto,q_auto)
  if (isCloudinaryConfigured()) {
    const cloudUrl = await uploadToCloudinary(blob, `nesstip/${bucket}`);
    if (cloudUrl) return cloudUrl;
  }
  const path = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.webp`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: 'image/webp',
    upsert: true
  });
  if (error) return dataUrl;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data?.publicUrl || dataUrl;
}

export async function uploadPrivateKtm(userId, file) {
  requireSupabase();
  const { blob } = await fileToCompressedDataUrl(file, 1280, 0.82, 340_000);
  const path = `${userId}/ktm-${Date.now()}.webp`;
  const { error } = await supabase.storage.from('driver-ktm').upload(path, blob, {
    contentType: 'image/webp',
    upsert: true
  });
  if (error) {
    throw new Error('Bucket driver-ktm belum tersedia. Jalankan fix_accept_order.sql di Supabase SQL Editor.');
  }
  return path;
}

export async function uploadAvatar(userId, file) {
  requireSupabase();
  const { blob, dataUrl, originalSize, compressedSize } = await fileToCompressedDataUrl(file, 512, 0.82, 120_000);
  const path = `${userId}/avatar-${Date.now()}.webp`;
  const { error } = await supabase.storage.from('avatars').upload(path, blob, {
    contentType: 'image/webp',
    upsert: true
  });
  if (error) {
    return { url: dataUrl, originalSize, compressedSize };
  }
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return { url: data?.publicUrl || dataUrl, originalSize, compressedSize };
}

export async function fetchGoogleAvatarFromSession() {
  if (!supabase) return '';
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user?.user_metadata?.avatar_url || data?.user?.user_metadata?.picture || '';
  } catch {
    return '';
  }
}

export function isMenfessSpamText(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s.length < 5) return true;
  // Blokir sapaan/spam berulang seperti "hai hai", "halo halo", "tes tes", "p p p"
  if (/^(?:hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)(?:[\s,!?.]+(?:hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$/i.test(s)) {
    return true;
  }
  // Blokir 1 karakter diulang >= 8 kali tanpa variasi berarti
  if (/(.)\1{7,}/.test(s.replace(/\s+/g, ''))) return true;
  return false;
}

export async function fetchMenfess(includeAll = false) {
  if (!isSupabaseConfigured || !supabase) return [];
  // Publik tidak pernah menerima author_id — anonimitas 100% terjaga di sisi pengguna
  const cols = includeAll ? '*' : 'id,category,trigger_tag,body,image_url,likes_count,status,created_at';
  let q = supabase.from('menfess').select(cols).order('created_at', { ascending: false }).limit(80);
  if (!includeAll) q = q.eq('status', 'approved');
  const { data } = await q;
  return data || [];
}

export async function createMenfess({ category, trigger_tag = 'unnes!', body, image_url = '' }) {
  requireSupabase();
  const cleanBody = String(body || '').trim().slice(0, 500);
  if (cleanBody.length < 5) {
    throw new Error('Tulis pesan minimal 5 karakter.');
  }

  // Jalur utama: RPC anti-rollback agar strike & auto-suspend 3x/10 mnt benar-benar tersimpan
  try {
    const { data: rpcRes, error: rpcErr } = await supabase.rpc('submit_menfess_safe', {
      p_category: category,
      p_trigger_tag: trigger_tag,
      p_body: cleanBody,
      p_image_url: image_url || ''
    });
    if (!rpcErr && rpcRes && typeof rpcRes === 'object') {
      if (!rpcRes.ok) {
        throw new Error(rpcRes.error || 'Pesan ditolak oleh sistem anti-spam.');
      }
      if (rpcRes.row) return rpcRes.row;
    }
    if (rpcErr && !/does not exist|42883|could not find/i.test(`${rpcErr.message || ''} ${rpcErr.code || ''}`)) {
      throw rpcErr;
    }
  } catch (err) {
    if (!/does not exist|42883|could not find/i.test(String(err?.message || ''))) {
      throw err;
    }
  }

  // Fallback sementara bila migrasi v37/v38 belum dijalankan di Supabase
  if (isMenfessSpamText(cleanBody)) {
    throw new Error('Pesan terdeteksi spam/berulang (misalnya "hai hai" atau "tes tes"). Tulis pesan yang bermakna ya.');
  }
  let authorId = null;
  try {
    const { data: authData } = await supabase.auth.getUser();
    authorId = authData?.user?.id || null;
  } catch {
    authorId = null;
  }
  if (!authorId) {
    throw new Error('Silakan login terlebih dahulu untuk mengirim menfess (identitas tetap 100% anonim bagi publik).');
  }
  const row = {
    id: makeId('fess'),
    category,
    trigger_tag,
    body: cleanBody,
    image_url,
    likes_count: 0,
    status: 'pending',
    created_at: new Date().toISOString(),
    author_id: authorId
  };
  const res = await runWithMissingColumnRetry(row, (p) =>
    supabase.from('menfess').insert(p).select('id,category,trigger_tag,body,image_url,likes_count,status,created_at').single()
  );
  if (res.error) throw res.error;
  return res.data;
}

export async function likeMenfess(postId) {
  if (!supabase) return 0;
  try {
    const { data } = await supabase.rpc('increment_menfess_like', { post_id: postId });
    return Number(data) || 0;
  } catch {
    return 0;
  }
}

export async function updateMenfessStatus(postId, status) {
  requireSupabase();
  const { data, error } = await supabase.from('menfess').update({ status }).eq('id', postId).select('*').single();
  if (error) throw error;
  return data;
}

export async function deleteMenfess(postId) {
  requireSupabase();
  const { error } = await supabase.from('menfess').delete().eq('id', postId);
  if (error) throw error;
}

export async function fetchMenfessReplies(menfessIds = []) {
  if (!isSupabaseConfigured || !supabase || !menfessIds.length) return [];
  const { data } = await supabase
    .from('menfess_replies')
    .select('*')
    .in('menfess_id', menfessIds)
    .order('created_at', { ascending: true });
  return data || [];
}

export async function createMenfessReply({ menfessId, body }) {
  requireSupabase();
  const row = {
    id: makeId('frep'),
    menfess_id: menfessId,
    body: String(body || '').trim().slice(0, 350),
    created_at: new Date().toISOString()
  };
  if (row.body.length < 2) {
    throw new Error('Balasan minimal 2 karakter.');
  }
  const { data, error } = await supabase.from('menfess_replies').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function uploadMenfessImage(file) {
  requireSupabase();
  const { blob, dataUrl, originalSize, compressedSize } = await fileToCompressedDataUrl(file, 1080, 0.78, 220_000);
  if (isCloudinaryConfigured()) {
    const cloudUrl = await uploadToCloudinary(blob, 'nesstip/menfess-images');
    if (cloudUrl) return { url: cloudUrl, originalSize, compressedSize };
  }
  const path = `fess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.webp`;
  const { error } = await supabase.storage.from('menfess-images').upload(path, blob, {
    contentType: 'image/webp',
    upsert: true
  });
  if (error) {
    return { url: dataUrl, originalSize, compressedSize };
  }
  const { data } = supabase.storage.from('menfess-images').getPublicUrl(path);
  return { url: data?.publicUrl || dataUrl, originalSize, compressedSize };
}

export async function fetchWaChannelUrl() {
  const envUrl = (import.meta.env.VITE_WA_CHANNEL_URL || '').trim();
  if (!isSupabaseConfigured || !supabase) return envUrl;
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'wa_channel_url')
      .maybeSingle();
    return (data?.value || envUrl || '').trim();
  } catch {
    return envUrl;
  }
}

export async function saveWaChannelUrl(url) {
  requireSupabase();
  const clean = String(url || '').trim();
  const { data, error } = await supabase
    .from('app_settings')
    .upsert({ key: 'wa_channel_url', value: clean, updated_at: new Date().toISOString() })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function fetchBotSettings() {
  const defaults = {
    wa_channel_url: (import.meta.env.VITE_WA_CHANNEL_URL || '').trim(),
    wa_bot_number: '',
    wa_bot_autopost: 'true',
    wa_bot_status: 'offline',
    wa_bot_last_seen: ''
  };
  if (!isSupabaseConfigured || !supabase) return defaults;
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('key, value')
      .in('key', Object.keys(defaults));
    const map = { ...defaults };
    for (const row of data || []) {
      if (row?.key in map && typeof row.value === 'string') {
        map[row.key] = row.value;
      }
    }
    return map;
  } catch {
    return defaults;
  }
}

export async function saveBotSettings({ wa_channel_url, wa_bot_number, wa_bot_autopost }) {
  requireSupabase();
  const now = new Date().toISOString();
  const rows = [
    { key: 'wa_channel_url', value: String(wa_channel_url || '').trim(), updated_at: now },
    { key: 'wa_bot_number', value: String(wa_bot_number || '').replace(/[^\d+]/g, '').slice(0, 18), updated_at: now },
    { key: 'wa_bot_autopost', value: wa_bot_autopost === false || wa_bot_autopost === 'false' ? 'false' : 'true', updated_at: now }
  ];
  const { error } = await supabase.from('app_settings').upsert(rows);
  if (error) throw error;
  return rows;
}

export async function fetchLoadingSettings() {
  const cached = readCachedLoadingSettings();
  if (!isSupabaseConfigured || !supabase) return cached;
  const keys = [
    'loading_theme',
    'loading_duration_ms',
    'loading_tagline',
    'loading_status_text',
    'loading_show_route',
    'loading_show_bar',
    'loading_speed'
  ];
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('key, value')
      .in('key', keys);
    if (!data || data.length === 0) return cached || DEFAULT_LOADING_SETTINGS;
    const map = {};
    for (const row of data) {
      if (row?.key && typeof row.value === 'string') map[row.key] = row.value;
    }
    const merged = normalizeLoadingSettings({
      theme: map.loading_theme ?? cached.theme,
      duration_ms: map.loading_duration_ms ?? cached.duration_ms,
      tagline: map.loading_tagline ?? cached.tagline,
      status_text: map.loading_status_text ?? cached.status_text,
      show_route: map.loading_show_route ?? cached.show_route,
      show_bar: map.loading_show_bar ?? cached.show_bar,
      speed: map.loading_speed ?? cached.speed
    });
    return writeCachedLoadingSettings(merged);
  } catch {
    return cached;
  }
}

export async function saveLoadingSettings(settings) {
  requireSupabase();
  const clean = normalizeLoadingSettings(settings);
  const now = new Date().toISOString();
  const rows = [
    { key: 'loading_theme', value: clean.theme, updated_at: now },
    { key: 'loading_duration_ms', value: String(clean.duration_ms), updated_at: now },
    { key: 'loading_tagline', value: clean.tagline, updated_at: now },
    { key: 'loading_status_text', value: clean.status_text, updated_at: now },
    { key: 'loading_show_route', value: clean.show_route ? 'true' : 'false', updated_at: now },
    { key: 'loading_show_bar', value: clean.show_bar ? 'true' : 'false', updated_at: now },
    { key: 'loading_speed', value: clean.speed || 'normal', updated_at: now }
  ];
  const { error } = await supabase.from('app_settings').upsert(rows);
  if (error) throw error;
  return writeCachedLoadingSettings(clean);
}

export async function getSignedKtmUrl(path) {
  if (!path || !supabase) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
  const { data, error } = await supabase.storage.from('driver-ktm').createSignedUrl(path, 3600);
  if (error) return '';
  return data?.signedUrl || '';
}

export async function createOrderReport({
  orderId,
  reporter,
  reportedUserId,
  reportedName,
  reportedRole,
  reason,
  details = ''
}) {
  requireSupabase();
  const row = {
    id: makeId('rep'),
    order_id: orderId || null,
    reporter_id: reporter.id,
    reporter_name: reporter.full_name || reporter.email || 'Pengguna',
    reported_user_id: reportedUserId || null,
    reported_name: reportedName || 'Pengguna',
    reported_role: reportedRole || '',
    reason: String(reason || '').trim().slice(0, 80),
    details: String(details || '').trim().slice(0, 800),
    status: 'open',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('order_reports').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function fetchOrderReports() {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('order_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return [];
  return data || [];
}

export const PRICE_CANCEL_COOLDOWN_MS = {
  customer: 3 * 60 * 1000, // 3 menit jeda buat order baru
  driver: 5 * 60 * 1000    // 5 menit jeda ambil order baru
};

export function getCancelCooldownUntilMs(profile) {
  let untilMs = 0;
  if (profile?.cancel_cooldown_until) {
    const dbMs = new Date(profile.cancel_cooldown_until).getTime();
    if (Number.isFinite(dbMs)) untilMs = Math.max(untilMs, dbMs);
  }
  if (profile?.id) {
    try {
      const localMs = Number(localStorage.getItem(`nesstip_penalty_${profile.id}`) || 0);
      if (Number.isFinite(localMs)) untilMs = Math.max(untilMs, localMs);
    } catch {
      // ignore storage errors
    }
  }
  return untilMs;
}

export function formatCooldownMmSs(msLeft) {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export async function applyCancelPenalty(profile, roleKey) {
  const duration = PRICE_CANCEL_COOLDOWN_MS[roleKey] || PRICE_CANCEL_COOLDOWN_MS.customer;
  const untilMs = Date.now() + duration;
  const untilIso = new Date(untilMs).toISOString();
  try {
    localStorage.setItem(`nesstip_penalty_${profile.id}`, String(untilMs));
  } catch {
    // ignore storage errors
  }
  const nextCount = (Number(profile.cancel_penalty_count) || 0) + 1;
  try {
    const updated = await updateProfile(profile.id, {
      cancel_penalty_count: nextCount,
      cancel_cooldown_until: untilIso
    });
    return { updated, untilMs };
  } catch {
    return {
      updated: { ...profile, cancel_penalty_count: nextCount, cancel_cooldown_until: untilIso },
      untilMs
    };
  }
}

export async function updateOrderReport(reportId, patch) {
  requireSupabase();
  const { data, error } = await supabase
    .from('order_reports')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', reportId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export function isProfileSuspended(profile) {
  if (!profile?.suspended_until) return false;
  const ms = new Date(profile.suspended_until).getTime();
  return Number.isFinite(ms) && ms > Date.now();
}

export async function fetchFavoriteDriverIds(userId) {
  if (!userId) return [];
  let localIds = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(`nesstip_fav_drivers_${userId}`) || '[]');
    if (Array.isArray(parsed)) localIds = parsed.filter((x) => typeof x === 'string');
  } catch {
    // ignore storage errors
  }
  if (!isSupabaseConfigured || !supabase) return localIds;
  try {
    const { data, error } = await supabase
      .from('favorite_drivers')
      .select('driver_id')
      .eq('user_id', userId);
    if (error || !data) return localIds;
    const remoteIds = data.map((r) => r.driver_id).filter(Boolean);
    const merged = [...new Set([...remoteIds, ...localIds])];
    try {
      localStorage.setItem(`nesstip_fav_drivers_${userId}`, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
    return merged;
  } catch {
    return localIds;
  }
}

export async function toggleFavoriteDriver(userId, driverId, shouldAdd) {
  if (!userId || !driverId) return [];
  let current = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(`nesstip_fav_drivers_${userId}`) || '[]');
    if (Array.isArray(parsed)) current = parsed.filter((x) => typeof x === 'string');
  } catch {
    // ignore storage errors
  }
  const next = shouldAdd
    ? [...new Set([...current, driverId])]
    : current.filter((id) => id !== driverId);
  try {
    localStorage.setItem(`nesstip_fav_drivers_${userId}`, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  if (isSupabaseConfigured && supabase) {
    try {
      if (shouldAdd) {
        await supabase.from('favorite_drivers').upsert({ user_id: userId, driver_id: driverId });
      } else {
        await supabase.from('favorite_drivers').delete().eq('user_id', userId).eq('driver_id', driverId);
      }
    } catch {
      // local fallback already saved before v14 SQL
    }
  }
  return next;
}

// Saved Places (1-tap Kos / Kampus / Warung Favorit) — DB + localStorage fallback
function savedPlacesStorageKey(userId) {
  return `nesstip_saved_places_${userId}`;
}

function readLocalSavedPlaces(userId) {
  if (!userId) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(savedPlacesStorageKey(userId)) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalSavedPlaces(userId, list) {
  if (!userId) return;
  try {
    localStorage.setItem(savedPlacesStorageKey(userId), JSON.stringify((list || []).slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}

export async function fetchSavedPlaces(userId) {
  const local = readLocalSavedPlaces(userId);
  if (!userId || !isSupabaseConfigured || !supabase) return local;
  try {
    const { data, error } = await supabase
      .from('saved_places')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error || !Array.isArray(data)) return local;
    writeLocalSavedPlaces(userId, data);
    return data;
  } catch {
    return local;
  }
}

export async function savePlace(userId, { label, address, area = '', lat = null, lng = null, kind = 'other' }) {
  if (!userId) throw new Error('Masuk dulu untuk menyimpan alamat.');
  const cleanLabel = String(label || '').trim().slice(0, 40);
  const cleanAddress = String(address || '').trim().slice(0, 180);
  if (!cleanLabel || !cleanAddress) {
    throw new Error('Label dan alamat wajib diisi.');
  }
  const safeKind = ['home', 'campus', 'food', 'other'].includes(kind) ? kind : 'other';
  const row = {
    id: makeId('plc'),
    user_id: userId,
    label: cleanLabel,
    address: cleanAddress,
    area: String(area || '').trim().slice(0, 60),
    lat: Number.isFinite(Number(lat)) && Number(lat) !== 0 ? Number(lat) : null,
    lng: Number.isFinite(Number(lng)) && Number(lng) !== 0 ? Number(lng) : null,
    kind: safeKind,
    created_at: new Date().toISOString()
  };

  const current = readLocalSavedPlaces(userId);
  writeLocalSavedPlaces(userId, [row, ...current.filter((p) => p.label.toLowerCase() !== cleanLabel.toLowerCase())]);

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('saved_places')
        .insert(row)
        .select('*')
        .single();
      if (!error && data) {
        const merged = [data, ...current.filter((p) => p.id !== data.id && p.label.toLowerCase() !== cleanLabel.toLowerCase())];
        writeLocalSavedPlaces(userId, merged);
        return data;
      }
    } catch {
      // keep local fallback before v15 SQL
    }
  }
  return row;
}

export async function deleteSavedPlace(userId, placeId) {
  if (!userId || !placeId) return;
  const current = readLocalSavedPlaces(userId);
  writeLocalSavedPlaces(userId, current.filter((p) => p.id !== placeId));
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('saved_places').delete().eq('id', placeId).eq('user_id', userId);
    } catch {
      // ignore before v15 SQL
    }
  }
}

// Open PO Jastip Bareng (requires supabase/migrate_v18_receipt_and_open_po.sql)
export async function fetchOpenPos() {
  if (!isSupabaseConfigured || !supabase) return { pools: [], orders: [], counts: {}, missingTable: false };
  const { data: pools, error } = await supabase
    .from('jastip_pools')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    const missingTable = /relation .* does not exist|could not find the table|PGRST205/i.test(String(error.message || '') + ' ' + String(error.code || ''));
    return { pools: [], orders: [], counts: {}, missingTable };
  }

  const list = pools || [];
  const ids = list.map((p) => p.id);
  let counts = {};
  let poolOrders = [];

  if (ids.length > 0) {
    const [countRes, ordersRes] = await Promise.all([
      supabase.rpc('get_jastip_pool_counts', { pool_ids: ids }),
      supabase.from('jastip_pool_orders').select('*').in('pool_id', ids).order('created_at', { ascending: true })
    ]);
    if (!countRes.error && Array.isArray(countRes.data)) {
      for (const row of countRes.data) {
        counts[row.pool_id] = Number(row.filled_count || 0);
      }
    }
    if (!ordersRes.error && Array.isArray(ordersRes.data)) {
      poolOrders = ordersRes.data;
    }
  }

  return { pools: list, orders: poolOrders, counts, missingTable: false };
}

export async function createJastipPool({ host, place_name, delivery_area, note, fee_per_person, fee_per_item = 0, max_slots, closes_at }) {
  requireSupabase();
  const cleanFeePerItem = Math.max(0, Math.round(Number(fee_per_item) || 0));
  const rawFeePerPerson = Math.round(Number(fee_per_person));
  const cleanFeePerPerson =
    cleanFeePerItem > 0 && rawFeePerPerson === 0
      ? 0
      : Math.max(1000, Number.isFinite(rawFeePerPerson) && rawFeePerPerson > 0 ? rawFeePerPerson : 4000);
  const row = {
    id: makeId('po'),
    host_id: host.id,
    host_name: host.full_name || 'Jastiper UNNES',
    host_avatar: host.avatar_url || '',
    place_name: String(place_name || '').trim().slice(0, 120),
    delivery_area: String(delivery_area || 'Sekaran / Kampus UNNES').trim().slice(0, 120),
    note: String(note || '').trim().slice(0, 280),
    fee_per_person: cleanFeePerPerson,
    fee_per_item: cleanFeePerItem,
    max_slots: Math.max(1, Math.min(20, Math.round(Number(max_slots) || 5))),
    closes_at,
    status: 'open',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const res = await runWithMissingColumnRetry(row, (p) =>
    supabase.from('jastip_pools').insert(p).select('*').single()
  );
  if (res.error) throw res.error;
  return res.data;
}

export async function updateJastipPool(poolId, patch) {
  requireSupabase();
  const { data, error } = await supabase
    .from('jastip_pools')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', poolId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function joinJastipPool({ poolId, customer, items_text, items_json = [], item_count = 0, dropoff_detail, payment_method = 'qris' }) {
  requireSupabase();
  const row = {
    id: makeId('poj'),
    pool_id: poolId,
    customer_id: customer.id,
    customer_name: customer.full_name || 'Mahasiswa UNNES',
    items_text: String(items_text || '').trim().slice(0, 600),
    items_json: Array.isArray(items_json) ? items_json : [],
    item_count: Math.max(0, Math.round(Number(item_count) || 0)),
    dropoff_detail: String(dropoff_detail || '').trim().slice(0, 160),
    payment_method: payment_method === 'cod' ? 'cod' : 'qris',
    item_total: 0,
    receipt_url: '',
    status: 'joined',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const res = await runWithMissingColumnRetry(row, (p) =>
    supabase.from('jastip_pool_orders').insert(p).select('*').single()
  );
  if (res.error) throw res.error;
  return res.data;
}

export async function updateJastipPoolOrder(orderId, patch) {
  requireSupabase();
  const { data, error } = await supabase
    .from('jastip_pool_orders')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

// =========================================================================
// Fitur Arisan Resmi Admin (migrate_v23_arisan.sql)
// =========================================================================
export async function fetchArisanData() {
  if (!isSupabaseConfigured || !supabase) {
    return { groups: [], members: [], payments: [], draws: [], missingTable: false };
  }
  const [gRes, mRes, pRes, dRes] = await Promise.all([
    supabase.from('arisan_groups').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('arisan_members').select('*').order('joined_at', { ascending: true }).limit(500),
    supabase.from('arisan_payments').select('*').order('updated_at', { ascending: false }).limit(1000),
    supabase.from('arisan_draws').select('*').order('round_number', { ascending: false }).limit(200)
  ]);

  if (gRes.error) {
    const missingTable = /relation .* does not exist|could not find the table|PGRST205/i.test(
      `${gRes.error.message || ''} ${gRes.error.code || ''}`
    );
    return { groups: [], members: [], payments: [], draws: [], missingTable };
  }

  return {
    groups: gRes.data || [],
    members: mRes.data || [],
    payments: pRes.data || [],
    draws: dRes.data || [],
    missingTable: false
  };
}

export async function createArisanGroup({
  admin,
  title,
  description = '',
  amount,
  frequency = 'weekly',
  max_members = 10,
  qris_payload = '',
  qris_url = ''
}, timeoutMs = 10000) {
  requireSupabase();
  const row = {
    id: makeArisanSlug(title),
    title: String(title || '').trim().slice(0, 100),
    description: String(description || '').trim().slice(0, 280),
    amount: Math.max(1000, Math.round(Number(amount) || 50000)),
    frequency: ['weekly', 'biweekly', 'monthly'].includes(frequency) ? frequency : 'weekly',
    max_members: Math.max(2, Math.min(100, Math.round(Number(max_members) || 10))),
    current_round: 1,
    qris_payload: String(qris_payload || admin?.qris_payload || '').trim(),
    qris_url: String(qris_url || admin?.qris_url || '').trim(),
    status: 'open',
    created_by: admin?.id || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    let query = supabase.from('arisan_groups').insert(row).select('*');
    if (controller && typeof query.abortSignal === 'function') {
      query = query.abortSignal(controller.signal);
    }
    const { data, error } = await query.single();
    if (error) {
      if (/relation .* does not exist|could not find the table|PGRST205/i.test(`${error.message || ''} ${error.code || ''}`)) {
        throw new Error('Tabel Arisan belum aktif — jalankan supabase/migrate_v23_arisan.sql di Supabase.');
      }
      throw error;
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError' || /aborted|timeout/i.test(String(err?.message || ''))) {
      throw new Error('Koneksi ke server lambat (timeout 10 dtk). Periksa jaringan lalu coba buat grup lagi.');
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function updateArisanGroup(groupId, patch) {
  requireSupabase();
  const { data, error } = await supabase
    .from('arisan_groups')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', groupId)
    .select('*')
    .single();
  if (error) {
    if (/wa_group_link/i.test(String(error.message || ''))) {
      throw new Error('Kolom wa_group_link belum aktif — jalankan supabase/migrate_v24_arisan_wa_group.sql di Supabase.');
    }
    throw error;
  }
  return data;
}

export async function deleteArisanGroup(groupId) {
  requireSupabase();
  const { error } = await supabase.from('arisan_groups').delete().eq('id', groupId);
  if (error) throw error;
  return true;
}

export async function sendArisanGroupInvites({ groupId, groupLink, title = '', testOnly = false }) {
  requireSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error('Sesi login tidak ditemukan. Muat ulang halaman lalu coba lagi.');
  }
  const res = await fetch('/api/arisan-invite', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({ groupId, groupLink, title, testOnly })
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || `Gagal mengirim undangan WA (HTTP ${res.status}).`);
  }
  return json;
}

export async function joinArisanGroup({ groupId, user }) {
  requireSupabase();
  const row = {
    id: makeId('am'),
    group_id: groupId,
    user_id: user.id,
    member_name: user.full_name || 'Mahasiswa UNNES',
    member_avatar: user.avatar_url || '',
    has_won: false,
    won_round: null,
    won_at: null,
    status: 'active',
    joined_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('arisan_members').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function submitArisanPayment({ groupId, memberId, userId, roundNumber, amount, proofUrl, note = '' }) {
  requireSupabase();
  const now = new Date().toISOString();
  const row = {
    id: makeId('ap'),
    group_id: groupId,
    member_id: memberId,
    user_id: userId,
    round_number: roundNumber,
    amount: Math.max(0, Math.round(Number(amount) || 0)),
    proof_url: String(proofUrl || '').trim(),
    status: 'pending',
    note: String(note || '').trim().slice(0, 160),
    updated_at: now
  };
  const { data, error } = await supabase
    .from('arisan_payments')
    .upsert(row, { onConflict: 'group_id,member_id,round_number' })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function verifyArisanPayment(paymentId, status, adminId, note = '') {
  requireSupabase();
  const { data, error } = await supabase
    .from('arisan_payments')
    .update({
      status,
      verified_by: adminId || null,
      verified_at: new Date().toISOString(),
      note: String(note || '').trim().slice(0, 160),
      updated_at: new Date().toISOString()
    })
    .eq('id', paymentId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function adminSetArisanPayment({
  groupId,
  memberId,
  userId,
  roundNumber,
  amount,
  status,
  adminId,
  note = ''
}) {
  requireSupabase();
  const now = new Date().toISOString();
  const row = {
    id: makeId('ap'),
    group_id: groupId,
    member_id: memberId,
    user_id: userId,
    round_number: roundNumber,
    amount: Math.max(0, Math.round(Number(amount) || 0)),
    proof_url: '',
    status,
    verified_by: adminId || null,
    verified_at: status === 'paid' || status === 'rejected' ? now : null,
    note: String(note || '').trim().slice(0, 160),
    created_at: now,
    updated_at: now
  };
  const { data, error } = await supabase
    .from('arisan_payments')
    .upsert(row, { onConflict: 'group_id,member_id,round_number' })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function removeArisanMember(memberId) {
  requireSupabase();
  const { error } = await supabase.from('arisan_members').delete().eq('id', memberId);
  if (error) throw error;
  return true;
}

export async function callInactiveReminder(payload = {}) {
  requireSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) throw new Error('Sesi login tidak ditemukan. Muat ulang halaman lalu coba lagi.');
  const res = await fetch('/api/remind-inactive-users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(payload)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.ok === false) {
    throw new Error(json?.error || `Gagal memproses reminder (HTTP ${res.status}).`);
  }
  return json;
}

export async function searchAdminProfiles({ query = '', filter = 'all', limit = 80 } = {}) {
  requireSupabase();
  let req = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(filter === 'customer' ? 200 : Math.max(10, Math.min(200, Number(limit) || 80)));

  if (filter === 'suspended') {
    req = req.gt('suspended_until', new Date().toISOString());
  } else if (filter === 'opt_out') {
    req = req.eq('reminder_opt_out', true);
  } else if (filter === 'never_reminded') {
    req = req.is('reminder_email_sent_at', null).is('reminder_wa_sent_at', null);
  } else if (filter === 'driver') {
    req = req.eq('driver_status', 'approved');
  } else if (filter === 'admin') {
    req = req.eq('role', 'admin');
  }

  const cleanQ = String(query || '').trim().replace(/[%,()]/g, ' ');
  if (cleanQ) {
    req = req.or(
      `full_name.ilike.%${cleanQ}%,email.ilike.%${cleanQ}%,phone.ilike.%${cleanQ}%,vehicle_info.ilike.%${cleanQ}%`
    );
  }

  const { data, error } = await req;
  if (error) throw error;
  const rows = Array.isArray(data) ? data : [];
  if (filter === 'customer') {
    return rows.filter((p) => p.role !== 'admin' && p.driver_status !== 'approved');
  }
  if (filter === 'driver') {
    return rows.filter((p) => p.role !== 'admin');
  }
  return rows;
}

// =========================================================================
// Notifikasi In-App & Patch Notes (migrate_v32_notifications_and_patchnotes.sql)
// =========================================================================
export async function fetchNotifications(limit = 40) {
  if (!isSupabaseConfigured || !supabase) return { rows: [], missingTable: false };
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    if (String(error.message || '').includes('does not exist') || error.code === '42P01') {
      return { rows: [], missingTable: true };
    }
    return { rows: [], missingTable: false };
  }
  return { rows: Array.isArray(data) ? data : [], missingTable: false };
}

export async function fetchNotificationReadIds(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return [];
  const { data, error } = await supabase
    .from('notification_reads')
    .select('notification_id')
    .eq('user_id', userId)
    .limit(200);
  if (error || !Array.isArray(data)) return [];
  return data.map((r) => r.notification_id).filter(Boolean);
}

export async function markNotificationsRead(userId, notificationIds = []) {
  if (!isSupabaseConfigured || !supabase || !userId || !notificationIds.length) return false;
  const now = new Date().toISOString();
  const rows = notificationIds.map((nid) => ({
    user_id: userId,
    notification_id: nid,
    read_at: now
  }));
  const { error } = await supabase
    .from('notification_reads')
    .upsert(rows, { onConflict: 'user_id,notification_id' });
  return !error;
}

export async function createInAppNotification({
  user_id = null,
  category = 'info',
  title,
  body = '',
  link_tab = '',
  link_url = '',
  created_by = null
}) {
  requireSupabase();
  const row = {
    id: makeId('ntf'),
    user_id: user_id || null,
    category: ['info', 'update', 'promo', 'order', 'alert'].includes(category) ? category : 'info',
    title: String(title || '').trim().slice(0, 140),
    body: String(body || '').trim().slice(0, 500),
    link_tab: String(link_tab || '').trim().slice(0, 40),
    link_url: String(link_url || '').trim().slice(0, 300),
    created_by: created_by || null,
    created_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('notifications').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function deleteInAppNotification(id) {
  requireSupabase();
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function fetchPatchNotes(includeDrafts = false) {
  if (!isSupabaseConfigured || !supabase) {
    return { rows: mergePatchNotes([], !includeDrafts), missingTable: false };
  }
  let q = supabase.from('patch_notes').select('*').order('released_at', { ascending: false }).limit(50);
  if (!includeDrafts) q = q.eq('published', true);
  const { data, error } = await q;
  if (error) {
    if (String(error.message || '').includes('does not exist') || error.code === '42P01') {
      return { rows: mergePatchNotes([], !includeDrafts), missingTable: true };
    }
    return { rows: mergePatchNotes([], !includeDrafts), missingTable: false };
  }
  const dbRows = Array.isArray(data) ? data : [];
  return { rows: mergePatchNotes(dbRows, !includeDrafts), missingTable: false };
}

export async function savePatchNote({
  id = '',
  version,
  title,
  summary = '',
  items = [],
  published = true,
  released_at = null,
  created_by = null
}) {
  requireSupabase();
  const now = new Date().toISOString();
  const cleanItems = Array.isArray(items)
    ? items
        .map((it) => ({
          type: ['new', 'fixing', 'adjust', 'remove', 'security'].includes(it?.type) ? it.type : 'adjust',
          text: String(it?.text || '').trim().slice(0, 260)
        }))
        .filter((it) => it.text.length > 0)
    : [];
  const row = {
    id: id || makeId('pn'),
    version: String(version || '').trim().slice(0, 32),
    title: String(title || '').trim().slice(0, 120),
    summary: String(summary || '').trim().slice(0, 300),
    items: cleanItems,
    published: Boolean(published),
    released_at: released_at || now,
    updated_at: now,
    ...(id ? {} : { created_by: created_by || null, created_at: now })
  };
  const { data, error } = await supabase
    .from('patch_notes')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function fetchOwnerDonationSettings() {
  const empty = { qris_payload: '', qris_url: '', support_url: '', note: '' };
  if (!isSupabaseConfigured || !supabase) return empty;
  let result = { ...empty };
  try {
    const keys = [
      'owner_donation_qris_payload',
      'owner_donation_qris_url',
      'owner_donation_support_url',
      'owner_donation_note'
    ];
    const { data, error } = await supabase.from('app_settings').select('key, value').in('key', keys);
    if (!error && Array.isArray(data)) {
      const map = {};
      for (const r of data) {
        if (r?.key && typeof r.value === 'string') map[r.key] = r.value;
      }
      result = {
        qris_payload: map.owner_donation_qris_payload || '',
        qris_url: map.owner_donation_qris_url || '',
        support_url: map.owner_donation_support_url || '',
        note: map.owner_donation_note || ''
      };
    }
  } catch {
    // lanjut fallback RPC & profil admin
  }

  // Fallback 1: RPC aman get_owner_donation_qris() (bila v35 sudah dijalankan)
  if (!result.qris_payload && !result.qris_url) {
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_owner_donation_qris');
      const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (!rpcErr && row) {
        result.qris_payload = String(row.qris_payload || '').trim();
        result.qris_url = String(row.qris_url || '').trim();
        if (!result.note && row.note) result.note = String(row.note || '').trim();
      }
    } catch {
      // lanjut fallback query profiles
    }
  }

  // Fallback 2: langsung dari QRIS Profil Admin
  if (!result.qris_payload && !result.qris_url) {
    try {
      const { data: admins } = await supabase
        .from('profiles')
        .select('email, qris_payload, qris_url, updated_at')
        .eq('role', 'admin')
        .order('updated_at', { ascending: false })
        .limit(10);
      if (Array.isArray(admins) && admins.length > 0) {
        const preferred =
          (ADMIN_EMAIL
            ? admins.find(
                (a) =>
                  String(a.email || '').trim().toLowerCase() === ADMIN_EMAIL &&
                  (String(a.qris_payload || '').trim() || String(a.qris_url || '').trim())
              )
            : null) ||
          admins.find((a) => String(a.qris_payload || '').trim()) ||
          admins.find((a) => String(a.qris_url || '').trim());
        if (preferred) {
          result.qris_payload = String(preferred.qris_payload || '').trim();
          result.qris_url = String(preferred.qris_url || '').trim();
        }
      }
    } catch {
      // keep empty fallback
    }
  }

  // Fallback 3: cari email admin spesifik jika role belum diset 'admin'
  if (!result.qris_payload && !result.qris_url && ADMIN_EMAIL) {
    try {
      const { data: adm } = await supabase
        .from('profiles')
        .select('qris_payload, qris_url')
        .ilike('email', ADMIN_EMAIL)
        .limit(1)
        .maybeSingle();
      if (adm) {
        result.qris_payload = String(adm.qris_payload || '').trim();
        result.qris_url = String(adm.qris_url || '').trim();
      }
    } catch {
      // ignore
    }
  }

  return result;
}

export async function saveOwnerDonationSettings({ qris_payload = '', qris_url = '', support_url = '', note = '' }) {
  requireSupabase();
  const now = new Date().toISOString();
  const rows = [
    { key: 'owner_donation_qris_payload', value: String(qris_payload || '').trim(), updated_at: now },
    { key: 'owner_donation_qris_url', value: String(qris_url || '').trim(), updated_at: now },
    { key: 'owner_donation_support_url', value: String(support_url || '').trim().slice(0, 260), updated_at: now },
    { key: 'owner_donation_note', value: String(note || '').trim().slice(0, 260), updated_at: now }
  ];
  const { error } = await supabase.from('app_settings').upsert(rows);
  if (error) throw error;
  return {
    qris_payload: rows[0].value,
    qris_url: rows[1].value,
    support_url: rows[2].value,
    note: rows[3].value
  };
}

export async function deletePatchNote(id) {
  requireSupabase();
  const { error } = await supabase.from('patch_notes').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function recordArisanDraw({ groupId, roundNumber, winnerMember, potAmount, adminId, nextRound, nextStatus }) {
  requireSupabase();
  const now = new Date().toISOString();
  const drawRow = {
    id: makeId('ad'),
    group_id: groupId,
    round_number: roundNumber,
    winner_member_id: winnerMember.id,
    winner_user_id: winnerMember.user_id,
    winner_name: winnerMember.member_name,
    pot_amount: Math.max(0, Math.round(Number(potAmount) || 0)),
    drawn_by: adminId || null,
    drawn_at: now
  };
  const { data: draw, error: drawErr } = await supabase.from('arisan_draws').insert(drawRow).select('*').single();
  if (drawErr) throw drawErr;

  const { error: memErr } = await supabase
    .from('arisan_members')
    .update({ has_won: true, won_round: roundNumber, won_at: now })
    .eq('id', winnerMember.id);
  if (memErr) throw memErr;

  const { data: updatedGroup, error: grpErr } = await supabase
    .from('arisan_groups')
    .update({
      current_round: nextRound,
      status: nextStatus,
      updated_at: now
    })
    .eq('id', groupId)
    .select('*')
    .single();
  if (grpErr) throw grpErr;

  return { draw, updatedGroup };
}

export async function sendConfirmDoneWaReminder(orderId) {
  requireSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token || '';
  if (!token) throw new Error('Silakan login terlebih dahulu.');
  const res = await fetch('/api/remind-confirm-done', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ orderId })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || 'Gagal mengirim pengingat WA.');
  }
  if (json?.skipped) {
    throw new Error(json?.reason || 'Pengingat WA dilewati.');
  }
  return json;
}
