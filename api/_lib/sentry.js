/**
 * Optional Sentry Node error reporting for Vercel API routes (PII-scrubbed).
 * Uses SENTRY_DSN or VITE_SENTRY_DSN when set.
 */
let _sentryPromise = null;

async function getSentry() {
  const dsn = (process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN || '').trim();
  if (!dsn) return null;
  if (!_sentryPromise) {
    _sentryPromise = import('@sentry/node')
      .then((Sentry) => {
        if (!Sentry.isInitialized?.()) {
          Sentry.init({
            dsn,
            environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'production',
            tracesSampleRate: 0.1,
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
        }
        return Sentry;
      })
      .catch(() => null);
  }
  return _sentryPromise;
}

export async function captureApiException(err, context = {}) {
  const Sentry = await getSentry();
  if (!Sentry) return;
  try {
    Sentry.captureException(err, { extra: context });
    await Sentry.flush(1500);
  } catch {
    // non-blocking
  }
}
