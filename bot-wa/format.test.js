import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addPostedId,
  extractWaInviteCode,
  formatDriverOrderAlertForWa,
  formatMenfessForWa,
  formatMenfessReplyForWa,
  formatSnippet,
  getMenfessReplyUrl,
  isValidNewsletterJid,
  parseDataUrl
} from './format.js';

test('formatMenfessForWa produces compact single-block message with only reply link', () => {
  const msg = formatMenfessForWa(
    {
      id: 'fess_abc 123',
      category: 'Tanya',
      trigger_tag: 'unnes!',
      body: 'Ada rekomendasi kos dekat Gang Mangga?'
    },
    'https://nesstip.my.id/'
  );

  assert.equal(
    msg,
    '*#UNNESFESS · Tanya* — unnes!\nAda rekomendasi kos dekat Gang Mangga?\nBalas: https://nesstip.my.id/menfess?id=fess_abc%20123'
  );
  assert.doesNotMatch(msg, /Kirim menfess baru/);
});

test('getMenfessReplyUrl uses default domain when empty', () => {
  assert.equal(getMenfessReplyUrl('abc'), 'https://nesstip.my.id/menfess?id=abc');
});

test('extractWaInviteCode handles full URL, post URL, raw code, and invalid values', () => {
  assert.equal(
    extractWaInviteCode('https://whatsapp.com/channel/0029VaXYZ123abc'),
    '0029VaXYZ123abc'
  );
  assert.equal(
    extractWaInviteCode('https://www.whatsapp.com/channel/0029VaXYZ123abc/45?src=share'),
    '0029VaXYZ123abc'
  );
  assert.equal(extractWaInviteCode('0029VaXYZ123abc'), '0029VaXYZ123abc');
  assert.equal(extractWaInviteCode('120363282083849178@newsletter'), '');
  assert.equal(extractWaInviteCode('https://example.com/nope'), '');
});

test('isValidNewsletterJid validates WA newsletter JID format', () => {
  assert.equal(isValidNewsletterJid('120363282083849178@newsletter'), true);
  assert.equal(isValidNewsletterJid('6281234567890@s.whatsapp.net'), false);
  assert.equal(isValidNewsletterJid(''), false);
});

test('parseDataUrl decodes base64 image payloads', () => {
  const parsed = parseDataUrl('data:image/webp;base64,aGVsbG8=');
  assert.equal(parsed?.mimeType, 'image/webp');
  assert.equal(parsed?.buffer.toString('utf8'), 'hello');
  assert.equal(parseDataUrl('https://example.com/a.webp'), null);
});

test('addPostedId enforces maxSize FIFO trimming', () => {
  const set = new Set(['a', 'b', 'c']);
  addPostedId(set, 'd', 3);
  assert.deepEqual([...set], ['b', 'c', 'd']);
});

test('formatSnippet collapses whitespace and truncates cleanly', () => {
  assert.equal(formatSnippet('  halo\n  dunia  ', 50), 'halo dunia');
  assert.equal(formatSnippet('a'.repeat(100), 10), 'aaaaaaaaa…');
});

test('formatDriverOrderAlertForWa includes route, fee, link, and take-order tutorial', () => {
  const msg = formatDriverOrderAlertForWa(
    {
      service_type: 'jastip',
      pickup_detail: 'Mie Gacoan Banyumanik',
      dropoff_detail: 'FMIPA (D6)',
      customer_name: 'Sari',
      total_price: 8000
    },
    'https://nesstip.my.id'
  );
  assert.match(msg, /\*Order Jastip Baru · Nesstip\*/);
  assert.match(msg, /Ini adalah pesan otomatis via bot Nesstip/);
  assert.match(msg, /\*A · Beli:\* Mie Gacoan Banyumanik/);
  assert.match(msg, /\*B · Tujuan:\* FMIPA \(D6\)/);
  assert.match(msg, /\*Ambil order:\* https:\/\/nesstip\.my\.id/);
  assert.match(msg, /1\. Buka tab \*Driver\* lalu klik \*Ambil\*/);
  assert.match(msg, /3\. Isi total belanja akhir agar nominal QRIS pas/);
});

test('formatMenfessReplyForWa produces compact block with quote, reply, and reply link only', () => {
  const msg = formatMenfessReplyForWa(
    { id: 'frep_1', menfess_id: 'fess_99', body: 'Setuju banget kak, di Gg Mangga murah!' },
    { id: 'fess_99', category: 'Tanya', body: 'Rekomendasi kos dekat UNNES dong' },
    'https://nesstip.my.id'
  );
  assert.equal(
    msg,
    '*#BALAS · Tanya*\n> "Rekomendasi kos dekat UNNES dong"\nSetuju banget kak, di Gg Mangga murah!\nhttps://nesstip.my.id/menfess?id=fess_99'
  );
});
