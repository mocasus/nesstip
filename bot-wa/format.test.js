import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addPostedId,
  extractWaInviteCode,
  formatMenfessForWa,
  formatMenfessReplyForWa,
  formatSnippet,
  getMenfessReplyUrl,
  isValidNewsletterJid,
  parseDataUrl
} from './format.js';

test('formatMenfessForWa produces exact caption with deep reply link', () => {
  const msg = formatMenfessForWa(
    {
      id: 'fess_abc 123',
      category: 'Tanya',
      trigger_tag: 'unnes!',
      body: 'Ada rekomendasi kos dekat Gang Mangga?'
    },
    'https://nesstip.my.id/'
  );

  assert.match(msg, /\*#UNNESFESS · Tanya\*/);
  assert.match(msg, /unnes!/);
  assert.match(msg, /Ada rekomendasi kos dekat Gang Mangga\?/);
  assert.match(msg, /https:\/\/nesstip\.my\.id\/menfess\?id=fess_abc%20123/);
  assert.match(msg, /Kirim menfess baru: https:\/\/nesstip\.my\.id\/menfess/);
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

test('formatMenfessReplyForWa includes parent quote, reply text, and deep link', () => {
  const msg = formatMenfessReplyForWa(
    { id: 'frep_1', menfess_id: 'fess_99', body: 'Setuju banget kak, di Gg Mangga murah!' },
    { id: 'fess_99', category: 'Tanya', body: 'Rekomendasi kos dekat UNNES dong' },
    'https://nesstip.my.id'
  );
  assert.match(msg, /\*#BALAS · UNNESFESS · Tanya\*/);
  assert.match(msg, /Membalas: "Rekomendasi kos dekat UNNES dong"/);
  assert.match(msg, /Setuju banget kak, di Gg Mangga murah!/);
  assert.match(msg, /https:\/\/nesstip\.my\.id\/menfess\?id=fess_99/);
});
