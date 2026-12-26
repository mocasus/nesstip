export const DEFAULT_SITE_URL = 'https://nesstip.my.id';

export function normalizeSiteUrl(siteUrl) {
  const raw = String(siteUrl || DEFAULT_SITE_URL).trim().replace(/\/+$/, '');
  return raw || DEFAULT_SITE_URL;
}

export function getMenfessReplyUrl(id, siteUrl = DEFAULT_SITE_URL) {
  return `${normalizeSiteUrl(siteUrl)}/menfess?id=${encodeURIComponent(String(id || ''))}`;
}

export function formatMenfessForWa(item, siteUrl = DEFAULT_SITE_URL) {
  const base = normalizeSiteUrl(siteUrl);
  const category = item?.category || 'Random';
  const trigger = item?.trigger_tag || 'unnes!';
  const body = String(item?.body || '').trim();

  return [
    `*#UNNESFESS · ${category}* — ${trigger}`,
    body,
    `Balas: ${getMenfessReplyUrl(item?.id, base)}`
  ].join('\n');
}

export function formatSnippet(text, maxLen = 90) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (flat.length <= maxLen) return flat;
  return `${flat.slice(0, maxLen - 1).trimEnd()}…`;
}

export function formatMenfessReplyForWa(reply, parentMenfess, siteUrl = DEFAULT_SITE_URL) {
  const base = normalizeSiteUrl(siteUrl);
  const category = parentMenfess?.category || 'Random';
  const parentId = parentMenfess?.id || reply?.menfess_id || '';
  const snippet = formatSnippet(parentMenfess?.body || '', 80);
  const replyBody = String(reply?.body || '').trim();

  return [
    `*#BALAS · ${category}*`,
    ...(snippet ? [`> "${snippet}"`] : []),
    replyBody,
    getMenfessReplyUrl(parentId, base)
  ].join('\n');
}

export function formatDriverOrderAlertForWa(order, siteUrl = DEFAULT_SITE_URL) {
  const base = normalizeSiteUrl(siteUrl);
  const isJastip = order?.service_type === 'jastip';
  const serviceLabel = isJastip ? 'Jastip' : 'Anjem';
  const feeStr = `Rp ${Number(order?.total_price || order?.service_fee || 0).toLocaleString('id-ID')}`;
  const pickup = String(order?.pickup_detail || '-').trim();
  const dropoff = String(order?.dropoff_detail || '-').trim();
  const customer = String(order?.customer_name || 'Mahasiswa').trim();
  const note = String(order?.item_notes || '').trim().slice(0, 160);

  return [
    `*Order ${serviceLabel} Baru · Nesstip*`,
    '_Ini adalah pesan otomatis via bot Nesstip (bukan nomor pemesan)._',
    `*${isJastip ? 'A · Beli' : 'A · Jemput'}:* ${pickup}`,
    `*B · Tujuan:* ${dropoff}`,
    `*Pemesan:* ${customer} · *Jasa:* ${feeStr}`,
    ...(note ? [`*Catatan:* ${note}`] : []),
    '',
    `*Ambil order:* ${base}`,
    '1. Buka tab *Driver* lalu klik *Ambil*',
    '2. Chat pemesan & update *Otw → Jalan → Selesai*',
    ...(isJastip ? ['3. Isi total belanja akhir agar nominal QRIS pas'] : []),
    '',
    '_Jangan balas ke nomor ini. Ubah status ke Offline di tab Driver jika sedang istirahat._'
  ].join('\n');
}

export function extractWaInviteCode(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  const channelMatch = raw.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i);
  if (channelMatch?.[1]) return channelMatch[1];

  if (/^[A-Za-z0-9_-]{12,}$/.test(raw) && !raw.includes('@')) {
    return raw;
  }

  return '';
}

export function isValidNewsletterJid(jid) {
  return typeof jid === 'string' && /^\d{8,}@newsletter$/.test(jid.trim());
}

export function parseDataUrl(url) {
  const match = String(url || '').match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64')
  };
}

export function addPostedId(ids, id, maxSize = 2000) {
  if (!id) return ids;
  const set = ids instanceof Set ? ids : new Set(ids);
  if (set.has(id)) return set;
  set.add(id);
  if (set.size > maxSize) {
    const excess = set.size - maxSize;
    let i = 0;
    for (const val of set) {
      if (i >= excess) break;
      set.delete(val);
      i += 1;
    }
  }
  return set;
}
