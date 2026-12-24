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
    `*#UNNESFESS · ${category}*`,
    trigger,
    '',
    body,
    '',
    'Balas anonim di sini:',
    getMenfessReplyUrl(item?.id, base),
    '',
    `Kirim menfess baru: ${base}/menfess`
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
  const snippet = formatSnippet(parentMenfess?.body || '', 90);
  const replyBody = String(reply?.body || '').trim();

  const lines = [
    `*#BALAS · UNNESFESS · ${category}*`,
    snippet ? `Membalas: "${snippet}"` : 'Balasan anonim baru:',
    '',
    replyBody,
    '',
    'Lihat utas & ikut balas anonim:',
    getMenfessReplyUrl(parentId, base)
  ];
  return lines.join('\n');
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
