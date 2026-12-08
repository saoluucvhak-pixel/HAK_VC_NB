'use strict';
/**
 * ZIP đối kháng (P0 audit unzipper/glob, GHSA Zip Slip): file lưu trữ/sao lưu là dữ liệu KHÔNG tin cậy.
 * Bắt buộc: `../`, đường dẫn tuyệt đối, `\`, ổ đĩa, sibling-prefix, trùng tên (hoa/thường), tệp hỏng ⇒ từ chối TRƯỚC khi ghi bất cứ gì ra đĩa;
 * dữ liệu năm lưu trữ hiện có không bị đổi; không có tệp mới ngoài thư mục đích.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { install, ADMIN } = require('./install');
const { ArchiveService } = require('../main/services/ArchiveService');
const { BackupService } = require('../main/services/BackupService');
const { isInside, assertSafeEntries, safeName } = require('../main/services/backupManifest');

const { rawZip, withEvil } = require('./zip-helper');

const listing = (root) => { const out = []; const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); out.push(path.relative(root, p)); if (fs.statSync(p).isDirectory()) walk(p); } }; walk(root); return out.sort(); };

test('isInside: sibling-prefix, chính nó, .. và tuyệt đối', () => {
  assert.equal(isInside('/a/b', '/a/b/x/y'), true);
  assert.equal(isInside('/a/b', '/a/bc/x'), false, 'sibling-prefix không phải bên trong');
  assert.equal(isInside('/a/b', '/a/b'), false);
  assert.equal(isInside('/a/b', '/a/b/../c'), false);
  assert.equal(isInside('/a/b', '/etc/passwd'), false);
});

test('safeName: các dạng tên nguy hiểm', () => {
  for (const bad of ['../x', 'a/../x', '/abs', 'a//b', 'C:/x', 'a\\b', 'a/./b', 'con', 'aux.txt', 'a/', 'tên.', 'a b ', 'a<b']) assert.equal(safeName(bad), false, bad);
  for (const ok of ['tables/PHIEU_CAN/2026.json', 'manifest.json', 'archive-manifest.json', 'a/b/c.txt']) assert.equal(safeName(ok), true, ok);
});

const BAD_ENTRIES = [
  ['../evil.txt', 'leo thư mục'],
  ['tables/../../evil.txt', 'leo thư mục giữa đường'],
  ['/abs-evil.txt', 'đường dẫn tuyệt đối'],
  ['\\\\server\\share\\evil.txt', 'UNC / dấu \\'],
  ['C:/evil.txt', 'ổ đĩa'],
  ['x/../../sibling-evil/f.txt', 'sibling-prefix qua ..'],
  ['con', 'tên Windows dành riêng'],
];

test('assertSafeEntries: từ chối từng dạng entry độc, nhận tên hợp lệ, chặn trùng hoa/thường', () => {
  const root = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'zipadv-')), 'extract');
  for (const [name, why] of BAD_ENTRIES) {
    const z = new AdmZip(rawZip([['ok.txt', Buffer.from('a')], [name, Buffer.from('evil')]]));
    assert.throws(() => assertSafeEntries(z, root), { code: 'INTEGRITY_ERROR' }, `${why}: ${name}`);
  }
  const good = new AdmZip(); good.addFile('a/b.json', Buffer.from('1')); good.addFile('c.json', Buffer.from('2'));
  assert.doesNotThrow(() => assertSafeEntries(good, root));
  const dup = new AdmZip(rawZip([['A.json', Buffer.from('1')], ['a.json', Buffer.from('2')]]));
  assert.throws(() => assertSafeEntries(dup, root), { code: 'INTEGRITY_ERROR' });
});

test('ArchiveService.restoreFile: zip lưu trữ thật + entry độc ⇒ từ chối trước khi giải nén, không ghi ngoài thư mục, dữ liệu cũ nguyên vẹn', async () => {
  const { store, dir } = await install('DH');
  const ar = new ArchiveService(store, { backup: new BackupService(store) });
  const r = await ar.archive({ year: 2026, reason: 'thử zip đối kháng', user: ADMIN });
  const sandbox = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'zipadv-bad-'));
  const archDir = path.join(dir, 'archive/2026'); const before = { dir: listing(dir), arch: listing(archDir) };
  const markers = ['evil.txt', 'abs-evil.txt', 'sibling-evil'].flatMap((n) => [path.join(dir, n), path.join(dir, 'archive', n), path.join(path.dirname(dir), n)]);
  let k = 0;
  for (const [name, why] of BAD_ENTRIES) {
    const bad = path.join(sandbox, `bad-${k++}.zip`); fs.writeFileSync(bad, withEvil(r.zip, [[name, Buffer.from('EVIL')]]));
    await assert.rejects(ar.restoreFile({ file: bad }), { code: 'INTEGRITY_ERROR' }, `${why}: ${name}`);
  }
  const dupFile = path.join(sandbox, 'dup.zip'); const firstName = new AdmZip(r.zip).getEntries().find((e) => !e.isDirectory && e.entryName !== 'archive-manifest.json').entryName;
  fs.writeFileSync(dupFile, withEvil(r.zip, [[firstName.toUpperCase(), Buffer.from('dup')]]));
  await assert.rejects(ar.restoreFile({ file: dupFile }), { code: 'INTEGRITY_ERROR' });
  const trunc = path.join(sandbox, 'trunc.zip'); const raw = fs.readFileSync(r.zip); fs.writeFileSync(trunc, raw.subarray(0, Math.floor(raw.length / 2)));
  await assert.rejects(ar.restoreFile({ file: trunc }), /hỏng|INTEGRITY/i);
  for (const m of markers) assert.equal(fs.existsSync(m), false, `không có tệp độc: ${m}`);
  assert.deepEqual(listing(dir), before.dir, 'thư mục dữ liệu không đổi sau mọi lần từ chối');
  assert.deepEqual(listing(archDir), before.arch, 'năm lưu trữ hiện có nguyên vẹn');
  // zip sạch vẫn nạp được (không chặn nhầm)
  fs.rmSync(archDir, { recursive: true });
  await ar.restoreFile({ file: r.zip });
  assert.ok(fs.existsSync(archDir));
  store.close();
});
