import { DEFAULT_ZONES, makeId } from '../data/unnes';
import { isSupabaseConfigured, supabase } from './supabase';

const DEMO_STORE_KEY = 'nesstip.demo.v1';

const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || '').trim().toLowerCase();

function createSeedDemo() {
  const now = new Date().toISOString();
  const demoCustomer = {
    id: 'demo-customer',
    email: 'nisa@students.unnes.ac.id',
    full_name: 'Nisa Azzahra',
    avatar_url: '',
    phone: '081234567890',
    role: 'customer',
    driver_status: 'none',
    vehicle_info: '',
    bio: 'Mahasiswi FBS UNNES',
    qris_url: '',
    is_online: true,
    rating_avg: 5.0,
    rating_count: 4
  };
  const demoDriver = {
    id: 'demo-driver',
    email: 'raka@students.unnes.ac.id',
    full_name: 'Raka Pratama',
    avatar_url: '',
    phone: '082198765432',
    role: 'driver',
    driver_status: 'approved',
    vehicle_info: 'Honda Beat Hitam · H 4821 AB',
    bio: 'Siap anjem & jastip Sekaran–Kampus tiap sore',
    qris_url: '',
    is_online: true,
    rating_avg: 4.9,
    rating_count: 27
  };
  const demoPending = {
    id: 'demo-pending',
    email: 'dimas@students.unnes.ac.id',
    full_name: 'Dimas Saputra',
    avatar_url: '',
    phone: '085712341234',
    role: 'customer',
    driver_status: 'pending',
    vehicle_info: 'Vario 125 Putih · H 3319 KL',
    bio: 'Anak kos Banaran, aktif jam 07.00–21.00',
    qris_url: '',
    is_online: true,
    rating_avg: 5.0,
    rating_count: 0
  };
  const demoAdmin = {
    id: 'demo-admin',
    email: 'admin@nesstip.id',
    full_name: 'Owner Nesstip',
    avatar_url: '',
    phone: '081122334455',
    role: 'admin',
    driver_status: 'approved',
    vehicle_info: 'Admin Kampus UNNES',
    bio: 'Pengelola Nesstip',
    qris_url: '',
    is_online: true,
    rating_avg: 5.0,
    rating_count: 10
  };

  return {
    profiles: [demoCustomer, demoDriver, demoPending, demoAdmin],
    zones: [...DEFAULT_ZONES],
    orders: [
      {
        id: 'ns_demo_1',
        customer_id: 'demo-customer',
        customer_name: 'Nisa Azzahra',
        customer_avatar: '',
        driver_id: 'demo-driver',
        driver_name: 'Raka Pratama',
        driver_qris_url: '',
        service_type: 'jastip',
        pickup_zone: 'Sekaran / Gang Mangga / Gang Pisang',
        pickup_detail: 'Mie Gacoan Sekaran',
        dropoff_zone: 'Banaran / Gang Pete / Gang Waru',
        dropoff_detail: 'Kos Melati Gang Pete No. 12',
        item_notes: 'Mie Gacoan Lv 2 (1), Udang Keju (1), Es Teklek (1)',
        service_fee: 6000,
        item_budget: 28000,
        total_price: 34000,
        payment_method: 'qris',
        payment_status: 'unpaid',
        payment_proof_url: '',
        status: 'accepted',
        rating: null,
        review: '',
        created_at: new Date(Date.now() - 18 * 60000).toISOString(),
        updated_at: now
      },
      {
        id: 'ns_demo_2',
        customer_id: 'demo-customer',
        customer_name: 'Nisa Azzahra',
        customer_avatar: '',
        driver_id: null,
        driver_name: '',
        driver_qris_url: '',
        service_type: 'anjem',
        pickup_zone: 'Kampus UNNES (Fakultas / Rektorat)',
        pickup_detail: 'Gedung D6 FMIPA',
        dropoff_zone: 'Patemon / Gang Kedungmundu',
        dropoff_detail: 'Indomaret Patemon',
        item_notes: 'Minta helm bawa 1 ya kak, buru-buru jam kuliah',
        service_fee: 7000,
        item_budget: 0,
        total_price: 7000,
        payment_method: 'qris',
        payment_status: 'unpaid',
        payment_proof_url: '',
        status: 'open',
        rating: null,
        review: '',
        created_at: new Date(Date.now() - 6 * 60000).toISOString(),
        updated_at: now
      }
    ],
    messages: [
      {
        id: 'msg_demo_1',
        order_id: 'ns_demo_1',
        sender_id: 'demo-driver',
        sender_name: 'Raka Pratama',
        sender_role: 'driver',
        body: 'Siap kak Nisa, saya sudah antre di Gacoan Sekaran ya. Estimasi 10 menit.',
        created_at: new Date(Date.now() - 14 * 60000).toISOString()
      },
      {
        id: 'msg_demo_2',
        order_id: 'ns_demo_1',
        sender_id: 'demo-customer',
        sender_name: 'Nisa Azzahra',
        sender_role: 'customer',
        body: 'Siap kak, nanti aku transfer QRIS & upload buktinya di sini ya!',
        created_at: new Date(Date.now() - 11 * 60000).toISOString()
      }
    ]
  };
}

