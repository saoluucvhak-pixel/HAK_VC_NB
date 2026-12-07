'use strict';
/** Điều phối cấp phép: kiểm tra giấy phép đã lưu (mỗi lần chạy) và luồng kích hoạt 2 bước (mã HAKA4. → file .haksetup). Không biết Electron. */
const protocol = require('./protocol');
const { PRODUCT } = require('./product');

const CHECK_TTL_MS = 30000;
const CLOCK_ROLLBACK_SKEW_SEC = 120;

class LicenseManager {
  /** @param {{issuerKey:string, store:object, clockStore?:object, machine:()=>string, now?:()=>number, product?:string}} o  `now` trả mili-giây. */
  constructor({ issuerKey, store, clockStore = store, machine, now = () => Date.now(), product = PRODUCT, parseConfig = (c) => c }) {
    Object.assign(this, { issuerKey, store, clockStore, machine, now, product, parseConfig });
    this.pending = null; this.approved = false; this.cache = null;
  }

  _seconds() { return Math.floor(this.now() / 1000); }

  _verifyMonotonicClock(nowSec = this._seconds()) {
    const cs = this.clockStore || this.store;
    if (!cs || typeof cs.readClock !== 'function') return nowSec;
    const saved = cs.readClock();
    if (saved !== null && nowSec < saved - CLOCK_ROLLBACK_SKEW_SEC) {
      throw new protocol.LicenseError('Phát hiện đồng hồ hệ thống bị lùi lại so với mốc thời gian đã xác minh.', 'LICENSE_CLOCK_ROLLBACK');
    }
    return nowSec;
  }

  /**
   * Cổng mốc thời gian cho LUỒNG KÍCH HOẠT được ủy quyền (không dùng khi mở ứng dụng).
   * - Mốc hợp lệ: đi tiếp như thường.
   * - LICENSE_CLOCK_INVALID có thể khôi phục (tệp mốc/neo bị xóa, hỏng): trả kế hoạch khôi phục; CHỈ được áp dụng sau khi giấy phép MỚI đã xác minh đầy đủ.
   *   Vẫn chặn LICENSE_CLOCK_ROLLBACK nếu đồng hồ hiện tại thấp hơn bằng chứng còn lại (mốc đọc được ở nguồn nào đó): không có đường nào hạ mốc.
   * - Mọi lỗi khác (kể cả không đọc được tệp vì quyền) và LICENSE_CLOCK_ROLLBACK: ném nguyên lỗi.
   */
  _clockForActivation(nowSec = this._seconds()) {
    try { this._verifyMonotonicClock(nowSec); return { nowSec, recover: null }; } catch (e) {
      if (e.code !== 'LICENSE_CLOCK_INVALID' || e.recoverable !== true) throw e;
      const cs = this.clockStore || this.store;
      const evidence = typeof cs.clockEvidence === 'function' ? cs.clockEvidence() : null;
      if (evidence !== null && nowSec < evidence - CLOCK_ROLLBACK_SKEW_SEC) {
        throw new protocol.LicenseError('Phát hiện đồng hồ hệ thống bị lùi lại so với mốc thời gian đã xác minh.', 'LICENSE_CLOCK_ROLLBACK');
      }
      return { nowSec, recover: { reason: e.message, evidence } };
    }
  }

  _advanceClock(nowSec = this._seconds()) {
    const cs = this.clockStore || this.store;
    if (cs && typeof cs.recordClock === 'function') cs.recordClock(nowSec);
  }

  /** Kiểm lại chữ ký, mã app, mã máy hiện tại và hạn dùng. @returns {{ok:true, expiresAt, config}|{ok:false, code, message}} */
  check() {
    let nowSec;
    try {
      nowSec = this._verifyMonotonicClock();
      const saved = this.store.load();
      if (!saved) return { ok: false, code: 'LICENSE_MISSING', message: 'Máy này chưa được kích hoạt.' };
      const opened = protocol.openSetup(saved.authorization, { issuerKey: this.issuerKey, session: saved.session, machine: this.machine(), now: nowSec, product: this.product });
      const config = this.parseConfig(opened.config);   // app yêu cầu cấu hình hợp lệ (vd thông tin công ty) — thiếu thì coi như chưa đủ giấy phép
      this._advanceClock(nowSec);
      this.cache = { at: this.now(), expiresAt: opened.expiresAt, config };
      return { ok: true, expiresAt: opened.expiresAt, config };
    } catch (e) {
      if (e.code === 'LICENSE_EXPIRED' && nowSec) {
        try { this._advanceClock(nowSec); } catch { /* giữ nguyên lỗi gốc */ }
      }
      this.cache = null;
      return { ok: false, code: e.code || 'LICENSE_INVALID', message: e.message };
    }
  }

  // Read only the owner binding for credential recovery. Do not update the active-license cache.
  expiredOwner() {
    try {
      const nowSec = this._verifyMonotonicClock();
      const saved = this.store.load();
      if (!saved) return null;
      const config = protocol.readExpiredSetup(saved.authorization, { issuerKey: this.issuerKey, session: saved.session,
        machine: this.machine(), now: nowSec, product: this.product });
      this._advanceClock(nowSec);
      return this.parseConfig(config).mstKey || null;
    } catch { return null; }
  }

