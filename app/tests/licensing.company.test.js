'use strict';
/** Thông tin công ty theo giấy phép (CapPhep): bắt buộc có, đối chiếu mã số thuế với dữ liệu, cài mới / cập nhật, nêu rõ lý do. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseCompany, normalizeMst, mismatchReason } = require('../main/licensing/company');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { AppContext } = require('../main/app/AppContext');
const { Router } = require('../main/api/router');
const { storageKinds } = require('../main/repo/createStore');
const { fingerprint } = require('../main/licensing/machineId');
const P = require('../main/licensing/protocol');
const L = require('./licensing-lib');

const C = (unit) => parseCompany(L.COMPANIES[unit]);
const MACHINE = fingerprint('11111111-2222-3333-4444-555555555555', 'S');
const data = async (r, a, p, t) => { const x = await r.handle(a, p, t); assert.equal(x.ok, true, JSON.stringify(x.error)); return x.data; };

test('mã số thuế: so theo chữ số, chi nhánh khác công ty mẹ', () => {
  assert.equal(normalizeMst(' 0401447476-001 '), '0401447476001');
  assert.equal(C('CNHAK').mstKey, '0401447476001'); assert.equal(C('HAK').mstKey, '0401447476');
  assert.notEqual(C('CNHAK').mstKey, C('HAK').mstKey);
  assert.equal(mismatchReason(C('DH'), { name: 'Đại Hiệp', taxCode: '4000858740' }), null);
  assert.equal(mismatchReason(C('DH'), { name: 'X', taxCode: '' }), null, 'dữ liệu chưa có MST → nhận theo giấy phép');
  const why = mismatchReason(C('DH'), { name: 'Công ty TNHH Hoàng Anh Khôi', taxCode: '0401447476' });
  assert.match(why, /Đại Hiệp.*4000858740.*Hoàng Anh Khôi.*0401447476.*Mã số thuế không giống nhau/s);
});

test('giấy phép phải mang thông tin công ty: {} / thiếu tên / MST sai bị từ chối', () => {
  for (const bad of [{}, null, [], { TenCty: 'A' }, { TenCty: 'A', MST: '123' }, { TenCty: '', MST: '4000858740' }, { TenCty: 'A', MST: '4000858740', DiaChi: 5 }, { TenCty: 'A'.repeat(201), MST: '4000858740' }]) {
    assert.throws(() => parseCompany(bad), (e) => e instanceof P.LicenseError && e.code === 'LICENSE_NO_COMPANY', JSON.stringify(bad).slice(0, 40));
  }
  assert.equal(parseCompany({ TenCty: ' Công  ty ', MST: '4000858740' }).TenCty, 'Công ty');
});

test('manager: file .haksetup cấu hình {} (không có công ty) không được lưu; có công ty thì lưu và đọc lại', () => {
  const issuer = L.makeIssuer(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-co-'));
  const mk = () => new LicenseManager({ issuerKey: issuer.publicRaw, store: new LicenseStore(dir, L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  const m = mk(); const { request } = m.begin(); m.confirmResponse(L.responseCode(issuer, request));
  assert.throws(() => m.importFile(L.setupFile(issuer, request, { config: {} })), (e) => e.code === 'LICENSE_NO_COMPANY');
  assert.equal(mk().check().ok, false);
  // đối chiếu bổ sung từ app (accept) ném lỗi → chưa lưu gì
  assert.throws(() => m.importFile(L.setupFile(issuer, request), { accept: () => { throw new P.LicenseError('khác công ty', 'LICENSE_COMPANY_MISMATCH'); } }), /khác công ty/);
  assert.equal(mk().check().ok, false);
  m.importFile(L.setupFile(issuer, request));
  const again = mk().check(); assert.equal(again.ok, true); assert.equal(again.config.mstKey, '4000858740');
  assert.equal(mk().company().TenCty, L.COMPANIES.DH.TenCty);
});

for (const kind of storageKinds()) {
  const make = (t, lic) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-bind-'));
    let current = lic;
    const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: kind, licenseCompany: () => current });
    t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
    return { ctx, home, folder: path.join(home, 'data'), set: (c) => { current = c; } };
  };

  test(`cài mới: công ty trong app = giấy phép (tên, địa chỉ, SĐT, MST); chỉ đơn vị trùng MST được chọn (${kind})`, async (t) => {
    const lic = parseCompany({ ...L.COMPANIES.DH, TenCty: 'Công ty TNHH Đại Hiệp (đổi tên)', DiaChi: 'Địa chỉ mới 1', SDT: '0905000111' });
    const { ctx, folder } = make(t, lic);
    const units = ctx.installableUnits(); assert.deepEqual(units.filter((u) => u.matchesLicense).map((u) => u.unitCode), ['DH']);
    assert.equal(ctx.status().licenseCompany.taxCode, '4000858740');
    await assert.rejects(ctx.init({ dataFolder: folder, unitCode: 'HAKQN' }), (e) => e.code === 'LICENSE_COMPANY_MISMATCH' && /4000858740.*4000956057/s.test(e.message));
    assert.equal(fs.existsSync(folder), false, 'sai công ty thì không tạo dữ liệu');
    await ctx.init({ dataFolder: folder, unitCode: 'DH' });
    const u = ctx.store.get('DON_VI', 'DH');
    assert.deepEqual([u.unit_name, u.address, u.phone, u.tax_code], ['Công ty TNHH Đại Hiệp (đổi tên)', 'Địa chỉ mới 1', '0905000111', '4000858740']);
    assert.equal(ctx.readConfig().licenseBinding.mst, '4000858740');
    assert.equal(ctx.store.get('DON_VI', 'HAKQN').unit_name, 'Công ty TNHH Hoàng Anh Khôi Quảng Nam', 'đơn vị khác không bị đụng');
  });

  test(`mở lại: khớp MST → giữ nguyên; giấy phép đổi thông tin (cùng MST) → cập nhật đúng một lần + nhật ký; khác MST → từ chối kèm lý do (${kind})`, async (t) => {
    const { ctx, folder, set } = make(t, C('DH'));
    await ctx.init({ dataFolder: folder, unitCode: 'DH' });
    assert.equal((await ctx.bindCompany()).synced, false);
    // người dùng sửa địa chỉ trong app: không bị ghi đè khi giấy phép không đổi
    await ctx.store.transaction((tx) => { tx.update('DON_VI', 'DH', { address: 'Sửa tay trong app' }); }, { user: 'k' });
    assert.equal((await ctx.bindCompany()).synced, false); assert.equal(ctx.store.get('DON_VI', 'DH').address, 'Sửa tay trong app');
    // cấp lại giấy phép có địa chỉ / SĐT mới → app lấy theo giấy phép
    set(parseCompany({ ...L.COMPANIES.DH, DiaChi: 'Địa chỉ theo giấy phép mới', SDT: '0900000000' }));
    assert.equal((await ctx.bindCompany()).synced, true);
    const u = ctx.store.get('DON_VI', 'DH'); assert.deepEqual([u.address, u.phone], ['Địa chỉ theo giấy phép mới', '0900000000']);
    assert.equal(ctx.store.all('AUDIT_LOG').filter((a) => a.action === 'LICENSE_COMPANY_SYNC').length, 1);
    assert.equal((await ctx.bindCompany()).synced, false);
    // giấy phép của công ty khác
    set(C('HAKQN'));
    await assert.rejects(ctx.bindCompany(), (e) => e.code === 'LICENSE_COMPANY_MISMATCH' && /Hoàng Anh Khôi Quảng Nam.*4000956057.*Đại Hiệp.*4000858740/s.test(e.message) && e.details.data.taxCode === '4000858740');
    assert.match(ctx.companyMismatch(C('HAKQN')), /không giống nhau/); assert.equal(ctx.companyMismatch(C('DH')), null);
  });

  test(`dùng dữ liệu có sẵn của công ty khác: không gắn vào bản cài, cấu hình giữ nguyên (${kind})`, async (t) => {
    const a = make(t, C('HAKQN')); await a.ctx.init({ dataFolder: a.folder, unitCode: 'HAKQN' }); a.ctx.close();
    const b = make(t, C('DH'));
    await assert.rejects(b.ctx.init({ mode: 'ATTACH', dataFolder: a.folder }), (e) => e.code === 'LICENSE_COMPANY_MISMATCH');
    assert.equal(b.ctx.store, null); assert.equal(b.ctx.readConfig().dataFolder, undefined, 'không nhớ thư mục của công ty khác');
    const c = make(t, C('HAKQN')); const r = await c.ctx.init({ mode: 'ATTACH', dataFolder: a.folder }); assert.equal(r.unitCode, 'HAKQN');
  });

  test(`khôi phục mật khẩu qua router: giấy phép khác công ty bị từ chối kèm lý do (${kind})`, async (t) => {
    const { ctx, folder } = make(t, C('DH'));
    const host = { peekRecoveryTicket: (v) => { assert.equal(v, 'T'); return { company: current }; }, consumeRecoveryTicket() {} }; let current = C('HAKQN');
    const r = new Router(ctx, { host });
    await data(r, 'setup.init', { unitCode: 'DH', dataFolder: folder, loginMode: 'ACCOUNT', account: { username: 'chu.may', password: 'ChuMay2026' } });
    const bad = await r.handle('auth.resetByLicense', { ticket: 'T', newPassword: 'MatKhauMoi2026' });
    assert.equal(bad.error.code, 'FORBIDDEN'); assert.match(bad.error.message, /4000956057.*4000858740/s);
    assert.equal((await r.handle('auth.login', { username: 'chu.may', password: 'ChuMay2026' })).ok, true, 'mật khẩu cũ còn nguyên');
    current = C('DH');
    assert.equal((await r.handle('auth.resetByLicense', { ticket: 'T', newPassword: 'MatKhauMoi2026' })).ok, true);
  });
}
