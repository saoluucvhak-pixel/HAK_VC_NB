'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** 1.14.1 — rà soát giao diện:
 *  (1) ô tiền/khối lượng gõ TỪNG PHÍM "19.500" phải lưu 19.500 (trước đây ô kiểu thập phân đổi thành 19,5 trong lúc gõ);
 *  (2) đồng hồ km đọc "125.430" là 125.430 km;
 *  (3) tuyến đã ngừng dùng vẫn giữ trên phiếu/dòng dầu (không bị đổi âm thầm sang tuyến đầu danh sách);
 *  (4) sắp xếp bảng: ô trống luôn cuối, số theo giá trị, chữ theo thứ tự tiếng Việt;
 *  (5) tài khoản XEM mở dòng dầu từ "Kiểm tra dữ liệu" chỉ được xem (không có Lưu / Xóa). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start } = require('../tools/dev-server');
const { FILE, CONTRACT, rid } = require('./install');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const PW = 'HakGroup2026';
test('1.14.1: gõ số kiểu Việt từng phím, đồng hồ km, tuyến ngừng dùng, sắp xếp bảng, quyền XEM ở dòng dầu', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', async (d) => { await d.accept(); });
  const nav = async (label) => { await page.locator('nav button', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  const login = async (u) => {
    await page.getByLabel('Tên đăng nhập').fill(u); await page.getByLabel('Mật khẩu', { exact: true }).fill(PW);
    await page.getByRole('button', { name: 'Vào phần mềm' }).click(); await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  };
  const logout = async () => { await page.getByRole('button', { name: 'Đăng xuất' }).click(); await page.getByLabel('Tên đăng nhập').waitFor(); };
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    const { store, svc } = srv.ctx; const contractId = CONTRACT.DH;
    const a = await svc.import.preview({ importType: 'PHIEU_CAN', filePath: FILE.DH, user: 'k' }); await svc.import.confirm({ batchId: a.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });
    const b = await svc.import.preview({ importType: 'GIAO_NHAN_DAU', contractId, filePath: FILE.DH, user: 'k' }); await svc.import.confirm({ batchId: b.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });

    // (2)(3)(4) hàm dùng chung của giao diện
    const u = await page.evaluate(() => {
      const D = window.DGVC;
      const vals = [3, null, '', 10, 2, undefined, 2.5];
      const asc = [...vals].sort((x, y) => D.compareCells(x, y, true));
      const desc = [...vals].sort((x, y) => D.compareCells(x, y, false));
      const names = ['Đà Nẵng', 'An Hòa', 'Bình Định', 'Xe 10', 'Xe 9', 'Cẩm Lệ'].sort((x, y) => D.compareCells(x, y, true));
      const opts = D.routeOptions(false, 'TUYEN-CU-ZZ');
      return { asc, desc, names, odo: D.parseVn('125.430', true), price: D.parseVn('19.500', true), keep: opts.find((o) => o[0] === 'TUYEN-CU-ZZ') };
    });
    assert.deepEqual(u.asc.slice(0, 4), [2, 2.5, 3, 10], 'số tăng dần theo giá trị');
    assert.deepEqual(u.desc.slice(0, 4), [10, 3, 2.5, 2], 'số giảm dần theo giá trị');
    for (const s of [u.asc, u.desc]) assert.ok(s.slice(4).every((x) => x == null || x === ''), 'ô trống luôn nằm cuối (cả tăng lẫn giảm)');
    assert.deepEqual(u.names, ['An Hòa', 'Bình Định', 'Cẩm Lệ', 'Đà Nẵng', 'Xe 9', 'Xe 10'], 'chữ theo thứ tự tiếng Việt, số trong chữ theo giá trị');
    assert.equal(u.odo, 125430, 'đồng hồ km 125.430 = một trăm hai mươi lăm nghìn');
    assert.equal(u.price, 19500);
    assert.ok(u.keep && /không còn trong danh mục/.test(u.keep[1]), 'giữ tuyến đã ngừng dùng trong danh sách chọn');

    // (5) XEM mở dòng dầu từ Kiểm tra dữ liệu → chỉ xem
    const sample = store.all('GIAO_NHAN_DAU').find((r) => !r.is_deleted && r.contract_id === contractId);
    await store.transaction((tx) => tx.update('GIAO_NHAN_DAU', sample.receipt_id, { validation_flags: 'W_FUEL_OFFSET', flags_ack: false }), { user: 'test' });
    const r = await svc.auth.saveUser({ record: { username: 'xem.dh', role: 'XEM', unitCode: 'DH' }, create: true, user: { username: 'phuthuy.apple@gmail.com' } });
    await svc.auth.setFirstPassword({ username: 'xem.dh', newPassword: PW, setupCode: r.setupCode });
    await logout(); await login('xem.dh');
    await nav('Kiểm tra dữ liệu'); await page.getByRole('heading', { name: 'Kiểm tra dữ liệu' }).first().waitFor(); await page.waitForTimeout(500);
    await page.locator('tbody tr', { hasText: sample.receipt_id }).first().getByRole('button', { name: 'Mở' }).click();
    const fdlg = page.getByRole('dialog', { name: `Dòng dầu ${sample.receipt_id}` }); await fdlg.waitFor();
    assert.equal(await fdlg.getByRole('button', { name: 'Lưu' }).count(), 0, 'XEM không có nút Lưu');
    assert.equal(await fdlg.getByRole('button', { name: 'Xóa' }).count(), 0, 'XEM không có nút Xóa');
    await fdlg.getByText('Chỉ xem — tài khoản này không sửa được').waitFor();
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await logout(); await login('phuthuy.apple@gmail.com');

    // (3) phiếu cân có tuyến đã ngừng dùng: hộp chi tiết giữ nguyên tuyến; (1) gõ từng phím khối lượng
    const t = store.all('PHIEU_CAN').find((x) => !x.is_deleted && x.route_code);
    await nav('Phiếu cân'); await page.getByRole('heading', { name: 'Phiếu cân' }).first().waitFor(); await page.waitForTimeout(600);
    // giả lập tuyến của phiếu vừa ngừng dùng: danh mục tuyến đang dùng không còn tuyến này
    await page.evaluate((code) => { const b = window.DGVC.state.boot; b.routes = b.routes.filter((x) => x.route_code !== code); }, t.route_code);
    await page.locator('.card.flush tbody tr', { hasText: t.ticket_no }).first().click();
    const dr = page.getByRole('dialog', { name: 'Chi tiết phiếu cân' }); await dr.waitFor();
    const form = dr.locator('.form').first();
    assert.equal((await form.evaluate((f) => f.values())).route_code, t.route_code, 'không tự đổi sang tuyến khác');
    const w2 = dr.getByLabel('Cân lần 2');
    await w2.fill(''); await w2.pressSequentially('30.500');
    assert.equal(await w2.inputValue(), '30.500');
    assert.equal((await form.evaluate((f) => f.values())).weight2_kg, 30500, 'gõ từng phím 30.500 kg = 30.500 kg');
    await page.keyboard.press('Escape'); // 1.14.2: đã sửa → hỏi lại, chọn "Bỏ thay đổi"
    const ask = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' }); await ask.waitFor();
    await ask.getByRole('button', { name: 'Bỏ thay đổi' }).click(); await dr.waitFor({ state: 'detached' });

    // (1) nhập tay dòng dầu: gõ từng phím đơn giá 19.500 và số lít 1.500
    await nav('Giao nhận dầu'); await page.getByRole('heading', { name: 'Giao nhận dầu' }).first().waitFor(); await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Nhập tay' }).click();
    const dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' });
    const price = dlg.getByLabel(/Đơn giá dầu/); const qty = dlg.getByLabel(/Số lít/);
    await price.pressSequentially('19.500'); await qty.pressSequentially('1.500');
    assert.equal(await price.inputValue(), '19.500', 'không đổi thành 19,5 trong lúc gõ');
    const v = await dlg.locator('.form').first().evaluate((f) => f.values());
    assert.equal(v.fuel_price_excl_vat, 19500, 'đơn giá 19.500 đ/lít');
    assert.equal(v.qty_liter, 1500, '1.500 lít');
    await qty.fill(''); await qty.pressSequentially('150,5');
    assert.equal((await dlg.locator('.form').first().evaluate((f) => f.values())).qty_liter, 150.5, 'dấu phẩy là phần thập phân');

    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
