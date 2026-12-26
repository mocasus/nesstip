import assert from 'node:assert/strict';
import test from 'node:test';
import { createRelayHub } from './server.js';

test('failover switches from JadibotWA to WACatalyst on failure', async () => {
  const calls = [];
  const mockFetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('jadibotwa.xyz')) {
      return { ok: false, status: 503, text: async () => 'offline' };
    }
    return { ok: true, json: async () => ({ status: 'ok' }), text: async () => '{}' };
  };
  const hub = createRelayHub(
    {
      WA_RELAY_KEY: 'secret-test',
      WA_RELAY_STRATEGY: 'failover',
      WA_PROVIDER_ORDER: 'jadibotwa,wacatalyst',
      JADIBOTWA_API_KEY: 'jb_live_x',
      WACATALYST_API_KEY: 'wa_x',
      WACATALYST_SENDER: '081234567890'
    },
    mockFetch
  );
  const res = await hub.dispatchText({ to: '082222222222', message: 'Order baru!', dedupeId: 'ord-1:0822' });
  assert.equal(res.status, 200);
  assert.equal(res.body.provider, 'wacatalyst');
  assert.equal(res.body.fallbackUsed, true);
  assert.equal(calls.length, 2);

  // Dedupe prevents double send
  const dup = await hub.dispatchText({ to: '082222222222', message: 'Order baru!', dedupeId: 'ord-1:0822' });
  assert.equal(dup.body.deduped, true);
  assert.equal(calls.length, 2);
});

test('circuit breaker opens after 3 consecutive failures and round-robin balances', async () => {
  let jbHits = 0;
  let waHits = 0;
  const mockFetch = async (url) => {
    if (String(url).includes('jadibotwa.xyz')) {
      jbHits += 1;
      return { ok: true, json: async () => ({ success: false, error: 'quota' }), text: async () => '{}' };
    }
    waHits += 1;
    return { ok: true, json: async () => ({ status: 'ok' }), text: async () => '{}' };
  };
  const hub = createRelayHub(
    {
      WA_RELAY_STRATEGY: 'failover',
      WA_PROVIDER_ORDER: 'jadibotwa,wacatalyst',
      JADIBOTWA_API_KEY: 'jb_live_x',
      WACATALYST_API_KEY: 'wa_x',
      WACATALYST_SENDER: '081234567890'
    },
    mockFetch
  );
  for (let i = 0; i < 4; i += 1) {
    const r = await hub.dispatchText({ to: `08222222222${i}`, message: 'Test' });
    assert.equal(r.body.provider, 'wacatalyst');
  }
  // Circuit breaker tripped after 3rd fail, so 4th call skipped jadibotwa
  assert.equal(jbHits, 3);
  assert.equal(waHits, 4);

  const rrSent = [];
  const rrHub = createRelayHub(
    {
      WA_RELAY_STRATEGY: 'round-robin',
      WA_PROVIDER_ORDER: 'jadibotwa,wacatalyst',
      JADIBOTWA_API_KEY: 'jb_live_x',
      WACATALYST_API_KEY: 'wa_x',
      WACATALYST_SENDER: '081234567890'
    },
    async () => ({ ok: true, json: async () => ({ success: true, status: 'ok' }), text: async () => '{}' })
  );
  rrSent.push((await rrHub.dispatchText({ to: '082211111111', message: 'A' })).body.provider);
  rrSent.push((await rrHub.dispatchText({ to: '082211111112', message: 'B' })).body.provider);
  assert.deepEqual(rrSent, ['jadibotwa', 'wacatalyst']);
});
