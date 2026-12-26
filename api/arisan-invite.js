/**
 * Vercel Serverless Function: kirim undangan link grup WhatsApp Arisan secara otomatis
 * ke semua anggota (atau tes ke nomor Admin sendiri) via JadibotWA REST API v1.
 *
 * Keamanan:
 *   - Wajib Authorization: Bearer <supabase_access_token>
 *   - Hanya user dengan profiles.role = 'admin' yang boleh memanggil endpoint ini
 *   - Link grup wajib format resmi https://chat.whatsapp.com/<inviteCode>
 *   - Maksimal 50 penerima per request + jeda 600ms antar DM agar aman dari pembatasan WA
 */

const WA_GROUP_LINK_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,48}(\?.*)?$/i;
const GROUP_ID_RE = /^[a-z0-9_-]{3,80}$/i;
const MAX_RECIPIENTS = 50;
const SEND_DELAY_MS = 600;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function formatShortName(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return 'Anggota';
  return clean.split(/\s+/)[0].slice(0, 32);
}

function buildInviteMessage({ name, title, groupLink }) {
  return [
    `Halo ${formatShortName(name)}!`,
    '',
    `Kamu terdaftar di *${String(title || 'Grup Arisan Nesstip').trim()}*.`,
    'Silakan bergabung ke grup WhatsApp arisan lewat link berikut:',
    groupLink,
    '',
    '_Ini adalah pesan otomatis via bot Nesstip._'
  ].join('\n');
}

