/**
 * Uptime monitoring endpoint for UptimeRobot (every 5 min).
 * Checks live Supabase REST connectivity and returns HTTP 200 { ok: true, status: "ok" }.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const startedAt = Date.now();
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();

  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (!supabaseUrl || !apiKey) {
    return res.status(200).json({
      ok: true,
      status: 'ok',
      db: 'unconfigured',
      ts: new Date().toISOString(),
      latency_ms: Date.now() - startedAt
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const dbRes = await fetch(`${supabaseUrl}/rest/v1/zones?select=id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`
      },
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!dbRes.ok) {
      return res.status(503).json({
        ok: false,
        status: 'degraded',
        db: `http_${dbRes.status}`,
        ts: new Date().toISOString(),
        latency_ms: Date.now() - startedAt
      });
    }

    return res.status(200).json({
      ok: true,
      status: 'ok',
      db: 'connected',
      ts: new Date().toISOString(),
      latency_ms: Date.now() - startedAt
    });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      status: 'error',
      db: err?.name === 'AbortError' ? 'timeout' : 'unreachable',
      ts: new Date().toISOString(),
      latency_ms: Date.now() - startedAt
    });
  }
}
