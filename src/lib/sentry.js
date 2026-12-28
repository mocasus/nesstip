/**
 * Optional Sentry React error tracking (PII-scrubbed).
 * Activates automatically only when `VITE_SENTRY_DSN` is set in Vercel / .env.local.
 */
import * as Sentry from '@sentry/react';

let initialized = false;

export function initSentry() {
  const dsn = String(import.meta.env?.VITE_SENTRY_DSN || '').trim();
  if (!dsn || initialized) return false;
  Sentry.init({
    dsn,
    environment: import.meta.env?.MODE || 'production',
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
  initialized = true;
  return true;
}

export function captureUiError(error, context = {}) {
  if (!initialized) return;
  try {
    Sentry.captureException(error, { extra: context });
  } catch {
    // non-blocking
  }
}
