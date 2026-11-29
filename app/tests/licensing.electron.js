'use strict';
/**
 * Kiểm cổng cấp phép HAK v4 trên Electron THẬT (khóa thử, giao diện kích hoạt thật, hộp thoại chọn file được giả lập):
 *   xvfb-run -a node tests/licensing.electron.js
 * Với bản đã cài (nghiệm thu Windows): đặt DGVC_EXECUTABLE + DGVC_QA_ISSUER_PRIVATE (bản dựng riêng có main/licensing/qa-policy.json).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright-core');
const L = require('./licensing-lib');
const { licensedEnv, testIssuer } = require('./licensing-electron-lib');
const { currentMachine } = require('../main/licensing/machineId');
const P = require('../main/licensing/protocol');

const appDir = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-ui-'));
const issuer = testIssuer();
const PACKAGED = !!process.env.DGVC_EXECUTABLE;   // nghiệm thu bản đã cài (dựng kèm qa-policy.json) hay chạy từ mã nguồn
let n = 0;
const sandbox = () => { const home = path.join(tmp, `h${++n}`); fs.mkdirSync(home, { recursive: true }); return home; };
const launch = (home, env, args = []) => electron.launch({ executablePath: process.env.DGVC_EXECUTABLE || require('electron'), args: PACKAGED ? ['--no-sandbox', ...args] : [appDir, '--no-sandbox', ...args],
  env: { ...process.env, DGVC_USER_DATA: path.join(home, 'userData'), DGVC_DOCUMENTS: path.join(home, 'Documents'), ...env } });
const isMain = (w) => w.url().endsWith('renderer/index.html');
const mainWindow = async (app, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const w = app.windows().find(isMain); if (w) return w; await new Promise((r) => setTimeout(r, 150)); } return null; };
const pickFile = (app, file) => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
const writeFile = (name, bytes) => { const f = path.join(tmp, `${++n}-${name}`); fs.writeFileSync(f, bytes); return f; };
const exitCode = (app) => new Promise((res) => app.process().once('exit', (c) => res(c)));
const log = (m) => console.log(`✔ ${m}`);

async function activation(app) {
  const w = await app.firstWindow(); w.setDefaultTimeout(15000);
  await w.locator('#request').waitFor(); await w.waitForFunction(() => document.getElementById('request').value.startsWith('HAK4.'));
  return w;
}
const request = (w) => w.inputValue('#request');
const status = async (w, re) => { await w.waitForFunction((src) => new RegExp(src).test(document.getElementById('status').textContent), re.source); };

(async () => {
  const dir = path.join(tmp, 'lic');
  const env = { DGVC_LICENSE_DIR: dir, DGVC_LICENSE_TEST_KEY: issuer.publicRaw };

  // 1. App chạy trực tiếp khi chưa kích hoạt: chỉ có màn kích hoạt, không có API, không có cửa sổ làm việc
  let home = sandbox(); let app = await launch(home, env);
  let w = await activation(app);
  assert.equal(await w.evaluate(() => typeof window.dgvc), 'undefined', 'màn kích hoạt không được lộ API nghiệp vụ');
  assert.equal(await w.evaluate(() => typeof window.hakLicense.begin), 'function');
  const req1 = await request(w);
  const req = JSON.parse(Buffer.from(req1.slice(5), 'base64url').toString('utf8'));
  assert.equal(req.product, 'com.hakgroup.dgvc'); assert.equal(req.machine, currentMachine());
  assert.match(await w.textContent('#machine'), new RegExp(currentMachine()));
  assert.equal(await mainWindow(app, 1500), null, 'chưa kích hoạt thì không được có cửa sổ làm việc');
  assert.ok(!fs.existsSync(path.join(home, 'userData', 'dgvc-config.json')), 'chưa mở/ghi dữ liệu trước khi kích hoạt');
  log('chạy trực tiếp khi chưa kích hoạt → chỉ hiện màn kích hoạt (HAK4., đúng mã app + mã máy)');

  // 2. Từ chối: nạp file khi chưa kiểm mã; mã HAKA4 sai; mã của yêu cầu khác
  assert.equal(await w.isDisabled('#import'), true);
  await w.fill('#response', 'HAKA4.' + 'A'.repeat(86)); await w.click('#check'); await status(w, /chữ ký hợp lệ/);
  const other = P.newSession(currentMachine()).wire;
  await w.fill('#response', L.responseCode(issuer, other)); await w.click('#check'); await status(w, /chữ ký hợp lệ/);
  assert.equal(await w.isDisabled('#import'), true);
  await w.fill('#response', L.responseCode(L.makeIssuer(), req1)); await w.click('#check'); await status(w, /chữ ký hợp lệ/);
  log('từ chối mã HAKA4 sai / của yêu cầu khác / ký bởi người lạ');

  // 3. Mã đúng nhưng file sai: yêu cầu cũ, máy khác, app khác, hết hạn, bị sửa
  await w.fill('#response', L.responseCode(issuer, req1)); await w.click('#check'); await status(w, /Mã hợp lệ/);
  const cases = [
    ['yêu cầu khác', L.setupFile(issuer, other), /mã yêu cầu khác/],
    ['hết hạn', L.setupFile(issuer, req1, { issuedAt: Math.floor(Date.now() / 1000) - 7200, expiresAt: Math.floor(Date.now() / 1000) - 3600 }), /hết hạn/],
    ['bị sửa', (() => { const e = JSON.parse(L.setupFile(issuer, req1).toString()); e.body = e.body.slice(0, 8) + (e.body[8] === 'A' ? 'B' : 'A') + e.body.slice(9); return Buffer.from(JSON.stringify(e)); })(), /chữ ký hợp lệ/],
    ['ký bởi người lạ', L.setupFile(L.makeIssuer(), req1), /chữ ký hợp lệ/]
  ];
  for (const [name, bytes, re] of cases) { await pickFile(app, writeFile('bad.haksetup', bytes)); await w.click('#import'); await status(w, re); log(`từ chối file ${name}`); }
  assert.equal(await mainWindow(app, 800), null);
  assert.ok(!fs.existsSync(path.join(dir, 'license.haklic')), 'không lưu giấy phép khi có lỗi');

  // 4. Máy khác / app khác: HAK cấp nhầm cho yêu cầu do máy/app khác tạo — file đúng chữ ký nhưng không dùng được trên máy này
  const foreignReq = P.newSession(P.encode(Buffer.alloc(16, 7))).wire;
  const foreignApp = P.newSession(currentMachine(), 'com.hakgroup.baocaongay').wire;
  for (const foreign of [foreignReq, foreignApp]) {
    await pickFile(app, writeFile('foreign.haksetup', L.setupFile(issuer, foreign, { requestInBody: foreign }))); await w.click('#import'); await status(w, /mã yêu cầu khác/);
  }
  log('từ chối file cấp cho máy khác / mã app khác');

  // 5. Đúng mã + đúng file → mở app; mở lại sau khởi động không hỏi kích hoạt
  await pickFile(app, writeFile('ok.haksetup', L.setupFile(issuer, req1, { config: {} }))); await w.click('#import');
  const mw = await mainWindow(app); assert.ok(mw, 'sau khi duyệt phải mở cửa sổ làm việc');
  await mw.waitForFunction(() => typeof window.dgvc === 'object');
  assert.ok(fs.existsSync(path.join(dir, 'license.haklic')));
  await app.close();
  log('kích hoạt đúng → mở app, giấy phép được lưu');

  app = await launch(home, env);
  const again = await mainWindow(app); assert.ok(again, 'mở lại phải vào thẳng app'); assert.equal(app.windows().some((x) => x.url().includes('activation')), false);
  await app.close(); log('mở lại sau khởi động → vào thẳng app, không kích hoạt lại');

  // 6. Giấy phép bị hỏng / hết hạn khi mở → khóa lại và đòi kích hoạt
  const lic = path.join(dir, 'license.haklic'); const keep = fs.readFileSync(lic);
  const broken = Buffer.from(keep); broken[broken.length >> 1] ^= 1; fs.writeFileSync(lic, broken);
  app = await launch(home, env); w = await activation(app); assert.equal(await mainWindow(app, 800), null);
  await status(w, /Cần kích hoạt lại|Không đọc được|không hợp lệ|chữ ký/).catch(() => {});
  await app.close(); fs.writeFileSync(lic, keep);
  log('giấy phép đã lưu bị sửa → khóa lại');

  const expired = licensedEnv({ issuer, expiresInSec: 2 });
  await new Promise((r) => setTimeout(r, 3500));
  app = await launch(sandbox(), expired.env); w = await activation(app);
  assert.match(await w.textContent('#reason'), /hết hạn/); assert.equal(await mainWindow(app, 800), null);
  await app.close(); log('giấy phép hết hạn → hiện màn kích hoạt kèm lý do');

  // 8. Chế độ Setup: --enroll-install luôn tạo yêu cầu mới (kể cả khi máy đã có giấy phép) và trả mã thoát đúng
  const lic2 = licensedEnv({ issuer });
  app = await launch(sandbox(), lic2.env, ['--enroll-install']); let done = exitCode(app);
  w = await activation(app); const r1 = await request(w);
  await w.fill('#response', L.responseCode(issuer, r1)); await w.click('#check'); await status(w, /Mã hợp lệ/);
  await pickFile(app, writeFile('inst.haksetup', L.setupFile(issuer, r1))); await w.click('#import');
  assert.equal(await done, 0, 'Setup nhận mã thoát 0 khi kích hoạt xong');
  assert.equal(await mainWindow(app, 300), null, 'chế độ Setup không mở cửa sổ làm việc');
  app = await launch(sandbox(), lic2.env, ['--enroll-install']); done = exitCode(app);
  w = await activation(app); await w.click('#close');
  assert.equal(await done, 1, 'Setup nhận mã thoát ≠ 0 khi không kích hoạt');
  log('chế độ Setup (--enroll-install): mã thoát 0 khi duyệt xong, 1 khi hủy; luôn yêu cầu mới');

  // 7. Đang chạy mà hết hạn → lệnh API bị chặn
  const short = licensedEnv({ issuer, expiresInSec: 3 });
  app = await launch(sandbox(), short.env); const live = await mainWindow(app); assert.ok(live);
  await app.evaluate(({ dialog, app: a }) => { dialog.showErrorBox = () => {}; a.quit = () => {}; });   // hộp thoại lỗi / thoát app không được chặn test
  const okNow = await live.evaluate(() => window.dgvc.api('system.health', {}, ''));
  assert.notEqual(okNow.error && okNow.error.code, 'LICENSE_REQUIRED');
  await new Promise((r) => setTimeout(r, 4000));
  const denied = await live.evaluate(() => window.dgvc.api('system.health', {}, ''));
  assert.equal(denied.ok, false); assert.equal(denied.error.code, 'LICENSE_REQUIRED');
  await app.close().catch(() => {}); log('hết hạn giữa phiên → API bị chặn');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('LICENSING ELECTRON OK');
})().catch((e) => { console.error('LICENSING ELECTRON FAIL', e); process.exit(1); });
