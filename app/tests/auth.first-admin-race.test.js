'use strict';
/** firstAdminOpen: hai yêu cầu đặt mật khẩu ADMIN đầu tiên chạy ĐỒNG THỜI không được cùng lọt ngoại lệ "không cần mã". */
const test = require('node:test');
const assert = require('node:assert/strict');
const { install } = require('./install');
const { AuthService } = require('../main/services/AuthService');

const PW = 'HakGroup2026';

test('hai ADMIN mẫu đặt mật khẩu không mã cùng lúc: đúng một người thành công, người kia bị từ chối AUTH_FAILED', async () => {
  const ctx = await install('DH', { withData: false }); const auth = new AuthService(ctx.store);
  const admins = ctx.store.find('USERS', (u) => u.role === 'ADMIN' && u.is_active).map((u) => u.username);
  assert.ok(admins.length >= 2, 'dữ liệu mẫu có ít nhất 2 ADMIN');
  assert.equal(auth.firstAdminOpen(), true);
  const settled = await Promise.allSettled(admins.slice(0, 2).map((username) => auth.setFirstPassword({ username, newPassword: PW })));
  const ok = settled.filter((r) => r.status === 'fulfilled'); const bad = settled.filter((r) => r.status === 'rejected');
  assert.equal(ok.length, 1, 'chỉ một ADMIN được dùng ngoại lệ bản cài mới');
  assert.equal(bad.length, 1);
  assert.equal(bad[0].reason.code, 'AUTH_FAILED');
  assert.equal(ctx.store.find('USERS', (u) => u.role === 'ADMIN' && u.password_hash).length, 1);
  assert.equal(auth.firstAdminOpen(), false);
});

test('nhiều yêu cầu đồng thời (cả hai người dùng mẫu và ADMIN) không tạo hơn một mật khẩu không mã', async () => {
  const ctx = await install('DH', { withData: false }); const auth = new AuthService(ctx.store);
  const names = ctx.store.find('USERS', (u) => u.is_active).map((u) => u.username).slice(0, 4);
  const settled = await Promise.allSettled(names.map((username) => auth.setFirstPassword({ username, newPassword: PW })));
  assert.ok(settled.filter((r) => r.status === 'fulfilled').length <= 1);
  assert.ok(ctx.store.find('USERS', (u) => u.password_hash).length <= 1);
});
