'use strict';
/**
 * RecordService — thao tác trên phiếu cân / dòng dầu đã nhập (API tickets.softDelete / ackFlags, fuel.saveRows / update / softDelete / ackFlags).
 * Luật chung: dữ liệu đang ở kỳ ĐÃ XÁC NHẬN / ĐÃ KHÓA → không sửa số liệu, không xóa; ở kỳ NHÁP → kỳ đó "cần tính lại".
 * Xóa = xóa mềm (is_deleted), bắt lý do. Mọi thao tác ghi AUDIT_LOG.
 */
const { idempotentMethod } = require('./idempotent');
const { AppError, businessError } = require('../../shared/errors');
const { draftFinder } = require('./periodCoverage');
const { issue } = require('../engine/issues');
const { fuelContentKey } = require('../import/fuelKey');
const canUnlock = (u) => u && (u.role === 'ADMIN' || u.canUnlock);
const FUEL_IMPORT_ONLY_FLAGS = new Set(['W_POSSIBLE_DUPLICATE']); // cờ so giữa các dòng trong cùng file nhập
const sameFlags = (a, b) => [...new Set(String(a || '').split(';').filter(Boolean))].sort().join(';') === [...new Set(String(b || '').split(';').filter(Boolean))].sort().join(';');

const FUEL_EDITABLE = ['receive_date', 'route_code', 'fuel_vehicle_code', 'uom', 'qty_liter', 'fuel_price_excl_vat', 'purchase_date', 'giver_unit_code', 'fuel_depot'];

class RecordService {
  constructor(store, { importService }) { this.store = store; this.imp = importService; this.done = store.requestMap('record'); idempotentMethod(this, 'saveFuelRows'); }

  _periodsOf(detailTable, idField, id, reader = this.store) { // reader = store, hoặc tx khi kiểm lại TRONG giao dịch
    return reader.all(detailTable).filter((d) => d[idField] === id && d.is_current && d.usage_state !== 'RELEASED')
      .map((d) => reader.get('KY_TINH', d.period_id)).filter((p) => p && p.status !== 'HUY');
  }
  /** Các bản ghi (trong ids) đang ở kỳ đã xác nhận / khóa — đọc qua tx để thấy cả kỳ vừa được xác nhận bởi giao dịch xếp hàng trước. */
  _hardIn(tx, detailTable, idField, ids) {
    const want = new Set(ids); const out = new Map();
    for (const d of tx.all(detailTable)) {
      if (!want.has(d[idField]) || !d.is_current || d.usage_state === 'RELEASED' || out.has(d[idField])) continue;
      const p = tx.get('KY_TINH', d.period_id); if (p && p.status !== 'HUY' && p.status !== 'NHAP') out.set(d[idField], p);
    }
    return out;
  }
  _guard(periods, what) {
    const hard = periods.find((p) => p.status !== 'NHAP');
    if (hard) throw businessError('E_TICKET_LOCKED', `${what} nằm trong kỳ ${hard.period_code} đã xác nhận/khóa — không sửa / xóa được`);
    return periods.map((p) => p.period_id);
  }

  async _softDelete(table, pk, detailTable, id, reason, user, label, rowVersion) {
    if (!reason) throw new AppError('VALIDATION_FAILED', 'Xóa phải nhập lý do');
    const r = this.store.get(table, id); if (!r || r.is_deleted) throw new AppError('NOT_FOUND', `Không có ${label} ${id}`);
    const drafts = this._guard(this._periodsOf(detailTable, pk, id), `${label} ${id}`);
    return this.store.transaction((tx) => {
      this._guard(this._periodsOf(detailTable, pk, id, tx), `${label} ${id}`); // kiểm lại trong giao dịch (kỳ có thể vừa được xác nhận)
      const { after } = tx.update(table, id, { is_deleted: true }, { expectedRowVersion: rowVersion }); // rowVersion tùy chọn: gửi thì kiểm
      for (const p of drafts) tx.update('KY_TINH', p, { needs_recalc: true });
      tx.audit('DELETE', table, id, { is_deleted: false }, { is_deleted: true }, { reason });
      return { record: after, affectedPeriods: drafts };
    }, { user: user.username });
  }
  async _ack(table, ids, note, user) {
    if (!note) throw new AppError('VALIDATION_FAILED', 'Ghi chú lý do giữ nguyên dữ liệu');
    return this.store.transaction((tx) => {
      let n = 0;
      for (const id of ids) { const r = tx.get(table, id); if (!r || !r.validation_flags || r.flags_ack) continue; tx.update(table, id, { flags_ack: true, flags_ack_note: note }); tx.audit('ACK_FLAGS', table, id, { flags: r.validation_flags }, { note }); n++; }
      return { updated: n };
    }, { user: user.username });
  }

