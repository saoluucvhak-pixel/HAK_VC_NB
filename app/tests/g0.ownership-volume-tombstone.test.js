'use strict';
/**
 * G0 — Ownership, Volume Offline, Preflight, LKG Registry & Tombstone Lifecycle (TC-18, TC-22, TC-23, TC-39):
 *  - Giả lập rút ổ / mất đường dẫn dữ liệu đã cấu hình: fail closed (VOLUME_OFFLINE), không tạo DB trắng mới, Router chặn setup.init.
 *  - Kiểm tra preflight chỉ đọc / không có quyền ghi (READ_ONLY / STORAGE_ERROR) trước khi mở store.
 *  - Lưu cấu hình Last-Known-Good (.lkg), giữ fail-closed khi dgvc-config.json hoặc machine-state.json hỏng (không tự reset âm thầm).
 *  - Gỡ hồ sơ công ty (tombstone): ẩn khỏi danh sách mặc định, giữ nguyên dữ liệu/USERS/backups/databaseId và đăng ký lại không tạo bản sao trùng.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { AppContext } = require('../main/app/AppContext');
const { Router } = require('../main/api/router');
const { parseCompany } = require('../main/licensing/company');
const { storageKinds } = require('../main/repo/createStore');
const L = require('./licensing-lib');

const C = (u) => parseCompany(L.COMPANIES[u]);

for (const kind of storageKinds()) {
  test(`[${kind}] TC-18: mất đường dẫn / rút ổ dữ liệu ngoài → fail closed (VOLUME_OFFLINE), không tạo DB trắng`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-g0-offline-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');
    const mountDir = path.join(home, 'usb-mount');
    const dataFolder = path.join(mountDir, 'DGVC_DATA');
    const offlineFolder = path.join(home, 'usb-unmounted', 'DGVC_DATA');

    const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    await ctx.init({ mode: 'NEW', dataFolder, unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'owner.dh', password: 'PassDh2026!' } });
    await ctx.svc.backup.backup({ kind: 'manual', note: 'pre-unmount', user: { username: 'owner.dh' } });
    const dbId = ctx.store.databaseId;
    ctx.close();

    // Giả lập rút ổ: di chuyển thư mục mount sang vị trí khác (hoặc mất ổ đĩa gốc)
    fs.renameSync(mountDir, path.join(home, 'usb-ejected'));
    const probe = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    const st = probe.status();
    assert.equal(st.configured, true);
    assert.equal(st.folderReachable, false);
    assert.equal(st.offlineVolume, true);

    assert.throws(() => probe.open(), (e) => e.code === 'VOLUME_OFFLINE');
    assert.equal(fs.existsSync(dataFolder), false, 'open() khi mất ổ không được tự tạo thư mục hoặc DB trắng');

    const r = new Router(probe);
    const blockedSetup = await r.handle('setup.init', { mode: 'NEW', dataFolder: offlineFolder, unitCode: 'DH' }, '');
    assert.equal(blockedSetup.ok, false);
    assert.equal(blockedSetup.error.code, 'VOLUME_OFFLINE');
    assert.equal(fs.existsSync(offlineFolder), false, 'setup.init bị chặn khi cấu hình hiện tại đang mất ổ');

    // Kiểm tra preflight đường dẫn không phải thư mục
    const fileAsFolder = path.join(home, 'not-a-dir.txt');
    fs.writeFileSync(fileAsFolder, 'x');
    assert.equal(probe.preflightFolder(fileAsFolder).code, 'VALIDATION_FAILED');

    // Cắm lại ổ đĩa: kiểm tra lỗi chỉ đọc (EROFS/EACCES), rồi mở lại bình thường với đúng databaseId cũ
    fs.renameSync(path.join(home, 'usb-ejected'), mountDir);
    const origWriteFile = fs.writeFileSync;
    fs.writeFileSync = (p, ...rest) => {
      if (String(p).includes('.dgvc-probe-')) {
        const e = new Error('EROFS'); e.code = 'EROFS'; throw e;
      }
      return origWriteFile(p, ...rest);
    };
    try {
      const ro = probe.preflightFolder(mountDir);
      assert.equal(ro.code, 'STORAGE_ERROR');
      assert.equal(ro.reason, 'READ_ONLY');
    } finally {
      fs.writeFileSync = origWriteFile;
    }
    const reopened = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    reopened.open();
    t.after(() => reopened.close());
    assert.equal(reopened.store.databaseId, dbId);
    assert.equal(reopened.status().offlineVolume, false);
  });

  test(`[${kind}] TC-18: rút ổ giữa phiên đang mở → khóa ghi (VOLUME_OFFLINE/STORAGE_ERROR), không tạo DB trắng`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-g0-live-unmount-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');
    const mountDir = path.join(home, 'ext-drive');
    const dataFolder = path.join(mountDir, 'DGVC_DATA');

    const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    await ctx.init({ mode: 'NEW', dataFolder, unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'owner.dh', password: 'PassDh2026!' } });
    const baseVer = ctx.store.dataVersion;

    // Đóng SQLite handle nếu cần giải phóng ổ trên Windows hoặc rút thư mục mount giữa chừng khi store JSON đang mở
    if (kind === 'sqlite' && ctx.store.db) { ctx.store.db.close(); ctx.store.db = null; }
    fs.renameSync(mountDir, path.join(home, 'ext-drive-unplugged'));
    await assert.rejects(
      ctx.store.transaction((tx) => {
        const x = tx.all('XE')[0];
        tx.update('XE', x.plate_no, { note: 'MUST_NOT_WRITE' });
      }, { user: 'owner.dh' }),
      (e) => ['VOLUME_OFFLINE', 'STORAGE_ERROR'].includes(e.code)
    );
    assert.equal(fs.existsSync(dataFolder), false, 'giao dịch khi mất ổ không được tự tạo lại thư mục hay DB trắng');
    assert.equal(ctx.store.dataVersion, baseVer);
    ctx.close();
  });

  if (process.platform === 'win32') {
    test(`[${kind}] TC-18 [Windows subst]: ngắt ổ ảo hệ điều hành → VOLUME_OFFLINE, gắn lại mở bình thường`, async (t) => {
      const freeDrive = ['Z', 'Y', 'X', 'W', 'V', 'U'].find((d) => !fs.existsSync(`${d}:\\`));
      if (!freeDrive) return;
      const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-g0-subst-'));
      t.after(() => {
        try { execFileSync('subst', [`${freeDrive}:`, '/D'], { stdio: 'ignore' }); } catch {}
        try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
      });
      const cfgFile = path.join(home, 'dgvc-config.json');
      const targetMount = path.join(home, 'ext-root');
      fs.mkdirSync(targetMount, { recursive: true });
      execFileSync('subst', [`${freeDrive}:`, targetMount]);
      const dataFolder = `${freeDrive}:\\DGVC_DATA`;

      const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
      await ctx.init({ mode: 'NEW', dataFolder, unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'owner.dh', password: 'PassDh2026!' } });
      const dbId = ctx.store.databaseId;
      ctx.close();

      // Ngắt ổ đĩa ảo bằng `subst X: /D`
      execFileSync('subst', [`${freeDrive}:`, '/D']);
      const probe = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
      assert.equal(probe.status().offlineVolume, true);
      assert.throws(() => probe.open(), (e) => e.code === 'VOLUME_OFFLINE');

      // Gắn lại ổ đĩa ảo và mở lại nguyên vẹn
      execFileSync('subst', [`${freeDrive}:`, targetMount]);
      const reopened = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
      reopened.open();
      t.after(() => reopened.close());
      assert.equal(reopened.store.databaseId, dbId);
    });
  }

  test(`[${kind}] TC-22 & TC-23: gỡ hồ sơ (tombstone) giữ nguyên DB/USERS/backup và đăng ký lại không nhân bản`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-g0-tomb-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');
    let cur = 'DH';
    const mk = () => new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C(cur) });

    const c1 = mk();
    await c1.init({ mode: 'NEW', dataFolder: path.join(home, 'data-DH'), unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'adm.dh', password: 'PassDh2026!' } });
    await c1.svc.backup.backup({ kind: 'manual', note: 'before-remove', user: { username: 'adm.dh' } });
    const dhDbId = c1.store.databaseId;
    const dhMst = C('DH').mstKey;
    const dhBackupsBefore = fs.readdirSync(path.join(home, 'data-DH', 'backups', 'manual')).length;
    c1.detachData();

    cur = 'HAKQN';
    const c2 = mk();
    await c2.init({ mode: 'NEW', dataFolder: path.join(home, 'data-QN'), unitCode: 'HAKQN', loginMode: 'ACCOUNT', account: { username: 'adm.qn', password: 'PassQn2026!' } });
    c2.close();

    // Gỡ hồ sơ ĐH → ẩn khỏi danh sách mặc định nhưng giữ thư mục, USERS, backups và tombstone databaseId
    cur = 'DH';
    const rmCtx = mk();
    const removed = rmCtx.removeCompany(dhMst);
    assert.equal(removed.removed, true);
    assert.equal(removed.databaseId, dhDbId);
    assert.deepEqual(rmCtx.companies().map((c) => c.mst), [C('HAKQN').mstKey]);
    assert.equal(rmCtx.companies({ includeRemoved: true }).find((c) => c.mst === dhMst).status, 'REMOVED');
    assert.equal(fs.readdirSync(path.join(home, 'data-DH', 'backups', 'manual')).length, dhBackupsBefore);

    // Chặn công ty khác dùng nhầm thư mục đã gỡ của ĐH
    cur = 'HAK';
    const hakCtx = mk();
    await assert.rejects(
      hakCtx.init({ mode: 'NEW', dataFolder: path.join(home, 'data-DH'), unitCode: 'HAK' }),
      (e) => /đã có dữ liệu|trùng|chồng lấn/.test(e.message)
    );

    // Chặn đăng ký lại MST ĐH với một thư mục khác databaseId (khi chưa allowDifferentDatabase)
    cur = 'DH';
    const otherDhFolder = path.join(home, 'data-DH-other');
    const alt = new AppContext({ configFile: path.join(home, 'other-cfg.json'), defaultStorage: kind, licenseCompany: () => C('DH') });
    await alt.init({ mode: 'NEW', dataFolder: otherDhFolder, unitCode: 'DH' });
    alt.close();
    assert.throws(() => mk().relinkCompany(dhMst, otherDhFolder), { code: 'INTEGRITY_ERROR' });

    // Đăng ký lại đúng thư mục ĐH qua ATTACH: phục hồi trạng thái ACTIVE, không trùng hồ sơ, giữ nguyên databaseId & auth
    const reattach = mk();
    const res = await reattach.init({ mode: 'ATTACH', dataFolder: path.join(home, 'data-DH') });
    t.after(() => reattach.close());
    assert.equal(res.initialized, true);
    assert.equal(reattach.store.databaseId, dhDbId);
    assert.equal(reattach.svc.auth.settings().mode, 'ACCOUNT');
    const login = await reattach.svc.auth.login({ username: 'adm.dh', password: 'PassDh2026!' });
    assert.equal(login.user.username, 'adm.dh');
    assert.equal(reattach.companies().filter((c) => c.mst === dhMst).length, 1);
    assert.equal(reattach.companies().find((c) => c.mst === dhMst).status, 'ACTIVE');
  });

  test(`[${kind}] TC-39: dgvc-config.json lưu .lkg dự phòng; tệp cấu hình hoặc machine-state.json hỏng → fail closed`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-g0-lkg-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');
    const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    await ctx.init({ mode: 'NEW', dataFolder: path.join(home, 'DATA'), unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'adm.lkg', password: 'PassLkg2026!' } });
    ctx.writeMachineState({ firstAdminCompleted: true });
    ctx.close();

    assert.equal(fs.existsSync(`${cfgFile}.lkg`), true, 'phải tạo bản dự phòng LKG sau khi ghi cấu hình hợp lệ');

    // Làm hỏng dgvc-config.json → fail closed (VALIDATION_FAILED), không tự reset cấu hình
    const origCfg = fs.readFileSync(cfgFile, 'utf8');
    fs.writeFileSync(cfgFile, '{corrupt json');
    const broken = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    assert.throws(() => broken.readConfig(), { code: 'VALIDATION_FAILED' });

    // Phục hồi tường minh từ LKG khôi phục đúng cấu hình
    broken.restoreConfigFromLkg();
    assert.equal(broken.readConfig().dataFolder, JSON.parse(origCfg).dataFolder);

    // Làm hỏng machine-state.json → fail closed (INTEGRITY_ERROR), không trả {} để mở lại firstAdminOpen
    fs.writeFileSync(path.join(home, 'machine-state.json'), '{broken');
    assert.throws(() => broken.readMachineState(), { code: 'INTEGRITY_ERROR' });
  });
}
