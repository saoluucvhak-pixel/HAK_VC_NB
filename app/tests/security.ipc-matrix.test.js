'use strict';
/**
 * G1 — Ma trận phân quyền IPC / Router, Install Admin Step-up & Chống giả mạo (TC-09, TC-39, TC-44, TC-61, TC-67):
 *  - Quét TOÀN BỘ ROUTES trong Router.handle với PUBLIC, token rỗng, token hết hạn/đã thu hồi, token sai công ty, XEM, KE_TOAN, ADMIN.
 *  - Xác minh payload giả mạo user/role/fault bị chặn (data.restore bỏ qua `fault`, s.user ghi đè payload).
 *  - Kiểm tra licenseUpdate:* bắt buộc token ADMIN + fromMainFrame + requireInstallAdmin.
 *  - Kiểm tra InstallAdmin step-up cho nhóm thao tác nhạy cảm, lỗi/hết hạn/hủy/hỏng install-admin.bin, và biên dịch InstallAuth.cs CheckLogon trên Windows.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { AppContext } = require('../main/app/AppContext');
const { Router, ROUTES, PUBLIC } = require('../main/api/router');
const { InstallAdmin } = require('../main/electron/installAdmin');
const { createLicenseUpdate } = require('../main/electron/licenseUpdate');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { parseCompany } = require('../main/licensing/company');
const { currentMachine } = require('../main/licensing/machineId');
const L = require('./licensing-lib');

const fakeProtector = () => ({
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(`ENC:${s}`, 'utf8'),
  decryptString: (b) => {
    const s = Buffer.from(b).toString('utf8');
    if (!s.startsWith('ENC:')) throw new Error('bad cipher');
    return s.slice(4);
  },
});

async function seedRouterCtx(home) {
  const ctx = new AppContext({ configFile: path.join(home, 'cfg.json'), licenseCompany: () => parseCompany(L.COMPANIES.DH) });
  await ctx.init({ mode: 'NEW', dataFolder: path.join(home, 'DATA'), unitCode: 'DH' });
  const adm = ctx.store.find('USERS', (u) => u.role === 'ADMIN' && u.is_active)[0].username;
  await ctx.svc.auth.setFirstPassword({ username: adm, newPassword: 'AdmPass2026!' });
  const kt = await ctx.svc.auth.saveUser({ create: true, record: { username: 'kt.sec', fullName: 'KT', role: 'KE_TOAN', unitCode: 'DH', canUnlock: false }, user: { username: adm, role: 'ADMIN' } });
  await ctx.svc.auth.setFirstPassword({ username: 'kt.sec', newPassword: 'KtPass2026!', setupCode: kt.setupCode });
  const xem = await ctx.svc.auth.saveUser({ create: true, record: { username: 'xem.sec', fullName: 'XEM', role: 'XEM', unitCode: 'DH', canUnlock: false }, user: { username: adm, role: 'ADMIN' } });
  await ctx.svc.auth.setFirstPassword({ username: 'xem.sec', newPassword: 'XemPass2026!', setupCode: xem.setupCode });
  const r = new Router(ctx);
  const tAdm = (await r.handle('auth.login', { username: adm, password: 'AdmPass2026!' }, '')).data.token;
  const tKt = (await r.handle('auth.login', { username: 'kt.sec', password: 'KtPass2026!' }, '')).data.token;
  const tXem = (await r.handle('auth.login', { username: 'xem.sec', password: 'XemPass2026!' }, '')).data.token;
  return { ctx, r, adm, tAdm, tKt, tXem };
}

test('TC-09 & G1: Quét toàn bộ ROUTES trong Router.handle theo XEM / KE_TOAN / token rỗng / phiên thu hồi', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-sec-matrix-'));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true }); } catch {} });
  const { ctx, r, tAdm, tKt, tXem } = await seedRouterCtx(home);
  t.after(() => ctx.close());

  const actions = Object.keys(ROUTES);
  assert.ok(actions.length >= 90, `phải quét đủ bảng ROUTES (thực tế ${actions.length})`);

  for (const action of actions) {
    const roles = r.rolesOf(action);
    assert.ok(Array.isArray(roles) && roles.length > 0, `action ${action} phải có roles rõ ràng`);
    if (roles.includes(PUBLIC)) continue;

    // 1. Không token → bị chặn trước khi thực thi (hoặc VALIDATION_FAILED nếu thiếu rowVersion bắt buộc)
    const noTok = await r.handle(action, {}, '');
    assert.equal(noTok.ok, false, `${action} không có token phải bị chặn`);
    assert.ok(['SESSION_EXPIRED', 'VALIDATION_FAILED'].includes(noTok.error.code), `${action}: ${noTok.error.code}`);

    // 2. XEM gọi action không dành cho XEM → FORBIDDEN (khi đủ rowVersion nếu bắt buộc)
    if (!roles.includes('XEM')) {
      const res = await r.handle(action, { rowVersion: 1 }, tXem);
      assert.equal(res.ok, false);
      assert.equal(res.error.code, 'FORBIDDEN', `${action} cho XEM phải trả FORBIDDEN, thực tế: ${res.error.code}`);
    }

    // 3. KE_TOAN gọi action chỉ dành cho ADMIN → FORBIDDEN
    if (!roles.includes('KE_TOAN')) {
      const res = await r.handle(action, { rowVersion: 1 }, tKt);
      assert.equal(res.ok, false);
      assert.equal(res.error.code, 'FORBIDDEN', `${action} cho KE_TOAN phải trả FORBIDDEN, thực tế: ${res.error.code}`);
    }
  }

  // Thu hồi phiên qua logout → token cũ mất hiệu lực ngay
  await r.handle('auth.logout', {}, tAdm);
  const afterLogout = await r.handle('periods.list', {}, tAdm);
  assert.equal(afterLogout.ok, false);
  assert.equal(afterLogout.error.code, 'SESSION_EXPIRED');

  // Tạo Router khác (công ty/tiến trình khác) → token của ctx cũ bị từ chối
  const otherHome = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-sec-other-'));
  t.after(() => { try { fs.rmSync(otherHome, { recursive: true, force: true }); } catch {} });
  const ctx2 = new AppContext({ configFile: path.join(otherHome, 'cfg.json'), licenseCompany: () => parseCompany(L.COMPANIES.HAKQN) });
  await ctx2.init({ mode: 'NEW', dataFolder: path.join(otherHome, 'DATA2'), unitCode: 'HAKQN' });
  t.after(() => ctx2.close());
  const r2 = new Router(ctx2);
  const staleRes = await r2.handle('periods.list', {}, tKt);
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.error.code, 'SESSION_EXPIRED');
});

test('G1: Chống giả mạo payload.fault trên data.restore và user/role từ renderer', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-sec-spoof-'));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true }); } catch {} });
  const { ctx, r, adm, tAdm, tKt } = await seedRouterCtx(home);
  t.after(() => ctx.close());

  const bk = await r.handle('data.backupNow', { note: 'clean', user: { username: 'hacker', role: 'SUPER' } }, tAdm);
  assert.equal(bk.ok, true);
  const lastAudit = ctx.store.all('AUDIT_LOG').slice(-1)[0];
  assert.equal(lastAudit.username, adm, 'audit phải ghi theo s.user đã xác thực, không nhận payload.user giả');

  // Truyền fault qua Router payload → bị bỏ qua hoàn toàn (không ném TypeError: fault is not a function → restore vẫn thành công)
  const rst = await r.handle('data.restore', { file: bk.data.file, reason: 'kiem thu loc truong', fault: 'bad_injected_hook' }, tAdm);
  assert.equal(rst.ok, true, JSON.stringify(rst.error));

  // KE_TOAN giả role ADMIN trong payload vẫn bị chặn FORBIDDEN
  const spoofKt = await r.handle('data.restore', { file: bk.data.file, reason: 'x', user: { username: adm, role: 'ADMIN' } }, tKt);
  assert.equal(spoofKt.ok, false);
  assert.equal(spoofKt.error.code, 'FORBIDDEN');
});

test('G1 & TC-09: licenseUpdate:* bắt buộc ADMIN token, đúng mainFrame và Install Admin step-up', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-sec-licupd-'));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true }); } catch {} });
  const { ctx, r, tAdm, tKt, tXem } = await seedRouterCtx(home);
  t.after(() => ctx.close());

  const issuer = L.makeIssuer();
  const manager = new LicenseManager({
    parseConfig: parseCompany,
    issuerKey: issuer.publicRaw,
    store: new LicenseStore(path.join(home, 'lic'), { protect: (b) => b, unprotect: (b) => b }),
    machine: currentMachine,
  });
  const req0 = manager.begin().request;
  manager.confirmResponse(L.responseCode(issuer, req0));
  const nowSec = Math.floor(Date.now() / 1000);
  manager.importFile(L.setupFile(issuer, req0, { config: L.COMPANIES.DH, issuedAt: nowSec - 60, expiresAt: nowSec + 3600 }));

  const handlers = {};
  const fakeWin = {
    isDestroyed: () => false,
    webContents: { id: 101, mainFrame: { routingId: 1, url: 'file:///app/renderer/index.html' } },
  };
  let allowSid = false;
  const ia = new InstallAdmin({
    file: path.join(home, 'install-admin.bin'),
    protector: fakeProtector(),
    verifySid: async () => (allowSid ? 'S-1-5-21-1001-2002-3003-1001' : null),
  });
  allowSid = true;
  await ia.enroll(() => {});
  allowSid = false;

  createLicenseUpdate({
    ipcMain: { handle: (ch, fn) => { handlers[ch] = fn; } },
    dialog: { showOpenDialog: async () => ({ canceled: true }) },
    clipboard: { writeText: () => {} },
    getWindow: () => fakeWin,
    manager,
    checkCompany: (c) => ctx.companyMismatch(c),
    assertAdmin: (token) => {
      const s = ctx.svc.auth.check(token);
      if (s.user.role !== 'ADMIN') throw Object.assign(new Error('Cần ADMIN'), { code: 'FORBIDDEN' });
      return s;
    },
    requireInstallAdmin: (purpose) => ia.stepUp(purpose, () => {}),
    afterImport: async () => ({ synced: false }),
  });

  const mainEvent = { sender: fakeWin.webContents, senderFrame: fakeWin.webContents.mainFrame };
  const subFrameEvent = { sender: fakeWin.webContents, senderFrame: { routingId: 99, url: 'about:blank' } };

  // 1. Subframe / sai cửa sổ → từ chối
  assert.equal((await handlers['licenseUpdate:begin'](subFrameEvent, tAdm)).ok, false);
  // 2. Chưa đăng nhập / XEM / KE_TOAN → từ chối
  assert.equal((await handlers['licenseUpdate:begin'](mainEvent, '')).ok, false);
  assert.equal((await handlers['licenseUpdate:begin'](mainEvent, tXem)).ok, false);
  assert.equal((await handlers['licenseUpdate:begin'](mainEvent, tKt)).ok, false);
  // 3. ADMIN hợp lệ bắt đầu được
  const begun = await handlers['licenseUpdate:begin'](mainEvent, tAdm);
  assert.equal(begun.ok, true);
  // 4. importFile khi hủy/sai SID → bị Install Admin chặn trước khi mở dialog
  const deniedImport = await handlers['licenseUpdate:importFile'](mainEvent, tAdm);
  assert.equal(deniedImport.ok, false);
  assert.match(deniedImport.message, /Windows|quản trị/);

  // 5. Router nhạy cảm cũng yêu cầu Install Admin khi đã đăng ký (đủ ma trận mục đích)
  const gatedRouter = new Router(ctx, { host: { requireInstallAdmin: (p) => ia.stepUp(p, () => {}) } });
  for (const [act, pay] of [
    ['data.changeFolder', { newFolder: path.join(home, 'NEW_DIR') }],
    ['periods.lock', { periodId: 'P1', rowVersion: 1 }],
    ['periods.unlock', { periodId: 'P1', rowVersion: 1 }],
    ['archive.archive', { year: 2025 }],
    ['storage.migrate', { dryRun: true }],
    ['auth.setLoginMode', { mode: 'SINGLE', confirmPassword: '123' }],
  ]) {
    const res = await gatedRouter.handle(act, pay, tAdm);
    assert.equal(res.ok, false, `${act} phải bị Install Admin chặn`);
    assert.equal(res.error.code, 'FORBIDDEN');
  }

  // 6. Hỏng file install-admin.bin → fail closed INTEGRITY_ERROR
  fs.writeFileSync(path.join(home, 'install-admin.bin'), Buffer.from('corrupt-bytes'));
  assert.throws(() => ia.status(), { code: 'INTEGRITY_ERROR' });
});

test('G1 Windows native: InstallAuth.cs chuẩn cấu trúc & CheckLogon từ chối mật khẩu trống trên Windows', () => {
  const src = path.join(__dirname, '..', 'main', 'native', 'InstallAuth.cs');
  const code = fs.readFileSync(src, 'utf8');
  assert.match(code, /public static bool CheckLogon/);
  if (process.platform === 'win32') {
    const ps = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const out = execFileSync(ps, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      "$ErrorActionPreference='Stop'; Add-Type -Path $env:SRC; if ([InstallAuth]::CheckLogon('', '', '')) { exit 1 }; if ([InstallAuth]::CheckLogon('user', '.', '')) { exit 2 }; Write-Output 'INSTALL_AUTH_OK'",
    ], { encoding: 'utf8', env: { ...process.env, SRC: src } });
    assert.match(out, /INSTALL_AUTH_OK/);
  }
});
