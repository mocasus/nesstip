/**
 * Vercel Serverless Function: Pengingat otomatis WhatsApp untuk order `open` > 10 menit
 * yang belum diambil driver.
 *
 * Dua mode aman:
 * 1) POST { orderId } — client-assisted trigger saat order terbuka >= 10 menit.
 *    Server WAJIB memverifikasi ulang status='open', driver_id IS NULL, umur >= 10 menit,
 *    lalu mengklaim atomik orders.open_reminder_sent_at agar TIDAK PERNAH spam.
 * 2) GET / POST (batch) dengan CRON_SECRET (`Authorization: Bearer <CRON_SECRET>`)
 *    atau header Vercel Cron (`x-vercel-cron: 1`) — menyapu maks 5 order tertua > 10 menit.
 */

const REMIND_AFTER_MS = 10 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const ORDER_ID_RE = /^[a-z0-9_-]{4,64}$/i;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const memoryClaimedIds = new Map();

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function claimInMemory(orderId) {
  const now = Date.now();
  for (const [k, ts] of memoryClaimedIds.entries()) {
    if (now - ts > 6 * 60 * 60 * 1000) memoryClaimedIds.delete(k);
  }
  if (memoryClaimedIds.has(orderId)) return false;
  memoryClaimedIds.set(orderId, now);
  return true;
}

function getWaProviderOrder() {
  const relayUrl = (process.env.WA_RELAY_URL || '').trim().replace(/\/+$/, '');
  const jadibotwaKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const wacatalystKey = (process.env.WACATALYST_API_KEY || '').trim();
  const wacatalystSender = normalizeIdPhone(process.env.WACATALYST_SENDER || '');
  const fonnteToken = (process.env.FONNTE_TOKEN || '').trim();

  const configured = {
    relay: Boolean(relayUrl),
    jadibotwa: Boolean(jadibotwaKey),
    wacatalyst: Boolean(wacatalystKey && wacatalystSender),
    fonnte: Boolean(fonnteToken)
  };
  const requested = String(process.env.WA_PROVIDER_ORDER || 'jadibotwa,wacatalyst,fonnte,relay')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(requested.filter((p) => configured[p]))];
}

