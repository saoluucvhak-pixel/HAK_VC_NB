'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable, Writable } = require('node:stream');
const U = require('../main/update/updater');

const BODY = Buffer.from('bo-cai-gia-lap'.repeat(100));
const SHA = crypto.createHash('sha256').update(BODY).digest('hex');
const release = (over = {}) => ({ tag_name: 'v9.9.9', body: 'ghi chú', draft: false, prerelease: false, assets: [
  { name: 'DGVC-Setup-9.9.9.exe', size: BODY.length, browser_download_url: 'https://github.com/x/y/releases/download/v9.9.9/DGVC-Setup-9.9.9.exe' },
  { name: 'DGVC-Setup-9.9.9.exe.sha256', size: 90, browser_download_url: 'https://github.com/x/y/releases/download/v9.9.9/DGVC-Setup-9.9.9.exe.sha256' }], ...over });
const net = (map) => async (url) => { const r = map[url]; if (!r) return { ok: false, status: 404 }; return { ok: true, status: 200, url: r.finalUrl || url, json: async () => r.json, text: async () => r.text, body: r.bytes ? Readable.from([r.bytes.subarray(0, 700), r.bytes.subarray(700)]) : null }; };

test('so phiên bản x.y.z', () => {
  assert.equal(U.compareVersions('1.12.0', '1.11.1'), 1); assert.equal(U.compareVersions('v1.11.1', '1.11.1'), 0); assert.equal(U.compareVersions('1.9.9', '1.10.0'), -1);
  assert.throws(() => U.compareVersions('abc', '1.0.0'));
});

test('kiểm bản mới: có / không có / bản nháp / thiếu SHA-256 / máy chủ lạ', async () => {
  const api = 'https://api.github.com/repos/saoluucvhak-pixel/HAK_VC_NB/releases/latest';
  let r = await U.checkForUpdate({ currentVersion: '1.11.1', fetchImpl: net({ [api]: { json: release() } }) });
  assert.equal(r.available, true); assert.equal(r.latest, '9.9.9');
  r = await U.checkForUpdate({ currentVersion: '9.9.9', fetchImpl: net({ [api]: { json: release() } })}); assert.equal(r.available, false);
  r = await U.checkForUpdate({ currentVersion: '1.0.0', fetchImpl: net({ [api]: { json: release({ draft: true }) } }) }); assert.equal(r.available, false);
  r = await U.checkForUpdate({ currentVersion: '1.0.0', fetchImpl: net({ [api]: { json: release({ assets: release().assets.slice(0, 1) }) } }) }); assert.equal(r.available, false, 'thiếu .sha256 → không tự cài');
  await assert.rejects(U.checkForUpdate({ currentVersion: '1.0.0', fetchImpl: net({ [api]: { json: release({ assets: [{ ...release().assets[0], browser_download_url: 'https://evil.example/DGVC-Setup-9.9.9.exe' }, release().assets[1]] }) } }) }), /không được phép/);
  await assert.rejects(U.checkForUpdate({ currentVersion: '1.0.0', fetchImpl: net({}) }), /HTTP 404/);
});

test('tải bộ cài: đúng SHA-256 → có file; sai hash / sai kích thước / chuyển hướng ra máy lạ → không để lại file', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-upd-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rel = U.parseRelease(release());
  const shaUrl = rel.sha256Url; const setupUrl = rel.setup.url;
  const good = net({ [shaUrl]: { text: `${SHA}  DGVC-Setup-9.9.9.exe\n` }, [setupUrl]: { bytes: BODY } });
  const seen = []; const file = await U.downloadUpdate(rel, dir, { fetchImpl: good, onProgress: (d, n) => seen.push([d, n]) });
  assert.deepEqual(fs.readFileSync(file), BODY); assert.equal(seen.at(-1)[0], BODY.length);
  fs.rmSync(file);
  const bad = net({ [shaUrl]: { text: `${'0'.repeat(64)}  DGVC-Setup-9.9.9.exe` }, [setupUrl]: { bytes: BODY } });
  await assert.rejects(U.downloadUpdate(rel, dir, { fetchImpl: bad }), /không khớp/);
  const big = net({ [shaUrl]: { text: `${SHA}  DGVC-Setup-9.9.9.exe` }, [setupUrl]: { bytes: Buffer.concat([BODY, Buffer.from('x')]) } });
  await assert.rejects(U.downloadUpdate(rel, dir, { fetchImpl: big }), /lớn hơn/);
  const redir = net({ [shaUrl]: { text: `${SHA}  DGVC-Setup-9.9.9.exe` }, [setupUrl]: { bytes: BODY, finalUrl: 'https://evil.example/x.exe' } });
  await assert.rejects(U.downloadUpdate(rel, dir, { fetchImpl: redir }), /không được phép/);
  assert.deepEqual(fs.readdirSync(dir), [], 'không để lại file hỏng');
  await assert.rejects(U.downloadUpdate(rel, dir, { fetchImpl: net({ [shaUrl]: { text: `${SHA}  khac.exe` }, [setupUrl]: { bytes: BODY } }) }), /SHA-256 của bản phát hành không hợp lệ/);
});