export function loadDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const seed = createSeedDemo();
  saveDemoState(seed);
  return seed;
}

export function saveDemoState(state) {
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export async function signInWithGoogle() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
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
  if (!supabase || !user) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (data) {
    // Auto-elevate matching VITE_ADMIN_EMAIL if configured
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
  if (!isSupabaseConfigured) {
    return loadDemoState();
  }
  const [zonesRes, ordersRes, profilesRes] = await Promise.all([
    supabase.from('zones').select('*').order('sort_order', { ascending: true }),
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100)
  ]);

  return {
    zones: zonesRes.data?.length ? zonesRes.data : DEFAULT_ZONES,
    orders: ordersRes.data || [],
    profiles: profilesRes.data || []
  };
}

export async function fetchOrderMessages(orderId) {
  if (!orderId) return [];
  if (!isSupabaseConfigured) {
    const demo = loadDemoState();
    return demo.messages.filter((m) => m.order_id === orderId);
  }
  const { data } = await supabase
    .from('order_messages')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });
  return data || [];
}

export async function createOrder(payload) {
  const row = {
    id: makeId('ns'),
    ...payload,
    status: 'open',
    payment_status: 'unpaid',
    payment_proof_url: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  if (!isSupabaseConfigured) {
    const demo = loadDemoState();
    demo.orders.unshift(row);
    saveDemoState(demo);
    return row;
  }
  const { data, error } = await supabase.from('orders').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateOrder(orderId, patch) {
  const nextPatch = { ...patch, updated_at: new Date().toISOString() };
  if (!isSupabaseConfigured) {
    const demo = loadDemoState();
    let updated = null;
    demo.orders = demo.orders.map((o) => {
      if (o.id !== orderId) return o;
      updated = { ...o, ...nextPatch };
      return updated;
    });
    saveDemoState(demo);
    return updated;
  }
  const { data, error } = await supabase.from('orders').update(nextPatch).eq('id', orderId).select('*').single();
  if (error) throw error;
  return data;
}

export async function sendOrderMessage({ orderId, sender, body }) {
  const row = {
    id: makeId('msg'),
    order_id: orderId,
    sender_id: sender.id,
    sender_name: sender.full_name,
    sender_role: sender.role === 'driver' || sender.driver_status === 'approved' ? 'driver' : sender.role === 'admin' ? 'admin' : 'customer',
    body: body.trim().slice(0, 600),
    created_at: new Date().toISOString()
  };
  if (!row.body) return null;

  if (!isSupabaseConfigured) {
    const demo = loadDemoState();
    demo.messages.push(row);
    saveDemoState(demo);
    return row;
  }
  const { data, error } = await supabase.from('order_messages').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateProfile(profileId, patch) {
  const nextPatch = { ...patch, updated_at: new Date().toISOString() };
  if (!isSupabaseConfigured) {
    const demo = loadDemoState();
    let updated = null;
    demo.profiles = demo.profiles.map((p) => {
      if (p.id !== profileId) return p;
      updated = { ...p, ...nextPatch };
      return updated;
    });
    saveDemoState(demo);
    return updated;
  }
  const { data, error } = await supabase.from('profiles').update(nextPatch).eq('id', profileId).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateZone(zoneId, patch) {
  if (!isSupabaseConfigured) {
    const demo = loadDemoState();
    demo.zones = demo.zones.map((z) => (z.id === zoneId ? { ...z, ...patch } : z));
    saveDemoState(demo);
    return demo.zones.find((z) => z.id === zoneId);
  }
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
  const { blob, dataUrl } = await fileToCompressedDataUrl(file);
  if (!isSupabaseConfigured) return dataUrl;
  const path = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.webp`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: 'image/webp',
    upsert: true
  });
  if (error) return dataUrl;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data?.publicUrl || dataUrl;
}
