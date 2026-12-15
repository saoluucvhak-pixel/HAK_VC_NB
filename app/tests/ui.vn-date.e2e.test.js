'use strict';
/** Giao diện thật (Chromium, múi giờ UTC, đồng hồ ở 00:30 ngày 15/12/2026 giờ Việt Nam): nạp được shared/vnDate.js, "hôm nay" ra ngày Việt Nam. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start } = require('../tools/dev-server');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const NOW = Date.parse('2026-12-14T17:30:00Z');

test('Giao diện giờ UTC lúc 00:30 giờ Việt Nam: D.today() và mốc "nhập hôm nay" theo ngày Việt Nam', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 120000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, locale: 'vi-VN' });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' }); // máy đặt múi giờ UTC
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.clock.setFixedTime(NOW);
    await page.goto(srv.url);
    await page.waitForFunction(() => window.DGVC && typeof window.DGVC.today === 'function' && window.HAKVN);
    const got = await page.evaluate(() => ({ utc: new Date().toISOString().slice(0, 10), local: new Date().getDate(), today: window.DGVC.today(), start: window.HAKVN.vnDayStartIso() }));
    assert.equal(got.utc, '2026-12-14'); assert.equal(got.local, 14, 'trình duyệt đang chạy giờ UTC');
    assert.equal(got.today, '2026-12-15');
    assert.equal(got.start, '2026-12-14T17:00:00.000Z');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