  /** Xóa nhiều phiếu cân 1 lần (vd file import nhầm). Phiếu ở kỳ đã xác nhận / khóa: bỏ qua, báo lại. */
  async softDeleteTickets({ ticketIds = [], reason, user }) {
    if (!reason) throw new AppError('VALIDATION_FAILED', 'Xóa phải nhập lý do');
    const ok = []; const skipped = []; const drafts = new Set(); const notFound = []; const already = [];
    for (const id of [...new Set(ticketIds)]) {
      const t = this.store.get('PHIEU_CAN', id); if (!t) { notFound.push(id); continue; } if (t.is_deleted) { already.push(id); continue; }
      const ps = this._periodsOf('TRANSPORT_DETAIL', 'ticket_id', id);
      const hard = ps.find((p) => p.status !== 'NHAP');
      if (hard) { skipped.push({ ticketId: id, ticketNo: t.ticket_no, periodCode: hard.period_code }); continue; }
      ps.forEach((p) => drafts.add(p.period_id)); ok.push(id);
    }
    if (!ok.length) return { deleted: 0, skipped, notFound, alreadyDeleted: already, affectedPeriods: [] };
    let deleted = 0;
    await this.store.transaction((tx) => {
      const late = this._hardIn(tx, 'TRANSPORT_DETAIL', 'ticket_id', ok); // kỳ vừa được xác nhận sau lần kiểm ở trên → bỏ qua như phiếu đã chốt
      for (const id of ok) {
        if (late.has(id)) { skipped.push({ ticketId: id, ticketNo: tx.get('PHIEU_CAN', id).ticket_no, periodCode: late.get(id).period_code }); continue; }
        tx.update('PHIEU_CAN', id, { is_deleted: true }); tx.audit('DELETE', 'PHIEU_CAN', id, { is_deleted: false }, { is_deleted: true }, { reason }); deleted++;
      }
      for (const p of drafts) { const k = tx.get('KY_TINH', p); if (k && k.status === 'NHAP') tx.update('KY_TINH', p, { needs_recalc: true }); }
    }, { user: user.username });
    return { deleted, skipped, notFound, alreadyDeleted: already, affectedPeriods: [...drafts] };
  }
  /** Khôi phục phiếu đã xóa. */
  async restoreTicket({ ticketId, reason = '', user }) {
    const t = this.store.get('PHIEU_CAN', ticketId); if (!t || !t.is_deleted) throw new AppError('NOT_FOUND', `Không có phiếu đã xóa ${ticketId}`);
    const drafts = draftFinder(this.store).forTicket({ ...t, is_deleted: false }); // kỳ nháp có phạm vi chứa phiếu khôi phục → phải tính lại
    return this.store.transaction((tx) => {
      const { after } = tx.update('PHIEU_CAN', ticketId, { is_deleted: false });
      for (const p of drafts) tx.update('KY_TINH', p, { needs_recalc: true });
      tx.audit('RESTORE', 'PHIEU_CAN', ticketId, { is_deleted: true }, { is_deleted: false }, { reason });
      return { record: after, affectedPeriods: drafts };
    }, { user: user.username });
  }
  softDeleteTicket({ ticketId, reason, rowVersion, user }) { return this._softDelete('PHIEU_CAN', 'ticket_id', 'TRANSPORT_DETAIL', ticketId, reason, user, 'phiếu cân', rowVersion); }
  ackTicketFlags({ ticketIds, note, user }) { return this._ack('PHIEU_CAN', ticketIds, note, user); }
  /** Xóa nhiều dòng dầu 1 lần (file dầu tải lên sai) — dòng ở kỳ đã xác nhận / khóa được giữ lại, báo rõ. */
  async softDeleteFuelMany({ receiptIds = [], reason, user }) {
    if (!reason) throw new AppError('VALIDATION_FAILED', 'Xóa phải nhập lý do');
    const ok = []; const skipped = []; const drafts = new Set(); const notFound = []; const already = [];
    for (const id of [...new Set(receiptIds)]) {
      const r = this.store.get('GIAO_NHAN_DAU', id); if (!r) { notFound.push(id); continue; } if (r.is_deleted) { already.push(id); continue; }
      const ps = this._periodsOf('FUEL_DETAIL', 'receipt_id', id);
      const hard = ps.find((p) => p.status !== 'NHAP');
      if (hard) { skipped.push({ receiptId: id, periodCode: hard.period_code }); continue; }
      ps.forEach((p) => drafts.add(p.period_id)); ok.push(id);
    }
    if (!ok.length) return { deleted: 0, skipped, notFound, alreadyDeleted: already, affectedPeriods: [] };
    let deleted = 0;
    await this.store.transaction((tx) => {
      const late = this._hardIn(tx, 'FUEL_DETAIL', 'receipt_id', ok); // kỳ vừa được xác nhận sau lần kiểm ở trên → bỏ qua như dòng đã chốt
      for (const id of ok) {
        if (late.has(id)) { skipped.push({ receiptId: id, periodCode: late.get(id).period_code }); continue; }
        tx.update('GIAO_NHAN_DAU', id, { is_deleted: true }); tx.audit('DELETE', 'GIAO_NHAN_DAU', id, { is_deleted: false }, { is_deleted: true }, { reason }); deleted++;
      }
      for (const p of drafts) { const k = tx.get('KY_TINH', p); if (k && k.status === 'NHAP') tx.update('KY_TINH', p, { needs_recalc: true }); }
    }, { user: user.username });
    return { deleted, skipped, notFound, alreadyDeleted: already, affectedPeriods: [...drafts] };
  }
  softDeleteFuel({ receiptId, reason, rowVersion, user }) { return this._softDelete('GIAO_NHAN_DAU', 'receipt_id', 'FUEL_DETAIL', receiptId, reason, user, 'dòng dầu', rowVersion); }
  ackFuelFlags({ receiptIds, note, user }) { return this._ack('GIAO_NHAN_DAU', receiptIds, note, user); }

