'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, createPublicKey } = require('node:crypto');
const { writeAtomic } = require('../repo/Journal');
const { AppError } = require('../../shared/errors');
const { PRODUCT } = require('../licensing/product');
const { normalizeMst } = require('../licensing/company');
const wire = require('../licensing/recoveryWire');

const denied = (message) => new AppError('FORBIDDEN', message);
const capability = 'COMPANY_ADMIN';
const shortId = (kind, value) => createHash('sha256').update(`dgvc-hakr1-${kind}\0${value}`).digest().subarray(0, 16).toString('base64url');

// Legacy stores have an immutable installId but no UUID in the manifest. Map the
// legacy identifier only for wire compatibility. Explicit database IDs stay intact.
function recoveryDatabaseId(store) {
  const id = store.databaseId;
  if (!store.installId || id !== `legacy:${store.installId}`) return id;
  const bytes = Buffer.from(shortId('legacy-database', id), 'base64url');
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function recoveryQaKey(file = path.join(__dirname, '../licensing/recovery-qa-policy.json')) {
  let policy;
  try { policy = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new AppError('INTEGRITY_ERROR', 'Chính sách Recovery QA không đọc được.');
  }
  if (policy.qa !== true || policy.product !== PRODUCT || !/^[A-Za-z0-9_-]{43}$/.test(policy.publicKey || '')) {
    throw new AppError('INTEGRITY_ERROR', 'Chính sách Recovery QA không hợp lệ.');
  }
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: policy.publicKey }, format: 'jwk' });
}

class RecoveryQa {
  constructor({ root, protector, publicKey, context, clock = Date.now, clockFile = path.join(root, '.recovery-clock.bin') }) {
    this.root = root;
    this.protector = protector;
    this.publicKey = publicKey;
    this.context = context;
    this.clock = clock;
    this.clockFile = clockFile;
    this.running = false;
  }

  _binding(username) {
    if (!this.publicKey || !this.protector.isEncryptionAvailable()) throw denied('Recovery O04 chỉ có trong bản QA được cấu hình.');
    const { license, machine, store, auth } = this.context();
    if (!store || !auth || !machine || !license?.mstKey) throw denied('Không xác minh được giấy phép hoặc hồ sơ hiện tại.');
    if (normalizeMst(store.get('DON_VI', store.unitCode)?.tax_code) !== license.mstKey) {
      throw denied('Mã số thuế chủ dữ liệu không khớp giấy phép.');
    }
    const mst = license.mstKey.replace(/^(\d{10})(\d{3})$/, '$1-$2');
    const target = auth.recoveryTarget(username);
    const scope = { kind: capability, accountId: target.id, companyId: `mst-${mst}`, databaseId: recoveryDatabaseId(store), mst };
    const env = { product: PRODUCT, machine: shortId('machine', machine), installationId: shortId('install', store.installId),
      companyId: scope.companyId, mst, database: scope.databaseId, accountActive: (account) => account === target.id };
    const file = path.join(this.root, `${target.id}.bin`);
    return { auth, target, scope, env, file };
  }

  _read(file) {
    try {
      const bytes = fs.readFileSync(file);
      if (bytes.length > 16384) throw new Error('size');
      const value = JSON.parse(this.protector.decryptString(bytes));
      if (value.version !== 1 || !Number.isSafeInteger(value.clock) || typeof value.credential !== 'string') throw new Error('format');
      wire.readRequestWire(value.request);
      return value;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new AppError('INTEGRITY_ERROR', 'Trạng thái Recovery QA bị hỏng. Giữ lại tệp để kiểm tra.');
    }
  }

  _readClockAnchor() {
    try {
      const bytes = fs.readFileSync(this.clockFile);
      if (bytes.length > 4096) throw new Error('size');
      const v = JSON.parse(this.protector.decryptString(bytes));
      if (v.version !== 1 || !Number.isSafeInteger(v.maxClock) || v.maxClock <= 0) throw new Error('shape');
      return v.maxClock;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new AppError('INTEGRITY_ERROR', 'Mốc thời gian Recovery QA bị hỏng. Giữ lại tệp để kiểm tra.');
    }
  }

