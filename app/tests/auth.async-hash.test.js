'use strict';
/** Pha 1 (1.13.1) — băm scrypt bất đồng bộ: cùng byte với bản đồng bộ, không khóa vòng lặp sự kiện, hồ sơ cũ vẫn đăng nhập được;
 *  setup.init ghi thời gian từng bước; hai lệnh khởi tạo chạy chồng chỉ một lệnh thành công. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword, hashPasswordAsync, ownerAccount, ownerAccountAsync } = require('../main/services/AuthService');
const { AppContext } = require('../main/app/AppContext');
const { Router } = require('../main/api/router');

test('hashPasswordAsync cho đúng byte như hashPassword (cùng muối, cùng tham số scrypt N=16384 r=8 p=1)', async () => {
  const salt = '00112233445566778899aabbccddeeff';
  assert.equal(await hashPasswordAsync('MatKhau2026', salt), hashPassword('MatKhau2026', salt));
  assert.equal(hashPassword('MatKhau2026', salt), crypto.scryptSync('MatKhau2026', Buffer.from(salt, 'hex'), 64, { N: 16384, r: 8, p: 1 }).toString('hex'));
  const a = await ownerAccountAsync({ username: 'chu.may', password: 'ChuMay2026' }, 'DH');
  assert.equal(a.password_hash, hashPassword('ChuMay2026', a.password_salt));
  assert.equal(a.password_algo, ownerAccount({ username: 'chu.may', password: 'ChuMay2026' }, 'DH').password_algo);
});
test('băm bất đồng bộ không khóa vòng lặp sự kiện', async () => {
  let ticks = 0; const timer = setInterval(() => { ticks += 1; }, 1);
  await Promise.all([1, 2, 3, 4].map((i) => hashPasswordAsync(`MatKhau${i}2026`, crypto.randomBytes(16).toString('hex'))));
  clearInterval(timer);
  assert.ok(ticks >= 3, `vòng lặp sự kiện phải chạy trong lúc băm (ticks=${ticks})`);
});
test('setup.init: đăng nhập chủ máy bằng băm bất đồng bộ; ghi thời gian từng bước; init chạy chồng chỉ một lệnh thành công', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-async-hash-'));
  const logs = [];
  const ctx = new AppContext({ configFile: path.join(home, 'config.json'), defaultStorage: 'json', log: (m) => logs.push(m) });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const r = new Router(ctx);
  const dataFolder = path.join(home, 'data');
  const [a, b] = await Promise.all([
    r.handle('setup.init', { dataFolder, unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'chu.may', password: 'ChuMay2026' } }),
    r.handle('setup.init', { dataFolder: path.join(home, 'data2'), unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'chu.may', password: 'ChuMay2026' } }),
  ]);
  assert.equal([a, b].filter((x) => x.ok).length, 1, 'chỉ một lệnh khởi tạo thành công');
  const line = logs.find((l) => /^setup\.init NEW OK/.test(l));
  assert.ok(line && /bam-mat-khau=\d+ms/.test(line) && /seed-danh-muc=\d+ms/.test(line) && /bind-company=\d+ms/.test(line), `nhật ký thời gian: ${logs.join(' | ')}`);
  assert.ok(!/ChuMay2026/.test(logs.join('\n')), 'nhật ký không chứa mật khẩu');
  assert.ok(ctx.timings && ctx.timings.outcome === 'OK');
  const login = await r.handle('auth.login', { username: 'chu.may', password: 'ChuMay2026' });
  assert.ok(login.ok && login.data.token);
  assert.equal((await r.handle('auth.login', { username: 'chu.may', password: 'SaiMatKhau1' })).error.code, 'AUTH_FAILED');
  // đổi mật khẩu (băm cũ + băm mới bất đồng bộ) rồi đăng nhập lại
  const ch = await r.handle('auth.changePassword', { oldPassword: 'ChuMay2026', newPassword: 'MatKhauMoi2026' }, login.data.token);
  assert.ok(ch.ok, JSON.stringify(ch.error));
  assert.ok((await r.handle('auth.login', { username: 'chu.may', password: 'MatKhauMoi2026' })).ok);
});
