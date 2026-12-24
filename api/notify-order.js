/**
 * Vercel Serverless Function: kirim notifikasi email ke driver online saat ada order baru.
 * Aktivasi: isi env vars di Vercel Dashboard:
 *   RESEND_API_KEY       (wajib, gratis 3.000 email/bulan di resend.com)
 *   NOTIFY_FROM_EMAIL    (opsional, default: Nesstip UNNES <onboarding@resend.dev>)
 *   SUPABASE_URL         (wajib, atau pakai VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY (wajib agar bisa membaca daftar email driver online secara aman di server)
 *   SITE_URL             (opsional, default: https://nesstip.my.id)
 */

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const fromEmail = process.env.NOTIFY_FROM_EMAIL || 'Nesstip UNNES <onboarding@resend.dev>';
  const siteUrl = (process.env.SITE_URL || 'https://nesstip.my.id').replace(/\/+$/, '');

  if (!resendKey || !supabaseUrl || !serviceKey) {
    return res.status(200).json({
      skipped: true,
      reason: 'Email notification env vars (RESEND_API_KEY / SUPABASE_SERVICE_ROLE_KEY) belum diset di Vercel.'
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

    // Ambil email driver aktif & online (kecuali pembuat order sendiri)
    const params = new URLSearchParams({
      select: 'id,email,full_name,is_online',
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
    const drivers = await profRes.json();
    const recipients = (drivers || [])
      .filter((d) => d?.email && d.id !== verifiedOrder.customer_id && d.email.includes('@'))
      .map((d) => d.email);

    if (!recipients.length) {
      return res.status(200).json({ sent: 0, reason: 'Tidak ada driver online dengan email.' });
    }

    const serviceLabel = verifiedOrder.service_type === 'jastip' ? 'Jastip' : 'Anjem';
    const feeStr = `Rp ${Number(verifiedOrder.total_price || verifiedOrder.service_fee || 0).toLocaleString('id-ID')}`;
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
        to: recipients.slice(0, 50),
        subject,
        html
      })
    });

    if (!mailRes.ok) {
      const errText = await mailRes.text();
      return res.status(502).json({ error: 'Gagal mengirim email via Resend.', detail: errText });
    }

    return res.status(200).json({ sent: recipients.length });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal error' });
  }
}
