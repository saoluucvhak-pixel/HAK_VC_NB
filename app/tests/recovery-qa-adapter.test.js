'use strict';

const assert = require('node:assert/strict');
const { generateKeyPairSync } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { AppContext } = require('../main/app/AppContext');
const { storageKinds } = require('../main/repo/createStore');
const { RecoveryQa, recoveryQaKey } = require('../main/electron/recoveryQa');
const { PRODUCT } = require('../main/licensing/product');

const user = { username: 'chu.may', password: 'Cu123456' };
const credentials = { username: user.username, password: 'Moi123456', confirmPassword: 'Moi123456' };
const protector = { isEncryptionAvailable: () => true, encryptString: (text) => Buffer.from(text), decryptString: (bytes) => bytes.toString('utf8') };

for (const kind of storageKinds()) {
  test(`HAKR1 issuer QA → DGVC ${kind}: tài khoản thật, lưu yêu cầu, thu hồi phiên và chống replay`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-o04-'));
    const ctx = new AppContext({ configFile: path.join(home, 'config.json'), defaultStorage: kind });
    t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
    await ctx.init({ unitCode: 'DH', dataFolder: path.join(home, 'data'), loginMode: 'ACCOUNT', account: user });
    const session = await ctx.svc.auth.login(user);
    const { issueGrant } = await import('./fixtures/hak-recovery/hakr1-prototype.mjs');
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const policyFile = path.join(home, 'policy.json');
    assert.equal(recoveryQaKey(policyFile), null);
    fs.writeFileSync(policyFile, JSON.stringify({ qa: true, product: PRODUCT, publicKey: publicKey.export({ format: 'jwk' }).x }));
    const instant = Date.parse('2026-12-02T06:00:00Z');
    const options = { root: path.join(home, 'pending'), protector, publicKey: recoveryQaKey(policyFile), clock: () => instant,
      context: () => ({ store: ctx.store, auth: ctx.svc.auth, license: { mstKey: '0401447476001' }, machine: 'qa-machine' }) };
    const original = new RecoveryQa(options);
    const issueOptions = { privateKey, now: instant / 1000, ledger: new Map(), approvedProducts: [PRODUCT],
      capabilities: { [PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, channel: 'QA', reason: 'Kiểm tra adapter DGVC' } };
    const { request: first } = original.begin(user.username);
    const superseded = issueGrant(issueOptions, first);
    const { request } = original.begin(user.username, true);
    const response = issueGrant(issueOptions, request);
    assert.notEqual(request, first);
    const restored = new RecoveryQa(options);
    assert.equal(restored.begin(user.username).request, request);
    await assert.rejects(restored.reset({ ...credentials, response: superseded }, () => {}), { code: 'NO_PENDING' });
    const checkCaller = () => {};
    await assert.rejects(restored.reset({ ...credentials, response, confirmPassword: 'khác' }, checkCaller), { code: 'FORBIDDEN' });
    const invalid = new RecoveryQa({ ...options, clock: () => instant + 901000 });
    await assert.rejects(invalid.reset({ ...credentials, response }, checkCaller), { code: 'FORBIDDEN' });
    const queued = restored.reset({ ...credentials, response }, checkCaller);
    await assert.rejects(restored.reset({ ...credentials, response }, checkCaller), { code: 'FORBIDDEN' });
    assert.deepEqual(await queued, { username: user.username });
    assert.throws(() => ctx.svc.auth.check(session.token), { code: 'SESSION_EXPIRED' });
    assert.equal(ctx.store.all('AUDIT_LOG').filter((row) => row.action === 'AUTH_RESET_BY_RECOVERY_QA').length, 1);
    const restarted = new RecoveryQa(options);
    await assert.rejects(restarted.reset({ ...credentials, response }, checkCaller), { code: 'FORBIDDEN' });
    await assert.rejects(ctx.svc.auth.login(user), { code: 'AUTH_FAILED' });
    assert.ok((await ctx.svc.auth.login({ ...user, password: credentials.password })).token);
  });
}
