/**
 * Lazy-loaded Sentry React error tracking (PII-scrubbed).
 * Dynamically imported after idle so @sentry/react (+98 kB) NEVER slows down initial boot.
 * Activates automatically only when `VITE_SENTRY_DSN` is set in Vercel / .env.local.
 */
let _sentry = null;
let _loading = false;

export function initSentry() {
  const dsn = String(import.meta.env?.VITE_SENTRY_DSN || '').trim();
  if (!dsn || _sentry || _loading || typeof window === 'undefined') return false;
  _loading = true;

  const boot = () => {
    import('@sentry/react')
      .then((Sentry) => {
        Sentry.init({
          dsn,
          environment: import.meta.env?.MODE || 'production',
          tracesSampleRate: 0.05,
          sendDefaultPii: false,
          beforeSend(event) {
            if (event.user) {
              delete event.user.email;
              delete event.user.ip_address;
              delete event.user.username;
            }
            if (event.request?.headers) {
              delete event.request.headers.authorization;
              delete event.request.headers.cookie;
            }
            return event;
          }
        });
        _sentry = Sentry;
      })
      .catch(() => {})
      .finally(() => {
        _loading = false;
      });
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(boot, { timeout: 3000 });
  } else {
    setTimeout(boot, 2500);
  }
  return true;
}

export function captureUiError(error, context = {}) {
  if (!_sentry) return;
  try {
    _sentry.captureException(error, { extra: context });
  } catch {
    // non-blocking
  }
}
