/**
 * Vercel Serverless Function: Pengingat WhatsApp ke pihak yang BELUM konfirmasi
 * pesanan selesai (mutual confirmation: satu pihak sudah klik Selesai, pihak lain belum).
 *
 * Dua mode aman:
 * 1) POST { orderId } — manual nudge dari OrderDetailModal.
 *    Wajib JWT login sebagai pemesan, driver pada order tersebut, atau admin.
 *    Dilindungi cooldown 10 menit per order + Upstash rate limit.
 * 2) GET / POST (batch) dengan CRON_SECRET (`Authorization: Bearer <CRON_SECRET>`)
 *    atau header Vercel Cron (`x-vercel-cron: 1`) — otomatis dijalankan /api/cron.
 *    Default menunggu >= 15 menit setelah konfirmasi pertama, jeda ulang >= 60 menit.
 */

import { logEvent } from './_lib/logger.js';
import { checkRateLimit, getClientIp } from './_lib/rateLimit.js';
import { captureApiException } from './_lib/sentry.js';

const ORDER_ID_RE = /^[a-z0-9_-]{4,64}$/i;
const MANUAL_COOLDOWN_MS = 10 * 60 * 1000;
const AUTO_MIN_AGE_MS = 15 * 60 * 1000;
const AUTO_REPEAT_COOLDOWN_MS = 60 * 60 * 1000;
const memoryCooldownMap = new Map();

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function firstName(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return 'Kak';
  return clean.split(/\s+/)[0].replace(/[^\p{L}\p{N}.'-]/gu, '').slice(0, 24) || 'Kak';
}

export function determinePendingConfirmTarget(order) {
  if (!order) return null;
  if (['completed', 'cancelled', 'open'].includes(order.status)) return null;
  const custDone = Boolean(order.customer_confirmed_done);
  const drvDone = Boolean(order.driver_confirmed_done);
  if (custDone === drvDone) return null; // either neither or both confirmed
  if (drvDone && !custDone) return 'customer';
  if (custDone && !drvDone) return 'driver';
  return null;
}

export function isConfirmCooldownActive(lastSentAt, cooldownMs = MANUAL_COOLDOWN_MS, nowMs = Date.now()) {
  if (!lastSentAt) return false;
  const ts = new Date(lastSentAt).getTime();
  if (Number.isNaN(ts) || ts <= 0) return false;
  return nowMs - ts < cooldownMs;
}

export function buildConfirmDoneMessage({ order, targetRole, recipientName, siteUrl = 'https://nesstip.my.id' }) {
  const nm = firstName(recipientName);
  const svc = order?.service_type === 'jastip' ? 'Jastip' : 'Anjem';
  const feeStr = `Rp ${Number(order?.total_price || order?.service_fee || 0).toLocaleString('id-ID')}`;
  const pickup = String(order?.pickup_detail || '-').slice(0, 90);
  const dropoff = String(order?.dropoff_detail || '-').slice(0, 90);
  const link = `${String(siteUrl || 'https://nesstip.my.id').replace(/\/+$/, '')}/?order=${encodeURIComponent(order?.id || '')}`;

  if (targetRole === 'customer') {
    const drvName = firstName(order?.driver_name || 'Driver');
    return [
      `*Pengingat Konfirmasi Selesai · Nesstip*`,
      `Halo ${nm}, driver *${drvName}* sudah menandai pesanan *${svc}* kamu selesai:`,
      '',
      `• *Rute:* ${pickup} → ${dropoff}`,
      `• *Total:* ${feeStr}`,
      '',
      'Jika sudah sampai / barang sudah diterima, mohon klik *Konfirmasi Selesai* di aplikasi ya supaya pesanan resmi ditutup & rating bisa diberikan.',
      `Buka pesanan: ${link}`,
      '_Pesan otomatis dari Nesstip._'
    ].join('\n');
  }

  const custName = firstName(order?.customer_name || 'Customer');
  return [
    `*Pengingat Konfirmasi Selesai · Nesstip*`,
    `Halo ${nm}, customer *${custName}* sudah menandai pesanan *${svc}* selesai:`,
    '',
    `• *Rute:* ${pickup} → ${dropoff}`,
    `• *Total:* ${feeStr}`,
    '',
    'Kalau pengantaran & pembayaran sudah beres, mohon klik *Konfirmasi Selesai* agar order masuk hitungan selesai & XP Rank kamu!',
    `Buka pesanan: ${link}`,
    '_Pesan otomatis dari Nesstip._'
  ].join('\n');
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

function checkMemoryCooldown(orderId, cooldownMs) {
  const now = Date.now();
  for (const [k, ts] of memoryCooldownMap.entries()) {
    if (now - ts > 6 * 60 * 60 * 1000) memoryCooldownMap.delete(k);
  }
  const prev = memoryCooldownMap.get(orderId) || 0;
  return prev > 0 && now - prev < cooldownMs;
}

async function markReminderSent(supabaseUrl, serviceKey, orderId) {
  memoryCooldownMap.set(orderId, Date.now());
  try {
    await fetch(`${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ confirm_reminder_sent_at: new Date().toISOString() })
    });
  } catch {
    // ignore if column not yet migrated
  }
}

async function sendConfirmReminderForOrder({
  supabaseUrl,
  serviceKey,
  siteUrl,
  providers,
  order,
  cooldownMs
}) {
  const targetRole = determinePendingConfirmTarget(order);
  if (!targetRole) return { orderId: order.id, skipped: true, reason: 'not_waiting_confirmation' };

  if (
    isConfirmCooldownActive(order.confirm_reminder_sent_at, cooldownMs) ||
    checkMemoryCooldown(order.id, cooldownMs)
  ) {
    return { orderId: order.id, skipped: true, reason: 'cooldown_active' };
  }

  const targetUserId = targetRole === 'customer' ? order.customer_id : order.driver_id;
  if (!targetUserId) {
    return { orderId: order.id, skipped: true, reason: 'missing_target_user' };
  }

  const pRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(targetUserId)}&select=id,full_name,phone&limit=1`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
  );
  const [recipient] = pRes.ok ? (await pRes.json()) || [] : [];
  const phone = normalizeIdPhone(recipient?.phone);
  if (!phone) {
    return { orderId: order.id, skipped: true, reason: 'target_missing_phone', targetRole };
  }

  const message = buildConfirmDoneMessage({
    order,
    targetRole,
    recipientName: recipient?.full_name || (targetRole === 'customer' ? order.customer_name : order.driver_name),
    siteUrl
  });
  const sendRes = await sendWaWithFailover(
    phone,
    message,
    providers,
    `confirm:${order.id}:${targetRole}:${Math.floor(Date.now() / cooldownMs)}`
  );
  if (!sendRes.ok) {
    return { orderId: order.id, ok: false, targetRole, errors: (sendRes.errors || []).slice(0, 3) };
  }

  await markReminderSent(supabaseUrl, serviceKey, order.id);
  return { orderId: order.id, ok: true, targetRole, provider: sendRes.provider };
}

export async function runConfirmDoneRemindersBatch({
  supabaseUrl,
  serviceKey,
  siteUrl = 'https://nesstip.my.id',
  minAgeMinutes = 15,
  limit = 10
}) {
  const providers = getWaProviderOrder();
  if (providers.length === 0) {
    return { skipped: true, reason: 'no_wa_provider', sent: 0, checked: 0 };
  }

  const cutoffIso = new Date(Date.now() - Math.max(1, minAgeMinutes) * 60_000).toISOString();
  const baseSelect =
    'id,service_type,status,customer_id,driver_id,customer_name,driver_name,pickup_detail,dropoff_detail,service_fee,total_price,customer_confirmed_done,driver_confirmed_done,updated_at';
  const urlWithCol =
    `${supabaseUrl}/rest/v1/orders?status=in.(accepted,heading,in_progress)` +
    `&or=(and(customer_confirmed_done.eq.true,driver_confirmed_done.is.false),and(customer_confirmed_done.eq.true,driver_confirmed_done.eq.false),and(driver_confirmed_done.eq.true,customer_confirmed_done.is.false),and(driver_confirmed_done.eq.true,customer_confirmed_done.eq.false))` +
    `&updated_at=lte.${encodeURIComponent(cutoffIso)}` +
    `&select=${baseSelect},confirm_reminder_sent_at&order=updated_at.asc&limit=${Math.max(1, Math.min(25, limit))}`;

  let listRes = await fetch(urlWithCol, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
  });
  if (!listRes.ok) {
    // Fallback before migrate_v40 is executed
    const fallbackUrl =
      `${supabaseUrl}/rest/v1/orders?status=in.(accepted,heading,in_progress)` +
      `&updated_at=lte.${encodeURIComponent(cutoffIso)}` +
      `&select=${baseSelect}&order=updated_at.asc&limit=40`;
    listRes = await fetch(fallbackUrl, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
    });
  }
  if (!listRes.ok) {
    return { skipped: true, reason: 'query_failed', sent: 0, checked: 0 };
  }

  const rows = ((await listRes.json()) || []).filter((o) => Boolean(determinePendingConfirmTarget(o))).slice(0, limit);
  const results = [];
  let sent = 0;
  for (const order of rows) {
    const out = await sendConfirmReminderForOrder({
      supabaseUrl,
      serviceKey,
      siteUrl,
      providers,
      order,
      cooldownMs: AUTO_REPEAT_COOLDOWN_MS
    });
    if (out.ok) sent += 1;
    results.push(out);
  }
  return { ok: true, checked: rows.length, sent, results };
}

async function verifyParticipantOrAdmin(req, supabaseUrl, serviceKey, anonKey, order) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { ok: false, status: 401, error: 'Silakan login terlebih dahulu.' };

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey || serviceKey, Authorization: `Bearer ${token}` }
  });
  if (!userRes.ok) return { ok: false, status: 401, error: 'Sesi login tidak valid.' };
  const user = await userRes.json().catch(() => null);
  const uid = user?.id || '';
  if (!uid) return { ok: false, status: 401, error: 'Sesi login tidak ditemukan.' };

  if (uid === order.customer_id || uid === order.driver_id) return { ok: true, uid };

  const pRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}&select=role&limit=1`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
  );
  const [prof] = pRes.ok ? (await pRes.json()) || [] : [];
  if (prof?.role === 'admin') return { ok: true, uid, isAdmin: true };
  return { ok: false, status: 403, error: 'Kamu tidak punya akses pada pesanan ini.' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').trim().replace(/\/+$/, '');
  const cronSecret = (process.env.CRON_SECRET || '').trim();

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Env Supabase server belum lengkap.' });
  }

  const providers = getWaProviderOrder();
  if (providers.length === 0) {
    return res.status(200).json({ skipped: true, reason: 'Belum ada provider WA aktif.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const singleOrderId = req.method === 'POST' ? String(body.orderId || '').trim() : '';

    // Mode 1: Manual nudge from OrderDetailModal
    if (singleOrderId) {
      if (!ORDER_ID_RE.test(singleOrderId)) {
        return res.status(400).json({ error: 'orderId tidak valid.' });
      }
      const rl = await checkRateLimit({ key: `confirm-rem:${getClientIp(req)}`, limit: 15, windowSec: 60 });
      if (!rl.allowed) {
        return res.status(429).json({ error: 'Terlalu banyak permintaan. Tunggu sebentar ya.' });
      }

      const baseSelect =
        'id,service_type,status,customer_id,driver_id,customer_name,driver_name,pickup_detail,dropoff_detail,service_fee,total_price,customer_confirmed_done,driver_confirmed_done,updated_at';
      let oRes = await fetch(
        `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(singleOrderId)}&select=${baseSelect},confirm_reminder_sent_at&limit=1`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      if (!oRes.ok) {
        oRes = await fetch(
          `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(singleOrderId)}&select=${baseSelect}&limit=1`,
          { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
        );
      }
      if (!oRes.ok) return res.status(502).json({ error: 'Gagal membaca data order.' });
      const [order] = (await oRes.json()) || [];
      if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

      const auth = await verifyParticipantOrAdmin(req, supabaseUrl, serviceKey, anonKey, order);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

      const targetRole = determinePendingConfirmTarget(order);
      if (!targetRole) {
        return res.status(200).json({ ok: false, skipped: true, reason: 'Pesanan tidak sedang menunggu konfirmasi selesai.' });
      }

      const out = await sendConfirmReminderForOrder({
        supabaseUrl,
        serviceKey,
        siteUrl,
        providers,
        order,
        cooldownMs: MANUAL_COOLDOWN_MS
      });
      await logEvent('info', 'remind-confirm-done', 'manual confirm reminder', { orderId: order.id, ok: Boolean(out.ok), skipped: Boolean(out.skipped) });
      if (out.skipped && out.reason === 'cooldown_active') {
        return res.status(429).json({ error: 'Pengingat WA baru saja dikirim. Tunggu 10 menit sebelum mengirim lagi.' });
      }
      if (out.skipped && out.reason === 'target_missing_phone') {
        return res.status(400).json({ error: `Nomor WA ${targetRole === 'customer' ? 'customer' : 'driver'} belum tersedia.` });
      }
      if (!out.ok) {
        return res.status(502).json({ error: 'Gagal mengirim pengingat WA. Coba lagi sebentar.' });
      }
      return res.status(200).json({ ok: true, mode: 'single', targetRole, provider: out.provider });
    }

    // Mode 2: Batch cron sweep (wajib CRON_SECRET atau header Vercel Cron)
    const authHeader = String(req.headers.authorization || '');
    const isVercelCron = String(req.headers['x-vercel-cron'] || '') === '1';
    const headerSecret = String(req.headers['x-cron-secret'] || '').trim();
    const authorized =
      isVercelCron ||
      (cronSecret && (authHeader === `Bearer ${cronSecret}` || headerSecret === cronSecret));
    if (!authorized) {
      return res.status(401).json({ error: 'Unauthorized batch call.' });
    }

    const batch = await runConfirmDoneRemindersBatch({
      supabaseUrl,
      serviceKey,
      siteUrl,
      minAgeMinutes: Math.round(AUTO_MIN_AGE_MS / 60_000),
      limit: 10
    });
    return res.status(200).json(batch);
  } catch (err) {
    await logEvent('error', 'remind-confirm-done', err?.message || 'error');
    await captureApiException(err, { route: '/api/remind-confirm-done' });
    return res.status(500).json({ ok: false, error: err?.message || 'Server error' });
  }
}
