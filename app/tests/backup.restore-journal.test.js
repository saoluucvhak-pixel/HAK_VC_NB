'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createStorage, newStore, storageKinds } = require('../main/repo/createStore');
const { AppContext } = require('../main/app/AppContext');

for (const kind of storageKinds()) {
  test(`[${kind}] mở app sau khi tiến trình khôi phục chết giữa lúc thay kho`, (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-restore-crash-'));
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    const root = path.join(home, 'data');
    createStorage(root, { installCode: 'DH', unitCode: 'DH' }, kind);
    const original = newStore(root, {}, kind).open();
    const databaseId = original.databaseId;
    original.close();
    const side = path.join(root, 'subcontract');
    fs.mkdirSync(side);
    fs.writeFileSync(path.join(side, 'batches.json'), '[1,2,3]');
    const configFile = path.join(home, 'dgvc-config.json');
    fs.writeFileSync(configFile, JSON.stringify({ dataFolder: root }));
    execFileSync(process.execPath, ['-e', `
      const { newStore } = require(${JSON.stringify(require.resolve('../main/repo/createStore'))});
      const { beginRestore } = require(${JSON.stringify(require.resolve('../main/repo/RestoreJournal'))});
      const fs = require('node:fs');
      const path = require('node:path');
      const [root, kind] = process.argv.slice(1);
      const store = newStore(root, {}, kind).open();
      beginRestore(root, store, ['subcontract']);
      store.close();
      fs.rmSync(path.join(root, kind === 'json' ? 'manifest.json' : 'dgvc.sqlite'));
      fs.writeFileSync(path.join(root, 'subcontract', 'batches.json'), '[4]');
    `, root, kind]);
    const context = new AppContext({ configFile });
    assert.equal(context.status().initialized, true);
    assert.equal(context.storageKind(), kind);
    context.open();
    t.after(() => context.close());
    assert.equal(context.store.databaseId, databaseId);
    assert.equal(fs.readFileSync(path.join(side, 'batches.json'), 'utf8'), '[1,2,3]');
    assert.equal(fs.existsSync(path.join(root, '.dgvc-restore-journal')), false);
    context.close();
  });
}

test('journal có nội dung trước restore bị hỏng: dừng trước khi thay dữ liệu', (t) => {
  const { beginRestore, recoverRestore } = require('../main/repo/RestoreJournal');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-restore-corrupt-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  createStorage(root, { installCode: 'DH', unitCode: 'DH' }, 'json');
  const store = newStore(root, {}, 'json').open();
  try { beginRestore(root, store, []); } finally { store.close(); }
  const pending = path.join(root, '.dgvc-restore-journal');
  fs.appendFileSync(path.join(pending, 'previous', 'manifest.json'), '\nmutated');
  const current = fs.readFileSync(path.join(root, 'manifest.json'));
  assert.throws(() => recoverRestore(root, 'json', { ownRestore: true }), { code: 'INTEGRITY_ERROR' });
  assert.deepEqual(fs.readFileSync(path.join(root, 'manifest.json')), current);
  assert.ok(fs.existsSync(path.join(pending, 'pending.json')));
});
