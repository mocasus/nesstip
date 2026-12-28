/**
 * Vercel Serverless Function: Pengingat (re-engagement) aman untuk pengguna terdaftar
 * yang BELUM membuat order Anjem/Jastip dalam N hari terakhir (default 3 hari).
 *
 * Mendukung 2 channel:
 *   1) Email via Resend (batch maks 100/klik — aman dalam kuota gratis 100/hari)
 *   2) DM WhatsApp via failover (relay / jadibotwa / wacatalyst / fonnte)
 *      dengan batas ketat anti-blokir (maks 25/klik, default 15), jeda acak 0.7–1.4 dtk,
 *      serta 5 variasi kalimat natural agar tidak terdeteksi broadcast spam.
 *
 * Keamanan:
 *   - Wajib Authorization: Bearer <supabase_access_token>
 *   - Hanya profiles.role = 'admin' yang boleh memanggil endpoint ini
 *   - Mengabaikan akun admin, akun suspend/banned, dan reminder_opt_out = true
 *   - Mencatat reminder_email_sent_at / reminder_wa_sent_at agar TIDAK dobel kirim
 */

import { signReminderStopToken } from './reminder-stop.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_EMAIL_BATCH = 100;
const MAX_WA_BATCH = 25;
const SAFETY_RUNTIME_MS = 46_000;

function buildStopUrl(siteUrl, userId, secret) {
  if (!userId || !secret) return siteUrl;
  const sig = signReminderStopToken(userId, secret);
  return `${siteUrl}/api/reminder-stop?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(sig)}`;
}

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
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

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function maskEmail(email) {
  const [user, dom] = String(email || '').split('@');
  if (!dom) return '';
  const show = user.slice(0, 2);
  return `${show}***@${dom}`;
}

