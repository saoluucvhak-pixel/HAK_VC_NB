'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppError } = require('../../shared/errors');
const { writeAtomic } = require('./Journal');

const NAME = '.dgvc-restore-journal';
const FORMAT = 1;
const SIDECARS = ['subcontract', 'archive'];
const REOPENING = new Set();
const allowed = (kind) => kind === 'json' ? ['manifest.json', 'tables', 'journal'] : ['dgvc.sqlite'];

function recoverablePaths(kind, sidecars) {
  return [...allowed(kind), ...sidecars];
}

function digestSaved(target, flush = false) {
  const digest = crypto.createHash('sha256');
  const buffer = Buffer.alloc(128 * 1024);
  function visit(file, relative) {
    const stat = fs.lstatSync(file);
    if (!stat.isDirectory() && !stat.isFile()) throw new AppError('INTEGRITY_ERROR', 'Nhật ký khôi phục chứa kiểu tệp không hợp lệ.');
    digest.update(JSON.stringify([relative, stat.isDirectory() ? 'dir' : 'file', stat.isFile() ? stat.size : 0]));
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) visit(path.join(file, name), path.join(relative, name));
      return;
    }
    const fd = fs.openSync(file, flush ? 'r+' : 'r');
    try {
      if (flush) fs.fsyncSync(fd);
      let size;
      while ((size = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) digest.update(buffer.subarray(0, size));
    } finally { fs.closeSync(fd); }
  }
  visit(target, '');
  return digest.digest('hex');
}

function beginRestore(root, store, sidecars) {
  const dir = path.join(root, NAME);
  fs.mkdirSync(dir, { mode: 0o700 });
  try {
    const backup = path.join(dir, 'previous');
    fs.mkdirSync(backup);
    const entries = recoverablePaths(store.storageKind, sidecars);
    const fingerprints = {};
    for (const name of entries) {
      const source = path.join(root, name);
      if (!fs.existsSync(source)) continue;
      const target = path.join(backup, name);
      if (name === 'dgvc.sqlite') store.snapshotDbTo(target);
      else fs.cpSync(source, target, { recursive: true });
      fingerprints[name] = digestSaved(target, true);
    }
    const state = { format: FORMAT, kind: store.storageKind, sidecars, pid: process.pid, host: os.hostname(),
      saved: Object.keys(fingerprints), fingerprints };
    writeAtomic(path.join(dir, 'pending.json'), Buffer.from(JSON.stringify(state)));
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

function reopenDuringRestore(root, reopen) {
  const key = path.resolve(root);
  REOPENING.add(key);
  try { return reopen(root); } finally { REOPENING.delete(key); }
}

function finishRestore(root) {
  const dir = path.join(root, NAME);
  // Chuyển trạng thái trước khi dọn để lần mở sau không chạy rollback sau commit.
  fs.renameSync(path.join(dir, 'pending.json'), path.join(dir, 'finished'));
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* dọn ở lần mở sau */ }
}

function hasPendingRestore(root) {
  return !!root && fs.existsSync(path.join(root, NAME, 'pending.json'));
}

function pendingRestoreKind(root) {
  if (!hasPendingRestore(root)) return null;
  try {
    const { kind } = JSON.parse(fs.readFileSync(path.join(root, NAME, 'pending.json'), 'utf8'));
    return kind === 'json' || kind === 'sqlite' ? kind : null;
  } catch { return null; }
}

function recoverRestore(root, kind, { ownRestore = false } = {}) {
  if (REOPENING.has(path.resolve(root))) return;
  const dir = path.join(root, NAME);
  if (!fs.existsSync(dir)) return;
  if (fs.existsSync(path.join(dir, 'finished')) || !hasPendingRestore(root)) {
    fs.rmSync(dir, { recursive: true, force: true });
    return;
  }
  let state;
  try { state = JSON.parse(fs.readFileSync(path.join(dir, 'pending.json'), 'utf8')); }
  catch { throw new AppError('INTEGRITY_ERROR', 'Nhật ký khôi phục không đọc được. Giữ lại kho để kiểm tra.'); }
  const { format, kind: savedKind, sidecars, pid, host, saved, fingerprints } = state || {};
  const entries = Array.isArray(sidecars) && sidecars.every((name) => SIDECARS.includes(name))
    ? recoverablePaths(kind, sidecars) : [];
  if (format !== FORMAT || savedKind !== kind || !entries.length || !Number.isSafeInteger(pid) || pid <= 0
      || typeof host !== 'string' || !Array.isArray(saved) || saved.some((name) => !entries.includes(name) || !/^[a-f0-9]{64}$/.test(fingerprints?.[name] || ''))
      || !allowed(kind).filter((name) => name !== 'journal').every((name) => saved.includes(name))) {
    throw new AppError('INTEGRITY_ERROR', 'Nhật ký khôi phục không hợp lệ. Giữ lại kho để kiểm tra.');
  }
  if (!ownRestore) {
    if (host !== os.hostname()) throw new AppError('DATA_LOCKED', 'Khôi phục đang chờ trên máy khác.');
    try {
      process.kill(pid, 0);
      throw new AppError('DATA_LOCKED', 'Tiến trình khôi phục vẫn đang chạy.');
    } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  const previous = path.join(dir, 'previous');
  for (const name of saved) {
    const source = path.join(previous, name);
    if (!fs.existsSync(source) || digestSaved(source) !== fingerprints[name]) {
      throw new AppError('INTEGRITY_ERROR', 'Bản trước khôi phục thiếu hoặc không còn nguyên vẹn.');
    }
  }
  if (kind === 'sqlite') {
    for (const suffix of ['-wal', '-shm']) fs.rmSync(path.join(root, 'dgvc.sqlite' + suffix), { force: true });
  }
  for (const name of entries) {
    const target = path.join(root, name);
    fs.rmSync(target, { recursive: true, force: true });
    if (saved.includes(name)) fs.cpSync(path.join(previous, name), target, { recursive: true });
  }
  finishRestore(root);
}

module.exports = { beginRestore, finishRestore, hasPendingRestore, pendingRestoreKind, recoverRestore, reopenDuringRestore };
