'use strict';
// Hồi quy trên MÃ ĐÃ ĐÓNG GÓI trong EXE cuối (không cần giấy phép): cài EXE cô lập → trích app.asar → chứng minh mã sản phẩm trong EXE
// trùng từng tệp với mã nguồn đã kiểm thử → chạy bộ kiểm thử các đường bị ảnh hưởng NGAY TRÊN mã đã trích (Windows thật).
// Dùng: node tests/e2e/final-regression.cjs --candidate <EXE> [--expect-sha256 <hex>] [--out <dir>]   (hoặc --asar <app.asar> để thử cục bộ)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const asar = require('@electron/asar');

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const CAND = arg('candidate'); const ASAR = arg('asar'); const EXPECT = (arg('expect-sha256') || '').toLowerCase();
const OUT = path.resolve(arg('out') || path.join(os.tmpdir(), `dgvc-final-regression-${Date.now()}`));
const APP = path.resolve(__dirname, '..', '..');
const results = []; const record = (name, pass, detail = '') => { results.push({ name, pass, detail: String(detail).slice(0, 1500), at: new Date().toISOString() }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + String(detail).slice(0, 300) : ''}`); };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const TESTS = [
  'renderer.ls-scope', 'company.registry', 'company.profile', 'storage.default', 'storage.fault-injection', 'storage.migrate.crash',
  'auth.first-admin-race', 'auth.fixes182', 'auth.setupcode', 'auth.login-mode', 'auth.machine-lock', 'auth.reset-by-license', 'install-admin',
  'config.lkg-recovery', 'g0.ownership-volume-tombstone', 'init.rollback-race', 'tc58.onboarding-crash', 'tc63.auth-migration-crash',
  'restore.pid-reuse', 'backup.restore-journal', 'restore.windows-phases', 'backup.restorefile', 'backup.lifecycle', 'store.file-lock',
  'licensing.clock-and-renewal', 'hak-channel', 'security.ipc-matrix',
];

function walk(dir, base = dir, out = new Map()) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out); else out.set(path.relative(base, p).split(path.sep).join('/'), p);
  }
  return out;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let archive = ASAR;
  if (CAND) {
    const h = sha(fs.readFileSync(CAND));
    record('SHA-256 EXE cuối đúng giá trị đã chốt', !EXPECT || h === EXPECT, `actual=${h}`);
    if (EXPECT && h !== EXPECT) process.exit(1);
    const installDir = path.join(OUT, 'installed');
    const r = cp.spawnSync(CAND, ['/S', '/ACCEPTANCE', `/D=${installDir}`], { windowsHide: true, encoding: 'utf8', timeout: 240000 });
    record('Cài đặt cô lập EXE cuối (silent)', !r.error && r.status === 0 && fs.existsSync(path.join(installDir, 'DGVC.exe')), r.error ? r.error.message : `exit=${r.status}`);
    archive = path.join(installDir, 'resources', 'app.asar');
  }
  if (!archive || !fs.existsSync(archive)) { record('Có app.asar để kiểm', false, archive || 'thiếu --candidate/--asar'); return finish(); }

  const shipped = path.join(OUT, 'shipped', 'app');
  fs.rmSync(path.join(OUT, 'shipped'), { recursive: true, force: true });
  asar.uncacheAll(); asar.extractAll(archive, shipped);

  // 1) Mã trong EXE == mã nguồn đã kiểm thử (từng tệp main/renderer/shared)
  const bad = [];
  for (const top of ['main', 'renderer', 'shared']) {
    const want = walk(path.join(APP, top), APP); for (const k of [...want.keys()]) if (/\.test\.js$/.test(k)) want.delete(k);
    const got = fs.existsSync(path.join(shipped, top)) ? walk(path.join(shipped, top), shipped) : new Map();
    for (const [k, p] of want) { if (!got.has(k)) bad.push(`thiếu trong EXE: ${k}`); else if (sha(fs.readFileSync(p)) !== sha(fs.readFileSync(got.get(k)))) bad.push(`khác nội dung: ${k}`); }
    for (const k of got.keys()) if (!want.has(k)) bad.push(`thừa trong EXE: ${k}`);
  }
  record('Mã main/renderer/shared trong EXE trùng từng tệp với mã nguồn đã kiểm thử', bad.length === 0, bad.slice(0, 8).join('; '));
  const pkgS = JSON.parse(fs.readFileSync(path.join(shipped, 'package.json'), 'utf8')); const pkgR = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));
  record('Phiên bản trong EXE = 1.13.0 và trùng package.json nguồn', pkgS.version === '1.13.0' && pkgS.version === pkgR.version, pkgS.version);

  // 2) Dựng cây kiểm thử quanh mã đã trích (tests + node_modules của nguồn nếu asar không có)
  fs.cpSync(path.join(APP, 'tests'), path.join(shipped, 'tests'), { recursive: true });
  if (!fs.existsSync(path.join(shipped, 'node_modules'))) fs.symlinkSync(path.join(APP, 'node_modules'), path.join(shipped, 'node_modules'), 'junction');
  for (const extra of ['data_seed', 'build']) if (!fs.existsSync(path.join(shipped, extra)) && fs.existsSync(path.join(APP, extra))) fs.cpSync(path.join(APP, extra), path.join(shipped, extra), { recursive: true });

  // 3) Chạy hồi quy trên mã đã trích
  const files = TESTS.map((t) => path.join('tests', `${t}.test.js`)).filter((f) => fs.existsSync(path.join(shipped, f)));
  const missing = TESTS.filter((t) => !fs.existsSync(path.join(shipped, 'tests', `${t}.test.js`)));
  record('Đủ tệp kiểm thử hồi quy', missing.length === 0, missing.join(', '));
  const run = cp.spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...files], { cwd: shipped, encoding: 'utf8', timeout: 25 * 60000, env: { ...process.env, NODE_NO_WARNINGS: '1' }, maxBuffer: 64 * 1024 * 1024 });
  const text = `${run.stdout || ''}\n${run.stderr || ''}`;
  fs.writeFileSync(path.join(OUT, 'regression.log'), text);
  const num = (k) => Number((text.match(new RegExp(`^# ${k} (\\d+)`, 'm')) || [])[1] || 0);
  const failed = [...text.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const lines = text.split(/\r?\n/); const errs = [];
  lines.forEach((l, i) => { if (/^\s*not ok \d+ - /.test(l) && errs.length < 3) errs.push(`${l.trim().slice(0, 90)} => ${lines.slice(i + 1, i + 24).filter((x) => /error|expected|actual|code:|ENOTEMPTY|EBUSY|EPERM|ENOENT|at /i.test(x)).map((x) => x.trim()).join(' | ').slice(0, 900)}`); });
  record(`Hồi quy trên mã đã đóng gói: ${files.length} tệp, ${num('tests')} test, ${num('pass')} đạt, ${num('fail')} lỗi, ${num('skipped')} bỏ qua`, run.status === 0 && num('fail') === 0 && num('tests') > 0, (errs.length ? errs : failed).slice(0, 6).join(' ¦ ') || `exit=${run.status}`);
  // 4) Giao diện trên Windows cách ly: mã đóng gói + chính DGVC.exe đã cài (không giấy phép production)
  if (CAND) {
    const ui = cp.spawnSync(process.execPath, [path.join(shipped, 'tests', 'e2e', 'final-ui.cjs'), '--shipped', shipped, '--exe', path.join(OUT, 'installed', 'DGVC.exe'), '--out', path.join(OUT, 'ui')], { cwd: shipped, encoding: 'utf8', timeout: 12 * 60000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NODE_PATH: path.join(APP, 'node_modules') } });
    fs.writeFileSync(path.join(OUT, 'ui.log'), `${ui.stdout || ''}\n${ui.stderr || ''}`);
    let ur = null; try { ur = JSON.parse(fs.readFileSync(path.join(OUT, 'ui', 'ui-results.json'), 'utf8')); } catch { /* không có */ }
    if (!ur) record('Kiểm tra giao diện Windows cách ly', false, `không có kết quả; exit=${ui.status}; ${(ui.stderr || '').slice(-400)}`);
    else for (const r of ur.results) record(`UI ${r.name}`, r.pass, r.detail);
  }
  finish();
})().catch((e) => { record('LỖI HARNESS', false, e && e.stack || e); finish(); });

function finish() {
  const ok = results.every((r) => r.pass);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ complete: true, ok, results }, null, 2));
  console.log(JSON.stringify({ ok, out: OUT }));
  process.exitCode = ok ? 0 : 1;
}
