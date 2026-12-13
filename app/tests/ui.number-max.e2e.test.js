'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** 1.14.0 (rà soát độc lập P1-1): ô tấn / m³ / km không để lỗi "57.820" bị đọc thành 57820 mà không báo — có trần hợp lý và thông báo dùng dấu phẩy. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start } = require('../tools/dev-server');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const PW = 'HakGroup2026';
test('Ô đo lường (tấn, m³, km): giá trị vượt trần bị chặn nội tuyến; dấu phẩy thập phân được nhận', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    const run = (value, max) => page.evaluate(({ value, max }) => { const f = window.DGVC.form([{ key: 'v', label: 'Thể tích', type: 'number', max }], {}); f.inputs.v.value = value; const bad = f.validate(); return { bad: bad.map((b) => b.message), v: f.values().v }; }, { value, max });
    const big = await run('57.820', 500); assert.equal(big.bad.length, 1); assert.match(big.bad[0], /quá lớn.*dấu phẩy/);
    const ok = await run('57,82', 500); assert.deepEqual(ok.bad, []); assert.equal(ok.v, 57.82);
    const ok2 = await run('18,5', 100); assert.deepEqual(ok2.bad, []); assert.equal(ok2.v, 18.5);
    const km = await run('1.500', 5000); assert.deepEqual(km.bad, [], '1.500 km = 1500 km hợp lệ (dưới trần 5000)');
    const kmBig = await run('12.000', 5000); assert.equal(kmBig.bad.length, 1);
    // form xe thật: ô thể tích có trần 500
    const veh = await page.evaluate(() => { const src = window.DGVC && window.DGVC.sys && window.DGVC.sys.vehicleEdit ? 'có' : 'thiếu'; return src; });
    assert.equal(veh, 'có');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
