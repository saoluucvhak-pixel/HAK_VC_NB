'use strict';
/**
 * Tương thích với HTML quản trị CapPhep của HAK, chạy trong Chromium (khóa thử tạo trong HTML, KHÔNG phải khóa HAK thật):
 *  - bản HAK đang dùng (tests/fixtures/hak-admin/HAK-CapPhep.html, giữ nguyên): cấp phép hợp lệ nhưng KHÔNG có thông tin công ty cho DGVC → DGVC từ chối;
 *  - bản đề xuất (docs/hak-capphep/HAK-CapPhep.html, vá để nhập thông tin công ty cho DGVC): file mang đúng TenCty/MST/DiaChi/SDT → DGVC nhận.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { parseCompany } = require('../main/licensing/company');
const { fingerprint } = require('../main/licensing/machineId');
const { PRODUCT } = require('../main/licensing/product');
const P = require('../main/licensing/protocol');
const L = require('./licensing-lib');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const ORIGINAL = pathToFileURL(path.join(__dirname, 'fixtures/hak-admin/HAK-CapPhep.html')).href;
const PATCHED = pathToFileURL(path.join(__dirname, '../../docs/hak-capphep/HAK-CapPhep.html')).href;
const MACHINE = fingerprint('11111111-2222-3333-4444-555555555555', 'SERIAL-A');
const skip = !fs.existsSync(CHROME) && 'không có Chromium';

async function openAdmin(t, url) {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  page.setDefaultTimeout(20000);
  await page.goto(url);
  await page.click('#issuerDetails summary');
  await page.fill('#newIssuerPassword', 'MatKhauKiemThu-12345'); await page.fill('#repeatIssuerPassword', 'MatKhauKiemThu-12345');
  await Promise.all([page.waitForEvent('download'), page.click('#initializeIssuer button[type=submit]')]);
  const vault = JSON.parse(await page.evaluate(() => localStorage.getItem('hak-ed25519-issuer-v1')));
  return { page, issuerKey: vault.publicKey.x };
}
const newApp = (issuerKey) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-hakadmin-'));
  const mk = () => new LicenseManager({ issuerKey, store: new LicenseStore(dir, L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  return { mk, app: mk() };
};
async function issue(page, request) {
  await page.fill('#requestCode', request);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#issueForm button[type=submit]')]);
  return { file: fs.readFileSync(await download.path()), reply: await page.inputValue('#replyCode') };
}
const fill = async (page, c) => { for (const [k, v] of Object.entries(c)) await page.fill(`#${k}`, v); };

test('HTML CapPhep hiện hành: cấp được HAKA4 + .haksetup cho DGVC nhưng cấu hình {} → DGVC từ chối (thiếu thông tin công ty)', { skip }, async (t) => {
  const { page, issuerKey } = await openAdmin(t, ORIGINAL);
  const { app } = newApp(issuerKey); const { request } = app.begin();
  assert.equal(PRODUCT, 'com.hakgroup.dgvc');
  await page.fill('#requestCode', request);
  assert.match(await page.textContent('#requestSummary'), new RegExp(`Ứng dụng ${PRODUCT.replace(/\./g, '\\.')} · Máy ${MACHINE}`));
  assert.equal(await page.isHidden('#companyDetails'), true, 'bản hiện hành không có ô thông tin công ty cho DGVC');
  const { file, reply } = await issue(page, request);
  app.confirmResponse(reply);
  assert.throws(() => app.importFile(file), (e) => e instanceof P.LicenseError && e.code === 'LICENSE_NO_COMPANY');
});

test('HTML CapPhep đề xuất (docs/hak-capphep): nhập thông tin công ty cho DGVC → DGVC nhận đúng TenCty/MST/DiaChi/SDT; thiếu/sai MST bị chặn ngay ở HTML', { skip }, async (t) => {
  const { page, issuerKey } = await openAdmin(t, PATCHED);
  const { mk, app } = newApp(issuerKey); const { request } = app.begin();
  await page.fill('#requestCode', request);
  assert.equal(await page.isVisible('#companyDetails'), true);
  await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
  assert.equal(await page.isHidden('#PhieuCan'), true, 'DGVC không dùng Google Sheets'); assert.equal(await page.isVisible('#MST'), true);

  const company = L.COMPANIES.HAKQN;
  await page.click('#issueForm button[type=submit]');                       // chưa nhập gì
  assert.match(await page.textContent('#issueStatus'), /tên công ty/);
  await fill(page, { ...company, MST: '123' }); await page.click('#issueForm button[type=submit]');
  assert.match(await page.textContent('#issueStatus'), /mã số thuế/);

  await fill(page, company);
  const { file, reply } = await issue(page, request);
  app.confirmResponse(reply);
  const done = app.importFile(file);
  assert.deepEqual([done.config.TenCty, done.config.MST, done.config.DiaChi, done.config.SDT], [company.TenCty, company.MST, company.DiaChi, company.SDT]);
  assert.equal(done.config.mstKey, '4000956057');
  assert.equal(Object.keys(JSON.parse(JSON.stringify(done.config))).includes('PhieuCan'), false, 'không gửi trường Google Sheets cho DGVC');
  assert.equal(mk().check().ok, true, 'mở lại sau khởi động');
  // lưu công ty không cần Google Sheets; chuyển sang Báo cáo ngày vẫn đòi Sheets
  await page.click('#saveCompany'); assert.match(await page.textContent('#issueStatus'), /Đã lưu/);
  const bc = P.newSession(MACHINE, 'com.hakgroup.baocaongay').wire;
  await page.fill('#requestCode', bc); await page.click('#issueForm button[type=submit]');
  assert.match(await page.textContent('#issueStatus'), /Google Sheets/);
});