async function sendWaWithFailover(phone, message, providers, dedupeKey) {
  const relayUrl = (process.env.WA_RELAY_URL || '').trim().replace(/\/+$/, '');
  const relayKey = (process.env.WA_RELAY_KEY || '').trim();
  const jadibotwaKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const jadibotwaNumberId = (process.env.JADIBOTWA_NUMBER_ID || '').trim();
  const wacatalystKey = (process.env.WACATALYST_API_KEY || '').trim();
  const wacatalystSender = normalizeIdPhone(process.env.WACATALYST_SENDER || '');
  const fonnteToken = (process.env.FONNTE_TOKEN || '').trim();

  const errors = [];
  for (const provider of providers) {
    try {
      if (provider === 'jadibotwa') {
        const res = await fetch('https://api.jadibotwa.xyz/api/v1/messages/send-text', {
          method: 'POST',
          headers: { 'X-API-Key': jadibotwaKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: phone,
            message,
            ...(jadibotwaNumberId ? { number_id: jadibotwaNumberId } : {})
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json().catch(() => ({}));
        if (json?.success === false) throw new Error(json.error || json.message || 'gagal kirim');
        return { ok: true, provider: 'jadibotwa' };
      }
      if (provider === 'wacatalyst') {
        const res = await fetch('https://api.cadinus.com/api/v1/send/text', {
          method: 'POST',
          headers: { 'x-api-key': wacatalystKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, sender: wacatalystSender, message })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json().catch(() => ({}));
        if (json?.status === 'error' || json?.success === false) throw new Error(json.message || 'gagal kirim');
        return { ok: true, provider: 'wacatalyst' };
      }
      if (provider === 'fonnte') {
        const form = new URLSearchParams({ target: phone, message, countryCode: '62' });
        const res = await fetch('https://api.fonnte.com/send', {
          method: 'POST',
          headers: { Authorization: fonnteToken },
          body: form
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json().catch(() => ({}));
        if (json?.status === false) throw new Error(json.reason || 'gagal kirim');
        return { ok: true, provider: 'fonnte' };
      }
      if (provider === 'relay') {
        const res = await fetch(`${relayUrl}/api/wa/send-text`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(relayKey ? { 'X-Relay-Key': relayKey } : {})
          },
          body: JSON.stringify({ to: phone, message, dedupe_id: dedupeKey })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json().catch(() => ({}));
        if (json?.success === false) throw new Error(json.error || 'gagal kirim');
        return { ok: true, provider: json?.provider || 'relay' };
      }
    } catch (err) {
      errors.push(`${provider}: ${err?.message || 'error'}`);
    }
  }
  return { ok: false, errors };
}

async function claimReminderColumn(supabaseUrl, serviceKey, orderId) {
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&open_reminder_sent_at=is.null&status=eq.open&driver_id=is.null`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({ open_reminder_sent_at: new Date().toISOString() })
      }
    );
    if (!res.ok) {
      // Kolom belum ada (sebelum migrate_v27) — fallback dedupe memori
      return claimInMemory(orderId);
    }
    const rows = (await res.json()) || [];
    if (rows.length === 0) return false;
    claimInMemory(orderId);
    return true;
  } catch {
    return claimInMemory(orderId);
  }
}

async function isStillOpen(supabaseUrl, serviceKey, orderId) {
  try {
    const r = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&select=id,status,driver_id&limit=1`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    if (!r.ok) return true;
    const [row] = (await r.json()) || [];
    return Boolean(row && row.status === 'open' && !row.driver_id);
  } catch {
    return true;
  }
}

async function remindSingleOrder(supabaseUrl, serviceKey, siteUrl, providers, order) {
  const claimed = await claimReminderColumn(supabaseUrl, serviceKey, order.id);
  if (!claimed) return { orderId: order.id, skipped: true, reason: 'already_reminded' };

  const nowMs = Date.now();
  const createdMs = new Date(order.created_at || 0).getTime();
  const ageMin = Math.max(10, Math.floor((nowMs - createdMs) / 60_000));
  const svc = order.service_type === 'jastip' ? 'Jastip' : 'Anjem';
  const feeStr = `Rp ${Number(order.total_price || order.service_fee || 0).toLocaleString('id-ID')}`;

  // Ambil driver online + profil customer
  const [driversRes, custRes] = await Promise.all([
    fetch(
      `${supabaseUrl}/rest/v1/profiles?driver_status=eq.approved&is_online=eq.true&select=id,phone,full_name,suspended_until&limit=30`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    ),
    fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(order.customer_id)}&select=id,phone,full_name&limit=1`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    )
  ]);

  const drivers = driversRes.ok ? (await driversRes.json()) || [] : [];
  const [customer] = custRes.ok ? (await custRes.json()) || [] : [];

  const driverPhones = [...new Set(
    drivers
      .filter((d) => {
        if (!d || d.id === order.customer_id) return false;
        if (d.suspended_until && new Date(d.suspended_until).getTime() > nowMs) return false;
        return true;
      })
      .map((d) => normalizeIdPhone(d.phone))
      .filter(Boolean)
  )].slice(0, 12);

  let driverWaSent = 0;
  let customerWaSent = 0;
  let stoppedEarly = false;
  const errors = [];

  if (driverPhones.length > 0) {
    const drvMsg = [
      `*Pengingat Order ${svc} (${ageMin} mnt belum diambil)*`,
      '_Ini adalah pesan otomatis via bot Nesstip._',
      '',
      `*A:* ${order.pickup_detail}`,
      `*B:* ${order.dropoff_detail}`,
      `*Acuan jasa:* ${feeStr}`,
      '',
      `Masih tersedia! Buka & ambil di: ${siteUrl}`,
      '_Sedang istirahat? Ubah status ke Offline di tab Driver._'
    ].join('\n');

    for (let i = 0; i < driverPhones.length; i += 1) {
      const stillOpen = await isStillOpen(supabaseUrl, serviceKey, order.id);
      if (!stillOpen) {
        stoppedEarly = true;
        break;
      }
      const r = await sendWaWithFailover(driverPhones[i], drvMsg, providers, `rem:${order.id}:${driverPhones[i]}`);
      if (r.ok) driverWaSent += 1;
      else errors.push(...(r.errors || []));
      if (i < driverPhones.length - 1) await sleep(800);
    }
  }

  const custPhone = normalizeIdPhone(customer?.phone);
  if (custPhone && !stoppedEarly) {
    const custMsg = [
      `*Update Pesanan ${svc} · Nesstip*`,
      `Halo ${customer?.full_name || 'Kak'}, pesananmu (${order.pickup_detail} → ${order.dropoff_detail}) sudah menunggu sekitar *${ageMin} menit*.`,
      '',
      driverPhones.length > 0
        ? `Kami baru saja mengirim pengingat ke *${driverPhones.length} driver online*. Mohon ditunggu sebentar ya.`
        : 'Saat ini belum ada driver online yang tersedia. Kamu tetap bisa menunggu atau membuka aplikasi untuk membatalkan pesanan.',
      '',
      `Cek status: ${siteUrl}`,
      '_Ini adalah pesan otomatis via bot Nesstip._'
    ].join('\n');
    const cr = await sendWaWithFailover(custPhone, custMsg, providers, `remcust:${order.id}`);
    if (cr.ok) customerWaSent = 1;
    else errors.push(...(cr.errors || []));
  }

  return {
    orderId: order.id,
    ageMin,
    driverWaSent,
    customerWaSent,
    stoppedEarly,
    errors: errors.slice(0, 5)
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').trim().replace(/\/+$/, '');
  const cronSecret = (process.env.CRON_SECRET || '').trim();

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Env SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum lengkap.' });
  }

  const providers = getWaProviderOrder();
  if (providers.length === 0) {
    return res.status(200).json({ skipped: true, reason: 'Tidak ada provider WA aktif.' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const singleOrderId = req.method === 'POST' ? String(body.orderId || '').trim() : '';

  // Mode 1: Single order client-assisted ping
  if (singleOrderId) {
    if (!ORDER_ID_RE.test(singleOrderId)) {
      return res.status(400).json({ error: 'orderId tidak valid.' });
    }
    const r = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(singleOrderId)}&select=id,service_type,status,driver_id,customer_id,pickup_detail,dropoff_detail,service_fee,total_price,created_at,scheduled_at,open_reminder_sent_at&limit=1`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    let rows = [];
    if (r.ok) {
      rows = (await r.json()) || [];
    } else {
      // Fallback bila kolom open_reminder_sent_at belum dimigrasi
      const r2 = await fetch(
        `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(singleOrderId)}&select=id,service_type,status,driver_id,customer_id,pickup_detail,dropoff_detail,service_fee,total_price,created_at,scheduled_at&limit=1`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      if (!r2.ok) return res.status(502).json({ error: 'Gagal membaca order.' });
      rows = (await r2.json()) || [];
    }
    const order = rows[0];
    if (!order || order.status !== 'open' || order.driver_id) {
      return res.status(200).json({ skipped: true, reason: 'Order sudah tidak terbuka.' });
    }
    if (order.open_reminder_sent_at) {
      return res.status(200).json({ skipped: true, reason: 'Pengingat sudah pernah dikirim.' });
    }
    // Abaikan order terjadwal yang belum waktunya
    const refMs = new Date(order.scheduled_at || order.created_at || 0).getTime();
    const ageMs = Date.now() - refMs;
    if (!refMs || ageMs < REMIND_AFTER_MS) {
      return res.status(200).json({ skipped: true, reason: 'Order belum berumur 10 menit.' });
    }
    if (ageMs > MAX_AGE_MS) {
      return res.status(200).json({ skipped: true, reason: 'Order sudah kedaluwarsa (>24 jam).' });
    }
    const result = await remindSingleOrder(supabaseUrl, serviceKey, siteUrl, providers, order);
    return res.status(200).json({ ok: true, mode: 'single', result });
  }

  // Mode 2: Batch cron sweep (wajib CRON_SECRET atau header Vercel Cron)
  const authHeader = String(req.headers.authorization || '');
  const isVercelCron = String(req.headers['x-vercel-cron'] || '') === '1';
  const authorized = isVercelCron || (cronSecret && authHeader === `Bearer ${cronSecret}`);
  if (!authorized) {
    return res.status(401).json({ error: 'Unauthorized batch reminder call.' });
  }

  const cutoffIso = new Date(Date.now() - REMIND_AFTER_MS).toISOString();
  const oldestIso = new Date(Date.now() - MAX_AGE_MS).toISOString();
  const listUrl =
    `${supabaseUrl}/rest/v1/orders?status=eq.open&driver_id=is.null&open_reminder_sent_at=is.null` +
    `&created_at=lte.${encodeURIComponent(cutoffIso)}&created_at=gte.${encodeURIComponent(oldestIso)}` +
    `&select=id,service_type,status,driver_id,customer_id,pickup_detail,dropoff_detail,service_fee,total_price,created_at,scheduled_at` +
    `&order=created_at.asc&limit=5`;

  const listRes = await fetch(listUrl, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
  });
  if (!listRes.ok) {
    return res.status(200).json({
      skipped: true,
      reason: 'Kolom open_reminder_sent_at belum tersedia — jalankan migrate_v27_ojol_suite.sql.'
    });
  }
  const pendingOrders = ((await listRes.json()) || []).filter((o) => {
    const refMs = new Date(o.scheduled_at || o.created_at || 0).getTime();
    return refMs > 0 && Date.now() - refMs >= REMIND_AFTER_MS;
  });

  const results = [];
  for (const order of pendingOrders) {
    results.push(await remindSingleOrder(supabaseUrl, serviceKey, siteUrl, providers, order));
  }
  return res.status(200).json({ ok: true, mode: 'batch', checked: pendingOrders.length, results });
}
