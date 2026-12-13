'use strict';
/** Pha 5 — độ tin cậy/bảo mật Electron: lệnh tự cập nhật Windows (không nội suy đường dẫn), PDF/in qua tệp tạm, khóa quyền/webview, CSV chống công thức.
 *  Linux: kiểm bằng stub/sinh lệnh — CHƯA chạy trên Windows thật. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildWindowsUpdateLaunch, SCRIPT, startWindowsUpdate } = require('../main/electron/selfUpdate');
const { withHtmlWindow } = require('../main/electron/htmlWindow');
const { electronPdfRenderer } = require('../main/reports/pdf');
const { lockWebContents, lockSessionPermissions, lockAllWebContents } = require('../main/electron/windowSecurity');
const { toCsv } = require('../main/reports/csvExport');

const decode = (args) => Buffer.from(args[args.indexOf('-EncodedCommand') + 1], 'base64').toString('utf16le');

test('tự cập nhật: PowerShell tuyệt đối, kịch bản cố định, đường dẫn độc hại chỉ nằm trong biến môi trường', async () => {
  const nasty = ['C:\\Users\\A & B\\AppData\\Local\\Temp\\dgvc-update\\DGVC Setup 1.14.0.exe', "C:\\x\\a%PATH%^b'c;calc.exe\\setup.exe", 'C:\\a"b&whoami\\s.exe', "C:\\O'Brien (x86)\\s.exe"];
  for (const f of nasty) {
    const l = buildWindowsUpdateLaunch(f, { parentPid: 4321, env: { SystemRoot: 'C:\\Windows' } });
    assert.equal(l.command, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
    assert.ok(!/cmd\.exe|ping/i.test(l.command + l.args.join(' ')));
    const script = decode(l.args);
    assert.equal(script, SCRIPT);
    assert.match(script, /\$parent\.WaitForExit\(45000\)/);
    assert.match(script, /exit 75/);
    assert.match(script, /exit \$installer.ExitCode/);
    assert.match(script, /-ArgumentList @\('\/S', '\/MODE=update', '\/RELAUNCH'\)/);
    for (const part of [f, ...f.split('\\').filter((x) => x.length > 3)]) assert.ok(!script.includes(part) && !l.args.join(' ').includes(part), `đường dẫn lọt vào lệnh: ${part}`);
    assert.equal(l.options.env.DGVC_SETUP_FILE, f);
    assert.equal(l.options.env.DGVC_PARENT_PID, '4321');
    assert.equal(l.options.windowsHide, true);
  }
  assert.throws(() => buildWindowsUpdateLaunch('a\r\nb.exe'), /không hợp lệ/);
  assert.throws(() => buildWindowsUpdateLaunch(''), /không hợp lệ/);
  assert.throws(() => buildWindowsUpdateLaunch('setup.exe', { parentPid: 0 }), /PID/);
  const file = 'C:\\a b\\s.exe';
  await startWindowsUpdate(file, { parentPid: 4321 }, async (command, args, options) => {
    assert.equal(options.env.DGVC_UPDATE_POWERSHELL, command);
    assert.equal(options.env.DGVC_SETUP_FILE, file);
    assert.equal(Buffer.from(options.env.DGVC_UPDATE_SCRIPT, 'base64').toString('utf16le'), SCRIPT);
    assert.match(decode(args), /Start-Process -FilePath \$env:DGVC_UPDATE_POWERSHELL -WindowStyle Hidden/);
    assert.ok(!decode(args).includes(file));
  });
  await assert.rejects(startWindowsUpdate(file, { parentPid: 4321 }, async () => { throw new Error('PowerShell'); }), /PowerShell/);
});

function fakeWindowClass(log, { failLoad = false } = {}) {
  return class FakeWin {
    constructor(opts) { this.opts = opts; this.destroyed = false; this.handlers = {}; log.created.push(this);
      this.webContents = { setWindowOpenHandler: (f) => { this.openHandler = f; }, on: (n, f) => { this.handlers[n] = f; }, printToPDF: async () => Buffer.from('%PDF-fake') }; }
    async loadFile(f) { this.file = f; this.content = fs.readFileSync(f, 'utf8'); log.seenFiles.push(f); if (failLoad) throw new Error('nạp lỗi'); }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; }
  };
}

test('PDF/in HTML > 2.5 MB: ghi tệp tạm + loadFile, khóa cửa sổ, luôn destroy và xóa tệp tạm', async () => {
  const log = { created: [], seenFiles: [] };
  const html = `<html><body>${'x'.repeat(2.7 * 1024 * 1024)}</body></html>`;
  const pdf = await electronPdfRenderer(fakeWindowClass(log))(html, { landscape: true });
  assert.equal(pdf.toString(), '%PDF-fake');
  const w = log.created[0];
  assert.equal(w.destroyed, true);
  assert.equal(w.content.length, html.length, 'toàn bộ HTML lớn được nạp (không bị cắt như data: URL)');
  assert.ok(!fs.existsSync(w.file) && !fs.existsSync(path.dirname(w.file)), 'tệp tạm đã xóa');
  assert.deepEqual(w.openHandler(), { action: 'deny' });
  let prevented = 0; w.handlers['will-navigate']({ preventDefault() { prevented++; } }); w.handlers['will-attach-webview']({ preventDefault() { prevented++; } });
  assert.equal(prevented, 2);
  assert.equal(w.opts.webPreferences.sandbox, true); assert.equal(w.opts.webPreferences.javascript, false);
});

test('nạp lỗi hoặc hàm xử lý ném lỗi: vẫn destroy cửa sổ và xóa tệp tạm', async () => {
  const log = { created: [], seenFiles: [] };
  await assert.rejects(withHtmlWindow(fakeWindowClass(log, { failLoad: true }), '<p>a</p>', async () => 1), /nạp lỗi/);
  assert.ok(log.created[0].destroyed && !fs.existsSync(log.seenFiles[0]));
  const log2 = { created: [], seenFiles: [] };
  await assert.rejects(withHtmlWindow(fakeWindowClass(log2), '<p>a</p>', async () => { throw new Error('in lỗi'); }), /in lỗi/);
  assert.ok(log2.created[0].destroyed && !fs.existsSync(log2.seenFiles[0]));
});

test('khóa session: từ chối mọi quyền; chặn webview ở mọi webContents mới', () => {
  let h = null; lockSessionPermissions({ setPermissionRequestHandler: (f) => { h = f; } });
  let granted = 'chưa'; h({}, 'media', (v) => { granted = v; }); assert.equal(granted, false);
  let created = null; lockAllWebContents({ on: (n, f) => { assert.equal(n, 'web-contents-created'); created = f; } });
  let on = null; created({}, { on: (n, f) => { on = { n, f }; } });
  let p = 0; assert.equal(on.n, 'will-attach-webview'); on.f({ preventDefault() { p++; } }); assert.equal(p, 1);
  assert.equal(typeof lockWebContents, 'function');
  const src = fs.readFileSync(path.join(__dirname, '../main/electron/main.js'), 'utf8');
  assert.match(src, /lockSessionPermissions\(session\.defaultSession\)/);
  assert.ok(!/ping -n|cmd\.exe/.test(src) && !/data:text\/html/.test(src), 'main.js không còn cmd/ping hay data:text/html');
});

test('CSV chống Formula Injection: chuỗi nguy hiểm được tiền tố, số thật giữ nguyên', () => {
  const cols = [{ header: 'ten', key: 'a' }, { header: '=HYPERLINK', key: 'b' }];
  const out = toCsv(cols, [
    { a: '=1+1', b: -123 }, { a: '+cmd', b: 0 }, { a: '-5', b: 1.5 }, { a: '@SUM(A1)', b: '' }, { a: '\tx', b: 'bình thường' }, { a: '\rx', b: null }, { a: 'a=b', b: 7 },
  ]);
  const body = out.replace(/^﻿/, '');
  assert.ok(body.startsWith("'=HYPERLINK") === false && body.startsWith('ten,'), 'tiêu đề tĩnh vẫn qua cell()');
  assert.match(body, /\r\n'=1\+1,-123\r\n/);
  assert.match(body, /\r\n'\+cmd,0\r\n/);
  assert.match(body, /\r\n'-5,1\.5\r\n/);
  assert.match(body, /\r\n'@SUM\(A1\),\r\n/);
  assert.match(body, /\r\n"'\tx"?,|\r\n'\tx,/);
  assert.match(body, /\r\n"'\rx",\r\n/);
  assert.match(body, /\r\na=b,7\r\n/);
});

test('AuthService: các đường đăng nhập / cấp mã / đặt lại mật khẩu không còn gọi scryptSync trên luồng chính; mật khẩu cũ vẫn đăng nhập', async (t) => {
  const crypto = require('node:crypto');
  const { AppContext } = require('../main/app/AppContext');
  const { Router } = require('../main/api/router');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-g5-auth-'));
  const ctx = new AppContext({ configFile: path.join(home, 'config.json'), defaultStorage: 'json', log: () => {} });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const r = new Router(ctx);
  assert.ok((await r.handle('setup.init', { dataFolder: path.join(home, 'd'), unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'chu.may', password: 'ChuMay2026' } })).ok);
  const real = crypto.scryptSync; let calls = 0;
  crypto.scryptSync = (...a) => { calls++; return real(...a); };
  t.after(() => { crypto.scryptSync = real; });
  const lg = await r.handle('auth.login', { username: 'chu.may', password: 'ChuMay2026' });
  assert.ok(lg.ok, JSON.stringify(lg.error));
  const auth = ctx.svc.auth;
  const created = await auth.saveUser({ record: { username: 'ke.toan', role: 'KE_TOAN' }, create: true, user: { username: 'chu.may' } });
  assert.ok(created.setupCode);
  const reset = await auth.resetPassword({ username: 'ke.toan', user: { username: 'chu.may' } });
  assert.ok(reset.setupCode);
  assert.ok((await r.handle('auth.login', { username: 'chu.may', password: 'ChuMay2026' })).ok);
  assert.equal(calls, 0, `scryptSync còn được gọi ${calls} lần`);
});
