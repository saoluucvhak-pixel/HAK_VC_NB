'use strict';
const { completeAccountSetup } = require('./ui-login-setup');
/** G3-D: chế độ tài khoản tự KHÓA màn hình khi không chuột/phím quá SESSION_IDLE_MINUTES; màn đang mở + form đang gõ được giữ nguyên sau khi nhập lại mật khẩu;
 *  người dùng còn thao tác thì phiên phía máy chủ được giữ (không hết hạn); chế độ một người dùng không khóa. Đồng hồ rút ngắn bằng CONFIG (0,06 phút = 3,6 giây). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('../tools/dev-server');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const SHOTS = process.env.DGVC_SHOTS || '';
const VW = Number(process.env.DGVC_VW || 1366);
const PW = 'HakGroup2026';
test('Khóa màn hình khi không thao tác: giữ nguyên màn + form đang gõ, mở khóa bằng mật khẩu, keepalive, SINGLE không khóa', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 240000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: VW, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `g3-${name}-${VW}.png`) }); } };
  const lock = page.locator('[data-testid="idle-lock"]');
  try {
    await page.goto(srv.url);
    await page.getByRole('textbox', { name: 'Thư mục dữ liệu' }).fill(path.join(srv.home, 'DGVC_DATA'));
    await page.getByRole('button', { name: 'Tiếp' }).click(); await page.locator('.unit-pick label', { hasText: 'DH —' }).click();
    await page.getByRole('button', { name: 'Tiếp' }).click(); await page.getByRole('button', { name: 'Tiếp' }).click(); await completeAccountSetup(page); await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    assert.equal(await page.evaluate(() => window.DGVC.state.boot.loginMode), 'ACCOUNT');
    const ctx = srv.ctx;
    await ctx.store.transaction((tx) => tx.update('CONFIG', 'SESSION_IDLE_MINUTES', { config_value: '0.06' }), { user: 'test' });
    await page.evaluate(() => window.DGVC.refreshBoot());
    await page.locator('nav button', { hasText: 'Giao nhận dầu' }).first().click();
    await page.getByRole('heading', { name: 'Giao nhận dầu' }).first().waitFor();

    // đang gõ dở một form (Nhập tay dòng dầu) rồi bỏ máy
    await page.getByRole('button', { name: 'Nhập tay' }).click();
    const dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' });
    await dlg.getByLabel(/Biển số \/ mã xe/).fill('DH_TEST');
    await dlg.getByLabel(/Số lít/).fill('-100');
    await lock.waitFor({ timeout: 15000 });
    await shot('man-khoa');
    assert.equal(await page.locator('[data-testid="idle-lock-password"]').evaluate((e) => e === document.activeElement), true, 'focus vào ô mật khẩu');
    // phím Esc không đóng hộp thoại bên dưới
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    assert.equal(await page.locator('.modal').count(), 1, 'form bên dưới còn nguyên');
    assert.equal(await lock.count(), 1);

    // mật khẩu sai → báo lỗi, vẫn khóa
    await page.locator('[data-testid="idle-lock-password"]').fill('SaiMatKhau1');
    await page.locator('[data-testid="idle-lock-unlock"]').click();
    await lock.locator('.field-err').waitFor();
    assert.equal(await lock.count(), 1);
    await shot('man-khoa-sai-mat-khau');
    // mật khẩu đúng → mở khóa; màn Giao nhận dầu + form + giá trị đang gõ còn nguyên; phiên mới dùng được
    await page.locator('[data-testid="idle-lock-password"]').fill(PW);
    await page.locator('[data-testid="idle-lock-unlock"]').click();
    await lock.waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('dialog', { name: 'Nhập tay dòng dầu' }).count(), 1, 'form còn mở');
    assert.equal(await dlg.getByLabel(/Biển số \/ mã xe/).inputValue(), 'DH_TEST');
    assert.equal(await dlg.getByLabel(/Số lít/).inputValue(), '-100', 'số âm bù trừ không mất');
    assert.equal(await page.evaluate(() => window.DGVC.state.view), 'fuel');
    assert.equal((await page.evaluate(() => window.DGVC.api('auth.me', {}))).user.username, 'phuthuy.apple@gmail.com');
    await dlg.getByRole('button', { name: 'Hủy' }).click().catch(() => {}); await page.keyboard.press('Escape').catch(() => {});

    // còn thao tác (di chuột) thì KHÔNG khóa và phiên máy chủ không hết hạn dù tổng thời gian > hạn idle
    for (let i = 0; i < 14; i++) { await page.mouse.move(100 + i * 5, 200 + i * 3); await page.waitForTimeout(500); }
    assert.equal(await lock.count(), 0, 'đang thao tác → không khóa');
    assert.equal((await page.evaluate(() => window.DGVC.api('auth.me', {}, { quiet: true }))).user.role, 'ADMIN', 'phiên máy chủ còn hiệu lực nhờ keepalive');

    // chế độ một người dùng: không khóa
    await page.evaluate(() => { window.DGVC.state.boot.loginMode = 'SINGLE'; });
    await page.waitForTimeout(5500);
    assert.equal(await lock.count(), 0, 'SINGLE không khóa');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
