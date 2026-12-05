'use strict';
/**
 * Nghiệm thu lát cắt nghiệp vụ & đa công ty (Mục 2):
 *  - Chuỗi ĐH → HAKQN → HAK → ĐH với kiểm tra phân quyền (ADMIN, KE_TOAN, KE_TOAN+canUnlock, XEM, LAST_ADMIN_PROTECTED)
 *  - Đối chiếu toàn diện Excel đầu vào, cước, nhiên liệu, kỳ đã chốt, BKVC, báo cáo thuê, hóa đơn MISA và gói .dgvc
 *    TRƯỚC và SAU nâng cấp lưu trữ JSON → SQLite (không sai 1 đồng, không biến đổi snapshot kỳ đã chốt).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');
const { AppContext } = require('../main/app/AppContext');
const { Router } = require('../main/api/router');
const { parseCompany } = require('../main/licensing/company');
const { sqliteAvailable } = require('../main/repo/SqliteStore');
const { FILE, CONTRACT, ADMIN, rid } = require('./install');
const L = require('./licensing-lib');

const C = (u) => parseCompany(L.COMPANIES[u]);
const WEEK = { dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007' };
const cell = (ws, addr) => { const v = ws.getCell(addr).value; return v && typeof v === 'object' && 'result' in v ? v.result : v; };

async function runAction(r, action, payload, token) {
  return r.handle(action, payload, token);
}

test('Chuỗi ĐH → HAKQN → HAK → ĐH: phân quyền ADMIN / KE_TOAN / canUnlock / XEM và bảo vệ ADMIN cuối cùng', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-chain-roles-'));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
  const cfgFile = path.join(home, 'dgvc-config.json');
  const companies = {};
  let currentUnit = 'DH';

  const makeCtx = () => new AppContext({ configFile: cfgFile, defaultStorage: sqliteAvailable() ? 'sqlite' : 'json', licenseCompany: () => C(currentUnit) });

  for (const unit of ['DH', 'HAKQN', 'HAK']) {
    currentUnit = unit;
    const ctx = makeCtx();
    await ctx.init({ mode: 'NEW', dataFolder: path.join(home, `data-${unit}`), unitCode: unit });
    const admins = ctx.store.find('USERS', (u) => u.role === 'ADMIN' && u.is_active).map((u) => u.username);
    const owner = { username: admins[0], password: `Pass-${unit}-2026!` };
    const r = new Router(ctx);
    const first = await runAction(r, 'auth.setFirstPassword', { username: owner.username, newPassword: owner.password }, '');
    assert.equal(first.ok, true, JSON.stringify(first.error));
    const tAdmin = first.data.token;

    // Xác minh API tạo người dùng cũ đã gỡ bỏ (theo rà soát 1.8.2)
    assert.equal((await runAction(r, 'users.save', { create: true, record: { username: 'x', role: 'XEM' } }, tAdmin)).error.code, 'NOT_FOUND');

    // Tạo thêm KE_TOAN thường, KE_TOAN có canUnlock, và XEM qua AuthService cho riêng từng công ty
    const uKt = { username: `kt.${unit.toLowerCase()}`, password: `Kt-${unit}-2026!`, role: 'KE_TOAN', fullName: `Kế toán ${unit}`, canUnlock: false, unitCode: unit };
    const uKtu = { username: `ktu.${unit.toLowerCase()}`, password: `Ktu-${unit}-2026!`, role: 'KE_TOAN', fullName: `Kế toán mở ${unit}`, canUnlock: true, unitCode: unit };
    const uXem = { username: `xem.${unit.toLowerCase()}`, password: `Xem-${unit}-2026!`, role: 'XEM', fullName: `Xem ${unit}`, canUnlock: false, unitCode: unit };
    for (const u of [uKt, uKtu, uXem]) {
      const created = await ctx.svc.auth.saveUser({ record: u, create: true, user: { username: owner.username, role: 'ADMIN' } });
      await ctx.svc.auth.setFirstPassword({ username: u.username, newPassword: u.password, setupCode: created.setupCode });
    }

    // ADMIN cuối cùng đăng nhập được không được hạ quyền hoặc tắt
    const admRow = ctx.store.get('USERS', owner.username);
    await assert.rejects(
      ctx.svc.auth.saveUser({ create: false, record: { username: owner.username, role: 'KE_TOAN', isActive: true }, rowVersion: admRow.row_version, user: { username: owner.username, role: 'ADMIN' } }),
      (e) => e.details && e.details.code === 'E_LAST_ADMIN'
    );

    companies[unit] = { mst: C(unit).mstKey, dbId: ctx.store.databaseId, owner, uKt, uKtu, uXem };
    ctx.detachData();
  }

  // Duyệt qua từng công ty theo đúng chuỗi ĐH → HAKQN → HAK → ĐH (mỗi bước giả lập một tiến trình mở mới AppContext)
  let prevToken = '';
  for (const unit of ['DH', 'HAKQN', 'HAK', 'DH']) {
    currentUnit = unit;
    const selector = makeCtx();
    selector.selectCompany(companies[unit].mst);
    const ctx = makeCtx();
    ctx.open();
    assert.equal((await ctx.bindCompany()).state, 'ok');
    assert.equal(ctx.store.unitCode, unit);
    assert.equal(ctx.store.databaseId, companies[unit].dbId);

    const r = new Router(ctx);
    if (prevToken) {
      const stale = await runAction(r, 'auth.me', {}, prevToken);
      assert.equal(stale.ok, false, 'token công ty/tiến trình trước không dùng được ở công ty sau');
    }

    // Đăng nhập XEM: đọc được, bị chặn ghi/tính/sao lưu/cấu hình
    const tXem = (await runAction(r, 'auth.login', companies[unit].uXem, '')).data.token;
    assert.equal((await runAction(r, 'periods.list', {}, tXem)).ok, true);
    assert.equal((await runAction(r, 'data.backupNow', { note: 'xem' }, tXem)).error.code, 'FORBIDDEN');
    assert.equal((await runAction(r, 'config.save', { items: [] }, tXem)).error.code, 'FORBIDDEN');
    assert.equal((await runAction(r, 'periods.calculate', { contractId: CONTRACT[unit], ...WEEK }, tXem)).error.code, 'FORBIDDEN');

    // Đăng nhập KE_TOAN thường: import/tạo dữ liệu được, bị chặn mở khóa / lưu trữ / cấu hình / khôi phục
    const tKt = (await runAction(r, 'auth.login', companies[unit].uKt, '')).data.token;
    assert.equal((await runAction(r, 'archive.years', {}, tKt)).error.code, 'FORBIDDEN');
    assert.equal((await runAction(r, 'config.save', { items: [] }, tKt)).error.code, 'FORBIDDEN');
    assert.equal((await runAction(r, 'data.restore', { file: 'none.zip', reason: 'no' }, tKt)).error.code, 'FORBIDDEN');

    // Kiểm tra nghiệp vụ + chốt/mở khóa riêng từng công ty ở lượt đầu của công ty đó
    if (!companies[unit].doneCalc) {
      const pvA = await runAction(r, 'import.preview', { importType: 'PHIEU_CAN', filePath: FILE[unit] }, tKt);
      assert.equal(pvA.ok, true, JSON.stringify(pvA.error));
      await runAction(r, 'import.confirm', { batchId: pvA.data.batchId, acceptWarnings: true, clientRequestId: rid() }, tKt);

      const pvF = await runAction(r, 'import.preview', { importType: 'GIAO_NHAN_DAU', contractId: CONTRACT[unit], filePath: FILE[unit] }, tKt);
      assert.equal(pvF.ok, true);
      await runAction(r, 'import.confirm', { batchId: pvF.data.batchId, acceptWarnings: true, clientRequestId: rid() }, tKt);

      const calc = await runAction(r, 'periods.calculate', { contractId: CONTRACT[unit], ...WEEK, reportDate: '2026-09-25', clientRequestId: rid() }, tKt);
      assert.equal(calc.ok, true, JSON.stringify(calc.error));
      const pid = calc.data.period.period_id;

      // XEM không được xác nhận kỳ
      assert.equal((await runAction(r, 'periods.confirm', { periodId: pid, rowVersion: calc.data.period.row_version }, tXem)).error.code, 'FORBIDDEN');
      // KE_TOAN xác nhận, rồi khóa kỳ
      const conf = await runAction(r, 'periods.confirm', { periodId: pid, rowVersion: calc.data.period.row_version }, tKt);
      assert.equal(conf.ok, true, JSON.stringify(conf.error));
      const locked = await runAction(r, 'periods.lock', { periodId: pid, rowVersion: conf.data.row_version }, tKt);
      assert.equal(locked.ok, true, JSON.stringify(locked.error));

      // KE_TOAN không có canUnlock bị chặn unlock; KE_TOAN có canUnlock mở khóa được và ghi audit
      assert.equal((await runAction(r, 'periods.unlock', { periodId: pid, rowVersion: locked.data.row_version, reason: 'thu' }, tKt)).error.code, 'FORBIDDEN');
      const tKtu = (await runAction(r, 'auth.login', companies[unit].uKtu, '')).data.token;
      const unlocked = await runAction(r, 'periods.unlock', { periodId: pid, rowVersion: locked.data.row_version, reason: 'kiem thu canUnlock' }, tKtu);
      assert.equal(unlocked.ok, true, JSON.stringify(unlocked.error));
      await runAction(r, 'periods.lock', { periodId: pid, rowVersion: unlocked.data.row_version }, tKtu);

      companies[unit].doneCalc = true;
      companies[unit].periodId = pid;
    } else {
      // Lượt quay lại ĐH: xác minh kỳ cũ còn nguyên, dữ liệu không bị lẫn của HAKQN/HAK
      const plist = await runAction(r, 'periods.list', {}, tKt);
      assert.equal(plist.data.items.length, 1);
      assert.equal(plist.data.items[0].period_id, companies[unit].periodId);
      assert.equal(plist.data.items[0].contract_id, CONTRACT[unit]);
    }

    const tAdm = (await runAction(r, 'auth.login', companies[unit].owner, '')).data.token;
    const bk = await runAction(r, 'data.backupNow', { note: `verify-${unit}` }, tAdm);
    assert.equal(bk.ok, true);
    prevToken = tAdm;
    ctx.close();
  }
});

test('Đối chiếu Excel, cước, nhiên liệu, kỳ đã chốt, báo cáo thuê & đầu ra MISA TRƯỚC / SAU nâng cấp JSON → SQLite', { skip: !sqliteAvailable() && 'không có SQLite' }, async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-prepost-'));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });

  const expectations = {
    DH: { trips: 77, priceDup: 88900, priceClean: 96900, misaAmount: 140711397, misaVat: 11256912, misaTotal: 151968309 },
    HAKQN: { trips: 326, priceClean: 178000 },
    HAK: { trips: 100, priceClean: 125600 },
  };

  for (const unit of ['DH', 'HAKQN', 'HAK']) {
    const uHome = path.join(home, unit);
    const dataDir = path.join(uHome, 'DATA');
    const ctx = new AppContext({ configFile: path.join(uHome, 'cfg.json'), defaultStorage: 'json', licenseCompany: () => C(unit) });
    await ctx.init({ mode: 'NEW', dataFolder: dataDir, unitCode: unit });
    t.after(() => { try { ctx.close(); } catch {} });

    const a = await ctx.svc.import.preview({ importType: 'PHIEU_CAN', filePath: FILE[unit], user: 'ketoan' });
    await ctx.svc.import.confirm({ batchId: a.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'ketoan' });
    const f = await ctx.svc.import.preview({ importType: 'GIAO_NHAN_DAU', contractId: CONTRACT[unit], filePath: FILE[unit], user: 'ketoan' });
    await ctx.svc.import.confirm({ batchId: f.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'ketoan' });

    let excludeReceiptIds = [];
    if (unit === 'DH') {
      const dup = ctx.store.find('GIAO_NHAN_DAU', (r) => r.receive_date === '2026-09-18' && r.plate_no === '92H-00192' && r.qty_liter === 400);
      assert.equal(dup.length, 2);
      const pvDup = ctx.svc.periods.preview({ contractId: CONTRACT.DH, ...WEEK });
      assert.equal(pvDup.results[0].transportPrice, expectations.DH.priceDup);
      excludeReceiptIds = [dup[1].receipt_id];
    }

    const k = await ctx.svc.periods.calculate({
      contractId: CONTRACT[unit], ...WEEK, excludeReceiptIds, reportDate: '2026-09-25', clientRequestId: rid(), user: { username: 'ketoan', role: 'KE_TOAN' },
    });
    const pid = k.period.period_id;
    assert.equal(k.results[0].tripCount, expectations[unit].trips);
    assert.equal(k.results[0].transportPrice, expectations[unit].priceClean);

    await ctx.svc.periods.confirm({ periodId: pid, rowVersion: ctx.store.get('KY_TINH', pid).row_version, user: { username: 'ketoan', role: 'KE_TOAN' } });
    await ctx.svc.periods.lock({ periodId: pid, rowVersion: ctx.store.get('KY_TINH', pid).row_version, user: { username: 'ketoan', role: 'KE_TOAN' } });

    // Chụp toàn bộ kết quả TRƯỚC nâng cấp
    const pre = {
      dbId: ctx.store.databaseId,
      fp: ctx.store.fingerprint(),
      bkvc: ctx.svc.reports.bkvc({ periodId: pid }),
      pricing: ctx.svc.reports.pricing({ periodId: pid }),
      fuelHandover: ctx.svc.reports.fuelHandover({ periodId: pid }),
      stmt: ctx.svc.reports.reconciliationStatement({ periodId: pid }),
      misa: ctx.svc.reports.misa({ periodId: pid }),
    };

    const misaPrePath = path.join(uHome, `MISA_${unit}_pre.xlsx`);
    await ctx.svc.reports.export({ report: 'MISA', format: 'XLSX', params: { periodId: pid }, targetPath: misaPrePath });
    const pkgPre = await ctx.svc.exchange.exportPackage({ packageType: 'KY_TINH', periodIds: [pid], user: { username: 'ketoan' } });

    if (unit === 'DH') {
      assert.deepEqual(pre.misa.invoices[0].totals, {
        amount: expectations.DH.misaAmount,
        vat: expectations.DH.misaVat,
        total: expectations.DH.misaTotal,
      });
    }

    // Nâng cấp JSON → SQLite
    const mig = await ctx.migrateStorage({ user: ADMIN });
    assert.equal(mig.verified, true);
    assert.equal(ctx.storageKind(), 'sqlite');

    // Kiểm tra dữ liệu SAU nâng cấp
    assert.equal(ctx.store.databaseId, pre.dbId, 'databaseId phải giữ nguyên sau nâng cấp');
    const postFp = ctx.store.fingerprint();
    for (const tbl of Object.keys(pre.fp.perTable)) {
      if (tbl === 'AUDIT_LOG' || tbl === 'EXCHANGE_LOG') continue;
      assert.equal(postFp.perTable[tbl].sha256, pre.fp.perTable[tbl].sha256, `${unit}: bảng ${tbl} khác dữ liệu sau nâng cấp`);
    }

    const post = {
      bkvc: ctx.svc.reports.bkvc({ periodId: pid }),
      pricing: ctx.svc.reports.pricing({ periodId: pid }),
      fuelHandover: ctx.svc.reports.fuelHandover({ periodId: pid }),
      stmt: ctx.svc.reports.reconciliationStatement({ periodId: pid }),
      misa: ctx.svc.reports.misa({ periodId: pid }),
    };
    assert.deepEqual(post.bkvc.totals, pre.bkvc.totals);
    assert.deepEqual(post.pricing.rows, pre.pricing.rows);
    assert.deepEqual(post.fuelHandover.docs, pre.fuelHandover.docs);
    assert.equal(post.stmt.netPayable, pre.stmt.netPayable);
    assert.deepEqual(post.misa.invoices, pre.misa.invoices);

    const misaPostPath = path.join(uHome, `MISA_${unit}_post.xlsx`);
    await ctx.svc.reports.export({ report: 'MISA', format: 'XLSX', params: { periodId: pid }, targetPath: misaPostPath });

    // Đối chiếu từng dòng Excel MISA trước/sau nâng cấp
    const wbPre = new ExcelJS.Workbook(); await wbPre.xlsx.readFile(misaPrePath);
    const wbPost = new ExcelJS.Workbook(); await wbPost.xlsx.readFile(misaPostPath);
    const wsPre = wbPre.worksheets[0]; const wsPost = wbPost.worksheets[0];
    assert.equal(wsPost.rowCount, wsPre.rowCount);
    for (let r = 10; r <= wsPre.rowCount; r++) {
      for (const col of ['A', 'B', 'C', 'E', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S']) {
        assert.equal(cell(wsPost, `${col}${r}`), cell(wsPre, `${col}${r}`), `${unit} MISA ô ${col}${r} lệch sau nâng cấp`);
      }
    }

    // Gói .dgvc xuất sau nâng cấp giữ nguyên contentSha256 so với trước nâng cấp
    const pkgPost = await ctx.svc.exchange.exportPackage({ packageType: 'KY_TINH', periodIds: [pid], user: { username: 'ketoan' } });
    assert.equal(pkgPost.contentSha256, pkgPre.contentSha256, `${unit}: contentSha256 gói .dgvc trước/sau nâng cấp phải khớp`);

    ctx.close();
  }
});
