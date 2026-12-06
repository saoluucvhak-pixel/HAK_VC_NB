'use strict';
/**
 * License Master V1.1 — Clock Rollback, Multi-Phase Renewal & V4 Golden Fixtures
 * (TC-05, TC-07, TC-14, TC-46, LC-01, LC-15, LC-36, LC-46, LC-47, LC-48):
 *  - Phát hiện lùi đồng hồ giữa các công ty (công ty A → lùi đồng hồ → mở công ty B thất bại).
 *  - Bảo toàn mốc đồng hồ khi khôi phục DB backup cũ; hỏng clock.hakclk → fail closed (LICENSE_CLOCK_INVALID).
 *  - Gia hạn / cập nhật giấy phép qua createLicenseUpdate: hủy hoặc lỗi pha lưu DB/bindCompany tự hoàn nguyên license.haklic cũ.
 *  - Golden fixture HAK V4 (HAK4 / HAKA4 / .haksetup) khớp protocol.js qua các phiên bản.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore, CLOCK_FILE } = require('../main/licensing/store');
const { parseCompany } = require('../main/licensing/company');
const { createLicenseUpdate } = require('../main/electron/licenseUpdate');
const protocol = require('../main/licensing/protocol');
const { fingerprint } = require('../main/licensing/machineId');
const L = require('./licensing-lib');

const protector = {
  protect: (b) => Buffer.concat([Buffer.from('P1:'), Buffer.from(b)]),
  unprotect: (b) => {
    const buf = Buffer.from(b);
    if (!buf.subarray(0, 3).equals(Buffer.from('P1:'))) throw new Error('corrupt');
    return buf.subarray(3);
  },
};

test('LC-01 & LC-47: V4 golden vector tĩnh (HAK4 / HAKA4 / .haksetup) tương thích ổn định với protocol.js', () => {
  const vectorFile = path.join(__dirname, 'fixtures', 'hak-v4', 'vectors.json');
  const vec = JSON.parse(fs.readFileSync(vectorFile, 'utf8'));
  const session = {
    wire: vec.requestWire,
    secret: vec.sessionSecret,
    privateKey: Buffer.from(vec.sessionSecret, 'base64url'),
    machine: vec.machine,
    product: vec.product,
  };
  assert.doesNotThrow(() => protocol.verifyResponse(vec.responseWire, vec.issuerPublic, session));
  const opened = protocol.openSetup(Buffer.from(vec.setupBase64, 'base64'), {
    issuerKey: vec.issuerPublic,
    session,
    machine: vec.machine,
    now: vec.validNow,
    product: vec.product,
  });
  assert.equal(opened.config.MST, vec.expectedMst);
  assert.throws(() => protocol.verifyResponse(`${vec.responseWire.slice(0, -4)}AAAA`, vec.issuerPublic, session));
  assert.throws(() => protocol.openSetup(Buffer.from(vec.setupBase64, 'base64'), {
    issuerKey: vec.issuerPublic,
    session,
    machine: 'WRONG-MACHINE',
    now: vec.validNow,
    product: vec.product,
  }));
});

test('TC-05, TC-46, LC-36, LC-48: lùi đồng hồ ở công ty A → mở công ty B thất bại; sửa hỏng clock.hakclk → fail closed', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-clock-'));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const issuer = L.makeIssuer();
  const machine = () => fingerprint('11111111-2222-3333-4444-555555555555', 'VOL-CLK');
  let nowMs = 1796209200 * 1000;
  const nowSec = () => Math.floor(nowMs / 1000);

  const rootClock = new LicenseStore(dir, protector);
  const storeA = new LicenseStore(path.join(dir, 'licenses', '4000858740'), protector, { clockDir: dir });
  const storeB = new LicenseStore(path.join(dir, 'licenses', '4000956057'), protector, { clockDir: dir });

  const mgrA = new LicenseManager({ issuerKey: issuer.publicRaw, store: storeA, clockStore: rootClock, machine, now: () => nowMs, parseConfig: parseCompany });
  const rA = mgrA.begin().request; mgrA.confirmResponse(L.responseCode(issuer, rA));
  mgrA.importFile(L.setupFile(issuer, rA, { config: L.COMPANIES.DH, issuedAt: nowSec() - 60, expiresAt: nowSec() + 86400 }));
  assert.equal(mgrA.check().ok, true);

  const mgrB = new LicenseManager({ issuerKey: issuer.publicRaw, store: storeB, clockStore: rootClock, machine, now: () => nowMs, parseConfig: parseCompany });
  const rB = mgrB.begin().request; mgrB.confirmResponse(L.responseCode(issuer, rB));
  mgrB.importFile(L.setupFile(issuer, rB, { config: L.COMPANIES.HAKQN, issuedAt: nowSec() - 60, expiresAt: nowSec() + 86400 }));
  assert.equal(mgrB.check().ok, true);

  // Tiến thời gian sang ngày mai (+2 ngày) tại công ty A (vượt hạn cũ)
  nowMs += 2 * 86400 * 1000;
  assert.equal(mgrA.check().code, 'LICENSE_EXPIRED');

  // Lùi đồng hồ về hôm trước để lách gia hạn rồi mở lại công ty B → phải bị chặn LICENSE_CLOCK_ROLLBACK
  nowMs -= 2 * 86400 * 1000;
  // Giả lập tiến trình mới (xóa cache)
  const freshB = new LicenseManager({ issuerKey: issuer.publicRaw, store: storeB, clockStore: rootClock, machine, now: () => nowMs, parseConfig: parseCompany });
  const blkB = freshB.check();
  assert.equal(blkB.ok, false);
  assert.equal(blkB.code, 'LICENSE_CLOCK_ROLLBACK');

  // Nếu khôi phục đồng hồ nhưng sửa/làm hỏng clock.hakclk → fail closed LICENSE_CLOCK_INVALID
  nowMs += 2 * 86400 * 1000;
  fs.writeFileSync(path.join(dir, CLOCK_FILE), Buffer.from('corrupt-clock'));
  const blkCorrupt = freshB.check();
  assert.equal(blkCorrupt.ok, false);
  assert.equal(blkCorrupt.code, 'LICENSE_CLOCK_INVALID');

  // Lùi đồng hồ NGAY TRONG PHIÊN ĐANG CHẠY (khi cache 30s còn hiệu lực) → stillValid() lập tức rơi về check() và chặn
  const dirMid = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-mid-'));
  t.after(() => { try { fs.rmSync(dirMid, { recursive: true, force: true }); } catch {} });
  let midMs = Math.floor(Date.now() / 1000) * 1000;
  const storeMid = new LicenseStore(dirMid, protector);
  const mgrMid = new LicenseManager({ issuerKey: issuer.publicRaw, store: storeMid, clockStore: storeMid, machine, now: () => midMs, parseConfig: parseCompany });
  const rM = mgrMid.begin().request; mgrMid.confirmResponse(L.responseCode(issuer, rM));
  mgrMid.importFile(L.setupFile(issuer, rM, { config: L.COMPANIES.DH, issuedAt: Math.floor(midMs / 1000) - 60, expiresAt: Math.floor(midMs / 1000) + 3600 }));
  assert.equal(mgrMid.stillValid(), true);
  midMs -= 3600 * 1000; // lùi 1 giờ (< CHECK_TTL_MS âm!)
  assert.equal(mgrMid.stillValid(), false);
});

test('TC-71 & LC-48: nâng cấp từ 1.12.0 (chưa có clock.hakclk) khởi tạo neo mốc; xóa clock.hakclk trên hồ sơ 1.13.0 đã kích hoạt → fail closed LICENSE_CLOCK_INVALID', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-anchor-'));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const issuer = L.makeIssuer();
  const machine = () => fingerprint('11111111-2222-3333-4444-555555555555', 'VOL-ANC');
  let nowSec = 1796209200;
  const anchorFile = path.join(dir, 'machine-anchor.json');
  const clockAnchor = {
    get: () => (fs.existsSync(anchorFile) ? JSON.parse(fs.readFileSync(anchorFile, 'utf8')).licenseClockMaxSec : null),
    set: (maxSec) => fs.writeFileSync(anchorFile, JSON.stringify({ licenseClockMaxSec: maxSec })),
  };

  // Giả lập bản 1.12.0 đã kích hoạt: đã lưu license.haklic, chưa từng có clock.hakclk và chưa có licenseClockMaxSec
  const legacyStore = new LicenseStore(dir, protector);
  const legacyMgr = new LicenseManager({ issuerKey: issuer.publicRaw, store: legacyStore, clockStore: {}, machine, now: () => nowSec * 1000, parseConfig: parseCompany });
  const r12 = legacyMgr.begin().request; legacyMgr.confirmResponse(L.responseCode(issuer, r12));
  legacyMgr.importFile(L.setupFile(issuer, r12, { config: L.COMPANIES.DH, issuedAt: nowSec - 60, expiresAt: nowSec + 86400 }));
  assert.equal(fs.existsSync(path.join(dir, CLOCK_FILE)), false);

  // Nâng cấp sang 1.13.0 (kèm clockAnchor): khởi tạo clock.hakclk + neo mốc thành công ngay lần chạy đầu
  const anchoredStore = new LicenseStore(dir, protector, { clockAnchor });
  const mgr13 = new LicenseManager({ issuerKey: issuer.publicRaw, store: anchoredStore, clockStore: anchoredStore, machine, now: () => nowSec * 1000, parseConfig: parseCompany });
  assert.equal(mgr13.check().ok, true);
  assert.equal(fs.existsSync(path.join(dir, CLOCK_FILE)), true);
  assert.equal(clockAnchor.get(), nowSec);

  // Sau khi đã neo mốc 1.13.0, kẻ gian xóa clock.hakclk và lùi đồng hồ → KHÔNG tự coi lần đầu, fail closed LICENSE_CLOCK_INVALID
  fs.rmSync(path.join(dir, CLOCK_FILE), { force: true });
  nowSec -= 3600;
  const freshMgr = new LicenseManager({ issuerKey: issuer.publicRaw, store: anchoredStore, clockStore: anchoredStore, machine, now: () => nowSec * 1000, parseConfig: parseCompany });
  const res = freshMgr.check();
  assert.equal(res.ok, false);
  assert.equal(res.code, 'LICENSE_CLOCK_INVALID');
});

test('LC-17: cấp lại / lỗi giấy phép từng hồ sơ trong 3 công ty (DH/HAKQN/HAK) cô lập hoàn toàn, lỗi một không chặn hồ sơ khác', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lc17-multi-'));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const issuer = L.makeIssuer();
  const machine = () => fingerprint('11111111-2222-3333-4444-555555555555', 'VOL-LC17');
  const nowSec = Math.floor(Date.now() / 1000);
  const rootClock = new LicenseStore(dir, protector);
  const archiveOf = (mst) => new LicenseStore(path.join(dir, 'licenses', mst), protector, { clockDir: dir });
  const mgrOf = (mst) => new LicenseManager({ issuerKey: issuer.publicRaw, store: archiveOf(mst), clockStore: rootClock, machine, parseConfig: parseCompany });

  const seed = (u, extra = {}) => {
    const comp = parseCompany(L.COMPANIES[u]);
    const m = mgrOf(comp.mstKey);
    const req = m.begin().request;
    m.confirmResponse(L.responseCode(issuer, req));
    m.importFile(L.setupFile(issuer, req, { config: L.COMPANIES[u], issuedAt: nowSec - 60, expiresAt: nowSec + 86400, ...extra }));
    return comp.mstKey;
  };
  const mstDh = seed('DH');
  const mstQn = seed('HAKQN');
  const mstHak = seed('HAK');

  // Làm hỏng tệp lưu trữ của DH (mô phỏng lỗi ổ/lỗi cấp lại công ty 1)
  fs.writeFileSync(archiveOf(mstDh).file, Buffer.from('corrupt-dh-archive'));
  assert.equal(mgrOf(mstDh).check().ok, false);

  // Công ty 2 (HAKQN) và 3 (HAK) vẫn kiểm tra hợp lệ và cấp lại độc lập bình thường
  assert.equal(mgrOf(mstQn).check().ok, true);
  assert.equal(mgrOf(mstHak).check().ok, true);
  const renewQn = mgrOf(mstQn);
  const reqNew = renewQn.begin().request;
  renewQn.confirmResponse(L.responseCode(issuer, reqNew));
  const out = renewQn.importFile(L.setupFile(issuer, reqNew, { config: { ...L.COMPANIES.HAKQN, DiaChi: 'Gia hạn Độc Lập' }, issuedAt: nowSec - 10, expiresAt: nowSec + 7200 }));
  assert.equal(out.config.DiaChi, 'Gia hạn Độc Lập');
  assert.equal(mgrOf(mstHak).check().ok, true);
});

test('TC-07, TC-14, LC-15, LC-46: hủy hoặc lỗi pha ghi DB khi gia hạn → hoàn nguyên giữ giấy phép cũ', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-renew-'));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const issuer = L.makeIssuer();
  const machine = () => fingerprint('11111111-2222-3333-4444-555555555555', 'VOL-REN');
  const nowSec = Math.floor(Date.now() / 1000);
  const store = new LicenseStore(dir, protector);
  const mgr = new LicenseManager({ issuerKey: issuer.publicRaw, store, machine, parseConfig: parseCompany });

  // Seed giấy phép 1 còn hạn 1 giờ
  const r0 = mgr.begin().request; mgr.confirmResponse(L.responseCode(issuer, r0));
  mgr.importFile(L.setupFile(issuer, r0, { config: { ...L.COMPANIES.DH, DiaChi: 'Địa chỉ CŨ' }, issuedAt: nowSec - 60, expiresAt: nowSec + 3600 }));
  const oldBytes = fs.readFileSync(store.file);

  const handlers = {};
  const win = { isDestroyed: () => false, webContents: { id: 1, mainFrame: { routingId: 1, url: 'file:///index.html' } } };
  const ev = { sender: win.webContents, senderFrame: win.webContents.mainFrame };
  let pickCanceled = true;
  let pickedFile = '';
  let failAfterImport = false;
  let archivedCount = 0;

  createLicenseUpdate({
    ipcMain: { handle: (ch, fn) => { handlers[ch] = fn; } },
    dialog: { showOpenDialog: async () => (pickCanceled ? { canceled: true } : { canceled: false, filePaths: [pickedFile] }) },
    clipboard: { writeText: () => {} },
    getWindow: () => win,
    manager: mgr,
    checkCompany: () => null,
    onArchived: () => { archivedCount += 1; },
    afterImport: async () => {
      if (failAfterImport) throw new Error('giả lập lỗi commit bindCompany / DON_VI');
      return { synced: true };
    },
  });

  // 1. Hủy ở bước chọn file → giữ nguyên license cũ
  const b1 = await handlers['licenseUpdate:begin'](ev);
  await handlers['licenseUpdate:confirm'](ev, undefined, L.responseCode(issuer, b1.request));
  const c1 = await handlers['licenseUpdate:importFile'](ev);
  assert.equal(c1.ok, false);
  assert.deepEqual(fs.readFileSync(store.file), oldBytes);
  assert.equal(mgr.check().config.DiaChi, 'Địa chỉ CŨ');

  // 2. Nạp file mới hợp lệ nhưng lỗi ở pha sau (afterImport / bindCompany) → phải hoàn nguyên file cũ + cache cũ
  const setupNew = path.join(dir, 'new.haksetup');
  fs.writeFileSync(setupNew, L.setupFile(issuer, b1.request, { config: { ...L.COMPANIES.DH, DiaChi: 'Địa chỉ MỚI' }, issuedAt: nowSec - 60, expiresAt: nowSec + 7200 }));
  pickCanceled = false; pickedFile = setupNew; failAfterImport = true;
  const c2 = await handlers['licenseUpdate:importFile'](ev);
  assert.equal(c2.ok, false);
  assert.deepEqual(fs.readFileSync(store.file), oldBytes, 'sau lỗi afterImport phải khôi phục lại license.haklic cũ');
  assert.equal(mgr.check().config.DiaChi, 'Địa chỉ CŨ');

  // 3. Thử lại thành công → lưu mới + gọi onArchived
  failAfterImport = false;
  const b2 = await handlers['licenseUpdate:begin'](ev);
  await handlers['licenseUpdate:confirm'](ev, undefined, L.responseCode(issuer, b2.request));
  fs.writeFileSync(setupNew, L.setupFile(issuer, b2.request, { config: { ...L.COMPANIES.DH, DiaChi: 'Địa chỉ MỚI' }, issuedAt: nowSec - 60, expiresAt: nowSec + 7200 }));
  const c3 = await handlers['licenseUpdate:importFile'](ev);
  assert.equal(c3.ok, true);
  assert.equal(mgr.check().config.DiaChi, 'Địa chỉ MỚI');
  assert.ok(archivedCount >= 1);
});
