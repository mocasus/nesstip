/**
 * Vercel Serverless Function: kirim notifikasi ke driver online saat ada order baru
 * via Email (Resend) dan/atau WhatsApp Gateway (WACatalyst / Fonnte).
 * Aktivasi env vars di Vercel Dashboard:
 *   RESEND_API_KEY            (opsional — email notif, gratis 3.000/bulan di resend.com)
 *   NOTIFY_FROM_EMAIL         (opsional — default: Nesstip UNNES <onboarding@resend.dev>)
 *   WACATALYST_API_KEY        (opsional — WA notif via wacatalyst.cadinus.com → menu API Keys)
 *   WACATALYST_SENDER         (wajib jika pakai WACatalyst — nomor pengirim format 628...)
 *   FONNTE_TOKEN              (opsional — WA notif alternatif via fonnte.com)
 *   SUPABASE_URL              (wajib, atau VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY (wajib agar server bisa membaca daftar driver online secara aman)
 *   SITE_URL                  (opsional — default: https://nesstip.my.id)
 */

function normalizeIdPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const wacatalystKey = process.env.WACATALYST_API_KEY;
  const wacatalystSender = normalizeIdPhone(process.env.WACATALYST_SENDER || '');
  const fonnteToken = process.env.FONNTE_TOKEN;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const fromEmail = process.env.NOTIFY_FROM_EMAIL || 'Nesstip UNNES <onboarding@resend.dev>';
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').replace(/\/+$/, '');

  const wacatalystReady = Boolean(wacatalystKey && wacatalystSender);
  if ((!resendKey && !wacatalystReady && !fonnteToken) || !supabaseUrl || !serviceKey) {
    return res.status(200).json({
      skipped: true,
      reason: 'Notification env vars (WACATALYST_API_KEY + WACATALYST_SENDER / RESEND_API_KEY / FONNTE_TOKEN / SUPABASE_SERVICE_ROLE_KEY) belum diset di Vercel.'
    });
  }

  const { order } = req.body || {};
  if (!order?.id) {
    return res.status(400).json({ error: 'order.id wajib diisi.' });
  }

  const escHtml = (str) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  try {
    // Verifikasi order benar-benar ada & masih terbuka di database (cegah spam/spoof payload)
    const orderRes = await fetch(
      `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(order.id)}&status=eq.open&select=id,customer_id,customer_name,service_type,pickup_detail,dropoff_detail,item_notes,total_price,service_fee&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
    if (!orderRes.ok) {
      return res.status(502).json({ error: 'Gagal memverifikasi order.' });
    }
    const [verifiedOrder] = (await orderRes.json()) || [];
    if (!verifiedOrder) {
      return res.status(404).json({ error: 'Order tidak ditemukan atau sudah tidak terbuka.' });
    }

    // Ambil email & nomor WA driver aktif & online (kecuali pembuat order sendiri)
    const params = new URLSearchParams({
      select: 'id,email,phone,full_name,is_online',
      driver_status: 'eq.approved',
      is_online: 'eq.true',
      limit: '50'
    });
    const profRes = await fetch(`${supabaseUrl}/rest/v1/profiles?${params.toString()}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    });
    if (!profRes.ok) {
      return res.status(502).json({ error: 'Gagal membaca daftar driver.' });
    }
    const drivers = (await profRes.json()) || [];
    const eligibleDrivers = drivers.filter((d) => d && d.id !== verifiedOrder.customer_id);
    const emailRecipients = eligibleDrivers
      .map((d) => d.email)
      .filter((e) => e && e.includes('@'))
      .slice(0, 50);
    const waRecipients = [...new Set(
      eligibleDrivers.map((d) => normalizeIdPhone(d.phone)).filter(Boolean)
    )].slice(0, 50);

    const serviceLabel = verifiedOrder.service_type === 'jastip' ? 'Jastip' : 'Anjem';
    const feeStr = `Rp ${Number(verifiedOrder.total_price || verifiedOrder.service_fee || 0).toLocaleString('id-ID')}`;
    const results = { emailSent: 0, waSent: 0, errors: [] };

    // 1. Kirim email via Resend jika dikonfigurasi
    if (resendKey && emailRecipients.length > 0) {
      const subject = `[Nesstip] Order ${serviceLabel} baru: ${verifiedOrder.pickup_detail} → ${verifiedOrder.dropoff_detail}`;
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;color:#022638">
          <div style="display:inline-block;background:#0a3566;color:#f7ca14;font-weight:800;font-size:12px;padding:4px 10px;border-radius:999px;margin-bottom:12px">
            Order ${escHtml(serviceLabel)} Baru
          </div>
          <h2 style="margin:0 0 8px;font-size:18px">${escHtml(verifiedOrder.pickup_detail)} &rarr; ${escHtml(verifiedOrder.dropoff_detail)}</h2>
          <p style="margin:0 0 12px;font-size:14px;color:#475569">
            Pemesan: <strong>${escHtml(verifiedOrder.customer_name || 'Mahasiswa UNNES')}</strong><br/>
            Acuan jasa: <strong>${escHtml(feeStr)}</strong>
            ${verifiedOrder.item_notes ? `<br/>Catatan: ${escHtml(String(verifiedOrder.item_notes).slice(0, 200))}` : ''}
          </p>
          <a href="${escHtml(siteUrl)}" style="display:inline-block;background:#0a3566;color:#f7ca14;text-decoration:none;font-weight:800;font-size:14px;padding:10px 18px;border-radius:12px">
            Cek &amp; Ambil Order di Nesstip
          </a>
          <p style="margin:18px 0 0;font-size:11px;color:#94a3b8">
            Matikan status Online di tab Driver jika sedang tidak ingin menerima notifikasi.
          </p>
        </div>
      `;

      const mailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromEmail,
          to: emailRecipients,
          subject,
          html
        })
      });

      if (mailRes.ok) {
        results.emailSent = emailRecipients.length;
      } else {
        results.errors.push(`Resend: ${await mailRes.text()}`);
      }
    }

    // 2. Kirim notif WhatsApp via WACatalyst (prioritas utama) atau Fonnte
    if ((wacatalystReady || fonnteToken) && waRecipients.length > 0) {
      const waLines = [
        `*ORDER ${serviceLabel.toUpperCase()} BARU — NESSTIP*`,
        `${verifiedOrder.pickup_detail} → ${verifiedOrder.dropoff_detail}`,
        `Pemesan: ${verifiedOrder.customer_name || 'Mahasiswa UNNES'}`,
        `Acuan jasa: ${feeStr}`,
        verifiedOrder.item_notes ? `Catatan: ${String(verifiedOrder.item_notes).slice(0, 180)}` : '',
        '',
        'Cara ambil order:',
        `1. Buka ${siteUrl}`,
        '2. Masuk tab Driver → klik Ambil',
        '3. Chat/WA pemesan & update Otw → Jalan → Selesai',
        '',
        '_Set Offline di tab Driver jika sedang tidak menerima order._'
      ].filter((line) => line !== null && line !== undefined);
      const waMsg = waLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

      if (wacatalystReady) {
        const targets = waRecipients.slice(0, 15);
        for (let i = 0; i < targets.length; i += 1) {
          const phone = targets[i];
          try {
            const waRes = await fetch('https://api.cadinus.com/api/v1/send/text', {
              method: 'POST',
              headers: {
                'x-api-key': wacatalystKey,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                phone,
                sender: wacatalystSender,
                message: waMsg
              })
            });
            if (waRes.ok) {
              const waJson = await waRes.json().catch(() => ({}));
              if (waJson?.status === 'error' || waJson?.success === false) {
                results.errors.push(`WACatalyst (${phone}): ${waJson.message || 'gagal kirim'}`);
              } else {
                results.waSent += 1;
              }
            } else {
              results.errors.push(`WACatalyst HTTP ${waRes.status} (${phone}): ${await waRes.text()}`);
            }
          } catch (err) {
            results.errors.push(`WACatalyst (${phone}): ${err?.message || 'network error'}`);
          }
          if (i < targets.length - 1) await sleep(1000);
        }
      } else if (fonnteToken) {
        const form = new URLSearchParams({
          target: waRecipients.join(','),
          message: waMsg,
          delay: '2',
          countryCode: '62'
        });

        const waRes = await fetch('https://api.fonnte.com/send', {
          method: 'POST',
          headers: {
            Authorization: fonnteToken
          },
          body: form
        });

        if (waRes.ok) {
          const waJson = await waRes.json().catch(() => ({}));
          if (waJson?.status === false) {
            results.errors.push(`Fonnte: ${waJson.reason || 'gagal kirim'}`);
          } else {
            results.waSent = waRecipients.length;
          }
        } else {
          results.errors.push(`Fonnte HTTP ${waRes.status}: ${await waRes.text()}`);
        }
      }
    }

    return res.status(200).json({
      sent: results.emailSent + results.waSent,
      emailSent: results.emailSent,
      waSent: results.waSent,
      ...(results.errors.length ? { warnings: results.errors } : {})
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal error' });
  }
}
