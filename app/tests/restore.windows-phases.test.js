'use strict';
/**
 * Kiểm thử định danh kho (databaseId, canonicalPath, MST) và gián đoạn nhật ký khôi phục qua CẢ 3 PHA
 * (chuẩn bị, thay kho, hoàn nguyên) bằng tiến trình con thực trên cả JSON và SQLite, kèm sidecars (subcontract, archive),
 * đồng thời xác minh tách biệt với trao đổi gói .dgvc hợp lệ khác MST giữa đối tác.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { AppContext, canonicalCompareKey } = require('../main/app/AppContext');
const { createStorage, newStore, storageKinds } = require('../main/repo/createStore');
const { BackupService } = require('../main/services/BackupService');
const { parseCompany } = require('../main/licensing/company');
const { FILE, CONTRACT, KETOAN, rid } = require('./install');
const L = require('./licensing-lib');

const ADMIN = { username: 'admin', role: 'ADMIN' };
const C = (u) => parseCompany(L.COMPANIES[u]);

const childCrashScript = `
const fs = require('node:fs');
const fixture = JSON.parse(fs.readFileSync(0, 'utf8'));
const { AppContext } = require(fixture.appContext);
(async () => {
  const ctx = new AppContext({ configFile: fixture.configFile, defaultStorage: fixture.kind });
  ctx.open();
  await ctx.migrated;
  await ctx.svc.backup._restore({
    file: fixture.backupFile,
    reason: 'kiem-thu-gian-doan',
    user: { username: 'admin' },
    fault: (step) => { if (step === fixture.faultPoint) process.exit(86); },
  });
  ctx.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
`;

const childRollbackCrashScript = `
const fs = require('node:fs');
const fixture = JSON.parse(fs.readFileSync(0, 'utf8'));
const { recoverRestore } = require(fixture.restoreJournal);
recoverRestore(fixture.root, fixture.kind, {
  ownRestore: true,
  fault: (step) => { if (step === fixture.rollbackFault) process.exit(87); },
});
`;

function seedSidecars(root, tag) {
  const sub = path.join(root, 'subcontract', 'files');
  const arc = path.join(root, 'archive', '2025');
  fs.mkdirSync(sub, { recursive: true });
  fs.mkdirSync(arc, { recursive: true });
  fs.writeFileSync(path.join(root, 'subcontract', 'batches.json'), JSON.stringify({ tag, items: ['B1'] }));
  fs.writeFileSync(path.join(sub, 'B1.json'), JSON.stringify({ tag, rows: [1, 2] }));
  fs.writeFileSync(path.join(arc, '2025.json'), JSON.stringify({ tag, year: 2025 }));
}

function readSidecars(root) {
  return {
    batches: fs.readFileSync(path.join(root, 'subcontract', 'batches.json'), 'utf8'),
    batchFile: fs.readFileSync(path.join(root, 'subcontract', 'files', 'B1.json'), 'utf8'),
    archiveFile: fs.readFileSync(path.join(root, 'archive', '2025', '2025.json'), 'utf8'),
  };
}

function assertBusinessTablesMatch(store, expectedPerTable, msg, { expectRestoreAudit = false } = {}) {
  const actual = store.fingerprint().perTable;
  for (const tbl of Object.keys(expectedPerTable)) {
    if (tbl === 'AUDIT_LOG') continue; // safety backup / restore audit thay đổi AUDIT_LOG trước khi swap hoặc sau reopen
    assert.equal(actual[tbl].sha256, expectedPerTable[tbl].sha256, `${msg} (${tbl})`);
  }
  assert.equal(store.all('AUDIT_LOG').some((a) => a.action === 'RESTORE'), expectRestoreAudit, `${msg}: RESTORE audit mismatch`);
}

for (const kind of storageKinds()) {
  const phases = [
    ['chuẩn bị (chưa ghi pending.json)', 'prepare_after_copy'],
    ['chuẩn bị (đã ghi pending & stage)', 'before_swap_store'],
    ['thay kho chính (chưa swap sidecar)', 'after_swap_store'],
    ['thay kho + sidecar (chưa reopen)', 'after_swap_sidecars'],
    ['đã reopen (chưa ghi audit)', 'after_reopen_before_audit'],
  ];

  for (const [label, faultPoint] of phases) {
    test(`[${kind}] gián đoạn tiến trình ở pha ${label} → DB và sidecar đều trở về nhất quán`, async (t) => {
      const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-phase-'));
      t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
      const cfgFile = path.join(home, 'dgvc-config.json');
      const root = path.join(home, 'data');
      const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
      await ctx.init({ mode: 'NEW', dataFolder: root, unitCode: 'DH' });
      seedSidecars(root, 'MOC_A');
      await ctx.store.transaction((tx) => tx.update('DON_VI', 'DH', { note: 'MOC_A' }), { user: 'admin' });
      const fpA = ctx.store.fingerprint();
      const snapA = fpA.sha256;
      const sideA = readSidecars(root);
      const dbId = ctx.store.databaseId;
      const backupA = await ctx.svc.backup.backup({ kind: 'manual', note: 'moc-a', user: ADMIN });

      seedSidecars(root, 'MOC_B');
      await ctx.store.transaction((tx) => tx.update('DON_VI', 'DH', { note: 'MOC_B' }), { user: 'admin' });
      const fpB = ctx.store.fingerprint();
      const snapB = fpB.sha256;
      const sideB = readSidecars(root);
      assert.notEqual(snapB, snapA);
      ctx.close();

      const child = spawnSync(process.execPath, ['-e', childCrashScript], {
        encoding: 'utf8',
        timeout: 30000,
        input: JSON.stringify({
          appContext: require.resolve('../main/app/AppContext'),
          configFile: cfgFile,
          kind,
          backupFile: backupA.file,
          faultPoint,
        }),
      });
      assert.ifError(child.error);
      assert.equal(child.status, 86, child.stderr);

      const lockPath = path.join(root, '.lock');
      if (fs.existsSync(lockPath)) {
        const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        fs.writeFileSync(lockPath, JSON.stringify({ ...lock, heartbeatAt: new Date(0).toISOString() }));
      }

      const reopened = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
      reopened.open({ takeoverStaleLock: fs.existsSync(lockPath) });
      t.after(() => reopened.close());
      assert.equal(reopened.store.databaseId, dbId);
      assertBusinessTablesMatch(reopened.store, fpB.perTable, 'dữ liệu DB phải trở về nguyên trạng MOC_B');
      assert.equal(reopened.store.get('DON_VI', 'DH').note, 'MOC_B');
      assert.deepEqual(readSidecars(root), sideB, 'subcontract và archive phải nhất quán theo MOC_B');
      assert.equal(fs.existsSync(path.join(root, '.dgvc-restore-journal')), false, 'không còn journal dở');
      assert.equal(fs.readdirSync(root).some((n) => /\.(?:before-restore|restoring)$|^restore-/.test(n)), false, 'không còn tệp tạm restore');

      // Sau khi phục hồi từ pha gián đoạn, thực hiện restore lại bình thường phải thành công trọn vẹn về MOC_A
      const ok = await reopened.svc.backup.restore({ file: backupA.file, reason: 'khoi phuc lai', user: ADMIN });
      reopened.replaceStore(ok.store);
      assertBusinessTablesMatch(reopened.store, fpA.perTable, 'dữ liệu DB phải về đúng MOC_A sau restore thành công', { expectRestoreAudit: true });
      assert.equal(reopened.store.get('DON_VI', 'DH').note, 'MOC_A');
      assert.deepEqual(readSidecars(root), sideA);
      reopened.close();
    });
  }

  test(`[${kind}] gián đoạn giữa pha hoàn nguyên (rollback) → lần mở tiếp theo hoàn nguyên trọn vẹn DB + sidecars`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-rb-phase-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');
    const root = path.join(home, 'data');
    const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    await ctx.init({ mode: 'NEW', dataFolder: root, unitCode: 'DH' });
    seedSidecars(root, 'OLD_SIDE');
    await ctx.store.transaction((tx) => tx.update('DON_VI', 'DH', { note: 'OLD_DB' }), { user: 'admin' });
    const backupOld = await ctx.svc.backup.backup({ kind: 'manual', note: 'old', user: ADMIN });

    seedSidecars(root, 'PRE_RESTORE_SIDE');
    await ctx.store.transaction((tx) => tx.update('DON_VI', 'DH', { note: 'PRE_RESTORE_DB' }), { user: 'admin' });
    const fpPre = ctx.store.fingerprint();
    const sidePre = readSidecars(root);
    ctx.close();

    // Dừng giữa pha swap sau khi thay DB và sidecars
    const crash1 = spawnSync(process.execPath, ['-e', childCrashScript], {
      encoding: 'utf8',
      timeout: 30000,
      input: JSON.stringify({
        appContext: require.resolve('../main/app/AppContext'),
        configFile: cfgFile,
        kind,
        backupFile: backupOld.file,
        faultPoint: 'after_swap_sidecars',
      }),
    });
    assert.equal(crash1.status, 86, crash1.stderr);

    // Chết tiến trình GIỮA lúc đang hoàn nguyên (vừa chép lại DB xong, chưa chép xong sidecar)
    const rollbackFault = kind === 'sqlite' ? 'rollback_after_dgvc.sqlite' : 'rollback_after_tables';
    const crash2 = spawnSync(process.execPath, ['-e', childRollbackCrashScript], {
      encoding: 'utf8',
      timeout: 30000,
      input: JSON.stringify({
        restoreJournal: require.resolve('../main/repo/RestoreJournal'),
        root,
        kind,
        rollbackFault,
      }),
    });
    assert.equal(crash2.status, 87, crash2.stderr);
    assert.equal(fs.existsSync(path.join(root, '.dgvc-restore-journal', 'pending.json')), true, 'pending.json vẫn còn khi rollback chưa xong');

    const lockPath = path.join(root, '.lock');
    if (fs.existsSync(lockPath)) {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      fs.writeFileSync(lockPath, JSON.stringify({ ...lock, heartbeatAt: new Date(0).toISOString() }));
    }

    // Lần mở thứ 3 tiếp tục hoàn nguyên nốt và bảo đảm DB + sidecar về đúng trạng thái trước khôi phục
    const finalCtx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    finalCtx.open({ takeoverStaleLock: true });
    t.after(() => finalCtx.close());
    assertBusinessTablesMatch(finalCtx.store, fpPre.perTable, 'dữ liệu DB phải về đúng PRE_RESTORE_DB sau rollback gián đoạn');
    assert.equal(finalCtx.store.get('DON_VI', 'DH').note, 'PRE_RESTORE_DB');
    assert.deepEqual(readSidecars(root), sidePre);
    assert.equal(fs.existsSync(path.join(root, '.dgvc-restore-journal')), false);
    finalCtx.close();
  });

  test(`[${kind}] ghim databaseId, chuẩn hóa đường dẫn, chặn tráo kho khác databaseId cùng MST khi mở lại`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-id-pin-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const cfgFile = path.join(home, 'dgvc-config.json');
    const folderA = path.join(home, 'DH_A');
    const folderB = path.join(home, 'DH_B');

    const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('DH') });
    await ctx.init({ mode: 'NEW', dataFolder: folderA, unitCode: 'DH' });
    const dbIdA = ctx.store.databaseId;
    const savedCfg = ctx.readConfig();
    assert.equal(savedCfg.licenseBinding.databaseId, dbIdA);
    assert.equal(savedCfg.companies['4000858740'].databaseId, dbIdA);
    assert.ok(savedCfg.licenseBinding.canonicalPath);
    ctx.close();

    // Tạo kho B độc lập cho cùng công ty DH (cùng MST, cùng unitCode, khác databaseId)
    const other = new AppContext({ configFile: path.join(home, 'other-cfg.json'), defaultStorage: kind, licenseCompany: () => C('DH') });
    await other.init({ mode: 'NEW', dataFolder: folderB, unitCode: 'DH' });
    const dbIdB = other.store.databaseId;
    assert.notEqual(dbIdB, dbIdA);
    other.close();

    // Đường dẫn lồng nhau / trùng sau chuẩn hóa (case / '..') của công ty khác bị chặn
    const overlapCtx = new AppContext({ configFile: cfgFile, defaultStorage: kind, licenseCompany: () => C('HAKQN') });
    const subOfA = path.join(folderA, 'nested-qn');
    await assert.rejects(overlapCtx.init({ mode: 'NEW', dataFolder: subOfA, unitCode: 'HAKQN' }), { code: 'VALIDATION_FAILED' });

    // Nếu ai tráo thư mục B vào vị trí A (hoặc sửa dataFolder trong config trỏ qua B mà giữ binding A) → open() phải từ chối
    const movedA = path.join(home, 'DH_A_moved');
    fs.renameSync(folderA, movedA);
    fs.renameSync(folderB, folderA);
    assert.throws(() => ctx.open(), (e) => e.code === 'INTEGRITY_ERROR' && /databaseId/.test(e.message));
    assert.equal(ctx.store, null);

    // Khôi phục lại đúng thư mục A → mở lại bình thường
    fs.renameSync(folderA, folderB);
    fs.renameSync(movedA, folderA);
    ctx.open();
    assert.equal(ctx.store.databaseId, dbIdA);
    ctx.close();
  });

  test(`[${kind}] trao đổi gói .dgvc hợp lệ giữa ĐH ↔ HAKQN (khác MST, khác databaseId); chặn khôi phục backup HAKQN vào ĐH`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-xchg-vs-bk-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const dh = new AppContext({ configFile: path.join(home, 'dh-cfg.json'), defaultStorage: kind, licenseCompany: () => C('DH') });
    const qn = new AppContext({ configFile: path.join(home, 'qn-cfg.json'), defaultStorage: kind, licenseCompany: () => C('HAKQN') });
    await dh.init({ mode: 'NEW', dataFolder: path.join(home, 'data-dh'), unitCode: 'DH' });
    await qn.init({ mode: 'NEW', dataFolder: path.join(home, 'data-qn'), unitCode: 'HAKQN' });
    t.after(() => { dh.close(); qn.close(); });

    const a = await dh.svc.import.preview({ importType: 'PHIEU_CAN', filePath: FILE.DH, user: 'ketoan' });
    await dh.svc.import.confirm({ batchId: a.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'ketoan' });
    const f = await dh.svc.import.preview({ importType: 'GIAO_NHAN_DAU', contractId: CONTRACT.DH, filePath: FILE.DH, user: 'ketoan' });
    await dh.svc.import.confirm({ batchId: f.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'ketoan' });
    const calc = await dh.svc.periods.calculate({ contractId: CONTRACT.DH, dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007', reportDate: '2026-09-24', clientRequestId: rid(), user: KETOAN });
    await dh.svc.periods.confirm({ periodId: calc.period.period_id, rowVersion: dh.store.get('KY_TINH', calc.period.period_id).row_version, user: KETOAN });

    // ĐH xuất gói .dgvc KY_TINH cho HAKQN (khác MST 4000858740 -> 4000956057, khác databaseId) → HỢP LỆ
    const pkg = await dh.svc.exchange.exportPackage({ packageType: 'KY_TINH', periodIds: [calc.period.period_id], user: KETOAN });
    const pv = await qn.svc.exchange.previewPackage({ filePath: pkg.file, user: KETOAN });
    assert.equal(pv.integrity, 'OK');
    assert.equal(pv.canImport, true);
    const imp = await qn.svc.exchange.importPackage({ previewId: pv.previewId, user: KETOAN });
    assert.ok(imp.safetyBackup);
    assert.equal(qn.store.get('KY_TINH', calc.period.period_id).origin, 'IMPORTED');

    // Khôi phục bản sao lưu ZIP của HAKQN sang kho ĐH → BỊ TỪ CHỐI (kể cả allowOtherInstall: true)
    const qnBackup = await qn.svc.backup.backup({ kind: 'manual', note: 'qn', user: ADMIN });
    const inspectOnDh = dh.svc.backup.inspect({ file: qnBackup.file });
    assert.equal(inspectOnDh.canRestore, false);
    await assert.rejects(dh.svc.backup.restore({ file: qnBackup.file, reason: 'thu-khac-kho', user: ADMIN, allowOtherInstall: true }), /HAKQN|Mã số thuế/);
  });
}