  async updateFuel({ receiptId, changes = {}, rowVersion, reason = '', user }) {
    const r = this.store.get('GIAO_NHAN_DAU', receiptId); if (!r || r.is_deleted) throw new AppError('NOT_FOUND', `Không có dòng dầu ${receiptId}`);
    const unknown = Object.keys(changes).filter((k) => !FUEL_EDITABLE.includes(k));
    if (unknown.length) throw new AppError('VALIDATION_FAILED', `Không sửa được cột: ${unknown.join(', ')}`);
    const merged = { ...r, ...changes };
    const v = this._validateFuel([merged], r.contract_id)[0];
    const errs = v.issues.filter((i) => i.level === 'ERROR'); if (errs.length) throw new AppError('VALIDATION_FAILED', errs.map((i) => i.message).join('; '));
    const patch = {}; for (const k of [...FUEL_EDITABLE, 'plate_no', 'owner_unit_code']) if ((v.record[k] ?? '') !== (r[k] ?? '')) patch[k] = v.record[k];
    if (!Object.keys(patch).length) return { record: r, affectedPeriods: [] };
    // chỉ sửa kho nhận dầu (mô tả, không ảnh hưởng số tính) → sửa được cả khi dòng dầu đã ở kỳ đã chốt
    const descOnly = Object.keys(patch).every((k) => k === 'fuel_depot');
    const used = descOnly ? [] : this._guard(this._periodsOf('FUEL_DETAIL', 'receipt_id', receiptId), `Dòng dầu ${receiptId}`);
    if (descOnly) this._guardFuelDesc(this._periodsOf('FUEL_DETAIL', 'receipt_id', receiptId), reason, user, receiptId); // 1.14.2: kỳ đã chốt → lý do; đã khóa → quyền mở khóa
    // 1.14.2: sửa thành bản trùng nội dung với dòng dầu khác đang dùng (cùng hợp đồng) → chặn
    const nextRow = { ...r, ...patch }; const keyChanged = fuelContentKey(nextRow) !== fuelContentKey(r);
    const dupOf = (reader) => (keyChanged ? reader.all('GIAO_NHAN_DAU').find((x) => x.receipt_id !== receiptId && !x.is_deleted && x.contract_id === r.contract_id && fuelContentKey(x) === fuelContentKey(nextRow)) : null);
    const dupErr = (d) => new AppError('DUPLICATE', `Dòng dầu sau khi sửa trùng nội dung với dòng ${d.receipt_id} (cùng ngày, xe, số lít, đơn giá, ngày mua, bên giao, tuyến) — kiểm tra lại`, { receiptId: d.receipt_id });
    const d0 = dupOf(this.store); if (d0) throw dupErr(d0);
    const drafts = descOnly ? [] : [...new Set([...used, ...draftFinder(this.store).forFuel(nextRow)])]; // + kỳ nháp mà số liệu mới thuộc phạm vi (đổi tuyến / hợp đồng)
    return this.store.transaction((tx) => {
      if (!descOnly) this._guard(this._periodsOf('FUEL_DETAIL', 'receipt_id', receiptId, tx), `Dòng dầu ${receiptId}`); // kiểm lại trong giao dịch (kỳ có thể vừa được xác nhận)
      else this._guardFuelDesc(this._periodsOf('FUEL_DETAIL', 'receipt_id', receiptId, tx), reason, user, receiptId);
      const d1 = dupOf(tx); if (d1) throw dupErr(d1);
      const cur = tx.get('GIAO_NHAN_DAU', receiptId) || r;
      const full = { ...patch };
      if (!descOnly) { // chỉ sửa kho nhận (mô tả) → giữ nguyên cờ và "đã xem"
        // cờ chỉ sinh lúc nhập cả file (trùng trong file) không tái tạo được khi kiểm một dòng → giữ lại
        const keep = String(cur.validation_flags || '').split(';').filter((f) => FUEL_IMPORT_ONLY_FLAGS.has(f));
        const flags = [...new Set([...String(v.record.validation_flags || '').split(';').filter(Boolean), ...keep])].join(';');
        full.validation_flags = flags;
        if (!sameFlags(flags, cur.validation_flags)) Object.assign(full, { flags_ack: false, flags_ack_note: '' }); // cảnh báo đổi → bỏ "đã xem" cũ
      }
      const { before, after } = tx.update('GIAO_NHAN_DAU', receiptId, full, { expectedRowVersion: rowVersion });
      const marked = drafts.filter((p) => (tx.get('KY_TINH', p) || {}).status === 'NHAP'); // chỉ kỳ còn NHÁP (kiểm trong giao dịch)
      for (const p of marked) tx.update('KY_TINH', p, { needs_recalc: true });
      tx.audit('UPDATE', 'GIAO_NHAN_DAU', receiptId, Object.fromEntries(Object.keys(patch).map((k) => [k, before[k]])), patch, { reason });
      return { record: after, affectedPeriods: marked };
    }, { user: user.username });
  }