  _writeClockAnchor(maxClock) {
    const prev = this._readClockAnchor();
    const next = prev ? Math.max(prev, maxClock) : maxClock;
    if (prev === next) return next;
    writeAtomic(this.clockFile, this.protector.encryptString(JSON.stringify({ version: 1, maxClock: next })));
    return next;
  }

  _now(saved) {
    const now = Math.floor(this.clock() / 1000);
    const anchor = this._readClockAnchor();
    const watermark = Math.max(saved?.clock || 0, anchor || 0);
    if (!Number.isSafeInteger(now) || now <= 0 || (watermark && now < watermark - 60)) throw denied('Đồng hồ không hợp lệ cho khôi phục.');
    return now;
  }

  begin(username, renew = false) {
    if (this.running) throw denied('Đang đặt lại mật khẩu.');
    const { target, scope, env, file } = this._binding(username);
    const saved = this._read(file);
    const now = this._now(saved);
    const nextClock = Math.max(now, saved?.clock || 0, this._readClockAnchor() || 0);
    this._writeClockAnchor(nextClock);
    if (!renew && saved?.credential === target.version) {
      const { request } = wire.readRequestWire(saved.request);
      if (request.expiresAt > now && request.machine === env.machine && request.installationId === env.installationId && request.scope.mst === scope.mst) {
        return { request: saved.request };
      }
    }
    const { wire: request } = wire.createRequest({ product: PRODUCT, machine: env.machine, installationId: env.installationId, scope, now, store: { pending: new Map() } });
    writeAtomic(file, this.protector.encryptString(JSON.stringify({ version: 1, request, credential: target.version, clock: nextClock })));
    return { request };
  }

  async reset({ username, response, password, confirmPassword }, assertCaller) {
    if (this.running) throw denied('Đang đặt lại mật khẩu.');
    if (password !== confirmPassword) throw denied('Hai lần nhập mật khẩu không giống nhau.');
    this.running = true;
    try {
      assertCaller();
      const { auth, target, env, file } = this._binding(username);
      const saved = this._read(file);
      if (!saved || saved.credential !== target.version) throw denied('Yêu cầu không tồn tại, đã dùng hoặc tài khoản đã thay đổi.');
      const now = this._now(saved);
      const { canonical, request } = wire.readRequestWire(saved.request);
      const pending = new Map([[request.requestId, { canonical, state: 'PENDING' }]]);
      const { grantExpiresAt, grant } = wire.verifyGrant({ publicKey: this.publicKey, now, store: { pending }, env, expected: { kinds: [capability] } }, response);
      if (now >= grantExpiresAt) throw denied('Yêu cầu đã hết hạn.');
      const nextClock = Math.max(now, saved.clock, this._readClockAnchor() || 0);
      this._writeClockAnchor(nextClock);
      writeAtomic(file, this.protector.encryptString(JSON.stringify({ ...saved, clock: nextClock })));
      // Commit changes the password hash and salt with the audit entry. Pending for the old credential becomes unusable.
      return await auth.resetByRecoveryQa({ ...target, requestHash: grant.requestHash.slice(0, 12) }, password, () => {
        assertCaller();
        const current = this._binding(username);
        if (current.auth !== auth || current.target.version !== target.version || current.target.id !== target.id
            || current.env.machine !== env.machine || current.env.installationId !== env.installationId || current.env.mst !== env.mst
            || this._now(saved) >= grantExpiresAt) throw denied('Yêu cầu đã hết hạn hoặc hồ sơ đã thay đổi.');
      });
    } finally { this.running = false; }
  }
}

module.exports = { RecoveryQa, recoveryQaKey };
