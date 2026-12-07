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
const CLOCK_AUDIT = 'clock-recovery.log';

/** Lỗi mốc đồng hồ; `recoverable` = chỉ cho phép khôi phục qua giấy phép HAK MỚI đã xác minh (không bao giờ tự mở). */
function clockError(message, recoverable) {
  const e = new LicenseError(message, 'LICENSE_CLOCK_INVALID');
  e.recoverable = recoverable;
  return e;
}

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
    let v;
    try { v = this.clockAnchor.get(); } catch {
      throw clockError('Tệp trạng thái bảo mật của máy (neo mốc thời gian) bị hỏng hoặc không đọc được. Cần kích hoạt lại bằng giấy phép HAK mới; dữ liệu không bị ảnh hưởng.', true);
    }
    return Number.isSafeInteger(v) && v > 0 ? v : null;
  }

  /** Mốc thời gian lớn nhất còn đọc được ở các nguồn hợp lệ (tệp clock + neo), hoặc null. Không ném lỗi: dùng để KHÔNG BAO GIỜ đặt mốc thấp hơn bằng chứng còn lại. */
  clockEvidence() {
    let best = null;
    try {
      const raw = fs.readFileSync(this.clockFile);
      const rec = JSON.parse(this.protector.unprotect(raw).toString('utf8'));
      if (rec && rec.version === 1 && Number.isSafeInteger(rec.maxSec) && rec.maxSec > 0) best = rec.maxSec;
    } catch { /* thiếu/hỏng: không có bằng chứng từ nguồn này */ }
    try { const a = this._anchoredClock(); if (a !== null && (best === null || a > best)) best = a; } catch { /* neo hỏng */ }
    return best;
  }

  /** Nhật ký kiểm toán khôi phục mốc (chỉ thêm dòng; không chứa khóa/bí mật). */
  auditClock(entry) {
    try {
      fs.mkdirSync(this.clockDir, { recursive: true });
      fs.appendFileSync(path.join(this.clockDir, CLOCK_AUDIT), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
    } catch { /* nhật ký không được chặn luồng; trạng thái không đổi vì nhật ký */ }
  }

  /**
   * KHÔI PHỤC CÓ ỦY QUYỀN (chỉ gọi sau khi giấy phép MỚI đã được xác minh): ghi lại clock.hakclk và neo = maxSec.
   * Người gọi bảo đảm maxSec >= mọi bằng chứng còn lại (không bao giờ hạ mốc). Ghi tệp nguyên tử (tệp tạm + đổi tên).
   */
  resetClock(maxSec) {
    if (!Number.isSafeInteger(maxSec) || maxSec <= 0) throw new LicenseError('Mốc thời gian khôi phục không hợp lệ.', 'LICENSE_CLOCK_INVALID');
    fs.mkdirSync(this.clockDir, { recursive: true });
    const tmp = path.join(this.clockDir, `.${crypto.randomBytes(6).toString('hex')}.clk.tmp`);
    try {
      fs.writeFileSync(tmp, this.protector.protect(Buffer.from(JSON.stringify({ version: 1, maxSec }), 'utf8')));
      fs.renameSync(tmp, this.clockFile);
    } finally { try { fs.rmSync(tmp, { force: true }); } catch { /* đã đổi tên */ } }
    if (this.clockAnchor) {
      const fn = typeof this.clockAnchor.reset === 'function' ? this.clockAnchor.reset : this.clockAnchor.set;
      if (typeof fn === 'function') fn.call(this.clockAnchor, maxSec);
    }
    return maxSec;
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
          throw clockError('Mốc thời gian giấy phép đã bị xóa hoặc thiếu bất thường trên máy đã kích hoạt. Cần kích hoạt lại bằng giấy phép HAK mới (gửi mã yêu cầu cho HAK, nạp phản hồi); dữ liệu không bị ảnh hưởng.', true);
        }
        return null;
      }
      throw clockError('Không đọc được mốc thời gian giấy phép (không đủ quyền hoặc tệp không hợp lệ). Không thể khôi phục tự động.', false);
    }
    try {
      if (!raw.length || raw.length > 4096) throw new Error('size');
      const rec = JSON.parse(this.protector.unprotect(raw).toString('utf8'));
      if (!rec || rec.version !== 1 || !Number.isSafeInteger(rec.maxSec) || rec.maxSec <= 0) throw new Error('shape');
      return anchored !== null ? Math.max(rec.maxSec, anchored) : rec.maxSec;
    } catch { throw clockError('Mốc thời gian giấy phép bị hỏng hoặc bị sửa trái phép. Cần kích hoạt lại bằng giấy phép HAK mới; dữ liệu không bị ảnh hưởng.', true); }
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

module.exports = { LicenseStore, FILE_NAME, CLOCK_FILE, CLOCK_AUDIT };
