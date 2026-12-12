'use strict';
const { openLegacyInstall } = require('./ui-login-setup');
/** G3-A: Giao nhận dầu — nhập tay chỉ lưu sau khi người dùng chủ động xác nhận cảnh báo (liệt kê chi tiết); sửa dòng dầu có mã tuyến, kỳ đang dùng, cờ cảnh báo + xác nhận;
 *  dòng thuộc kỳ đã xác nhận chỉ sửa được kho nhận dầu (kèm lý do); màn Kiểm tra dữ liệu mở được dòng dầu. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('../tools/dev-server');
const { FILE, CONTRACT, KETOAN, rid } = require('./install');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const SHOTS = process.env.DGVC_SHOTS || '';
const VW = Number(process.env.DGVC_VW || 1366);
const PW = 'HakGroup2026';
test('Giao nhận dầu: xác nhận cảnh báo trước khi lưu, sửa dòng dầu (tuyến / kỳ / cờ), khóa số liệu khi kỳ đã xác nhận, mở từ Kiểm tra dữ liệu', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 300000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: VW, height: 800 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const saves = []; page.on('request', (r) => { if (r.url().endsWith('/api') && r.method() === 'POST') { try { const b = JSON.parse(r.postData()); if (b.action === 'fuel.saveRows') saves.push(b.payload); } catch { /* bỏ */ } } });
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `g3-${name}-${VW}.png`) }); } };
  const nav = async (label) => { await page.locator('nav button', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  try {
    await openLegacyInstall(page, srv, 'DH', PW);
    const { store, svc } = srv.ctx; const contractId = CONTRACT.DH;
    const imp = svc.import;
    const a = await imp.preview({ importType: 'PHIEU_CAN', filePath: FILE.DH, user: 'k' }); await imp.confirm({ batchId: a.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });
    const b = await imp.preview({ importType: 'GIAO_NHAN_DAU', contractId, filePath: FILE.DH, user: 'k' }); await imp.confirm({ batchId: b.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });
    const nFuel = () => store.all('GIAO_NHAN_DAU').filter((r) => !r.is_deleted).length;
    const base = nFuel();
    const sample = store.all('GIAO_NHAN_DAU').find((r) => r.contract_id === contractId);
    const vehicle = sample.fuel_vehicle_code; const route = sample.route_code;

    await nav('Giao nhận dầu'); await page.getByRole('heading', { name: 'Giao nhận dầu' }).first().waitFor(); await page.waitForTimeout(500);

    // (1) nhập tay số lít bất thường (150.000 > ngưỡng 100.000) → KHÔNG tự lưu: hộp thoại liệt kê cảnh báo
    await page.getByRole('button', { name: 'Nhập tay' }).click();
    const dlg = page.getByRole('dialog', { name: 'Nhập tay dòng dầu' });
    await dlg.getByLabel('Mã tuyến').selectOption(route);
    await dlg.getByLabel(/Biển số \/ mã xe/).fill(vehicle);
    await dlg.getByLabel(/Số lít/).fill('150000');
    await dlg.getByLabel(/Đơn giá dầu/).fill('25.000');
    await dlg.getByRole('button', { name: 'Lưu' }).click();
    const warn = page.getByRole('dialog', { name: /Cảnh báo khi nhập dầu/ }); await warn.waitFor();
    await shot('dau-canh-bao');
    assert.match(await warn.innerText(), /lớn bất thường/, 'liệt kê chi tiết cảnh báo (lít vượt ngưỡng)');
    assert.equal(nFuel(), base, 'chưa xác nhận → chưa ghi');
    assert.equal(saves.length, 1); assert.equal(saves[0].acceptWarnings, false, 'lần đầu gửi acceptWarnings:false');
    await warn.getByRole('button', { name: 'Quay lại sửa' }).click();
    assert.equal(nFuel(), base); assert.equal(await dlg.count(), 1, 'form nhập vẫn mở để sửa');
    await dlg.getByRole('button', { name: 'Lưu' }).click(); await warn.waitFor();
    await warn.getByRole('button', { name: 'Xác nhận và lưu' }).click();
    await page.locator('.toast', { hasText: /Đã thêm 1 dòng/ }).first().waitFor();
    assert.equal(nFuel(), base + 1);
    assert.equal(saves.length, 3); assert.equal(saves[2].acceptWarnings, true, 'sau xác nhận gửi lại acceptWarnings:true');
    assert.notEqual(saves[2].clientRequestId, saves[1].clientRequestId, 'mã yêu cầu mới');
    const added = store.all('GIAO_NHAN_DAU').find((r) => r.qty_liter === 150000);
    assert.ok(added, 'dòng 150.000 lít đã ghi');

    // (2) sửa dòng dầu vừa thêm: có Mã tuyến, Kỳ đang dùng, cờ cảnh báo + nút xác nhận
    await page.waitForTimeout(500);
    await page.locator('tbody tr', { hasText: '150.000' }).first().click();
    const ed = page.getByRole('dialog', { name: `Dòng dầu ${added.receipt_id}` }); await ed.waitFor();
    await ed.getByLabel('Mã tuyến').waitFor();
    await ed.getByText('Chưa vào kỳ nào').waitFor();
    assert.ok(added.validation_flags, 'dòng có cờ cảnh báo');
    await shot('dau-sua-dong');
    const other = store.all('TUYEN_VC').find((r) => r.is_active && r.route_code !== added.route_code && r.uom === store.get('TUYEN_VC', added.route_code).uom);
    assert.ok(other, 'có tuyến khác cùng ĐVT để đổi');
    if (other) {
      await ed.getByLabel('Mã tuyến').selectOption(other.route_code);
      await ed.getByRole('button', { name: 'Lưu' }).click(); await ed.waitFor({ state: 'detached' });
      assert.equal(store.get('GIAO_NHAN_DAU', added.receipt_id).route_code, other.route_code, 'đổi được mã tuyến');
    } else await ed.getByRole('button', { name: 'Hủy' }).click().catch(() => {});
    await page.locator('tbody tr', { hasText: '150.000' }).first().click();
    const ed2 = page.getByRole('dialog', { name: `Dòng dầu ${added.receipt_id}` }); await ed2.waitFor();
    await ed2.getByRole('button', { name: 'Xác nhận cảnh báo (giữ nguyên)' }).click();
    await page.locator('.modal textarea').last().fill('đã kiểm tra phiếu mua dầu'); await page.locator('.modal').last().getByRole('button', { name: 'Đồng ý' }).click();
    await page.waitForTimeout(600);
    assert.equal(store.get('GIAO_NHAN_DAU', added.receipt_id).flags_ack, true, 'đã xác nhận cảnh báo');

    // (3) Kiểm tra dữ liệu: dòng dầu có cảnh báo chưa xác nhận → nút Mở → mở hộp sửa dòng dầu
    const flagged = store.all('GIAO_NHAN_DAU').find((r) => !r.is_deleted && r.validation_flags && !r.flags_ack && r.contract_id === contractId);
    if (flagged) {
      await nav('Kiểm tra dữ liệu'); await page.getByRole('heading', { name: 'Kiểm tra dữ liệu' }).first().waitFor();
      await page.locator('tbody tr', { hasText: flagged.receipt_id }).first().getByRole('button', { name: 'Mở' }).click();
      await page.getByRole('dialog', { name: `Dòng dầu ${flagged.receipt_id}` }).waitFor();
      await shot('kiem-tra-mo-dau');
      await page.keyboard.press('Escape');
    } else { // không có dòng cờ sẵn: ép cờ để kiểm đường mở
      await store.transaction((tx) => tx.update('GIAO_NHAN_DAU', sample.receipt_id, { validation_flags: 'W_FUEL_OFFSET', flags_ack: false }), { user: 'test' });
      await nav('Kiểm tra dữ liệu'); await page.getByRole('heading', { name: 'Kiểm tra dữ liệu' }).first().waitFor();
      await page.locator('tbody tr', { hasText: sample.receipt_id }).first().getByRole('button', { name: 'Mở' }).click();
      await page.getByRole('dialog', { name: `Dòng dầu ${sample.receipt_id}` }).waitFor();
      await page.keyboard.press('Escape');
    }

    // (4) dòng dầu thuộc kỳ ĐÃ XÁC NHẬN: khóa số liệu, chỉ sửa kho nhận dầu kèm lý do
    const k = await svc.periods.calculate({ contractId, dateFrom: '2026-09-18', dateTo: '2026-09-20', routeCode: 'VC.007', clientRequestId: rid(), user: KETOAN });
    await svc.periods.confirm({ periodId: k.period.period_id, user: KETOAN });
    assert.ok(store.find('FUEL_DETAIL', (d) => d.period_id === k.period.period_id && d.is_current).length, 'kỳ có dòng dầu');
    await nav('Tổng quan'); await nav('Giao nhận dầu'); await page.waitForTimeout(700);
    await page.locator('tbody tr', { hasText: k.period.period_code }).first().click();
    const lk = page.getByRole('dialog', { name: /^Dòng dầu / }); await lk.waitFor();
    const usedId = (await lk.getByRole('heading').first().innerText()).replace('Dòng dầu ', '').trim();
    const used = store.get('GIAO_NHAN_DAU', usedId); assert.ok(used && store.find('FUEL_DETAIL', (d) => d.receipt_id === usedId && d.period_id === k.period.period_id).length);
    await lk.getByText(k.period.period_code).first().waitFor();
    assert.equal(await lk.getByLabel(/Số lít/).evaluate((e) => e.readOnly), true, 'số lít khóa');
    assert.equal(await lk.getByLabel('Mã tuyến').isDisabled(), true, 'mã tuyến khóa');
    assert.equal(await lk.getByLabel('Kho nhận dầu').isEditable(), true, 'kho nhận dầu sửa được');
    await shot('dau-ky-da-xac-nhan');
    await lk.getByLabel('Kho nhận dầu').fill('Kho thử G3');
    await lk.getByRole('button', { name: 'Lưu' }).click();
    await lk.getByText('Chưa nhập').first().waitFor(); // lý do bắt buộc: lỗi nội tuyến
    assert.equal(await lk.getByLabel(/Lý do/).getAttribute('aria-invalid'), 'true');
    await lk.getByLabel(/Lý do/).fill('ghi lại tên kho'); await lk.getByRole('button', { name: 'Lưu' }).click(); await lk.waitFor({ state: 'detached' });
    assert.equal(store.get('GIAO_NHAN_DAU', used.receipt_id).fuel_depot, 'Kho thử G3');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
