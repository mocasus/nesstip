import { describe, expect, it } from 'vitest';
import { createNesstipTrapHandler, buildSafeTrapConfig } from '../../middleware.ts';
import { MemoryStateStore } from '../../edge-trap/core/index.ts';

const TEST_SECRET = 'nesstip-test-secret-key-2026-super-strong';

describe('agent-trap-firewall middleware integration', () => {
  it('passes normal landing and /api/health requests straight through', async () => {
    const store = new MemoryStateStore();
    const handler = createNesstipTrapHandler(
      {
        AGENT_TRAP_MODE: 'enforce',
        AGENT_TRAP_CANARY_SECRET: TEST_SECRET,
      },
      store,
      { sleepFn: async () => {} }
    );

    const homeRes = await handler(
      new Request('https://nesstip.my.id/', {
        headers: { 'user-agent': 'Mozilla/5.0 Chrome/130.0', 'x-forwarded-for': '203.0.113.10' },
      })
    );
    expect(homeRes.headers.get('x-middleware-next')).toBe('1');

    const healthRes = await handler(
      new Request('https://nesstip.my.id/api/health', {
        headers: { 'user-agent': 'UptimeRobot/2.0', 'x-forwarded-for': '198.51.100.2' },
      })
    );
    expect(healthRes.headers.get('x-middleware-next')).toBe('1');
  });

  it('traps attackers hitting honeypots and issues verifiable canary token in enforce mode', async () => {
    const store = new MemoryStateStore();
    const handler = createNesstipTrapHandler(
      {
        AGENT_TRAP_MODE: 'enforce',
        AGENT_TRAP_CANARY_SECRET: TEST_SECRET,
      },
      store,
      { sleepFn: async () => {} }
    );

    const trapRes = await handler(
      new Request('https://nesstip.my.id/.env', {
        headers: { 'user-agent': 'sqlmap/1.8', 'x-forwarded-for': '192.0.2.55' },
      })
    );

    expect(trapRes.headers.get('x-middleware-next')).toBeNull();
    expect(trapRes.status).toBe(200);
    const labBody = await trapRes.text();
    expect(labBody).toContain('/admin/console');
    expect(labBody).toContain('/security/challenge');

    // Follow the decoy link into /admin/console to receive the canary token.
    const setCookie = trapRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    const adminRes = await handler(
      new Request('https://nesstip.my.id/admin/console', {
        headers: {
          'user-agent': 'sqlmap/1.8',
          'x-forwarded-for': '192.0.2.55',
          cookie: setCookie,
        },
      })
    );
    expect(adminRes.status).toBe(200);
    const adminBody = await adminRes.text();
    const canaryMatch = adminBody.match(/atf_canary_[a-f0-9]{12}_[a-f0-9]{16}/i);
    expect(canaryMatch).not.toBeNull();

    // Reusing issued canary token triggers 24h 403 block.
    const reuseRes = await handler(
      new Request('https://nesstip.my.id/api/notify-order', {
        headers: {
          'user-agent': 'Mozilla/5.0',
          'x-forwarded-for': '192.0.2.55',
          authorization: `Bearer ${canaryMatch[0]}`,
        },
      })
    );
    expect(reuseRes.status).toBe(403);
  });

  it('safely downgrades to monitor mode instead of 500 when enforce secret is missing', async () => {
    const cfg = buildSafeTrapConfig({
      AGENT_TRAP_MODE: 'enforce',
      AGENT_TRAP_CANARY_SECRET: '',
    });
    expect(cfg.mode).toBe('monitor');
    expect(cfg.scoring.ipBucketWeightPercent).toBe(30);
    expect(cfg.scoring.subnetBucketWeightPercent).toBe(0);
    expect(cfg.hashIpsInLogs).toBe(true);

    const handler = createNesstipTrapHandler(
      {
        AGENT_TRAP_MODE: 'enforce',
        AGENT_TRAP_CANARY_SECRET: 'short',
      },
      new MemoryStateStore(),
      { sleepFn: async () => {} }
    );
    const res = await handler(
      new Request('https://nesstip.my.id/', {
        headers: { 'x-forwarded-for': '203.0.113.8' },
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
});
