/**
 * Lightweight Upstash Redis REST rate limiter (zero heavy SDK, graceful fail-open).
 * Env vars (opsional):
 *   UPSTASH_REDIS_REST_URL
 *   UPSTASH_REDIS_REST_TOKEN
 */

export async function checkRateLimit({ key, limit = 10, windowSec = 60 }) {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token || !key) {
    return { allowed: true, skipped: true, remaining: limit };
  }

  const safeKey = `rl:nesstip:${String(key).replace(/[^a-zA-Z0-9:._-]/g, '_').slice(0, 120)}`;
  try {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify([
        ['INCR', safeKey],
        ['EXPIRE', safeKey, String(Math.max(1, windowSec)), 'NX']
      ])
    });
    if (!res.ok) return { allowed: true, skipped: true, remaining: limit };
    const data = await res.json();
    const count = Number(data?.[0]?.result || 1);
    return {
      allowed: count <= limit,
      skipped: false,
      count,
      remaining: Math.max(0, limit - count)
    };
  } catch {
    return { allowed: true, skipped: true, remaining: limit };
  }
}

export function getClientIp(req) {
  const fwd = req?.headers?.['x-forwarded-for'] || req?.headers?.['x-real-ip'] || '';
  return String(Array.isArray(fwd) ? fwd[0] : fwd).split(',')[0].trim() || 'unknown';
}