async function verifyAdminCaller(req, supabaseUrl, serviceKey, anonKey) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Sesi login tidak ditemukan. Muat ulang halaman lalu coba lagi.' };
  }

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: anonKey || serviceKey,
      Authorization: `Bearer ${token}`
    }
  });
  if (!userRes.ok) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid atau sudah berakhir.' };
  }
  const authUser = await userRes.json().catch(() => null);
  if (!authUser?.id) {
    return { ok: false, status: 401, error: 'Gagal memverifikasi akun.' };
  }

  const profRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,role,phone,full_name&limit=1`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    }
  );
  if (!profRes.ok) {
    return { ok: false, status: 500, error: 'Gagal memeriksa hak akses admin.' };
  }
  const rows = (await profRes.json().catch(() => [])) || [];
  const caller = rows[0];
  if (!caller || caller.role !== 'admin') {
    return { ok: false, status: 403, error: 'Khusus akun Admin yang dapat mengirim undangan grup WA.' };
  }

  return { ok: true, caller };
}

async function sendViaJadibotWa({ apiKey, numberId, to, message }) {
  const payload = { to, message };
  if (numberId) payload.number_id = numberId;

  const upstream = await fetch('https://api.jadibotwa.xyz/api/v1/messages/send-text', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey
    },
    body: JSON.stringify(payload),
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
      ? AbortSignal.timeout(8000)
      : undefined
  });

  if (!upstream.ok) {
    return { ok: false, status: upstream.status };
  }
  const json = await upstream.json().catch(() => ({}));
  return { ok: json?.success !== false, status: upstream.status };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const apiKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const numberId = (process.env.JADIBOTWA_NUMBER_ID || '').trim();

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ ok: false, error: 'Konfigurasi Supabase server belum lengkap.' });
  }
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'Env JADIBOTWA_API_KEY belum terpasang di server.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const groupId = String(body?.groupId || '').trim();
  const groupLink = String(body?.groupLink || '').trim();
  const fallbackTitle = String(body?.title || '').trim().slice(0, 100);
  const testOnly = Boolean(body?.testOnly);

  if (!GROUP_ID_RE.test(groupId)) {
    return res.status(400).json({ ok: false, error: 'ID grup arisan tidak valid.' });
  }
  if (!WA_GROUP_LINK_RE.test(groupLink)) {
    return res.status(400).json({
      ok: false,
      error: 'Link grup harus link undangan resmi WhatsApp (contoh: https://chat.whatsapp.com/...).'
    });
  }

  const auth = await verifyAdminCaller(req, supabaseUrl, serviceKey, anonKey);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, error: auth.error });
  }

  // Mode tes: kirim 1 pesan saja ke nomor WA Admin sendiri
  if (testOnly) {
    const adminPhone = normalizeIdPhone(auth.caller.phone);
    if (!adminPhone || !adminPhone.startsWith('628')) {
      return res.status(400).json({ ok: false, error: 'Nomor WA Admin belum valid. Lengkapi di menu Profil dulu.' });
    }
    const msg = buildInviteMessage({
      name: auth.caller.full_name || 'Admin',
      title: fallbackTitle || 'Arisan Nesstip (Tes)',
      groupLink
    });
    const sendRes = await sendViaJadibotWa({ apiKey, numberId, to: adminPhone, message: msg }).catch(() => ({ ok: false }));
    if (!sendRes.ok) {
      return res.status(502).json({ ok: false, error: 'Gagal mengirim pesan tes via bot WhatsApp.' });
    }
    return res.status(200).json({ ok: true, testOnly: true, sent: 1, failed: 0, skippedNoPhone: 0, total: 1 });
  }

  // Ambil metadata grup (best-effort)
  let groupTitle = fallbackTitle || 'Grup Arisan Nesstip';
  const groupRes = await fetch(
    `${supabaseUrl}/rest/v1/arisan_groups?id=eq.${encodeURIComponent(groupId)}&select=id,title&limit=1`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    }
  );
  if (groupRes.ok) {
    const gRows = (await groupRes.json().catch(() => [])) || [];
    if (gRows[0]?.title) groupTitle = gRows[0].title;
    // Best-effort simpan wa_group_link jika kolom migrate_v24 sudah aktif
    await fetch(
      `${supabaseUrl}/rest/v1/arisan_groups?id=eq.${encodeURIComponent(groupId)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ wa_group_link: groupLink, updated_at: new Date().toISOString() })
      }
    ).catch(() => {});
  }

  // Ambil daftar anggota aktif
  const memRes = await fetch(
    `${supabaseUrl}/rest/v1/arisan_members?group_id=eq.${encodeURIComponent(groupId)}&status=neq.removed&select=user_id,member_name&limit=${MAX_RECIPIENTS}`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    }
  );
  if (!memRes.ok) {
    return res.status(500).json({ ok: false, error: 'Gagal membaca daftar anggota arisan. Pastikan migrate_v23 sudah dijalankan.' });
  }
  const members = (await memRes.json().catch(() => [])) || [];
  if (members.length === 0) {
    return res.status(400).json({ ok: false, error: 'Belum ada anggota aktif di grup arisan ini.' });
  }

  const userIds = Array.from(new Set(members.map((m) => m.user_id).filter(Boolean)));
  const phoneMap = new Map();
  if (userIds.length > 0) {
    const inFilter = userIds.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
    const profRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=in.(${encodeURIComponent(inFilter)})&select=id,phone,full_name`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
    if (profRes.ok) {
      const pRows = (await profRes.json().catch(() => [])) || [];
      for (const row of pRows) {
        if (row?.id) phoneMap.set(row.id, row);
      }
    }
  }

  const seenPhones = new Set();
  const recipients = [];
  let skippedNoPhone = 0;

  for (const m of members) {
    const prof = phoneMap.get(m.user_id);
    const intl = normalizeIdPhone(prof?.phone);
    if (!intl || !intl.startsWith('628')) {
      skippedNoPhone += 1;
      continue;
    }
    if (seenPhones.has(intl)) continue;
    seenPhones.add(intl);
    recipients.push({
      to: intl,
      name: m.member_name || prof?.full_name || 'Anggota'
    });
  }

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < recipients.length; i += 1) {
    const r = recipients[i];
    const message = buildInviteMessage({
      name: r.name,
      title: groupTitle,
      groupLink
    });
    const out = await sendViaJadibotWa({ apiKey, numberId, to: r.to, message }).catch(() => ({ ok: false }));
    if (out.ok) sent += 1;
    else failed += 1;

    if (i < recipients.length - 1) {
      await sleep(SEND_DELAY_MS);
    }
  }

  return res.status(200).json({
    ok: true,
    sent,
    failed,
    skippedNoPhone,
    total: members.length
  });
}
