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

function rmRetry(target) {
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  } catch (error) {
    if (error && error.code !== 'ENOENT') throw error;
  }
}

function cleanRestoreArtifacts(root) {
  const staticTargets = [
    'tables.before-restore',
    'manifest.json.before-restore',
    'journal.before-restore',
    'dgvc.sqlite.restoring',
    'dgvc.sqlite.restoring-wal',
    'dgvc.sqlite.restoring-shm',
    'dgvc.sqlite.before-restore',
    'dgvc.sqlite.before-restore-wal',
    'dgvc.sqlite.before-restore-shm',
    'subcontract.restoring',
    'subcontract.before-restore',
    'archive.restoring',
    'archive.before-restore',
  ];
  for (const name of staticTargets) rmRetry(path.join(root, name));
  try {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && /^restore-\d+(?:-\d+)?$/.test(entry.name)) {
        rmRetry(path.join(root, entry.name));
      }
    }
  } catch { /* bỏ qua nếu thư mục gốc không đọc được */ }
}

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

function readPendingState(dir) {
  let state;
  try { state = JSON.parse(fs.readFileSync(path.join(dir, 'pending.json'), 'utf8')); }
  catch { throw new AppError('INTEGRITY_ERROR', 'Nhật ký khôi phục không đọc được. Giữ lại kho để kiểm tra.'); }
  const { format, kind: savedKind, sidecars, pid, host, saved, fingerprints } = state || {};
  const entries = Array.isArray(sidecars) && sidecars.every((name) => SIDECARS.includes(name))
    ? recoverablePaths(savedKind, sidecars) : [];
  if (format !== FORMAT || (savedKind !== 'json' && savedKind !== 'sqlite') || !entries.length
      || !Number.isSafeInteger(pid) || pid <= 0 || typeof host !== 'string' || !Array.isArray(saved)
      || saved.some((name) => !entries.includes(name) || !/^[a-f0-9]{64}$/.test(fingerprints?.[name] || ''))
      || !allowed(savedKind).filter((name) => name !== 'journal').every((name) => saved.includes(name))) {
    throw new AppError('INTEGRITY_ERROR', 'Nhật ký khôi phục không hợp lệ. Giữ lại kho để kiểm tra.');
  }
  return { state, entries };
}

function markRestorePhase(root, phase) {
  const pendingPath = path.join(root, NAME, 'pending.json');
  if (!fs.existsSync(pendingPath)) return;
  try {
    const state = JSON.parse(fs.readFileSync(pendingPath, 'utf8'));
    writeAtomic(pendingPath, Buffer.from(JSON.stringify({ ...state, phase })));
  } catch { /* giữ nguyên pending hiện có */ }
}

function beginRestore(root, store, sidecars, { fault } = {}) {
  const dir = path.join(root, NAME);
  if (fs.existsSync(dir)) {
    if (hasPendingRestore(root) && !fs.existsSync(path.join(dir, 'finished'))) {
      throw new AppError('DATA_LOCKED', 'Đang có nhật ký khôi phục chưa hoàn tất từ lần trước — mở lại kho để hoàn nguyên trước khi khôi phục mới.');
    }
    rmRetry(dir);
  }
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
    if (fault) fault('prepare_after_copy');
    const state = {
      format: FORMAT, kind: store.storageKind, sidecars, pid: process.pid, host: os.hostname(),
      phase: 'SWAPPING', createdAt: new Date().toISOString(),
      saved: Object.keys(fingerprints), fingerprints,
    };
    writeAtomic(path.join(dir, 'pending.json'), Buffer.from(JSON.stringify(state)));
    if (fault) fault('prepare_after_pending');
  } catch (error) {
    rmRetry(dir);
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
  try { rmRetry(dir); } catch { /* dọn ở lần mở sau */ }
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

function recoverRestore(root, kind, { ownRestore = false, fault } = {}) {
  if (REOPENING.has(path.resolve(root))) return;
  const dir = path.join(root, NAME);
  if (!fs.existsSync(dir)) return;
  if (fs.existsSync(path.join(dir, 'finished')) || !hasPendingRestore(root)) {
    rmRetry(dir);
    cleanRestoreArtifacts(root);
    return;
  }
  const { state, entries } = readPendingState(dir);
  const { kind: savedKind, pid, host, saved, fingerprints } = state;
  if (savedKind !== kind) {
    throw new AppError('INTEGRITY_ERROR', 'Nhật ký khôi phục không khớp loại kho hiện tại. Giữ lại kho để kiểm tra.');
  }
  if (!ownRestore) {
    if (host !== os.hostname()) throw new AppError('DATA_LOCKED', 'Khôi phục đang chờ trên máy khác.');
    if (pid !== process.pid) {
      try {
        process.kill(pid, 0);
        throw new AppError('DATA_LOCKED', 'Tiến trình khôi phục vẫn đang chạy.');
      } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
  }
  const previous = path.join(dir, 'previous');
  for (const name of saved) {
    const source = path.join(previous, name);
    if (!fs.existsSync(source) || digestSaved(source) !== fingerprints[name]) {
      throw new AppError('INTEGRITY_ERROR', 'Bản trước khôi phục thiếu hoặc không còn nguyên vẹn.');
    }
  }
  markRestorePhase(root, 'ROLLING_BACK');
  if (kind === 'sqlite') {
    for (const suffix of ['-wal', '-shm']) rmRetry(path.join(root, 'dgvc.sqlite' + suffix));
  }
  for (const name of entries) {
    const target = path.join(root, name);
    rmRetry(target);
    if (saved.includes(name)) {
      fs.cpSync(path.join(previous, name), target, { recursive: true });
      if (digestSaved(target, true) !== fingerprints[name]) {
        throw new AppError('INTEGRITY_ERROR', `Hoàn nguyên tệp ${name} không khớp kiểm chứng toàn vẹn.`);
      }
    }
    if (fault) fault(`rollback_after_${name}`);
  }
  cleanRestoreArtifacts(root);
  finishRestore(root);
}

module.exports = { beginRestore, finishRestore, hasPendingRestore, pendingRestoreKind, recoverRestore, reopenDuringRestore, markRestorePhase, cleanRestoreArtifacts };