function maskPhone(phone) {
  const p = String(phone || '');
  if (p.length < 8) return p;
  return `${p.slice(0, 5)}****${p.slice(-3)}`;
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

function buildWaMessage({ name, days, siteUrl, customNote, variantIdx, stopUrl = '' }) {
  const nm = firstName(name);
  const noteLine = String(customNote || '').trim().slice(0, 180);
  const templates = [
    [
      `Halo ${nm}, apa kabar?`,
      `Udah lebih dari ${days} hari nih belum pakai Anjem/Jastip di *Nesstip*.`,
      noteLine || 'Lagi mager keluar kos atau buru-buru ke kampus? Driver UNNES siap bantu antar atau titip beli kapan aja.',
      `Cek langsung: ${siteUrl}`
    ],
    [
      `Hai ${nm}!`,
      `Sekadar ngingetin, di *Nesstip* sekarang makin praktis — QRIS dinamis aman, kontak WA aktif setelah order diambil, dan bisa cek driver yang lagi online langsung di beranda.`,
      noteLine || 'Kalau butuh anjem kuliah atau jastip makan, langsung order aja ya.',
      siteUrl
    ],
    [
      `Halo ${nm}, semoga harimu lancar!`,
      `Kangen nih udah ${days}+ hari belum lihat orderanmu di *Nesstip* Sekaran.`,
      noteLine || 'Butuh titip kopi, makan, atau anjem antar gedung/kos? Tinggal klik di bawah:',
      siteUrl
    ],
    [
      `Hai ${nm}, info singkat dari *Nesstip*!`,
      `Buat ${days} hari terakhir kamu belum cobain Anjem/Jastip lagi.`,
      noteLine || 'Tenang, tarif tetap ramah mahasiswa (anjem mulai Rp7rb, jastip mulai Rp6rb, 0% potongan driver).',
      `Buka di sini: ${siteUrl}`
    ],
    [
      `Halo ${nm}!`,
      `Kalau nanti sore atau besok lagi malas keluar atau kehujanan di sekitar UNNES, ingat *Nesstip* siap bantu anjem & jastip ya.`,
      noteLine || 'Driver online langsung muncul paling atas di beranda.',
      siteUrl
    ]
  ];
  const chosen = templates[Math.abs(variantIdx) % templates.length];
  const footer = stopUrl
    ? `_Balas "STOP" atau klik untuk berhenti pengingat: ${stopUrl}_`
    : '_Balas "STOP" atau matikan pengingat di menu Profil Nesstip._';
  return `${chosen.join('\n\n')}\n\n${footer}`;
}

function buildEmailHtml({ name, days, siteUrl, customNote, stopUrl = '' }) {
  const nm = escHtml(firstName(name));
  const noteBlock = String(customNote || '').trim()
    ? `<div style="background:#fffdf2;border:1px solid #f7ca14;border-radius:12px;padding:12px 14px;margin:14px 0;font-size:13px;color:#5c4500"><strong>Info terbaru:</strong> ${escHtml(customNote.trim().slice(0, 260))}</div>`
    : '';
  const unsubLine = stopUrl
    ? `Tidak ingin menerima pengingat lagi? <a href="${escHtml(stopUrl)}" style="color:#0a3566;font-weight:700;text-decoration:underline">Berhenti pengingat (1 klik)</a>.`
    : 'Tidak ingin menerima pengingat lagi? Matikan di menu Profil Nesstip.';
  return `
    <div style="font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;background:#f4f7fb;padding:20px">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;color:#022638">
        <div style="background:#0a3566;padding:20px 24px;color:#ffffff">
          <div style="display:inline-block;background:#f7ca14;color:#022638;font-weight:800;font-size:11px;letter-spacing:0.03em;padding:3px 10px;border-radius:999px;margin-bottom:8px">
            Nesstip · Kampus UNNES
          </div>
          <h1 style="margin:0;font-size:20px;font-weight:800;line-height:1.3">
            Hai ${nm}, butuh Anjem atau Jastip hari ini?
          </h1>
        </div>
        <div style="padding:22px 24px;font-size:14px;line-height:1.65;color:#334155">
          <p style="margin:0 0 12px">
            Sudah lebih dari <strong>${days} hari</strong> nih kamu belum memakai layanan <strong>Anjem</strong> atau <strong>Jastip</strong> di Nesstip.
          </p>
          <p style="margin:0 0 12px">
            Sekarang beranda langsung mengutamakan <strong>driver yang sedang online</strong>, pembayaran jastip <strong>QRIS dinamis</strong> lebih aman (terkunci sampai total belanja diisi driver), dan nomor WA muncul dua arah begitu order diambil.
          </p>
          ${noteBlock}
          <div style="margin:20px 0 18px">
            <a href="${escHtml(siteUrl)}" style="display:inline-block;background:#0a3566;color:#f7ca14;text-decoration:none;font-weight:800;font-size:14px;padding:12px 24px;border-radius:12px">
              Buka Nesstip Sekarang &rarr;
            </a>
          </div>
          <p style="margin:0;padding-top:14px;border-top:1px solid #f1f5f9;font-size:11px;color:#64748b;line-height:1.55">
            Tarif ramah mahasiswa — Anjem mulai Rp 7.000, Jastip mulai Rp 6.000 (0% potongan untuk driver).<br/>
            ${unsubLine}
          </p>
        </div>
      </div>
    </div>
  `;
}

async function verifyAdminCaller(req, supabaseUrl, serviceKey, anonKey) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Sesi login tidak ditemukan. Muat ulang halaman lalu coba lagi.' };
  }
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey || serviceKey, Authorization: `Bearer ${token}` }
  });
  if (!userRes.ok) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid atau sudah berakhir.' };
  }
  const authUser = await userRes.json().catch(() => null);
  if (!authUser?.id) return { ok: false, status: 401, error: 'Gagal memverifikasi akun.' };

  const profRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,role,phone,email,full_name&limit=1`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
  );
  if (!profRes.ok) return { ok: false, status: 500, error: 'Gagal memeriksa hak akses admin.' };
  const [caller] = (await profRes.json().catch(() => [])) || [];
  if (!caller || caller.role !== 'admin') {
    return { ok: false, status: 403, error: 'Khusus akun Admin yang dapat mengirim pengingat pengguna.' };
  }
  return { ok: true, caller };
}

async function fetchAllProfiles(supabaseUrl, serviceKey) {
  const hasNewCols = { ok: true };
  const rows = [];
  const pageSize = 1000;
  let offset = 0;

  while (offset < 5000) {
    const selectCols = hasNewCols.ok
      ? 'id,email,phone,full_name,role,suspended_until,reminder_email_sent_at,reminder_wa_sent_at,reminder_opt_out'
      : 'id,email,phone,full_name,role,suspended_until';
    const r = await fetch(
      `${supabaseUrl}/rest/v1/profiles?select=${selectCols}&order=created_at.desc&limit=${pageSize}&offset=${offset}`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    if (!r.ok) {
      if (hasNewCols.ok && offset === 0) {
        hasNewCols.ok = false;
        continue;
      }
      throw new Error(`Gagal membaca daftar profil (HTTP ${r.status}).`);
    }
    const page = (await r.json().catch(() => [])) || [];
    rows.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }
  return { rows, hasTrackingColumns: hasNewCols.ok };
}

async function fetchActiveCustomerIds(supabaseUrl, serviceKey, days) {
  const sinceIso = new Date(Date.now() - days * 86_400_000).toISOString();
  const activeIds = new Set();
  const pageSize = 1000;
  let offset = 0;

  while (offset < 5000) {
    const url =
      `${supabaseUrl}/rest/v1/orders?service_type=in.(anjem,jastip)&created_at=gte.${encodeURIComponent(sinceIso)}` +
      `&select=customer_id&limit=${pageSize}&offset=${offset}`;
    const r = await fetch(url, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
    if (!r.ok) break;
    const page = (await r.json().catch(() => [])) || [];
    for (const row of page) {
      if (row?.customer_id) activeIds.add(row.customer_id);
    }
    if (page.length < pageSize) break;
    offset += pageSize;
  }
  return activeIds;
}

async function sendResendBatch({ resendKey, brevoKey, brevoSender, fromEmail, items, days, siteUrl, customNote, stopSecret }) {
  const prepared = items.map((u) => ({
    email: u.email,
    subject: `${firstName(u.full_name)}, butuh Anjem atau Jastip di UNNES hari ini?`,
    html: buildEmailHtml({
      name: u.full_name,
      days,
      siteUrl,
      customNote,
      stopUrl: buildStopUrl(siteUrl, u.id, stopSecret)
    })
  }));

  let resendErr = null;
  if (resendKey) {
    try {
      const payload = prepared.map((p) => ({
        from: fromEmail,
        to: [p.email],
        subject: p.subject,
        html: p.html
      }));
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return {
          ok: true,
          provider: 'resend',
          count: Array.isArray(data?.data) ? data.data.length : items.length
        };
      }
      const txt = await res.text().catch(() => '');
      resendErr = new Error(`Resend HTTP ${res.status}: ${txt.slice(0, 180)}`);
    } catch (err) {
      resendErr = err;
    }
  }

  // Fallback otomatis ke Brevo (noreply@nesstip.my.id) bila Resend gagal / kuota habis / belum diset
  if (brevoKey) {
    const settled = await Promise.allSettled(
      prepared.map(async (p) => {
        const brRes = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoKey,
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            sender: { name: 'Nesstip UNNES', email: brevoSender || 'noreply@nesstip.my.id' },
            to: [{ email: p.email }],
            subject: p.subject,
            htmlContent: p.html
          })
        });
        if (!brRes.ok) {
          const txt = await brRes.text().catch(() => '');
          throw new Error(`Brevo HTTP ${brRes.status}: ${txt.slice(0, 160)}`);
        }
        return true;
      })
    );
    const sent = settled.filter((s) => s.status === 'fulfilled').length;
    if (sent > 0) {
      return { ok: true, provider: 'brevo', count: sent, fallbackUsed: Boolean(resendKey) };
    }
    const firstFail = settled.find((s) => s.status === 'rejected');
    throw new Error(firstFail?.reason?.message || resendErr?.message || 'Gagal kirim via Resend & Brevo.');
  }

  throw resendErr || new Error('Env RESEND_API_KEY / BREVO_API_KEY belum terpasang di Vercel.');
}

async function sendWaWithFailover(phone, message, providers, dedupeKey) {
  const relayUrl = (process.env.WA_RELAY_URL || '').trim().replace(/\/+$/, '');
  const relayKey = (process.env.WA_RELAY_KEY || '').trim();
  const jadibotwaKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const jadibotwaNumberId = (process.env.JADIBOTWA_NUMBER_ID || '').trim();
  const wacatalystKey = (process.env.WACATALYST_API_KEY || '').trim();
  const wacatalystSender = normalizeIdPhone(process.env.WACATALYST_SENDER || '');
  const fonnteToken = (process.env.FONNTE_TOKEN || '').trim();

  let lastErr = 'Tidak ada provider WA aktif.';
  for (const provider of providers) {
    try {
      if (provider === 'relay') {
        const r = await fetch(`${relayUrl}/api/wa/send-text`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(relayKey ? { 'X-Relay-Key': relayKey } : {})
          },
          body: JSON.stringify({ to: phone, message, dedupe_id: dedupeKey }),
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
        });
        if (!r.ok) throw new Error(`Relay HTTP ${r.status}`);
        const j = await r.json().catch(() => ({}));
        if (j?.success === false) throw new Error(j.error || 'Relay gagal');
        return { ok: true, provider: j?.provider || 'relay' };
      }
      if (provider === 'jadibotwa') {
        const r = await fetch('https://api.jadibotwa.xyz/api/v1/messages/send-text', {
          method: 'POST',
          headers: { 'X-API-Key': jadibotwaKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: phone,
            message,
            ...(jadibotwaNumberId ? { number_id: jadibotwaNumberId } : {})
          }),
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
        });
        if (!r.ok) throw new Error(`JadibotWA HTTP ${r.status}`);
        const j = await r.json().catch(() => ({}));
        if (j?.success === false) throw new Error(j.error || j.message || 'JadibotWA gagal');
        return { ok: true, provider: 'jadibotwa' };
      }
      if (provider === 'wacatalyst') {
        const r = await fetch('https://api.cadinus.com/api/v1/send/text', {
          method: 'POST',
          headers: { 'x-api-key': wacatalystKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, sender: wacatalystSender, message }),
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
        });
        if (!r.ok) throw new Error(`WACatalyst HTTP ${r.status}`);
        const j = await r.json().catch(() => ({}));
        if (j?.status === 'error' || j?.success === false) throw new Error(j.message || 'WACatalyst gagal');
        return { ok: true, provider: 'wacatalyst' };
      }
      if (provider === 'fonnte') {
        const form = new URLSearchParams({ target: phone, message, countryCode: '62' });
        const r = await fetch('https://api.fonnte.com/send', {
          method: 'POST',
          headers: { Authorization: fonnteToken },
          body: form,
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
        });
        if (!r.ok) throw new Error(`Fonnte HTTP ${r.status}`);
        const j = await r.json().catch(() => ({}));
        if (j?.status === false) throw new Error(j.reason || 'Fonnte gagal');
        return { ok: true, provider: 'fonnte' };
      }
    } catch (err) {
      lastErr = err?.message || String(err);
    }
  }
  return { ok: false, error: lastErr };
}

async function markReminderSent(supabaseUrl, serviceKey, ids, column) {
  if (!ids.length) return;
  const now = new Date().toISOString();
  const chunks = [];
  for (let i = 0; i < ids.length; i += 80) chunks.push(ids.slice(i, i + 80));
  for (const chunk of chunks) {
    const inFilter = chunk.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
    await fetch(`${supabaseUrl}/rest/v1/profiles?id=in.(${encodeURIComponent(inFilter)})`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ [column]: now })
    }).catch(() => {});
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const stopSecret = (process.env.REMINDER_STOP_SECRET || serviceKey || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  const brevoSender = (process.env.BREVO_FROM_EMAIL || 'noreply@nesstip.my.id').trim();
  const fromEmail = (process.env.NOTIFY_FROM_EMAIL || 'Nesstip UNNES <onboarding@resend.dev>').trim();
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').trim().replace(/\/+$/, '');
  const waProviders = getWaProviderOrder();

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ ok: false, error: 'Konfigurasi Supabase server belum lengkap.' });
  }

  const auth = await verifyAdminCaller(req, supabaseUrl, serviceKey, anonKey);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, error: auth.error });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const action = String(body?.action || 'preview').trim().toLowerCase();
  const channel = String(body?.channel || 'email').trim().toLowerCase() === 'wa' ? 'wa' : 'email';
  const days = Math.max(1, Math.min(60, Math.round(Number(body?.days) || 3)));
  const cooldownDays = Math.max(
    1,
    Math.min(60, Math.round(Number(body?.cooldownDays) || (channel === 'wa' ? 14 : 7)))
  );
  const customNote = String(body?.customNote || '').trim().slice(0, 260);
  const requestedLimit = Math.round(Number(body?.limit) || (channel === 'wa' ? 15 : 50));
  const limit =
    channel === 'wa'
      ? Math.max(1, Math.min(MAX_WA_BATCH, requestedLimit))
      : Math.max(1, Math.min(MAX_EMAIL_BATCH, requestedLimit));

  // Mode tes: kirim 1 email / 1 DM WA ke akun Admin sendiri
  if (action === 'test') {
    if (channel === 'email') {
      if (!resendKey && !brevoKey) {
        return res.status(400).json({ ok: false, error: 'Env RESEND_API_KEY / BREVO_API_KEY belum terpasang di Vercel.' });
      }
      if (!auth.caller.email) {
        return res.status(400).json({ ok: false, error: 'Email admin tidak ditemukan.' });
      }
      try {
        const sentRes = await sendResendBatch({
          resendKey,
          brevoKey,
          brevoSender,
          fromEmail,
          items: [{ id: auth.caller.id, email: auth.caller.email, full_name: auth.caller.full_name || 'Admin' }],
          days,
          siteUrl,
          customNote,
          stopSecret
        });
        return res.status(200).json({
          ok: true,
          action: 'test',
          channel: 'email',
          provider: sentRes.provider,
          sent: sentRes.count,
          target: maskEmail(auth.caller.email)
        });
      } catch (err) {
        return res.status(502).json({ ok: false, error: err?.message || 'Gagal kirim email tes.' });
      }
    }

    if (waProviders.length === 0) {
      return res.status(400).json({ ok: false, error: 'Belum ada provider WA aktif (JADIBOTWA / WACATALYST / FONNTE / WA_RELAY).' });
    }
    const adminPhone = normalizeIdPhone(auth.caller.phone);
    if (!adminPhone || !adminPhone.startsWith('628')) {
      return res.status(400).json({ ok: false, error: 'Nomor WA Admin belum valid. Lengkapi di menu Profil dulu.' });
    }
    const msg = buildWaMessage({
      name: auth.caller.full_name || 'Admin',
      days,
      siteUrl,
      customNote,
      variantIdx: Math.floor(Math.random() * 5),
      stopUrl: buildStopUrl(siteUrl, auth.caller.id, stopSecret)
    });
    const out = await sendWaWithFailover(adminPhone, msg, waProviders, `remtest:${Date.now()}`);
    if (!out.ok) {
      return res.status(502).json({ ok: false, error: out.error || 'Gagal kirim DM WA tes.' });
    }
    return res.status(200).json({ ok: true, action: 'test', channel: 'wa', sent: 1, provider: out.provider, target: maskPhone(adminPhone) });
  }

  // Ambil profil + order aktif N hari terakhir
  const [{ rows: allProfiles, hasTrackingColumns }, activeIds] = await Promise.all([
    fetchAllProfiles(supabaseUrl, serviceKey),
    fetchActiveCustomerIds(supabaseUrl, serviceKey, days)
  ]);

  const nowMs = Date.now();
  const cooldownMs = cooldownDays * 86_400_000;
  const emailCoolMs = Math.max(1, Math.min(60, Number(body?.emailCooldownDays) || 7)) * 86_400_000;
  const waCoolMs = Math.max(1, Math.min(60, Number(body?.waCooldownDays) || 14)) * 86_400_000;

  const optedOutCount = allProfiles.filter((p) => p?.reminder_opt_out === true).length;

  const nonAdminActivePool = allProfiles.filter((p) => {
    if (!p || p.role === 'admin') return false;
    if (p.reminder_opt_out === true) return false;
    if (p.suspended_until && new Date(p.suspended_until).getTime() > nowMs) return false;
    if (activeIds.has(p.id)) return false;
    return true;
  });

  const sentMsOf = (val) => {
    if (!val) return 0; // NULLS FIRST -> akun belum pernah dikirimi SELALU diprioritaskan!
    const t = new Date(val).getTime();
    return Number.isFinite(t) ? t : 0;
  };

  const eligibleEmail = nonAdminActivePool
    .filter((p) => {
      if (!p.email || !p.email.includes('@')) return false;
      const sentMs = sentMsOf(p.reminder_email_sent_at);
      if (sentMs > 0 && nowMs - sentMs < (channel === 'email' ? cooldownMs : emailCoolMs)) return false;
      return true;
    })
    .sort((a, b) => sentMsOf(a.reminder_email_sent_at) - sentMsOf(b.reminder_email_sent_at));

  const seenPhones = new Set();
  const eligibleWa = [];
  for (const p of nonAdminActivePool) {
    const intl = normalizeIdPhone(p.phone);
    if (!intl || !intl.startsWith('628')) continue;
    if (seenPhones.has(intl)) continue;
    const sentMs = sentMsOf(p.reminder_wa_sent_at);
    if (sentMs > 0 && nowMs - sentMs < (channel === 'wa' ? cooldownMs : waCoolMs)) continue;
    seenPhones.add(intl);
    eligibleWa.push({ ...p, _intlPhone: intl });
  }
  // Fair round-robin: akun yang BELUM PERNAH atau paling lama tidak dikirimi WA selalu dapat giliran duluan!
  eligibleWa.sort((a, b) => sentMsOf(a.reminder_wa_sent_at) - sentMsOf(b.reminder_wa_sent_at));

  const neverSentEmail = eligibleEmail.filter((p) => !p.reminder_email_sent_at).length;
  const neverSentWa = eligibleWa.filter((p) => !p.reminder_wa_sent_at).length;
  const remindedRecentEmail = nonAdminActivePool.filter((p) => {
    const s = sentMsOf(p.reminder_email_sent_at);
    return s > 0 && nowMs - s < (channel === 'email' ? cooldownMs : emailCoolMs);
  }).length;
  const remindedRecentWa = nonAdminActivePool.filter((p) => {
    const s = sentMsOf(p.reminder_wa_sent_at);
    return s > 0 && nowMs - s < (channel === 'wa' ? cooldownMs : waCoolMs);
  }).length;

  if (action === 'preview') {
    return res.status(200).json({
      ok: true,
      action: 'preview',
      days,
      hasTrackingColumns,
      resendReady: Boolean(resendKey),
      waProviders,
      stats: {
        totalProfiles: allProfiles.length,
        activeRecentCount: activeIds.size,
        inactiveTotal: nonAdminActivePool.length,
        optedOutCount,
        eligibleEmail: eligibleEmail.length,
        eligibleWa: eligibleWa.length,
        neverSentEmail,
        neverSentWa,
        remindedRecentEmail,
        remindedRecentWa
      },
      sample: (channel === 'wa' ? eligibleWa : eligibleEmail).slice(0, 8).map((u) => ({
        name: u.full_name || 'Pengguna',
        email: maskEmail(u.email),
        phone: u._intlPhone ? maskPhone(u._intlPhone) : u.phone ? maskPhone(normalizeIdPhone(u.phone)) : ''
      }))
    });
  }

  if (action !== 'send') {
    return res.status(400).json({ ok: false, error: 'Action tidak dikenali.' });
  }

  if (!hasTrackingColumns) {
    return res.status(400).json({
      ok: false,
      error: 'Kolom pelacak belum aktif — jalankan supabase/migrate_v31_reengagement_reminders.sql dulu agar tidak dobel kirim.'
    });
  }

  if (channel === 'email') {
    if (!resendKey && !brevoKey) {
      return res.status(400).json({ ok: false, error: 'Env RESEND_API_KEY / BREVO_API_KEY belum terpasang di Vercel.' });
    }
    const batch = eligibleEmail.slice(0, limit);
    if (batch.length === 0) {
      return res.status(200).json({ ok: true, channel: 'email', sent: 0, failed: 0, remaining: 0, message: 'Semua pengguna sudah aktif atau sudah diingatkan.' });
    }
    try {
      const sentRes = await sendResendBatch({ resendKey, brevoKey, brevoSender, fromEmail, items: batch, days, siteUrl, customNote, stopSecret });
      await markReminderSent(supabaseUrl, serviceKey, batch.map((u) => u.id), 'reminder_email_sent_at');
      return res.status(200).json({
        ok: true,
        channel: 'email',
        provider: sentRes.provider,
        sent: sentRes.count,
        failed: Math.max(0, batch.length - sentRes.count),
        remaining: Math.max(0, eligibleEmail.length - batch.length)
      });
    } catch (err) {
      return res.status(502).json({ ok: false, error: err?.message || 'Gagal mengirim batch email.' });
    }
  }

  // Channel: DM WhatsApp (ultra-safe anti-ban pacing + rotation + per-message tracking)
  if (waProviders.length === 0) {
    return res.status(400).json({ ok: false, error: 'Belum ada provider WA aktif di server.' });
  }
  const batch = eligibleWa.slice(0, limit);
  if (batch.length === 0) {
    return res.status(200).json({ ok: true, channel: 'wa', sent: 0, failed: 0, remaining: 0, message: 'Semua pengguna WA sudah aktif atau sudah diingatkan.' });
  }

  const startedAt = Date.now();
  const sentIds = [];
  const providerHits = {};
  let failed = 0;
  let stoppedEarly = false;

  for (let i = 0; i < batch.length; i += 1) {
    if (Date.now() - startedAt > SAFETY_RUNTIME_MS) {
      stoppedEarly = true;
      break;
    }
    const user = batch[i];
    const msg = buildWaMessage({
      name: user.full_name,
      days,
      siteUrl,
      customNote,
      variantIdx: i + Math.floor(Math.random() * 5),
      stopUrl: buildStopUrl(siteUrl, user.id, stopSecret)
    });
    const out = await sendWaWithFailover(
      user._intlPhone,
      msg,
      waProviders,
      `remwa:${user.id}:${new Date().toISOString().slice(0, 10)}`
    );
    if (out.ok) {
      sentIds.push(user.id);
      providerHits[out.provider] = (providerHits[out.provider] || 0) + 1;
    } else {
      failed += 1;
    }
    if (i < batch.length - 1) {
      const jitterMs = 700 + Math.floor(Math.random() * 700);
      await sleep(jitterMs);
    }
  }

  await markReminderSent(supabaseUrl, serviceKey, sentIds, 'reminder_wa_sent_at');

  return res.status(200).json({
    ok: true,
    channel: 'wa',
    sent: sentIds.length,
    failed,
    stoppedEarly,
    providerHits,
    remaining: Math.max(0, eligibleWa.length - sentIds.length)
  });
}
