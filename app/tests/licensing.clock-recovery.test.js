'use strict';
/**
 * KCS-F1 / TC-71 — khôi phục có ủy quyền sau khi mất/hỏng mốc đồng hồ giấy phép.
 * Nguyên tắc kiểm chứng:
 *  - Không bao giờ bỏ qua LICENSE_CLOCK_INVALID / LICENSE_CLOCK_ROLLBACK khi MỞ ứng dụng (check()).
 *  - Chỉ MỘT đường khôi phục: nạp giấy phép HAKA4 + .haksetup MỚI, ràng buộc phiên yêu cầu vừa tạo (nonce + X25519),
 *    ký hợp lệ, đúng sản phẩm/máy/MST, còn hạn. Giấy phép cũ/đã dùng/sai thì không đổi gì.
 *  - Mốc đồng hồ chỉ đặt lại LÊN (không bao giờ thấp hơn bằng chứng còn lại); lùi đồng hồ vẫn chặn.
 * Mỗi ca: expected/actual rõ ràng.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore, CLOCK_FILE } = require('../main/licensing/store');
const { parseCompany } = require('../main/licensing/company');
const { fingerprint } = require('../main/licensing/machineId');
const L = require('./licensing-lib');

const DAY = 86400;
const T0 = 1796209200;

function env(t, { anchorKind = 'file' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-clock-rec-'));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* đã xóa */ } });
  const issuer = L.makeIssuer();
  const machine = () => fingerprint('11111111-2222-3333-4444-555555555555', 'VOL-REC');
  const state = { nowSec: T0 };
  const anchorFile = path.join(dir, 'machine-state.json');
  const clockAnchor = {
    get: () => {
      if (!fs.existsSync(anchorFile)) return null;
      const v = JSON.parse(fs.readFileSync(anchorFile, 'utf8')).licenseClockMaxSec;   // hỏng → ném (giống AppContext.readMachineState)
      return Number.isSafeInteger(v) && v > 0 ? v : null;
    },
    set: (v) => fs.writeFileSync(anchorFile, JSON.stringify({ licenseClockMaxSec: v })),
    reset: (v) => fs.writeFileSync(anchorFile, JSON.stringify({ licenseClockMaxSec: v })),
  };
  const mk = (extra = {}) => {
    const store = new LicenseStore(dir, L.fakeProtector, { clockAnchor });
    const mgr = new LicenseManager({ issuerKey: issuer.publicRaw, store, clockStore: store, machine, now: () => state.nowSec * 1000, parseConfig: parseCompany, ...extra });
    return { store, mgr };
  };
  const activate = (mgr, opts = {}) => {
    const req = mgr.begin().request;
    mgr.confirmResponse(L.responseCode(issuer, req));
    const file = L.setupFile(issuer, req, { config: opts.config || L.COMPANIES.DH, issuedAt: state.nowSec - 60, expiresAt: state.nowSec + (opts.days || 30) * DAY, ...(opts.setup || {}) });
    return { req, file };
  };
  return { dir, issuer, machine, state, clockAnchor, anchorFile, clockFile: path.join(dir, CLOCK_FILE), mk, activate };
}

/** Máy đã kích hoạt DH và đã neo mốc. */
function activated(t) {
  const e = env(t);
  const { mgr, store } = e.mk();
  const { file } = e.activate(mgr);
  mgr.importFile(file);
  assert.equal(mgr.check().ok, true);
  e.licenseBytes = fs.readFileSync(path.join(e.dir, 'license.haklic'));
  return { ...e, mgr, store };
}

const recoverWith = (e, opts) => {
  const { mgr, store } = e.mk();
  const first = mgr.check();
  const { file } = e.activate(mgr, opts);
  const res = mgr.importFile(file);
  return { first, res, mgr, store };
};

