'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** 1.14.2 — giao diện:
 *  (1) form đang nhập dở: bấm Hủy / Esc → hộp "Bỏ thay đổi chưa lưu?" (Hủy = giữ nguyên, Bỏ thay đổi = đóng); form chưa sửa thì đóng ngay;
 *  (2) dòng dầu ở kỳ ĐÃ KHÓA, người không có quyền mở khóa: không có Xóa / Lưu, kho nhận dầu chỉ đọc, có dòng giải thích;
 *      kỳ ĐÃ XÁC NHẬN: không có Xóa. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start } = require('../tools/dev-server');
const { FILE, CONTRACT, rid } = require('./install');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const PW = 'HakGroup2026';
test('1.14.2: hỏi trước khi bỏ dữ liệu đang nhập; dòng dầu ở kỳ đã khóa / đã xác nhận', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const native = []; page.on('dialog', async (d) => { native.push(d.message()); await d.dismiss(); });
  const nav = async (label) => { await page.locator('nav button', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  const ask = () => page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    const { svc } = srv.ctx; const contractId = CONTRACT.DH;
    const b = await svc.import.preview({ importType: 'GIAO_NHAN_DAU', contractId, filePath: FILE.DH, user: 'k' }); await svc.import.confirm({ batchId: b.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });

    // (1) Nhập tay dòng dầu
    await nav('Giao nhận dầu'); await page.getByRole('heading', { name: 'Giao nhận dầu' }).first().waitFor(); await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Nhập tay' }).click();
    let dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' }); await dlg.waitFor();
    await dlg.getByRole('button', { name: 'Hủy' }).click(); await dlg.waitFor({ state: 'detached' }); // chưa sửa → đóng ngay, không hỏi
    assert.equal(await ask().count(), 0);
    await page.getByRole('button', { name: 'Nhập tay' }).click(); dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' }); await dlg.waitFor();
    const qty = dlg.getByLabel(/Số lít/); await qty.pressSequentially('1.500');
    await dlg.getByRole('button', { name: 'Hủy' }).click();
    await ask().waitFor();
    await ask().getByRole('button', { name: 'Hủy' }).click(); await ask().waitFor({ state: 'detached' });
    assert.equal(await dlg.count(), 1, 'Hủy ở hộp hỏi lại: form vẫn mở');
    assert.equal(await qty.inputValue(), '1.500', 'giữ nguyên số đang gõ');
    await page.keyboard.press('Escape'); await ask().waitFor();
    await ask().getByRole('button', { name: 'Bỏ thay đổi' }).click(); await dlg.waitFor({ state: 'detached' });
    assert.equal(await ask().count(), 0);
    // vượt trần kỹ thuật: số lít / đơn giá > 1 tỷ bị chặn ngay ở form
    await page.getByRole('button', { name: 'Nhập tay' }).click(); dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' }); await dlg.waitFor();
    const bad = await dlg.locator('.form').first().evaluate((f) => { f.set ? f.set({ qty_liter: 2e9 }) : null; return typeof f.validate === 'function' ? f.validate().length : -1; });
    assert.ok(bad !== 0, 'giá trị quá lớn không qua được kiểm tra');
    await page.keyboard.press('Escape'); if (await ask().count()) await ask().getByRole('button', { name: 'Bỏ thay đổi' }).click();
    await dlg.waitFor({ state: 'detached' });

    // (2) giả lập dòng dầu thuộc kỳ đã khóa / đã xác nhận (tài khoản thử là KE_TOAN không có quyền mở khóa → ẩn Lưu/Xóa)
    const setPeriod = (status) => page.evaluate((st) => {
      const D = window.DGVC; D.__api = D.__api || D.api;
      D.api = async (a, p, o) => { const r = await D.__api(a, p, o); if (a === 'fuel.list' && r && r.items) r.items = r.items.map((x) => ({ ...x, period: { period_id: 'KY-X', period_code: 'KY-X', status: st } })); return r; };
      D.state.boot.user.role = 'KE_TOAN'; D.state.boot.user.canUnlock = false; // kế toán không có quyền mở khóa
    }, status);
    await setPeriod('DA_KHOA');
    await nav('Phiếu cân'); await nav('Giao nhận dầu'); await page.waitForTimeout(600);
    await page.locator('.card.flush tbody tr').first().click();
    let fd = page.locator('.modal').last(); await fd.waitFor();
    await fd.locator('[data-testid="fuel-locked-note"]').waitFor();
    assert.equal(await fd.getByRole('button', { name: 'Xóa' }).count(), 0, 'kỳ đã khóa: không có Xóa');
    assert.equal(await fd.getByRole('button', { name: 'Lưu' }).count(), 0, 'không có quyền mở khóa: không có Lưu');
    assert.ok(await fd.getByRole('button', { name: 'Đóng', exact: true }).count() >= 1, 'có nút Đóng');
    assert.equal(await fd.getByLabel('Kho nhận dầu').evaluate((e) => e.readOnly || e.disabled), true, 'kho nhận dầu chỉ đọc');
    await fd.getByRole('button', { name: 'Đóng', exact: true }).last().click(); await fd.waitFor({ state: 'detached' });

    await setPeriod('DA_XAC_NHAN');
    await nav('Phiếu cân'); await nav('Giao nhận dầu'); await page.waitForTimeout(600);
    await page.locator('.card.flush tbody tr').first().click();
    fd = page.locator('.modal').last(); await fd.waitFor();
    assert.equal(await fd.getByRole('button', { name: 'Xóa' }).count(), 0, 'kỳ đã xác nhận: không có Xóa');
    assert.equal(await fd.locator('[data-testid="fuel-locked-note"]').count(), 0);
    assert.equal(await fd.getByRole('button', { name: 'Lưu' }).count(), 1, 'đã xác nhận: vẫn sửa được mô tả (có lý do)');
    await page.keyboard.press('Escape'); if (await ask().count()) await ask().getByRole('button', { name: 'Bỏ thay đổi' }).click();
    assert.deepEqual(native, [], 'không còn hộp confirm của trình duyệt');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
