'use strict';
/** Hồi quy chập chờn "Ngữ cảnh hiển thị đã thay đổi." (STALE_CONTEXT) thành pageerror: sau khi thêm đơn giá cho hợp đồng, màn tự làm mới NỀN (setTimeout);
 *  nếu người dùng chuyển màn đúng lúc đó thì D.api ném STALE_CONTEXT cho lệnh làm mới — hành vi hợp lệ, KHÔNG được thành lỗi chưa bắt.
 *  Làm chậm xác định (page.route) các lệnh vẽ chi tiết hợp đồng để lần làm mới chắc chắn còn dang dở lúc chuyển màn. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start } = require('../tools/dev-server');
const { FILE, KETOAN, rid } = require('./install');
const { openLegacyInstall } = require('./ui-login-setup');
const { attachDiag } = require('./ui-diag');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
test('Giao diện HAKQN: chuyển màn khi hợp đồng đang làm mới nền sau khi thêm đơn giá — không có lỗi chưa bắt', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 120000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const diag = attachDiag(page);
  try {
    await openLegacyInstall(page, srv, 'HAKQN');
    const ctx = srv.ctx;
    const a = await ctx.svc.import.preview({ importType: 'PHIEU_CAN', filePath: FILE.HAKQN, user: 'k' }); await ctx.svc.import.confirm({ batchId: a.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'k' });
    const cd = await ctx.svc.catalog.addCodeLine({ priceCode: 'PT-CD', record: { routeCode: 'VC.007', fixedPrice: 95500, effectiveFrom: '2026-01-01' }, user: KETOAN });
    await ctx.svc.catalog.activatePrice({ priceId: cd.record.price_id, rowVersion: cd.record.row_version, user: KETOAN });
    await page.locator('nav button', { hasText: 'Hợp đồng vận chuyển' }).first().click();
    await page.locator('.ct-items button', { hasText: 'HAKQN-QS' }).first().click();
    const d = page.locator('.ct-detail', { hasText: 'Hợp đồng HAKQN-QS' }); await d.waitFor();
    await d.getByRole('tab', { name: 'Tuyến và đơn giá vận chuyển' }).click();
    const panel = d.locator('#ct-panel-price'); await panel.getByRole('heading', { name: 'Tuyến và đơn giá đang áp dụng của hợp đồng' }).waitFor();
    await page.route('**/api', async (route) => {
      let act = ''; try { act = JSON.parse(route.request().postData() || '{}').action; } catch { /* bỏ qua */ }
      if (['contracts.usage', 'contracts.resolveSigners', 'contracts.vehicles', 'periods.list'].includes(act)) await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await panel.getByRole('button', { name: 'Thêm đơn giá' }).click();
    const m = page.locator('.modal', { hasText: 'Thêm đơn giá cho hợp đồng' });
    await m.getByLabel('Tuyến', { exact: true }).selectOption('VC.007');
    const val = await m.getByLabel('Đơn giá', { exact: true }).locator('option', { hasText: 'Đơn giá cố định' }).first().getAttribute('value');
    await m.getByLabel('Đơn giá', { exact: true }).selectOption(val);
    await m.getByRole('button', { name: 'Lưu' }).click();
    await page.locator('.toast', { hasText: /Đã thêm đơn giá tuyến VC\.007/ }).first().waitFor({ timeout: 30000 });
    // lệnh làm mới nền đang chờ (bị làm chậm) → chuyển màn ngay: epoch đổi → lệnh đó bị STALE_CONTEXT
    await page.locator('nav button', { hasText: 'Tổng quan' }).first().click();
    await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    await page.waitForTimeout(2500); // chờ lệnh bị làm chậm trả về và lỗi (nếu có) nổ ra
    assert.deepEqual(diag.pageErrors, []);
  } catch (e) { await diag.dump(e && e.message); throw e; } finally { await browser.close(); await srv.close(); }
});

