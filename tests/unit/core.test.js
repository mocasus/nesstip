import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOADING_SETTINGS,
  getInlineSearchTheme,
  getLoadingTheme,
  INLINE_SEARCH_THEME_STYLES,
  LOADING_THEMES,
  normalizeLoadingSettings
} from '../../src/data/loadingThemes.js';
import {
  calcDistanceKm,
  calcPoServiceFee,
  DAILY_CANCEL_SUSPEND_MS,
  estimateEtaMinutes,
  estimateFeeFromDistance,
  getCustomerCancelWaitSec,
  getCustomerRatingStats,
  getOrderHandshakeCode,
  makeShortCode,
  MAX_CUSTOMER_DAILY_CANCELS,
  MIN_CUSTOMER_CANCEL_MS,
  MIN_CUSTOMER_CANCEL_SEC,
  OPEN_ORDER_REMINDER_MS,
  UNNES_SPOTS,
  validateWaPhone
} from '../../src/data/unnes.js';
import { buildDynamicQris, computeCrc16, isValidQrisPayload, validateQrisPayload } from '../../src/lib/qris.js';
import remindHandler from '../../api/remind-open-orders.js';
import arisanInviteHandler from '../../api/arisan-invite.js';

function makeMockRes() {
  return {
    code: 0,
    body: null,
    status(c) {
      this.code = c;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    }
  };
}

describe('Loading themes & inline sync', () => {
  it('defines 10 unique themes with valid inline styles', () => {
    expect(LOADING_THEMES).toHaveLength(10);
    expect(new Set(LOADING_THEMES.map((t) => t.id)).size).toBe(10);
    for (const theme of LOADING_THEMES) {
      expect(theme.swatches).toHaveLength(3);
      const inline = INLINE_SEARCH_THEME_STYLES[theme.id];
      expect(inline).toBeTruthy();
      expect(inline.cardClass).toBeTruthy();
      expect(inline.loaderColor).toBeTruthy();
    }
  });

  it('clamps duration and falls back on invalid settings', () => {
    expect(DEFAULT_LOADING_SETTINGS.duration_ms).toBe(1600);
    expect(getLoadingTheme('missing').id).toBe('unnes-classic');
    expect(getInlineSearchTheme('missing').loaderColor).toBe('#0a3566');

    const low = normalizeLoadingSettings({
      theme: 'invalid',
      duration_ms: 10,
      show_route: 'false',
      tagline: '  Halo UNNES  '
    });
    expect(low.theme).toBe('unnes-classic');
    expect(low.duration_ms).toBe(300);
    expect(low.show_route).toBe(false);
    expect(low.tagline).toBe('Halo UNNES');

    const high = normalizeLoadingSettings({ theme: 'midnight-campus', duration_ms: 99999 });
    expect(high.theme).toBe('midnight-campus');
    expect(high.duration_ms).toBe(5000);
  });
});

