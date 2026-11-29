'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const P = require('../main/licensing/protocol');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { loadOfficialIssuerKey, OFFICIAL_SHA256 } = require('../main/licensing/issuerKey');
const M = require('../main/licensing/machineId');
const { PRODUCT, DISPLAY_NAME } = require('../main/licensing/product');
const L = require('./licensing-lib');

const issuer = L.makeIssuer();
const MACHINE = M.fingerprint('11111111-2222-3333-4444-555555555555', 'SERIAL-A');
const OTHER = M.fingerprint('99999999-2222-3333-4444-555555555555', 'SERIAL-B');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-'));
const mk = (over = {}) => new LicenseManager({ issuerKey: issuer.publicRaw, store: new LicenseStore(over.dir || dir(), L.fakeProtector), machine: () => MACHINE, ...over });
const activate = (m, fileOpts) => { const { request } = m.begin(); m.confirmResponse(L.responseCode(issuer, request)); return m.importFile(L.setupFile(issuer, request, fileOpts)); };
const throwsCode = (fn, code) => assert.throws(fn, (e) => e instanceof P.LicenseError && (!code || e.code === code), code);

test('khóa công khai HAK nhúng đúng và khớp SHA-256 đối chiếu', () => {
  const x = loadOfficialIssuerKey();
  assert.equal(crypto.createHash('sha256').update(Buffer.from(x, 'base64url')).digest('hex'), 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a');
  assert.equal(OFFICIAL_SHA256, 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a');
  const bad = path.join(dir(), 'k.jwk'); fs.writeFileSync(bad, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x: issuer.publicRaw }));
  assert.throws(() => loadOfficialIssuerKey(bad), /SHA-256/);
});

test('mã app và tên hiển thị khớp cấu hình đóng gói', () => {
  const pkg = require('../package.json');
  assert.equal(PRODUCT, 'com.hakgroup.vccost');
  assert.match(PRODUCT, /^com\.hakgroup\.[a-z0-9-]+$/);
  assert.notEqual(PRODUCT, 'com.hakgroup.baocaongay');
  assert.equal(DISPLAY_NAME, pkg.build.nsis.uninstallDisplayName);
});

test('mã yêu cầu HAK4.: cấu trúc JSON, nonce 16 byte, khóa X25519 32 byte, ngẫu nhiên mỗi phiên', () => {
  const a = P.newSession(MACHINE); const b = P.newSession(MACHINE);
  assert.ok(a.wire.startsWith('HAK4.')); assert.match(a.wire, /^HAK4\.[A-Za-z0-9_-]+$/);
  const req = JSON.parse(Buffer.from(a.wire.slice(5), 'base64url').toString('utf8'));
  assert.deepEqual(Object.keys(req), ['product', 'machine', 'nonce', 'key']);
  assert.equal(req.product, PRODUCT); assert.equal(req.machine, MACHINE);
  assert.equal(Buffer.from(req.nonce, 'base64url').length, 16); assert.equal(Buffer.from(req.key, 'base64url').length, 32);
  assert.notEqual(a.wire, b.wire); assert.notEqual(a.secret, b.secret);
  assert.ok(a.wire.length <= 1024);
});

test('mã máy: ổn định, 16 byte, bỏ giá trị giữ chỗ của nhà sản xuất, đổi theo phần cứng', () => {
  assert.equal(M.fingerprint('abc', 'S1'), M.fingerprint(' ABC ', ' s1 '));
  assert.notEqual(M.fingerprint('abc', 'S1'), M.fingerprint('abc', 'S2'));
  assert.equal(M.fingerprint('abc', 'To Be Filled By O.E.M.'), M.fingerprint('abc', ''));
  assert.equal(Buffer.from(MACHINE, 'base64url').length, 16);
  assert.throws(() => M.fingerprint('00000000-0000-0000-0000-000000000000', 'x'), /định danh/);
  assert.equal(M.fingerprint('abc', 'S1'), crypto.createHash('sha256').update('hak-device-v1\nABC\nS1').digest().subarray(0, 16).toString('base64url'));
});

