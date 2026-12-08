'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { install } = require('../renderer/lsScope.js');

function fakeWindow() {
  const m = new Map();
  const ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
  return { localStorage: ls, _m: m };
}
const boot = (win) => install({}, win);

test('A→B→C→A: bộ lọc, tên đăng nhập, preset không rò sang công ty khác', () => {
  const win = fakeWindow(); const D = boot(win);
  D.setLsScope('INS-A'); D.ls.set('dgvc.lastUser', 'ketoan.a'); D.ls.set('dgvc.sf.last.hd', '{"q":"khach A"}'); D.scopedStorage().setItem('hak.sf.presets', '{"A":1}');
  D.setLsScope('INS-B');
  assert.equal(D.ls.get('dgvc.lastUser'), null); assert.equal(D.ls.get('dgvc.sf.last.hd'), null); assert.equal(D.scopedStorage().getItem('hak.sf.presets'), null);
  D.ls.set('dgvc.lastUser', 'admin.b');
  D.setLsScope('INS-C'); assert.equal(D.ls.get('dgvc.lastUser'), null);
  D.setLsScope('INS-A');
  assert.equal(D.ls.get('dgvc.lastUser'), 'ketoan.a'); assert.equal(D.ls.get('dgvc.sf.last.hd'), '{"q":"khach A"}'); assert.equal(D.scopedStorage().getItem('hak.sf.presets'), '{"A":1}');
  D.setLsScope('INS-B'); assert.equal(D.ls.get('dgvc.lastUser'), 'admin.b');
});

test('mở lại ứng dụng (cửa sổ mới, cùng localStorage) vẫn tách theo công ty', () => {
  const win = fakeWindow(); const D1 = boot(win); D1.setLsScope('INS-A'); D1.ls.set('dgvc.lastUser', 'a');
  const D2 = boot(win); D2.setLsScope('INS-B'); assert.equal(D2.ls.get('dgvc.lastUser'), null);
  const D3 = boot(win); D3.setLsScope('INS-A'); assert.equal(D3.ls.get('dgvc.lastUser'), 'a');
});

test('chưa biết công ty: không đọc, không ghi (kể cả storage bộ lọc)', () => {
  const win = fakeWindow(); const D = boot(win);
  assert.equal(D.ls.set('dgvc.lastUser', 'x'), false); assert.equal(D.ls.get('dgvc.lastUser'), null);
  assert.throws(() => D.scopedStorage().setItem('hak.sf.presets', '{}'));
  assert.equal(win._m.size, 0);
});

test('khóa chung cũ (trước 1.13.0): chuyển một lần cho công ty đầu tiên, các công ty sau không thấy', () => {
  const win = fakeWindow();
  win.localStorage.setItem('dgvc.lastUser', 'cu'); win.localStorage.setItem('dgvc.sf.last.hd', '{"q":"x"}'); win.localStorage.setItem('hak.sf.presets', '{"p":1}'); win.localStorage.setItem('dgvc.theme', 'dark');
  const D = boot(win); D.setLsScope('INS-A');
  assert.equal(D.ls.get('dgvc.lastUser'), 'cu'); assert.equal(D.scopedStorage().getItem('hak.sf.presets'), '{"p":1}');
  for (const k of ['dgvc.lastUser', 'dgvc.sf.last.hd', 'hak.sf.presets']) assert.equal(win.localStorage.getItem(k), null, `khóa chung ${k} phải bị xóa`);
  assert.equal(win.localStorage.getItem('dgvc.theme'), 'dark', 'theme là tùy chọn máy, giữ nguyên');
  D.setLsScope('INS-B'); assert.equal(D.ls.get('dgvc.lastUser'), null);
});

test('localStorage bị chặn / ném lỗi: không làm hỏng ứng dụng', () => {
  const D = install({}, { get localStorage() { throw new Error('blocked'); } });
  assert.doesNotThrow(() => D.setLsScope('INS-A')); assert.equal(D.ls.get('k'), null); assert.equal(D.ls.set('k', 'v'), false);
});

test('installId lạ được làm sạch, không chèn ký tự phân tách', () => {
  const win = fakeWindow(); const D = boot(win); D.setLsScope('../x@y z'); assert.equal(D.lsScope, '..xyz');
});