test('Tải bản cập nhật: ENOSPC khi đang chờ ghi trả lỗi, dọn tệp tạm và có thể tải lại', { timeout: 3000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-update-full-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rel = U.parseRelease(release());
  const fetchImpl = net({ [rel.sha256Url]: { text: SHA + '  ' + rel.setup.name }, [rel.setup.url]: { bytes: BODY } });
  const writer = t.mock.method(fs, 'createWriteStream', (file) => {
    fs.writeFileSync(file, 'partial');
    return new Writable({
      highWaterMark: 1,
      write(chunk, encoding, callback) {
        setImmediate(() => callback(Object.assign(new Error('Hết dung lượng'), { code: 'ENOSPC' })));
      },
    });
  });
  await assert.rejects(U.downloadUpdate(rel, dir, { fetchImpl }), { code: 'ENOSPC' });
  assert.deepEqual(fs.readdirSync(dir), []);
  writer.mock.restore();
  assert.deepEqual(fs.readFileSync(await U.downloadUpdate(rel, dir, { fetchImpl })), BODY);
});

test('Tải bản cập nhật: chờ đóng tệp mở chậm trước khi dọn nếu dữ liệu vượt kích thước', { timeout: 3000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-update-late-open-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rel = U.parseRelease(release());
  const createWriteStream = fs.createWriteStream;
  let closed = false;
  t.mock.method(fs, 'createWriteStream', (filename) => {
    const out = createWriteStream(filename, {
      fs: {
        ...fs,
        open(file, flags, mode, callback) { setTimeout(() => fs.open(file, flags, mode, callback), 100); },
      },
    });
    out.on('close', () => { closed = true; });
    return out;
  });
  const fetchImpl = net({
    [rel.sha256Url]: { text: SHA + '  ' + rel.setup.name },
    [rel.setup.url]: { bytes: Buffer.concat([BODY, Buffer.from('x')]) },
  });
  await assert.rejects(U.downloadUpdate(rel, dir, { fetchImpl }), /lớn hơn/);
  assert.equal(closed, true);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('Pre-release 1.13.0 không được tự đề xuất cho máy 1.12.0 (kênh Stable chỉ đọc /releases/latest)', async () => {
  const api = 'https://api.github.com/repos/saoluucvhak-pixel/HAK_VC_NB/releases/latest';
  const mk = (ver, over = {}) => release({ tag_name: `v${ver}`, assets: [
    { name: `DGVC-Setup-${ver}.exe`, size: BODY.length, browser_download_url: `https://github.com/x/y/releases/download/v${ver}/DGVC-Setup-${ver}.exe` },
    { name: `DGVC-Setup-${ver}.exe.sha256`, size: 90, browser_download_url: `https://github.com/x/y/releases/download/v${ver}/DGVC-Setup-${ver}.exe.sha256` }], ...over });
  // 1) Nếu máy chủ trả nhầm một pre-release làm "latest" → bỏ qua, không đề xuất, không lỗi
  let r = await U.checkForUpdate({ currentVersion: '1.12.0', fetchImpl: net({ [api]: { json: mk('1.13.0', { prerelease: true }) } }) });
  assert.equal(r.available, false); assert.equal(r.latest, null); assert.equal(r.release, null);
  // 2) Kịch bản thật: Latest = 1.12.0 (Stable) → máy 1.12.0 không có bản mới
  r = await U.checkForUpdate({ currentVersion: '1.12.0', fetchImpl: net({ [api]: { json: mk('1.12.0') } }) });
  assert.equal(r.available, false); assert.equal(r.latest, '1.12.0');
  // 3) Chỉ gọi đúng một địa chỉ /releases/latest (không liệt kê /releases có pre-release)
  const calls = []; await U.checkForUpdate({ currentVersion: '1.12.0', fetchImpl: async (u, o) => { calls.push(u); return net({ [api]: { json: mk('1.12.0') } })(u, o); } });
  assert.deepEqual(calls, [api]);
  // 4) Pre-release không có .sha256 / draft cũng bị bỏ qua
  assert.equal(U.parseRelease(mk('1.13.0', { prerelease: true, draft: false })), null);
});
