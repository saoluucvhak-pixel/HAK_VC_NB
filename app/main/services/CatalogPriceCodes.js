'use strict';
/** Mã giá (price code) và các hàm backfill / mặc định — tách từ CatalogService.js cho file gọn hơn; nội dung hàm giữ nguyên (gắn vào CatalogService.prototype). */
module.exports = ({ AppError, E, FORM_DEFAULTS, FORM_METHODS, FORM_SEED_DATE, MIXED_WARNING, PRICE_FIELDS, PRICE_METHOD_LABEL, formIdOf, isVoidForm, lineMethod, remindTx, toSnake }) => ({
  _codeMethod(c) {
    if (!c) return 'CO_DINH';
    if (c.price_method === 'THEO_DAU' || c.price_method === 'CO_DINH') return c.price_method;
    const ms = new Set(this.store.find('PRICE_HISTORY', (p) => p.price_code === c.price_code).map(lineMethod));
    return ms.size === 0 ? 'CO_DINH' : ms.size === 2 ? 'HON_HOP' : [...ms][0];
  },

  /** Lỗi khi dòng giá không cùng hình thức với mã (dùng chung addCodeLine / updatePriceDraft / activatePrice). */
  _methodMismatch(priceCode, method, lineM) {
    if (method === 'HON_HOP') return new AppError('VALIDATION_FAILED', `Mã ${priceCode}: ${MIXED_WARNING} trước khi thêm / sửa / áp dụng dòng giá`);
    return new AppError('VALIDATION_FAILED', `Mã ${priceCode} là ${PRICE_METHOD_LABEL[method].toLowerCase()} — không thêm dòng ${PRICE_METHOD_LABEL[lineM] ? PRICE_METHOD_LABEL[lineM].toLowerCase() : lineM} (tạo mã đúng hình thức)`);
  },

  /** Số dòng giá / hợp đồng cũ còn chờ chuyển vào PT-TD (để sao lưu an toàn TRƯỚC khi chuyển lần đầu). */
  legacyMigrationPending() {
    return { prices: this.store.all('PRICE_HISTORY').filter((p) => (!p.price_code || p.price_code === '') && (!p.contract_id || p.contract_id === '')).length,
      contracts: this.store.all('HOP_DONG').filter((h) => !h.price_code || h.price_code === '').length };
  },

  /** Nâng cấp một lần khi mở kho: ghi price_method cho mã cũ còn rỗng theo quy tắc suy ra; chuyển dữ liệu cũ vào PT-TD (THEO_DAU). */
  async backfillCodeMethods({ user = { username: 'system' } } = {}) {
    // 1.14.2: chờ ghi xong (trước đây giao dịch chạy không await); lỗi gieo mã mặc định không chặn phần suy hình thức phía sau
    try { await this.ensureDefaultMethods(user); } catch (e) { console.warn('[pricecodes] gieo mã mặc định lỗi:', e && e.message); }
    await this.ensureDefaultForms(user); // hạt giống Hình thức giá (HINH_THUC_GIA) — bản mới / kho cũ chưa có bảng

    // Chuyển toàn bộ dữ liệu đơn giá cũ (chưa gán mã, không gắn riêng hợp đồng) vào Đơn giá hình thức điều chỉnh dầu (PT-TD)
    const legacyPrices = this.store.all('PRICE_HISTORY').filter((p) => (!p.price_code || p.price_code === '') && (!p.contract_id || p.contract_id === ''));
    if (legacyPrices.length) {
      await this.store.transaction((tx) => {
        for (const p of legacyPrices) {
          tx.update('PRICE_HISTORY', p.price_id, {
            price_code: 'PT-TD',
            price_method: p.price_method || 'THEO_DAU'
          });
          tx.audit('PRICE_LEGACY_MIGRATION', 'PRICE_HISTORY', p.price_id, { price_code: p.price_code, price_method: p.price_method }, { price_code: 'PT-TD', price_method: p.price_method || 'THEO_DAU' }, { reason: 'Chuyển dữ liệu cũ vào Đơn giá hình thức điều chỉnh dầu (PT-TD)' });
        }
      }, { user: user.username });
    }

    // Gán mã đơn giá điều chỉnh dầu PT-TD cho hợp đồng cũ chưa có mã
    const legacyContracts = this.store.all('HOP_DONG').filter((h) => !h.price_code || h.price_code === '');
    if (legacyContracts.length) {
      await this.store.transaction((tx) => {
        for (const h of legacyContracts) {
          tx.update('HOP_DONG', h.contract_id, { price_code: 'PT-TD' });
          tx.audit('CONTRACT_PRICE_CODE_MIGRATION', 'HOP_DONG', h.contract_id, { price_code: h.price_code }, { price_code: 'PT-TD' }, { reason: 'Gán mã PT-TD cho hợp đồng cũ' });
        }
      }, { user: user.username });
    }

    const todo = this.store.all('MA_DON_GIA').filter((c) => !c.price_method).map((c) => ({ c, m: this._codeMethod(c) }));
    const mixed = todo.filter((x) => x.m === 'HON_HOP').map((x) => x.c.price_code); const set = todo.filter((x) => x.m !== 'HON_HOP');
    if (set.length) await this.store.transaction((tx) => { for (const { c, m } of set) { tx.update('MA_DON_GIA', c.price_code, { price_method: m }); tx.audit('PRICE_CODE_METHOD_BACKFILL', 'MA_DON_GIA', c.price_code, { price_method: '' }, { price_method: m }, { reason: 'Nâng cấp 1.7.0: suy hình thức của mã cũ từ các dòng giá' }); } }, { user: user.username });
    return { updated: set.map((x) => x.c.price_code), mixed, legacyPrices: legacyPrices.length, legacyContracts: legacyContracts.length };
  },

  /** Gieo mã mặc định PT-CD / PT-TD còn thiếu — 1 giao dịch, có await. Chỉ gọi lúc mở / khởi tạo kho (backfillCodeMethods), không gọi trong hàm đọc. */
  async ensureDefaultMethods(user = { username: 'system' }) {
    const defaults = [
      { price_code: 'PT-CD', price_name: 'Đơn giá cố định', price_method: 'CO_DINH', note: 'Mỗi tuyến một đơn giá đ/tấn cố định, không tính chênh lệch dầu' },
      { price_code: 'PT-TD', price_name: 'Đơn giá điều chỉnh dầu', price_method: 'THEO_DAU', note: 'Đơn giá tính theo công thức điều chỉnh giá dầu thực tế' }
    ];
    const missing = defaults.filter((d) => !this.store.get('MA_DON_GIA', d.price_code));
    if (!missing.length) return [];
    const unitCode = this.store.unitCode || (this.store.all('DON_VI')[0] || {}).unit_code || 'HAK';
    await this.store.transaction((tx) => {
      for (const d of missing) {
        if (tx.get('MA_DON_GIA', d.price_code)) continue; // giao dịch khác đã gieo trong lúc chờ hàng đợi
        tx.insert('MA_DON_GIA', { price_code: d.price_code, unit_code: unitCode, price_name: d.price_name, price_method: d.price_method, status: 'ACTIVE', note: d.note });
      }
    }, { user: user.username || 'system' });
    return missing.map((d) => d.price_code);
  },

  _codeView(c) {
    const isDefault = c.price_code === 'PT-CD' || c.price_code === 'PT-TD';
    const lines = this.store.find('PRICE_HISTORY', (p) => p.price_code === c.price_code || (
      isDefault && (!p.price_code || p.price_code === '') && !p.contract_id && (
        c.price_method === 'CO_DINH' ? p.price_method === 'CO_DINH' : p.price_method !== 'CO_DINH'
      )
    ));
    const unit = this.store.get('DON_VI', c.unit_code);
    const contracts = this.store.find('HOP_DONG', (h) => h.price_code === c.price_code);
    const method = this._codeMethod(c);
    return { ...c, priceMethod: method, priceMethodLabel: PRICE_METHOD_LABEL[method], ...(method === 'HON_HOP' ? { methodWarning: MIXED_WARNING } : {}), unitName: unit ? unit.unit_name : (c.unit_code || 'Tất cả'), lineCount: lines.length, activeLines: lines.filter((p) => p.status === 'ACTIVE').length, draftLines: lines.filter((p) => p.status === 'DRAFT').length,
      contracts: contracts.map((h) => ({ contractId: h.contract_id, contractCode: h.contract_code })), used: lines.some((p) => p.is_used) };
  },

  /** Cây cha–con: đơn vị → các mã đơn giá. Đơn vị không có mã vẫn hiện (để tạo mã đầu tiên). */
  /** Thuần đọc (cả tài khoản XEM gọi): không ghi kho. Mã mặc định đã được gieo lúc mở kho (backfillCodeMethods). */
  listPriceCodes({ unitCode = '', includeClosed = true } = {}) {
    const codes = this.store.all('MA_DON_GIA').filter((c) => (!unitCode || c.unit_code === unitCode) && (includeClosed || c.status === 'ACTIVE')).map((c) => this._codeView(c))
      .sort((a, b) => a.price_code.localeCompare(b.price_code, 'vi', { numeric: true }));
    const units = this.store.all('DON_VI').filter((u) => !unitCode || u.unit_code === unitCode).sort((a, b) => (a.sign_priority - b.sign_priority) || a.unit_code.localeCompare(b.unit_code))
      .map((u) => ({ unitCode: u.unit_code, unitName: u.unit_name, codes: codes.filter((c) => c.unit_code === u.unit_code) }));
    const methods = ['CO_DINH', 'THEO_DAU', 'HON_HOP'].map((m) => ({ method: m, label: PRICE_METHOD_LABEL[m], codes: codes.filter((c) => c.priceMethod === m) })).filter((g) => g.method !== 'HON_HOP' || g.codes.length);
    return { methods, units, items: codes, total: codes.length };
  },

  getPriceCode({ priceCode }) {
    const c = this.store.get('MA_DON_GIA', priceCode); if (!c) throw new AppError('NOT_FOUND', `Không có mã đơn giá ${priceCode}`);
    const cfg = this._cfg();
    const isDefault = priceCode === 'PT-CD' || priceCode === 'PT-TD';
    const lines = this.store.find('PRICE_HISTORY', (p) => p.price_code === priceCode || (
      isDefault && (!p.price_code || p.price_code === '') && !p.contract_id && (
        c.price_method === 'CO_DINH' ? p.price_method === 'CO_DINH' : p.price_method !== 'CO_DINH'
      )
    ))
      .sort((a, b) => a.route_code.localeCompare(b.route_code, 'vi', { numeric: true }) || a.version_no - b.version_no)
      .map((p) => { const r = this.store.get('TUYEN_VC', p.route_code); return { ...p, routeName: r ? r.route_name : '', uom: p.calc_basis || (r ? r.uom : ''), contractPrice: r && p.price_method !== 'CO_DINH' ? E.computeContractPrice(r, p, cfg).contractPrice : (p.fixed_price || null) }; });
    return { record: this._codeView(c), lines };
  },

  async savePriceCode({ record = {}, rowVersion, create = false, reason = '', user }) {
    const r = toSnake(record); const code = String(r.price_code || '').trim().toUpperCase();
    const bad = [];
    if (!/^[A-Z0-9][A-Z0-9._-]{1,23}$/.test(code)) bad.push('Mã đơn giá 2–24 ký tự: chữ HOA, số, . _ - (vd DG-DH-2026)');
    const name = String(r.price_name || '').trim(); if (!name) bad.push('Thiếu tên mã đơn giá'); else if (name.length > 120) bad.push('Tên mã đơn giá tối đa 120 ký tự');
    if (String(r.note || '').trim().length > 500) bad.push('Ghi chú tối đa 500 ký tự');
    const wantMethod = r.price_method === undefined || r.price_method === null || r.price_method === '' ? '' : String(r.price_method);
    if (wantMethod && !PRICE_METHOD_LABEL[wantMethod]) bad.push('Hình thức giá chỉ có: CO_DINH (đơn giá cố định) hoặc THEO_DAU (đơn giá điều chỉnh dầu)');
    const unitCode = String(r.unit_code || '').trim().toUpperCase() || this.store.unitCode || (this.store.all('DON_VI')[0] || {}).unit_code || '';
    if (unitCode && !this.store.get('DON_VI', unitCode)) bad.push(`Đơn vị ${unitCode || '(chưa chọn)'} không có trong danh mục`);
    if (bad.length) throw new AppError('VALIDATION_FAILED', bad.join('; '), { errors: bad });
    const note = String(r.note || '').trim();
    if (create) {
      if (this.store.get('MA_DON_GIA', code)) throw new AppError('DUPLICATE', `Mã đơn giá ${code} đã có — chọn mã khác hoặc mở mã đó để sửa`);
      return this.store.transaction((tx) => {
        const rec = tx.insert('MA_DON_GIA', { price_code: code, unit_code: unitCode, price_name: name, status: 'ACTIVE', price_method: wantMethod || 'CO_DINH', note });
        tx.audit('PRICE_CODE_CREATE', 'MA_DON_GIA', code, null, rec);
        const w = remindTx(tx, this.store, { entity: 'MA_DON_GIA', entityId: code, action: 'CREATE', summary: `Tạo mã đơn giá ${code} (${name}) cho đơn vị ${unitCode}` });
        return { record: this._codeView(rec), warnings: w ? [w] : [] };
      }, { user: user.username });
    }
    const old = this.store.get('MA_DON_GIA', code); if (!old) throw new AppError('NOT_FOUND', `Không có mã đơn giá ${code}`);
    if (rowVersion === undefined) throw new AppError('VALIDATION_FAILED', 'Sửa mã đơn giá phải gửi rowVersion');
    if (old.unit_code !== unitCode && unitCode) {
      const used = this.store.find('PRICE_HISTORY', (p) => p.price_code === code).length + this.store.find('HOP_DONG', (h) => h.price_code === code).length;
      if (used) throw new AppError('VALIDATION_FAILED', 'Mã đã có dòng giá hoặc đã gán cho hợp đồng — không đổi đơn vị (tạo mã mới cho đơn vị khác)');
    }
    const patch = { unit_code: unitCode || old.unit_code, price_name: name, note };
    if (wantMethod && wantMethod !== this._codeMethod(old)) {
      const used = this.store.find('PRICE_HISTORY', (p) => p.price_code === code).length + this.store.find('HOP_DONG', (h) => h.price_code === code).length;
      if (used) throw new AppError('VALIDATION_FAILED', 'Mã đã có dòng giá hoặc đã gán cho hợp đồng — không đổi hình thức giá (tạo mã mới cho hình thức khác)');
      patch.price_method = wantMethod;
    } else if (!old.price_method && this._codeMethod(old) !== 'HON_HOP') patch.price_method = this._codeMethod(old);
    return this.store.transaction((tx) => {
      const { before, after } = tx.update('MA_DON_GIA', code, patch, { expectedRowVersion: rowVersion });
      tx.audit('PRICE_CODE_UPDATE', 'MA_DON_GIA', code, before, after, { reason });
      return { record: this._codeView(after), warnings: [] };
    }, { user: user.username });
  },

  /** Đóng / mở lại mã đơn giá. Đóng: không thêm dòng giá, không gán cho hợp đồng mới; hợp đồng đang dùng mã vẫn tính bình thường (lịch sử). */
  async setPriceCodeActive({ priceCode, active, rowVersion, reason = '', user }) {
    const c = this.store.get('MA_DON_GIA', priceCode); if (!c) throw new AppError('NOT_FOUND', `Không có mã đơn giá ${priceCode}`);
    return this.store.transaction((tx) => {
      const { before, after } = tx.update('MA_DON_GIA', priceCode, { status: active ? 'ACTIVE' : 'CLOSED' }, { expectedRowVersion: rowVersion });
      tx.audit(active ? 'PRICE_CODE_OPEN' : 'PRICE_CODE_CLOSE', 'MA_DON_GIA', priceCode, before, after, { reason });
      return { record: this._codeView(after) };
    }, { user: user.username });
  },

  /**
   * Thêm DÒNG GIÁ vào mã (con): nhập trực tiếp {routeCode, fixedPrice, effectiveFrom…} hoặc CHỌN MỘT ĐƠN GIÁ CÓ SẴN (fromPriceId) để sao chép vào mã.
   * Mặc định đơn giá CỐ ĐỊNH (đ/tấn, không tính dầu). Dòng mới ở trạng thái NHÁP → "Áp dụng" bằng activatePrice như mọi phiên bản giá.
   */
  async addCodeLine({ priceCode, record = {}, fromPriceId = '', user }) {
    const c = this.store.get('MA_DON_GIA', priceCode); if (!c) throw new AppError('NOT_FOUND', `Không có mã đơn giá ${priceCode}`);
    let base = {};
    if (fromPriceId) {
      const src = this.store.get('PRICE_HISTORY', fromPriceId); if (!src) throw new AppError('NOT_FOUND', `Không có đơn giá ${fromPriceId}`);
      for (const k of PRICE_FIELDS) if (k !== 'price_code' && k !== 'contract_id' && k !== 'effective_from') base[k] = src[k];
      base.source_note = base.source_note || `Sao chép từ ${fromPriceId}`;
      base.price_method = src.price_method || 'THEO_DAU'; // giá cũ cột rỗng = theo giá dầu
    }
    const method = this._codeMethod(c); const asked = toSnake(record).price_method; const copied = base.price_method || '';
    if (method === 'HON_HOP') throw this._methodMismatch(priceCode, method, asked || copied);
    if (asked && asked !== method) throw this._methodMismatch(priceCode, method, asked);
    // sao chép từ giá có sẵn khác hình thức: chỉ khi mã còn TRỐNG (chưa dòng, chưa hợp đồng) thì mã nhận hình thức của dòng đầu tiên
    let adopt = '';
    if (!asked && copied && copied !== method) {
      const used = this.store.find('PRICE_HISTORY', (p) => p.price_code === priceCode).length + this.store.find('HOP_DONG', (h) => h.price_code === priceCode).length;
      if (used) throw this._methodMismatch(priceCode, method, copied);
      adopt = copied;
    }
    const rec = { ...base, ...toSnake(record), price_method: adopt || method, price_code: priceCode, contract_id: '' };
    if (!rec.effective_from) throw new AppError('VALIDATION_FAILED', 'Nhập ngày hiệu lực');
    if (adopt) { // chèn dòng + đổi hình thức mã trong MỘT giao dịch: lỗi ở bước nào cũng không để lại dòng nháp thừa
      const { rec: built, route } = this._buildPriceVersion(rec, { keepBasis: !!fromPriceId });
      const out = await this.store.transaction((tx) => {
        const r = this._insertOrRevive(tx, built); tx.audit('PRICE_CREATE', 'PRICE_HISTORY', r.price_id, null, r);
        const { before, after } = tx.update('MA_DON_GIA', priceCode, { price_method: adopt }, { expectedRowVersion: c.row_version });
        tx.audit('PRICE_CODE_UPDATE', 'MA_DON_GIA', priceCode, before, after, { reason: 'Mã còn trống nhận hình thức giá của dòng sao chép đầu tiên' });
        return r;
      }, { user: user.username });
      return { record: out, contractPrice: E.computeContractPrice(route, out, this._cfg()).contractPrice, warnings: [] };
    }
    return this._createVersion(rec, user, !!fromPriceId);
  },

  // ─────────────────────── HÌNH THỨC GIÁ (danh mục) ───────────────────────
  // Danh mục tra cứu: mỗi mã hình thức (CO_DINH | THEO_DAU) có các dòng theo ngày cập nhật; dòng mới cùng mã đóng dòng cũ (hiệu lực đến = ngày mới − 1).
  // Công thức CHỈ MÔ TẢ (hiển thị): cách tính giá do bộ tính (engine) cố định theo mã hình thức — không đọc bảng này.
  // Dòng giá nối tới hình thức qua price_method (= method_code); hình thức "của" dòng giá = dòng có hiệu lực tại effective_from của dòng giá.
  // Xóa = ĐÓNG dòng với hiệu lực kết thúc trước ngày bắt đầu (gói trao đổi Danh mục chỉ upsert, không mang lệnh xóa) và ẩn khỏi danh sách.

  /** Có đủ dòng hình thức mặc định chưa (đọc thuần, không ghi). */
  formsSeeded() { return FORM_METHODS.every((m) => this.store.all('HINH_THUC_GIA').some((f) => f.method_code === m && !isVoidForm(f))); },

  /** Hạt giống 2 dòng mặc định (ngày 2000-01-01) khi kho chưa có — một giao dịch, có audit; gọi lại không nhân đôi. */
  async ensureDefaultForms(user = { username: 'system' }) {
    if (this.formsSeeded()) return { seeded: [] };
    return this.store.transaction((tx) => {
      const seeded = [];
      for (const m of FORM_METHODS) {
        const rows = tx.all('HINH_THUC_GIA').filter((f) => f.method_code === m);
        if (rows.some((f) => !isVoidForm(f))) continue;
        const id = formIdOf(m, FORM_SEED_DATE); const d = FORM_DEFAULTS[m];
        const dead = rows.find((f) => f.form_id === id);
        if (dead) { const { before, after } = tx.update('HINH_THUC_GIA', id, { status: 'ACTIVE', effective_to: '' }); tx.audit('FORM_SEED', 'HINH_THUC_GIA', id, before, after, { reason: 'Hạt giống hình thức giá mặc định' }); }
        else { const r = tx.insert('HINH_THUC_GIA', { form_id: id, method_code: m, form_name: d.name, formula_text: d.formula, catalog_date: FORM_SEED_DATE, effective_to: '', status: 'ACTIVE', note: '' }); tx.audit('FORM_SEED', 'HINH_THUC_GIA', id, null, r, { reason: 'Hạt giống hình thức giá mặc định' }); }
        seeded.push(id);
      }
      return { seeded };
    }, { user: (user && user.username) || 'system' });
  },
});
