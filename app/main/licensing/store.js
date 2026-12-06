'use strict';
/**
 * Lưu giấy phép đã chấp nhận: { session:{wire,secret}, authorization:Base64(file .haksetup) } → mã hóa bằng bộ bảo vệ của hệ điều hành
 * (Windows: DPAPI qua Electron safeStorage, gắn với tài khoản Windows hiện tại) → ghi nguyên tử (file tạm + đổi tên).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { LicenseError, MAX_FILE_BYTES } = require('./protocol');

const FILE_NAME = 'license.haklic';
const CLOCK_FILE = 'clock.hakclk';

class LicenseStore {
  /** @param {string} dir thư mục lưu @param {{protect(b:Buffer):Buffer, unprotect(b:Buffer):Buffer}} protector */
  constructor(dir, protector, { clockDir = dir, clockAnchor = null } = {}) {
    this.dir = dir;
    this.clockDir = clockDir;
    this.clockAnchor = clockAnchor;
    this.protector = protector;
    this.file = path.join(dir, FILE_NAME);
    this.clockFile = path.join(clockDir, CLOCK_FILE);
  }

  _anchoredClock() {
    if (!this.clockAnchor || typeof this.clockAnchor.get !== 'function') return null;
    const v = this.clockAnchor.get();
    return Number.isSafeInteger(v) && v > 0 ? v : null;
  }

  save(session, authorization) {
    const record = Buffer.from(JSON.stringify({ session: { wire: session.wire, secret: session.secret }, authorization: Buffer.from(authorization).toString('base64') }), 'utf8');
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = path.join(this.dir, `.${crypto.randomBytes(6).toString('hex')}.tmp`);
    try { fs.writeFileSync(tmp, this.protector.protect(record)); fs.renameSync(tmp, this.file); } finally { try { fs.rmSync(tmp, { force: true }); } catch { /* đã đổi tên */ } }
  }

  /** Đọc mốc đồng hồ đơn điệu (giây); trả null nếu chưa ghi, ném LicenseError nếu tệp hỏng hoặc bị xóa sau khi đã neo mốc. */
  readClock() {
    const anchored = this._anchoredClock();
    let raw;
    try { raw = fs.readFileSync(this.clockFile); } catch (e) {
      if (e.code === 'ENOENT') {
        if (anchored !== null) {
          throw new LicenseError('Mốc thời gian giấy phép đã bị xóa hoặc thiếu bất thường trên máy đã kích hoạt. Cần kích hoạt lại theo chính sách HAK.', 'LICENSE_CLOCK_INVALID');
        }
        return null;
      }
      throw new LicenseError('Không đọc được mốc thời gian giấy phép.', 'LICENSE_CLOCK_INVALID');
    }
    try {
      if (!raw.length || raw.length > 4096) throw new Error('size');
      const rec = JSON.parse(this.protector.unprotect(raw).toString('utf8'));
      if (!rec || rec.version !== 1 || !Number.isSafeInteger(rec.maxSec) || rec.maxSec <= 0) throw new Error('shape');
      return anchored !== null ? Math.max(rec.maxSec, anchored) : rec.maxSec;
    } catch { throw new LicenseError('Mốc thời gian giấy phép bị hỏng hoặc bị sửa trái phép.', 'LICENSE_CLOCK_INVALID'); }
  }

  /** Cập nhật mốc thời gian đơn điệu: chỉ tiến lên, không bao giờ lùi; đồng bộ neo mốc nếu có. */
  recordClock(nowSec) {
    if (!Number.isSafeInteger(nowSec) || nowSec <= 0) return null;
    const prev = this.readClock();
    const maxSec = prev ? Math.max(prev, nowSec) : nowSec;
    if (prev !== maxSec) {
      fs.mkdirSync(this.clockDir, { recursive: true });
      const tmp = path.join(this.clockDir, `.${crypto.randomBytes(6).toString('hex')}.clk.tmp`);
      try {
        fs.writeFileSync(tmp, this.protector.protect(Buffer.from(JSON.stringify({ version: 1, maxSec }), 'utf8')));
        fs.renameSync(tmp, this.clockFile);
      } finally { try { fs.rmSync(tmp, { force: true }); } catch { /* đã đổi tên */ } }
    }
    const anchored = this._anchoredClock();
    if (this.clockAnchor && typeof this.clockAnchor.set === 'function' && (anchored === null || maxSec > anchored)) {
      this.clockAnchor.set(maxSec);
    }
    return maxSec;
  }

  /** @returns {{session, authorization:Buffer}|null} null khi chưa có file; ném LicenseError khi file hỏng / không giải bảo vệ được. */
  load() {
    let raw;
    try { raw = fs.readFileSync(this.file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
    try {
      if (!raw.length || raw.length > MAX_FILE_BYTES * 4) throw new Error('size');
      const rec = JSON.parse(this.protector.unprotect(raw).toString('utf8'));
      if (!rec || !rec.session || typeof rec.session.wire !== 'string' || typeof rec.session.secret !== 'string' || typeof rec.authorization !== 'string') throw new Error('shape');
      return { session: { wire: rec.session.wire, secret: rec.session.secret }, authorization: Buffer.from(rec.authorization, 'base64') };
    } catch { throw new LicenseError('Không đọc được giấy phép đã lưu trên máy này. Cần kích hoạt lại.', 'LICENSE_UNREADABLE'); }
  }

  clear() { fs.rmSync(this.file, { force: true }); }
}

module.exports = { LicenseStore, FILE_NAME, CLOCK_FILE };
