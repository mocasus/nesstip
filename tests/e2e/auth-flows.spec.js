import { expect, test } from '@playwright/test';
import { computeCrc16 } from '../../src/lib/qris.js';

const MOCK_VALID_QRIS = (() => {
  const tlv = (id, val) => `${id}${String(val.length).padStart(2, '0')}${val}`;
  const tag26 = tlv('00', 'ID.CO.BRI.WWW') + tlv('01', '936000020112345678') + tlv('02', 'ID1020000000001');
  const body =
    tlv('00', '01') +
    tlv('01', '11') +
    tlv('26', tag26) +
    tlv('52', '5812') +
    tlv('53', '360') +
    tlv('58', 'ID') +
    tlv('59', 'BIMA SAKTI') +
    tlv('60', 'SEMARANG') +
    '6304';
  return body + computeCrc16(body);
})();

const SUPABASE_HOST = 'mock.supabase.co';
const STORAGE_KEY = 'sb-mock-auth-token';

function makeFakeJwt(sub, email) {
  const b64 = (obj) =>
    Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + 3600 * 6;
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, email, aud: 'authenticated', role: 'authenticated', exp })}.mock-sig`;
}

function makeSession(user) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600 * 6;
  return {
    access_token: makeFakeJwt(user.id, user.email),
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer',
    expires_in: 3600 * 6,
    expires_at: expiresAt,
    user: {
      id: user.id,
      email: user.email,
      aud: 'authenticated',
      role: 'authenticated',
      user_metadata: { full_name: user.full_name }
    }
  };
}

function createMockDb(initialUserId) {
  const now = new Date().toISOString();
  const customer = {
    id: 'cust-1',
    email: 'raka@students.unnes.ac.id',
    full_name: 'Raka Pratama',
    phone: '081284920371',
    role: 'customer',
    driver_status: 'none',
    is_online: false,
    vehicle_info: '',
    qris_url: '',
    qris_payload: '',
    avatar_url: '',
    updated_at: now
  };
  const driver = {
    id: 'drv-1',
    email: 'bima@students.unnes.ac.id',
    full_name: 'Bima Sakti',
    phone: '085693817264',
    role: 'customer',
    driver_status: 'approved',
    is_online: true,
    vehicle_info: 'Beat Hitam · H 4321 XY',
    qris_url: 'https://mock.supabase.co/storage/v1/object/public/driver-qris/bima.png',
    qris_payload: MOCK_VALID_QRIS,
    avatar_url: '',
    is_unnes_verified: true,
    is_admin_recommended: true,
    updated_at: now
  };
  return {
    activeUserId: initialUserId,
    profiles: [customer, driver],
    zones: [
      { id: 'kampus', name: 'Kampus UNNES', area_group: 'Inti', base_fare: 7000, jastip_fee: 6000, sort_order: 1, active: true },
      { id: 'sekaran', name: 'Sekaran / Gg. Mangga', area_group: 'Sekaran', base_fare: 7000, jastip_fee: 6000, sort_order: 2, active: true }
    ],
    orders: [],
    order_messages: [],
    announcements: [],
    saved_places: [],
    favorite_drivers: [],
    jastip_pools: [
      {
        id: 'po-demo-1',
        host_id: 'drv-1',
        host_name: 'Bima Sakti',
        place_name: 'Mie Gacoan Banyumanik',
        delivery_area: 'Sekaran / Kampus UNNES',
        fee_per_person: 0,
        fee_per_item: 5000,
        max_slots: 10,
        status: 'open',
        closes_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
        created_at: now
      }
    ],
    jastip_pool_orders: [],
    arisan_groups: [
      {
        id: 'ari-1',
        slug: 'Ab12Cd34Ef',
        title: 'Arisan Mahasiswa FMIPA',
        amount_per_round: 10000,
        period: 'minggu',
        max_members: 5,
        status: 'open',
        owner_id: 'drv-1',
        created_at: now
      }
    ],
    arisan_members: [],
    arisan_payments: [],
    arisan_draws: [],
    app_settings: [
      { key: 'loading_theme', value: 'emerald-speed' },
      { key: 'loading_duration_ms', value: '300' },
      { key: 'loading_tagline', value: 'Anjem & Jastip Kampus Sekaran' },
      { key: 'loading_status_text', value: 'Menyiapkan layanan...' },
      { key: 'loading_show_route', value: 'true' }
    ]
  };
}

function applyPostgrestFilters(rows, searchParams) {
  let out = [...rows];
  for (const [k, v] of searchParams.entries()) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
    if (v.startsWith('eq.')) {
      const target = v.slice(3);
      out = out.filter((r) => String(r[k]) === target);
    } else if (v.startsWith('is.')) {
      const target = v.slice(3);
      if (target === 'null') out = out.filter((r) => r[k] === null || r[k] === undefined);
    } else if (v.startsWith('in.(') && v.endsWith(')')) {
      const vals = v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, ''));
      out = out.filter((r) => vals.includes(String(r[k])));
    } else if (v.startsWith('gte.')) {
      const target = v.slice(4);
      out = out.filter((r) => String(r[k] ?? '') >= target);
    }
  }
  const orderParam = searchParams.get('order');
  if (orderParam) {
    const [col, dir] = orderParam.split('.');
    out.sort((a, b) => {
      const av = a[col] ?? '';
      const bv = b[col] ?? '';
      if (av === bv) return 0;
      const cmp = av > bv ? 1 : -1;
      return dir === 'desc' ? -cmp : cmp;
    });
  }
  const limitParam = Number(searchParams.get('limit'));
  if (Number.isFinite(limitParam) && limitParam > 0) out = out.slice(0, limitParam);
  return out;
}

async function installMockSupabase(page, db) {
  const user = db.profiles.find((p) => p.id === db.activeUserId);
  const session = makeSession(user);

  await page.addInitScript(
    ({ key, sess }) => {
      localStorage.setItem(key, JSON.stringify(sess));
      localStorage.setItem(
        'nesstip_loading_settings_v1',
        JSON.stringify({ theme: 'emerald-speed', duration_ms: 300, show_route: true })
      );
    },
    { key: STORAGE_KEY, sess: session }
  );

  // Block real API notification calls so tests never send real WhatsApp DMs
  await page.route('**/api/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ skipped: true, mock: true })
    });
  });

  // Block external realtime websocket & tiles gracefully for deterministic speed
  await page.routeWebSocket(/wss?:\/\/mock\.supabase\.co.*/, () => {});
  await page.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (route) => route.abort());

  await page.route(`https://${SUPABASE_HOST}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const accept = req.headers()['accept'] || '';
    const wantsObject = accept.includes('application/vnd.pgrst.object+json');
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers });
    }

    if (url.pathname.startsWith('/auth/v1/user')) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify(session.user) });
    }
    if (url.pathname.startsWith('/auth/v1/token')) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify(session) });
    }
    if (url.pathname.startsWith('/auth/v1/settings')) {
      return route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({ external: { google: true } })
      });
    }
    if (url.pathname.startsWith('/rest/v1/rpc/get_driver_public_stats')) {
      return route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify(db.publicDriverStats || [])
      });
    }
    if (url.pathname.startsWith('/rest/v1/rpc/get_driver_public_reviews')) {
      const body = req.postDataJSON?.() || {};
      const rows = (db.publicDriverReviews || []).filter((r) => !body.p_driver_id || r.driver_id === body.p_driver_id);
      return route.fulfill({ status: 200, headers, body: JSON.stringify(rows) });
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify(0) });
    }

    const tableMatch = url.pathname.match(/^\/rest\/v1\/([^/?]+)/);
    const table = tableMatch?.[1];
    if (!table || !(table in db)) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify(wantsObject ? null : []) });
    }

    const rows = db[table];
    if (method === 'GET' || method === 'HEAD') {
      const filtered = applyPostgrestFilters(rows, url.searchParams);
      const countHeader = `${filtered.length}/${filtered.length}`;
      const respHeaders = { ...headers, 'content-range': `0-${Math.max(0, filtered.length - 1)}/${filtered.length}` };
      if (wantsObject) {
        return route.fulfill({
          status: 200,
          headers: respHeaders,
          body: JSON.stringify(filtered[0] || null)
        });
      }
      return route.fulfill({
        status: 200,
        headers: { ...respHeaders, 'x-mock-range': countHeader },
        body: JSON.stringify(method === 'HEAD' ? '' : filtered)
      });
    }

    const payloadRaw = req.postData() ? JSON.parse(req.postData()) : {};
    if (method === 'POST') {
      const items = Array.isArray(payloadRaw) ? payloadRaw : [payloadRaw];
      const inserted = items.map((item) => {
        const record = {
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...item
        };
        if (record.id) {
          const idx = rows.findIndex((r) => r.id === record.id);
          if (idx >= 0) rows[idx] = { ...rows[idx], ...record };
          else rows.unshift(record);
        } else if (record.key) {
          const idx = rows.findIndex((r) => r.key === record.key);
          if (idx >= 0) rows[idx] = { ...rows[idx], ...record };
          else rows.push(record);
        } else {
          record.id = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          rows.unshift(record);
        }
        return record;
      });
      return route.fulfill({
        status: 201,
        headers,
        body: JSON.stringify(wantsObject ? inserted[0] : inserted)
      });
    }

    if (method === 'PATCH') {
      const matched = applyPostgrestFilters(rows, url.searchParams);
      for (const m of matched) Object.assign(m, payloadRaw);
      return route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify(wantsObject ? matched[0] || null : matched)
      });
    }

    if (method === 'DELETE') {
      const matchedIds = new Set(applyPostgrestFilters(rows, url.searchParams).map((r) => r.id));
      db[table] = rows.filter((r) => !matchedIds.has(r.id));
      return route.fulfill({ status: 200, headers, body: JSON.stringify([]) });
    }

    return route.fulfill({ status: 200, headers, body: JSON.stringify([]) });
  });
}

