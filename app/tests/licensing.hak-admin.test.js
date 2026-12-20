'use strict';
/**
 * Tương thích với HTML quản trị CapPhep THẬT của HAK (tests/fixtures/hak-admin/HAK-CapPhep.html, bản sao ghim nguyên văn của bản gốc trong HAK_BAOCAONGAY), chạy trong Chromium.
 * Khóa thử tạo ngay trong HTML — KHÔNG phải khóa HAK thật (khóa riêng chỉ có ở máy quản trị HAK).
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
const L = require('./licensing-lib');

const CHROME = process.env.CHROMIUM_PATH
  || ['/opt/pw-browsers/chromium', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p))
  || '';
const HTML = pathToFileURL(path.join(__dirname, 'fixtures/hak-admin/HAK-CapPhep.html')).href;
const MACHINE = fingerprint('11111111-2222-3333-4444-555555555555', 'SERIAL-A');
const skip = !fs.existsSync(CHROME) && 'không có Chromium';

async function openAdmin(t) {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  page.setDefaultTimeout(8000);
  await page.goto(HTML);
  await page.click('#issuerDetails summary');
  await page.fill('#newIssuerPassword', 'MatKhauKiemThu-12345'); await page.fill('#repeatIssuerPassword', 'MatKhauKiemThu-12345');
  await Promise.all([page.waitForEvent('download'), page.click('#initializeIssuer button[type=submit]')]);
  const vault = JSON.parse(await page.evaluate(() => localStorage.getItem('hak-ed25519-issuer-v1')));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-hakadmin-'));
  const mk = () => new LicenseManager({ issuerKey: vault.publicKey.x, store: new LicenseStore(dir, L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  return { page, mk };
}
const fill = async (page, c) => { await page.evaluate(() => { document.getElementById('companyDetails').open = true; }); for (const [k, v] of Object.entries(c)) await page.fill(`#${k}`, v); };
/** Cấp phép trong HTML; trả null nếu HTML chặn (không có file). */
async function issue(page, request) {
  await page.fill('#requestCode', request);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 2500 }).catch(() => null), page.click('#issueForm button[type=submit]')]);
  return download ? { file: fs.readFileSync(await download.path()), reply: await page.inputValue('#replyCode') } : null;
}

test('HTML CapPhep: cấp cho DGVC — DGVC nhận đúng thông tin công ty (kể cả Nhà máy); mở lại sau khởi động', { skip }, async (t) => {
  const { page, mk } = await openAdmin(t);
  const app = mk(); const { request } = app.begin();
  assert.equal(PRODUCT, 'com.hakgroup.dgvc');
  await page.fill('#requestCode', request);
  assert.match(await page.textContent('#requestSummary'), new RegExp(`Ứng dụng ${PRODUCT.replace(/\./g, '\\.')} · Máy ${MACHINE}`));
  const c = { ...L.COMPANIES.HAKQN, NhaMay: 'Nhà máy HAKQN' };
  await fill(page, c);
  const got = await issue(page, request); assert.ok(got, `HTML phải cấp được: ${await page.textContent('#issueStatus')}`);
  assert.match(got.reply, /^HAKA4\./);
  app.confirmResponse(got.reply);
  const done = app.importFile(got.file);
  assert.deepEqual([done.config.TenCty, done.config.MST, done.config.DiaChi, done.config.SDT, done.config.NhaMay], [c.TenCty, c.MST, c.DiaChi, c.SDT, c.NhaMay]);
  assert.equal(mk().check().ok, true);
});

test('HTML CapPhep: mã số thuế dạng 10 số, 10 số-3 số và 13 số liền đều được DGVC hiểu (chi nhánh khác công ty mẹ)', { skip }, async (t) => {
  const { page, mk } = await openAdmin(t);
  const keys = {};
  for (const mst of ['0401447476', '0401447476-001', '0401447476001']) {
    const app = mk(); const { request } = app.begin();
    await fill(page, { ...L.COMPANIES.HAK, MST: mst, NhaMay: 'HAK' });
    const got = await issue(page, request); assert.ok(got, `${mst}: ${await page.textContent('#issueStatus')}`);
    app.confirmResponse(got.reply); keys[mst] = app.importFile(got.file).config.mstKey;
  }
  assert.deepEqual(keys, { '0401447476': '0401447476', '0401447476-001': '0401447476001', '0401447476001': '0401447476001' });
});

test('HTML CapPhep: thiếu MST / MST sai / thiếu địa chỉ, điện thoại → HTML chặn, không có file; Nhà máy tùy chọn', { skip }, async (t) => {
  const { page, mk } = await openAdmin(t); const { request } = mk().begin();
  const base = { ...L.COMPANIES.DH, NhaMay: 'DH' };
  for (const [name, patch, re] of [['MST trống', { MST: '' }, /Mã số thuế/], ['MST sai', { MST: '123' }, /không đúng định dạng/], ['thiếu địa chỉ', { DiaChi: '' }, /Địa chỉ công ty/], ['thiếu SĐT', { SDT: '' }, /Số điện thoại/]]) {
    await fill(page, { ...base, ...patch });
    assert.equal(await issue(page, request), null, `${name} phải bị HTML chặn`); assert.match(await page.textContent('#issueStatus'), re, name);
  }
  // Công cụ gốc trong HAK_BAOCAONGAY: Nhà máy tùy chọn với mọi app (app DGVC không bắt buộc Nhà máy).
  await fill(page, { ...base, NhaMay: '' });
  assert.notEqual(await issue(page, request), null, 'thiếu Nhà máy vẫn phải cấp được');
});