test('luồng chuẩn: HAKA4 + .haksetup → kích hoạt, lưu, mở lại sau khởi động', () => {
  const d = dir(); const m = mk({ dir: d });
  assert.equal(m.check().ok, false); assert.equal(m.check().code, 'LICENSE_MISSING');
  const r = activate(m, { config: {} });
  assert.deepEqual(r.config, {});
  assert.equal(m.check().ok, true);
  const afterRestart = mk({ dir: d });          // tiến trình mới, cùng thư mục lưu
  const c = afterRestart.check(); assert.equal(c.ok, true); assert.ok(c.expiresAt > Date.now() / 1000);
  assert.ok(!fs.readFileSync(path.join(d, 'license.haklic')).toString('latin1').includes('HAK4.'), 'file lưu không được để lộ mã yêu cầu rõ');
});

test('cấu hình riêng được giải mã đúng; cấu hình không phải đối tượng bị từ chối', () => {
  assert.deepEqual(activate(mk(), { config: { a: 1, b: 'x' } }).config, { a: 1, b: 'x' });
  throwsCode(() => activate(mk(), { config: [1] }), undefined);
  throwsCode(() => activate(mk(), { config: null }), undefined);
});

test('phải có CẢ mã HAKA4 lẫn file: nạp file khi chưa kiểm mã bị chặn', () => {
  const m = mk(); const { request } = m.begin();
  throwsCode(() => m.importFile(L.setupFile(issuer, request)));
  assert.equal(m.check().ok, false);
  throwsCode(() => m.confirmResponse('HAKA4.' + 'A'.repeat(86)), 'LICENSE_SIGNATURE');
  throwsCode(() => m.confirmResponse('khong-phai-ma'));
  m.confirmResponse(L.responseCode(issuer, request).replace(/(.{20})/g, '$1\n '));   // dán bị xuống dòng vẫn chấp nhận
});

test('từ chối: máy khác', () => {
  const d = dir(); const m = mk({ dir: d, machine: () => OTHER });
  const { request } = m.begin();
  // HAK cấp cho yêu cầu do máy KHÁC tạo, nhưng được mang sang máy này
  const foreign = mk({ machine: () => MACHINE }).begin().request;
  m.pending = { wire: foreign, secret: m.pending.secret }; m.approved = true;
  throwsCode(() => m.importFile(L.setupFile(issuer, foreign)), 'LICENSE_OTHER_DEVICE');
  assert.ok(request);
});

test('từ chối: giấy phép đã lưu mà mã máy đổi → khóa lại', () => {
  const d = dir(); activate(mk({ dir: d }));
  const moved = mk({ dir: d, machine: () => OTHER });
  const c = moved.check(); assert.equal(c.ok, false); assert.equal(c.code, 'LICENSE_OTHER_DEVICE');
});

test('từ chối: mã app khác', () => {
  const m = mk({ product: 'com.hakgroup.baocaongay' }); const { request } = m.begin();
  const checker = mk(); checker.pending = { wire: request, secret: m.pending.secret }; checker.approved = true;
  throwsCode(() => checker.importFile(L.setupFile(issuer, request)), 'LICENSE_OTHER_DEVICE');
});

test('từ chối: phản hồi của yêu cầu cũ / yêu cầu khác', () => {
  const m = mk(); const old = m.begin().request; const fresh = m.begin().request;
  assert.notEqual(old, fresh);
  throwsCode(() => m.confirmResponse(L.responseCode(issuer, old)), 'LICENSE_SIGNATURE');   // mã HAKA4 của yêu cầu cũ
  m.confirmResponse(L.responseCode(issuer, fresh));
  throwsCode(() => m.importFile(L.setupFile(issuer, old)), 'LICENSE_OTHER_REQUEST');       // file của yêu cầu cũ
  const sneaky = L.setupFile(issuer, fresh, { requestInBody: old });
  throwsCode(() => m.importFile(sneaky), 'LICENSE_OTHER_REQUEST');
});