describe('Order rules, WA validator & Ojol helpers', () => {
  it('validates real Indonesian WA numbers and rejects fake patterns', () => {
    expect(validateWaPhone('081284920371').ok).toBe(true);
    expect(validateWaPhone('6285693817264').ok).toBe(true);
    expect(validateWaPhone('081234567890').ok).toBe(false);
    expect(validateWaPhone('081111111111').ok).toBe(false);
    expect(validateWaPhone('081212121212').ok).toBe(false);
    expect(validateWaPhone('071234567890').ok).toBe(false);
  });

  it('enforces 5-minute cancel cooldown & Ojol constants', () => {
    const now = Date.now();
    expect(MIN_CUSTOMER_CANCEL_SEC).toBe(300);
    expect(MIN_CUSTOMER_CANCEL_MS).toBe(300_000);
    expect(MAX_CUSTOMER_DAILY_CANCELS).toBe(3);
    expect(DAILY_CANCEL_SUSPEND_MS).toBe(30 * 60 * 1000);
    expect(OPEN_ORDER_REMINDER_MS).toBe(10 * 60 * 1000);

    expect(
      getCustomerCancelWaitSec({ status: 'open', created_at: new Date(now - 60_000).toISOString() }, now)
    ).toBe(240);
    expect(
      getCustomerCancelWaitSec({ status: 'accepted', created_at: new Date(now - 301_000).toISOString() }, now)
    ).toBe(0);
    expect(
      getCustomerCancelWaitSec({ status: 'completed', created_at: new Date(now).toISOString() }, now)
    ).toBe(0);
    expect(
      getCustomerCancelWaitSec({ status: 'open', created_at: new Date(now + 10_000).toISOString() }, now)
    ).toBe(300);
  });

  it('generates deterministic 4-digit handshake PIN & computes 2-way rating stats', () => {
    const pin = getOrderHandshakeCode('ns_order_1');
    expect(pin).toMatch(/^\d{4}$/);
    expect(pin).toBe(getOrderHandshakeCode('ns_order_1'));
    expect(pin).not.toBe(getOrderHandshakeCode('ns_order_2'));

    const stats = getCustomerRatingStats(
      [
        { customer_id: 'u1', customer_rating: 5 },
        { customer_id: 'u1', customer_rating: 4 },
        { customer_id: 'u2', customer_rating: 1 },
        { customer_id: 'u1', customer_rating: null }
      ],
      'u1'
    );
    expect(stats).toEqual({ avg: 4.5, count: 2 });
  });

  it('calculates distance, fee, ETA, Open PO per-item fee, and unique short codes', () => {
    expect(calcDistanceKm(UNNES_SPOTS[1], UNNES_SPOTS[7])).toBeGreaterThan(0);
    expect(estimateFeeFromDistance('anjem', 2.5, 0)).toBeGreaterThanOrEqual(7000);
    expect(estimateEtaMinutes(2.5, 'anjem', 0)).toBeGreaterThanOrEqual(1);
    expect(calcPoServiceFee({ fee_mode: 'per_item', fee_per_item: 5000, service_fee: 10000 }, 3)).toBe(15000);
    expect(new Set(Array.from({ length: 50 }, () => makeShortCode(10))).size).toBe(50);
  });
});

describe('Dynamic QRIS CRC16', () => {
  it('converts static QRIS payload to locked nominal dynamic QRIS with valid CRC16', () => {
    const tlv = (id, val) => `${id}${String(val.length).padStart(2, '0')}${val}`;
    const tag26 = tlv('00', 'ID.CO.BRI.WWW') + tlv('01', '936000020112345678') + tlv('02', 'ID1020000000001');
    const body =
      tlv('00', '01') +
      tlv('01', '11') +
      tlv('26', tag26) +
      tlv('52', '5812') +
      tlv('53', '360') +
      tlv('58', 'ID') +
      tlv('59', 'NESSTIP') +
      tlv('60', 'SEMARANG') +
      '6304';
    const sampleStatic = body + computeCrc16(body);

    const { payload, merchantName } = buildDynamicQris(sampleStatic, 15000);
    expect(merchantName).toBe('NESSTIP');
    expect(isValidQrisPayload(payload)).toBe(true);
    expect(payload).toContain('010212');
    expect(payload).toContain('540515000');
    expect(payload.slice(-4)).toBe(computeCrc16(payload.slice(0, -4)));

    // Strict rejection cases (static/corrupt/fake/missing CRC/non-IDR/non-ID)
    expect(validateQrisPayload('').ok).toBe(false);
    expect(validateQrisPayload('00020153033605802ID').ok).toBe(false);
    expect(validateQrisPayload(sampleStatic.slice(0, -1) + (sampleStatic.slice(-1) === '0' ? '1' : '0')).ok).toBe(false);
    expect(validateQrisPayload(sampleStatic.replace('5907NESSTIP', '5907')).ok).toBe(false);
    expect(validateQrisPayload('https://example.com/qris-palsu').ok).toBe(false);
  });
});

describe('Serverless API guards', () => {
  it('rejects invalid methods, malformed IDs, and unauthorized requests', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy';
    process.env.JADIBOTWA_API_KEY = 'jb_test';

    const r1 = makeMockRes();
    await remindHandler({ method: 'DELETE', headers: {} }, r1);
    expect(r1.code).toBe(405);

    const r2 = makeMockRes();
    await remindHandler({ method: 'POST', headers: {}, body: { orderId: 'bad!' } }, r2);
    expect(r2.code).toBe(400);

    const r3 = makeMockRes();
    await remindHandler({ method: 'GET', headers: {} }, r3);
    expect(r3.code).toBe(401);

    const a1 = makeMockRes();
    await arisanInviteHandler({ method: 'GET', headers: {} }, a1);
    expect(a1.code).toBe(405);

    const a2 = makeMockRes();
    await arisanInviteHandler(
      {
        method: 'POST',
        headers: {},
        body: { groupId: 'grp_123', groupLink: 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOp' }
      },
      a2
    );
    expect(a2.code).toBe(401);
  });
});
