import { DEFAULT_ZONES, makeId } from '../data/unnes';
import { isSupabaseConfigured, supabase } from './supabase';

const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || '').trim().toLowerCase();

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY di Vercel / .env.local.');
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
  if (error) throw error;
}

export async function signOutAccount() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getOrCreateProfile(user) {
  requireSupabase();
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (data) {
    if (ADMIN_EMAIL && data.email?.toLowerCase() === ADMIN_EMAIL && data.role !== 'admin') {
      const { data: promoted } = await supabase
        .from('profiles')
        .update({ role: 'admin', driver_status: 'approved' })
        .eq('id', user.id)
        .select('*')
        .single();
      return promoted || data;
    }
    return data;
  }

  const email = user.email || '';
  const isAdmin = ADMIN_EMAIL && email.toLowerCase() === ADMIN_EMAIL;
  const insertRow = {
    id: user.id,
    email,
    full_name: user.user_metadata?.full_name || user.user_metadata?.name || email.split('@')[0] || 'Mahasiswa UNNES',
    avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
    role: isAdmin ? 'admin' : 'customer',
    driver_status: isAdmin ? 'approved' : 'none'
  };
  const { data: created, error } = await supabase.from('profiles').upsert(insertRow).select('*').single();
  if (error) throw error;
  return created;
}

export async function fetchInitialData() {
  requireSupabase();
  const [zonesRes, ordersRes, profilesRes] = await Promise.all([
    supabase.from('zones').select('*').order('sort_order', { ascending: true }),
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(120),
    supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(120)
  ]);

  return {
    zones: zonesRes.data?.length ? zonesRes.data : DEFAULT_ZONES,
    orders: ordersRes.data || [],
    profiles: profilesRes.data || []
  };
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

  let res = await supabase.from('orders').insert(row).select('*').single();
  // Safe fallback if v2 map/qris columns haven't been migrated yet
  if (res.error && /column .* does not exist/i.test(res.error.message || '')) {
    const legacyRow = { ...row };
    delete legacyRow.driver_qris_payload;
    delete legacyRow.pickup_lat;
    delete legacyRow.pickup_lng;
    delete legacyRow.dropoff_lat;
    delete legacyRow.dropoff_lng;
    delete legacyRow.distance_km;
    res = await supabase.from('orders').insert(legacyRow).select('*').single();
  }
  if (res.error) throw res.error;
  return res.data;
}

export async function updateOrder(orderId, patch) {
  requireSupabase();
  const nextPatch = { ...patch, updated_at: new Date().toISOString() };
  let res = await supabase.from('orders').update(nextPatch).eq('id', orderId).select('*').single();
  if (res.error && /column .* does not exist/i.test(res.error.message || '')) {
    const legacyPatch = { ...nextPatch };
    delete legacyPatch.driver_qris_payload;
    res = await supabase.from('orders').update(legacyPatch).eq('id', orderId).select('*').single();
  }
  if (res.error) throw res.error;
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
  let res = await supabase.from('profiles').update(nextPatch).eq('id', profileId).select('*').single();
  if (res.error && /column .* does not exist/i.test(res.error.message || '')) {
    const legacyPatch = { ...nextPatch };
    delete legacyPatch.qris_payload;
    res = await supabase.from('profiles').update(legacyPatch).eq('id', profileId).select('*').single();
  }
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
