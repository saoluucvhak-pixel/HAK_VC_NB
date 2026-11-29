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

class LicenseStore {
  /** @param {string} dir thư mục lưu @param {{protect(b:Buffer):Buffer, unprotect(b:Buffer):Buffer}} protector */
  constructor(dir, protector) { this.dir = dir; this.protector = protector; this.file = path.join(dir, FILE_NAME); }

  save(session, authorization) {
    const record = Buffer.from(JSON.stringify({ session: { wire: session.wire, secret: session.secret }, authorization: Buffer.from(authorization).toString('base64') }), 'utf8');
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = path.join(this.dir, `.${crypto.randomBytes(6).toString('hex')}.tmp`);
    try { fs.writeFileSync(tmp, this.protector.protect(record)); fs.renameSync(tmp, this.file); } finally { try { fs.rmSync(tmp, { force: true }); } catch { /* đã đổi tên */ } }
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

module.exports = { LicenseStore, FILE_NAME };
