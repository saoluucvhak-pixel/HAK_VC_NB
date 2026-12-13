'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** G3-E: Cài đặt → Tham số: khối "Ngưỡng cảnh báo khi nhập liệu" — ADMIN sửa (số dương, ghi nhật ký), KE_TOAN chỉ xem và API từ chối ghi. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('../tools/dev-server');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const SHOTS = process.env.DGVC_SHOTS || '';
const VW = Number(process.env.DGVC_VW || 1366);
const PW = 'HakGroup2026';
test('Ngưỡng cảnh báo nhập liệu trong Cài đặt: ADMIN sửa + nhật ký + kiểm số dương; KE_TOAN chỉ xem', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: VW, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `g3-${name}-${VW}.png`) }); } };
  const nav = async (label) => { await page.locator('nav button', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  const login = async (u) => {
    await page.getByLabel('Tên đăng nhập').fill(u); await page.getByLabel('Mật khẩu', { exact: true }).fill(PW);
    await page.getByRole('button', { name: 'Vào phần mềm' }).click(); await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  };
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    const { store, svc } = srv.ctx;
    const r = await svc.auth.saveUser({ record: { username: 'ketoan.dh', role: 'KE_TOAN', unitCode: 'DH' }, create: true, user: { username: 'phuthuy.apple@gmail.com' } });
    await svc.auth.setFirstPassword({ username: 'ketoan.dh', newPassword: PW, setupCode: r.setupCode });

    await nav('Cài đặt'); await page.getByRole('tab', { name: 'Tham số tính' }).click();
    const card = page.locator('[data-testid="thresholds-card"]'); await card.waitFor();
    const kg = card.getByLabel(/Phiếu cân: khối lượng/); const qty = card.getByLabel(/số lượng một dòng/); const price = card.getByLabel(/đơn giá vượt/);
    assert.equal(await kg.inputValue(), '100.000', 'mặc định 100.000');
    await shot('nguong-canh-bao');
    // số không dương → lỗi nội tuyến, không ghi
    await kg.fill('0'); await card.getByRole('button', { name: 'Lưu ngưỡng cảnh báo' }).click();
    assert.equal(await kg.getAttribute('aria-invalid'), 'true');
    assert.match(await card.locator('label', { hasText: 'Phiếu cân: khối lượng' }).locator('.field-err').innerText(), /lớn hơn 0/);
    assert.ok(!store.get('CONFIG', 'IMPORT_REVIEW_KG_ABOVE'), 'chưa ghi gì');
    // lưu hợp lệ: ghi CONFIG + nhật ký; có hiệu lực ngay cho lần xem trước sau
    await kg.fill('50.000'); await price.fill('80.000'); await card.getByLabel(/Lý do thay đổi/).fill('siết kiểm tra');
    await card.getByRole('button', { name: 'Lưu ngưỡng cảnh báo' }).click();
    await page.locator('.toast', { hasText: /Đã lưu 2 ngưỡng cảnh báo/ }).first().waitFor();
    assert.equal(store.get('CONFIG', 'IMPORT_REVIEW_KG_ABOVE').config_value, '50000');
    assert.equal(store.get('CONFIG', 'IMPORT_REVIEW_FUEL_PRICE_ABOVE').config_value, '80000');
    const audit = store.all('AUDIT_LOG').filter((a) => a.action === 'CONFIG_SAVE' && /IMPORT_REVIEW/.test(a.entity_id || a.record_id || JSON.stringify(a)));
    assert.equal(audit.length, 2, 'mỗi ngưỡng đổi có 1 dòng nhật ký');
    assert.ok(audit.every((a) => a.username === 'phuthuy.apple@gmail.com' && a.reason === 'siết kiểm tra'));
    assert.equal(await page.evaluate(() => window.DGVC.state.boot.config.IMPORT_REVIEW_KG_ABOVE), '50000');
    assert.equal(await page.locator('[data-testid="thresholds-card"]').getByLabel(/Phiếu cân: khối lượng/).inputValue(), '50.000');

    // KE_TOAN: chỉ xem, không có nút lưu, API từ chối
    await page.getByRole('button', { name: 'Đăng xuất' }).click(); await page.getByLabel('Tên đăng nhập').waitFor();
    await login('ketoan.dh');
    await nav('Cài đặt'); await page.getByRole('tab', { name: 'Tham số tính' }).click();
    const card2 = page.locator('[data-testid="thresholds-card"]'); await card2.waitFor();
    assert.equal(await card2.getByRole('button', { name: 'Lưu ngưỡng cảnh báo' }).count(), 0);
    assert.equal(await card2.getByLabel(/Phiếu cân: khối lượng/).evaluate((e) => e.readOnly), true);
    assert.equal(await card2.getByLabel(/Phiếu cân: khối lượng/).inputValue(), '50.000');
    await card2.getByText('Chỉ ADMIN sửa được các ngưỡng này.').waitFor();
    await shot('nguong-chi-xem');
    const denied = await page.evaluate(async () => { try { await window.DGVC.api('config.save', { key: 'IMPORT_REVIEW_KG_ABOVE', value: '1' }, { quiet: true }); return 'ok'; } catch (e) { return e.code; } });
    assert.equal(denied, 'FORBIDDEN');
    assert.equal(store.get('CONFIG', 'IMPORT_REVIEW_KG_ABOVE').config_value, '50000', 'không đổi');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
