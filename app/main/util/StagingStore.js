'use strict';
/** Bộ nhớ xem trước dùng chung (nhập Excel, nhập gói .dgvc): TTL 60 phút, tối đa 10 mục. */
const STAGING_TTL_MS = 60 * 60 * 1000; // lô xem trước không đụng tới quá 60 phút → bỏ khỏi bộ nhớ
const STAGING_MAX = 10;                // tối đa 10 lô xem trước giữ trong RAM (lô cũ nhất bị bỏ trước)

/** Bộ nhớ lô xem trước: tự dọn theo TTL + số lượng. Lô đang xác nhận (busy) không bao giờ bị dọn; lô đã xác nhận đã xóa riêng nên không ảnh hưởng. */
class StagingStore {
  constructor({ now = Date.now, ttlMs = STAGING_TTL_MS, max = STAGING_MAX, busy = () => false } = {}) { this.m = new Map(); this.now = now; this.ttlMs = ttlMs; this.max = max; this.busy = busy; }
  _sweep() {
    const t = this.now();
    for (const [k, e] of this.m) if (t - e.at > this.ttlMs && !this.busy(k)) this.m.delete(k);
    for (const k of [...this.m.keys()]) { if (this.m.size <= this.max) break; if (!this.busy(k)) this.m.delete(k); } // Map giữ thứ tự chèn/chạm: cũ nhất đứng đầu
  }
  get(id) { this._sweep(); const e = this.m.get(id); if (!e) return undefined; e.at = this.now(); this.m.delete(id); this.m.set(id, e); return e.v; } // chạm = còn dùng → sống tiếp, dời về cuối
  set(id, v) { this.m.delete(id); this.m.set(id, { v, at: this.now() }); this._sweep(); return this; }
  has(id) { this._sweep(); return this.m.has(id); }
  delete(id) { return this.m.delete(id); }
  get size() { this._sweep(); return this.m.size; }
}

module.exports = { StagingStore, STAGING_TTL_MS, STAGING_MAX };
