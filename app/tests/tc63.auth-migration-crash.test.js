'use strict';
/**
 * TC-63: Crash trong migration account / đặt mật khẩu lần đầu và độ bền lockout.
 *  - Crash giữa commit DB `_setPassword` và ghi `machine-state.json` → lần mở sau tự khóa `firstAdminInstalls`, không mở lại ngoại lệ admin đầu.
 *  - Lockout (`failed_attempts`, `locked_until`) bền qua crash / mở lại `AppContext`, không tự reset âm thầm.
 *  - Lỗi / gián đoạn khi chuyển chế độ `setLoginMode` (LEGACY/SINGLE ↔ ACCOUNT) không làm nhân bản credential hay mất quyền quản trị.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppContext } = require('../main/app/AppContext');
const { AuthService } = require('../main/services/AuthService');
const { storageKinds } = require('../main/repo/createStore');

for (const kind of storageKinds()) {
  test(`[${kind}] TC-63: crash sau commit _setPassword trước machine-state → replay an toàn, giữ lockout & không clone credential`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-tc63-${kind}-`));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'userData', 'dgvc-config.json');
    const dataFolder = path.join(home, 'DGVC_DATA');

    const ctx1 = new AppContext({ configFile: cfgFile, defaultStorage: kind });
    await ctx1.init({ mode: 'NEW', dataFolder, unitCode: 'DH' });
    const adminUser = ctx1.store.find('USERS', (u) => u.role === 'ADMIN' && u.is_active)[0].username;
    const otherUser = ctx1.store.find('USERS', (u) => u.username !== adminUser && u.is_active)[0];
    assert.ok(otherUser, 'phải có tài khoản thứ hai trong dữ liệu mẫu');

    // Tiêm crash ngay lúc ghi machine-state.json sau khi transaction mật khẩu đã commit vào DB
    const origWriteMs = ctx1.writeMachineState.bind(ctx1);
    ctx1.writeMachineState = () => { throw new Error('CRASH_AFTER_DB_COMMIT'); };
    await assert.rejects(
      ctx1.svc.auth.setFirstPassword({ username: adminUser, newPassword: 'FirstPass2026!' }),
      /CRASH_AFTER_DB_COMMIT/
    );
    ctx1.writeMachineState = origWriteMs;
    ctx1.close();

    // Khởi động lại trên tiến trình / AppContext mới: mật khẩu đã lưu hoạt động, tài khoản khác không bị clone mật khẩu, machine-state tự vá
    const ctx2 = new AppContext({ configFile: cfgFile, defaultStorage: kind });
    ctx2.open();
    const okLogin = await ctx2.svc.auth.login({ username: adminUser, password: 'FirstPass2026!' });
    assert.equal(okLogin.user.username, adminUser);
    assert.equal(ctx2.store.get('USERS', otherUser.username).password_hash, '', 'tài khoản khác không bị clone password');
    assert.equal(ctx2.svc.auth.firstAdminOpen(), false, 'firstAdminOpen phải đóng sau khi mở lại');
    assert.ok(ctx2.readMachineState().firstAdminInstalls.includes(ctx2.store.installId), 'tự đồng bộ firstAdminInstalls vào machine-state.json');

    // Khóa tài khoản `adminUser` qua sai mật khẩu liên tiếp rồi đóng/mở lại AppContext → lockout vẫn còn hiệu lực
    let gotLock = null;
    for (let i = 0; i < 6; i++) {
      try {
        await ctx2.svc.auth.login({ username: adminUser, password: 'WrongPass123' });
      } catch (e) {
        gotLock = e;
      }
    }
    assert.equal(gotLock?.code, 'ACCOUNT_LOCKED');
    ctx2.close();

    const ctx3 = new AppContext({ configFile: cfgFile, defaultStorage: kind });
    ctx3.open();
    t.after(() => ctx3.close());
    await assert.rejects(
      ctx3.svc.auth.login({ username: adminUser, password: 'FirstPass2026!' }),
      { code: 'ACCOUNT_LOCKED' }
    );
  });

  test(`[${kind}] TC-63: crash trong setLoginMode (SINGLE → ACCOUNT) giữ nguyên mode SINGLE, không rò credential dở`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-tc63-mode-${kind}-`));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'userData', 'dgvc-config.json');
    const dataFolder = path.join(home, 'DGVC_DATA');

    const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind });
    await ctx.init({ mode: 'NEW', dataFolder, unitCode: 'DH', loginMode: 'SINGLE' });
    const session = ctx.svc.auth.openLocal();

    // Giả lập lỗi giữa transaction setLoginMode bằng cách tiêm lỗi ở store._applyTx/transaction
    const origTx = ctx.store.transaction.bind(ctx.store);
    ctx.store.transaction = async () => { throw new Error('CRASH_MODE_MIGRATION'); };
    await assert.rejects(
      ctx.svc.auth.setLoginMode({ mode: 'ACCOUNT', username: 'owner.new', password: 'OwnerPass2026!', token: session.token }),
      /CRASH_MODE_MIGRATION/
    );
    ctx.store.transaction = origTx;
    ctx.close();

    const reopened = new AppContext({ configFile: cfgFile, defaultStorage: kind });
    reopened.open();
    t.after(() => reopened.close());
    assert.equal(reopened.svc.auth.settings().mode, 'SINGLE');
    assert.equal(reopened.store.get('USERS', 'owner.new'), null, 'không lưu sót tài khoản dở sau crash setLoginMode');

    // Replay chuyển sang ACCOUNT thành công bình thường
    const s2 = reopened.svc.auth.openLocal();
    const res = await reopened.svc.auth.setLoginMode({ mode: 'ACCOUNT', username: 'owner.new', password: 'OwnerPass2026!', token: s2.token });
    assert.equal(res.mode, 'ACCOUNT');
    const login = await reopened.svc.auth.login({ username: 'owner.new', password: 'OwnerPass2026!' });
    assert.equal(login.user.role, 'ADMIN');
  });
}
