'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { AppContext } = require('../main/app/AppContext');
const { SqliteStore } = require('../main/repo/SqliteStore');
const { parseCompany } = require('../main/licensing/company');
const L = require('./licensing-lib');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

for (const kind of ['json', 'sqlite']) {
  test(`TC-19, TC-37, TC-39, TC-48 [${kind}]: backup/restore fault injection, sidecar rollback, changeFolder ENOSPC rollback`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-fault-${kind}-`));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const ctx = new AppContext({
      configFile: path.join(home, 'cfg.json'),
      defaultStorage: kind,
      licenseCompany: () => parseCompany(L.COMPANIES.DH),
    });
    await ctx.init({ mode: 'NEW', dataFolder: path.join(home, 'DATA'), unitCode: 'DH' });
    t.after(() => ctx.close());

    const root = ctx.store.root;
    const subDir = path.join(root, 'subcontract', 'files');
    fs.mkdirSync(subDir, { recursive: true });
    fs.writeFileSync(path.join(root, 'subcontract', 'batches.json'), JSON.stringify([{ batchId: 'b1' }]));
    fs.writeFileSync(path.join(subDir, 'b1.json'), JSON.stringify({ rows: [1, 2, 3] }));
    const subShaBefore = sha(fs.readFileSync(path.join(subDir, 'b1.json')));
    const admin = { username: 'admin.dh' };

    const snap = await ctx.svc.backup.backup({ kind: 'manual', note: 'baseline', user: admin });
    assert.ok(fs.existsSync(snap.file));

    // Thay đổi dữ liệu & sidecar sau mốc backup
    await ctx.store.transaction((tx) => {
      const first = tx.all('XE')[0];
      tx.update('XE', first.plate_no, { note: 'SAU_BACKUP' });
    }, { user: admin.username });
    fs.writeFileSync(path.join(subDir, 'b1.json'), JSON.stringify({ rows: [9, 9, 9] }));
    const dirtyVer = ctx.store.dataVersion;

    // 1. ENOSPC lúc backup().renameSync → xóa sạch .part, không làm hỏng kho
    const origRename = fs.renameSync;
    fs.renameSync = (...args) => {
      if (String(args[0]).endsWith('.part') && String(args[1]).includes('fail-enospc')) {
        const err = new Error('No space left on device');
        err.code = 'ENOSPC';
        throw err;
      }
      return origRename(...args);
    };
    try {
      await assert.rejects(ctx.svc.backup.backup({ kind: 'manual', note: 'fail-enospc', user: admin }), { code: 'ENOSPC' });
    } finally {
      fs.renameSync = origRename;
    }
    const leftParts = fs.readdirSync(path.join(root, 'backups', 'manual')).filter((f) => f.endsWith('.part'));
    assert.equal(leftParts.length, 0);
    assert.equal(ctx.store.dataVersion, dirtyVer);

    // 2. Restore fault ở MỌI điểm cắt → hoàn nguyên DB + sidecar về trạng thái trước restore
    for (const point of ['before_swap_store', 'after_swap_store', 'after_swap_sidecars', 'after_reopen_before_audit', 'after_audit_before_finish']) {
      await assert.rejects(
        ctx.svc.backup.restore({
          file: snap.file,
          reason: `Fault test ${point}`,
          user: admin,
          fault: (p) => { if (p === point) { const e = new Error(`CRASH_${point}`); e.code = 'STORAGE_ERROR'; throw e; } },
        }),
        new RegExp(`CRASH_${point}`)
      );
      ctx.replaceStore(ctx.svc.backup.store);
      assert.equal(ctx.store.find('XE', (x) => x.note === 'SAU_BACKUP').length, 1, `dữ liệu kho giữ nguyên sau rollback tại ${point}`);
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(subDir, 'b1.json'), 'utf8')), { rows: [9, 9, 9] });
    }

    // 3. changeFolder lỗi khi ghi cấu hình → hoàn nguyên thư mục mới và mở lại kho gốc
    const badDest = path.join(home, 'DATA_NEW_FAIL');
    const origWriteConfig = ctx.writeConfig.bind(ctx);
    ctx.writeConfig = () => {
      const e = new Error('Simulated config write ENOSPC');
      e.code = 'ENOSPC';
      throw e;
    };
    try {
      await assert.rejects(ctx.changeFolder({ newFolder: badDest, user: admin }), { code: 'STORAGE_ERROR' });
    } finally {
      ctx.writeConfig = origWriteConfig;
    }
    assert.equal(ctx.store.root, root);
    assert.equal(fs.existsSync(badDest), false);

    // Restore thật hoàn thành và đưa cả DB lẫn sidecar về baseline
    await ctx.svc.backup.restore({ file: snap.file, reason: 'Khôi phục sạch về baseline', user: admin });
    ctx.replaceStore(ctx.svc.backup.store);
    assert.equal(sha(fs.readFileSync(path.join(subDir, 'b1.json'))), subShaBefore);
  });
}

test('TC-37 & TC-48: SqliteStore.checkpoint() báo lỗi khi WAL busy và migrateStorage rollback nếu ghi cấu hình hỏng', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-mig-fault-'));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
  const ctx = new AppContext({
    configFile: path.join(home, 'cfg.json'),
    defaultStorage: 'json',
    licenseCompany: () => parseCompany(L.COMPANIES.DH),
  });
  await ctx.init({ mode: 'NEW', dataFolder: path.join(home, 'DATA'), unitCode: 'DH' });
  t.after(() => ctx.close());

  const origWriteConfig = ctx.writeConfig.bind(ctx);
  ctx.writeConfig = () => { const e = new Error('ENOSPC during migrate commit'); e.code = 'ENOSPC'; throw e; };
  try {
    await assert.rejects(ctx.migrateStorage({ user: { username: 'admin.dh' } }), { code: 'ENOSPC' });
  } finally {
    ctx.writeConfig = origWriteConfig;
  }
  assert.equal(ctx.storageKind(), 'json');
  assert.ok(ctx.store && ctx.store.all('XE').length > 0);

  // Checkpoint guard check trên SqliteStore giả lập PRAGMA trả về busy = 1
  const fake = Object.create(SqliteStore.prototype);
  fake.db = { prepare: () => ({ all: () => [{ busy: 1, log: 10, checkpointed: 2 }] }) };
  assert.throws(() => fake.checkpoint(), { code: 'STORAGE_ERROR' });
});
