'use strict';
/**
 * Cột "Ngày nạp" ở màn hình Thuê vận chuyển (đợt nạp) hiện theo ngày giờ Việt Nam.
 * createdAt là mốc ISO (UTC); trước khi sửa, nạp lúc 0h30 ngày 15/12 giờ Việt Nam hiện 14/12.
 */
process.env.TZ = 'UTC';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '../renderer/views/subcontract.js'), 'utf8');
const line = src.split('\n').find((l) => l.includes("label: 'Ngày nạp'"));

test('Cột "Ngày nạp" đổi mốc ISO sang ngày Việt Nam', () => {
  assert.ok(line, 'có cột Ngày nạp');
  const m = line.match(/render: (\(r\) => \{.*\}) \},?\s*$/);
  assert.ok(m, 'cột Ngày nạp có hàm render riêng (không còn fmt: date cắt chuỗi UTC)');
  const HAKVN = require('../shared/vnDate.js');
  const D = { dmy: (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '') };
  const render = vm.runInNewContext(m[1], { D, window: { HAKVN }, Date, Number });
  assert.equal(render({ createdAt: '2026-12-14T17:30:00.000Z' }), '15/12/2026');
  assert.equal(render({ createdAt: '2026-12-15T09:00:00.000Z' }), '15/12/2026');
  assert.equal(render({ createdAt: '' }), '');
});
