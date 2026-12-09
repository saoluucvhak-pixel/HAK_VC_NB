'use strict';
/** Hình thức giá (mã đơn giá cha) (tách từ CatalogService.js; chữ ký phương thức không đổi; gắn vào CatalogService.prototype). */
const { AppError, businessError, PRICE_METHOD_LABEL, lineMethod, remindTx, localToday, toSnake, addDays, isDate, FORM_METHODS, FORM_DEFAULTS, isVoidForm, formIdOf, isVoidLine } = require('./shared');

const formMethods = {
  _formRows(methodCode = '') {
    return this.store.all('HINH_THUC_GIA').filter((f) => !isVoidForm(f) && (!methodCode || f.method_code === methodCode))
      .sort((a, b) => (a.method_code < b.method_code ? -1 : a.method_code > b.method_code ? 1 : a.catalog_date < b.catalog_date ? 1 : a.catalog_date > b.catalog_date ? -1 : 0));
  },
  /** Hình thức có hiệu lực tại một ngày (null nếu kho chưa có dòng nào cho mã). Ngày trước dòng sớm nhất → dòng sớm nhất. */
  _formAt(methodCode, date, rows = this._formRows(methodCode)) {
    const list = rows.filter((f) => f.method_code === methodCode);
    return list.find((f) => f.catalog_date <= date && (!f.effective_to || f.effective_to >= date)) || (list.length && date < list[list.length - 1].catalog_date ? list[list.length - 1] : null);
  },
  _formText(methodCode, f) {
    const d = FORM_DEFAULTS[methodCode] || { name: methodCode, formula: '' };
    return { formId: f ? f.form_id : '', formName: (f && f.form_name) || d.name, formulaText: (f && f.formula_text) || d.formula };
  },
  _linesOfForms() { return this.store.find('PRICE_HISTORY', (p) => !isVoidLine(p)); },
  _formView(f, lines) {
    const rows = this._formRows(f.method_code); const mine = lines.filter((p) => lineMethod(p) === f.method_code && (this._formAt(f.method_code, p.effective_from, rows) || {}).form_id === f.form_id);
    return { formId: f.form_id, methodCode: f.method_code, methodLabel: PRICE_METHOD_LABEL[f.method_code], formName: f.form_name, formulaText: f.formula_text || '', catalogDate: f.catalog_date, effectiveTo: f.effective_to || '', status: f.status,
      priceLineCount: mine.length, activeLineCount: mine.filter((p) => p.status === 'ACTIVE').length, note: f.note || '', rowVersion: f.row_version };
  },
  _needForm(formId) {
    const f = this.store.get('HINH_THUC_GIA', formId);
    if (!f || isVoidForm(f)) throw new AppError('NOT_FOUND', `Không có hình thức giá ${formId}`);
    return f;
  },
  listForms({ includeClosed = true, methodCode = '' } = {}) {
    const lines = this._linesOfForms();
    const items = this._formRows(methodCode).filter((f) => includeClosed || f.status === 'ACTIVE').map((f) => this._formView(f, lines));
    return { items, total: items.length };
  },
  getForm({ formId }) {
    const f = this._needForm(formId); const lines = this._linesOfForms(); const rows = this._formRows(f.method_code);
    const mine = lines.filter((p) => lineMethod(p) === f.method_code && (this._formAt(f.method_code, p.effective_from, rows) || {}).form_id === f.form_id);
    return { record: this._formView(f, lines), lines: this._catalogItems(mine) };
  },
  /** Thêm hình thức mới (create) hoặc sửa mô tả / ghi chú (rowVersion). Mã hình thức + ngày cập nhật không đổi được khi sửa. */
  async saveForm({ record = {}, rowVersion, create = false, user }) {
    const r = toSnake(record);
    if (create) await this.ensureDefaultForms(user);
    return this.store.transaction((tx) => {
      const all = tx.all('HINH_THUC_GIA'); const w = [];
      if (!create) {
        if (!Number.isInteger(rowVersion)) throw new AppError('VALIDATION_FAILED', 'Thiếu rowVersion (phiên bản bản ghi đang sửa) — tải lại dữ liệu rồi thao tác lại', { field: 'rowVersion' });
        const old = all.find((f) => f.form_id === r.form_id);
        if (!old || isVoidForm(old)) throw new AppError('NOT_FOUND', `Không có hình thức giá ${r.form_id || ''}`.trim());
        if (r.method_code && r.method_code !== old.method_code) throw new AppError('VALIDATION_FAILED', 'Không đổi mã hình thức của dòng đã có — thêm dòng mới cho mã hình thức khác');
        if (r.catalog_date && r.catalog_date !== old.catalog_date) throw new AppError('VALIDATION_FAILED', 'Không đổi ngày cập nhật của dòng đã có — thêm dòng mới với ngày cập nhật mới');
        const patch = {};
        if (r.form_name !== undefined) { const n = String(r.form_name).trim(); if (!n) throw new AppError('VALIDATION_FAILED', 'Nhập tên hình thức giá'); patch.form_name = n; }
        if (r.formula_text !== undefined) patch.formula_text = String(r.formula_text).trim() || FORM_DEFAULTS[old.method_code].formula;
        if (r.note !== undefined) patch.note = String(r.note).trim();
        const { before, after } = tx.update('HINH_THUC_GIA', old.form_id, patch, { expectedRowVersion: rowVersion });
        tx.audit('FORM_UPDATE', 'HINH_THUC_GIA', old.form_id, before, after);
        const m = remindTx(tx, this.store, { entity: 'HINH_THUC_GIA', entityId: old.form_id, action: 'UPDATE', summary: `Sửa hình thức giá ${old.form_id} — ${after.form_name}` });
        if (m) w.push(m);
        return { record: this._formViewTx(after, tx), closed: [], warnings: w };
      }
      const method = r.method_code;
      if (!FORM_METHODS.includes(method)) throw new AppError('VALIDATION_FAILED', 'Chọn mã hình thức giá hợp lệ: Đơn giá cố định (CO_DINH) hoặc Đơn giá điều chỉnh theo giá dầu (THEO_DAU)', { field: 'methodCode' });
      const date = r.catalog_date || localToday();
      if (!isDate(date)) throw new AppError('VALIDATION_FAILED', 'Ngày cập nhật phải đúng dạng yyyy-MM-dd', { field: 'catalogDate' });
      const mine = all.filter((f) => f.method_code === method && !isVoidForm(f)).sort((a, b) => (a.catalog_date < b.catalog_date ? 1 : -1));
      const cur = mine[0] || null;
      if (cur && date <= cur.catalog_date) throw new AppError('VALIDATION_FAILED', `Ngày cập nhật ${date} phải SAU ngày của dòng đang hiệu lực (${cur.catalog_date}) — không điền lùi ngày; muốn đổi nội dung dòng đang hiệu lực thì sửa dòng đó`, { field: 'catalogDate' });
      const d = FORM_DEFAULTS[method]; const id = formIdOf(method, date);
      const content = { form_name: String(r.form_name || '').trim() || d.name, formula_text: String(r.formula_text || '').trim() || d.formula, note: String(r.note || '').trim(), status: 'ACTIVE', effective_to: '' };
      const closed = [];
      if (cur) {
        const { before, after } = tx.update('HINH_THUC_GIA', cur.form_id, { effective_to: addDays(date, -1), status: 'CLOSED' });
        tx.audit('FORM_CLOSE', 'HINH_THUC_GIA', cur.form_id, before, after, { reason: `Có hình thức mới ngày ${date} cùng mã ${method}` }); closed.push(cur.form_id);
      }
      const dead = all.find((f) => f.form_id === id); // dòng đã gỡ cùng mã + ngày: dùng lại (khóa duy nhất mã + ngày)
      let row;
      if (dead) { row = tx.update('HINH_THUC_GIA', id, { method_code: method, catalog_date: date, ...content }).after; tx.audit('FORM_CREATE', 'HINH_THUC_GIA', id, dead, row, { reason: 'Thêm lại dòng đã gỡ' }); }
      else { row = tx.insert('HINH_THUC_GIA', { form_id: id, method_code: method, catalog_date: date, ...content }); tx.audit('FORM_CREATE', 'HINH_THUC_GIA', id, null, row); }
      const m = remindTx(tx, this.store, { entity: 'HINH_THUC_GIA', entityId: id, action: 'CREATE', summary: `Thêm hình thức giá ${id} — ${row.form_name} (từ ${date})` });
      if (m) w.push(m);
      return { record: this._formViewTx(row, tx), closed, warnings: w };
    }, { user: user.username });
  },
  _formViewTx(f, tx) { void tx; return this._formView(f, this._linesOfForms()); },
  /** Xóa hình thức = đóng dòng (hiệu lực kết thúc trước ngày bắt đầu) và mở lại dòng trước. Chỉ bản MỚI NHẤT của mã, chưa có đơn giá nào dùng, và không phải dòng duy nhất của mã. */
  async removeForm({ formId, user }) {
    this._needForm(formId);
    return this.store.transaction((tx) => {
      const f = tx.get('HINH_THUC_GIA', formId); const rows = tx.all('HINH_THUC_GIA').filter((x) => x.method_code === f.method_code && !isVoidForm(x));
      if (rows.some((x) => x.catalog_date > f.catalog_date)) throw businessError('E_FORM_NOT_LATEST', `Hình thức ${formId} không phải dòng mới nhất của mã ${f.method_code} — xóa dòng mới nhất trước`);
      const sorted = rows.sort((a, b) => (a.catalog_date < b.catalog_date ? 1 : -1));
      const used = this._linesOfForms().filter((p) => lineMethod(p) === f.method_code && (this._formAt(f.method_code, p.effective_from, sorted) || {}).form_id === formId);
      if (used.length) throw businessError('E_FORM_IN_USE', `Hình thức ${formId} đang có ${used.length} đơn giá dùng (tính theo ngày hiệu lực của đơn giá) — không xóa. Muốn đổi cách mô tả thì sửa dòng này hoặc thêm dòng hình thức mới (ngày cập nhật mới); thêm / sửa / xóa đơn giá ở Danh mục › Đơn giá`, { lineCount: used.length, priceIds: used.slice(0, 20).map((p) => p.price_id) });
      if (rows.length < 2) throw businessError('E_FORM_LAST', `Hình thức ${formId} là dòng duy nhất của mã ${f.method_code} — hệ thống luôn cần một dòng cho mỗi mã hình thức; hãy thêm dòng mới (ngày cập nhật mới) hoặc sửa mô tả`);
      const prev = sorted[1] && sorted[1].effective_to === addDays(f.catalog_date, -1) ? sorted[1] : null;
      const reopened = [];
      if (prev) { tx.update('HINH_THUC_GIA', prev.form_id, { effective_to: '', status: 'ACTIVE' }); reopened.push(prev.form_id); }
      // không xóa cứng: gói Danh mục chỉ cập nhật/thêm → đóng dòng với hiệu lực kết thúc trước ngày bắt đầu để máy nhận cũng thôi dùng
      const { before, after } = tx.update('HINH_THUC_GIA', formId, { status: 'CLOSED', effective_to: addDays(f.catalog_date, -1) });
      tx.audit('FORM_REMOVE', 'HINH_THUC_GIA', formId, before, { ...after, reopened }, { reason: 'Gỡ hình thức giá chưa có đơn giá dùng' });
      const m = remindTx(tx, this.store, { entity: 'HINH_THUC_GIA', entityId: formId, action: 'REMOVE', summary: `Gỡ hình thức giá ${formId} — ${f.form_name}` });
      return { removed: formId, methodCode: f.method_code, reopened, warnings: m ? [m] : [] };
    }, { user: user.username });
  },
};

module.exports = { formMethods };
