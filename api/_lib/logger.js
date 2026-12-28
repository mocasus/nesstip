/**
 * Structured JSON logger for Vercel Serverless Functions + optional Axiom direct ingest.
 * Env vars (opsional):
 *   AXIOM_DATASET  (nama dataset di Axiom)
 *   AXIOM_TOKEN    (API token dengan izin ingest)
 */

const PII_KEY_RE = /(phone|email|wa|whatsapp|token|secret|key|authorization|password|cookie)/i;

function scrub(obj, depth = 0) {
  if (depth > 3 || obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return obj.length > 500 ? `${obj.slice(0, 500)}...` : obj;
  if (Array.isArray(obj)) return obj.slice(0, 20).map((item) => scrub(item, depth + 1));
  if (typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (PII_KEY_RE.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrub(v, depth + 1);
      }
    }
    return out;
  }
  return obj;
}

export async function logEvent(level, source, message, meta = {}) {
  const entry = {
    _time: new Date().toISOString(),
    level,
    service: 'nesstip-api',
    source,
    message: String(message || '').slice(0, 500),
    ...scrub(meta)
  };

  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }

  const dataset = (process.env.AXIOM_DATASET || '').trim();
  const token = (process.env.AXIOM_TOKEN || '').trim();
  if (!dataset || !token) return;

  try {
    await fetch(`https://api.axiom.co/v1/datasets/${encodeURIComponent(dataset)}/ingest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify([entry])
    });
  } catch {
    // non-blocking logging
  }
}
