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
/** Bản ghi giấy phép bỏ trường clockFloor (mốc đồng hồ nhúng được nâng khi chạy; mọi trường còn lại phải giữ nguyên). */
const licBody = (b) => { const r = JSON.parse(Buffer.from(b).toString('utf8')); delete r.clockFloor; return r; };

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
// Đóng app có giới hạn thời gian: nếu app không thoát thì kết thúc cứng, để test luôn kết thúc (không treo CI)
const closeApp = (app) => Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(() => { try { app.process().kill('SIGKILL'); } catch { /* đã thoát */ } r(); }, 15000))]);
// Đồng hồ canh toàn bộ kịch bản: quá 8 phút coi là treo
const watchdog = setTimeout(() => { console.error('LICENSING ELECTRON FAIL — quá 8 phút, nghi treo'); process.exit(1); }, 8 * 60 * 1000); watchdog.unref();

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
  await pickFile(app, writeFile('ok.haksetup', L.setupFile(issuer, req1))); await w.click('#import');
  const mw = await mainWindow(app); assert.ok(mw, 'sau khi duyệt phải mở cửa sổ làm việc');
  await mw.waitForFunction(() => typeof window.dgvc === 'object');
  assert.ok(fs.existsSync(path.join(dir, 'license.haklic')));
  await closeApp(app);
  log('kích hoạt đúng → mở app, giấy phép được lưu');

  app = await launch(home, env);
  const again = await mainWindow(app); assert.ok(again, 'mở lại phải vào thẳng app'); assert.equal(app.windows().some((x) => x.url().includes('activation')), false);
  await closeApp(app); log('mở lại sau khởi động → vào thẳng app, không kích hoạt lại');

  // 6. Giấy phép bị hỏng / hết hạn khi mở → khóa lại và đòi kích hoạt
  const lic = path.join(dir, 'license.haklic'); const keep = fs.readFileSync(lic);
  const broken = Buffer.from(keep); broken[broken.length >> 1] ^= 1; fs.writeFileSync(lic, broken);
  app = await launch(home, env); w = await activation(app); assert.equal(await mainWindow(app, 800), null);
  await status(w, /Cần kích hoạt lại|Không đọc được|không hợp lệ|chữ ký/).catch(() => {});
  await closeApp(app); fs.writeFileSync(lic, keep);
  log('giấy phép đã lưu bị sửa → khóa lại');

  const expired = licensedEnv({ issuer, expiresInSec: 2 });
  await new Promise((r) => setTimeout(r, 3500));
  app = await launch(sandbox(), expired.env); w = await activation(app);
  assert.match(await w.textContent('#reason'), /hết hạn/); assert.equal(await mainWindow(app, 800), null);
  await closeApp(app); log('giấy phép hết hạn → hiện màn kích hoạt kèm lý do');

  // 9. Quên mật khẩu quản trị → khôi phục bằng giấy phép HAK (màn đăng nhập thật): tài khoản + dữ liệu giữ nguyên
  {
    const { AppContext } = require('../main/app/AppContext');
    const rhome = sandbox(); const dataFolder = path.join(rhome, 'data'); const OWNER = { username: 'chu.may', password: 'ChuMay2026' };
    const ctx = new AppContext({ configFile: path.join(rhome, 'userData', 'dgvc-config.json') });
    await ctx.init({ mode: 'NEW', dataFolder, unitCode: 'DH', loginMode: 'ACCOUNT', account: OWNER }); ctx.close();
    const lenv = licensedEnv({ issuer });
    app = await launch(rhome, lenv.env); const lw = await mainWindow(app); lw.setDefaultTimeout(15000);
    const before = fs.readFileSync(path.join(lenv.dir, 'license.haklic'));
    await lw.getByRole('button', { name: 'Quên mật khẩu quản trị' }).click();
    await lw.waitForFunction(() => document.querySelector('[aria-label="Mã yêu cầu"]').value.startsWith('HAK4.'));
    const rreq = await lw.inputValue('[aria-label="Mã yêu cầu"]');
    const parsed = JSON.parse(Buffer.from(rreq.slice(5), 'base64url').toString('utf8'));
    assert.equal(parsed.product, 'com.hakgroup.dgvc'); assert.equal(parsed.machine, currentMachine());
    const rstatus = async (re) => lw.waitForFunction((src) => new RegExp(src).test(document.querySelector('[role=status]').textContent), re.source);
    await lw.fill('[aria-label="Mã phản hồi"]', L.responseCode(issuer, P.newSession(currentMachine()).wire)); await lw.getByRole('button', { name: 'Kiểm tra mã' }).click(); await rstatus(/chữ ký hợp lệ/);
    await lw.fill('[aria-label="Mã phản hồi"]', L.responseCode(issuer, rreq)); await lw.getByRole('button', { name: 'Kiểm tra mã' }).click(); await rstatus(/Mã hợp lệ/);
    await pickFile(app, writeFile('r-other.haksetup', L.setupFile(issuer, P.newSession(currentMachine()).wire))); await lw.getByRole('button', { name: /Nạp file/ }).click(); await rstatus(/mã yêu cầu khác/);
    await pickFile(app, writeFile('r-hakqn.haksetup', L.setupFile(issuer, rreq, { config: L.COMPANIES.HAKQN }))); await lw.getByRole('button', { name: /Nạp file/ }).click(); await rstatus(/MST 4000956057.*MST 4000858740.*Mã số thuế không giống nhau/s);
    await pickFile(app, writeFile('r-ok.haksetup', L.setupFile(issuer, rreq))); await lw.getByRole('button', { name: /Nạp file/ }).click(); await rstatus(/Giấy phép hợp lệ/);
    await lw.fill('[aria-label="Mật khẩu mới"]', 'yeu'); await lw.fill('[aria-label="Nhập lại mật khẩu mới"]', 'yeu'); await lw.getByRole('button', { name: 'Đặt mật khẩu mới' }).click(); await rstatus(/ít nhất 8 ký tự/);
    await lw.fill('[aria-label="Mật khẩu mới"]', 'MatKhauMoi2026'); await lw.fill('[aria-label="Nhập lại mật khẩu mới"]', 'MatKhauMoi2026'); await lw.getByRole('button', { name: 'Đặt mật khẩu mới' }).click();
    await lw.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    assert.deepEqual(licBody(fs.readFileSync(path.join(lenv.dir, 'license.haklic'))), licBody(before), 'giấy phép đang dùng không bị ghi đè');
    await closeApp(app);
    const after = new AppContext({ configFile: path.join(rhome, 'userData', 'dgvc-config.json') }); after.open();
    assert.deepEqual(after.store.all('USERS').map((u) => [u.username, u.role]), [[OWNER.username, 'ADMIN']]);
    assert.equal(after.store.all('AUDIT_LOG').filter((a) => a.action === 'AUTH_RESET_BY_LICENSE').length, 1);
    after.close(); log('quên mật khẩu quản trị → HAK4/HAKA4/.haksetup → đặt mật khẩu mới, giữ tài khoản + dữ liệu, ghi AUTH_RESET_BY_LICENSE');
  }

  // 10. Sau cài đặt: giấy phép phải cùng mã số thuế với dữ liệu trên máy; khác thì đề nghị cấp phép và nêu rõ lý do
  {
    const { AppContext } = require('../main/app/AppContext'); const { parseCompany } = require('../main/licensing/company');
    const mhome = sandbox(); const cfgFile = path.join(mhome, 'userData', 'dgvc-config.json'); const mdata = path.join(mhome, 'data');
    const seed = new AppContext({ configFile: cfgFile, licenseCompany: () => parseCompany(L.COMPANIES.DH) });
    await seed.init({ mode: 'NEW', dataFolder: mdata, unitCode: 'DH' }); seed.close();
    const hakqn = licensedEnv({ issuer, unit: 'HAKQN' });                      // giấy phép của công ty KHÁC với dữ liệu
    app = await launch(mhome, hakqn.env);
    await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = (...a) => a[a.length - 1].buttons.length - 1; });   // người dùng chọn "Hủy" khi được hỏi tạo dữ liệu mới
    w = await activation(app);
    assert.match(await w.textContent('#reason'), /HOÀNG ANH KHÔI QUẢNG NAM|Hoàng Anh Khôi Quảng Nam/); assert.match(await w.textContent('#reason'), /MST 4000956057.*MST 4000858740.*Mã số thuế không giống nhau/s);
    assert.equal(await mainWindow(app, 800), null, 'không mở app khi giấy phép khác công ty của dữ liệu');
    const mreq = await request(w);
    await w.fill('#response', L.responseCode(issuer, mreq)); await w.click('#check'); await status(w, /Mã hợp lệ/);
    const profileBeforeDenied = fs.readFileSync(cfgFile);
    const licenseBeforeDenied = fs.readFileSync(path.join(hakqn.dir, 'license.haklic'));
    await pickFile(app, writeFile('m-wrong.haksetup', L.setupFile(issuer, mreq, { config: L.COMPANIES.HAKQN })));
    await w.click('#import');
    await status(w, process.platform === 'win32' ? /Đăng ký quản trị bản cài/ : /Mã số thuế không giống nhau/);
    assert.deepEqual(fs.readFileSync(cfgFile), profileBeforeDenied);
    assert.deepEqual(licBody(fs.readFileSync(path.join(hakqn.dir, 'license.haklic'))), licBody(licenseBeforeDenied));
    assert.equal(await mainWindow(app, 500), null);
    await pickFile(app, writeFile('m-right.haksetup', L.setupFile(issuer, mreq, { config: L.COMPANIES.DH }))); await w.click('#import');
    const mm = await mainWindow(app); assert.ok(mm, 'đúng công ty → mở app'); await closeApp(app);
    assert.equal(JSON.parse(fs.readFileSync(cfgFile, 'utf8')).licenseBinding.mst, '4000858740');
    log('sau cài đặt: khác mã số thuế → đề nghị cấp phép + nêu lý do; cấp đúng công ty → mở app');

    // 11. Setup chế độ CẬP NHẬT: giấy phép phải cùng MST với dữ liệu hiện có
    app = await launch(mhome, hakqn.env, ['--enroll-install', '--mode=update']); let d = exitCode(app);
    w = await activation(app); let r = await request(w);
    await w.fill('#response', L.responseCode(issuer, r)); await w.click('#check'); await status(w, /Mã hợp lệ/);
    await pickFile(app, writeFile('u-wrong.haksetup', L.setupFile(issuer, r, { config: L.COMPANIES.HAKQN }))); await w.click('#import'); await status(w, /Cập nhật phải dùng giấy phép.*MST 4000858740.*Cài mới/s);
    await pickFile(app, writeFile('u-right.haksetup', L.setupFile(issuer, r, { config: L.COMPANIES.DH }))); await w.click('#import');
    assert.equal(await d, 0); assert.ok(fs.existsSync(cfgFile), 'Cập nhật giữ nguyên liên kết dữ liệu');
    log('Setup Cập nhật: khác MST với dữ liệu → từ chối kèm lý do; cùng MST → đạt');

    // 12. Setup chế độ CÀI MỚI cho công ty khác: HỎI XÁC NHẬN trước (hủy → giữ nguyên, chưa lưu gì); đồng ý → công ty theo giấy phép; dữ liệu cũ tách ra (không xóa)
    const licBefore = fs.readFileSync(path.join(hakqn.dir, 'license.haklic'));
    app = await launch(mhome, hakqn.env, ['--enroll-install', '--mode=new']); d = exitCode(app);
    await app.evaluate(({ dialog }) => { globalThis.__asked = []; globalThis.__answer = 1; dialog.showMessageBoxSync = (o) => { globalThis.__asked.push(o); return globalThis.__answer; }; });
    w = await activation(app); r = await request(w);
    await w.fill('#response', L.responseCode(issuer, r)); await w.click('#check'); await status(w, /Mã hợp lệ/);
    await pickFile(app, writeFile('n.haksetup', L.setupFile(issuer, r, { config: L.COMPANIES.HAKQN }))); await w.click('#import');
    if (process.platform === 'win32') {
      await status(w, /Đăng ký quản trị bản cài/);
      assert.deepEqual(licBody(fs.readFileSync(path.join(hakqn.dir, 'license.haklic'))), licBody(licBefore));
      assert.ok(fs.existsSync(cfgFile));
      assert.equal((await app.evaluate(() => globalThis.__asked)).length, 0);
      await w.click('#close', { noWaitAfter: true, timeout: 5000 }).catch(() => {});
      assert.equal(await d, 1);
      log('Setup Cài mới khác MST trên Windows: từ chối khi chưa đăng ký SID, giữ nguyên kho và giấy phép');
    } else {
      await status(w, /Đã hủy cài mới.*giữ nguyên dữ liệu/s);
      assert.ok(fs.existsSync(cfgFile), 'hủy: cấu hình dữ liệu cũ còn nguyên'); assert.equal(JSON.stringify(Array.from(fs.readFileSync(path.join(hakqn.dir, 'license.haklic')))), JSON.stringify(Array.from(licBefore)), 'hủy: giấy phép đang dùng không bị thay');
      const asked = await app.evaluate(() => globalThis.__asked); assert.equal(asked.length, 1);
      assert.match(asked[0].message, /Đại Hiệp.*4000858740.*Hoàng Anh Khôi Quảng Nam.*4000956057/s); assert.match(asked[0].message, /Tiếp tục\?/);
      assert.match(asked[0].detail, /KHÔNG bị xóa/); assert.deepEqual(asked[0].buttons, ['Tiếp tục cài mới', 'Hủy']);
      await app.evaluate(() => { globalThis.__answer = 0; });                      // đồng ý
      await w.click('#import');
      assert.equal(await d, 0);
      const detached = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      assert.ok(!detached.dataFolder && !detached.licenseBinding, 'gỡ liên kết đang mở');
      assert.equal(detached.companies['4000858740'].dataFolder, mdata, 'giữ công ty cũ trong sổ');
      assert.ok(fs.readdirSync(path.dirname(cfgFile)).some((f) => /^dgvc-config\.json\..*\.bak$/.test(f)), 'bản cấu hình cũ được giữ lại'); assert.ok(fs.existsSync(path.join(mdata, fs.readdirSync(mdata)[0])), 'thư mục dữ liệu cũ còn nguyên');
      app = await launch(mhome, hakqn.env); const fresh = await mainWindow(app); assert.ok(fresh);
      await fresh.getByText('Bước 1 — Thư mục dữ liệu').waitFor(); await closeApp(app);
      log('Setup Cài mới (công ty khác): dữ liệu cũ được tách, app mở màn khởi tạo theo giấy phép mới');
    }
  }

  // 13. Sửa thông tin pháp lý = cập nhật từ giấy phép: HAK sửa ở CapPhep → cấp lại HAKA4 + file → app lấy thông tin pháp lý mới (đúng MST)
  {
    const { AppContext } = require('../main/app/AppContext');
    const lhome = sandbox(); const cfg = path.join(lhome, 'userData', 'dgvc-config.json'); const OWNER = { username: 'chu.may', password: 'ChuMay2026' };
    const seedCtx = new AppContext({ configFile: cfg }); await seedCtx.init({ mode: 'NEW', dataFolder: path.join(lhome, 'data'), unitCode: 'DH', loginMode: 'ACCOUNT', account: OWNER }); seedCtx.close();
    const lenv = licensedEnv({ issuer, unit: 'DH' });
    app = await launch(lhome, lenv.env);
    await app.evaluate(({ dialog }) => { globalThis.__msgs = []; dialog.showMessageBox = async (...a) => { globalThis.__msgs.push(a[a.length - 1]); return { response: 0 }; }; });   // bắt thông báo thay cho hộp thoại thật   // đặt NGAY sau khi khởi động, trước khi cửa sổ tải xong
    const lw = await mainWindow(app); lw.setDefaultTimeout(15000);
    await lw.getByLabel('Tên đăng nhập').fill(OWNER.username); await lw.getByLabel('Mật khẩu', { exact: true }).fill(OWNER.password); await lw.getByRole('button', { name: 'Vào phần mềm' }).click();
    await lw.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    await lw.locator('nav button', { hasText: 'Công ty & đối tác' }).first().click();
    await lw.getByRole('heading', { name: 'Thông tin doanh nghiệp & Liên hệ' }).waitFor();
    assert.match(await lw.locator('.unit-kv-list').first().textContent(), new RegExp(L.COMPANIES.DH.DiaChi.slice(0, 15)));
    await lw.getByRole('button', { name: 'Sửa thông tin pháp lý' }).click();
    await lw.waitForFunction(() => document.querySelector('[aria-label="Mã yêu cầu"]').value.startsWith('HAK4.'));
    const lreq = await lw.inputValue('[aria-label="Mã yêu cầu"]');
    const lstatus = async (re) => lw.waitForFunction((src) => new RegExp(src).test(document.querySelector('[role=status]').textContent), re.source);
    await lw.fill('[aria-label="Mã phản hồi"]', L.responseCode(issuer, lreq)); await lw.getByRole('button', { name: 'Kiểm tra mã' }).click(); await lstatus(/Mã hợp lệ/);
    // giấy phép của công ty KHÁC (MST khác dữ liệu) → từ chối kèm lý do, giữ yêu cầu để nạp lại file đúng
    await pickFile(app, writeFile('l-wrong.haksetup', L.setupFile(issuer, lreq, { config: L.COMPANIES.HAKQN }))); await lw.getByRole('button', { name: /Nạp file/ }).click(); await lstatus(/MST 4000956057.*MST 4000858740.*Mã số thuế không giống nhau/s);
    const changed = { ...L.COMPANIES.DH, DiaChi: 'Địa chỉ pháp lý MỚI theo giấy phép, Đà Nẵng', SDT: '0905123456', NhaMay: 'Nhà máy mới' };
    await pickFile(app, writeFile('l-ok.haksetup', L.setupFile(issuer, lreq, { config: changed }))); await lw.getByRole('button', { name: /Nạp file/ }).click();
    await lw.locator('.toast', { hasText: 'Đã cập nhật thông tin pháp lý theo giấy phép mới' }).waitFor();
    const toastText = await lw.locator('.toast', { hasText: 'Đã cập nhật thông tin pháp lý theo giấy phép mới' }).first().textContent();
    assert.match(toastText, /Địa chỉ: .* → Địa chỉ pháp lý MỚI/); assert.match(toastText, /Số điện thoại: .* → 0905123456/); assert.match(toastText, /Nhà máy: Nhà máy Đại Hiệp → Nhà máy mới/);
    // lần mở đầu của dữ liệu cũ: tên ghi trên chứng từ được đưa về tên công ty và NGƯỜI DÙNG ĐƯỢC BÁO
    let notices = []; for (let i = 0; i < 40; i += 1) { notices = await app.evaluate(() => globalThis.__msgs); if (notices.some((m) => /Thông tin công ty đã cập nhật theo giấy phép/.test(m.title || ''))) break; await new Promise((r) => setTimeout(r, 250)); }   // thông báo hiện sau khi cửa sổ mở ~2 giây
    const nt = notices.find((m) => /Thông tin công ty đã cập nhật theo giấy phép/.test(m.title || ''));
    assert.ok(nt, 'phải có thông báo cập nhật thông tin công ty: ' + JSON.stringify(notices.map((m) => m.title)) + ' | log: ' + (() => { try { return fs.readFileSync(path.join(lhome, 'userData', 'dgvc-main.log'), 'utf8').slice(0, 800); } catch (e) { return 'nolog'; } })()); assert.match(nt.detail, /Tên ghi trên chứng từ: Công ty TNHH SXTMDV Đại Hiệp → Công ty TNHH SX-TM-DV Đại Hiệp/);
    await lw.getByRole('heading', { name: 'Thông tin doanh nghiệp & Liên hệ' }).waitFor();
    const text = await lw.locator('.unit-kv-list').first().textContent();
    assert.match(text, /Địa chỉ pháp lý MỚI theo giấy phép/); assert.match(text, /0905123456/);
    await closeApp(app);
    const after = new AppContext({ configFile: cfg }); after.open(); const u = after.store.get('DON_VI', 'DH');
    assert.deepEqual([u.address, u.phone, u.factory_name], [changed.DiaChi, changed.SDT, changed.NhaMay]);
    // lần mở đầu: tên ghi trên chứng từ của dữ liệu cũ được đưa về tên công ty (1); cập nhật từ giấy phép mới: địa chỉ / SĐT / nhà máy (2)
    const syncs = after.store.all('AUDIT_LOG').filter((a) => a.action === 'LICENSE_COMPANY_SYNC'); assert.equal(syncs.length, 2);
    assert.match(JSON.stringify(syncs[syncs.length - 1]), /Địa chỉ pháp lý MỚI/); after.close();
    app = await launch(lhome, { DGVC_LICENSE_DIR: lenv.dir, DGVC_LICENSE_TEST_KEY: issuer.publicRaw }); assert.ok(await mainWindow(app), 'giấy phép mới đã lưu: mở lại vào thẳng app'); await closeApp(app);
    log('Sửa thông tin pháp lý: HAK4 → HAKA4 + .haksetup mới (khác công ty bị từ chối; đúng MST thì app lấy thông tin pháp lý mới)');
  }

  // 14. Dữ liệu chưa có mã số thuế: nhận MST theo giấy phép và BÁO người dùng (chỉ một lần)
  {
    const { AppContext } = require('../main/app/AppContext');
    const nhome = sandbox(); const ncfg = path.join(nhome, 'userData', 'dgvc-config.json');
    const nctx = new AppContext({ configFile: ncfg }); await nctx.init({ mode: 'NEW', dataFolder: path.join(nhome, 'data'), unitCode: 'DH', loginMode: 'SINGLE' });
    await nctx.store.transaction((tx) => { tx.update('DON_VI', 'DH', { tax_code: '' }); }, { user: 'k' }); nctx.close();
    const nenv = licensedEnv({ issuer, unit: 'DH' });
    const grab = async (a) => { await a.evaluate(({ dialog }) => { globalThis.__msgs = []; dialog.showMessageBox = async (...x) => { globalThis.__msgs.push(x[x.length - 1]); return { response: 0 }; }; }); await new Promise((r) => setTimeout(r, 5000)); return a.evaluate(() => globalThis.__msgs); };
    app = await launch(nhome, nenv.env); assert.ok(await mainWindow(app));
    const m1 = (await grab(app)).find((m) => /Thông tin công ty đã cập nhật theo giấy phép/.test(m.title || ''));
    assert.ok(m1, 'phải báo khi nhận mã số thuế từ giấy phép'); assert.match(m1.detail, /chưa có mã số thuế/); assert.match(m1.detail, /Mã số thuế: \(trống\) → 4000858740/);
    await closeApp(app);
    app = await launch(nhome, nenv.env); assert.ok(await mainWindow(app));
    assert.equal((await grab(app)).filter((m) => /Thông tin công ty đã cập nhật/.test(m.title || '')).length, 0, 'lần mở sau không báo lại'); await closeApp(app);
    log('dữ liệu chưa có MST: nhận MST theo giấy phép và báo người dùng một lần');
  }

  // 15. Ba công ty, mỗi công ty một tiến trình, tài khoản và kho dữ liệu.
  {
    const { AppContext } = require('../main/app/AppContext');
    const { parseCompany } = require('../main/licensing/company');
    const mhome = sandbox(); const mcfg = path.join(mhome, 'userData', 'dgvc-config.json');
    const units = ['DH', 'HAKQN', 'HAK'];
    const account = (unit) => ({ username: `qa.${unit.toLowerCase()}`, password: `FixturePassword-${unit}-2026` });
    let current;
    const mctx = new AppContext({ configFile: mcfg, licenseCompany: () => parseCompany(current) });
    for (const unit of units) {
      current = L.COMPANIES[unit];
      await mctx.init({ mode: 'NEW', dataFolder: path.join(mhome, unit), unitCode: unit, loginMode: 'ACCOUNT', account: account(unit) });
      mctx.detachData();
    }
    mctx.selectCompany('4000858740');
    const menv = licensedEnv({ issuer, unit: 'DH' });
    for (const unit of units.slice(1)) {
      licensedEnv({ issuer, unit, dir: path.join(menv.dir, 'licenses', L.COMPANIES[unit].MST.replace(/\D/g, '')) });
    }
    const picker = async () => {
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        const found = app.windows().find((window) => window.url().endsWith('company-picker/index.html'));
        if (found) return found;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      throw new Error('Không thấy màn chọn công ty');
    };
    const pids = new Set();
    let previousToken;
    for (const unit of [...units, units[0]]) {
      app = await launch(mhome, menv.env);
      const pid = app.process().pid;
      assert.ok(!pids.has(pid), 'mỗi lần mở có tiến trình riêng');
      pids.add(pid);
      const pk = await picker();
      assert.equal(await pk.evaluate(() => typeof window.dgvc), 'undefined');
      await pk.locator('.company').first().waitFor();
      assert.equal(await pk.locator('.company').count(), 3);
      const company = pk.locator('.company', { hasText: L.COMPANIES[unit].TenCty }).filter({ hasText: L.COMPANIES[unit].MST });
      // Bấm "Mở" làm cửa sổ chọn công ty tự đóng ngay: Playwright có thể báo "Target page ... closed" khi click vừa thực hiện xong (đua), đó là hành vi mong đợi.
      await company.getByRole('button', { name: 'Mở' }).click().catch((e) => { if (!/has been closed|closed/i.test(String(e && e.message))) throw e; });
      const mw = await mainWindow(app);
      assert.ok(mw);
      const api = (action, payload, token) => mw.evaluate((p) => window.dgvc.api(...p), [action, payload, token]);
      const st = await api('setup.status', {});
      assert.deepEqual([st.data.unitCode, st.data.dataFolder], [unit, path.join(mhome, unit)]);
      if (previousToken) assert.equal((await api('auth.me', {}, previousToken)).ok, false, 'token từ tiến trình trước hết hiệu lực');
      const session = await api('auth.login', account(unit));
      assert.equal(session.ok, true, JSON.stringify(session.error));
      assert.equal(session.data.user.username, account(unit).username);
      previousToken = session.data.token;
      await closeApp(app);
    }
    assert.equal(JSON.parse(fs.readFileSync(mcfg, 'utf8')).dataFolder, path.join(mhome, 'DH'));
    log('ba công ty: ĐH → HAKQN → HAK → ĐH, kho/tài khoản riêng, token tiến trình trước bị từ chối');
  }

  // 16. Giấy phép của công ty KHÁC dữ liệu đang có: hỏi, chọn "Tạo dữ liệu mới" → màn khởi tạo theo giấy phép, thư mục gợi ý không đè dữ liệu cũ
  {
    const { AppContext } = require('../main/app/AppContext');
    const xhome = sandbox(); const xcfg = path.join(xhome, 'userData', 'dgvc-config.json');
    const xctx = new AppContext({ configFile: xcfg, licenseCompany: () => require('../main/licensing/company').parseCompany(L.COMPANIES.DH), documentsDir: path.join(xhome, 'Documents') });
    await xctx.init({ mode: 'NEW', dataFolder: path.join(xhome, 'Documents', 'DGVC_DATA'), unitCode: 'DH', loginMode: 'SINGLE' }); xctx.close();
    const xenv = licensedEnv({ issuer, unit: 'HAKQN' });   // giấy phép đang lưu là của công ty khác dữ liệu
    app = await launch(xhome, xenv.env);
    await app.evaluate(({ dialog }) => { globalThis.__q = []; dialog.showMessageBoxSync = (...a) => { globalThis.__q.push(a[a.length - 1]); return 0; }; });   // chọn nút đầu: "Tạo dữ liệu mới cho công ty này"
    w = await activation(app);
    assert.match(await w.textContent('#reason'), /Mã số thuế không giống nhau/);
    const rq = await request(w); await w.fill('#response', L.responseCode(issuer, rq)); await w.click('#check'); await status(w, /Mã hợp lệ/);
    await pickFile(app, writeFile('x-qn.haksetup', L.setupFile(issuer, rq, { config: L.COMPANIES.HAKQN }))); await w.click('#import');
    if (process.platform === 'win32') {
      await status(w, /Đăng ký quản trị bản cài/);
      assert.equal(await mainWindow(app, 500), null);
      assert.equal(JSON.parse(fs.readFileSync(xcfg, 'utf8')).licenseBinding.mst, '4000858740');
      assert.equal((await app.evaluate(() => globalThis.__q)).length, 0);
      await closeApp(app);
      log('Khởi động với giấy phép khác MST trên Windows: từ chối thay hồ sơ khi chưa đăng ký SID');
    } else {
      const xm = await mainWindow(app); assert.ok(xm, 'sau khi chọn tạo mới: mở màn khởi tạo');
      const q = await app.evaluate(() => globalThis.__q); assert.equal(q.length, 1); assert.match(q[0].message, /Quảng Nam.*4000956057/s); assert.deepEqual(q[0].buttons, ['Tạo dữ liệu mới cho công ty này', 'Hủy']);
      const xs = (await xm.evaluate(() => window.dgvc.api('setup.status', {}, ''))).data;
      assert.equal(xs.initialized, false); assert.equal(xs.licenseCompany.taxCode, '4000956057');
      assert.equal(xs.defaultDataFolder, path.join(xhome, 'Documents', 'DGVC_DATA_4000956057'), 'thư mục gợi ý riêng, không đè dữ liệu công ty cũ');
      await xm.getByRole('heading', { name: /Bước 1/ }).waitFor(); assert.match(await xm.locator('.box').first().textContent(), /Quảng Nam.*4000956057.*Chọn thư mục lưu/s);
      await closeApp(app);
      const xc = JSON.parse(fs.readFileSync(xcfg, 'utf8')); assert.ok(!xc.dataFolder); assert.equal(Object.keys(xc.companies).join(), '4000858740');
      log('giấy phép khác công ty: hỏi → tạo dữ liệu mới theo giấy phép, thư mục gợi ý riêng, dữ liệu cũ còn nguyên trong sổ công ty');
    }
  }

  // 8. Chế độ Setup: --enroll-install luôn tạo yêu cầu mới (kể cả khi máy đã có giấy phép) và trả mã thoát đúng
  const lic2 = licensedEnv({ issuer });
  app = await launch(sandbox(), lic2.env, ['--enroll-install']); let done = exitCode(app);
  w = await activation(app); const r1 = await request(w);
  await w.fill('#response', L.responseCode(issuer, r1)); await w.click('#check'); await status(w, /Mã hợp lệ/);
  await pickFile(app, writeFile('inst.haksetup', L.setupFile(issuer, r1))); await w.click('#import');
  assert.equal(await done, 0, 'Setup nhận mã thoát 0 khi kích hoạt xong');
  assert.equal(await mainWindow(app, 300), null, 'chế độ Setup không mở cửa sổ làm việc');
  app = await launch(sandbox(), lic2.env, ['--enroll-install']); done = exitCode(app);
  w = await activation(app); await w.click('#close', { noWaitAfter: true, timeout: 5000 }).catch(() => {});   // cửa sổ tự đóng khi bấm: không đợi sau-khi-bấm (tránh chập chờn trên CI)
  assert.equal(await done, 1, 'Setup nhận mã thoát ≠ 0 khi không kích hoạt');
  log('chế độ Setup (--enroll-install): mã thoát 0 khi duyệt xong, 1 khi hủy; luôn yêu cầu mới');

  // 7. Đang chạy mà hết hạn → lệnh API bị chặn
  const short = licensedEnv({ issuer, expiresInSec: 120 });
  app = await launch(sandbox(), short.env); const live = await mainWindow(app); assert.ok(live);
  await app.evaluate(({ dialog, app: a }) => { dialog.showErrorBox = () => {}; globalThis.__quit = a.quit; a.quit = () => {}; });   // hộp thoại lỗi / thoát app không được chặn test
  const okNow = await live.evaluate(() => window.dgvc.api('system.health', {}, ''));
  assert.notEqual(okNow.error && okNow.error.code, 'LICENSE_REQUIRED');
  await app.evaluate(() => {
    globalThis.__originalDateNow = Date.now;
    Date.now = () => globalThis.__originalDateNow() + 180000;
  });
  const denied = await live.evaluate(() => window.dgvc.api('system.health', {}, ''));
  assert.equal(denied.ok, false); assert.equal(denied.error.code, 'LICENSE_REQUIRED');
  await app.evaluate(({ app: a }) => { Date.now = globalThis.__originalDateNow; a.quit = globalThis.__quit; });   // trả lại quit thật trước khi đóng
  await closeApp(app); log('hết hạn giữa phiên → API bị chặn');

  // HAKR1 in the actual login renderer, isolated QA policy loaded only for this launch.
  if (!PACKAGED) {
    const { generateKeyPairSync } = require('node:crypto');
    const { AppContext } = require('../main/app/AppContext');
    const { issueGrant } = await import('./fixtures/hak-recovery/hakr1-prototype.mjs');
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const home = sandbox();
    const cfg = new AppContext({ configFile: path.join(home, 'userData', 'dgvc-config.json') });
    const account = { username: 'o04.admin', password: 'Cu123456' };
    await cfg.init({ unitCode: 'DH', dataFolder: path.join(home, 'data'), loginMode: 'ACCOUNT', account });
    cfg.close();
    const policy = path.join(appDir, 'main/licensing/recovery-qa-policy.json');
    fs.writeFileSync(policy, JSON.stringify({ qa: true, product: L.PRODUCT, publicKey: publicKey.export({ format: 'jwk' }).x }), { flag: 'wx' });
    let qaApp;
    try {
      qaApp = await launch(home, licensedEnv({ issuer }).env, ['--password-store=basic']);
      await qaApp.evaluate(({ safeStorage }) => { if (process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true); });
      const qaWin = await mainWindow(qaApp);
      const uname = qaWin.getByRole('textbox', { name: 'Tên đăng nhập' });
      await uname.fill(account.username);
      await qaWin.getByRole('button', { name: 'Quên mật khẩu quản trị' }).click();
      const modal = qaWin.getByRole('dialog', { name: 'Khôi phục quản trị O04 · QA' });
      const request = await modal.getByRole('textbox', { name: 'Mã yêu cầu HAKR1' }).inputValue({ timeout: 10000 });
      const response = issueGrant({ privateKey, now: Math.floor(Date.now() / 1000), ledger: new Map(), approvedProducts: [L.PRODUCT],
        capabilities: { [L.PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, reason: 'QA DGVC', channel: 'test' } }, request);
      await modal.getByRole('textbox', { name: 'Mã phản hồi HAKRA1' }).fill(response);
      await modal.getByLabel('Mật khẩu mới', { exact: true }).fill('Moi123456');
      await modal.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('Moi123456');
      await modal.getByRole('button', { name: 'Đặt mật khẩu mới' }).click();
      await modal.getByRole('button', { name: 'Đặt mật khẩu mới' }).waitFor({ state: 'hidden' });
      const replay = await qaWin.evaluate(({ username, response }) => window.dgvc.recoveryQa.reset({ username, response, password: 'Replay123', confirmPassword: 'Replay123' }), { username: account.username, response });
      assert.equal(replay.ok, false);
      const password = qaWin.getByLabel('Mật khẩu', { exact: true });
      await password.fill('Moi123456');
      await qaWin.getByRole('button', { name: 'Vào phần mềm', exact: true }).click();
      await qaWin.getByRole('button', { name: 'Quên mật khẩu quản trị' }).waitFor({ state: 'hidden' });
      log('O04 QA: login renderer → issuer tham chiếu Ed25519 → đổi mật khẩu → chặn replay → đăng nhập lại');
      await closeApp(qaApp);
      const expiredFixture = licensedEnv({ issuer, expiresInSec: 60, clock: () => Date.now() - 180000 });
      const storedLicense = path.join(expiredFixture.dir, 'license.haklic');
      const expiredBytes = fs.readFileSync(storedLicense);
      qaApp = await launch(home, expiredFixture.env, ['--password-store=basic']);
      const blocked = await activation(qaApp);
      await qaApp.evaluate(({ safeStorage }) => { if (process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true); });
      await blocked.reload();
      await blocked.locator('#recovery summary').click();
      await blocked.locator('#recovery-user').fill(account.username);
      await blocked.locator('#recovery-begin').click();
      await blocked.waitForFunction(() => document.querySelector('#recovery-request').value.startsWith('HAKR1.'));
      const expiredRequest = await blocked.locator('#recovery-request').inputValue();
      const expiredGrant = issueGrant({ privateKey, now: Math.floor(Date.now() / 1000), ledger: new Map(), approvedProducts: [L.PRODUCT],
        capabilities: { [L.PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, reason: 'QA hết hạn DGVC', channel: 'test' } }, expiredRequest);
      await blocked.locator('#recovery-response').fill(expiredGrant);
      await blocked.locator('#recovery-password').fill('SauHetHan456');
      await blocked.locator('#recovery-confirm').fill('SauHetHan456');
      await blocked.locator('#recovery-reset').click();
      await blocked.waitForFunction(() => /Cần giấy phép hợp lệ/.test(document.querySelector('#recovery-status').textContent));
      assert.deepEqual(licBody(fs.readFileSync(storedLicense)), licBody(expiredBytes));
      assert.equal(await blocked.evaluate(() => typeof window.dgvc), 'undefined');
      assert.equal(await mainWindow(qaApp, 500), null);
      const renewal = await blocked.inputValue('#request');
      await blocked.fill('#response', L.responseCode(issuer, renewal));
      await blocked.click('#check');
      await pickFile(qaApp, writeFile('o04-renew.haksetup', L.setupFile(issuer, renewal)));
      await blocked.click('#import');
      const renewed = await mainWindow(qaApp);
      assert.ok(renewed, 'chỉ mở app sau khi nạp giấy phép còn hạn');
      await renewed.getByRole('textbox', { name: 'Tên đăng nhập' }).fill(account.username);
      await renewed.getByLabel('Mật khẩu', { exact: true }).fill('SauHetHan456');
      await renewed.getByRole('button', { name: 'Vào phần mềm', exact: true }).click();
      await renewed.getByRole('button', { name: 'Quên mật khẩu quản trị' }).waitFor({ state: 'hidden' });
      log('O04 QA giấy phép hết hạn: đổi mật khẩu tại màn kích hoạt, chỉ đăng nhập được sau gia hạn');
    } finally {
      try { if (qaApp) await closeApp(qaApp); } finally { fs.unlinkSync(policy); }
    }
  }

  // 14. KCS-F1/TC-71: mất clock.hakclk trên máy đã kích hoạt → app KHÔNG tự mở; màn kích hoạt báo đúng lý do;
  //     giấy phép HAKA4 MỚI hợp lệ khôi phục được; giấy phép cũ/đã dùng bị từ chối; dữ liệu giữ nguyên.
  {
    const { AppContext } = require('../main/app/AppContext');
    const chome = sandbox(); const ccfg = path.join(chome, 'userData', 'dgvc-config.json'); const COWNER = { username: 'chu.may', password: 'ChuMay2026' };
    const cseed = new AppContext({ configFile: ccfg }); await cseed.init({ mode: 'NEW', dataFolder: path.join(chome, 'data'), unitCode: 'DH', loginMode: 'ACCOUNT', account: COWNER }); cseed.close();
    const cenv = licensedEnv({ issuer, unit: 'DH' });
    app = await launch(chome, cenv.env); let cw = await mainWindow(app); assert.ok(cw, 'máy đã kích hoạt mở thẳng app'); await closeApp(app);   // neo mốc lần đầu
    const clockFile = path.join(cenv.dir, 'clock.hakclk'); assert.ok(fs.existsSync(clockFile), 'đã có clock.hakclk');
    const oldLicense = fs.readFileSync(path.join(cenv.dir, 'license.haklic'));
    fs.rmSync(clockFile);
    app = await launch(chome, cenv.env); w = await activation(app);
    assert.equal(await mainWindow(app, 800), null, 'thiếu mốc thời gian → KHÔNG mở cửa sổ làm việc');
    assert.match(await w.textContent('#reason'), /Mốc thời gian giấy phép đã bị xóa.*kích hoạt lại bằng giấy phép HAK mới/s);
    assert.ok(!fs.existsSync(clockFile), 'không tự tạo lại mốc');
    const creq = await request(w);
    await w.fill('#response', L.responseCode(issuer, creq)); await w.click('#check'); await status(w, /Mã hợp lệ/);
    // giấy phép CŨ (phiên cũ) phát lại → bị từ chối, không đổi gì
    const oldRec = JSON.parse(oldLicense.toString('utf8'));
    await pickFile(app, writeFile('c-old.haksetup', Buffer.from(oldRec.authorization, 'base64'))); await w.click('#import'); await status(w, /mã yêu cầu khác|không hợp lệ|chữ ký/);
    assert.ok(!fs.existsSync(clockFile)); assert.equal(await mainWindow(app, 500), null);
    // giấy phép MỚI hợp lệ cho đúng phiên → mở app, tạo lại mốc, ghi audit; dữ liệu/tài khoản còn nguyên
    await pickFile(app, writeFile('c-new.haksetup', L.setupFile(issuer, creq, { config: L.COMPANIES.DH }))); await w.click('#import');
    cw = await mainWindow(app); assert.ok(cw, 'giấy phép mới hợp lệ → mở app');
    assert.ok(fs.existsSync(clockFile), 'mốc được tạo lại'); assert.ok(fs.existsSync(path.join(cenv.dir, 'clock-recovery.log')), 'có nhật ký khôi phục');
    await closeApp(app);
    const cafter = new AppContext({ configFile: ccfg }); cafter.open();
    assert.deepEqual(cafter.store.all('USERS').map((u) => [u.username, u.role]), [[COWNER.username, 'ADMIN']]); cafter.close();
    log('mất clock.hakclk → không tự mở; giấy phép cũ bị từ chối; HAKA4 mới hợp lệ khôi phục mốc, dữ liệu + tài khoản giữ nguyên');
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('LICENSING ELECTRON OK');
})().catch((e) => { console.error('LICENSING ELECTRON FAIL', e); process.exit(1); });
