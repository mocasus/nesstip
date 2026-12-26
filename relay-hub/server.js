import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

export function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function timingSafeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function readJsonBody(req, maxBytes = 128 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

export function createRelayHub(config = process.env, fetchImpl = globalThis.fetch) {
  const relayKey = String(config.WA_RELAY_KEY || '').trim();
  const strategy = String(config.WA_RELAY_STRATEGY || 'failover').trim().toLowerCase() === 'round-robin'
    ? 'round-robin'
    : 'failover';
  const order = String(config.WA_PROVIDER_ORDER || 'jadibotwa,wacatalyst,fonnte')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => ['jadibotwa', 'wacatalyst', 'fonnte'].includes(s));

  const jadibotwaKey = String(config.JADIBOTWA_API_KEY || '').trim();
  const jadibotwaNumberId = String(config.JADIBOTWA_NUMBER_ID || '').trim();
  const wacatalystKey = String(config.WACATALYST_API_KEY || '').trim();
  const wacatalystSender = normalizeIdPhone(config.WACATALYST_SENDER || '');
  const fonnteToken = String(config.FONNTE_TOKEN || '').trim();

  const CIRCUIT_FAIL_THRESHOLD = 3;
  const CIRCUIT_OPEN_MS = 2 * 60 * 1000;
  const DEDUPE_TTL_MS = 60 * 60 * 1000;

  const health = {
    jadibotwa: { enabled: Boolean(jadibotwaKey), sent: 0, failed: 0, consecutiveFails: 0, openUntil: 0, lastError: '' },
    wacatalyst: { enabled: Boolean(wacatalystKey && wacatalystSender), sent: 0, failed: 0, consecutiveFails: 0, openUntil: 0, lastError: '' },
    fonnte: { enabled: Boolean(fonnteToken), sent: 0, failed: 0, consecutiveFails: 0, openUntil: 0, lastError: '' }
  };

  const dedupeMap = new Map();
  const stats = { totalRequests: 0, sent: 0, failed: 0, fallbacks: 0, deduped: 0, startedAt: new Date().toISOString() };
  let rrCursor = 0;

  function pruneDedupe(now) {
    for (const [k, ts] of dedupeMap.entries()) {
      if (now - ts > DEDUPE_TTL_MS) dedupeMap.delete(k);
    }
  }

  function getOrderedCandidates(now = Date.now()) {
    const enabled = order.filter((name) => health[name]?.enabled);
    if (enabled.length === 0) return [];
    const available = enabled.filter((name) => health[name].openUntil <= now);
    const list = available.length > 0 ? available : enabled; // fallback if all circuits open
    if (strategy === 'round-robin' && list.length > 1) {
      const idx = rrCursor % list.length;
      rrCursor = (rrCursor + 1) % list.length;
      return [...list.slice(idx), ...list.slice(0, idx)];
    }
    return list;
  }

  function recordSuccess(name) {
    const h = health[name];
    h.sent += 1;
    h.consecutiveFails = 0;
    h.openUntil = 0;
    h.lastError = '';
  }

  function recordFailure(name, errMsg) {
    const h = health[name];
    h.failed += 1;
    h.consecutiveFails += 1;
    h.lastError = String(errMsg || 'unknown').slice(0, 200);
    if (h.consecutiveFails >= CIRCUIT_FAIL_THRESHOLD) {
      h.openUntil = Date.now() + CIRCUIT_OPEN_MS;
    }
  }

  async function sendViaProvider(name, phone, message) {
    if (name === 'jadibotwa') {
      const payload = { to: phone, message, ...(jadibotwaNumberId ? { number_id: jadibotwaNumberId } : {}) };
      const r = await fetchImpl('https://jadibotwa.xyz/api/v1/messages/send-text', {
        method: 'POST',
        headers: { 'X-API-Key': jadibotwaKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text().catch(() => '')}`);
      const json = await r.json().catch(() => ({}));
      if (json?.success === false) throw new Error(json.error || json.message || 'jadibotwa success=false');
      return true;
    }
    if (name === 'wacatalyst') {
      const r = await fetchImpl('https://api.cadinus.com/api/v1/send/text', {
        method: 'POST',
        headers: { 'x-api-key': wacatalystKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, sender: wacatalystSender, message })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text().catch(() => '')}`);
      const json = await r.json().catch(() => ({}));
      if (json?.status === 'error' || json?.success === false) throw new Error(json.message || 'wacatalyst failed');
      return true;
    }
    if (name === 'fonnte') {
      const form = new URLSearchParams({ target: phone, message, countryCode: '62' });
      const r = await fetchImpl('https://api.fonnte.com/send', {
        method: 'POST',
        headers: { Authorization: fonnteToken },
        body: form
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text().catch(() => '')}`);
      const json = await r.json().catch(() => ({}));
      if (json?.status === false) throw new Error(json.reason || 'fonnte failed');
      return true;
    }
    throw new Error(`Unknown provider: ${name}`);
  }

  async function dispatchText({ to, message, dedupeId = '' }) {
    stats.totalRequests += 1;
    const phone = normalizeIdPhone(to);
    const cleanMsg = String(message || '').trim();
    if (!phone) return { status: 400, body: { success: false, error: 'INVALID_PHONE' } };
    if (!cleanMsg) return { status: 400, body: { success: false, error: 'EMPTY_MESSAGE' } };

    const now = Date.now();
    if (dedupeId) {
      pruneDedupe(now);
      const dk = String(dedupeId).slice(0, 120);
      if (dedupeMap.has(dk)) {
        stats.deduped += 1;
        return { status: 200, body: { success: true, deduped: true } };
      }
      dedupeMap.set(dk, now);
    }

    const candidates = getOrderedCandidates(now);
    if (candidates.length === 0) {
      stats.failed += 1;
      return { status: 503, body: { success: false, error: 'NO_PROVIDER_CONFIGURED' } };
    }

    const errors = [];
    for (let i = 0; i < candidates.length; i += 1) {
      const name = candidates[i];
      try {
        await sendViaProvider(name, phone, cleanMsg);
        recordSuccess(name);
        stats.sent += 1;
        if (i > 0) stats.fallbacks += 1;
        return {
          status: 200,
          body: {
            success: true,
            provider: name,
            fallbackUsed: i > 0,
            to: phone,
            ...(errors.length ? { previousErrors: errors } : {})
          }
        };
      } catch (err) {
        const msg = err?.message || 'network error';
        recordFailure(name, msg);
        errors.push({ provider: name, error: msg });
      }
    }

    stats.failed += 1;
    if (dedupeId) dedupeMap.delete(String(dedupeId).slice(0, 120));
    return { status: 502, body: { success: false, error: 'ALL_PROVIDERS_FAILED', errors } };
  }

  function isAuthorized(req) {
    if (!relayKey) return true; // local dev without key
    const header = req.headers['x-relay-key'] || '';
    const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    return timingSafeEquals(header, relayKey) || timingSafeEquals(bearer, relayKey);
  }

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'nesstip-wa-relay-hub',
        strategy,
        order,
        providersEnabled: order.filter((n) => health[n]?.enabled),
        stats
      });
    }

    if (!isAuthorized(req)) {
      return sendJson(res, 401, { success: false, error: 'UNAUTHORIZED' });
    }

    if (req.method === 'GET' && urlPath === '/api/providers') {
      return sendJson(res, 200, { success: true, strategy, order, providers: health, stats });
    }

    if (req.method === 'POST' && urlPath === '/api/send-text') {
      try {
        const body = await readJsonBody(req);
        const result = await dispatchText({
          to: body.to || body.phone,
          message: body.message,
          dedupeId: body.dedupe_id || ''
        });
        return sendJson(res, result.status, result.body);
      } catch (err) {
        return sendJson(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, {
          success: false,
          error: err.message
        });
      }
    }

    return sendJson(res, 404, { success: false, error: 'NOT_FOUND' });
  });

  return { server, health, stats, dispatchText };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  loadLocalEnv();
  const port = Number(process.env.PORT || 8787);
  const { server } = createRelayHub(process.env);
  server.listen(port, () => {
    console.log(`[nesstip-wa-relay-hub] listening on http://localhost:${port}`);
  });
}
