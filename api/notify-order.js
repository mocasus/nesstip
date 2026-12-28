import { sendNotification, setVapidDetails } from 'web-push';
import { logEvent } from './_lib/logger.js';
import { checkRateLimit, getClientIp } from './_lib/rateLimit.js';
import { captureApiException } from './_lib/sentry.js';

/**
 * Vercel Serverless Function: kirim notifikasi ke driver online saat ada order baru
 * via Email (Resend), WhatsApp Gateway 2-in-1 (Relay Hub / JadibotWA / WACatalyst / Fonnte dengan failover otomatis), dan/atau Web Push PWA.
 * Aktivasi env vars di Vercel Dashboard:
 *   RESEND_API_KEY            (opsional — email notif, gratis 3.000/bulan di resend.com)
 *   NOTIFY_FROM_EMAIL         (opsional — default: Nesstip UNNES <onboarding@resend.dev>)
 *   WA_RELAY_URL              (opsional — URL Relay Hub mocasus/relay-hub, endpoint /api/wa/send-text)
 *   WA_RELAY_KEY              (opsional — X-Relay-Key untuk autentikasi Relay Hub)
 *   WA_PROVIDER_ORDER         (opsional — default: jadibotwa,wacatalyst,fonnte,relay)
 *   JADIBOTWA_API_KEY         (opsional — WA notif via jadibotwa.xyz, format jb_live_...)
 *   JADIBOTWA_NUMBER_ID       (opsional — UUID bot pengirim; kosongkan untuk bot aktif pertama)
 *   WACATALYST_API_KEY        (opsional — WA notif via wacatalyst.cadinus.com → menu API Keys)
 *   WACATALYST_SENDER         (wajib jika pakai WACatalyst — nomor pengirim format 628...)
 *   FONNTE_TOKEN              (opsional — WA notif alternatif via fonnte.com)
 *   VAPID_PUBLIC_KEY          (opsional — Web Push PWA background notif)
 *   VAPID_PRIVATE_KEY         (opsional — Web Push PWA background notif)
 *   VAPID_SUBJECT             (opsional — default: mailto:admin@nesstip.my.id)
 *   SUPABASE_URL              (wajib, atau VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY (wajib agar server bisa membaca daftar driver online secara aman)
 *   SITE_URL                  (opsional — default: https://nesstip.my.id)
 */

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const recentNotifiedOrderIds = new Map();
const NOTIFY_DEDUPE_TTL_MS = 60 * 60 * 1000;
const ORDER_ID_RE = /^[a-z0-9_-]{4,64}$/i;

function markOrderNotifiedMemory(orderId) {
  const now = Date.now();
  for (const [k, ts] of recentNotifiedOrderIds.entries()) {
    if (now - ts > NOTIFY_DEDUPE_TTL_MS) recentNotifiedOrderIds.delete(k);
  }
  if (recentNotifiedOrderIds.has(orderId)) return false;
  recentNotifiedOrderIds.set(orderId, now);
  return true;
}

