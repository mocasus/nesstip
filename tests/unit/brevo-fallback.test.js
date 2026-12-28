import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import notifyHandler from '../../api/notify-order.js';

function makeRes() {
  const res = { statusCode: 200, payload: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.payload = data;
    return res;
  };
  return res;
}

function makeOrderFetchMock({ resendStatus = 429, resendBody = { name: 'daily_quota_exceeded' }, throwResend = false }) {
  const calls = [];
  const fn = vi.fn(async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u, opts });

    if (u.includes('/rest/v1/orders') && opts.method === 'PATCH') {
      return new Response(JSON.stringify([{ id: 'ns_test_1' }]), { status: 200 });
    }
    if (u.includes('/rest/v1/orders?id=eq.')) {
      return new Response(
        JSON.stringify([
          {
            id: 'ns_test_1',
            customer_id: 'cust_1',
            customer_name: 'Raka',
            service_type: 'anjem',
            pickup_detail: 'FEB UNNES',
            dropoff_detail: 'Banaran',
            total_price: 7000,
            service_fee: 7000,
            payment_method: 'qris',
            status: 'open',
            created_at: new Date().toISOString()
          }
        ]),
        { status: 200 }
      );
    }
    if (u.includes('/rest/v1/orders?customer_id=eq.')) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.includes('/rest/v1/profiles?id=eq.')) {
      return new Response(JSON.stringify([{ id: 'cust_1', suspended_until: null, cancel_cooldown_until: null }]), { status: 200 });
    }
    if (u.includes('/rest/v1/profiles?')) {
      return new Response(
        JSON.stringify([
          { id: 'drv_1', email: 'drv1@example.com', phone: '081200000001', is_online: true, driver_status: 'approved', last_seen_at: new Date().toISOString() },
          { id: 'drv_2', email: 'drv2@example.com', phone: '081200000002', is_online: true, driver_status: 'approved', last_seen_at: new Date().toISOString() }
        ]),
        { status: 200 }
      );
    }
    if (u === 'https://api.resend.com/emails/batch') {
      if (throwResend) throw new Error('Resend network timeout');
      return new Response(JSON.stringify(resendBody), { status: resendStatus });
    }
    if (u === 'https://api.resend.com/emails') {
      return new Response(JSON.stringify({ name: 'should_not_retry_bcc_on_quota' }), { status: 429 });
    }
    if (u === 'https://api.brevo.com/v3/smtp/email') {
      return new Response(JSON.stringify({ messageId: '<ok@brevo>' }), { status: 201 });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  });
  return { fn, calls };
}

describe('notify-order Resend -> Brevo fallback', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.BREVO_API_KEY = 'xkeysib_test_key';
    process.env.BREVO_FROM_EMAIL = '';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv_test_key';
    delete process.env.WA_RELAY_URL;
    delete process.env.JADIBOTWA_API_KEY;
    delete process.env.WACATALYST_API_KEY;
    delete process.env.FONNTE_TOKEN;
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.ONESIGNAL_APP_ID;
    delete process.env.ONESIGNAL_API_KEY;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.AXIOM_DATASET;
    delete process.env.AXIOM_TOKEN;
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    vi.restoreAllMocks();
  });

  it('skips Resend BCC retry on 429 quota exceeded and falls back directly to Brevo with noreply@nesstip.my.id', async () => {
    const { fn, calls } = makeOrderFetchMock({ resendStatus: 429 });
    vi.stubGlobal('fetch', fn);

    const res = makeRes();
    await notifyHandler({ method: 'POST', headers: {}, body: { order: { id: 'ns_test_1' } } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.payload.emailProvider).toBe('brevo');
    expect(res.payload.emailSent).toBe(2);

    const resendBccCalls = calls.filter((c) => c.url === 'https://api.resend.com/emails');
    expect(resendBccCalls).toHaveLength(0);

    const brevoCalls = calls.filter((c) => c.url === 'https://api.brevo.com/v3/smtp/email');
    expect(brevoCalls).toHaveLength(2);
    for (const c of brevoCalls) {
      expect(c.opts.headers['api-key']).toBe('xkeysib_test_key');
      const parsed = JSON.parse(c.opts.body);
      expect(parsed.sender.email).toBe('noreply@nesstip.my.id');
    }
  });

  it('falls back to Brevo when Resend throws a network error', async () => {
    const { fn, calls } = makeOrderFetchMock({ throwResend: true });
    vi.stubGlobal('fetch', fn);

    const res = makeRes();
    await notifyHandler({ method: 'POST', headers: {}, body: { order: { id: 'ns_test_1' } } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.payload.emailProvider).toBe('brevo');
    expect(res.payload.emailSent).toBe(2);
    expect(calls.filter((c) => c.url === 'https://api.brevo.com/v3/smtp/email')).toHaveLength(2);
  });

  it('uses Resend without touching Brevo when Resend succeeds', async () => {
    const { fn, calls } = makeOrderFetchMock({ resendStatus: 200, resendBody: { data: [{ id: '1' }, { id: '2' }] } });
    vi.stubGlobal('fetch', fn);

    const res = makeRes();
    await notifyHandler({ method: 'POST', headers: {}, body: { order: { id: 'ns_test_1' } } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.payload.emailProvider).toBe('resend');
    expect(res.payload.emailSent).toBe(2);
    expect(calls.filter((c) => c.url === 'https://api.brevo.com/v3/smtp/email')).toHaveLength(0);
  });
});
