'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** G3-B: ô số nhập kiểu Việt/quốc tế nhất quán, số âm bù trừ giữ nguyên, lỗi NỘI TUYẾN dưới từng ô (aria-invalid + chữ đỏ + focus ô lỗi đầu), cảnh báo lệch cân ở phiếu cân,
 *  hỏi trước khi đóng khi form đã gõ dở. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('../tools/dev-server');
const { FILE, rid } = require('./install');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const SHOTS = process.env.DGVC_SHOTS || '';
const VW = Number(process.env.DGVC_VW || 1366);
const PW = 'HakGroup2026';
test('Form nhập liệu: lỗi nội tuyến, số kiểu Việt/quốc tế, số âm bù trừ, lệch cân, bảo vệ dữ liệu gõ dở', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: VW, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const dialogs = []; page.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `g3-${name}-${VW}.png`) }); } };
  const nav = async (label) => { await page.locator('nav button', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    const { store, svc } = srv.ctx;
    const a = await svc.import.preview({ importType: 'PHIEU_CAN', filePath: FILE.DH, user: 'k' }); await svc.import.confirm({ batchId: a.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });
    const fuelSample = store.all('GIAO_NHAN_DAU')[0];

    // ── Nhập tay dòng dầu: lỗi nội tuyến ──
    await nav('Giao nhận dầu'); await page.getByRole('heading', { name: 'Giao nhận dầu' }).first().waitFor();
    await page.getByRole('button', { name: 'Nhập tay' }).click();
    const dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' });
    await dlg.getByRole('button', { name: 'Lưu' }).click();
    const veh = dlg.getByLabel(/Biển số \/ mã xe/); const qty = dlg.getByLabel(/Số lít/);
    assert.equal(await veh.getAttribute('aria-invalid'), 'true', 'ô trống bắt buộc: aria-invalid');
    assert.equal(await dlg.locator('label', { hasText: 'Biển số / mã xe' }).locator('.field-err').innerText(), 'Chưa nhập', 'thông báo đỏ dưới ô');
    assert.equal(await veh.evaluate((e) => e === document.activeElement), true, 'focus ô lỗi đầu tiên');
    await shot('form-loi-noi-tuyen');
    // số sai (dấu trừ giữa số) → lỗi nội tuyến "Số nhập sai"
    await qty.fill('12-5'); await dlg.getByLabel(/Đơn giá dầu/).fill('1,2,3'); await dlg.getByRole('button', { name: 'Lưu' }).click();
    assert.equal(await qty.getAttribute('aria-invalid'), 'true');
    assert.match(await dlg.locator('label', { hasText: 'Số lít' }).locator('.field-err').innerText(), /Số nhập sai/);
    assert.match(await dlg.locator('label', { hasText: 'Đơn giá dầu' }).locator('.field-err').innerText(), /Số nhập sai/);
    for (const invalid of ['75kg2', '1e3', '120 đ', '1 2']) {
      await qty.fill(invalid);
      await qty.blur();
      assert.equal(await qty.inputValue(), invalid, 'giữ chuỗi sai để người dùng sửa');
      assert.equal(await qty.getAttribute('aria-invalid'), 'true');
      assert.match(await dlg.locator('label', { hasText: 'Số lít' }).locator('.field-err').innerText(), /Số nhập sai/);
    }
    const unitPrice = dlg.getByLabel(/Đơn giá dầu/);
    await unitPrice.fill('1,2,3');
    await unitPrice.blur();
    assert.equal(await unitPrice.getAttribute('aria-invalid'), 'true');
    // sửa đúng → lỗi tự hết
    await qty.fill('-100'); assert.equal(await dlg.locator('label', { hasText: 'Số lít' }).locator('.field-err').isHidden(), true);
    await qty.blur(); assert.equal(await qty.inputValue(), '-100', 'số âm (bù trừ) không bị mất');
    await qty.fill('-1234,5'); await qty.blur(); assert.equal(await qty.inputValue(), '-1.234,5');
    // số kiểu quốc tế dán vào: 1,234.56 → 1.234,56 (không đọc nhầm thành 1,23456)
    await qty.fill('1,234.56'); await qty.blur(); assert.equal(await qty.inputValue(), '1.234,56');
    const vals = await page.evaluate(() => { const f = document.querySelector('.modal .form'); return f.values(); });
    assert.equal(vals.qty_liter, 1234.56);
    await qty.fill('18.000'); await qty.blur(); assert.equal((await page.evaluate(() => document.querySelector('.modal .form').values())).qty_liter, 18000, '18.000 = 18 nghìn (kiểu Việt)');
    await qty.fill('-100');
    assert.equal((await page.evaluate(() => document.querySelector('.modal .form').values())).qty_liter, -100);
    await dlg.getByRole('button', { name: 'Hủy' }).click(); // 1.14.2: đang nhập dở → hỏi lại, chọn "Bỏ thay đổi"
    const ask1 = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' }); await ask1.waitFor();
    await ask1.getByRole('button', { name: 'Bỏ thay đổi' }).click(); await dlg.waitFor({ state: 'detached' });

    // ── Phiếu cân: lệch cân, lỗi nội tuyến, bảo vệ mất dữ liệu ──
    await nav('Phiếu cân'); await page.getByRole('heading', { name: 'Phiếu cân' }).first().waitFor(); await page.waitForTimeout(600);
    await page.locator('.card.flush tbody tr').first().click();
    const dr = page.getByRole('dialog', { name: 'Chi tiết phiếu cân' }); await dr.waitFor();
    const w1 = dr.getByLabel('Cân lần 1'); const w2 = dr.getByLabel('Cân lần 2'); const net = dr.getByLabel('KL hàng (KG)');
    await w1.fill('10000'); await w2.fill('30.000'); await net.fill('25.000');
    assert.equal(await w1.inputValue(), '10.000'); assert.equal(await w2.inputValue(), '30.000');
    const mm = dr.locator('[data-testid="kg-mismatch"]');
    await mm.waitFor(); assert.match(await mm.innerText(), /Lệch cân.*20\.000.*25\.000/);
    await shot('phieu-lech-can');
    await net.fill('20.000'); assert.equal(await mm.isHidden(), true, 'khớp → hết cảnh báo');
    await net.fill('20-5'); await dr.getByRole('button', { name: 'Lưu thay đổi' }).click();
    assert.equal(await net.getAttribute('aria-invalid'), 'true');
    assert.match(await dr.locator('label', { hasText: 'KL hàng' }).locator('.field-err').innerText(), /Số nhập sai/);
    assert.equal(await net.evaluate((e) => e === document.activeElement), true, 'focus ô lỗi');
    // gõ dở rồi đóng → hỏi lại (không mất im lặng)
    await page.keyboard.press('Escape');
    const ask2 = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' }); await ask2.waitFor();
    assert.match(await ask2.innerText(), /chưa lưu/, 'hỏi trước khi bỏ dữ liệu đang gõ');
    await ask2.getByRole('button', { name: 'Hủy' }).click(); await ask2.waitFor({ state: 'detached' });
    assert.equal(await dr.count(), 1, 'chưa đóng');
    // lưu hợp lệ: 10.000 / 30.000 / 20.000 → ghi đúng số (không lệch 1000 lần)
    const id = await page.evaluate(() => 0); void id;
    await net.fill('20.000'); await dr.getByLabel('Lý do sửa').fill('thử G3');
    await dr.getByRole('button', { name: 'Lưu thay đổi' }).click(); await dr.waitFor({ state: 'detached' });
    const t = store.all('PHIEU_CAN').find((x) => x.weight1_kg === 10000 && x.weight2_kg === 30000 && x.net_kg === 20000);
    assert.ok(t, 'ghi đúng 10000 / 30000 / 20000');
    void fuelSample;
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
