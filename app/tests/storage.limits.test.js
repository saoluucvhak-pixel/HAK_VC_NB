'use strict';
/**
 * PHA 4 / G4 — trần kích thước và chống zip/gzip bomb ở các cửa nhập dữ liệu không tin cậy:
 * gói trao đổi .dgvc (≤ 64 MB, giải nén ≤ 128 MB), sao lưu .zip (≤ 512 MB, ≤ 5.000 entry, giải nén ≤ 1 GB), file nhập Excel/CSV (≤ 100 MB),
 * PID/đường dẫn PowerShell của nhật ký khôi phục. Dùng tệp thưa (sparse) và dữ liệu nén cao — không tạo tệp khổng lồ thật trên đĩa.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const AdmZip = require('adm-zip');
const { ExchangeService } = require('../main/services/ExchangeService');
const { BackupService } = require('../main/services/BackupService');
const { openWorkbook } = require('../main/import/excelReader');
const { processStartMs } = require('../main/repo/RestoreJournal');
const { rawZip } = require('./zip-helper');

const MB = 1024 * 1024;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-limits-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const sparse = (name, bytes) => { const f = path.join(dir, name); const fd = fs.openSync(f, 'w'); fs.ftruncateSync(fd, bytes); fs.closeSync(fd); return f; };
const rejects = (fn, code, re) => { let err; try { fn(); } catch (e) { err = e; } assert.ok(err, 'phải ném lỗi'); assert.equal(err.code, code); if (re) assert.match(err.message, re); };
const rejectsAsync = async (p, code, re) => { let err; try { await p; } catch (e) { err = e; } assert.ok(err, 'phải ném lỗi'); assert.equal(err.code, code); if (re) assert.match(err.message, re); };

test('ExchangeService.read: tệp > 64 MB bị chặn TRƯỚC khi đọc vào RAM', () => {
  const f = sparse('big.dgvc', 64 * MB + 1);
  const orig = fs.readFileSync; let readBig = false;
  fs.readFileSync = function (p, ...a) { if (p === f) readBig = true; return orig.call(this, p, ...a); };
  try { rejects(() => new ExchangeService({}).read(f), 'INTEGRITY_ERROR', /64 MB/); } finally { fs.readFileSync = orig; }
  assert.equal(readBig, false, 'không được readFileSync tệp quá lớn');
});

test('ExchangeService.read: gzip bomb (nén cao, giải nén > 128 MB) bị chặn bằng maxOutputLength', () => {
  const f = path.join(dir, 'bomb.dgvc');
  fs.writeFileSync(f, zlib.gzipSync(Buffer.alloc(130 * MB), { level: 9 })); // ~130 KB trên đĩa
  assert.ok(fs.statSync(f).size < 2 * MB);
  rejects(() => new ExchangeService({}).read(f), 'INTEGRITY_ERROR', /128 MB/);
});

test('ExchangeService.read: gói gzip nhỏ hợp lệ vẫn đọc được (không chặn nhầm)', () => {
  const f = path.join(dir, 'tiny.dgvc'); fs.writeFileSync(f, zlib.gzipSync(Buffer.from('{"header":{"format":"X"}}')));
  rejects(() => new ExchangeService({}).read(f), 'INTEGRITY_ERROR', /Không phải gói DGVC/);
});

test('BackupService.verify: .zip > 512 MB bị chặn trước khi mở', () => {
  const f = sparse('huge.zip', 512 * MB + 1);
  rejects(() => new BackupService({}).verify(f), 'VALIDATION_FAILED', /512 MB/);
});

test('BackupService.verify: > 5.000 entry bị chặn', () => {
  const f = path.join(dir, 'many.zip');
  fs.writeFileSync(f, rawZip(Array.from({ length: 5001 }, (_, i) => [`t/${i}.json`, Buffer.alloc(0)])));
  rejects(() => new BackupService({}).verify(f), 'VALIDATION_FAILED', /5\.000/);
});

test('BackupService.verify: tổng dung lượng giải nén khai báo > 1 GB bị chặn (zip bomb)', () => {
  const z = new AdmZip(); z.addFile('dgvc.db', Buffer.alloc(64 * 1024)); // nén rất nhỏ
  const buf = z.toBuffer(); const i = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  buf.writeUInt32LE(0x7fffffff, i + 24); // kích thước giải nén khai ở central directory ≈ 2 GB
  const f = path.join(dir, 'bomb.zip'); fs.writeFileSync(f, buf);
  assert.ok(buf.length < 1 * MB);
  rejects(() => new BackupService({}).verify(f), 'VALIDATION_FAILED', /1 GB/);
});

for (const kind of require('./install').storageKinds()) {
  test(`Sao lưu ${kind}: vượt giới hạn mở thì giữ bản sao tốt và nguồn`, async (t) => {
    const { install } = require('./install');
    const { store, dir: root } = await install('DH', { kind, withData: false });
    t.after(() => { store.close(); fs.rmSync(root, { recursive: true, force: true }); });
    await store.transaction((tx) => tx.update('CONFIG', 'BACKUP_DAILY_KEEP', { config_value: '1' }));
    let now = new Date(2026, 11, 12);
    const backup = new BackupService(store, { now: () => now });
    const good = await backup.backup({ kind: 'daily' });
    assert.equal(backup.verify(good.file).storageFormat, kind);

    const source = path.join(root, 'subcontract', 'files');
    fs.mkdirSync(source, { recursive: true });
    for (let i = 0; i < 5001; i++) fs.writeFileSync(path.join(source, `${i}.json`), '{}');
    now = new Date(2026, 11, 13);
    await assert.rejects(backup.backup({ kind: 'daily' }), (error) => error.code === 'VALIDATION_FAILED' && /5[.,]000/.test(error.message));
    assert.deepEqual(fs.readdirSync(path.dirname(good.file)), [path.basename(good.file)]);
    assert.equal(backup.verify(good.file).storageFormat, kind);
    assert.equal(fs.readdirSync(source).length, 5001);
  });
}

test('excelReader.openWorkbook: tệp nhập > 100 MB bị chặn trước khi nạp RAM (xlsx và csv)', async () => {
  for (const name of ['big.xlsx', 'big.csv']) {
    const f = sparse(name, 100 * MB + 1);
    const orig = fs.readFileSync; let readBig = false;
    fs.readFileSync = function (p, ...a) { if (p === f) readBig = true; return orig.call(this, p, ...a); };
    try { await rejectsAsync(openWorkbook(f), 'VALIDATION_FAILED', /100 MB/); } finally { fs.readFileSync = orig; }
    assert.equal(readBig, false);
  }
});

test('excelReader.openWorkbook: CSV nhỏ vẫn đọc bình thường', async () => {
  const f = path.join(dir, 'ok.csv'); fs.writeFileSync(f, 'a,b\n1,2\n');
  const wb = await openWorkbook(f); assert.deepEqual(wb.rows('CSV'), [['a', 'b'], ['1', '2']]);
});

test('RestoreJournal.processStartMs: PID không hợp lệ → null, không chạy tiến trình nào', () => {
  let ran = 0; const run = () => { ran++; return ''; };
  for (const bad of [0, -1, 1.5, NaN, '12', null, undefined, '1; calc', Infinity]) assert.equal(processStartMs(bad, { platform: 'win32', execFileSync: run }), null, String(bad));
  assert.equal(ran, 0);
});

test('RestoreJournal.processStartMs (Windows, mô phỏng): gọi powershell.exe bằng đường dẫn tuyệt đối trong %SystemRoot%', () => {
  let called;
  const t = processStartMs(4242, { platform: 'win32', env: { SystemRoot: 'C:\\Windows' }, execFileSync: (exe, args) => { called = { exe, args }; return '2026-12-07T01:00:00.0000000Z\r\n'; } });
  assert.equal(t, Date.parse('2026-12-07T01:00:00Z'));
  assert.match(called.exe, /^C:\\Windows[\\/]System32[\\/]WindowsPowerShell[\\/]v1\.0[\\/]powershell\.exe$/);
  assert.ok(path.win32.isAbsolute(called.exe));
  assert.ok(called.args.join(' ').includes('Get-Process -Id 4242'));
});

test('RestoreJournal.processStartMs: Linux giữ nguyên hành vi (tiến trình hiện tại có thời điểm bắt đầu hợp lý)', { skip: process.platform !== 'linux' }, () => {
  const t = processStartMs(process.pid);
  assert.ok(Number.isFinite(t) && t <= Date.now() && t > Date.now() - 24 * 3600 * 1000 * 365);
});
