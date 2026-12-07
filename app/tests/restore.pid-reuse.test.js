'use strict';
/** Nhật ký khôi phục: PID đơn thuần không chứng minh chủ còn sống. PID bị tái sử dụng bởi tiến trình khác → chủ cũ coi như đã chết. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { restoreOwnerAlive, processStartMs } = require('../main/repo/RestoreJournal');

const T0 = Date.parse('2026-12-07T01:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const alive = () => {};                                  // process.kill(pid,0) thành công
const gone = () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; };
const denied = () => { const e = new Error('EPERM'); e.code = 'EPERM'; throw e; };

test('PID không còn tồn tại → chủ đã chết', () => {
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0), startedAtMs: T0 - 60000 }, { kill: gone, startMsOf: () => null }), false);
});

test('PID tồn tại và thời điểm bắt đầu khớp nhật ký → chủ còn sống', () => {
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0), startedAtMs: T0 - 60000 }, { kill: alive, startMsOf: () => T0 - 60500 }), true);
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0), startedAtMs: T0 - 60000 }, { kill: denied, startMsOf: () => T0 - 60000 }), true, 'EPERM = tồn tại (tiến trình của người dùng khác)');
});

test('PID bị tái sử dụng: tiến trình hiện tại sinh RA SAU nhật ký → chủ cũ đã chết (không bị kẹt DATA_LOCKED)', () => {
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0), startedAtMs: T0 - 60000 }, { kill: alive, startMsOf: () => T0 + 3_600_000 }), false);
});

test('PID tồn tại nhưng khác thời điểm bắt đầu đã ghi → khác tiến trình', () => {
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0), startedAtMs: T0 - 60000 }, { kill: alive, startMsOf: () => T0 - 7_200_000 }), false);
});

test('không xác minh được định danh → an toàn: coi là còn sống', () => {
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0), startedAtMs: T0 - 60000 }, { kill: alive, startMsOf: () => null }), true);
});

test('nhật ký cũ (không startedAtMs) vẫn dùng được: chỉ so với createdAt', () => {
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0) }, { kill: alive, startMsOf: () => T0 + 120000 }), false);
  assert.equal(restoreOwnerAlive({ pid: 4242, createdAt: iso(T0) }, { kill: alive, startMsOf: () => T0 - 120000 }), true);
});

test('chính tiến trình này (cùng PID) không bị coi là chủ khác', () => {
  assert.equal(restoreOwnerAlive({ pid: process.pid, createdAt: iso(T0) }, { kill: alive, startMsOf: () => null }), false);
});

test('tiến trình thật: tiến trình con đang chạy → chủ còn sống; sau khi chết → không còn sống; start-time đọc được', async (t) => {
  const child = spawn(process.execPath, ['-e', 'setTimeout(()=>{},30000)'], { stdio: 'ignore' });
  t.after(() => { try { child.kill(); } catch { /* đã thoát */ } });
  await new Promise((r) => setTimeout(r, 300));
  const start = processStartMs(child.pid);
  if (start === null) t.diagnostic('không đọc được start-time trên nền tảng này — chỉ kiểm nhánh an toàn');
  else assert.ok(Math.abs(start - (Date.now() - 300)) < 15000, `start=${start} phải gần thời điểm vừa spawn`);
  const state = { pid: child.pid, createdAt: new Date().toISOString(), startedAtMs: start ?? undefined };
  assert.equal(restoreOwnerAlive(state), true);
  // PID "tái sử dụng": nhật ký ghi từ rất lâu trước khi tiến trình này sinh ra
  if (start !== null) assert.equal(restoreOwnerAlive({ pid: child.pid, createdAt: iso(start - 3_600_000), startedAtMs: start - 3_700_000 }), false);
  child.kill(); await new Promise((r) => child.once('exit', r));
  assert.equal(restoreOwnerAlive(state), false);
});
