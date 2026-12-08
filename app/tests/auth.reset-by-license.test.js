'use strict';
/** Quên mật khẩu quản trị → khôi phục bằng giấy phép HAK: service + router + tiến trình main (ticket một lần). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppContext } = require('../main/app/AppContext');
const { Router } = require('../main/api/router');
const { storageKinds } = require('../main/repo/createStore');
const { createRecovery } = require('../main/electron/recovery');
const { fingerprint } = require('../main/licensing/machineId');
const L = require('./licensing-lib');

const owner = { username: 'chu.may', password: 'ChuMay2026' };
const NEW_PW = 'MatKhauMoi2026';
const data = async (r, a, p, t) => { const x = await r.handle(a, p, t); assert.equal(x.ok, true, JSON.stringify(x.error)); return x.data; };

function setup(t, kind, loginMode = 'ACCOUNT') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reset-lic-'));
  const ctx = new AppContext({ configFile: path.join(home, 'config.json'), defaultStorage: kind });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  let ticket = 'TICKET-HOP-LE'; const used = [];
  const host = { async withRecoveryTicket(v, run) {
    if (v !== ticket) { const e = new Error('Chưa xác minh giấy phép HAK'); e.code = 'FORBIDDEN'; throw e; }
    return run({}, () => { used.push(v); ticket = null; });
  } };
  const r = new Router(ctx, { host });
  return { ctx, r, home, used, init: () => data(r, 'setup.init', { unitCode: 'DH', dataFolder: path.join(home, 'data'), loginMode, ...(loginMode === 'ACCOUNT' ? { account: owner } : {}) }) };
}

for (const kind of storageKinds()) {
  test(`ACCOUNT: đặt lại mật khẩu bằng giấy phép — giữ tài khoản/dữ liệu, ghi AUTH_RESET_BY_LICENSE (${kind})`, async (t) => {
    const { ctx, r, used, init } = setup(t, kind); await init();
    const old = await data(r, 'auth.login', owner);
    for (let i = 0; i < 3; i += 1) await r.handle('auth.login', { ...owner, password: 'SaiMatKhau1' });   // có sai mật khẩu trước đó
    const usersBefore = ctx.store.all('USERS').map((u) => ({ username: u.username, role: u.role, unit: u.unit_code, active: u.is_active }));
    const tablesBefore = Object.fromEntries(Object.entries(ctx.store.snapshot().tables).filter(([n]) => !['USERS', 'AUDIT_LOG'].includes(n)).map(([n, rows]) => [n, rows.length]));

    assert.equal((await r.handle('auth.resetByLicense', { ticket: 'SAI', newPassword: NEW_PW })).error.code, 'FORBIDDEN');
    assert.equal((await r.handle('auth.resetByLicense', { ticket: 'TICKET-HOP-LE', newPassword: 'yeu' })).error.code, 'VALIDATION_FAILED');
    assert.deepEqual(used, [], 'mật khẩu yếu không được làm mất ticket');
    assert.equal((await r.handle('auth.me', {}, old.token)).ok, true, 'thất bại trước commit không làm mất phiên đang hoạt động');
    assert.equal((await r.handle('auth.resetByLicense', { ticket: 'TICKET-HOP-LE', username: 'nguoi.khac', newPassword: NEW_PW })).error.code, 'FORBIDDEN');

    const s = await data(r, 'auth.resetByLicense', { ticket: 'TICKET-HOP-LE', newPassword: NEW_PW });
    assert.equal(s.user.username, owner.username); assert.deepEqual(used, ['TICKET-HOP-LE']);
    assert.equal((await r.handle('auth.me', {}, old.token)).error.code, 'SESSION_EXPIRED', 'phiên cũ bị hủy');
    assert.equal((await data(r, 'auth.me', {}, s.token)).user.username, owner.username);
    assert.equal((await r.handle('auth.login', owner)).error.code, 'AUTH_FAILED', 'mật khẩu cũ không còn dùng được');
    assert.ok((await data(r, 'auth.login', { username: owner.username, password: NEW_PW })).token);
    assert.equal((await r.handle('auth.resetByLicense', { ticket: 'TICKET-HOP-LE', newPassword: 'KhacNua2026' })).error.code, 'FORBIDDEN', 'ticket chỉ dùng một lần');

    assert.deepEqual(ctx.store.all('USERS').map((u) => ({ username: u.username, role: u.role, unit: u.unit_code, active: u.is_active })), usersBefore, 'tài khoản giữ nguyên');
    const u = ctx.store.get('USERS', owner.username); assert.equal(u.failed_attempts, 0); assert.equal(u.locked_until, '');
    for (const [n, c] of Object.entries(tablesBefore)) assert.equal(ctx.store.snapshot().tables[n].length, c, `dữ liệu ${n} giữ nguyên`);
    const log = ctx.store.all('AUDIT_LOG').filter((a) => a.action === 'AUTH_RESET_BY_LICENSE');
    assert.equal(log.length, 1); assert.equal(log[0].entity_id, owner.username);
    assert.ok(!JSON.stringify(ctx.store.all('AUDIT_LOG')).includes(NEW_PW) && !JSON.stringify(ctx.store.all('USERS')).includes(NEW_PW));
  });

  test(`SINGLE không có mật khẩu → từ chối; host không hỗ trợ → từ chối (${kind})`, async (t) => {
    const s = setup(t, kind, 'SINGLE'); await s.init();
    assert.equal((await s.r.handle('auth.resetByLicense', { ticket: 'TICKET-HOP-LE', newPassword: NEW_PW })).error.code, 'FORBIDDEN');
    const bare = new Router(s.ctx);
    assert.equal((await bare.handle('auth.resetByLicense', { ticket: 'x', newPassword: NEW_PW })).error.code, 'FORBIDDEN');
  });
}

test('main: chuỗi HAK4 → HAKA4 → .haksetup → ticket một lần; không ghi đè giấy phép đang dùng', async () => {
  const issuer = L.makeIssuer(); const MACHINE = fingerprint('11111111-2222-3333-4444-555555555555', 'S'); let clock = Date.now();
  const handlers = new Map(); const ipcMain = { handle: (c, f) => handlers.set(c, f) };
  const webContents = { mainFrame: {} }; const win = { isDestroyed: () => false, webContents };
  let nextFile = ''; const dialog = { showOpenDialog: async () => ({ canceled: false, filePaths: [nextFile] }) };
  const copied = []; const clipboard = { writeText: (v) => copied.push(v) };
  const rec = createRecovery({ ipcMain, dialog, clipboard, getWindow: () => win, issuerKey: issuer.publicRaw, machine: () => MACHINE, now: () => clock });
  const call = (ch, ...a) => handlers.get(ch)({ sender: webContents, senderFrame: webContents.mainFrame }, ...a);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-rec-')); const put = (bytes) => { nextFile = path.join(dir, `${Math.random()}.haksetup`); fs.writeFileSync(nextFile, bytes); };
  const denied = (value) => assert.rejects(rec.withTicket(value, () => assert.fail('ticket bị từ chối')), { code: 'FORBIDDEN' });

  assert.equal((await handlers.get('recovery:begin')({ sender: {} })).ok, false, 'chỉ cửa sổ làm việc được gọi');
  const a = await call('recovery:begin'); assert.ok(a.ok && a.request.startsWith('HAK4.') && a.machine === MACHINE);
  assert.equal((await call('recovery:copy')).ok, true); assert.equal(copied[0], a.request);
  assert.equal((await call('recovery:verifyFile')).ok, false, 'chưa kiểm HAKA4 thì chưa nạp file');
  assert.equal((await call('recovery:confirm', 'HAKA4.' + 'A'.repeat(86))).ok, false);
  assert.equal((await call('recovery:confirm', L.responseCode(L.makeIssuer(), a.request))).ok, false, 'người cấp lạ');

  // yêu cầu mới thay yêu cầu cũ: phản hồi của yêu cầu cũ không còn dùng được
  const b = await call('recovery:begin'); assert.notEqual(a.request, b.request);
  assert.equal((await call('recovery:confirm', L.responseCode(issuer, a.request))).ok, false);
  assert.equal((await call('recovery:confirm', L.responseCode(issuer, b.request))).ok, true);
  const now = Math.floor(clock / 1000);
  for (const bad of [L.setupFile(issuer, a.request), L.setupFile(issuer, b.request, { issuedAt: now - 7200, expiresAt: now - 3600 }), L.setupFile(L.makeIssuer(), b.request)]) {
    put(bad); assert.equal((await call('recovery:verifyFile')).ok, false);
  }
  await denied('bat-ky');
  put(L.setupFile(issuer, b.request));
  const ok = await call('recovery:verifyFile'); assert.ok(ok.ok && ok.ticket);
  await denied(ok.ticket + 'x');
  await denied('ế'.repeat(ok.ticket.length));
  await assert.rejects(rec.withTicket(ok.ticket, () => { throw new Error('Mật khẩu yếu'); }), /Mật khẩu yếu/);
  let finish;
  const commit = rec.withTicket(ok.ticket, (_, onCommit) => new Promise((resolve) => {
    finish = (result) => { onCommit(); resolve(result); };
  }));
  await denied(ok.ticket);
  assert.equal((await call('recovery:begin')).ok, false, 'không thay ticket trong lúc đang commit');
  clock += 11 * 60 * 1000;
  finish('đã đặt lại mật khẩu');
  assert.equal(await commit, 'đã đặt lại mật khẩu', 'đã commit thì không báo lỗi do ticket hết hạn trong lúc ghi');
  await denied(ok.ticket);
  assert.equal((await call('recovery:verifyFile')).ok, false, 'phiên chờ đã hết — phải tạo yêu cầu mới');

  // ticket hết hạn sau 10 phút; tạo yêu cầu mới hủy ticket cũ; máy khác bị từ chối
  const c = await call('recovery:begin'); await call('recovery:confirm', L.responseCode(issuer, c.request)); put(L.setupFile(issuer, c.request));
  const t2 = await call('recovery:verifyFile'); assert.ok(t2.ok);
  clock += 11 * 60 * 1000; await denied(t2.ticket);
  const d = await call('recovery:begin'); await call('recovery:confirm', L.responseCode(issuer, d.request)); put(L.setupFile(issuer, d.request));
  const t3 = await call('recovery:verifyFile'); await call('recovery:begin'); await denied(t3.ticket);
});
