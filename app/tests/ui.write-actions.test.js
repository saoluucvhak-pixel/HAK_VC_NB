'use strict';
/** Danh sách lệnh GHI của giao diện (renderer/writeActions.js) phải bao trùm mọi lệnh có `writes` trong đặc tả API
 *  và chỉ chứa lệnh có thật trong bảng ROUTES — để D.api không nuốt kết quả của lệnh ghi khi đổi màn (STALE_CONTEXT). */
const test = require('node:test');
const assert = require('node:assert/strict');
const SPEC = require('../shared/api_spec.json');
const W = require('../renderer/writeActions');
const fs = require('node:fs');
const path = require('node:path');

test('writeActions: mọi lệnh có `writes` trong đặc tả đều là lệnh ghi', () => {
  const missing = SPEC.actions.filter((a) => Array.isArray(a.writes) && a.writes.length && !W.isWriteAction(a.action)).map((a) => a.action);
  assert.deepEqual(missing, []);
});
test('writeActions: không có lệnh lạ (mọi mục đều có trong đặc tả hoặc bảng ROUTES)', () => {
  const router = fs.readFileSync(path.join(__dirname, '../main/api/router.js'), 'utf8');
  const known = new Set(SPEC.actions.map((a) => a.action));
  const unknown = W.WRITE_ACTIONS.filter((a) => !known.has(a) && !router.includes(`'${a}'`));
  assert.deepEqual(unknown, []);
});
test('writeActions: lệnh đọc không bị coi là ghi; cờ kind ghi đè', () => {
  assert.equal(W.isWriteAction('contracts.list'), false);
  assert.equal(W.isWriteAction('contracts.save'), true);
  assert.equal(W.isWriteAction('contracts.list', 'write'), true);
  assert.equal(W.isWriteAction('contracts.save', 'read'), false);
});
test('index.html nạp writeActions.js trước app.js', () => {
  const html = fs.readFileSync(path.join(__dirname, '../renderer/index.html'), 'utf8');
  assert.ok(html.indexOf('writeActions.js') > 0 && html.indexOf('writeActions.js') < html.indexOf('"app.js"'));
});
