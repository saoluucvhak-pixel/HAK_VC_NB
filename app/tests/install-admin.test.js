'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { InstallAdmin } = require('../main/electron/installAdmin');
const protector = { isEncryptionAvailable: () => true, encryptString: (value) => Buffer.from(value), decryptString: (value) => value.toString() };

test('Install Admin bootstrap xác thực mới, SID khớp, grant đúng mục đích và dùng một lần', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-install-admin-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'install-admin.bin');
  const seen = [];
  let sid = null;
  let now = 0;
  const admin = new InstallAdmin({ file, protector, now: () => now, verifySid: async (purpose) => { seen.push(purpose); return sid; } });
  const active = () => {};
  await assert.rejects(admin.stepUp('company.import', active), { code: 'FORBIDDEN' });
  await assert.rejects(admin.enroll(active), { code: 'FORBIDDEN' });
  assert.equal(admin.status().enrolled, false);
  sid = 'S-1-5-21-123-456-789-1001';
  await admin.enroll(active);
  await assert.rejects(admin.enroll(active), { code: 'FORBIDDEN' });
  const consume = await admin.stepUp('company.import', active);
  assert.throws(() => consume('company.relink'), { code: 'FORBIDDEN' });
  consume('company.import');
  assert.throws(() => consume('company.import'), { code: 'FORBIDDEN' });
  const expired = await admin.stepUp('company.import', active);
  now = 120000;
  assert.throws(() => expired('company.import'), { code: 'FORBIDDEN' });
  sid = 'S-1-5-21-123-456-789-1002';
  await assert.rejects(admin.stepUp('company.import', active), { code: 'FORBIDDEN' });
  assert.deepEqual(seen, ['install.bootstrap', 'install.bootstrap', 'company.import', 'company.import', 'company.import']);
  fs.writeFileSync(file, 'corrupt');
  assert.throws(() => admin.status(), { code: 'INTEGRITY_ERROR' });
});
