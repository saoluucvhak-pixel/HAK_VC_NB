'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, createPublicKey } = require('node:crypto');
const vectors = require('./fixtures/hak-recovery/vectors.json');
const { PRODUCT } = require('../main/licensing/product');
const VECTOR_PUB = createPublicKey({
  key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(vectors.publicKey, 'base64url')]),
  format: 'der',
  type: 'spki',
});

async function setup(kind = 'COMPANY_ADMIN') {
  const protocol = await import('./fixtures/hak-recovery/hakr1-prototype.mjs');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const accountId = 'fixture-admin';
  const company = { companyId: 'fixture-company', databaseId: 'a0a1a2a3-0000-4000-8000-101112131415', mst: '0401447476-001' };
  const scope = kind === 'COMPANY_ADMIN' ? { kind, accountId, ...company } : { kind, accountId };
  const env = { product: PRODUCT, machine: Buffer.alloc(16, 1).toString('base64url'),
    installationId: Buffer.alloc(16, 2).toString('base64url'), companyId: company.companyId,
    database: company.databaseId, mst: company.mst, accountActive: (key) => key === accountId };
  const store = protocol.newStore({ [accountId]: { hash: 'old-hash', failedCount: 2 }, other: { hash: 'other-hash' } }, 'test-license');
  const now = 1796209200;
  const request = protocol.createRequest({ product: PRODUCT, machine: env.machine, installationId: env.installationId, now, scope, store });
  const issueOpts = { privateKey, now, ledger: new Map(), approvedProducts: [PRODUCT], capabilities: { [PRODUCT]: [kind] },
    requester: { verified: true, channel: 'QA', reason: 'Fixture HAK_VC_NB' } };
  const issue = (opts = issueOpts) => protocol.issueGrant(opts, request.wire);
  const verify = (wire, overrides = {}) => protocol.verifyGrant({ publicKey, now, store, env, expected: { kinds: [kind] }, ...overrides }, wire);
  return { protocol, env, store, now, request, issue, issueOpts, verify, accountId };
}

const wire = require('../main/licensing/recoveryWire');

test('đọc vector canonical chung và grants từ nguồn HAK đã ghim trực tiếp qua recoveryWire.js', async () => {
  const { canonicalize, parseCanonical } = await import('./fixtures/hak-recovery/hakr1-prototype.mjs');
  for (const { input, expected } of vectors.canonical) {
    assert.equal(canonicalize(input), expected);
    assert.equal(wire.canonicalize(input), expected);
  }
  for (const text of vectors.rejectCanonical) {
    assert.throws(() => parseCanonical(text));
    assert.throws(() => wire.parseCanonical(text));
  }
  for (const g of vectors.grants) {
    if (g.valid) {
      const parsed = wire.readGrantWire(g.wire, VECTOR_PUB);
      assert.equal(parsed.canonical, g.canonical);
    } else {
      assert.throws(() => wire.readGrantWire(g.wire, VECTOR_PUB));
    }
  }
});

for (const kind of ['COMPANY_ADMIN', 'INSTALL_ADMIN']) {
  test(`QA contract DGVC ${kind}: issuer tham chiếu bằng khóa QA, verifier, commit, chống phát lại`, async () => {
    const { protocol, now, request, issue, issueOpts, verify, store, env, accountId } = await setup(kind);
    assert.equal(request.request.expiresAt - now, 86400);
    assert.throws(() => issue({ ...issueOpts, capabilities: protocol.CAPABILITIES }), { code: 'CAPABILITY' });
    assert.throws(() => issue({ ...issueOpts, requester: null }), { code: 'REQUESTER_NOT_VERIFIED' });
    const response = issue();
    assert.throws(() => issue(), { code: 'REQUEST_ALREADY_ISSUED' });
    assert.throws(() => verify(response, { env: { ...env, machine: Buffer.alloc(16, 3).toString('base64url') } }), { code: 'MACHINE_MISMATCH' });
    assert.throws(() => verify(response, { now: now + 961 }), { code: 'GRANT_EXPIRED' });
    const verified = verify(response);
    assert.equal(verified.grant.expiresAt - now, 900);
    assert.equal(verified.grantExpiresAt - now, 300);
    protocol.applyRecovery(store, verified, 'new-hash', now);
    assert.equal(store.accounts[accountId].hash, 'new-hash');
    assert.equal(store.accounts.other.hash, 'other-hash');
    assert.equal(store.license, 'test-license');
    assert.throws(() => verify(response), { code: 'REQUEST_CONSUMED' });
  });
}

test('QA contract phục hồi journal ở hai phía ranh giới COMMITTING', async () => {
  for (const [point, roll, expected] of [['after-staged', 'rolled_back', 'old-hash'], ['after-account', 'rolled_forward', 'new-hash']]) {
    const { protocol, now, issue, verify, store, accountId } = await setup();
    const response = issue();
    assert.throws(() => protocol.applyRecovery(store, verify(response), 'new-hash', now, point), new RegExp(point));
    assert.equal(protocol.recover(store), roll);
    assert.equal(store.accounts[accountId].hash, expected);
    if (roll === 'rolled_forward') assert.throws(() => verify(response), { code: 'REQUEST_CONSUMED' });
    else assert.ok(verify(response));
  }
});
