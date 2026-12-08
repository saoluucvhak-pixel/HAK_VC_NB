'use strict';

const assert = require('node:assert/strict');
const { generateKeyPairSync } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { AppContext } = require('../main/app/AppContext');
const { createExpiredRecoveryQa } = require('../main/electron/expiredRecoveryQa');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { parseCompany } = require('../main/licensing/company');
const { fingerprint } = require('../main/licensing/machineId');
const { storageKinds } = require('../main/repo/createStore');
const L = require('./licensing-lib');

const account = { username: 'qa.owner', password: 'Cu123456' };
const protector = { isEncryptionAvailable: () => true, encryptString: Buffer.from, decryptString: (bytes) => bytes.toString() };

for (const kind of storageKinds()) {
  test(`O04 ${kind}: đổi credential khi hết hạn giữ cổng giấy phép và dữ liệu nghiệp vụ`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-expired-o04-'));
    const company = parseCompany(L.COMPANIES.DH);
    const configFile = path.join(home, 'dgvc-config.json');
    const data = new AppContext({ configFile, defaultStorage: kind, licenseCompany: () => company });
    t.after(() => { data.close(); fs.rmSync(home, { recursive: true, force: true }); });
    await data.init({ unitCode: 'DH', dataFolder: path.join(home, 'data'), loginMode: 'ACCOUNT', account });
    await data.migrated;
    const rows = data.store.all('DON_VI');
    data.close();

    const instant = Date.now();
    let now = instant;
    const issuer = L.makeIssuer();
    const machine = () => fingerprint('11111111-2222-3333-4444-555555555555', 'QA');
    const manager = new LicenseManager({ issuerKey: issuer.publicRaw, store: new LicenseStore(path.join(home, 'license'), L.fakeProtector),
      machine, now: () => now, parseConfig: parseCompany });
    const activation = manager.begin().request;
    manager.confirmResponse(L.responseCode(issuer, activation));
    const start = Math.floor(instant / 1000);
    manager.importFile(L.setupFile(issuer, activation, { config: L.COMPANIES.DH, issuedAt: start - 30, expiresAt: start + 30 }));
    const licensePath = path.join(home, 'license', 'license.haklic');
    const before = fs.readFileSync(licensePath);
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const probe = new AppContext({ configFile, defaultStorage: kind });
    const adapter = createExpiredRecoveryQa({ probe, manager, protector, publicKey, root: path.join(home, 'pending') });
    assert.equal(adapter.available(), false, 'giấy phép còn hạn thuộc luồng đăng nhập');
    now = instant - 60000;
    assert.equal(adapter.available(), false, 'giấy phép từ tương lai không hợp lệ');
    now = instant + 60000;
    assert.equal(manager.check().code, 'LICENSE_EXPIRED');
    assert.equal(adapter.available(), true);
    const caller = () => {};
    const { request } = await adapter.run('begin', { username: account.username }, caller);
    const { issueGrant } = await import('./fixtures/hak-recovery/hakr1-prototype.mjs');
    const response = issueGrant({ privateKey, now: start, ledger: new Map(), approvedProducts: [L.PRODUCT],
      capabilities: { [L.PRODUCT]: ['COMPANY_ADMIN'] }, requester: { verified: true, channel: 'QA', reason: 'QA recovery hết hạn' } }, request);
    const payload = { username: account.username, response, password: 'Moi123456', confirmPassword: 'Moi123456' };
    await assert.rejects(adapter.run('login', payload, caller), { code: 'FORBIDDEN' });
    assert.deepEqual(await adapter.run('reset', payload, caller), { username: account.username });
    await assert.rejects(adapter.run('reset', payload, caller), { code: 'FORBIDDEN' });
    assert.equal(manager.stillValid(), false);
    const strip = (buf) => { const r = JSON.parse(L.fakeProtector.unprotect(buf).toString('utf8')); delete r.clockFloor; return r; };
    assert.deepEqual(strip(fs.readFileSync(licensePath)), strip(before), 'giấy phép không đổi ngoài sàn đồng hồ');
    data.open();
    assert.deepEqual(data.store.all('DON_VI'), rows);
    assert.equal(data.store.all('AUDIT_LOG').filter((row) => row.action === 'AUTH_RESET_BY_RECOVERY_QA').length, 1);
    assert.ok((await data.svc.auth.login({ username: account.username, password: payload.password })).token);
    await data.migrated;
  });
}