test('Giao diện: phiên/màn đã đổi SAU khi lệnh lưu hợp đồng được gửi — dữ liệu vẫn được lưu ở máy chủ, giao diện báo STALE (không phải lỗi chưa bắt), mã cũ giữ nguyên', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 120000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const diag = attachDiag(page);
  try {
    await openLegacyInstall(page, srv, 'HAKQN');
    const store = srv.ctx.store;
    const c = store.find('HOP_DONG', () => true)[0];
    await page.locator('nav button', { hasText: 'Hợp đồng vận chuyển' }).first().click();
    await page.locator('.ct-items button').first().waitFor();
    await page.route('**/api', async (route) => {
      let act = ''; try { act = JSON.parse(route.request().postData() || '{}').action; } catch { /* bỏ qua */ }
      if (act === 'contracts.save') await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    // gửi lệnh lưu (đổi ghi chú, GIỮ NGUYÊN mã) rồi chuyển màn trong lúc chờ phản hồi
    const pending = page.evaluate(({ id, code, rv }) => window.DGVC.api('contracts.save', { record: { contractId: id, contractCode: code, note: 'ghi chú sau khi đổi màn' }, rowVersion: rv }).then(() => 'ok', (e) => (e && e.stale ? 'STALE' : `ERR:${e && e.message}`)), { id: c.contract_id, code: c.contract_code, rv: c.row_version });
    await page.locator('nav button', { hasText: 'Tổng quan' }).first().click();
    assert.equal(await pending, 'STALE');
    await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    const after = store.get('HOP_DONG', c.contract_id);
    assert.equal(after.note, 'ghi chú sau khi đổi màn', 'lệnh lưu đã thực hiện ở máy chủ');
    assert.equal(after.contract_code, c.contract_code, 'mã cũ giữ nguyên');
    assert.deepEqual(diag.pageErrors, []);
  } catch (e) { await diag.dump(e && e.message); throw e; } finally { await browser.close(); await srv.close(); }
});

// Pha 1 (1.13.1): lệnh GHI đã xong ở máy chủ sau khi đổi màn → vẫn phải báo kết quả cho người dùng (trước đây bị nuốt im lặng).
async function staleWrite(page, srv, makePayload, delayMs = 1500) {
  const store = srv.ctx.store;
  const c = store.find('HOP_DONG', () => true)[0];
  await page.locator('nav button', { hasText: 'Hợp đồng vận chuyển' }).first().click();
  await page.locator('.ct-items button').first().waitFor();
  await page.route('**/api', async (route) => {
    let act = ''; try { act = JSON.parse(route.request().postData() || '{}').action; } catch { /* bỏ qua */ }
    if (act === 'contracts.save') await new Promise((r) => setTimeout(r, delayMs));
    await route.continue();
  });
  const pending = page.evaluate((p) => window.DGVC.api('contracts.save', p).then(() => 'ok', (e) => (e && e.stale ? `STALE${e.result ? '+RESULT' : ''}${e.cause ? '+CAUSE' : ''}` : `ERR:${e && e.message}`)), makePayload(c));
  await page.locator('nav button', { hasText: 'Tổng quan' }).first().click();
  return { c, store, outcome: await pending };
}
test('Giao diện: lệnh GHI thành công nhưng đã đổi màn — vẫn hiện toast kết quả, caller nhận STALE, không pageerror', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 120000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const diag = attachDiag(page);
  try {
    await openLegacyInstall(page, srv, 'HAKQN');
    const { c, store, outcome } = await staleWrite(page, srv, (c) => ({ record: { contractId: c.contract_id, contractCode: c.contract_code, note: 'ghi chú toast' }, rowVersion: c.row_version }));
    assert.equal(outcome, 'STALE+RESULT');
    await page.locator('.toast', { hasText: /Đã lưu xong thao tác/ }).first().waitFor({ timeout: 10000 });
    assert.equal(store.get('HOP_DONG', c.contract_id).note, 'ghi chú toast');
    assert.deepEqual(diag.pageErrors, []);
  } catch (e) { await diag.dump(e && e.message); throw e; } finally { await browser.close(); await srv.close(); }
});
test('Giao diện: lệnh GHI THẤT BẠI sau khi đổi màn — vẫn báo lỗi (không im lặng), caller nhận STALE kèm nguyên nhân, không pageerror', { skip: !fs.existsSync(CHROME) && 'không có Chromium', timeout: 120000 }, async () => {
  const { chromium } = require('playwright-core');
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, locale: 'vi-VN' });
  const diag = attachDiag(page);
  try {
    await openLegacyInstall(page, srv, 'HAKQN');
    // mã hợp đồng trùng một hợp đồng khác → máy chủ từ chối
    const all = srv.ctx.store.find('HOP_DONG', () => true);
    assert.ok(all.length >= 2, 'cần ≥ 2 hợp đồng');
    const { outcome, store } = await staleWrite(page, srv, () => ({ record: { contractId: all[0].contract_id, contractCode: all[1].contract_code }, rowVersion: all[0].row_version }));
    assert.equal(outcome, 'STALE+CAUSE');
    await page.locator('.toast.err, .toast', { hasText: /.+/ }).first().waitFor({ timeout: 10000 });
    assert.notEqual(store.get('HOP_DONG', all[0].contract_id).contract_code, all[1].contract_code, 'lệnh thất bại không được ghi');
    assert.deepEqual(diag.pageErrors, []);
  } catch (e) { await diag.dump(e && e.message); throw e; } finally { await browser.close(); await srv.close(); }
});