  /** Sửa mô tả (kho nhận) của dòng dầu ở kỳ đã chốt — cùng luật với TicketService._guardDescriptive. */
  _guardFuelDesc(periods, reason, user, receiptId) {
    if (periods.some((p) => p.status !== 'NHAP') && !String(reason || '').trim()) throw new AppError('VALIDATION_FAILED', `Dòng dầu ${receiptId} đã ở kỳ đã xác nhận/khóa — phải nhập lý do`, { field: 'reason' });
    if (periods.some((p) => p.status === 'DA_KHOA') && !canUnlock(user)) throw new AppError('FORBIDDEN', `Dòng dầu ${receiptId} ở kỳ đã khóa — chỉ ADMIN hoặc người có quyền mở khóa được sửa`);
  }

  /** Kiểm các dòng dầu bằng đúng bộ kiểm tra của import (một nguồn luật). */
  _validateFuel(rows, contractId) {
    const headers = FUEL_EDITABLE;
    const st = { importType: 'GIAO_NHAN_DAU', contractId, headers, colOf: Object.fromEntries(headers.map((h, i) => [h, i])), fixed: {},
      dataRows: rows.map((r, i) => ({ rowNo: i + 1, cells: headers.map((h) => (r[h] === undefined ? null : r[h])) })) };
    return this.imp._validate(st).rows;
  }

