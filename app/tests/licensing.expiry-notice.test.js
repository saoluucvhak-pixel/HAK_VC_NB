'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { expiryNotice } = require('../main/licensing/expiryNotice');

const day = 86400000;
const expiry = Date.parse('2027-01-01T16:59:59Z');
const license = { ok: true, config: { mstKey: '0401447476' }, expiresAt: expiry / 1000 };

test('cảnh báo theo các mốc, số ngày làm tròn lên và thời điểm hết hạn', () => {
  let prior;
  assert.equal(expiryNotice(license, expiry - 31 * day), null);
  for (const limit of [30, 15, 7, 3, 1]) {
    const now = expiry - limit * day;
    const notice = expiryNotice(license, now, prior);
    assert.deepEqual([notice.milestone, notice.days, notice.expiresAt], [limit, limit, license.expiresAt]);
    assert.equal(expiryNotice(license, now + 500, notice), null);
    prior = notice;
  }
  assert.equal(expiryNotice(license, expiry - 500).days, 1);
  assert.equal(expiryNotice(license, expiry), null);
  assert.equal(expiryNotice({ ...license, ok: false }, expiry - day), null);
});

test('lưu trạng thái theo hồ sơ, tối đa một lần mỗi ngày Việt Nam và tính lại khi gia hạn', () => {
  const state = {};
  const now = expiry - 7 * day;
  state[license.config.mstKey] = expiryNotice(license, now);
  assert.equal(expiryNotice(license, now + day, state[license.config.mstKey]), null);
  const other = { ...license, config: { mstKey: '0401447476001' } };
  assert.equal(expiryNotice(other, now, state[other.config.mstKey]).milestone, 7);
  const renewed = { ...license, expiresAt: license.expiresAt + 10 * day / 1000 };
  assert.equal(expiryNotice(renewed, now, state[license.config.mstKey]), null);
  assert.equal(expiryNotice(renewed, now + day, state[license.config.mstKey]).milestone, 30);
  assert.notEqual(expiryNotice(license, now).day, expiryNotice(license, now + 1000).day);
});