test('KCS-F1/TC-71 #1: xóa clock.hakclk → check() chặn LICENSE_CLOCK_INVALID; giấy phép MỚI hợp lệ kích hoạt được, mốc đặt lại lên, audit ghi nhận', (t) => {
  const e = activated(t);
  e.state.nowSec += 10 * DAY;
  e.mgr.check();                      // đẩy neo lên T0+10d
  const anchorBefore = e.clockAnchor.get();
  fs.rmSync(e.clockFile);
  const { first, res, mgr } = recoverWith(e, {});
  assert.equal(first.ok, false, 'expected: chặn khi mở ứng dụng');
  assert.equal(first.code, 'LICENSE_CLOCK_INVALID');
  assert.ok(res.expiresAt > e.state.nowSec, 'expected: giấy phép mới nạp được');
  assert.equal(mgr.check().ok, true, 'expected: mở được sau khôi phục');
  assert.ok(fs.existsSync(e.clockFile), 'expected: clock.hakclk được tạo lại');
  assert.ok(e.clockAnchor.get() >= anchorBefore, 'expected: neo mốc không bao giờ thấp hơn bằng chứng cũ');
  const audit = fs.readFileSync(path.join(e.dir, 'clock-recovery.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(audit.map((a) => a.phase), ['begin', 'done']);
  assert.ok(!JSON.stringify(audit).includes('secret'), 'expected: audit không chứa bí mật');
});

test('KCS-F1/TC-71 #2: clock.hakclk hỏng/bị thay bằng rác → chặn; giấy phép mới khôi phục được', (t) => {
  const e = activated(t);
  e.state.nowSec += DAY; e.mgr.check();
  fs.writeFileSync(e.clockFile, crypto32());
  const { first, mgr } = recoverWith(e, {});
  assert.equal(first.code, 'LICENSE_CLOCK_INVALID');
  assert.equal(mgr.check().ok, true);
});
const crypto32 = () => require('node:crypto').randomBytes(40);

test('KCS-F1/TC-71 #3: clock.hakclk bị thay bằng mốc TƯƠNG LAI (giả bản cũ/tương lai) → LICENSE_CLOCK_ROLLBACK và giấy phép mới KHÔNG gỡ được', (t) => {
  const e = activated(t);
  // dựng mốc tương lai hợp lệ về định dạng
  const future = e.state.nowSec + 400 * DAY;
  fs.writeFileSync(e.clockFile, L.fakeProtector.protect(Buffer.from(JSON.stringify({ version: 1, maxSec: future }), 'utf8')));
  const { mgr } = e.mk();
  assert.equal(mgr.check().code, 'LICENSE_CLOCK_ROLLBACK');
  const { file } = e.activate(mgr);
  assert.throws(() => mgr.importFile(file), (err) => err.code === 'LICENSE_CLOCK_ROLLBACK');
  assert.equal(JSON.parse(L.fakeProtector.unprotect(fs.readFileSync(e.clockFile)).toString()).maxSec, future, 'expected: không đổi mốc');
});

test('KCS-F1/TC-71 #4: đồng hồ hệ thống lùi quá 120 giây → LICENSE_CLOCK_ROLLBACK; không có đường mở khóa bằng giấy phép mới', (t) => {
  const e = activated(t);
  e.state.nowSec += 2 * DAY; e.mgr.check();
  e.state.nowSec -= 3600;
  const { mgr } = e.mk();
  assert.equal(mgr.check().code, 'LICENSE_CLOCK_ROLLBACK');
  const { file } = e.activate(mgr);
  assert.throws(() => mgr.importFile(file), (err) => err.code === 'LICENSE_CLOCK_ROLLBACK');
});

test('KCS-F1/TC-71 #5: machine-state.json (neo) bị xóa → mốc trong clock.hakclk vẫn dùng được, không khóa, không hạ mốc', (t) => {
  const e = activated(t);
  e.state.nowSec += 3 * DAY; e.mgr.check();
  const before = e.clockAnchor.get();
  fs.rmSync(e.anchorFile);
  const { mgr } = e.mk();
  assert.equal(mgr.check().ok, true);
  assert.ok(e.clockAnchor.get() >= before, 'expected: neo được dựng lại không thấp hơn mốc cũ');
});

test('KCS-F1/TC-71 #6: machine-state.json hỏng → chặn LICENSE_CLOCK_INVALID; giấy phép mới khôi phục; neo được ghi lại', (t) => {
  const e = activated(t);
  e.state.nowSec += 3 * DAY; e.mgr.check();
  const before = e.clockAnchor.get();
  fs.writeFileSync(e.anchorFile, '{hỏng');
  const { first, mgr } = recoverWith(e, {});
  assert.equal(first.code, 'LICENSE_CLOCK_INVALID');
  assert.equal(mgr.check().ok, true);
  assert.ok(e.clockAnchor.get() >= before);
});

test('KCS-F1/TC-71 #7: machine-state.json lùi về bản cũ (mốc thấp) → clock.hakclk giữ mốc cao, không bị hạ', (t) => {
  const e = activated(t);
  e.state.nowSec += 5 * DAY; e.mgr.check();
  const high = e.clockAnchor.get();
  e.clockAnchor.set(T0 - 1000);
  const { mgr } = e.mk();
  assert.equal(mgr.check().ok, true);
  assert.ok(e.clockAnchor.get() >= high, 'expected: neo tự phục hồi lên mốc cao');
});

test('KCS-F1/TC-71 #8: xóa CẢ HAI (clock.hakclk + machine-state.json) trên máy đã kích hoạt → KHÔNG coi là lần đầu: fail-closed (mốc nhúng trong license.haklic), khôi phục chỉ bằng giấy phép mới', (t) => {
  const e = activated(t);
  e.state.nowSec += 2 * DAY; e.mgr.check();   // đẩy mốc nhúng lên (>= 1 giờ)
  fs.rmSync(e.clockFile); fs.rmSync(e.anchorFile);
  const { mgr } = e.mk();
  assert.equal(mgr.check().code, 'LICENSE_CLOCK_INVALID');
  // kẻ tấn công lùi đồng hồ hệ thống rồi xin khôi phục → vẫn bị chặn bởi mốc nhúng
  const back = e.mk().mgr; e.state.nowSec -= 3 * DAY;
  const req = back.begin().request; back.confirmResponse(L.responseCode(e.issuer, req));
  assert.throws(() => back.importFile(L.setupFile(e.issuer, req, {})), (err) => err.code === 'LICENSE_CLOCK_ROLLBACK');
  assert.equal(fs.existsSync(e.clockFile), false);
  assert.equal(e.mk().mgr.check().ok, false);
  // đồng hồ đúng + giấy phép MỚI hợp lệ → khôi phục, mốc không thấp hơn mốc nhúng cũ
  e.state.nowSec += 3 * DAY;
  const m2 = e.mk().mgr; const { file } = e.activate(m2); m2.importFile(file);
  assert.equal(e.mk().mgr.check().ok, true);
});

test('KCS-F1/TC-71 #8b: nâng cấp từ 1.12.0 (license.haklic KHÔNG có mốc nhúng, chưa có clock/neo) → khởi tạo như bình thường, rồi mốc nhúng được ghi', (t) => {
  const e = activated(t);
  const lp = path.join(e.dir, 'license.haklic');
  const rec = JSON.parse(L.fakeProtector.unprotect(fs.readFileSync(lp)).toString());
  delete rec.clockFloor; fs.writeFileSync(lp, L.fakeProtector.protect(Buffer.from(JSON.stringify(rec))));
  fs.rmSync(e.clockFile); fs.rmSync(e.anchorFile);
  e.state.nowSec += 2 * DAY;
  const { mgr } = e.mk();
  assert.equal(mgr.check().ok, true);
  const after = JSON.parse(L.fakeProtector.unprotect(fs.readFileSync(lp)).toString());
  assert.ok(Number.isSafeInteger(after.clockFloor) && after.clockFloor >= e.state.nowSec - 10, 'mốc nhúng đã ghi');
});

test('KCS-F1/TC-71 #8c: mốc nhúng chỉ tăng; giấy phép mới không hạ mốc nhúng', (t) => {
  const e = activated(t);
  const lp = path.join(e.dir, 'license.haklic');
  const floorOf = () => JSON.parse(L.fakeProtector.unprotect(fs.readFileSync(lp)).toString()).clockFloor;
  e.state.nowSec += 5 * DAY; e.mgr.check();
  const f1 = floorOf();
  assert.ok(f1 >= e.state.nowSec - 10);
  fs.rmSync(e.clockFile);
  const m2 = e.mk().mgr; const { file } = e.activate(m2); m2.importFile(file);
  assert.ok(floorOf() >= f1, 'không hạ');
});

test('KCS-F1/TC-71 #9: giấy phép CŨ (phiên cũ) bị phát lại sau khi mất clock → bị từ chối, trạng thái không đổi', (t) => {
  const e = activated(t);
  const oldFile = fs.readFileSync(path.join(e.dir, 'license.haklic'));
  const oldRec = JSON.parse(L.fakeProtector.unprotect(oldFile).toString());
  const oldSetup = Buffer.from(oldRec.authorization, 'base64');
  fs.rmSync(e.clockFile);
  const { mgr } = e.mk();
  mgr.begin();
  assert.throws(() => mgr.confirmResponse('HAKA4.xxxx'), /./);
  // phiên mới + file .haksetup của phiên CŨ
  const req = mgr.pending.wire;
  mgr.confirmResponse(L.responseCode(e.issuer, req));
  assert.throws(() => mgr.importFile(oldSetup), (err) => err.code === 'LICENSE_OTHER_REQUEST');
  assert.equal(fs.existsSync(e.clockFile), false, 'expected: không tạo lại clock từ giấy phép cũ');
  assert.equal(e.mk().mgr.check().code, 'LICENSE_CLOCK_INVALID');
});

test('KCS-F1/TC-71 #10: giấy phép MỚI nhưng sai (hết hạn / ký sai / sai máy / sai sản phẩm / sai MST) → không đổi clock, không lưu', (t) => {
  const e = activated(t);
  e.state.nowSec += DAY; e.mgr.check();
  fs.rmSync(e.clockFile);
  const other = L.makeIssuer();
  const cases = [
    ['hết hạn', (req) => L.setupFile(e.issuer, req, { issuedAt: e.state.nowSec - 2 * DAY, expiresAt: e.state.nowSec - DAY }), 'LICENSE_EXPIRED'],
    ['chưa có hiệu lực (issuedAt tương lai)', (req) => L.setupFile(e.issuer, req, { issuedAt: e.state.nowSec + DAY, expiresAt: e.state.nowSec + 9 * DAY }), 'LICENSE_EXPIRED'],
    ['ký sai khóa', (req) => L.setupFile(e.issuer, req, { signWith: other }), 'LICENSE_SIGNATURE'],
    ['sai mã yêu cầu trong thân', (req) => L.setupFile(e.issuer, req, { requestInBody: 'HAK4.khac' }), 'LICENSE_OTHER_REQUEST'],
  ];
  for (const [name, mkFile, code] of cases) {
    const { mgr } = e.mk();
    const req = mgr.begin().request; mgr.confirmResponse(L.responseCode(e.issuer, req));
    assert.throws(() => mgr.importFile(mkFile(req)), (err) => err.code === code, `${name}: expected ${code}`);
    assert.equal(fs.existsSync(e.clockFile), false, `${name}: không được tạo lại clock`);
  }
  // sai máy
  const wrongMachine = new LicenseManager({ issuerKey: e.issuer.publicRaw, store: new LicenseStore(e.dir, L.fakeProtector, { clockAnchor: e.clockAnchor }), machine: () => fingerprint('99999999-2222-3333-4444-555555555555', 'VOL-X'), now: () => e.state.nowSec * 1000, parseConfig: parseCompany });
  wrongMachine.clockStore = wrongMachine.store;
  const req = wrongMachine.begin().request; wrongMachine.confirmResponse(L.responseCode(e.issuer, req));
  const wrongM = e.mk().mgr; const real = wrongM.begin().request; wrongM.confirmResponse(L.responseCode(e.issuer, real));
  assert.throws(() => wrongM.importFile(L.setupFile(e.issuer, req, {})), /./);
  assert.equal(fs.existsSync(e.clockFile), false);
  // sai MST (accept từ chối) → chưa ghi gì
  const { mgr } = e.mk();
  const { file } = e.activate(mgr);
  assert.throws(() => mgr.importFile(file, { accept: () => { throw new Error('MST không khớp dữ liệu'); } }), /MST không khớp/);
  assert.equal(fs.existsSync(e.clockFile), false, 'expected: accept từ chối → chưa đổi clock');
  { const strip = (b) => { const r = JSON.parse(L.fakeProtector.unprotect(b).toString()); delete r.clockFloor; return r; };
    assert.deepEqual(strip(fs.readFileSync(path.join(e.dir, 'license.haklic'))), strip(e.licenseBytes), 'expected: giấy phép cũ nguyên vẹn (trừ mốc nhúng tăng)'); }
});

test('KCS-F1/TC-71 #11: dùng lại CÙNG file giấy phép đã nạp thành công → bị từ chối (phiên đã dùng một lần)', (t) => {
  const e = activated(t);
  fs.rmSync(e.clockFile);
  const { mgr } = e.mk();
  const { file } = e.activate(mgr);
  mgr.importFile(file);
  assert.throws(() => mgr.importFile(file), /Kiểm mã phản hồi|HAKA4/);
  fs.rmSync(e.clockFile);
  const m2 = e.mk().mgr; m2.begin(); m2.confirmResponse(L.responseCode(e.issuer, m2.pending.wire));
  assert.throws(() => m2.importFile(file), (err) => err.code === 'LICENSE_OTHER_REQUEST');
});

test('KCS-F1/TC-71 #12: file clock KHÔNG đọc được (quyền bị từ chối/không phải tệp) → fail-closed, KHÔNG khôi phục', (t) => {
  const e = activated(t);
  fs.rmSync(e.clockFile); fs.mkdirSync(e.clockFile);   // đọc ra EISDIR (đại diện lỗi quyền truy cập)
  const { mgr } = e.mk();
  assert.equal(mgr.check().code, 'LICENSE_CLOCK_INVALID');
  const { file } = e.activate(mgr);
  assert.throws(() => mgr.importFile(file), (err) => err.code === 'LICENSE_CLOCK_INVALID');
  assert.ok(fs.statSync(e.clockFile).isDirectory(), 'expected: không ghi đè');
});

test('KCS-F1/TC-71 #13: previewFile và verifyFile (khôi phục mật khẩu) KHÔNG ghi và KHÔNG gỡ lỗi đồng hồ', (t) => {
  const e = activated(t);
  fs.rmSync(e.clockFile);
  const { mgr } = e.mk();
  const { file } = e.activate(mgr);
  assert.doesNotThrow(() => mgr.previewFile(file));            // xem trước để đối chiếu công ty
  assert.equal(fs.existsSync(e.clockFile), false, 'expected: preview không ghi');
  assert.throws(() => mgr.verifyFile(file), (err) => err.code === 'LICENSE_CLOCK_INVALID');
  assert.equal(fs.existsSync(e.clockFile), false);
});

test('KCS-F1/TC-71 #14: ngắt giữa chừng sau từng bước ghi → không bao giờ rơi vào trạng thái cho phép khi thiếu mốc; lặp lại hoàn tất được', (t) => {
  for (const failAt of ['resetClock', 'save', 'advance']) {
    const e = activated(t);
    e.state.nowSec += 2 * DAY; e.mgr.check();
    const evidence = e.clockAnchor.get();
    fs.rmSync(e.clockFile);
    const { mgr, store } = e.mk();
    const { file } = e.activate(mgr);
    const orig = { resetClock: store.resetClock.bind(store), save: store.save.bind(store), recordClock: store.recordClock.bind(store) };
    let n = 0;
    if (failAt === 'resetClock') store.resetClock = () => { throw new Error('KILL'); };
    if (failAt === 'save') store.save = () => { throw new Error('KILL'); };
    if (failAt === 'advance') store.recordClock = (...a) => { n += 1; if (n === 1) throw new Error('KILL'); return orig.recordClock(...a); };
    assert.throws(() => mgr.importFile(file), /KILL/, failAt);
    // sau "kill": quy trình mới. Mốc không bao giờ thấp hơn bằng chứng; hoặc fail-closed hoặc mở được với giấy phép đang có hiệu lực.
    const after = e.mk().mgr.check();
    const clockSec = fs.existsSync(e.clockFile) ? JSON.parse(L.fakeProtector.unprotect(fs.readFileSync(e.clockFile)).toString()).maxSec : null;
    assert.ok(clockSec === null || clockSec >= evidence, `${failAt}: mốc không được thấp hơn bằng chứng (${clockSec} < ${evidence})`);
    if (clockSec === null) assert.equal(after.code, 'LICENSE_CLOCK_INVALID', `${failAt}: thiếu mốc phải fail-closed`);
    // lặp lại → hoàn tất
    const again = e.mk(); const second = e.activate(again.mgr);
    again.mgr.importFile(second.file);
    assert.equal(e.mk().mgr.check().ok, true, `${failAt}: lặp lại phải kích hoạt được`);
  }
});

test('KCS-F1/TC-71 #15: ba công ty — khôi phục đồng hồ không sửa chéo; giấy phép/dữ liệu đã lưu của từng công ty giữ nguyên byte', (t) => {
  const e = env(t);
  const mst = {};
  const stores = {};
  for (const [k, cfg] of Object.entries({ DH: L.COMPANIES.DH, HAKQN: L.COMPANIES.HAKQN, HAK: L.COMPANIES.HAK })) {
    const d = path.join(e.dir, 'licenses', k);
    const store = new LicenseStore(d, L.fakeProtector, { clockDir: e.dir, clockAnchor: e.clockAnchor });
    stores[k] = store; mst[k] = cfg;
  }
  const primary = e.mk();
  for (const k of Object.keys(stores)) {
    const req = primary.mgr.begin().request; primary.mgr.confirmResponse(L.responseCode(e.issuer, req));
    primary.mgr.importFile(L.setupFile(e.issuer, req, { config: mst[k], issuedAt: e.state.nowSec - 60, expiresAt: e.state.nowSec + 60 * DAY }));
    const rec = primary.store.load(); stores[k].save(rec.session, rec.authorization);
  }
  const bytesBefore = Object.fromEntries(Object.entries(stores).map(([k, s]) => [k, fs.readFileSync(s.file)]));
  fs.rmSync(e.clockFile);
  const { mgr } = e.mk();
  assert.equal(mgr.check().code, 'LICENSE_CLOCK_INVALID');
  const { file } = e.activate(mgr, { config: mst.HAKQN });
  mgr.importFile(file);
  for (const k of Object.keys(stores)) {
    assert.deepEqual(fs.readFileSync(stores[k].file), bytesBefore[k], `${k}: giấy phép lưu của công ty không đổi`);
    const m = new LicenseManager({ issuerKey: e.issuer.publicRaw, store: stores[k], clockStore: e.mk().store, machine: e.machine, now: () => e.state.nowSec * 1000, parseConfig: parseCompany });
    assert.equal(m.check().ok, true, `${k}: vẫn mở được sau khôi phục`);
  }
});

test('KCS-F1/TC-71 #16: ghi mốc nhúng lỗi (EPERM khi đổi tên) KHÔNG chặn người dùng hợp lệ và giữ nguyên giấy phép', (t) => {
  const e = activated(t);
  const before = fs.readFileSync(path.join(e.dir, 'license.haklic'));
  const realRename = fs.renameSync;
  fs.renameSync = (a, b) => { if (String(b).endsWith('license.haklic')) { const err = new Error('EPERM'); err.code = 'EPERM'; throw err; } return realRename(a, b); };
  try { e.state.nowSec += 3 * DAY; assert.equal(e.mk().mgr.check().ok, true); } finally { fs.renameSync = realRename; }
  assert.deepEqual(fs.readFileSync(path.join(e.dir, 'license.haklic')), before, 'giấy phép nguyên vẹn');
  assert.deepEqual(fs.readdirSync(e.dir).filter((f) => f.endsWith('.tmp')), [], 'không để tệp tạm');
});

test('TC-71 #17: ĐO mức lùi giờ tối đa sau khi xóa cả hai tệp + khôi phục bằng giấy phép mới: <= FLOOR_STEP (60 s) + dung sai 120 s; ngoài đó là LICENSE_CLOCK_ROLLBACK', (t) => {
  const e = activated(t);
  e.state.nowSec += 1000; assert.equal(e.mgr.check().ok, true);            // mốc nhúng = T0
  const T0 = e.state.nowSec;
  e.state.nowSec = T0 + 59; assert.equal(e.mk().mgr.check().ok, true);      // < 60 s: mốc nhúng CHƯA nâng (trường hợp xấu nhất)
  fs.rmSync(e.clockFile); fs.rmSync(e.anchorFile);
  assert.equal(e.mk().mgr.check().code, 'LICENSE_CLOCK_INVALID', 'xóa cả hai: khóa, không phải lần đầu');
  const attempt = (nowSec) => { e.state.nowSec = nowSec; const m = e.mk().mgr; const req = m.begin().request; m.confirmResponse(L.responseCode(e.issuer, req));
    return () => m.importFile(L.setupFile(e.issuer, req, { issuedAt: T0 - 1000, expiresAt: T0 + 10 * DAY })); };
  assert.throws(attempt(T0 - 121), (err) => err.code === 'LICENSE_CLOCK_ROLLBACK', 'lùi quá T0-120 bị chặn');
  const lùiTốiĐa = (T0 + 59) - (T0 - 119);                                  // thời gian thực đã trôi - mốc đặt lùi = lợi thế tối đa
  assert.equal(lùiTốiĐa, 178);
  assert.ok(lùiTốiĐa <= 60 + 120, 'lợi thế tối đa <= 180 s');
  attempt(T0 - 119)();                                                       // chấp nhận ở biên T0-119
  assert.equal(e.mk().mgr.check().ok, true);
});

test('TC-71 #18: chép lại ĐỒNG THỜI clock.hakclk + license.haklic bản cũ (snapshot cục bộ) KHÔNG phát hiện được — giới hạn công bố; lợi thế = thời gian thực đã trôi kể từ snapshot, không vượt hạn giấy phép', (t) => {
  const e = activated(t);
  const lp = path.join(e.dir, 'license.haklic');
  const snap = { clock: fs.readFileSync(e.clockFile), lic: fs.readFileSync(lp), at: e.state.nowSec };
  e.state.nowSec += 3 * DAY; assert.equal(e.mk().mgr.check().ok, true);
  fs.writeFileSync(e.clockFile, snap.clock); fs.writeFileSync(lp, snap.lic); fs.rmSync(e.anchorFile, { force: true });
  const r = e.mk().mgr.check();
  assert.equal(r.ok, true, 'GIỚI HẠN: snapshot cục bộ không bị phát hiện (không có nguồn thời gian ngoài)');
  e.state.nowSec = r.expiresAt + 1;                                          // quá hạn thật vẫn bị chặn bất kể snapshot
  assert.equal(e.mk().mgr.check().code, 'LICENSE_EXPIRED');
});

test('TC-71 #19: sau hạn giấy phép, xóa cả hai tệp + lùi giờ về TRƯỚC hạn: khóa; khôi phục chỉ bằng giấy phép HAK mới, không mở lại giấy phép cũ đã hết hạn', (t) => {
  const e = activated(t);
  const exp = e.mgr.check().expiresAt;
  e.state.nowSec = exp + 100; assert.equal(e.mk().mgr.check().code, 'LICENSE_EXPIRED');
  fs.rmSync(e.clockFile); fs.rmSync(e.anchorFile);
  e.state.nowSec = exp - 3600;                                                // kẻ tấn công lùi về trước hạn
  assert.equal(e.mk().mgr.check().ok, false, 'không mở lại được bằng giấy phép cũ');
  const m = e.mk().mgr; const req = m.begin().request; m.confirmResponse(L.responseCode(e.issuer, req));
  assert.throws(() => m.importFile(L.setupFile(e.issuer, req, { issuedAt: exp - 9 * DAY, expiresAt: exp - 1800 })), (err) => /ROLLBACK|EXPIRED/.test(err.code), 'giấy phép mới phải hợp lệ + không thể lùi mốc về trước thời điểm đã thấy quá hạn');
});
