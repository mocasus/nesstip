import crypto from 'node:crypto';

/**
 * Vercel Serverless Function: Handler STOP / Opt-out Pengingat (Email & WhatsApp).
 *
 * 1) GET /api/reminder-stop?u=<profile_id>&t=<hmac>[&undo=1]
 *    - Klik 1x dari link Email atau DM WA untuk mematikan (atau mengaktifkan ulang)
 *      reminder otomatis pada profiles.reminder_opt_out secara aman dengan HMAC-SHA256.
 * 2) POST /api/reminder-stop
 *    - Webhook balasan WA masuk (JadibotWA / WACatalyst / Fonnte / Relay Hub).
 *    - Jika isi pesan mengandung kata STOP / BERHENTI / UNSUB, langsung set
 *      profiles.reminder_opt_out = true berdasarkan nomor pengirim.
 */

const STOP_WORD_RE = /\b(stop|berhenti|unsub|unsubscribe|nonaktifkan|jangan\s+kirim|matiin)\b/i;

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function signReminderStopToken(userId, secret) {
  return crypto
    .createHmac('sha256', `nesstip-stop:${secret}`)
    .update(String(userId || ''))
    .digest('base64url')
    .slice(0, 24);
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function renderHtmlPage({ ok, optedOut, title, message, undoUrl = '', siteUrl = 'https://nesstip.my.id' }) {
  const accent = ok ? (optedOut ? '#0a3566' : '#059669') : '#e11d48';
  const badge = ok ? (optedOut ? 'Pengingat Dinonaktifkan' : 'Pengingat Diaktifkan') : 'Tautan Tidak Valid';
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title} · Nesstip</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f4f7fb;font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;color:#022638}
    .card{width:100%;max-width:440px;background:#fff;border:1px solid #e2e8f0;border-radius:24px;padding:32px 26px;text-align:center;box-shadow:0 20px 50px -24px rgba(10,53,102,.18)}
    .badge{display:inline-block;background:${accent};color:#f7ca14;font-size:11px;font-weight:800;letter-spacing:.03em;padding:5px 12px;border-radius:999px;margin-bottom:14px}
    h1{margin:0 0 10px;font-size:22px;font-weight:800;letter-spacing:-.02em}
    p{margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569}
    .btn{display:inline-block;width:100%;padding:12px 20px;border-radius:12px;background:#0a3566;color:#f7ca14;font-size:14px;font-weight:800;text-decoration:none;margin-bottom:10px}
    .btn-sec{display:inline-block;width:100%;padding:10px 20px;border-radius:12px;background:#f1f5f9;color:#0a3566;font-size:13px;font-weight:700;text-decoration:none}
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${badge}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a class="btn" href="${siteUrl}">Kembali ke Nesstip</a>
    ${undoUrl ? `<a class="btn-sec" href="${undoUrl}">${optedOut ? 'Batalkan — aktifkan pengingat lagi' : 'Matikan pengingat lagi'}</a>` : ''}
  </div>
</body>
</html>`;
}

async function sendOptionalWaAck(phone, message) {
  const jadibotwaKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const jadibotwaNumberId = (process.env.JADIBOTWA_NUMBER_ID || '').trim();
  const wacatalystKey = (process.env.WACATALYST_API_KEY || '').trim();
  const wacatalystSender = normalizeIdPhone(process.env.WACATALYST_SENDER || '');
  const fonnteToken = (process.env.FONNTE_TOKEN || '').trim();

  if (jadibotwaKey) {
    const r = await fetch('https://api.jadibotwa.xyz/api/v1/messages/send-text', {
      method: 'POST',
      headers: { 'X-API-Key': jadibotwaKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: phone, message, ...(jadibotwaNumberId ? { number_id: jadibotwaNumberId } : {}) }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
    }).catch(() => null);
    if (r?.ok) return;
  }
  if (wacatalystKey && wacatalystSender) {
    const r = await fetch('https://api.cadinus.com/api/v1/send/text', {
      method: 'POST',
      headers: { 'x-api-key': wacatalystKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, sender: wacatalystSender, message }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
    }).catch(() => null);
    if (r?.ok) return;
  }
  if (fonnteToken) {
    await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: { Authorization: fonnteToken },
      body: new URLSearchParams({ target: phone, message, countryCode: '62' }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
    }).catch(() => null);
  }
}

export default async function handler(req, res) {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const stopSecret = (process.env.REMINDER_STOP_SECRET || serviceKey || '').trim();
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').trim().replace(/\/+$/, '');

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ ok: false, error: 'Server config incomplete.' });
  }

  // 1) GET: 1-click unsubscribe / re-subscribe link from Email or WA
  if (req.method === 'GET') {
    const userId = String(req.query?.u || '').trim();
    const token = String(req.query?.t || '').trim();
    const undo = String(req.query?.undo || '') === '1';

    if (!userId || !token || !safeEqual(token, signReminderStopToken(userId, stopSecret))) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(400).send(renderHtmlPage({
        ok: false,
        optedOut: false,
        title: 'Link tidak valid',
        message: 'Tautan berhenti langganan tidak cocok atau sudah rusak. Kamu tetap bisa mengubah pengaturan ini di menu Profil Nesstip.',
        siteUrl
      }));
    }

    const nextOptOut = !undo;
    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          reminder_opt_out: nextOptOut,
          updated_at: new Date().toISOString()
        })
      }
    );

    if (!patchRes.ok) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(500).send(renderHtmlPage({
        ok: false,
        optedOut: false,
        title: 'Gagal memperbarui status',
        message: 'Terjadi gangguan sementara saat menyimpan preferensimu. Coba lagi sebentar atau ubah dari menu Profil Nesstip.',
        siteUrl
      }));
    }

    const undoUrl = `${siteUrl}/api/reminder-stop?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(token)}${nextOptOut ? '&undo=1' : ''}`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(renderHtmlPage({
      ok: true,
      optedOut: nextOptOut,
      title: nextOptOut ? 'Berhasil berhenti pengingat' : 'Pengingat diaktifkan kembali',
      message: nextOptOut
        ? 'Akunmu tidak akan lagi menerima email maupun DM WhatsApp pengingat dari Nesstip. Kamu tetap bisa memakai Anjem/Jastip seperti biasa.'
        : 'Akunmu sekarang kembali menerima info & pengingat berkala dari Nesstip.',
      undoUrl,
      siteUrl
    }));
  }

  // 2) POST: Inbound WhatsApp Webhook (parses "STOP" / "BERHENTI" replies automatically!)
  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        const params = new URLSearchParams(body);
        body = Object.fromEntries(params.entries());
      }
    }
    const rawMsg = String(
      body?.message ||
      body?.text ||
      body?.body ||
      body?.msg ||
      body?.data?.message ||
      body?.data?.text ||
      body?.data?.body ||
      ''
    ).trim();
    const rawFrom = String(
      body?.sender ||
      body?.from ||
      body?.phone ||
      body?.number ||
      body?.data?.from ||
      body?.data?.sender ||
      body?.data?.phone ||
      ''
    ).split('@')[0];

    const phone = normalizeIdPhone(rawFrom);
    if (!phone || !STOP_WORD_RE.test(rawMsg)) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    const localPhone = phone.startsWith('62') ? `0${phone.slice(2)}` : phone;
    const profRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?or=(phone.eq.${encodeURIComponent(phone)},phone.eq.${encodeURIComponent(localPhone)},phone.eq.${encodeURIComponent('+' + phone)})&select=id,phone,full_name&limit=10`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    const matches = profRes.ok ? ((await profRes.json().catch(() => [])) || []) : [];

    // Fallback: match digits safely if stored with dashes/spaces (e.g. 0812-3456-7890)
    let matchedIds = matches.map((m) => m.id).filter(Boolean);
    if (matchedIds.length === 0) {
      const scanRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?phone=ilike.*${encodeURIComponent(phone.slice(-8))}*&select=id,phone&limit=15`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const scanRows = scanRes.ok ? ((await scanRes.json().catch(() => [])) || []) : [];
      matchedIds = scanRows
        .filter((row) => normalizeIdPhone(row.phone) === phone)
        .map((row) => row.id);
    }

    if (matchedIds.length === 0) {
      return res.status(200).json({ ok: true, optedOut: false, reason: 'Nomor tidak ditemukan di profil.' });
    }

    const inFilter = matchedIds.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
    await fetch(`${supabaseUrl}/rest/v1/profiles?id=in.(${encodeURIComponent(inFilter)})`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        reminder_opt_out: true,
        updated_at: new Date().toISOString()
      })
    });

    await sendOptionalWaAck(
      phone,
      'Sip, pengingat Nesstip untuk nomormu sudah *dinonaktifkan*. Kamu tidak akan menerima DM pengingat lagi. Terima kasih!'
    );

    return res.status(200).json({ ok: true, optedOut: true, count: matchedIds.length });
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
