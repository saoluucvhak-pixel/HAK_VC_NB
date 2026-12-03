'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { fromMainFrame, TaskDrain } = require('../main/electron/lifecycle');

test('IPC làm việc chỉ nhận khung chính của cửa sổ đã đăng ký', () => {
  const mainFrame = {};
  const webContents = { mainFrame };
  const window = { webContents, isDestroyed: () => false };
  assert.equal(fromMainFrame({ sender: webContents, senderFrame: mainFrame }, window), true);
  assert.equal(fromMainFrame({ sender: webContents, senderFrame: {} }, window), false);
  assert.equal(fromMainFrame({ sender: {}, senderFrame: mainFrame }, window), false);
  assert.equal(fromMainFrame({ sender: webContents }, window), false);
  assert.equal(fromMainFrame({ sender: webContents, senderFrame: mainFrame }, { ...window, isDestroyed: () => true }), false);
});

test('Drain đợi cả tác vụ nền được khởi tạo từ yêu cầu đang chạy', async () => {
  const tasks = new TaskDrain();
  let finishRequest;
  let finishBackup;
  const request = tasks.track('import.confirm', async () => {
    await new Promise((resolve) => { finishRequest = resolve; });
    tasks.track('backup.autoDaily', () => new Promise((resolve) => { finishBackup = resolve; }));
  });
  let drained = false;
  const transition = tasks.drain().then(() => { drained = true; });
  await Promise.resolve();
  assert.equal(tasks.draining, true);
  finishRequest();
  await request;
  assert.equal(drained, false);
  finishBackup();
  await transition;
  assert.equal(tasks.active.size, 0);
  assert.equal(drained, true);
});

test('Drain quá hạn cho phép thử lại và không hủy tác vụ đang chạy', async () => {
  const tasks = new TaskDrain();
  let finish;
  const pending = tasks.track('data.restore', () => new Promise((resolve) => { finish = resolve; }));
  await assert.rejects(tasks.drain(10), /data.restore/);
  assert.equal(tasks.draining, false);
  assert.equal(tasks.active.size, 1);
  finish();
  await pending;
  await tasks.drain();
  assert.equal(tasks.active.size, 0);
});
