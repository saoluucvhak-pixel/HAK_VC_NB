'use strict';
/** PHA 4 / G4 — gia cố lưu trữ: changeFolder chặn SQLite → vùng đồng bộ / thiếu quyền ghi TRƯỚC khi sao lưu & đóng kho; thống kê dung lượng; checkpoint WAL. Cả JSON và SQLite. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppContext } = require('../main/app/AppContext');
const { Router } = require('../main/api/router');
const { sqliteAvailable } = require('../main/repo/SqliteStore');

const PW = 'HakGroup2026'; const ADMIN = 'phuthuy.apple@gmail.com';
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-hard-${p}-`));
async function boot(kind) {
  const home = tmp(kind);
  const ctx = new AppContext({ configFile: path.join(home, 'c.json'), documentsDir: home, defaultStorage: kind });
  const r = new Router(ctx);
  await ctx.init({ dataFolder: path.join(home, 'DATA'), unitCode: 'DH' });
  const t = (await r.handle('auth.setFirstPassword', { username: ADMIN, newPassword: PW })).data.token;
  return { ctx, home, call: (a, p = {}) => r.handle(a, p, t) };
}
const nBackups = (ctx) => { const d = path.join(ctx.store.root, 'backups', 'safety'); try { return fs.readdirSync(d).length; } catch { return 0; } };
const nChangeFolderAudit = (ctx) => ctx.store.all('AUDIT_LOG').filter((a) => a.action === 'CHANGE_FOLDER').length;

for (const kind of ['json', 'sqlite']) {
  const skip = kind === 'sqlite' && !sqliteAvailable() && 'không có node:sqlite';

  test(`[${kind}] changeFolder: thư mục đích có cha là TỆP → từ chối sớm, chưa sao lưu / ghi nhật ký, kho vẫn mở`, { skip }, async () => {
    const s = await boot(kind); const old = s.ctx.store.root;
    const file = path.join(s.home, 'la-mot-tep'); fs.writeFileSync(file, 'x');
    const b0 = nBackups(s.ctx); const a0 = nChangeFolderAudit(s.ctx);
    const r = await s.call('data.changeFolder', { newFolder: path.join(file, 'DATA2') });
    assert.equal(r.ok, false); assert.equal(r.error.code, 'STORAGE_ERROR');
    assert.equal(nBackups(s.ctx), b0, 'chưa tạo bản sao lưu an toàn'); assert.equal(nChangeFolderAudit(s.ctx), a0, 'chưa ghi nhật ký');
    assert.equal(s.ctx.store.root, old); assert.equal(s.ctx.readConfig().dataFolder, old);
    assert.equal((await s.call('routes.list', {})).ok, true, 'kho vẫn mở');
    s.ctx.close();
  });

  test(`[${kind}] changeFolder: không ghi được vào thư mục đích (giả lập EACCES) → từ chối trước khi sao lưu`, { skip }, async () => {
    const s = await boot(kind);
    const b0 = nBackups(s.ctx); const orig = fs.writeFileSync;
    fs.writeFileSync = function (p, ...a) { if (String(p).includes('.dgvc-probe-')) { const e = new Error('EACCES'); e.code = 'EACCES'; throw e; } return orig.call(this, p, ...a); };
    let r; try { r = await s.call('data.changeFolder', { newFolder: path.join(s.home, 'RO', 'DATA2') }); } finally { fs.writeFileSync = orig; }
    assert.equal(r.ok, false); assert.equal(r.error.code, 'STORAGE_ERROR'); assert.match(r.error.message, /Không ghi được/);
    assert.equal(nBackups(s.ctx), b0); assert.equal(nChangeFolderAudit(s.ctx), 0);
    assert.equal((await s.call('routes.list', {})).ok, true);
    s.ctx.close();
  });

  test(`[${kind}] changeFolder: vùng đồng bộ đám mây / ổ mạng — ${kind === 'sqlite' ? 'SQLite bị chặn, kho nguyên vẹn' : 'kho JSON vẫn được phép (như cũ)'}`, { skip }, async () => {
    const s = await boot(kind); const old = s.ctx.store.root; const b0 = nBackups(s.ctx);
    const target = path.join(s.home, 'OneDrive', 'DGVC');
    const r = await s.call('data.changeFolder', { newFolder: target });
    if (kind === 'sqlite') {
      assert.equal(r.ok, false); assert.equal(r.error.code, 'BUSINESS_RULE'); assert.equal(r.error.details && r.error.details.code, 'E_STORAGE_BLOCKED'); assert.match(r.error.message, /ONEDRIVE/);
      assert.equal(fs.existsSync(target), false, 'không tạo thư mục đích'); assert.equal(nBackups(s.ctx), b0, 'chưa sao lưu'); assert.equal(s.ctx.store.root, old); assert.equal(nChangeFolderAudit(s.ctx), 0);
      assert.equal((await s.call('routes.list', {})).ok, true);
      const net = await s.call('data.changeFolder', { newFolder: '\\\\may-chu\\chia-se\\DGVC' }); assert.equal(net.ok, false); assert.equal(net.error.code, 'BUSINESS_RULE');
    } else {
      assert.equal(r.ok, true, JSON.stringify(r.error)); assert.ok(s.ctx.store.root.toLowerCase().includes('onedrive'));
    }
    s.ctx.close();
  });

  test(`[${kind}] storage.stats: dung lượng + số dòng PHIEU_CAN / AUDIT_LOG + gợi ý lưu trữ theo năm`, { skip }, async () => {
    const s = await boot(kind);
    const r = await s.call('storage.stats', {}); assert.equal(r.ok, true, JSON.stringify(r.error));
    const d = r.data;
    assert.equal(d.storage, kind); assert.ok(d.dbBytes > 0); assert.equal(typeof d.walBytes, 'number');
    assert.equal(d.phieuCanRows, s.ctx.store.all('PHIEU_CAN').length); assert.equal(d.auditLogRows, s.ctx.store.all('AUDIT_LOG').length);
    assert.ok(d.thresholds.phieuCanRows > 0); assert.equal(d.suggestArchive, false); assert.deepEqual(d.reasons, []);
    // vượt ngưỡng → gợi ý
    const real = s.ctx.store.storageStats.bind(s.ctx.store);
    s.ctx.store.storageStats = () => ({ ...real(), phieuCanRows: 250000, walBytes: 100 * 1024 * 1024 });
    const big = await s.call('storage.stats', {}); assert.equal(big.data.suggestArchive, true); assert.deepEqual(big.data.reasons, ['PHIEU_CAN_ROWS', 'WAL_BYTES']);
    s.ctx.close();
  });
}

test('SQLite: giao dịch lớn khi -wal > 16 MB → PASSIVE checkpoint (WAL co lại); giao dịch nhỏ không đụng', { skip: !sqliteAvailable() && 'không có node:sqlite' }, async () => {
  const s = await boot('sqlite'); const st = s.ctx.store;
  const calls = [];
  const realExec = st.db.exec.bind(st.db);
  st.db.exec = (sql) => { if (/wal_checkpoint/.test(sql)) calls.push(sql); return realExec(sql); };
  // giao dịch nhỏ: không checkpoint
  await st.transaction((tx) => tx.audit('T_NHO', 'DATA', 'x'), { user: 'test' });
  assert.equal(calls.length, 0);
  // làm WAL phình > 16 MB bằng ghi lớn (dòng AUDIT_LOG có chuỗi dài), giao dịch ≥ 2000 dòng → kiểm tra WAL ngay
  const wal = path.join(st.root, 'dgvc.sqlite-wal'); st.db.exec('PRAGMA wal_autocheckpoint=0');
  const blob = 'x'.repeat(20000);
  await st.transaction((tx) => { for (let i = 0; i < 2100; i++) tx.audit('T_LON', 'DATA', `r${i}`, null, { blob }); }, { user: 'test' });
  assert.ok(calls.some((c) => /PASSIVE/.test(c)), `phải checkpoint PASSIVE sau giao dịch lớn (WAL ${fs.existsSync(wal) ? fs.statSync(wal).size : 0})`);
  assert.ok(!calls.some((c) => /TRUNCATE|RESTART|FULL/.test(c)), 'không dùng chế độ chặn');
  const stats = st.storageStats(); assert.ok(stats.auditLogRows >= 2100);
  s.ctx.close();
});
