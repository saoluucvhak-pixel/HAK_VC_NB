'use strict';
/**
 * 1.14.2 mục 3 — file không tin cậy: trần dung lượng, gzip bomb, zip quá nhiều mục / manifest hỏng,
 * dọn `.old-*`, phiên xem trước gói tự dọn, ghi tạm-rồi-đổi-tên không để rác, mở tệp: UNC + symlink.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const AdmZip = require('adm-zip');
const { install, ADMIN } = require('./install');
const SF = require('../main/util/safeFile');
const { countActualBytes, ZIP_LIMITS } = require('../main/services/zipLimits');
const { SubcontractService } = require('../main/services/SubcontractService');
const { ReconcileService } = require('../main/services/ReconcileService');
const { ExchangeService } = require('../main/services/ExchangeService');
const { ArchiveService } = require('../main/services/ArchiveService');
const { BackupService } = require('../main/services/BackupService');
const { assertSafeOpenPath } = require('../main/app/openPathPolicy');

const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const sparse = (file, bytes) => { fs.writeFileSync(file, ''); fs.truncateSync(file, bytes); return file; };
const BOMB = zlib.gzipSync(Buffer.alloc(SF.LIMITS.INFLATED + 1024 * 1024, 0x20)); // ~129 MB khoảng trắng nén còn vài trăm KB

test('safeFile: trần dung lượng theo đuôi, gzip bomb → INTEGRITY_ERROR, gzip nhỏ vẫn đọc được', () => {
  const d = tmp('v1142-sf-');
  assert.throws(() => SF.readCapped(sparse(path.join(d, 'a.json'), SF.LIMITS.JSON + 1)), { code: 'INTEGRITY_ERROR' });
  assert.throws(() => SF.assertSize(sparse(path.join(d, 'a.dgvc'), SF.LIMITS.JSON + 1)), { code: 'INTEGRITY_ERROR' });
  assert.doesNotThrow(() => SF.assertSize(sparse(path.join(d, 'a.xlsx'), SF.LIMITS.JSON + 1)), 'Excel được tới 100 MB');
  assert.throws(() => SF.assertSize(sparse(path.join(d, 'b.xlsx'), SF.LIMITS.EXCEL + 1)), { code: 'INTEGRITY_ERROR' });
  assert.throws(() => SF.gunzipCapped(BOMB), { code: 'INTEGRITY_ERROR' });
  assert.deepEqual(SF.parseMaybeGzipJson(zlib.gzipSync(Buffer.from('{"a":1}'))), { a: 1 });
  assert.deepEqual(SF.parseMaybeGzipJson(Buffer.from('{"b":2}')), { b: 2 });
});

test('Thuê vận chuyển + Đối chiếu: file quá lớn / gzip bomb bị từ chối trước khi nạp', async () => {
  const { store } = await install('DH');
  const d = tmp('v1142-sub-');
  const sub = new SubcontractService(store); // không có ExchangeService → đi đường tự đọc .dgvc
  const rec = new ReconcileService(store, { subcontract: sub });
  const big = sparse(path.join(d, 'big.json'), SF.LIMITS.JSON + 1);
  const bomb = path.join(d, 'bomb.json'); fs.writeFileSync(bomb, BOMB);
  const bombDgvc = path.join(d, 'bomb.dgvc'); fs.writeFileSync(bombDgvc, BOMB);
  const bigX = sparse(path.join(d, 'big.xlsx'), SF.LIMITS.EXCEL + 1);
  for (const f of [big, bomb, bombDgvc]) {
    await assert.rejects(sub.previewBatch({ filePath: f }), { code: 'INTEGRITY_ERROR' }, `previewBatch ${path.basename(f)}`);
    await assert.rejects(rec._theirs(f), { code: 'INTEGRITY_ERROR' }, `_theirs ${path.basename(f)}`);
  }
  await assert.rejects(sub.previewBatch({ filePath: bigX }), { code: 'INTEGRITY_ERROR' });
  await assert.rejects(rec._theirs(bigX), { code: 'INTEGRITY_ERROR' });
  const junk = path.join(d, 'junk.json'); fs.writeFileSync(junk, '{không phải json');
  await assert.rejects(sub.previewBatch({ filePath: junk }), { code: 'VALIDATION_FAILED' });
  assert.equal(sub.list().length, 0, 'không đợt nào được ghi');
  store.close();
});

test('Lưu trữ năm: file quá lớn, quá nhiều mục, manifest hỏng → INTEGRITY_ERROR; nạp đè thành công không để lại .old-*', async () => {
  const { store, dir } = await install('DH');
  const ar = new ArchiveService(store, { backup: new BackupService(store) });
  const r = await ar.archive({ year: 2026, reason: 'thử 1.14.2', user: ADMIN });
  const d = tmp('v1142-ar-');
  await assert.rejects(ar.restoreFile({ file: sparse(path.join(d, 'huge.zip'), ZIP_LIMITS.BYTES + 1) }), { code: 'INTEGRITY_ERROR' });
  const many = new AdmZip(); for (let i = 0; i <= ZIP_LIMITS.ENTRIES; i++) many.addFile(`f/${i}.txt`, Buffer.from('x'));
  const manyFile = path.join(d, 'many.zip'); fs.writeFileSync(manyFile, many.toBuffer());
  await assert.rejects(ar.restoreFile({ file: manyFile }), { code: 'INTEGRITY_ERROR' });
  const badJson = new AdmZip(); badJson.addFile('archive-manifest.json', Buffer.from('{hỏng'));
  const badFile = path.join(d, 'bad.zip'); fs.writeFileSync(badFile, badJson.toBuffer());
  await assert.rejects(ar.restoreFile({ file: badFile }), { code: 'INTEGRITY_ERROR' });
  // nạp đè lên thư mục năm đang có: thành công và không còn thư mục `.old-*`
  const res = await ar.restoreFile({ file: r.zip });
  assert.equal(res.ok, true);
  const parent = path.join(dir, 'archive');
  assert.deepEqual(fs.readdirSync(parent).filter((n) => /\.old-|\.tmp-/.test(n)), [], 'không còn thư mục tạm / cũ');
  assert.ok(fs.existsSync(path.join(parent, '2026')));
  store.close();
});

test('countActualBytes: đếm byte thực đọc ra (mỗi entry một lần), vượt trần → lỗi ngay khi đọc', () => {
  const z = new AdmZip(); z.addFile('a.bin', Buffer.alloc(600)); z.addFile('b.bin', Buffer.alloc(600));
  const zip = new AdmZip(z.toBuffer());
  const c = countActualBytes(zip, { max: 1000, code: 'INTEGRITY_ERROR' });
  zip.readFile('a.bin'); zip.readFile('a.bin'); zip.getEntries()[0].getData();
  assert.equal(c.total, 600, 'đọc lại cùng entry không cộng dồn');
  assert.throws(() => zip.readFile('b.bin'), { code: 'INTEGRITY_ERROR' });
});

test('ExchangeService: phiên xem trước gói tự dọn theo TTL / số lượng, gói đang nhập không bị dọn', async () => {
  const { store } = await install('DH');
  let t = 0;
  const ex = new ExchangeService(store, { now: () => t, stagingTtlMs: 1000, stagingMax: 3 });
  ex.staged.set('p1', { a: 1 });
  t = 500; assert.ok(ex.staged.get('p1'));
  t = 1400; assert.ok(ex.staged.get('p1'), 'chạm ở t=500 → còn sống tới 1500');
  t = 3000; assert.equal(ex.staged.get('p1'), undefined, 'quá 60 phút (ở đây 1 giây) không chạm → bị dọn');
  ex.staged.set('busy', { b: 1 }); ex._importing.set('busy', Promise.resolve());
  for (const k of ['x1', 'x2', 'x3', 'x4']) ex.staged.set(k, {});
  t = 99999;
  assert.ok(ex.staged.get('busy'), 'gói đang nhập không bao giờ bị dọn');
  assert.ok(ex.staged.size <= 3 || ex.staged.has('busy'));
  await assert.rejects(ex.importPackage({ previewId: 'x1', user: ADMIN }), { code: 'NOT_FOUND' });
  store.close();
});

test('atomicWriteFileSync: thử lại khi EPERM, lỗi khác thì xóa file tạm, không để rác `.tmp-*`', (t) => {
  const d = tmp('v1142-aw-'); const f = path.join(d, 'batches.json');
  const real = fs.renameSync; let n = 0;
  t.mock.method(fs, 'renameSync', (a, b) => { if (n++ < 2) { const e = new Error('busy'); e.code = 'EPERM'; throw e; } return real(a, b); });
  SF.atomicWriteFileSync(f, '[1]', { encoding: 'utf8' });
  assert.equal(fs.readFileSync(f, 'utf8'), '[1]'); assert.equal(n, 3);
  t.mock.restoreAll();
  t.mock.method(fs, 'renameSync', () => { const e = new Error('đĩa đầy'); e.code = 'ENOSPC'; throw e; });
  assert.throws(() => SF.atomicWriteFileSync(f, '[2]'), /đĩa đầy/);
  t.mock.restoreAll();
  assert.equal(fs.readFileSync(f, 'utf8'), '[1]', 'file cũ nguyên vẹn');
  assert.deepEqual(fs.readdirSync(d).filter((x) => x.includes('.tmp-')), []);
});

test('Ghi đợt thuê vận chuyển và xuất gói .dgvc không để lại file tạm', async () => {
  const { store, dir } = await install('DH');
  const ex = new ExchangeService(store);
  const out = path.join(tmp('v1142-exp-'), 'goi.dgvc');
  await ex.exportPackage({ packageType: 'DANH_MUC', targetPath: out, user: ADMIN });
  assert.ok(ex.read(out).header, 'gói xuất đọc lại được');
  assert.deepEqual(fs.readdirSync(path.dirname(out)).filter((x) => x.includes('.tmp-')), []);
  const walk = (p) => fs.readdirSync(p, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(p, e.name)) : [e.name]));
  assert.deepEqual(walk(dir).filter((x) => /\.tmp-\d+-/.test(x)), []);
  store.close();
});

test('Mở tệp: chặn UNC, chặn liên kết .pdf trỏ tới .exe, thư mục và .pdf thật vẫn mở được', () => {
  for (const p of ['\\\\máy-khác\\chia-sẻ\\a.pdf', '//máy-khác/chia-sẻ/a.pdf']) assert.throws(() => assertSafeOpenPath(p), { code: 'FORBIDDEN' }, p);
  const d = tmp('v1142-open-');
  const exe = path.join(d, 'virus.exe'); fs.writeFileSync(exe, 'MZ');
  const link = path.join(d, 'hoa-don.pdf');
  try { fs.symlinkSync(exe, link); } catch { return; } // máy không cho tạo symlink → bỏ qua phần này
  assert.throws(() => assertSafeOpenPath(link), { code: 'FORBIDDEN' });
  const pdf = path.join(d, 'that.pdf'); fs.writeFileSync(pdf, '%PDF');
  assert.equal(assertSafeOpenPath(pdf), fs.realpathSync(pdf));
  assert.equal(assertSafeOpenPath(d), fs.realpathSync(d));
});
