import { expect, test } from '@playwright/test';

test('boot splash renders global theme and transitions to landing cleanly', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  await page.addInitScript(() => {
    localStorage.setItem(
      'nesstip_loading_settings_v1',
      JSON.stringify({
        theme: 'midnight-campus',
        duration_ms: 800,
        tagline: 'Anjem & Jastip Kampus Sekaran',
        status_text: 'Menyiapkan layanan...',
        show_route: true
      })
    );
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[role="status"]')).toHaveAttribute('aria-label', 'Memuat Nesstip');
  await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10_000 });

  const overflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  }));
  expect(overflow.scrollW).toBeLessThanOrEqual(overflow.innerW);
  expect(pageErrors).toEqual([]);
});

test('map loads real OSM/Esri tiles without API key watermark and zooms out past 100km', async ({ page }) => {
  const pageErrors = [];
  let loadedTiles = 0;
  let failedTiles = 0;
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('response', (res) => {
    if (/tile\.openstreetmap\.org|arcgisonline\.com/i.test(res.url())) {
      if (res.ok()) loadedTiles += 1;
      else failedTiles += 1;
    }
  });

  await page.addInitScript(() => {
    localStorage.setItem(
      'nesstip_loading_settings_v1',
      JSON.stringify({ theme: 'unnes-classic', duration_ms: 300, show_route: true })
    );
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1800);

  const zoomOut = page.getByRole('button', { name: 'Perkecil peta' });
  for (let i = 0; i < 6; i += 1) {
    await zoomOut.click();
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(1200);

  const layerBtn = page.getByRole('button', { name: /Ganti tampilan peta/i });
  await expect(layerBtn).toContainText('Jalan');
  await layerBtn.click();
  await expect(layerBtn).toContainText('Bersih');
  await layerBtn.click();
  await expect(layerBtn).toContainText('Satelit');
  await page.waitForTimeout(1200);

  expect(failedTiles).toBe(0);
  expect(loadedTiles).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
});

test('/qna reflects 5-minute cancel policy and has zero mobile overflow', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  await page.goto('/qna', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('5 menit');
  await expect(page.locator('body')).not.toContainText('1 menit 15 detik');

  const overflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  }));
  expect(overflow.scrollW).toBeLessThanOrEqual(overflow.innerW);
  expect(pageErrors).toEqual([]);
  await ctx.close();
});

test('all service pages & invite deep links have zero mobile overflow', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  for (const route of ['/anjem-unnes', '/jastip-unnes', '/menfess', '/privacy', '/terms']) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    const ov = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth
    }));
    expect(ov.scrollW, `overflow on ${route}`).toBeLessThanOrEqual(ov.innerW);
  }

  await page.addInitScript(() => {
    localStorage.setItem('nesstip_loading_settings_v1', JSON.stringify({ theme: 'unnes-classic', duration_ms: 300 }));
  });
  await page.goto('/arisan/TestCode12', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('Arisan Nesstip');
  await page.goto('/po/test-po-123', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText('Open PO');

  expect(pageErrors).toEqual([]);
  await ctx.close();
});
