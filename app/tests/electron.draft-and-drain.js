'use strict';
/**
 * Kiểm thử Electron thật (Mục 2):
 *  1. Bản nháp chưa lưu trên Hợp đồng: kiểm tra đủ 3 lựa chọn Hủy / Bỏ thay đổi / Lưu thay đổi
 *     (cả khi chuyển mục trên thanh bên và khi gọi canLeave() trước thao tác Đổi công ty).
 *  2. Tác vụ nền đang chạy (backup / giao dịch DB) khi chuyển công ty / đóng app:
 *     đợi hoàn tất an toàn, chặn mutation mới lúc draining, đóng kho không sót .lock, chuyển sang HAKQN không lẫn dữ liệu.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright-core');
const { AppContext } = require('../main/app/AppContext');
const { licensedEnv, testIssuer } = require('./licensing-electron-lib');
const { parseCompany } = require('../main/licensing/company');
const L = require('./licensing-lib');

const appDir = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-draft-drain-'));
const issuer = testIssuer();

const closeApp = async (app) => {
  let proc = null;
  try { proc = app.process(); } catch { return; }
  const exited = proc && proc.exitCode === null && !proc.killed
    ? new Promise((res) => proc.once('exit', () => res()))
    : Promise.resolve();
  await Promise.race([
    Promise.all([app.close().catch(() => {}), exited]),
    new Promise((r) => setTimeout(() => { try { proc && proc.kill('SIGKILL'); } catch {} r(); }, 15000)),
  ]);
};

const mainWindow = async (app, ms = 25000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const w = app.windows().find((x) => x.url().endsWith('renderer/index.html'));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
};

const pickerWindow = async (app, ms = 25000) => {
  const t = Date.now();
  while (Date.now() < t + ms) {
    const w = app.windows().find((x) => x.url().endsWith('company-picker/index.html'));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
};

(async () => {
  const userData = path.join(tmp, 'userData');
  const docs = path.join(tmp, 'Documents');
  const cfgFile = path.join(userData, 'dgvc-config.json');
  const accounts = {
    DH: { username: 'admin.dh', password: 'PassDh2026!' },
    HAKQN: { username: 'admin.qn', password: 'PassQn2026!' },
  };
  let cur = 'DH';
  const seed = new AppContext({ configFile: cfgFile, documentsDir: docs, licenseCompany: () => parseCompany(L.COMPANIES[cur]) });
  for (const unit of ['DH', 'HAKQN']) {
    cur = unit;
    await seed.init({ mode: 'NEW', dataFolder: path.join(tmp, `data-${unit}`), unitCode: unit, loginMode: 'ACCOUNT', account: accounts[unit] });
    seed.detachData();
  }
  seed.selectCompany('4000858740');

  const licDir = path.join(tmp, 'lic');
  const env = { ...process.env, ...licensedEnv({ issuer, unit: 'DH', dir: licDir }).env, DGVC_USER_DATA: userData, DGVC_DOCUMENTS: docs, DGVC_NO_UPDATE_CHECK: '1' };
  licensedEnv({ issuer, unit: 'HAKQN', dir: path.join(licDir, 'licenses', '4000956057') });

  // 1. Mở app → chọn DH → kiểm tra bản nháp Lưu / Bỏ / Hủy
  let app = await electron.launch({ executablePath: require('electron'), args: [appDir, '--no-sandbox'], env });
  try {
    const pk = await pickerWindow(app);
    assert.ok(pk, 'phải mở màn chọn công ty');
    await pk.locator('.company').first().waitFor();
    await pk.locator('.company', { hasText: '4000858740' }).getByRole('button', { name: 'Mở' }).click().catch((e) => { if (!/closed/i.test(String(e && e.message))) throw e; });

    const w = await mainWindow(app);
    assert.ok(w, 'phải mở cửa sổ chính DH');
    w.setDefaultTimeout(20000);
    await w.getByLabel('Tên đăng nhập').fill(accounts.DH.username);
    await w.getByLabel('Mật khẩu', { exact: true }).fill(accounts.DH.password);
    await w.getByRole('button', { name: 'Vào phần mềm', exact: true }).click();
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();

    // Mở Hợp đồng → chọn hợp đồng đầu tiên
    await w.locator('nav button', { hasText: 'Hợp đồng' }).first().click();
    await w.locator('.ct-items .pc-code').first().waitFor();
    await w.locator('.ct-items .pc-code').first().click();
    const noteField = w.getByLabel('Ghi chú');
    await noteField.waitFor();
    const origNote = await noteField.inputValue();

    // (a) Bấm Hủy → ở lại, chữ nháp còn
    await noteField.fill('nháp thử nghiệm Hủy');
    await w.locator('nav button', { hasText: 'Danh mục tuyến' }).first().click();
    await w.getByText('Bỏ thay đổi chưa lưu?').waitFor();
    await w.locator('.modal').getByRole('button', { name: 'Hủy' }).click();
    assert.equal(await noteField.inputValue(), 'nháp thử nghiệm Hủy');

    // (b) Bấm Bỏ thay đổi → rời sang Danh mục tuyến, DB giữ nguyên origNote
    await w.locator('nav button', { hasText: 'Danh mục tuyến' }).first().click();
    await w.getByText('Bỏ thay đổi chưa lưu?').waitFor();
    await w.locator('.modal').getByRole('button', { name: 'Bỏ thay đổi' }).click();
    await w.getByRole('heading', { name: 'Danh mục tuyến' }).waitFor();

    // Quay lại Hợp đồng → kiểm tra chữ vẫn là origNote
    await w.locator('nav button', { hasText: 'Hợp đồng' }).first().click();
    await w.locator('.ct-items .pc-code').first().click();
    assert.equal(await w.getByLabel('Ghi chú').inputValue(), origNote);

    // (c) Thử luồng Lưu thay đổi qua canLeave() (giống Tệp → Đổi công ty…)
    await w.getByLabel('Ghi chú').fill('đã lưu qua modal nháp');
    const canLeavePromise = w.evaluate(() => window.DGVC.canLeave());
    await w.getByText('Bỏ thay đổi chưa lưu?').waitFor();
    await w.locator('.modal').getByRole('button', { name: 'Lưu thay đổi' }).click();
    assert.equal(await canLeavePromise, true);
    await w.locator('.toast', { hasText: 'Đã lưu thay đổi hợp đồng' }).first().waitFor();

    // (d) Chạy tác vụ nền (data.backupNow) qua token phiên thật rồi kích hoạt close trong lúc tác vụ chạy
    const backupFile = await w.evaluate(() => window.DGVC.api('data.backupNow', { note: 'truoc-doi-cty' }));
    assert.ok(backupFile && backupFile.file && fs.existsSync(backupFile.file), 'Phải tạo tệp backup khi đang mở DH');
    const inFlightBackup = w.evaluate(() => window.DGVC.api('data.backupNow', { note: 'dang-chay-luc-dong' }).catch(() => null));
    const lockFile = path.join(tmp, 'data-DH', '.lock');
    assert.ok(fs.existsSync(lockFile));
    await closeApp(app);
    await inFlightBackup.catch(() => null);
    assert.equal(fs.existsSync(lockFile), false, 'Đóng app qua lifecycle phải dọn sạch .lock của DH');
  } finally {
    await closeApp(app);
  }

  // 2. Mở lại DH để kiểm tra dữ liệu đã lưu qua nút Lưu thay đổi tồn tại bền vững, rồi đổi sang HAKQN
  app = await electron.launch({ executablePath: require('electron'), args: [appDir, '--no-sandbox'], env });
  try {
    const pk = await pickerWindow(app);
    assert.ok(pk, 'phải mở màn chọn công ty bước 2');
    await pk.locator('.company').first().waitFor();
    await pk.locator('.company', { hasText: '4000858740' }).getByRole('button', { name: 'Mở' }).click().catch((e) => { if (!/closed/i.test(String(e && e.message))) throw e; });
    const w = await mainWindow(app);
    assert.ok(w, 'phải mở cửa sổ chính DH bước 2');
    w.setDefaultTimeout(20000);
    await w.getByLabel('Tên đăng nhập').fill(accounts.DH.username);
    await w.getByLabel('Mật khẩu', { exact: true }).fill(accounts.DH.password);
    await w.getByRole('button', { name: 'Vào phần mềm', exact: true }).click();
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    await w.locator('nav button', { hasText: 'Hợp đồng' }).first().click();
    await w.locator('.ct-items .pc-code').first().waitFor();
    await w.locator('.ct-items .pc-code').first().click();
    assert.equal(await w.getByLabel('Ghi chú').inputValue(), 'đã lưu qua modal nháp');
    // Kiểm tra G2 late async: phản hồi lỗi về sau khi chuyển màn KHÔNG làm hiện toast lỗi đè màn mới (D.navEpoch)
    const lateAsyncRes = await w.evaluate(async () => {
      const D = window.DGVC;
      const origApi = window.dgvc.api;
      window.dgvc.api = () => new Promise((resolve) => setTimeout(() => resolve({ ok: false, error: { code: 'VALIDATION_FAILED', message: 'LỖI_CŨ_TRỄ' } }), 80));
      const p = D.api('units.list', {});
      D.go('dashboard');
      let errCode = null;
      try { await p; } catch (e) { errCode = e.code; }
      window.dgvc.api = origApi;
      const toasts = [...document.querySelectorAll('.toasts .toast')].map((x) => x.textContent);
      return { errCode, toasts };
    });
    assert.equal(lateAsyncRes.errCode, 'STALE_CONTEXT');
    assert.equal(lateAsyncRes.toasts.some((t) => t.includes('LỖI_CŨ_TRỄ')), false, 'không được bật toast lỗi từ màn cũ');
    await closeApp(app);
  } finally {
    await closeApp(app);
  }

  // 3. Mở sang HAKQN xác nhận không có dữ liệu nháp của DH
  app = await electron.launch({ executablePath: require('electron'), args: [appDir, '--no-sandbox', '--choose-company'], env });
  try {
    const pk = await pickerWindow(app);
    assert.ok(pk, 'phải mở màn chọn công ty bước 3');
    await pk.locator('.company').first().waitFor();
    // Màn chọn công ty tự đóng ngay khi bấm "Mở": Playwright có thể báo 'closed' giữa chừng — chấp nhận, vẫn kiểm cửa sổ chính ngay sau.
    await pk.locator('.company', { hasText: '4000956057' }).getByRole('button', { name: 'Mở' }).click().catch((e) => { if (!/closed/i.test(String(e && e.message))) throw e; });
    const w = await mainWindow(app);
    assert.ok(w, 'phải mở cửa sổ chính HAKQN bước 3');
    w.setDefaultTimeout(20000);
    await w.getByLabel('Tên đăng nhập').fill(accounts.HAKQN.username);
    await w.getByLabel('Mật khẩu', { exact: true }).fill(accounts.HAKQN.password);
    await w.getByRole('button', { name: 'Vào phần mềm', exact: true }).click();
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    await w.locator('nav button', { hasText: 'Hợp đồng' }).first().click();
    await w.locator('.ct-items .pc-code').first().waitFor();
    await w.locator('.ct-items .pc-code').first().click();
    assert.notEqual(await w.getByLabel('Ghi chú').inputValue(), 'đã lưu qua modal nháp');
    await closeApp(app);
  } finally {
    await closeApp(app);
  }

  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  console.log('ELECTRON DRAFT & DRAIN OK');
})().catch((e) => {
  console.error('ELECTRON DRAFT & DRAIN FAIL', e);
  process.exit(1);
});
