'use strict';
/** Danh mục tuyến vận chuyển (tách từ CatalogService.js; chữ ký phương thức không đổi; gắn vào CatalogService.prototype). */
const { AppError, businessError, remindTx, ROUTE_FIELDS, localToday, ROUTE_CALC_FIELDS, toSnake, canUnlock, isDate, numOrEmpty } = require('./shared');

const routeMethods = {
  /** Các kỳ (chưa hủy) có dùng tuyến. */
  _periodsUsingRoute(routeCode) {
    const ids = new Set(this.store.find('TRANSPORT_CALCULATION', (c) => c.route_code === routeCode && c.is_current).map((c) => c.period_id));
    return [...ids].map((id) => this.store.get('KY_TINH', id)).filter((p) => p && p.status !== 'HUY');
  },
  // ─────────────────────────── TUYẾN ───────────────────────────
  listRoutes({ q = '', includeInactive = false } = {}) {
    const k = q.trim().toLowerCase();
    const items = this.store.find('TUYEN_VC', (r) => (includeInactive || r.is_active) && (!k || `${r.route_code} ${r.route_name} ${r.from_place || ''} ${r.to_place || ''}`.toLowerCase().includes(k)))
      .sort((a, b) => a.route_code.localeCompare(b.route_code, 'vi', { numeric: true }))
      .map((r) => ({ ...r, catalogDate: r.catalog_date || String(r.updated_at || r.created_at || '').slice(0, 10), usedInPeriods: this._periodsUsingRoute(r.route_code).length, activePrice: this._activePrice(r.route_code, '', null) }));
    return { items, total: items.length };
  },
  _validateRoute(r) {
    const bad = [];
    if (!r.route_code || !/^[A-Z0-9][A-Z0-9._-]{1,19}$/.test(r.route_code)) bad.push('Mã tuyến chỉ gồm chữ HOA, số, dấu . _ - (vd VC.016)');
    if (!r.route_name || !String(r.route_name).trim()) bad.push('Thiếu tên tuyến');
    if (!(r.distance_km > 0)) bad.push(`Cự ly phải > 0 (đang là ${r.distance_km})`);
    if (!(r.trip_distance_km > 0)) bad.push(`Cự ly chuyến phải > 0 (đang là ${r.trip_distance_km})`);
    if (!['TAN', 'M3'].includes(r.uom)) bad.push('ĐVT tính giá phải là TAN hoặc M3');
    if (r.catalog_unit_code && !this.store.get('DON_VI', r.catalog_unit_code)) bad.push(`Đơn vị ${r.catalog_unit_code} không có trong danh mục`);
    if (bad.length) throw new AppError('VALIDATION_FAILED', bad.join('; '), { errors: bad });
  },
  /** Mã tuyến gợi ý kế tiếp: VC. + (số lớn nhất dạng VC.nnn + 1), 3 chữ số. Chỉ gợi ý — sửa được trước khi lưu; trùng mã khi lưu → DUPLICATE (không ghi đè). */
  nextRouteCode() {
    let max = 0; for (const r of this.store.all('TUYEN_VC')) { const m = /^VC\.(\d+)$/.exec(r.route_code || ''); if (m) max = Math.max(max, Number(m[1])); }
    return { routeCode: `VC.${String(max + 1).padStart(3, '0')}` };
  },
  async saveRoute({ record, rowVersion, reason = '', create = false, user }) {
    const inp = toSnake(record);
    for (const k of Object.keys(inp)) if (!ROUTE_FIELDS.includes(k)) delete inp[k];
    for (const k of ['route_code', 'uom']) if (typeof inp[k] === 'string') inp[k] = inp[k].trim().toUpperCase();
    for (const k of ['route_name', 'from_place', 'to_place', 'note']) if (typeof inp[k] === 'string') inp[k] = inp[k].replace(/\s+/g, ' ').trim();
    for (const k of ['distance_km', 'trip_distance_km']) if (k in inp) inp[k] = numOrEmpty(inp[k]);
    if ('catalog_date' in inp) { inp.catalog_date = String(inp.catalog_date || '').trim(); if (inp.catalog_date && !isDate(inp.catalog_date)) throw new AppError('VALIDATION_FAILED', 'Ngày cập nhật phải dạng yyyy-MM-dd'); }
    const old = inp.route_code ? this.store.get('TUYEN_VC', inp.route_code) : null;
    const warnings = [];
    if (create && old) throw new AppError('DUPLICATE', `Mã tuyến ${inp.route_code} đã có (${old.route_name}) — chọn mã khác hoặc mở tuyến đó để sửa`);
    if (!create && !old) throw new AppError('NOT_FOUND', `Không có tuyến ${inp.route_code} — muốn thêm tuyến mới thì chọn "Thêm tuyến"`);

    if (!old) { // ── thêm tuyến mới
      const rec = { uom: 'TAN', from_place: '', to_place: '', catalog_unit_code: this.store.unitCode, note: '', ...inp, is_active: true };
      if (!rec.catalog_date) rec.catalog_date = localToday(); // ngày cập nhật mặc định = ngày hệ thống
      if (rec.trip_distance_km === '' || rec.trip_distance_km === undefined) rec.trip_distance_km = rec.distance_km * 2; // chuyến = đi + về
      this._validateRoute(rec);
      const dup = this.store.find('TUYEN_VC', (r) => r.route_name.toLowerCase() === rec.route_name.toLowerCase() && r.uom === rec.uom && r.is_active);
      if (dup.length) warnings.push({ code: 'W_ROUTE_NAME_DUP', level: 'WARNING', message: `Đã có tuyến cùng tên và ĐVT: ${dup.map((r) => r.route_code).join(', ')}` });
      const created = await this.store.transaction((tx) => {
        const r = tx.insert('TUYEN_VC', rec);
        tx.audit('CREATE', 'TUYEN_VC', r.route_code, null, r, { reason });
        const w = remindTx(tx, this.store, { entity: 'TUYEN_VC', entityId: r.route_code, action: 'CREATE', summary: `Thêm tuyến ${r.route_code} — ${r.route_name} (${r.distance_km} km, chuyến ${r.trip_distance_km} km, ${r.uom})` });
        if (w) warnings.push(w);
        return r;
      }, { user: user.username });
      return { record: created, created: true, affectedPeriods: [], warnings };
    }

    // ── sửa tuyến
    if (rowVersion === undefined) throw new AppError('VALIDATION_FAILED', 'Sửa tuyến phải gửi rowVersion');
    const patch = {};
    for (const k of ROUTE_FIELDS) if (k in inp && k !== 'route_code' && inp[k] !== old[k]) patch[k] = inp[k];
    if (!Object.keys(patch).length) return { record: old, created: false, affectedPeriods: [], warnings };
    const next = { ...old, ...patch };
    this._validateRoute(next);
    const calcChanged = ROUTE_CALC_FIELDS.filter((k) => k in patch);
    const periods = calcChanged.length ? this._periodsUsingRoute(old.route_code) : [];
    const hard = periods.filter((p) => p.status !== 'NHAP');
    if (hard.length) {
      if (!canUnlock(user)) {
        throw businessError('E_ROUTE_IN_CONFIRMED', `Tuyến ${old.route_code} đã dùng ở ${hard.length} kỳ đã xác nhận/khóa (${hard.map((p) => p.period_code).join(', ')}) — `
          + `chỉ ADMIN hoặc người có quyền mở khóa được sửa ${calcChanged.join(', ')}`, { periods: hard.map((p) => p.period_code) });
      }
      if (!reason) throw new AppError('VALIDATION_FAILED', 'Tuyến đã dùng ở kỳ đã xác nhận/khóa — phải nhập lý do');
      warnings.push({ code: 'W_ROUTE_CHANGED_AFTER_CONFIRM', level: 'WARNING',
        message: `${hard.length} kỳ đã xác nhận/khóa giữ nguyên kết quả đã lưu; nếu trả về nháp và tính lại sẽ dùng cự ly mới` });
    }
    const drafts = periods.filter((p) => p.status === 'NHAP').map((p) => p.period_id);
    const out = await this.store.transaction((tx) => {
      // có sửa nội dung → ngày cập nhật = ngày chỉnh sửa gần nhất (điền tay thì giữ ngày đã điền); ngày tự gán không đưa vào bản vá của nhật ký
      const { before, after } = tx.update('TUYEN_VC', old.route_code, patch.catalog_date ? patch : { ...patch, catalog_date: localToday() }, { expectedRowVersion: rowVersion });
      for (const pid of drafts) tx.update('KY_TINH', pid, { needs_recalc: true });
      tx.audit('UPDATE', 'TUYEN_VC', old.route_code, Object.fromEntries(Object.keys(patch).map((k) => [k, before[k]])), patch, { reason });
      const w = remindTx(tx, this.store, { entity: 'TUYEN_VC', entityId: old.route_code, action: 'UPDATE',
        summary: `Sửa tuyến ${old.route_code}: ${Object.keys(patch).map((k) => `${k} ${before[k] === '' ? '(trống)' : before[k]} → ${patch[k] === '' ? '(trống)' : patch[k]}`).join('; ')}` });
      if (w) warnings.push(w);
      return after;
    }, { user: user.username });
    return { record: out, created: false, affectedPeriods: drafts, warnings };
  },
  async setRouteActive({ routeCode, active, rowVersion, reason = '', user }) {
    const r = this.store.get('TUYEN_VC', routeCode);
    if (!r) throw new AppError('NOT_FOUND', `Không có tuyến ${routeCode}`);
    if (!active) {
      const drafts = this._periodsUsingRoute(routeCode).filter((p) => p.status === 'NHAP');
      if (drafts.length) throw businessError('E_IN_USE', `Tuyến ${routeCode} đang dùng ở kỳ nháp ${drafts.map((p) => p.period_code).join(', ')} — xác nhận hoặc hủy kỳ trước`);
    }
    const out = await this.store.transaction((tx) => {
      const { after } = tx.update('TUYEN_VC', routeCode, { is_active: !!active }, { expectedRowVersion: rowVersion });
      tx.audit('SET_ACTIVE', 'TUYEN_VC', routeCode, { is_active: r.is_active }, { is_active: !!active }, { reason });
      const w = remindTx(tx, this.store, { entity: 'TUYEN_VC', entityId: routeCode, action: 'SET_ACTIVE', summary: `${active ? 'Dùng lại' : 'Ngừng dùng'} tuyến ${routeCode} — ${r.route_name}` });
      return { after, w };
    }, { user: user.username });
    return { record: out.after, warnings: out.w ? [out.w] : [] };
  },
};

module.exports = { routeMethods };
