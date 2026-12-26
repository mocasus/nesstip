/**
 * Vercel Serverless Function: verifikasi apakah nomor WhatsApp benar-benar terdaftar
 * menggunakan JadibotWA REST API v1 (/api/v1/numbers/check).
 *
 * Fail-open: jika env JADIBOTWA_API_KEY belum dipasang atau upstream lambat/error,
 * endpoint mengembalikan { ok: true, valid: true, exists: null, skipped: true }
 * agar pengguna asli tetap bisa mendaftar saat gateway sedang maintenance.
 */

const ID_MOBILE_LOCAL_RE = /^08(?:1[1-9]|2[1-3]|3[1-8]|5[1-35-9]|7[78]|8[1-9]|9[5-9])\d{6,9}$/;
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 500;
const checkCache = new Map();

function normalizeWaPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function isObviousFakeWaLocal(local) {
  if (!local || !local.startsWith('08')) return true;
  const tail = local.slice(2);
  const sub = local.slice(4);
  if (/^(\d)\1+$/.test(tail) || /^(\d)\1+$/.test(sub)) return true;
  if (/(\d)\1{5,}/.test(tail)) return true;
  if (/^(\d{2})\1{3,}\d?$/.test(tail) || (sub.length >= 6 && /^(\d{2})\1{2,}\d?$/.test(sub))) return true;
  if (tail.length >= 9 && /^(\d{3})\1{2,}\d{0,2}$/.test(tail)) return true;
  if (sub.length >= 6 && /^(\d{3})\1+$/.test(sub)) return true;
  const seqAsc = '01234567890123456789';
  const seqDesc = '98765432109876543210';
  for (let i = 0; i <= tail.length - 7; i += 1) {
    const chunk = tail.slice(i, i + 7);
    if (seqAsc.includes(chunk) || seqDesc.includes(chunk)) return true;
  }
  return false;
}

function validateFormat(raw) {
  const normalized = normalizeWaPhone(raw);
  if (!normalized.startsWith('628')) {
    return { ok: false, normalized, error: 'Gunakan nomor seluler Indonesia (awalan 08 atau 628).' };
  }
  const local = `0${normalized.slice(2)}`;
  if (local.length < 10) {
    return { ok: false, normalized, error: 'Nomor terlalu pendek (minimal 10 digit).' };
  }
  if (local.length > 13) {
    return { ok: false, normalized, error: 'Nomor terlalu panjang (maksimal 13 digit).' };
  }
  if (!ID_MOBILE_LOCAL_RE.test(local)) {
    return { ok: false, normalized, error: `Kode operator "${local.slice(0, 4)}" tidak valid.` };
  }
  if (isObviousFakeWaLocal(local)) {
    return { ok: false, normalized, error: 'Nomor terdeteksi pola acak/spam. Masukkan nomor WhatsApp asli.' };
  }
  return { ok: true, normalized, local, error: '' };
}

function readCache(intl) {
  const hit = checkCache.get(intl);
  if (!hit) return null;
  if (Date.now() - hit.ts > CACHE_TTL_MS) {
    checkCache.delete(intl);
    return null;
  }
  return hit.value;
}

function writeCache(intl, value) {
  if (checkCache.size >= CACHE_MAX) {
    const firstKey = checkCache.keys().next().value;
    if (firstKey) checkCache.delete(firstKey);
  }
  checkCache.set(intl, { ts: Date.now(), value });
}

function parseExistsFlag(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const candidates = [
    payload.exists,
    payload.isRegistered,
    payload.is_registered,
    payload.registered,
    payload.onWhatsApp,
    payload.on_whatsapp,
    payload.data?.exists,
    payload.data?.isRegistered,
    payload.data?.is_registered,
    payload.data?.registered,
    payload.data?.onWhatsApp,
    payload.data?.on_whatsapp,
    Array.isArray(payload.data?.results) ? payload.data.results[0]?.exists : undefined,
    Array.isArray(payload.results) ? payload.results[0]?.exists : undefined
  ];
  for (const val of candidates) {
    if (typeof val === 'boolean') return val;
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const check = validateFormat(body?.phone);
  if (!check.ok) {
    return res.status(200).json({
      ok: false,
      valid: false,
      exists: false,
      message: check.error
    });
  }

  const cached = readCache(check.normalized);
  if (cached !== null) {
    return res.status(200).json({
      ok: true,
      valid: true,
      exists: cached,
      cached: true,
      ...(cached === false
        ? { message: 'Nomor ini tidak terdaftar di WhatsApp. Pastikan nomor aktif lalu coba lagi.' }
        : {})
    });
  }

  const apiKey = (process.env.JADIBOTWA_API_KEY || '').trim();
  const numberId = (process.env.JADIBOTWA_NUMBER_ID || '').trim();
  if (!apiKey) {
    return res.status(200).json({ ok: true, valid: true, exists: null, skipped: true });
  }

  try {
    const payload = { phone: check.normalized };
    if (numberId) payload.number_id = numberId;

    const upstream = await fetch('https://api.jadibotwa.xyz/api/v1/numbers/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(4000)
        : undefined
    });

    if (!upstream.ok) {
      return res.status(200).json({ ok: true, valid: true, exists: null, skipped: true });
    }

    const json = await upstream.json().catch(() => ({}));
    const exists = parseExistsFlag(json);
    if (exists === null) {
      return res.status(200).json({ ok: true, valid: true, exists: null, skipped: true });
    }

    writeCache(check.normalized, exists);
    return res.status(200).json({
      ok: true,
      valid: true,
      exists,
      ...(exists === false
        ? { message: 'Nomor ini tidak terdaftar di WhatsApp. Pastikan nomor aktif lalu coba lagi.' }
        : {})
    });
  } catch {
    return res.status(200).json({ ok: true, valid: true, exists: null, skipped: true });
  }
}