test('từ chối: hết hạn, chưa hiệu lực, hạn ≤ ngày cấp', () => {
  const now = Math.floor(Date.now() / 1000);
  for (const o of [{ issuedAt: now - 7200, expiresAt: now - 3600 }, { issuedAt: now + 3600, expiresAt: now + 7200 }, { issuedAt: now - 10, expiresAt: now - 10 }, { issuedAt: now - 10, expiresAt: now + 5.5 }]) {
    throwsCode(() => activate(mk(), o), 'LICENSE_EXPIRED');
  }
});

test('giấy phép hết hạn khi đang dùng: kiểm lại sau này bị khóa', () => {
  let t = Date.now(); const m = mk({ now: () => t });
  activate(m, { expiresAt: Math.floor(t / 1000) + 3600 });
  assert.equal(m.stillValid(), true);
  t += 2 * 3600 * 1000;
  assert.equal(m.stillValid(), false); assert.equal(m.check().code, 'LICENSE_EXPIRED');
});

test('từ chối: chữ ký/file bị sửa hoặc ký bằng khóa khác', () => {
  const m = mk(); const { request } = m.begin(); m.confirmResponse(L.responseCode(issuer, request));
  const good = L.setupFile(issuer, request);
  const env = JSON.parse(good.toString());
  const flip = (s) => s.slice(0, 5) + (s[5] === 'A' ? 'B' : 'A') + s.slice(6);
  throwsCode(() => m.importFile(Buffer.from(JSON.stringify({ ...env, body: flip(env.body) }))), 'LICENSE_SIGNATURE');
  throwsCode(() => m.importFile(Buffer.from(JSON.stringify({ ...env, signature: flip(env.signature) }))), 'LICENSE_SIGNATURE');
  throwsCode(() => m.importFile(Buffer.from(JSON.stringify({ ...env, format: 'haksetup-ed25519-v3' }))));
  throwsCode(() => m.importFile(L.setupFile(L.makeIssuer(), request)), 'LICENSE_SIGNATURE');   // người cấp giả mạo
  throwsCode(() => m.importFile(Buffer.from('not json')));
  throwsCode(() => m.importFile(Buffer.alloc(0)));
  throwsCode(() => m.importFile(Buffer.alloc(P.MAX_FILE_BYTES + 1, 65)));
  // sửa nội dung mã hóa nhưng ký lại bằng khóa HAK thật → GCM phải bắt được
  const tampered = L.setupFile(issuer, request, { mutateBody: (b) => ({ ...b, ciphertext: flip(b.ciphertext) }) });
  throwsCode(() => m.importFile(tampered));
  assert.equal(m.check().ok, false, 'không được lưu giấy phép khi có lỗi');
  m.importFile(good); assert.equal(m.check().ok, true);
});

test('file giấy phép đã lưu bị sửa / xóa → khóa lại; Base64URL chặt chẽ', () => {
  const d = dir(); const m = mk({ dir: d }); activate(m);
  const f = path.join(d, 'license.haklic');
  const bytes = fs.readFileSync(f); bytes[bytes.length >> 1] ^= 1; fs.writeFileSync(f, bytes);
  assert.equal(mk({ dir: d }).check().ok, false);
  fs.rmSync(f); assert.equal(mk({ dir: d }).check().code, 'LICENSE_MISSING');
  for (const s of ['', 'ab=', 'a b', 'a+b/', 'AAB']) assert.throws(() => P.decode(s), P.LicenseError);
  assert.throws(() => P.decode('AAAA', 2), P.LicenseError);
});

test('cài lại cần phê duyệt phải tạo yêu cầu MỚI; phản hồi cũ không dùng lại được', () => {
  const d = dir(); const first = mk({ dir: d }); const req1 = first.begin().request; first.confirmResponse(L.responseCode(issuer, req1)); first.importFile(L.setupFile(issuer, req1));
  const again = mk({ dir: d }); const req2 = again.begin().request;
  assert.notEqual(req1, req2);
  throwsCode(() => again.confirmResponse(L.responseCode(issuer, req1)), 'LICENSE_SIGNATURE');
  assert.equal(mk({ dir: d }).check().ok, true, 'hủy giữa chừng không làm mất giấy phép cũ');
});
