'use strict';
/**
 * Kiểm tra GIAO DIỆN trên Windows cách ly cho ứng viên cuối (không dùng giấy phép production, không HAK4):
 *  A) Mã ĐÃ ĐÓNG GÓI (trích từ app.asar của EXE cuối) chạy trong Electron: cài đặt lần đầu → vào phần mềm → đóng → mở lại → đăng nhập → đúng công ty/dữ liệu → đăng xuất → đăng nhập lại.
 *  B) Chính DGVC.exe đã cài (khóa HAK thật, KHÔNG giấy phép): khởi động được, hiện cửa sổ/trang kích hoạt, không lỗi JS, không sập.
 * Chạy:  node tests/e2e/final-ui.cjs --shipped <thư mục app đã trích> --exe <DGVC.exe đã cài> --out <thư mục>
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { _electron: electron } = require('playwright-core');
const { licensedEnv } = require('../licensing-electron-lib');
const { completeAccountSetup } = require('../ui-login-setup');

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
const SHIPPED = arg('--shipped'), EXE = arg('--exe'), OUT = arg('--out') || fs.mkdtempSync(path.join(os.tmpdir(), 'final-ui-'));
const results = [];
const record = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail: String(detail).slice(0, 1200), at: new Date().toISOString() }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name} ${detail || ''}`); };
const U = 'qa.final@example.com', P = 'QaFinal2026!';

async function launchShipped(home, lic) {
  return electron.launch({ executablePath: require('electron'), args: [SHIPPED, '--no-sandbox'], env: { ...process.env, ...lic.env, DGVC_NO_UPDATE_CHECK: '1', DGVC_USER_DATA: path.join(home, 'userData'), DGVC_DOCUMENTS: path.join(home, 'Documents') } });
}
const readCfg = (home) => JSON.parse(fs.readFileSync(path.join(home, 'userData', 'dgvc-config.json'), 'utf8'));
// phần ổn định của cấu hình (bỏ mốc thời gian đổi mỗi lần mở): công ty, thư mục, databaseId, ràng buộc giấy phép
const stable = (c) => JSON.stringify({ dataFolder: c.dataFolder, binding: c.licenseBinding, companies: Object.fromEntries(Object.entries(c.companies || {}).map(([k, v]) => [k, { ...v, lastOpenedAt: undefined }])) });

async function partA() {
  const home = path.join(OUT, 'ui-home'); fs.rmSync(home, { recursive: true, force: true }); fs.mkdirSync(home, { recursive: true });
  const lic = licensedEnv();
  let app = await launchShipped(home, lic), w = await app.firstWindow(); w.setDefaultTimeout(30000);
  const errors = []; w.on('pageerror', (e) => errors.push(e.message));
  try {
    await w.getByText('Bước 1 — Thư mục dữ liệu').waitFor({ timeout: 40000 });
    record('A1 Mã đóng gói: màn hình cài đặt lần đầu hiện', true);
    await w.getByRole('button', { name: 'Tiếp' }).click();
    await w.locator('.unit-pick label', { hasText: 'DH —' }).click();
    await w.getByRole('button', { name: 'Tiếp' }).click(); await w.getByRole('button', { name: 'Tiếp' }).click();
    await completeAccountSetup(w, U, P);
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    const cfg1 = readCfg(home);
    record('A2 Khởi tạo + tạo tài khoản + vào Tổng quan', !!cfg1.dataFolder, `companies=${Object.keys(cfg1.companies || {}).join(',')}`);
    const st1 = await w.evaluate(() => ({ keys: Object.keys(localStorage), lic: !!window.DGVC }));
    await app.close();

    app = await launchShipped(home, lic); w = await app.firstWindow(); w.setDefaultTimeout(30000); w.on('pageerror', (e) => errors.push(e.message));
    await w.getByRole('heading', { name: 'Đăng nhập', exact: true }).waitFor({ timeout: 40000 });
    record('A3 Mở lại ứng dụng: yêu cầu đăng nhập', true);
    await w.getByLabel('Tên đăng nhập').fill(U);
    await w.getByLabel('Mật khẩu', { exact: true }).fill(P);
    await w.getByRole('button', { name: 'Vào phần mềm' }).click();
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    const cfg2 = readCfg(home);
    record('A4 Đăng nhập lại vào đúng công ty/dữ liệu (cấu hình không đổi)', stable(cfg2) === stable(cfg1), `mst=${Object.keys(cfg2.companies || {}).join(',')} databaseId=${(cfg2.licenseBinding || {}).databaseId}`);
    const ls = await w.evaluate(() => Object.keys(localStorage));
    record('A5 localStorage theo phạm vi cài đặt: có khóa dgvc.lastUser@<installId>, không còn khóa trần', ls.some((k) => /^dgvc\.lastUser@/.test(k)) && !ls.includes('dgvc.lastUser'), ls.join(','));
    await w.getByRole('button', { name: 'Đăng xuất' }).click();
    await w.getByRole('heading', { name: 'Đăng nhập', exact: true }).waitFor();
    await w.getByLabel('Mật khẩu', { exact: true }).fill(P);
    await w.getByRole('button', { name: 'Vào phần mềm' }).click();
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    record('A6 Đăng xuất rồi đăng nhập lại', true);
    record('A7 Không lỗi JavaScript giao diện', errors.length === 0, errors.join(' | '));
    void st1;
  } catch (e) { record('A* Luồng giao diện mã đóng gói', false, e && e.stack || e); }
  finally { await app.close().catch(() => {}); }
}

async function partB() {
  if (!EXE || !fs.existsSync(EXE)) return record('B0 Có DGVC.exe đã cài', false, EXE || 'thiếu --exe');
  const home = path.join(OUT, 'exe-home'); fs.rmSync(home, { recursive: true, force: true }); fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env }; for (const k of ['DGVC_LICENSE_TEST_KEY', 'DGVC_QA_ISSUER_PRIVATE', 'DGVC_LICENSE_DIR']) delete env[k];
  let app;
  try {
    app = await electron.launch({ executablePath: EXE, args: ['--no-sandbox'], env: { ...env, DGVC_NO_UPDATE_CHECK: '1', LOCALAPPDATA: path.join(home, 'LocalAppData'), DGVC_USER_DATA: path.join(home, 'userData'), DGVC_DOCUMENTS: path.join(home, 'Documents') } });
    const w = await app.firstWindow(); w.setDefaultTimeout(30000);
    const errors = []; w.on('pageerror', (e) => errors.push(e.message));
    await w.waitForLoadState('domcontentloaded');
    await new Promise((r) => setTimeout(r, 8000));
    const info = await w.evaluate(() => ({ title: document.title, text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 240), node: typeof require }));
    record('B1 DGVC.exe đã cài khởi động, hiện cửa sổ và trang cấp phép (chưa có giấy phép)', !!info.text && info.node === 'undefined', `${info.title} | ${info.text}`);
    record('B2 Không lỗi JavaScript giao diện và ứng dụng không sập', errors.length === 0, errors.join(' | '));
  } catch (e) { record('B* DGVC.exe đã cài', false, e && e.stack || e); }
  finally { await app?.close().catch(() => {}); }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (SHIPPED) await partA(); else record('A0 Có mã đã trích', false, 'thiếu --shipped');
  await partB();
  const ok = results.every((r) => r.pass);
  fs.writeFileSync(path.join(OUT, 'ui-results.json'), JSON.stringify({ ok, results }, null, 2));
  process.exitCode = ok ? 0 : 1;
})().catch((e) => { console.error(e); process.exit(1); });
