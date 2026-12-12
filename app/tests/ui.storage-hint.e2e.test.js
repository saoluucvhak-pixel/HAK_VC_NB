'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** 1.14.0: Cài đặt → Sao lưu → thẻ "Lưu trữ theo năm" hiện thống kê dung lượng kho (API storage.stats) và gợi ý lưu trữ khi dữ liệu phình. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start } = require('../tools/dev-server');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const PW = 'HakGroup2026';
test('Thẻ Lưu trữ theo năm: có thống kê kho; gợi ý lưu trữ khi vượt ngưỡng', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    await page.locator('nav button', { hasText: 'Cài đặt' }).first().click();
    await page.getByRole('tab', { name: 'Dữ liệu & sao lưu' }).click();
    const hint = page.locator('[data-testid="storage-hint"]'); await hint.waitFor();
    assert.match(await hint.innerText(), /phiếu cân.*dòng nhật ký/);
    assert.doesNotMatch(await hint.innerText(), /Nên lưu trữ/, 'dữ liệu mẫu nhỏ: chưa gợi ý');
    const stats = await page.evaluate(() => window.DGVC.api('storage.stats', {}));
    assert.equal(typeof stats.suggestArchive, 'boolean'); assert.ok(stats.thresholds.phieuCanRows > 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