test('full authenticated order lifecycle: create -> 5m lock -> driver accept -> chat -> complete -> 2-way rating', async ({
  browser
}) => {
  test.setTimeout(90_000);
  const db = createMockDb('cust-1');
  const pageErrors = [];

  // 1. CUSTOMER creates an order & verifies 5-minute cancel lock + themed searching card
  const custCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const custPage = await custCtx.newPage();
  custPage.on('pageerror', (e) => pageErrors.push(`customer: ${e.message}`));
  await installMockSupabase(custPage, db);

  await custPage.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(custPage.locator('body')).toContainText('Raka', { timeout: 15_000 });

  await custPage.locator('main button:has-text("Anjem")').first().click();
  await expect(custPage.getByPlaceholder(/cth: FMIPA/i)).toBeVisible();
  await custPage.getByPlaceholder(/cth: FMIPA/i).fill('FMIPA D6 UNNES');
  await custPage.getByPlaceholder(/Tujuan atau tempel link Google Maps/i).fill('Kos Sekaran Gang Mangga');
  await custPage.getByRole('button', { name: /Lanjut/i }).last().click();
  await expect(custPage.getByRole('button', { name: /Pesan sekarang/i })).toBeVisible();
  await custPage.getByRole('button', { name: /Pesan sekarang/i }).click();

  await expect(custPage.locator('body')).toContainText('Mencari driver UNNES...');
  await expect(custPage.getByRole('button', { name: /Batalkan pesanan \(4m/i })).toBeDisabled();
  expect(db.orders).toHaveLength(1);
  const createdOrderId = db.orders[0].id;
  await custCtx.close();

  // 2. DRIVER accepts order, sees 4-digit PIN & safety buttons, chats, completes, rates customer
  db.activeUserId = 'drv-1';
  const drvCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const drvPage = await drvCtx.newPage();
  drvPage.on('pageerror', (e) => pageErrors.push(`driver: ${e.message}`));
  await installMockSupabase(drvPage, db);

  await drvPage.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(drvPage.locator('body')).toContainText('Bima', { timeout: 15_000 });
  await drvPage.getByRole('button', { name: /Driver/i }).first().click();
  await expect(drvPage.locator('body')).toContainText('Order board UNNES');
  await expect(drvPage.locator('body')).toContainText('FMIPA D6 UNNES');

  // Accept order
  await drvPage.getByRole('button', { name: /Ambil/i }).first().click();
  const confirmTake = drvPage.getByRole('button', { name: /Ya, ambil/i });
  if (await confirmTake.isVisible().catch(() => false)) {
    await confirmTake.click();
  }
  await expect.poll(() => db.orders[0].status).toBe('accepted');

  // Detail modal auto-opens on accept (waitFor respects timeout; isVisible does not!)
  const pinLabel = drvPage.getByText('Kode ketemu');
  const alreadyOpen = await pinLabel.waitFor({ state: 'visible', timeout: 4_000 }).then(() => true).catch(() => false);
  if (!alreadyOpen) {
    await drvPage.locator('button:has-text("FMIPA D6 UNNES")').first().click();
  }
  await expect(pinLabel).toBeVisible();
  await expect(drvPage.getByRole('button', { name: /Bagikan rute/i })).toBeVisible();
  await expect(drvPage.getByRole('link', { name: /CS \/ Darurat/i })).toBeVisible();

  // Send chat message
  await drvPage.getByRole('tab', { name: /Chat/i }).click();
  const chatInput = drvPage.getByPlaceholder(/Tulis pesan|Ketik pesan/i);
  await chatInput.fill('Siap kak, otw FMIPA D6 ya!');
  await chatInput.press('Enter');
  await expect(drvPage.locator('body')).toContainText('Siap kak, otw FMIPA D6 ya!');
  expect(db.order_messages.some((m) => m.order_id === createdOrderId)).toBe(true);

  // Back to overview -> step Otw -> Jalan -> Selesai (simulate mutual confirmation by customer too)
  await drvPage.getByRole('tab', { name: /Ringkasan/i }).click();
  await drvPage.getByRole('button', { name: /Otw menuju lokasi/i }).click();
  await drvPage.getByRole('button', { name: /Ya, Otw/i }).click();
  await expect.poll(() => db.orders[0].status).toBe('heading');

  await drvPage.getByRole('button', { name: /Sedang mengantar/i }).click();
  await drvPage.getByRole('button', { name: /Ya, sedang mengantar/i }).click();
  await expect.poll(() => db.orders[0].status).toBe('in_progress');

  // Driver clicks Selesaikan order -> waits for customer confirmation (mutual completion!)
  await drvPage.getByRole('button', { name: /Selesaikan order/i }).click();
  await drvPage.getByRole('button', { name: /Ya, tandai selesai/i }).click();
  await expect.poll(() => db.orders[0].driver_confirmed_done).toBe(true);
  await expect(drvPage.locator('body')).toContainText('Menunggu konfirmasi customer');

  // Reopen as customer to confirm mutual completion!
  db.activeUserId = 'cust-1';
  const custCtx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const custPage2 = await custCtx2.newPage();
  custPage2.on('pageerror', (e) => pageErrors.push(`customer-confirm: ${e.message}`));
  await installMockSupabase(custPage2, db);
  await custPage2.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(custPage2.locator('body')).toContainText('Raka', { timeout: 15_000 });
  await custPage2.locator('button:has-text("FMIPA D6 UNNES")').first().click();
  await expect(custPage2.locator('body')).toContainText('Driver sudah menandai pesanan selesai');
  await custPage2.getByRole('button', { name: /Konfirmasi Selesai/i }).click();
  await custPage2.getByRole('button', { name: /Ya, sudah selesai/i }).click();
  await expect.poll(() => db.orders[0].status).toBe('completed');
  await custCtx2.close();

  // Reload driver view on completed order -> Driver's finished jobs appear in Driver tab
  db.activeUserId = 'drv-1';
  await drvPage.reload({ waitUntil: 'domcontentloaded' });
  await expect(drvPage.locator('body')).toContainText('Bima', { timeout: 15_000 });
  await drvPage.getByRole('button', { name: /Driver/i }).first().click();
  await expect(drvPage.locator('body')).toContainText('Riwayat selesai (1)');
  await expect(drvPage.locator('body')).toContainText('FMIPA D6 UNNES');
  await drvPage.locator('button:has-text("FMIPA D6 UNNES")').first().click();
  await expect(drvPage.locator('body')).toContainText('Nilai pemesan: Raka Pratama');
  await drvPage.getByPlaceholder(/Catatan singkat pemesan/i).fill('Ramah & tepat waktu!');
  await drvPage.getByRole('button', { name: /^Kirim$/ }).last().click();
  await expect(drvPage.locator('body')).toContainText('Rating pemesan:');
  expect(db.orders[0].customer_rating).toBe(5);

  // Verify Chat input is locked on completed order
  await drvPage.getByRole('tab', { name: /Chat/i }).click();
  await expect(drvPage.locator('body')).toContainText(/ruang chat sudah ditutup|chat ditutup|telah selesai|dinonaktifkan|dikunci/i);

  expect(pageErrors).toEqual([]);
  await drvCtx.close();
});

test('authenticated navigation renders Open PO & Arisan panels cleanly', async ({ browser }) => {
  const db = createMockDb('cust-1');
  const pageErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await installMockSupabase(page, db);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('Raka', { timeout: 15_000 });

  await page.getByRole('button', { name: /Open PO/i }).first().click();
  await expect(page.locator('body')).toContainText('Mie Gacoan Banyumanik');

  await page.getByRole('button', { name: /Arisan/i }).first().click();
  await expect(page.locator('body')).toContainText('Arisan Mahasiswa FMIPA');

  expect(pageErrors).toEqual([]);
  await ctx.close();
});

test('renders dedicated Banned permanently screen & Suspend banner with appeal button', async ({ browser }) => {
  const outDir = 'C:\\Users\\MyBook Hype AMD\\.gemini\\antigravity-cli\\brain\\f9eb818d-e06f-4f75-b865-bbc04725c14a\\scratch';
  const dbBan = createMockDb('cust-1');
  dbBan.profiles[0].suspended_until = '2099-12-31T23:59:59.000Z';
  dbBan.profiles[0].suspend_reason = 'Order fiktif berulang 3 kali.';
  const banCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const banPage = await banCtx.newPage();
  await installMockSupabase(banPage, dbBan);
  await banPage.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(banPage.locator('body')).toContainText('Akun Dibanned Permanen', { timeout: 15_000 });
  await expect(banPage.locator('body')).toContainText('Order fiktif berulang 3 kali.');
  await expect(banPage.getByRole('link', { name: /Ajukan Banding via CS WA/i })).toBeVisible();
  await banPage.screenshot({ path: `${outDir}\\banned-desktop.png` });
  await banCtx.close();

  const dbSusp = createMockDb('cust-1');
  dbSusp.profiles[0].suspended_until = new Date(Date.now() + 2 * 3600_000 + 15 * 60_000).toISOString();
  dbSusp.profiles[0].suspend_reason = 'Terlalu sering membatalkan pesanan aktif.';
  const suspCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const suspPage = await suspCtx.newPage();
  await installMockSupabase(suspPage, dbSusp);
  await suspPage.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(suspPage.locator('body')).toContainText('Akun sedang disuspend sementara', { timeout: 15_000 });
  await expect(suspPage.locator('body')).toContainText('Terlalu sering membatalkan pesanan aktif.');
  await expect(suspPage.getByRole('link', { name: /Ajukan Banding/i })).toBeVisible();
  await suspPage.screenshot({ path: `${outDir}\\suspend-desktop.png` });
  await suspCtx.close();
});

test('clean profile readiness chips & polished Driver cockpit on desktop and mobile', async ({ browser }) => {
  const outDir = 'C:\\Users\\MyBook Hype AMD\\.gemini\\antigravity-cli\\brain\\f9eb818d-e06f-4f75-b865-bbc04725c14a\\scratch';
  const dbCust = createMockDb('cust-1');
  const pageErrors = [];

  const custCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const custPage = await custCtx.newPage();
  custPage.on('pageerror', (e) => pageErrors.push(e.message));
  await installMockSupabase(custPage, dbCust);

  await custPage.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(custPage.locator('body')).toContainText('Raka', { timeout: 15_000 });
  await custPage.getByRole('button', { name: /Daftar driver/i }).click();

  await expect(custPage.locator('body')).toContainText('Badge Rekomendasi Admin');
  await expect(custPage.getByRole('button', { name: /Lengkapi 2 syarat driver/i })).toBeVisible();
  await custPage.screenshot({ path: `${outDir}\\profile-clean-desktop.png` });
  await custCtx.close();

  const dbDrv = createMockDb('drv-1');
  dbDrv.orders.push({
    id: 'ord-preview-1',
    customer_id: 'cust-1',
    customer_name: 'Raka Pratama',
    service_type: 'anjem',
    pickup_detail: 'FMIPA Gedung D6',
    dropoff_detail: 'Kos Sekaran Gang Mangga',
    distance_km: 1.4,
    service_fee: 7000,
    goods_total: 0,
    total_price: 7000,
    payment_method: 'qris',
    payment_status: 'unpaid',
    status: 'open',
    created_at: new Date().toISOString()
  });
  const drvCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const drvPage = await drvCtx.newPage();
  drvPage.on('pageerror', (e) => pageErrors.push(e.message));
  await installMockSupabase(drvPage, dbDrv);

  await drvPage.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(drvPage.locator('body')).toContainText('Bima', { timeout: 15_000 });
  await drvPage.getByRole('button', { name: /Driver/i }).first().click();

  await expect(drvPage.locator('body')).toContainText('Siap Terima Order');
  await expect(drvPage.locator('body')).toContainText('QRIS Dinamis OK');
  await expect(drvPage.getByRole('button', { name: /Matikan Online/i })).toBeVisible();
  await drvPage.screenshot({ path: `${outDir}\\driver-panel-desktop.png` });

  await drvPage.setViewportSize({ width: 390, height: 844 });
  await drvPage.waitForTimeout(250);
  const overflow = await drvPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
  await drvPage.screenshot({ path: `${outDir}\\driver-panel-mobile.png` });

  expect(pageErrors).toEqual([]);
  await drvCtx.close();
});

test('driver with static-only QRIS is blocked from accepting orders and prompted to re-upload', async ({ browser }) => {
  const outDir = 'C:\\Users\\MyBook Hype AMD\\.gemini\\antigravity-cli\\brain\\f9eb818d-e06f-4f75-b865-bbc04725c14a\\scratch';
  const db = createMockDb('drv-1');
  db.profiles[1].qris_url = 'https://mock.supabase.co/storage/v1/object/public/driver-qris/static-only.png';
  db.profiles[1].qris_payload = '';
  db.orders.push({
    id: 'ord-static-test',
    customer_id: 'cust-1',
    customer_name: 'Raka Pratama',
    service_type: 'anjem',
    pickup_detail: 'Gerbang Utama UNNES',
    dropoff_detail: 'Sekaran Raya',
    service_fee: 7000,
    goods_total: 0,
    total_price: 7000,
    payment_method: 'qris',
    payment_status: 'unpaid',
    status: 'open',
    created_at: new Date().toISOString()
  });

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  await installMockSupabase(page, db);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('Bima', { timeout: 15_000 });
  await page.getByRole('button', { name: /Driver/i }).first().click();

  await expect(page.locator('body')).toContainText('QRIS kamu masih statis / belum terbaca otomatis.');
  await expect(page.getByRole('button', { name: /Upload QRIS/i }).first()).toBeVisible();

  // Verify the QRIS upload guide dialog opens cleanly
  await page.getByRole('button', { name: /Tata cara/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Cara Upload QRIS yang Benar');
  await expect(page.getByRole('dialog')).toContainText('Yang diterima');
  await expect(page.getByRole('dialog')).toContainText('Otomatis ditolak');
  await expect(page.getByRole('dialog')).toContainText('DANA');
  await page.screenshot({ path: `${outDir}\\qris-guide-dialog.png` });
  await page.getByRole('button', { name: /Mengerti/i }).click();

  await page.getByRole('button', { name: /Upload QRIS/i }).last().click();
  await expect(page.locator('body')).toContainText('QRIS Dinamis belum valid');
  expect(db.orders[0].status).toBe('open');

  await ctx.close();
});

test('interactive game-style spotlight tour highlights elements cleanly on desktop and mobile', async ({ browser }) => {
  const outDir = 'C:\\Users\\MyBook Hype AMD\\.gemini\\antigravity-cli\\brain\\f9eb818d-e06f-4f75-b865-bbc04725c14a\\scratch';
  const db = createMockDb('drv-1');
  db.orders.push({
    id: 'ord-tour-1',
    customer_id: 'cust-1',
    customer_name: 'Raka Pratama',
    service_type: 'anjem',
    pickup_detail: 'FMIPA Gedung D6',
    dropoff_detail: 'Kos Sekaran Gang Mangga',
    distance_km: 1.4,
    service_fee: 7000,
    goods_total: 0,
    total_price: 7000,
    payment_method: 'qris',
    payment_status: 'unpaid',
    status: 'open',
    created_at: new Date().toISOString()
  });
  const pageErrors = [];

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await installMockSupabase(page, db);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('Bima', { timeout: 15_000 });
  await page.getByRole('button', { name: /Driver/i }).first().click();

  // Launch Driver spotlight tour
  await page.getByRole('button', { name: /^Tur$/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Misi 1 / 4');
  await expect(page.getByRole('dialog')).toContainText('Nyalakan Mode Online');
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${outDir}\\tour-driver-desktop.png` });

  // Advance to last step (Order board) and finish
  await page.getByRole('button', { name: /Lanjut/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Misi 2 / 4');
  await page.getByRole('button', { name: /Lanjut/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Misi 3 / 4');
  await page.getByRole('button', { name: /Lanjut/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Misi 4 / 4');
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${outDir}\\tour-driver-board-desktop.png` });
  await page.getByRole('button', { name: /Selesai!/i }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  // Check mobile Home Mockup Tutorial Studio (Cara Cust Pesan & Cara Jadi Driver)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Beranda/i }).first().click();
  await page.getByRole('button', { name: /^Tur$/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Tutorial Interaktif Nesstip');
  await expect(page.getByRole('dialog')).toContainText('Mode Mockup Aman');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}\\tutorial-mobile.png` });

  // Switch to desktop to capture both tracks clearly
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}\\tutorial-cust-desktop.png` });
  await page.getByRole('button', { name: /Cara Jadi Driver/i }).click();
  await page.getByRole('button', { name: /Lanjut/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Upload QRIS Dinamis Valid');
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}\\tutorial-driver-desktop.png` });
  await page.getByRole('button', { name: /^Tutup$/i }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  expect(pageErrors).toEqual([]);
  await ctx.close();
});

test('other customers can see driver completed order count and public reviews via RPC', async ({ browser }) => {
  const db = createMockDb('cust-1');
  db.orders = []; // Customer has 0 own orders!
  db.publicDriverStats = [
    { driver_id: 'drv-1', completed_count: 14, rating_count: 9, rating_avg: 4.9 }
  ];
  db.publicDriverReviews = [
    {
      id: 'rev-pub-1',
      driver_id: 'drv-1',
      customer_name: 'Nadia',
      rating: 5,
      review: 'Driver super ramah dan tepat waktu ke FMIPA!',
      service_type: 'anjem',
      created_at: new Date().toISOString()
    }
  ];

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  await installMockSupabase(page, db);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('Raka', { timeout: 15_000 });
  await expect(page.locator('body')).toContainText('14 selesai');
  await expect(page.locator('body')).toContainText('4.9');

  await page.locator('button:has-text("Bima Sakti")').first().click();
  await expect(page.getByRole('dialog')).toContainText('14');
  await expect(page.getByRole('dialog')).toContainText('9');
  await expect(page.getByRole('dialog')).toContainText('Driver super ramah dan tepat waktu ke FMIPA!');
  await expect(page.getByRole('dialog')).toContainText('Nadia');

  await ctx.close();
});
