import { DEFAULT_ZONES, isUnnesEmail, makeId } from '../data/unnes';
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
  await supabase.auth.signOut();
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
    if (metaAvatar && metaAvatar !== data.avatar_url) {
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

export async function fetchInitialData() {
  requireSupabase();
  const [zonesRes, ordersRes, profilesRes, annRes] = await Promise.all([
    supabase.from('zones').select('*').order('sort_order', { ascending: true }),
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(120),
    supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(120),
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(20)
  ]);

  if (zonesRes.error) console.warn('Nesstip zones warning:', zonesRes.error.message);
  if (ordersRes.error) console.warn('Nesstip orders warning:', ordersRes.error.message);
  if (profilesRes.error) console.warn('Nesstip profiles warning:', profilesRes.error.message);

  return {
    zones: zonesRes.data?.length ? zonesRes.data : DEFAULT_ZONES,
    orders: ordersRes.data || [],
    profiles: profilesRes.data || [],
    announcements: annRes.data || []
  };
}

export async function fetchLobbySnapshot() {
  if (!isSupabaseConfigured || !supabase) {
    return { drivers: [], recent_orders: [], announcements: [] };
  }
  try {
    const { data, error } = await supabase.rpc('get_lobby_snapshot');
    if (error || !data) {
      return { drivers: [], recent_orders: [], announcements: [] };
    }
    return {
      drivers: Array.isArray(data.drivers) ? data.drivers : [],
      recent_orders: Array.isArray(data.recent_orders) ? data.recent_orders : [],
      announcements: Array.isArray(data.announcements) ? data.announcements : []
    };
  } catch {
    return { drivers: [], recent_orders: [], announcements: [] };
  }
}

export async function createAnnouncement({ title, body = '', tone = 'info' }) {
  requireSupabase();
  const row = {
    id: makeId('ann'),
    title: String(title || '').trim(),
    body: String(body || '').trim(),
    tone: ['info', 'promo', 'alert'].includes(tone) ? tone : 'info',
    active: true,
    created_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('announcements').insert(row).select('*').single();
  if (error) throw error;
  return data;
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

export async function createOrder(payload) {
  requireSupabase();
  const row = {
    id: makeId('ns'),
    ...payload,
    status: 'open',
    payment_status: 'unpaid',
    payment_proof_url: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  const res = await runWithMissingColumnRetry(row, (p) =>
    supabase.from('orders').insert(p).select('*').single()
  );
  if (res.error) throw res.error;
  return res.data;
}

export async function updateOrder(orderId, patch) {
  requireSupabase();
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
  const patch = {
    driver_id: driverProfile.id,
    driver_name: driverProfile.full_name,
    driver_qris_url: driverProfile.qris_url || '',
    driver_qris_payload: driverProfile.qris_payload || '',
    driver_is_unnes_verified: Boolean(badges?.isUnnesVerified),
    driver_is_admin_recommended: Boolean(badges?.isAdminRecommended),
    status: 'accepted',
    updated_at: new Date().toISOString()
  };

  const res = await runWithMissingColumnRetry(patch, (p) =>
    supabase.from('orders').update(p).eq('id', orderId).eq('status', 'open').select('*').maybeSingle()
  );

  if (res.error) {
    const code = res.error.code || '';
    const msg = String(res.error.message || '');
    if (code === '42501' || /row-level security/i.test(msg)) {
      throw new Error('Izin ambil order ditolak database (RLS). Jalankan supabase/fix_accept_order.sql atau pastikan mode driver aktif.');
    }
    throw new Error(msg || 'Gagal mengambil order.');
  }
  if (!res.data) {
    throw new Error('Order tidak bisa diambil (mungkin sudah diambil driver lain, dibatalkan, atau RLS memblokir update).');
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

export async function fileToCompressedDataUrl(file, maxDim = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Gagal memproses gambar.'));
            resolve({ blob, dataUrl: canvas.toDataURL('image/webp', quality) });
          },
          'image/webp',
          quality
        );
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImage(bucket, file, prefix = 'img') {
  requireSupabase();
  const { blob, dataUrl } = await fileToCompressedDataUrl(file);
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
  const { blob } = await fileToCompressedDataUrl(file, 1200, 0.84);
  const path = `${userId}/ktm-${Date.now()}.webp`;
  const { error } = await supabase.storage.from('driver-ktm').upload(path, blob, {
    contentType: 'image/webp',
    upsert: true
  });
  if (error) {
    throw new Error('Bucket driver-ktm belum tersedia. Jalankan migrate_v5.sql di Supabase SQL Editor.');
  }
  return path;
}

export async function getSignedKtmUrl(path) {
  if (!path || !supabase) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
  const { data, error } = await supabase.storage.from('driver-ktm').createSignedUrl(path, 3600);
  if (error) return '';
  return data?.signedUrl || '';
}
