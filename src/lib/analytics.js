/**
 * Privacy-first analytics wrapper:
 *   1. Umami Cloud (pageview & custom events via VITE_UMAMI_WEBSITE_ID)
 *   2. PostHog Cloud (lightweight REST funnel tracking via VITE_POSTHOG_KEY, zero heavy SDK bloat)
 * Strictly NO phone numbers, emails, names, or personal data ever sent.
 */

const BLOCKED_PROP_RE = /(phone|wa|whatsapp|email|name|avatar|address|pickup|dropoff|token|secret)/i;

function sanitizeProps(props = {}) {
  const out = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (BLOCKED_PROP_RE.test(k)) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = typeof v === 'string' ? v.slice(0, 80) : v;
    }
  }
  return out;
}

function getAnonId() {
  try {
    const key = 'nesstip_anon_id';
    let id = localStorage.getItem(key);
    if (!id) {
      id = `ns_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'ns_anon';
  }
}

export function initAnalytics() {
  if (typeof window === 'undefined') return;
  const umamiId = String(import.meta.env?.VITE_UMAMI_WEBSITE_ID || '').trim();
  const umamiSrc = String(import.meta.env?.VITE_UMAMI_SCRIPT_URL || 'https://cloud.umami.is/script.js').trim();
  if (!umamiId || document.querySelector('script[data-nesstip-umami]')) return;

  const inject = () => {
    if (document.querySelector('script[data-nesstip-umami]')) return;
    const s = document.createElement('script');
    s.defer = true;
    s.src = umamiSrc;
    s.dataset.websiteId = umamiId;
    s.dataset.nesstipUmami = '1';
    document.head.appendChild(s);
  };

  // Tunda agar analytics eksternal tidak pernah menahan FCP / load halaman awal
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(inject, { timeout: 4000 });
  } else {
    setTimeout(inject, 3000);
  }
}

export function trackEvent(eventName, props = {}) {
  if (typeof window === 'undefined' || !eventName) return;
  const safe = sanitizeProps(props);

  // 1. Umami custom event
  try {
    if (typeof window.umami?.track === 'function') {
      window.umami.track(eventName, safe);
    }
  } catch {
    // non-blocking
  }

  // 2. PostHog lightweight REST capture (1M events/month free, zero heavy bundle)
  const phKey = String(import.meta.env?.VITE_POSTHOG_KEY || '').trim();
  if (!phKey) return;
  const phHost = String(import.meta.env?.VITE_POSTHOG_HOST || 'https://us.i.posthog.com').trim().replace(/\/+$/, '');
  try {
    const body = JSON.stringify({
      api_key: phKey,
      event: eventName,
      distinct_id: getAnonId(),
      properties: {
        $current_url: `${window.location.origin}${window.location.pathname}`,
        ...safe
      },
      timestamp: new Date().toISOString()
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${phHost}/capture/`, new Blob([body], { type: 'application/json' }));
    } else {
      fetch(`${phHost}/capture/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true
      }).catch(() => {});
    }
  } catch {
    // non-blocking
  }
}