  /** Nhập tay nhiều dòng dầu cho 1 hợp đồng — cùng luật kiểm như import; dòng lỗi → trả lỗi, không ghi gì. */
  async saveFuelRows({ contractId, rows = [], acceptWarnings = false, clientRequestId, user }) {
    if (!clientRequestId) throw new AppError('VALIDATION_FAILED', 'Thiếu clientRequestId');
    if (this.done.has(clientRequestId)) return this.done.get(clientRequestId);
    this.imp._checkFuelContract(contractId);
    if (!rows.length) throw new AppError('VALIDATION_FAILED', 'Chưa có dòng nào');
    const checked = this._validateFuel(rows.map((r) => ({ uom: 'LÍT', ...r })), contractId);
    const errs = checked.filter((r) => r.status === 'ERROR');
    if (errs.length) throw businessError('E_IMPORT_HAS_ERRORS', `Còn ${errs.length} dòng lỗi`, { rows: errs.map((r) => ({ rowNo: r.rowNo, issues: r.issues })) });
    if (!acceptWarnings && checked.some((r) => r.status === 'WARNING')) {
      throw new AppError('VALIDATION_FAILED', 'Có dòng cảnh báo — cần xác nhận "chấp nhận cảnh báo"', { rows: checked.filter((r) => r.status === 'WARNING').map((r) => ({ rowNo: r.rowNo, issues: r.issues })) });
    }
    const out = await this.store.transaction((tx) => {
      const ids = [];
      const finder = draftFinder(this.store); const recalc = new Set();
      for (const r of checked.filter((x) => x.status !== 'DUPLICATE')) {
        const rec = { ...r.record, receipt_id: tx.nextId('GD'), import_batch_id: '', raw_row_json: JSON.stringify({ nhap_tay: true, ...rows[r.rowNo - 1] }) };
        tx.insert('GIAO_NHAN_DAU', rec); ids.push(rec.receipt_id);
        for (const p of finder.forFuel(rec)) recalc.add(p); // dầu mới → kỳ nháp của hợp đồng phải tính lại
      }
      for (const p of recalc) tx.update('KY_TINH', p, { needs_recalc: true });
      tx.audit('CREATE', 'GIAO_NHAN_DAU', contractId, null, { manual: true, inserted: ids.length, ids });
      return { inserted: ids.length, insertedIds: ids, duplicates: checked.filter((x) => x.status === 'DUPLICATE').length, warnings: checked.filter((x) => x.status === 'WARNING').map((x) => ({ rowNo: x.rowNo, issues: x.issues })) };
    }, { user: user.username });
    this.done.set(clientRequestId, out);
    return out;
  }
}

module.exports = { RecordService, _issue: issue };