  /** Thông tin công ty của giấy phép đang dùng (đã kiểm tra) hoặc null. */
  company() { if (this.stillValid()) return this.cache.config; return null; }

  /** Dùng ở mỗi lệnh API: kiểm lại đầy đủ sau CHECK_TTL_MS, và luôn chặn ngay khi qua hạn. */
  stillValid() {
    const c = this.cache;
    if (c && this.now() >= c.at && this.now() - c.at < CHECK_TTL_MS && this._seconds() < c.expiresAt) return true;
    return this.check().ok;
  }

  /** Phiên yêu cầu mới (nonce + X25519 mới). Thay phiên đang chờ cũ → mã cũ không còn dùng được. */
  begin() {
    this.pending = protocol.newSession(this.machine(), this.product); this.approved = false;
    return { request: this.pending.wire, machine: this.machine() };
  }

  /** Bước 1: kiểm mã phản hồi HAKA4. */
  confirmResponse(text) {
    if (!this.pending) throw new protocol.LicenseError('Chưa có mã yêu cầu. Mở lại màn kích hoạt.');
    protocol.verifyResponse(String(text || '').replace(/\s+/g, ''), this.issuerKey, this.pending);
    this.approved = true;
  }

  /** `allowRecovery`: chỉ cho previewFile/importFile (luồng kích hoạt); verifyFile (khôi phục mật khẩu) không bao giờ được gỡ lỗi mốc. */
  _openPending(bytes, { allowRecovery = false } = {}) {
    if (!this.pending || !this.approved) throw new protocol.LicenseError('Kiểm mã phản hồi HAKA4 trước, rồi mới nạp file .haksetup.');
    let nowSec; let recover = null;
    if (allowRecovery) ({ nowSec, recover } = this._clockForActivation());
    else nowSec = this._verifyMonotonicClock();
    const opened = protocol.openSetup(bytes, { issuerKey: this.issuerKey, session: this.pending, machine: this.machine(), now: nowSec, product: this.product });
    const config = this.parseConfig(opened.config);
    return { opened, config, nowSec, recover };
  }

  previewFile(bytes) { return this._openPending(bytes, { allowRecovery: true }).config; }   // chỉ đọc, không ghi

  /** Như importFile nhưng KHÔNG lưu và không đụng giấy phép đang dùng (khôi phục mật khẩu): chỉ trả kết quả xác minh rồi hủy phiên chờ (dùng một lần). */
  verifyFile(bytes, { accept = () => {} } = {}) {
    const { opened, config, nowSec } = this._openPending(bytes);
    accept(config, opened);   // đối chiếu thêm (vd mã số thuế với dữ liệu): lỗi thì giữ nguyên yêu cầu chờ để nạp lại file đúng
    this._advanceClock(nowSec);
    this.pending = null; this.approved = false;
    return { expiresAt: opened.expiresAt, config };
  }

  /** Bước 2: nạp file .haksetup (chỉ sau bước 1). Lưu rồi kiểm lại từ đĩa; lỗi thì không để lại giấy phép nửa vời. */
  importFile(bytes, { accept = () => {} } = {}) {
    const { opened, config, nowSec, recover } = this._openPending(bytes, { allowRecovery: true });
    accept(config, opened);   // đối chiếu thêm của app (vd mã số thuế với dữ liệu) — ném lỗi thì CHƯA lưu gì
    const cs = this.clockStore || this.store;
    let audit = null;
    if (recover) {
      // KHÔI PHỤC MỐC (KCS-F1): giấy phép MỚI đã xác minh chữ ký, đúng sản phẩm/máy, còn hạn, gắn đúng phiên yêu cầu vừa tạo (chống phát lại).
      // Mốc đặt = max(đồng hồ hiện tại, bằng chứng còn lại): không bao giờ thấp hơn. Thứ tự bước an toàn khi bị ngắt ở bất kỳ bước nào:
      // mốc chỉ đi lên; thiếu mốc ⇒ vẫn fail-closed; lặp lại luồng kích hoạt hoàn tất.
      const target = Math.max(nowSec, recover.evidence || 0);
      audit = { requestSha256: require('node:crypto').createHash('sha256').update(this.pending.wire).digest('hex'), mst: config && config.mstKey ? String(config.mstKey) : '', newMaxSec: target, previousEvidenceSec: recover.evidence, issuedAt: opened.issuedAt, expiresAt: opened.expiresAt };
      if (typeof cs.auditClock === 'function') cs.auditClock({ phase: 'begin', code: 'LICENSE_CLOCK_INVALID', ...audit });
      cs.resetClock(target);
    }
    this.store.save(this.pending, bytes);
    this._advanceClock(nowSec);
    if (audit && typeof cs.auditClock === 'function') cs.auditClock({ phase: 'done', ...audit });
    this.pending = null; this.approved = false;
    this.cache = { at: this.now(), expiresAt: opened.expiresAt, config };
    return { expiresAt: opened.expiresAt, config };
  }
}

module.exports = { LicenseManager };
