'use strict';
/** Mô tả E_QTY_INVALID / E_PRICE_NEGATIVE trong đặc tả phải khớp thông điệp thật của engine (engine/issues.js) — không còn "≤ 0" cũ. */
const test = require('node:test');
const assert = require('node:assert/strict');
const SPEC = require('../shared/api_spec.json');
const msg = (code) => SPEC.issues.find((i) => i.code === code).message;

test('đặc tả: E_QTY_INVALID nêu đúng quy tắc (khác 0, dòng bù trừ ghi số âm), không còn "≤ 0"', () => {
  assert.match(msg('E_QTY_INVALID'), /khác 0/); assert.match(msg('E_QTY_INVALID'), /số âm/);
  assert.doesNotMatch(msg('E_QTY_INVALID'), /≤ 0/);
});
test('đặc tả: E_PRICE_NEGATIVE nêu "quá lớn hoặc không hợp lệ" như engine', () => {
  assert.match(msg('E_PRICE_NEGATIVE'), /quá lớn hoặc không hợp lệ/);
});
