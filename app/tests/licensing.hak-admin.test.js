'use strict';
/**
 * Tương thích với HTML quản trị THẬT của HAK (tests/fixtures/hak-admin/HAK-CapPhep.html, giữ nguyên bản HAK gửi):
 * chạy HTML trong Chromium, tạo khóa thử bên trong HTML, cấp phép cho yêu cầu HAK4. do mã DGVC sinh, rồi để mã DGVC xác minh.
 * Không dùng khóa HAK thật (khóa riêng chỉ có ở máy quản trị HAK).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { fingerprint } = require('../main/licensing/machineId');
const { PRODUCT } = require('../main/licensing/product');
const P = require('../main/licensing/protocol');
const L = require('./licensing-lib');

const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const HTML = pathToFileURL(path.join(__dirname, 'fixtures/hak-admin/HAK-CapPhep.html')).href;
const MACHINE = fingerprint('11111111-2222-3333-4444-555555555555', 'SERIAL-A');

test('HTML quản trị HAK cấp phép cho DGVC: HAKA4 + .haksetup được DGVC chấp nhận ({} cấu hình)', { skip: !fs.existsSync(CHROME) && 'không có Chromium' }, async (t) => {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  page.setDefaultTimeout(20000);
  await page.goto(HTML);
  await page.click('#issuerDetails summary');
  await page.fill('#newIssuerPassword', 'MatKhauKiemThu-12345'); await page.fill('#repeatIssuerPassword', 'MatKhauKiemThu-12345');
  await Promise.all([page.waitForEvent('download'), page.click('#initializeIssuer button[type=submit]')]);
  const vault = JSON.parse(await page.evaluate(() => localStorage.getItem('hak-ed25519-issuer-v1')));
  const issuerKey = vault.publicKey.x;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-hakadmin-'));
  const mk = () => new LicenseManager({ issuerKey, store: new LicenseStore(dir, L.fakeProtector), machine: () => MACHINE });
  const app = mk(); const { request } = app.begin();
  assert.equal(PRODUCT, 'com.hakgroup.dgvc');

  await page.fill('#requestCode', request);
  assert.match(await page.textContent('#requestSummary'), new RegExp(`Ứng dụng ${PRODUCT.replace(/\./g, '\\.')} · Máy ${MACHINE}`));
  assert.equal(await page.isHidden('#companyDetails'), true, 'app chỉ cần kích hoạt: không đòi thông tin công ty');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#issueForm button[type=submit]')]);
  const file = fs.readFileSync(await download.path());
  assert.equal(download.suggestedFilename(), 'HAK-CaiDat.haksetup');
  const reply = await page.inputValue('#replyCode');
  assert.match(reply, /^HAKA4\./);

  app.confirmResponse(reply);
  const done = app.importFile(file);
  assert.deepEqual(done.config, {});
  assert.ok(done.expiresAt > Date.now() / 1000);
  assert.equal(mk().check().ok, true, 'mở lại sau khởi động');

  // phản hồi HAKA4 đã cấp cho yêu cầu này không dùng được cho một yêu cầu mới (mỗi lần mở khôi phục / kích hoạt là yêu cầu mới)
  const fresh = mk(); assert.notEqual(fresh.begin().request, request);
  assert.throws(() => fresh.confirmResponse(reply), (e) => e instanceof P.LicenseError);
});