async function tryClaimOrderNotification(supabaseUrl, serviceKey, orderId) {
  try {
    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&notified_at=is.null&status=eq.open&driver_id=is.null`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({ notified_at: new Date().toISOString() })
      }
    );
    if (!patchRes.ok) {
      // Fallback gracefully before migrate_v19 adds orders.notified_at
      return markOrderNotifiedMemory(orderId);
    }
    const rows = (await patchRes.json()) || [];
    if (rows.length === 0) return false;
    markOrderNotifiedMemory(orderId);
    return true;
  } catch {
    return markOrderNotifiedMemory(orderId);
  }
}

async function checkCustomerSpamState(supabaseUrl, serviceKey, customerId, currentOrderId) {
  try {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [profRes, ordersRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(customerId)}&select=id,suspended_until,cancel_cooldown_until&limit=1`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/orders?customer_id=eq.${encodeURIComponent(customerId)}&created_at=gte.${encodeURIComponent(since24h)}&select=id,status,cancelled_by,created_at&order=created_at.desc&limit=20`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      )
    ]);

    const nowMs = Date.now();
    if (profRes.ok) {
      const [p] = (await profRes.json()) || [];
      if (p?.suspended_until && new Date(p.suspended_until).getTime() > nowMs) {
        return { blockAll: true, skipEmail: true, reason: 'Akun pemesan sedang disuspend.' };
      }
      if (p?.cancel_cooldown_until && new Date(p.cancel_cooldown_until).getTime() > nowMs) {
        return { blockAll: true, skipEmail: true, reason: 'Pemesan sedang dalam jeda sanksi batal.' };
      }
    }

    if (ordersRes.ok) {
      const recent = ((await ordersRes.json()) || []).filter((o) => o.id !== currentOrderId);
      const cancels1h = recent.filter(
        (o) =>
          o.status === 'cancelled' &&
          o.cancelled_by !== 'driver' &&
          o.cancelled_by !== 'system' &&
          o.cancelled_by !== 'admin' &&
          nowMs - new Date(o.created_at).getTime() <= 60 * 60 * 1000
      ).length;
      const cancels24h = recent.filter(
        (o) =>
          o.status === 'cancelled' &&
          o.cancelled_by !== 'driver' &&
          o.cancelled_by !== 'system' &&
          o.cancelled_by !== 'admin'
      ).length;
      const created15m = recent.filter(
        (o) =>
          o.cancelled_by !== 'driver' &&
          o.cancelled_by !== 'system' &&
          o.cancelled_by !== 'admin' &&
          nowMs - new Date(o.created_at).getTime() <= 15 * 60 * 1000
      ).length;

      // Ketat per akun: 1 akun tidak bisa memicu notif spam > 2x (akun berbeda tetap lolos!)
      if (cancels1h >= 2 || cancels24h >= 3 || created15m >= 2) {
        return {
          blockAll: true,
          skipEmail: true,
          reason: `Batas anti-spam per akun tercapai (batal 1j: ${cancels1h}, 24j: ${cancels24h}, buat 15m: ${created15m}).`
        };
      }
    }
  } catch {
    // fail open on transient read failure; order dedupe still protects replay
  }
  return { blockAll: false, skipEmail: false, reason: '' };
}

async function isOrderStillOpen(supabaseUrl, serviceKey, orderId) {
  try {
    const r = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&select=id,status,driver_id&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
    if (!r.ok) return true; // jangan salah batalkan jika check DB transient gagal
    const [row] = (await r.json()) || [];
    if (!row) return false;
    return row.status === 'open' && !row.driver_id;
  } catch {
    return true;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  const brevoSender = (process.env.BREVO_FROM_EMAIL || 'noreply@nesstip.my.id').trim();
  const oneSignalAppId = (process.env.ONESIGNAL_APP_ID || '').trim();
  const oneSignalApiKey = (process.env.ONESIGNAL_API_KEY || '').trim();
  const oneSignalReady = Boolean(oneSignalAppId && oneSignalApiKey);
  const relayUrl = (process.env.WA_RELAY_URL || '').trim().replace(/\/+$/, '');
  const relayKey = (process.env.WA_RELAY_KEY || '').trim();
  const jadibotwaKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const jadibotwaNumberId = (process.env.JADIBOTWA_NUMBER_ID || '').trim();
  const wacatalystKey = (process.env.WACATALYST_API_KEY || '').trim();
  const wacatalystSender = normalizeIdPhone(process.env.WACATALYST_SENDER || '');
  const fonnteToken = (process.env.FONNTE_TOKEN || '').trim();
  const vapidPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const vapidSubject = (process.env.VAPID_SUBJECT || 'mailto:admin@nesstip.my.id').trim();
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const fromEmail = (process.env.NOTIFY_FROM_EMAIL || 'Nesstip UNNES <onboarding@resend.dev>').trim();
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').trim().replace(/\/+$/, '');

  const wacatalystReady = Boolean(wacatalystKey && wacatalystSender);
  const relayReady = Boolean(relayUrl);
  const providerFlags = {
    relay: relayReady,
    jadibotwa: Boolean(jadibotwaKey),
    wacatalyst: wacatalystReady,
    fonnte: Boolean(fonnteToken)
  };
  const defaultOrder = relayReady ? 'relay,jadibotwa,wacatalyst,fonnte' : 'jadibotwa,wacatalyst,fonnte,relay';
  const waProviderOrder = String(process.env.WA_PROVIDER_ORDER || defaultOrder)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => providerFlags[s]);
  const webPushReady = Boolean(vapidPublic && vapidPrivate);
  if ((!resendKey && !brevoKey && waProviderOrder.length === 0 && !webPushReady && !oneSignalReady) || !supabaseUrl || !serviceKey) {
    return res.status(200).json({
      skipped: true,
      reason: 'Notification env vars (WA_RELAY / JADIBOTWA / WACATALYST / FONNTE / RESEND / BREVO / VAPID / ONESIGNAL / SUPABASE_SERVICE_ROLE_KEY) belum diset di Vercel.'
    });
  }

  // Rate limit lapis Redis (Upstash) per IP agar anti-spam tidak hanya mengandalkan DB
  const ip = getClientIp(req);
  const rl = await checkRateLimit({ key: `notify:${ip}`, limit: 15, windowSec: 60 });
  if (!rl.allowed) {
    await logEvent('warn', 'notify-order', 'rate limit exceeded', { ip });
    return res.status(429).json({ error: 'Terlalu banyak permintaan notifikasi. Coba lagi sebentar.' });
  }

  let parsedBody = req.body || {};
  if (typeof parsedBody === 'string') {
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      parsedBody = {};
    }
  }
  const { order } = parsedBody;
  if (!order?.id || !ORDER_ID_RE.test(String(order.id))) {
    return res.status(400).json({ error: 'order.id wajib valid.' });
  }

  const escHtml = (str) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  try {
    // Verifikasi order benar-benar ada & masih terbuka di database (cegah spam/spoof payload)
    const orderRes = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(order.id)}&status=eq.open&driver_id=is.null&select=id,customer_id,customer_name,service_type,pickup_detail,dropoff_detail,item_notes,distance_km,payment_method,total_price,service_fee,created_at,scheduled_at&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
    if (!orderRes.ok) {
      return res.status(502).json({ error: 'Gagal memverifikasi order.' });
    }
    const [verifiedOrder] = (await orderRes.json()) || [];
    if (!verifiedOrder) {
      return res.status(200).json({ skipped: true, reason: 'Order sudah diambil, dibatalkan, atau tidak ditemukan.' });
    }

    // Skip order yang sudah kedaluwarsa (> 24 jam tanpa driver)
    const refTime = new Date(verifiedOrder.scheduled_at || verifiedOrder.created_at || Date.now()).getTime();
    if (Number.isFinite(refTime) && Date.now() - refTime > 24 * 60 * 60 * 1000) {
      return res.status(200).json({ skipped: true, reason: 'Order sudah melewati 24 jam dan kedaluwarsa.' });
    }

    // Anti-replay: pastikan 1 order hanya mengirim notifikasi SEKALI (lindungi kuota Resend & WA)
    const claimed = await tryClaimOrderNotification(supabaseUrl, serviceKey, verifiedOrder.id);
    if (!claimed) {
      return res.status(200).json({ skipped: true, reason: 'Notifikasi untuk order ini sudah pernah dikirim.' });
    }

    // Anti-spam kuota Resend: cek suspend/cooldown & pola batal berulang
    const spamState = await checkCustomerSpamState(supabaseUrl, serviceKey, verifiedOrder.customer_id, verifiedOrder.id);
    if (spamState.blockAll) {
      return res.status(200).json({ skipped: true, reason: spamState.reason });
    }

    // Ambil email & nomor WA driver aktif & online (kecuali pembuat order sendiri & driver yang sedang disuspend)
    const params = new URLSearchParams({
      select: 'id,email,phone,full_name,is_online,suspended_until',
      driver_status: 'eq.approved',
      is_online: 'eq.true',
      limit: '50'
    });
    let profRes = await fetch(`${supabaseUrl}/rest/v1/profiles?${params.toString()}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    });
    if (!profRes.ok) {
      params.set('select', 'id,email,phone,full_name,is_online');
      profRes = await fetch(`${supabaseUrl}/rest/v1/profiles?${params.toString()}`, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      });
    }
    if (!profRes.ok) {
      return res.status(502).json({ error: 'Gagal membaca daftar driver.' });
    }
    const drivers = (await profRes.json()) || [];
    const nowMs = Date.now();
    const eligibleDrivers = drivers.filter((d) => {
      if (!d || d.id === verifiedOrder.customer_id) return false;
      if (d.suspended_until) {
        const suspMs = new Date(d.suspended_until).getTime();
        if (Number.isFinite(suspMs) && suspMs > nowMs) return false;
      }
      return true;
    });
    const emailRecipients = eligibleDrivers
      .map((d) => d.email)
      .filter((e) => e && e.includes('@'))
      .slice(0, 10);
    const waRecipients = [...new Set(
      eligibleDrivers.map((d) => normalizeIdPhone(d.phone)).filter(Boolean)
    )].slice(0, 50);

    const serviceLabel = verifiedOrder.service_type === 'jastip' ? 'Jastip' : 'Anjem';
    const isJastip = verifiedOrder.service_type === 'jastip';
    const feeStr = `Rp ${Number(verifiedOrder.total_price || verifiedOrder.service_fee || 0).toLocaleString('id-ID')}`;
    const payLabel = verifiedOrder.payment_method === 'qris' ? 'QRIS Dinamis' : 'Tunai (COD)';
    const distLabel = Number(verifiedOrder.distance_km) > 0 ? `${verifiedOrder.distance_km} km` : '';
    const cleanNote = String(verifiedOrder.item_notes || '').trim().slice(0, 180);
    const metaParts = [feeStr, payLabel, distLabel].filter(Boolean);
    const results = {
      emailSent: 0,
      waSent: 0,
      waFallbackUsed: 0,
      waProviders: {},
      pushSent: 0,
      stoppedEarly: false,
      emailSkippedReason: spamState.skipEmail ? spamState.reason : '',
      errors: []
    };

    // 1. Kirim email individual via Resend Batch API agar daftar email driver TIDAK saling terlihat
    //    Bila Resend gagal / kuota habis (atau tidak diset), otomatis fallback ke Brevo (noreply@nesstip.my.id).
    if ((resendKey || brevoKey) && !spamState.skipEmail && emailRecipients.length > 0) {
      const subject = `Order ${serviceLabel} baru · ${verifiedOrder.pickup_detail} → ${verifiedOrder.dropoff_detail}`;
      const html = `
        <div style="font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;background:#f8fafc;padding:20px">
          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;color:#022638">
            <div style="background:#0a3566;padding:18px 22px;color:#ffffff">
              <div style="display:inline-block;background:#f7ca14;color:#022638;font-weight:800;font-size:11px;letter-spacing:0.03em;padding:3px 10px;border-radius:999px;margin-bottom:8px">
                Order ${escHtml(serviceLabel)} Baru · Nesstip
              </div>
              <div style="font-size:17px;font-weight:800;line-height:1.35">
                ${escHtml(verifiedOrder.pickup_detail)} &rarr; ${escHtml(verifiedOrder.dropoff_detail)}
              </div>
            </div>

            <div style="padding:20px 22px;font-size:13px;line-height:1.6">
              <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:14px">
                <tr>
                  <td style="padding:4px 0;color:#64748b;width:110px">A · Jemput</td>
                  <td style="padding:4px 0;font-weight:700;color:#022638">${escHtml(verifiedOrder.pickup_detail)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 0;color:#64748b">B · Tujuan</td>
                  <td style="padding:4px 0;font-weight:700;color:#022638">${escHtml(verifiedOrder.dropoff_detail)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 0;color:#64748b">Pemesan</td>
                  <td style="padding:4px 0;font-weight:700;color:#022638">${escHtml(verifiedOrder.customer_name || 'Mahasiswa UNNES')}</td>
                </tr>
                <tr>
                  <td style="padding:4px 0;color:#64748b">Acuan jasa</td>
                  <td style="padding:4px 0;font-weight:800;color:#0a3566">${escHtml(metaParts.join(' · '))}</td>
                </tr>
              </table>

              ${cleanNote ? `<div style="background:#f5f7fa;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin-bottom:16px;color:#334155"><strong>Catatan:</strong> ${escHtml(cleanNote)}</div>` : ''}

              <a href="${escHtml(siteUrl)}" style="display:inline-block;background:#0a3566;color:#f7ca14;text-decoration:none;font-weight:800;font-size:13px;padding:11px 20px;border-radius:12px">
                Buka &amp; Ambil Order
              </a>

              <div style="margin-top:16px;padding-top:14px;border-top:1px solid #f1f5f9;font-size:11px;color:#64748b;line-height:1.55">
                <strong>Ini adalah pesan otomatis via bot Nesstip</strong> (bukan nomor/email pemesan).<br/>
                <strong>Cara cepat:</strong> masuk tab <strong>Driver</strong> &rarr; klik <strong>Ambil</strong> &rarr; update status <strong>Otw &rarr; Jalan &rarr; Selesai</strong>.
                ${isJastip ? ' Untuk jastip, isi total belanja akhir agar nominal QRIS otomatis menyesuaikan.' : ''}
                <br/>Sedang istirahat? Ubah status ke <strong>Offline</strong> di tab Driver agar notifikasi berhenti.
              </div>
            </div>
          </div>
        </div>
      `;

      let emailOk = false;
      if (resendKey) {
        try {
          const batchPayload = emailRecipients.map((recipient) => ({
            from: fromEmail,
            to: [recipient],
            subject,
            html
          }));
          const mailRes = await fetch('https://api.resend.com/emails/batch', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(batchPayload)
          });
          if (mailRes.ok) {
            results.emailSent = emailRecipients.length;
            results.emailProvider = 'resend';
            emailOk = true;
          } else {
            const batchErrTxt = await mailRes.text().catch(() => '');
            const isQuotaHit =
              mailRes.status === 429 ||
              mailRes.status === 402 ||
              /quota|daily_quota|rate_limit|exceeded/i.test(batchErrTxt);
            if (isQuotaHit) {
              results.errors.push(`Resend quota/limit HTTP ${mailRes.status}: ${batchErrTxt.slice(0, 180)}`);
            } else {
              const bccRes = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${resendKey}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  from: fromEmail,
                  to: [fromEmail],
                  bcc: emailRecipients,
                  subject,
                  html
                })
              });
              if (bccRes.ok) {
                results.emailSent = emailRecipients.length;
                results.emailProvider = 'resend';
                emailOk = true;
              } else {
                const bccErrTxt = await bccRes.text().catch(() => '');
                results.errors.push(`Resend HTTP ${mailRes.status}/${bccRes.status}: ${batchErrTxt.slice(0, 140)} ${bccErrTxt.slice(0, 100)}`.trim());
              }
            }
          }
        } catch (err) {
          results.errors.push(`Resend error: ${err?.message || 'network error'}`);
        }
      }

      // Fallback otomatis ke Brevo bila Resend gagal / kuota habis / belum diset
      if (!emailOk && brevoKey) {
        try {
          const settled = await Promise.allSettled(
            emailRecipients.map(async (recipient) => {
              const brRes = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                  'api-key': brevoKey,
                  'Content-Type': 'application/json',
                  Accept: 'application/json'
                },
                body: JSON.stringify({
                  sender: { name: 'Nesstip UNNES', email: brevoSender },
                  to: [{ email: recipient }],
                  subject,
                  htmlContent: html
                })
              });
              if (!brRes.ok) {
                const txt = await brRes.text().catch(() => '');
                throw new Error(`Brevo HTTP ${brRes.status}: ${txt.slice(0, 160)}`);
              }
              return true;
            })
          );
          let brevoSent = 0;
          for (const item of settled) {
            if (item.status === 'fulfilled') brevoSent += 1;
            else results.errors.push(item.reason?.message || 'Brevo error');
          }
          if (brevoSent > 0) {
            results.emailSent = brevoSent;
            results.emailProvider = 'brevo';
          }
        } catch (err) {
          results.errors.push(`Brevo error: ${err?.message || 'network error'}`);
        }
      }
    }

    // 2. Kirim notif WhatsApp 2-in-1 dengan failover otomatis (Relay Hub / JadibotWA / WACatalyst / Fonnte)
    if (waProviderOrder.length > 0 && waRecipients.length > 0) {
      const waLines = [
        `*Order ${serviceLabel} Baru · Nesstip*`,
        '_Ini adalah pesan otomatis via bot Nesstip (bukan nomor pemesan)._',
        '',
        `*${isJastip ? 'A · Beli' : 'A · Jemput'}:* ${verifiedOrder.pickup_detail}`,
        `*B · Tujuan:* ${verifiedOrder.dropoff_detail}`,
        `*Pemesan:* ${verifiedOrder.customer_name || 'Mahasiswa UNNES'}`,
        `*Acuan jasa:* ${metaParts.join(' · ')}`,
        cleanNote ? `*Catatan:* ${cleanNote}` : null,
        '',
        `*Ambil order:* ${siteUrl}`,
        '',
        'Cara cepat:',
        '1. Buka tab *Driver* lalu klik *Ambil*',
        '2. Chat pemesan & update *Otw → Jalan → Selesai*',
        isJastip ? '3. Isi total belanja akhir agar nominal QRIS otomatis pas' : null,
        '',
        '_Jangan balas ke nomor ini. Sedang istirahat? Ubah status ke Offline di tab Driver._'
      ].filter((line) => line !== null);
      const waMsg = waLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

      const trySendWaVia = async (provider, phone) => {
        if (provider === 'relay') {
          const waRes = await fetch(`${relayUrl}/api/wa/send-text`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(relayKey ? { 'X-Relay-Key': relayKey } : {})
            },
            body: JSON.stringify({
              to: phone,
              message: waMsg,
              dedupe_id: `${verifiedOrder.id}:${phone}`
            })
          });
          if (!waRes.ok) throw new Error(`Relay HTTP ${waRes.status}: ${await waRes.text().catch(() => '')}`);
          const json = await waRes.json().catch(() => ({}));
          if (json?.success === false) throw new Error(`Relay: ${json.error || 'gagal kirim'}`);
          return json?.provider || 'relay';
        }
        if (provider === 'jadibotwa') {
          const waRes = await fetch('https://api.jadibotwa.xyz/api/v1/messages/send-text', {
            method: 'POST',
            headers: { 'X-API-Key': jadibotwaKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: phone,
              message: waMsg,
              ...(jadibotwaNumberId ? { number_id: jadibotwaNumberId } : {})
            })
          });
          if (!waRes.ok) throw new Error(`JadibotWA HTTP ${waRes.status}: ${await waRes.text().catch(() => '')}`);
          const json = await waRes.json().catch(() => ({}));
          if (json?.success === false) throw new Error(`JadibotWA: ${json.error || json.message || 'gagal kirim'}`);
          return 'jadibotwa';
        }
        if (provider === 'wacatalyst') {
          const waRes = await fetch('https://api.cadinus.com/api/v1/send/text', {
            method: 'POST',
            headers: { 'x-api-key': wacatalystKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, sender: wacatalystSender, message: waMsg })
          });
          if (!waRes.ok) throw new Error(`WACatalyst HTTP ${waRes.status}: ${await waRes.text().catch(() => '')}`);
          const json = await waRes.json().catch(() => ({}));
          if (json?.status === 'error' || json?.success === false) throw new Error(`WACatalyst: ${json.message || 'gagal kirim'}`);
          return 'wacatalyst';
        }
        if (provider === 'fonnte') {
          const form = new URLSearchParams({ target: phone, message: waMsg, countryCode: '62' });
          const waRes = await fetch('https://api.fonnte.com/send', {
            method: 'POST',
            headers: { Authorization: fonnteToken },
            body: form
          });
          if (!waRes.ok) throw new Error(`Fonnte HTTP ${waRes.status}: ${await waRes.text().catch(() => '')}`);
          const json = await waRes.json().catch(() => ({}));
          if (json?.status === false) throw new Error(`Fonnte: ${json.reason || 'gagal kirim'}`);
          return 'fonnte';
        }
        throw new Error(`Unknown provider: ${provider}`);
      };

      const targets = waRecipients.slice(0, 15);
      for (let i = 0; i < targets.length; i += 1) {
        // Berhenti langsung jika order sudah diambil driver lain atau dibatalkan!
        const stillOpen = await isOrderStillOpen(supabaseUrl, serviceKey, verifiedOrder.id);
        if (!stillOpen) {
          results.stoppedEarly = true;
          break;
        }
        const phone = targets[i];
        let delivered = false;
        for (let p = 0; p < waProviderOrder.length; p += 1) {
          const provider = waProviderOrder[p];
          try {
            const usedProvider = await trySendWaVia(provider, phone);
            results.waSent += 1;
            results.waProviders[usedProvider] = (results.waProviders[usedProvider] || 0) + 1;
            if (p > 0) results.waFallbackUsed += 1;
            delivered = true;
            break;
          } catch (err) {
            results.errors.push(`${provider} (${phone}): ${err?.message || 'network error'}`);
          }
        }
        if (!delivered) {
          results.errors.push(`WA gagal di semua provider untuk ${phone}`);
        }
        if (i < targets.length - 1) await sleep(1000);
      }
    }

    // 3. Kirim background Web Push PWA jika VAPID keys diset di Vercel (lewati jika order sudah diambil)
    if (webPushReady && !results.stoppedEarly && eligibleDrivers.length > 0) {
      try {
        setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
        const driverIds = eligibleDrivers.map((d) => d.id).filter(Boolean);
        const inList = driverIds.map((id) => encodeURIComponent(id)).join(',');
        const subRes = await fetch(
          `${supabaseUrl}/rest/v1/push_subscriptions?user_id=in.(${inList})&select=id,endpoint,p256dh,auth`,
          {
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`
            }
          }
        );
        if (subRes.ok) {
          const subs = (await subRes.json()) || [];
          const pushPayload = JSON.stringify({
            title: `Order ${serviceLabel} Baru · ${feeStr}`,
            body: `${verifiedOrder.pickup_detail} → ${verifiedOrder.dropoff_detail} (${verifiedOrder.customer_name || 'Mahasiswa UNNES'})`,
            url: siteUrl,
            tag: `order-${verifiedOrder.id}`
          });
          await Promise.all(
            subs.map(async (s) => {
              if (!s?.endpoint || !s?.p256dh || !s?.auth) return;
              try {
                await sendNotification(
                  { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                  pushPayload
                );
                results.pushSent += 1;
              } catch (err) {
                const code = err?.statusCode;
                if (code === 404 || code === 410) {
                  await fetch(
                    `${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(s.id)}`,
                    {
                      method: 'DELETE',
                      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
                    }
                  ).catch(() => {});
                } else {
                  results.errors.push(`WebPush: ${err?.message || code || 'error'}`);
                }
              }
            })
          );
        }
      } catch (err) {
        results.errors.push(`WebPush init: ${err?.message || 'error'}`);
      }
    }

    // 4. Fallback push cadangan via OneSignal bila VAPID gagal / mengirim 0 push
    if (oneSignalReady && results.pushSent === 0 && !results.stoppedEarly && eligibleDrivers.length > 0) {
      try {
        const osRes = await fetch('https://api.onesignal.com/notifications', {
          method: 'POST',
          headers: {
            Authorization: `Key ${oneSignalApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            app_id: oneSignalAppId,
            include_aliases: {
              external_id: eligibleDrivers.map((d) => String(d.id)).filter(Boolean)
            },
            target_channel: 'push',
            headings: { en: `Order ${serviceLabel} Baru · ${feeStr}` },
            contents: {
              en: `${verifiedOrder.pickup_detail} → ${verifiedOrder.dropoff_detail}`
            },
            url: siteUrl
          })
        });
        if (osRes.ok) {
          const osData = await osRes.json().catch(() => ({}));
          if (osData?.id) {
            results.pushSent += 1;
            results.pushProvider = 'onesignal';
          }
        } else {
          results.errors.push(`OneSignal HTTP ${osRes.status}: ${await osRes.text().catch(() => '')}`);
        }
      } catch (err) {
        results.errors.push(`OneSignal error: ${err?.message || 'error'}`);
      }
    }

    if (results.errors.length) {
      await logEvent('warn', 'notify-order', 'partial warnings', {
        orderId: verifiedOrder.id,
        warningCount: results.errors.length,
        errors: results.errors
      });
    } else {
      await logEvent('info', 'notify-order', 'order notified', {
        orderId: verifiedOrder.id,
        emailSent: results.emailSent,
        emailProvider: results.emailProvider || 'none',
        waSent: results.waSent,
        pushSent: results.pushSent
      });
    }

    return res.status(200).json({
      sent: results.emailSent + results.waSent + results.pushSent,
      emailSent: results.emailSent,
      ...(results.emailProvider ? { emailProvider: results.emailProvider } : {}),
      waSent: results.waSent,
      waFallbackUsed: results.waFallbackUsed,
      waProviders: results.waProviders,
      pushSent: results.pushSent,
      ...(results.pushProvider ? { pushProvider: results.pushProvider } : {}),
      stoppedEarly: results.stoppedEarly,
      ...(results.emailSkippedReason ? { emailSkippedReason: results.emailSkippedReason } : {}),
      driversOnline: eligibleDrivers.length,
      waTargets: waRecipients.length,
      ...(results.errors.length ? { warnings: results.errors } : {})
    });
  } catch (err) {
    await logEvent('error', 'notify-order', err?.message || 'Internal error', {
      orderId: order?.id || 'unknown'
    });
    await captureApiException(err, { route: '/api/notify-order', orderId: order?.id || 'unknown' });
    return res.status(500).json({ error: err?.message || 'Internal error' });
  }
}
