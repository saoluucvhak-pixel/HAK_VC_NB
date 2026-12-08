'use strict';
/**
 * TC-58: Crash trong quá trình đăng ký / khởi tạo mới từng pha (tạo kho / seed / registry / open / bindCompany / ATTACH).
 * Đảm bảo hoàn nguyên nhất quán `dgvc-config.json` & thư mục dở, không kẹt trạng thái nửa chừng, giữ nguyên dữ liệu nguồn & pending hợp lệ.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppContext } = require('../main/app/AppContext');
const { parseCompany } = require('../main/licensing/company');
const { storageKinds } = require('../main/repo/createStore');
const L = require('./licensing-lib');

const C = (u) => parseCompany(L.COMPANIES[u]);

for (const kind of storageKinds()) {
  test(`[${kind}] TC-58: crash ở từng pha onboarding NEW (create/seed/config/open/bind) → rollback sạch, retry thành công`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-tc58-new-${kind}-`));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');

    // Seed sẵn công ty 1 (DH) trong sổ công ty để kiểm bảo toàn registry cũ khi công ty 2 (HAKQN) crash lúc onboarding
    const c1 = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    await c1.init({ mode: 'NEW', dataFolder: path.join(home, 'data-DH'), unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'adm.dh', password: 'PassDh2026!' } });
    const dhEntryBefore = c1.readConfig().companies[C('DH').mstKey];
    c1.detachData();
    const cfgBeforeText = fs.readFileSync(cfgFile, 'utf8');

    const newFolder = path.join(home, 'data-HAKQN');
    for (const phase of ['after_create', 'after_seed', 'after_write_config', 'after_open', 'after_bind']) {
      const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('HAKQN') });
      await assert.rejects(
        ctx.init({
          mode: 'NEW',
          dataFolder: newFolder,
          unitCode: 'HAKQN',
          loginMode: 'ACCOUNT',
          account: { username: 'adm.qn', password: 'PassQn2026!' },
          fault: (p) => { if (p === phase) throw new Error(`CRASH_${phase}`); },
        }),
        new RegExp(`CRASH_${phase}`)
      );
      assert.equal(ctx.store, null, `store phải được đóng sau crash tại ${phase}`);
      assert.equal(fs.existsSync(newFolder), false, `thư mục mới phải được dọn sạch sau crash tại ${phase}`);
      assert.equal(fs.readFileSync(cfgFile, 'utf8'), cfgBeforeText, `dgvc-config.json giữ nguyên sau crash tại ${phase}`);
      assert.deepEqual(ctx.readConfig().companies[C('DH').mstKey], dhEntryBefore);
    }

    // Lỗi I/O thật khi ghi dgvc-config.json (giả lập ENOSPC ở bước writeConfig)
    const retryCtx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('HAKQN') });
    const origWriteConfig = retryCtx.writeConfig.bind(retryCtx);
    retryCtx.writeConfig = () => {
      const err = new Error('Simulated disk full');
      err.code = 'ENOSPC';
      throw err;
    };
    await assert.rejects(
      retryCtx.init({ mode: 'NEW', dataFolder: newFolder, unitCode: 'HAKQN', loginMode: 'ACCOUNT', account: { username: 'adm.qn', password: 'PassQn2026!' } }),
      { code: 'ENOSPC' }
    );
    assert.equal(fs.existsSync(newFolder), false);
    assert.equal(fs.readFileSync(cfgFile, 'utf8'), cfgBeforeText);

    // Retry cùng context với cấu hình khôi phục hoàn chỉnh → thành công mượt mà trên đúng thư mục đó
    retryCtx.writeConfig = origWriteConfig;
    const res = await retryCtx.init({
      mode: 'NEW',
      dataFolder: newFolder,
      unitCode: 'HAKQN',
      loginMode: 'ACCOUNT',
      account: { username: 'adm.qn', password: 'PassQn2026!' },
    });
    t.after(() => retryCtx.close());
    assert.equal(res.initialized, true);
    assert.equal(retryCtx.companies().length, 2);
    const login = await retryCtx.svc.auth.login({ username: 'adm.qn', password: 'PassQn2026!' });
    assert.equal(login.user.username, 'adm.qn');
  });

  test(`[${kind}] TC-58: crash ở từng pha ATTACH công ty có sẵn → giữ nguyên dữ liệu nguồn & registry cũ`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-tc58-att-${kind}-`));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const existingFolder = path.join(home, 'existing-DH');
    const seedCfg = path.join(home, 'seed-cfg.json');
    const seed = new AppContext({ configFile: seedCfg, defaultStorage: kind, licenseCompany: () => C('DH') });
    await seed.init({ mode: 'NEW', dataFolder: existingFolder, unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'adm.dh', password: 'PassDh2026!' } });
    const dbId = seed.store.databaseId;
    seed.close();

    const cfgFile = path.join(home, 'machine-cfg.json');
    for (const phase of ['attach_after_write_config', 'attach_after_open', 'attach_after_bind']) {
      const att = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
      await assert.rejects(
        att.init({ mode: 'ATTACH', dataFolder: existingFolder, fault: (p) => { if (p === phase) throw new Error(`CRASH_${phase}`); } }),
        new RegExp(`CRASH_${phase}`)
      );
      assert.equal(att.store, null);
      assert.equal(fs.existsSync(cfgFile), false, `crash tại ${phase} không để lại dgvc-config.json nửa vời`);
    }

    const finalAtt = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    const res = await finalAtt.init({ mode: 'ATTACH', dataFolder: existingFolder });
    t.after(() => finalAtt.close());
    assert.equal(res.initialized, true);
    assert.equal(finalAtt.store.databaseId, dbId);
    const login = await finalAtt.svc.auth.login({ username: 'adm.dh', password: 'PassDh2026!' });
    assert.equal(login.user.username, 'adm.dh');
  });
}
