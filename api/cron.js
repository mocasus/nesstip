import crypto from 'node:crypto';
import { logEvent } from './_lib/logger.js';
import { captureApiException } from './_lib/sentry.js';
import { runConfirmDoneRemindersBatch } from './remind-confirm-done.js';

/**
 * Scheduled maintenance endpoint for cron-job.org (gratis).
 * Auth: header `Authorization: Bearer <CRON_SECRET>` (atau header `x-cron-secret`).
 * Tugas:
 *   1. Kedaluwarsakan order `open` yang terlalu lama (default > 6 jam)
 *   2. Bersihkan notifikasi in-app lama (default > 60 hari)
 *   3. (Opsional) panggil /api/remind-inactive-users jika `CRON_RUN_REMINDERS=true`
 */
function verifySecret(req) {
  const expected = (process.env.CRON_SECRET || '').trim();
  if (!expected) return { ok: false, reason: 'CRON_SECRET belum diset di Vercel.' };
  const auth = String(req.headers?.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const headerSecret = String(req.headers?.['x-cron-secret'] || '').trim();
  const provided = bearer || headerSecret;
  if (!provided) return { ok: false, reason: 'Unauthorized' };
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Unauthorized' };
  }
  return { ok: true };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = verifySecret(req);
  if (!auth.ok) {
    return res.status(auth.reason.includes('belum diset') ? 500 : 401).json({ error: auth.reason });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diset.' });
  }

  const expireHours = Math.max(1, Math.min(72, Number(process.env.CRON_EXPIRE_HOURS) || 6));
  const notifDays = Math.max(7, Math.min(365, Number(process.env.CRON_NOTIF_RETENTION_DAYS) || 60));
  const summary = {
    ok: true,
    ts: new Date().toISOString(),
    expiredOrders: 0,
    deletedNotifications: 0,
    confirmRemindersSent: 0,
    remindersTriggered: false
  };

  try {
    const dbHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    };

    // 1. Expire stale open orders
    const expireBefore = new Date(Date.now() - expireHours * 60 * 60 * 1000).toISOString();
    const expRes = await fetch(
      `${supabaseUrl}/rest/v1/orders?status=eq.open&created_at=lt.${encodeURIComponent(expireBefore)}&scheduled_at=is.null`,
      {
        method: 'PATCH',
        headers: dbHeaders,
        body: JSON.stringify({
          status: 'cancelled',
          cancelled_by: 'system',
          cancel_reason: `Otomatis kedaluwarsa setelah ${expireHours} jam tanpa driver.`,
          updated_at: new Date().toISOString()
        })
      }
    );
    if (expRes.ok) {
      const updated = await expRes.json().catch(() => []);
      summary.expiredOrders = Array.isArray(updated) ? updated.length : 0;
    }

    // 2. Prune old notifications (> notifDays hari)
    const notifBefore = new Date(Date.now() - notifDays * 24 * 60 * 60 * 1000).toISOString();
    const delRes = await fetch(
      `${supabaseUrl}/rest/v1/notifications?created_at=lt.${encodeURIComponent(notifBefore)}`,
      {
        method: 'DELETE',
        headers: dbHeaders
      }
    );
    if (delRes.ok) {
      const removed = await delRes.json().catch(() => []);
      summary.deletedNotifications = Array.isArray(removed) ? removed.length : 0;
    }

    // 2b. Remind counterparty via WA when one party clicked Selesai > 15 min ago
    const siteUrlForConfirm = String(process.env.SITE_URL || 'https://nesstip.my.id').replace(/\/+$/, '');
    const confirmBatch = await runConfirmDoneRemindersBatch({
      supabaseUrl,
      serviceKey,
      siteUrl: siteUrlForConfirm,
      minAgeMinutes: 15,
      limit: 10
    }).catch(() => ({ sent: 0 }));
    summary.confirmRemindersSent = Number(confirmBatch?.sent || 0);

    // 3. Optional re-engagement reminder trigger (guarded by explicit env flag)
    if (process.env.CRON_RUN_REMINDERS === 'true' && process.env.SITE_URL) {
      const siteUrl = String(process.env.SITE_URL).replace(/\/+$/, '');
      const remRes = await fetch(`${siteUrl}/api/remind-inactive-users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cron-secret': process.env.CRON_SECRET
        },
        body: JSON.stringify({ channel: 'email', batchSize: 10, cooldownDays: 3 })
      }).catch(() => null);
      summary.remindersTriggered = Boolean(remRes && remRes.ok);
    }

    await logEvent('info', 'cron', 'cron completed', summary);
    return res.status(200).json(summary);
  } catch (err) {
    await logEvent('error', 'cron', err?.message || 'cron failed');
    await captureApiException(err, { route: '/api/cron' });
    return res.status(500).json({ ok: false, error: err?.message || 'Cron error' });
  }
}
