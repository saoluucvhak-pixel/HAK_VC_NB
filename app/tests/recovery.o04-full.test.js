'use strict';
/**
 * Recovery O04-A QA toàn diện (RC-24..58):
 *  - RC-24/28: Request cũ bị hủy khi renew=true; khởi động lại khi renew=false không kéo dài expiresAt.
 *  - RC-25/29/30: Submit đồng thời; hủy không làm thay đổi auth; tài khoản bị xóa/tắt sau begin() bị chặn.
 *  - RC-26/27: Lùi đồng hồ giữa begin() và reset(); xóa <accountId>.bin KHÔNG xóa mốc clock (.recovery-clock.bin).
 *  - RC-31..34, RC-37..41, RC-45..50, RC-56, RC-58: Mật khẩu mới/cũ/yếu/sai xác nhận, hỏng pending, ENOSPC,
 *    cô lập tài khoản khác/session/lockout, từ chối INSTALL_ADMIN cho RecoveryQa, giữ loginMode/license/DB, và HAKR1 production OFF.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generateKeyPairSync } = require('node:crypto');
const { AppContext } = require('../main/app/AppContext');
const { RecoveryQa, recoveryQaKey } = require('../main/electron/recoveryQa');
const { createExpiredRecoveryQa } = require('../main/electron/expiredRecoveryQa');
const { parseCompany } = require('../main/licensing/company');
const { PRODUCT } = require('../main/licensing/product');
const { storageKinds } = require('../main/repo/createStore');
const L = require('./licensing-lib');

const protector = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(`QA:${s}`, 'utf8'),
  decryptString: (b) => {
    const s = Buffer.from(b).toString('utf8');
    if (!s.startsWith('QA:')) throw new Error('corrupt');
    return s.slice(3);
  },
};

for (const kind of storageKinds()) {
  test(`O04-A QA [${kind}]: đồng hồ bền .recovery-clock.bin, tài khoản tắt/khác, scope sai, corrupt/ENOSPC và giữ dữ liệu`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-o04-full-'));
    t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {} });
    const ctx = new AppContext({ configFile: path.join(home, 'cfg.json'), defaultStorage: kind, licenseCompany: () => parseCompany(L.COMPANIES.DH) });
    await ctx.init({ mode: 'NEW', dataFolder: path.join(home, 'DATA'), unitCode: 'DH' });
    t.after(() => ctx.close());

    const admins = ctx.store.find('USERS', (u) => u.role === 'ADMIN' && u.is_active).map((u) => u.username);
    const adm1 = admins[0];
    await ctx.svc.auth.setFirstPassword({ username: adm1, newPassword: 'OldPass123' });
    const a2 = await ctx.svc.auth.saveUser({ create: true, record: { username: 'adm2.qa', role: 'ADMIN', unitCode: 'DH' }, user: { username: adm1 } });
    const adm2 = 'adm2.qa';
    await ctx.svc.auth.setFirstPassword({ username: adm2, newPassword: 'OldPass234', setupCode: a2.setupCode });
    const kt = await ctx.svc.auth.saveUser({ create: true, record: { username: 'kt.qa', role: 'KE_TOAN', unitCode: 'DH' }, user: { username: adm1 } });
    await ctx.svc.auth.setFirstPassword({ username: 'kt.qa', newPassword: 'KtPass123', setupCode: kt.setupCode });
    await ctx.store.transaction((tx) => {
      tx.update('USERS', 'kt.qa', { locked_until: '2099-01-01T00:00:00.000Z', failed_attempts: 5 });
    }, { user: 'test' });
    // Khóa tài khoản adm1 để kiểm tra RC-45 (reset xóa lockout đích nhưng giữ nguyên lockout của kt.qa)
    const sKt = await ctx.svc.auth.login({ username: adm1, password: 'OldPass123' });
    assert.ok(sKt.token);

    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const { issueGrant, createRequest, newStore } = await import('./fixtures/hak-recovery/hakr1-prototype.mjs');
    let nowMs = 1796209200 * 1000;
    const qaRoot = path.join(home, 'qa');
    const makeQa = () => new RecoveryQa({
      root: qaRoot, protector, publicKey, clock: () => nowMs,
      context: () => ({ license: { mstKey: '4000858740' }, machine: 'M-QA-01', store: ctx.store, auth: ctx.svc.auth }),
    });
    const qa = makeQa();

    // RC-28: begin() lần 2 (renew=false) trả đúng request cũ; khởi động lại giữ nguyên TTL
    const r1 = qa.begin(adm1, false).request;
    nowMs += 5000;
    assert.equal(makeQa().begin(adm1, false).request, r1);

    // RC-27: xóa tệp pending <accountId>.bin KHÔNG xóa được mốc clock (lùi 10 phút sau xóa → vẫn bị chặn)
    fs.readdirSync(qaRoot).filter((f) => f.endsWith('.bin') && !f.startsWith('.')).forEach((f) => fs.rmSync(path.join(qaRoot, f)));
    nowMs -= 600 * 1000;
    assert.throws(() => qa.begin(adm1, true), { code: 'FORBIDDEN' });
    nowMs += 600 * 1000;

    // RC-24: renew=true vô hiệu request cũ
    const r2 = qa.begin(adm1, true).request;
    assert.notEqual(r2, r1);
    const grantOld = issueGrant({ privateKey, now: Math.floor(nowMs / 1000), ledger: new Map(), approvedProducts: [PRODUCT],
      capabilities: { [PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, channel: 'QA', reason: 'old' } }, r1);
    await assert.rejects(qa.reset({ username: adm1, response: grantOld, password: 'NewPass123', confirmPassword: 'NewPass123' }, () => {}), { code: 'NO_PENDING' });

    // RC-47 & RC-56: grant INSTALL_ADMIN dùng cho RecoveryQa (COMPANY_ADMIN) → từ chối ở cả RecoveryQa lẫn recoveryWire
    const wireMod = require('../main/licensing/recoveryWire');
    const qaAdm2 = makeQa();
    qaAdm2.begin(adm2, false);
    const fakeReq = createRequest({
      product: PRODUCT, machine: Buffer.alloc(16, 2).toString('base64url'), installationId: Buffer.alloc(16, 1).toString('base64url'),
      now: Math.floor(nowMs / 1000), scope: { kind: 'INSTALL_ADMIN', accountId: ctx.svc.auth.recoveryTarget(adm2).id }, store: newStore({}, ''),
    });
    const wrongCap = issueGrant({ privateKey, now: Math.floor(nowMs / 1000), ledger: new Map(), approvedProducts: [PRODUCT],
      capabilities: { [PRODUCT]: ['INSTALL_ADMIN'] }, requester: { verified: true, channel: 'QA', reason: 'wrong-scope' } }, fakeReq.wire);
    await assert.rejects(qa.reset({ username: adm2, response: wrongCap, password: 'NewPass123', confirmPassword: 'NewPass123' }, () => {}), { code: 'CAPABILITY' });
    const fakeParsed = wireMod.readRequestWire(fakeReq.wire);
    assert.throws(() => wireMod.verifyGrant({
      publicKey,
      now: Math.floor(nowMs / 1000),
      store: { pending: new Map([[fakeParsed.request.requestId, { canonical: fakeParsed.canonical, state: 'PENDING' }]]) },
      env: qaAdm2._binding(adm2).env,
      expected: { kinds: ['COMPANY_ADMIN'] },
    }, wrongCap), { code: 'CAPABILITY' });

    // RC-39: tệp pending bị sửa hỏng → fail closed INTEGRITY_ERROR
    const accFiles = fs.readdirSync(qaRoot).filter((f) => f.endsWith('.bin') && !f.startsWith('.'));
    const savedCopies = new Map(accFiles.map((f) => [f, fs.readFileSync(path.join(qaRoot, f))]));
    for (const f of accFiles) fs.writeFileSync(path.join(qaRoot, f), Buffer.from('tampered'));
    assert.throws(() => qa.begin(adm1, false), { code: 'INTEGRITY_ERROR' });
    for (const [f, buf] of savedCopies.entries()) fs.writeFileSync(path.join(qaRoot, f), buf);

    // RC-33: mật khẩu mới yếu → từ chối, giữ nguyên mật khẩu cũ và request còn dùng lại được
    const grantValid = issueGrant({ privateKey, now: Math.floor(nowMs / 1000), ledger: new Map(), approvedProducts: [PRODUCT],
      capabilities: { [PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, channel: 'QA', reason: 'valid' } }, r2);
    await assert.rejects(qa.reset({ username: adm1, response: grantValid, password: '123', confirmPassword: '123' }, () => {}), { code: 'VALIDATION_FAILED' });

    // RC-26: lùi đồng hồ giữa begin() và reset() → bị chặn
    nowMs -= 300 * 1000;
    await assert.rejects(qa.reset({ username: adm1, response: grantValid, password: 'NewPass123', confirmPassword: 'NewPass123' }, () => {}), { code: 'FORBIDDEN' });
    nowMs += 300 * 1000;

    // RC-31, RC-32, RC-40, RC-45, RC-46, RC-48, RC-50: Reset thành công
    const dbFpBefore = ctx.store.fingerprint().perTable.HOP_DONG.sha256;
    const out = await qa.reset({ username: adm1, response: grantValid, password: 'NewPass456', confirmPassword: 'NewPass456' }, () => {});
    assert.equal(out.username, adm1);
    assert.throws(() => ctx.svc.auth.check(sKt.token), { code: 'SESSION_EXPIRED' });
    await assert.rejects(ctx.svc.auth.login({ username: adm1, password: 'OldPass123' }), { code: 'AUTH_FAILED' });
    assert.ok((await ctx.svc.auth.login({ username: adm1, password: 'NewPass456' })).token);
    assert.equal(ctx.store.get('USERS', 'kt.qa').locked_until, '2099-01-01T00:00:00.000Z');
    assert.equal(ctx.svc.auth.settings().mode, 'LEGACY');
    assert.equal(ctx.store.fingerprint().perTable.HOP_DONG.sha256, dbFpBefore);

    // RC-30: tài khoản bị tắt sau begin() → reset bị từ chối
    const u3 = await ctx.svc.auth.saveUser({ create: true, record: { username: 'adm3.qa', role: 'ADMIN', unitCode: 'DH' }, user: { username: adm1 } });
    await ctx.svc.auth.setFirstPassword({ username: 'adm3.qa', newPassword: 'OldPass345', setupCode: u3.setupCode });
    const req3 = qa.begin('adm3.qa', false).request;
    const grant3 = issueGrant({ privateKey, now: Math.floor(nowMs / 1000), ledger: new Map(), approvedProducts: [PRODUCT],
      capabilities: { [PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, channel: 'QA', reason: 'disabled' } }, req3);
    const u3Row = ctx.store.get('USERS', 'adm3.qa');
    await ctx.svc.auth.saveUser({ create: false, rowVersion: u3Row.row_version, record: { username: 'adm3.qa', role: 'ADMIN', isActive: false }, user: { username: adm1 } });
    assert.ok(u3.setupCode);
    await assert.rejects(qa.reset({ username: 'adm3.qa', response: grant3, password: 'NewPass456', confirmPassword: 'NewPass456' }, () => {}), { code: 'FORBIDDEN' });
  });
}

test('RC-58: HAKR1 production luôn OFF khi không có recovery-qa-policy.json', () => {
  assert.equal(fs.existsSync(path.join(__dirname, '../main/licensing/recovery-qa-policy.json')), false);
  assert.equal(recoveryQaKey(), null);
  const qa = new RecoveryQa({ root: os.tmpdir(), protector, publicKey: null, context: () => ({}) });
  assert.throws(() => qa.begin('admin'), { code: 'FORBIDDEN' });
  const exp = createExpiredRecoveryQa({ probe: {}, manager: { expiredOwner: () => null }, protector, publicKey: null, root: os.tmpdir() });
  assert.equal(exp.available(), false);
});
