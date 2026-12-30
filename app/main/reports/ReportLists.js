'use strict';
/** Báo cáo danh sách / tổng hợp / nhật ký xe / lịch xe — tách từ ReportService.js cho file gọn hơn; nội dung hàm giữ nguyên (gắn vào ReportService.prototype). */
module.exports = ({ AppError, BKCT_COLUMNS, E, dmy, fmtVn, inRange }) => ({
  fleetTimeline({ periodId = '', date = '', plateNo = '' } = {}) {
    const s = this.store;
    let tickets = [];
    let periodCode = '';
    if (periodId) {
      const p = this._period(periodId);
      periodCode = p.period_code;
      const tIds = new Set(s.find('TRANSPORT_DETAIL', (d) => d.period_id === periodId && d.is_current && d.usage_state !== 'RELEASED').map((d) => d.ticket_id));
      tickets = s.all('PHIEU_CAN').filter((t) => !t.is_deleted && tIds.has(t.ticket_id));
    } else if (date) {
      tickets = s.all('PHIEU_CAN').filter((t) => !t.is_deleted && t.weigh1_date === date);
    } else {
      const allP = s.all('KY_TINH').filter((x) => x.status !== 'HUY').sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      if (allP.length) {
        return this.fleetTimeline({ periodId: allP[0].period_id, plateNo });
      }
      tickets = s.all('PHIEU_CAN').filter((t) => !t.is_deleted);
    }

    if (plateNo) {
      tickets = tickets.filter((t) => t.plate_no === plateNo);
    }

    const toMin = (time) => {
      const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(time);
      return match ? Number(match[1]) * 60 + Number(match[2]) : null;
    };
    const dayMin = (date) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
      const stamp = Date.parse(date);
      return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date ? stamp / 60000 : null;
    };

    const hourlyDistribution = Array.from({ length: 24 }, (_, i) => ({ hour: i, count: 0, kg: 0 }));
    const bottlenecks = [];
    const vehicleTripsMap = new Map();

    for (const t of tickets) {
      const t1 = toMin(t.weigh1_time);
      const t2 = toMin(t.weigh2_time);
      const day1 = dayMin(t.weigh1_date);
      const day2 = t.weigh2_date ? dayMin(t.weigh2_date) : day1;
      const start = t1 == null || day1 == null ? null : day1 + t1;
      const end = t2 == null || day2 == null ? null : day2 + t2;
      const durationMin = start != null && end != null && end >= start ? end - start : null;
      if (start != null) {
        const hour = hourlyDistribution[Math.floor(t1 / 60)];
        hour.count++;
        hour.kg += t.net_kg || 0;
      }

      const tripInfo = {
        ticketId: t.ticket_id,
        ticketNo: t.ticket_no,
        plateNo: t.plate_no,
        date: t.weigh1_date,
        weigh1Time: t.weigh1_time || '',
        weigh2Time: t.weigh2_time || '',
        startMin: start == null ? null : t1,
        endMin: end == null ? null : t2,
        durationMin,
        netKg: t.net_kg || 0,
        netTon: Math.round((t.net_kg || 0) / 10) / 100,
        routeCode: t.route_code || ''
      };

      if (durationMin != null && durationMin > 45) {
        bottlenecks.push({
          ...tripInfo,
          severity: durationMin > 90 ? 'err' : 'warn',
          issue: `Chờ cân ${durationMin} phút (> 45 phút)`
        });
      }

      if (!vehicleTripsMap.has(t.plate_no)) {
        vehicleTripsMap.set(t.plate_no, []);
      }
      vehicleTripsMap.get(t.plate_no).push({ start, end: durationMin == null ? null : end, trip: tripInfo });
    }

    const vehicles = [];
    for (const [pNo, vTrips] of vehicleTripsMap.entries()) {
      vTrips.sort((a, b) => (a.trip.date || '').localeCompare(b.trip.date || '')
        || (a.start ?? Infinity) - (b.start ?? Infinity));
      const durations = [];
      const gaps = [];
      for (let i = 0; i < vTrips.length; i++) {
        const { trip, end } = vTrips[i];
        if (trip.durationMin != null) durations.push(trip.durationMin);
        const next = vTrips[i + 1];
        if (next?.start != null && end != null && next.start >= end) {
          trip.turnaroundNextMin = next.start - end;
          gaps.push(trip.turnaroundNextMin);
        }
      }

      const totalKg = vTrips.reduce((sum, { trip }) => sum + trip.netKg, 0);
      const average = (values) => values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length) : null;
      vehicles.push({
        plateNo: pNo,
        tripCount: vTrips.length,
        totalTon: Math.round(totalKg / 10) / 100,
        avgDurationMin: average(durations),
        avgTurnaroundMin: average(gaps),
        impossibleTurnaroundCount: gaps.filter((gap) => gap < 45).length,
        trips: vTrips.map(({ trip }) => trip)
      });
    }

    vehicles.sort((a, b) => b.tripCount - a.tripCount || b.totalTon - a.totalTon);
    bottlenecks.sort((a, b) => (b.durationMin || 0) - (a.durationMin || 0));
    const hours = hourlyDistribution.map(({ hour, count, kg }) => ({ hour, count, ton: Math.round(kg / 10) / 100 }));
    const peakHours = [...hours].sort((a, b) => b.count - a.count).slice(0, 3).filter((h) => h.count > 0);

    return {
      periodCode,
      date,
      plateNo,
      totalTickets: tickets.length,
      totalPlates: vehicles.length,
      hourlyDistribution: hours,
      peakHours,
      bottlenecks,
      vehicles
    };
  },

  // ───────────── Báo cáo theo khoảng ngày (không theo kỳ) ─────────────
  _rangeText(dateFrom, dateTo) {
    return dateFrom || dateTo ? `( Từ ngày ${dmy(dateFrom) || '…'} đến ngày ${dmy(dateTo) || '…'} )` : '( Toàn bộ dữ liệu )';
  },
  _periodOfTicket() {
    const s = this.store; const m = new Map();
    for (const d of s.find('TRANSPORT_DETAIL', (x) => x.is_current && x.usage_state !== 'RELEASED')) {
      const p = s.get('KY_TINH', d.period_id); if (p && p.status !== 'HUY') m.set(d.ticket_id, p);
    }
    return m;
  },

  /** Danh sách PHIẾU CÂN theo khoảng ngày (ngày cân 1) — tải Excel. */
  ticketList({ dateFrom = '', dateTo = '', routeCode = '', plateNo = '', ownerUnitCode = '', customer = '' } = {}) {
    const s = this.store; const per = this._periodOfTicket(); const k = customer.trim().toUpperCase();
    const rows = s.find('PHIEU_CAN', (t) => !t.is_deleted && inRange(t.weigh1_date, dateFrom, dateTo) && (!routeCode || t.route_code === routeCode)
      && (!plateNo || t.plate_no === plateNo) && (!ownerUnitCode || t.owner_unit_code === ownerUnitCode) && (!k || String(t.customer || '').toUpperCase().includes(k)))
      .sort((a, b) => (a.weigh1_date + a.weigh1_time).localeCompare(b.weigh1_date + b.weigh1_time) || a.ticket_no.localeCompare(b.ticket_no, 'vi', { numeric: true }))
      .map((t, i) => { const p = per.get(t.ticket_id); return { stt: i + 1, ...t, net_ton: t.net_kg / 1000, owner: t.owner_unit_code || '', period_code: p ? p.period_code : '' }; });
    const cols = [...BKCT_COLUMNS.slice(0, 10), { header: 'KL hàng (Tấn)', key: 'net_ton', fmt: 'dec2' }, ...BKCT_COLUMNS.slice(10), { header: 'Chủ xe', key: 'owner', fmt: 'text' }, { header: 'Kỳ tính', key: 'period_code', fmt: 'text' }];
    const kg = rows.reduce((a, t) => a + t.net_kg, 0);
    return { title: 'DANH SÁCH PHIẾU CÂN', subtitle: this._rangeText(dateFrom, dateTo), company: s.get('DON_VI', s.unitCode), columns: cols, rows,
      totalsRow: { ticket_no: `${rows.length} phiếu`, net_kg: kg, net_ton: kg / 1000 }, totals: undefined };
  },

  /** Bảng kê GIAO NHẬN DẦU theo khoảng ngày (ngày nhận) — tải Excel. */
  fuelList({ dateFrom = '', dateTo = '', contractId = '', plateNo = '', giverUnitCode = '' } = {}) {
    const s = this.store; const cfg = E.buildConfig(s.all('CONFIG'));
    const used = new Map(s.find('FUEL_DETAIL', (d) => d.is_current && d.usage_state !== 'RELEASED').map((d) => [d.receipt_id, s.get('KY_TINH', d.period_id)]));
    const rows = s.find('GIAO_NHAN_DAU', (r) => !r.is_deleted && inRange(r.receive_date, dateFrom, dateTo) && (!contractId || r.contract_id === contractId)
      && (!plateNo || r.plate_no === plateNo) && (!giverUnitCode || r.giver_unit_code === giverUnitCode))
      .sort((a, b) => a.receive_date.localeCompare(b.receive_date) || (a.plate_no || '').localeCompare(b.plate_no || '') || a.receipt_id.localeCompare(b.receipt_id))
      .map((r, i) => { const p = used.get(r.receipt_id); const c = s.get('HOP_DONG', r.contract_id);
        return { stt: i + 1, receive_date: r.receive_date, contract: c ? c.contract_code : r.contract_id, route_code: r.route_code, plate_no: r.plate_no || r.fuel_vehicle_code,
          uom: 'Lít', qty_liter: r.qty_liter, fuel_price_excl_vat: r.fuel_price_excl_vat, amount: E.roundProduct(Number(r.qty_liter) || 0, Number(r.fuel_price_excl_vat) || 0, { digits: cfg.roundMoneyDigits, mode: cfg.roundMoneyMode }), purchase_date: r.purchase_date,
          giver: r.giver_unit_code, depot: r.fuel_depot || '', period_code: p && p.status !== 'HUY' ? p.period_code : '', note: [r.qty_liter < 0 ? 'Bù trừ' : '', /W_POSSIBLE_DUPLICATE/.test(r.validation_flags || '') && !r.flags_ack ? 'Nghi trùng' : ''].filter(Boolean).join(' · ') }; });
    const cols = [['STT', 'stt', 'int'], ['Ngày nhận', 'receive_date', 'date'], ['Hợp đồng', 'contract', 'text'], ['Mã tuyến', 'route_code', 'text'], ['Biển số xe', 'plate_no', 'text'],
      ['ĐVT', 'uom', 'text'], ['Số lượng (lít)', 'qty_liter', 'dec2'], ['Đơn giá chưa VAT (đ/lít)', 'fuel_price_excl_vat', 'money'], ['Thành tiền chưa VAT (đ)', 'amount', 'money'],
      ['Ngày mua', 'purchase_date', 'date'], ['Bên giao', 'giver', 'text'], ['Kho nhận dầu', 'depot', 'text'], ['Kỳ tính', 'period_code', 'text'], ['Ghi chú', 'note', 'text']].map(([header, key, fmt]) => ({ header, key, fmt }));
    const q = rows.reduce((a, r) => a + r.qty_liter, 0);
    return { title: 'BẢNG KÊ GIAO NHẬN DẦU DIESEL', subtitle: this._rangeText(dateFrom, dateTo), company: s.get('DON_VI', s.unitCode), columns: cols, rows,
      totalsRow: { contract: `${rows.length} lần nhận`, qty_liter: Math.round(q * 100) / 100, amount: rows.reduce((a, r) => a + r.amount, 0) },
      avgPrice: (() => { const pos = rows.filter((r) => r.qty_liter > 0); return pos.length ? pos.reduce((a, r) => a + r.fuel_price_excl_vat, 0) / pos.length : 0; })() };
  },

  /**
   * TỔNG HỢP KHỐI LƯỢNG VẬN CHUYỂN theo khoảng ngày (phiếu cân), gom theo 1 hoặc 2 chiều:
   * CUSTOMER (khách hàng = bên thuê của hợp đồng) · CONTRACT · TICKET_CUSTOMER (khách hàng ghi trên phiếu) · OWNER (nhóm xe — chủ xe) · TRANSPORT_UNIT (đơn vị VC trên phiếu) · PLATE · ROUTE · ORIGIN · MONTH · DAY.
   */
  volumeSummary({ dateFrom = '', dateTo = '', routeCode = '', groupBy = 'CUSTOMER', groupBy2 = '' } = {}) {
    const s = this.store; const per = this._periodOfTicket();
    const routes = new Map(s.all('TUYEN_VC').map((r) => [r.route_code, r.route_name]));
    // hợp đồng của phiếu: theo kỳ tính đã dùng phiếu; chưa tính kỳ → theo phạm vi xe của hợp đồng tại ngày cân
    const scope = s.all('HOP_DONG_XE'); const contracts = new Map(s.all('HOP_DONG').map((c) => [c.contract_id, c]));
    const contractOf = (t) => { const p = per.get(t.ticket_id); if (p) return contracts.get(p.contract_id);
      const x = scope.find((v) => v.plate_no === t.plate_no && (!v.effective_from || v.effective_from <= t.weigh1_date) && (!v.effective_to || v.effective_to >= t.weigh1_date));
      return x ? contracts.get(x.contract_id) : null; };
    const units = new Map(s.all('DON_VI').map((u) => [u.unit_code, u.short_name || u.unit_name]));
    const DIM = {
      CUSTOMER: ['Khách hàng (bên thuê)', (t) => { const c = contractOf(t); return c ? `${c.customer_unit_code} · ${units.get(c.customer_unit_code) || ''}` : '(chưa thuộc hợp đồng nào)'; }],
      CONTRACT: ['Hợp đồng', (t) => { const c = contractOf(t); return c ? c.contract_code : '(chưa thuộc hợp đồng nào)'; }],
      TICKET_CUSTOMER: ['Khách hàng ghi trên phiếu', (t) => (t.customer || '').trim() || '(không ghi)'],
      OWNER: ['Nhóm xe (chủ xe)', (t) => (t.owner_unit_code ? `${t.owner_unit_code} · ${units.get(t.owner_unit_code) || ''}` : '(chưa có trong danh mục xe)')],
      TRANSPORT_UNIT: ['Đơn vị VC (trên phiếu)', (t) => (t.transport_unit_name || '').trim() || '(không ghi)'],
      PLATE: ['Biển số xe', (t) => t.plate_no],
      ROUTE: ['Tuyến', (t) => `${t.route_code} · ${routes.get(t.route_code) || ''}`],
      ORIGIN: ['Nguồn gốc', (t) => (t.origin || '').trim() || '(không ghi)'],
      MONTH: ['Tháng', (t) => `${t.weigh1_date.slice(5, 7)}/${t.weigh1_date.slice(0, 4)}`],
      DAY: ['Ngày', (t) => dmy(t.weigh1_date)],
    };
    if (!DIM[groupBy]) throw new AppError('VALIDATION_FAILED', `Chiều tổng hợp không hỗ trợ: ${groupBy}`);
    if (groupBy2 && (!DIM[groupBy2] || groupBy2 === groupBy)) throw new AppError('VALIDATION_FAILED', `Chiều thứ 2 không hợp lệ: ${groupBy2}`);
    const tickets = s.find('PHIEU_CAN', (t) => !t.is_deleted && inRange(t.weigh1_date, dateFrom, dateTo) && (!routeCode || t.route_code === routeCode));
    const totalKg = tickets.reduce((a, t) => a + t.net_kg, 0);
    const agg = (list) => ({ trips: list.length, vehicles: new Set(list.map((t) => t.plate_no)).size, kg: list.reduce((a, t) => a + t.net_kg, 0) });
    const group = (list, fn) => { const m = new Map(); for (const t of list) { const k = fn(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t); } return m; };
    const chrono = (d) => d === 'DAY' || d === 'MONTH';
    const sortKeys = (m, d) => [...m.keys()].sort((a, b) => (chrono(d) ? (a.split('/').reverse().join('') < b.split('/').reverse().join('') ? -1 : 1) : agg(m.get(b)).kg - agg(m.get(a)).kg || a.localeCompare(b, 'vi')));
    const line = (g1, g2, x, bold) => ({ g1, g2, trips: x.trips, vehicles: x.vehicles, kg: x.kg, ton: x.kg / 1000, share: totalKg ? (x.kg / totalKg) * 100 : 0, ...(bold ? { _b: true } : {}) });
    const rows = []; const m1 = group(tickets, DIM[groupBy][1]);
    for (const k1 of sortKeys(m1, groupBy)) {
      const l1 = m1.get(k1);
      if (!groupBy2) { rows.push(line(k1, '', agg(l1))); continue; }
      const m2 = group(l1, DIM[groupBy2][1]);
      sortKeys(m2, groupBy2).forEach((k2, j) => rows.push(line(j ? '' : k1, k2, agg(m2.get(k2)))));
      rows.push(line(`Cộng ${k1}`, '', agg(l1), true));
    }
    rows.forEach((r, i) => { r.stt = r._b ? '' : rows.slice(0, i + 1).filter((x) => !x._b).length; });
    const cols = [{ header: 'STT', key: 'stt', fmt: 'int' }, { header: DIM[groupBy][0], key: 'g1', fmt: 'text' }, ...(groupBy2 ? [{ header: DIM[groupBy2][0], key: 'g2', fmt: 'text' }] : []),
      { header: 'Số chuyến', key: 'trips', fmt: 'int' }, { header: 'Số xe', key: 'vehicles', fmt: 'int' }, { header: 'Khối lượng (KG)', key: 'kg', fmt: 'int' },
      { header: 'Khối lượng (Tấn)', key: 'ton', fmt: 'dec2' }, { header: 'Tỷ trọng (%)', key: 'share', fmt: 'dec2' }];
    const all = agg(tickets);
    return { title: 'TỔNG HỢP KHỐI LƯỢNG VẬN CHUYỂN', subtitle: `${this._rangeText(dateFrom, dateTo)} · theo ${DIM[groupBy][0].toLowerCase()}${groupBy2 ? ` và ${DIM[groupBy2][0].toLowerCase()}` : ''}${routeCode ? ` · tuyến ${routeCode}` : ''}`,
      company: s.get('DON_VI', s.unitCode), columns: cols, rows, dimensions: Object.fromEntries(Object.entries(DIM).map(([k, v]) => [k, v[0]])),
      totalsRow: { g1: 'TỔNG CỘNG', trips: all.trips, vehicles: all.vehicles, kg: all.kg, ton: all.kg / 1000, share: totalKg ? 100 : 0 } };
  },

  /**
   * NHẬT TRÌNH VẬN CHUYỂN của 1 xe theo khoảng ngày (tháng / quý / năm): mỗi dòng = 1 ngày × 1 tuyến × 1 chủ hàng.
   * Cự ly = cự ly 1 chiều của tuyến; Số km = cự ly chuyến (đi + về) × số chuyến; Dầu nhận = Σ lít bảng kê dầu của xe trong ngày (dòng bù trừ âm trừ đi);
   * Dầu định mức = số km × định mức (lít/km) của phiên bản giá hiệu lực; Chủ hàng = bên thuê của hợp đồng (theo kỳ đã tính, chưa tính → phạm vi xe hợp đồng).
   */
  vehicleLog({ plateNo, dateFrom, dateTo, label = '' } = {}) {
    const s = this.store;
    if (!plateNo) throw new AppError('VALIDATION_FAILED', 'Chọn xe');
    if (!dateFrom || !dateTo || dateFrom > dateTo) throw new AppError('VALIDATION_FAILED', 'Chọn khoảng ngày (tháng / quý / năm)');
    const xe = s.get('XE', plateNo); if (!xe) throw new AppError('NOT_FOUND', `Không có xe ${plateNo}`);
    const cfg = E.buildConfig(s.all('CONFIG'));
    const per = this._periodOfTicket();
    const routes = new Map(s.all('TUYEN_VC').map((r) => [r.route_code, r]));
    const units = new Map(s.all('DON_VI').map((u) => [u.unit_code, u]));
    const contracts = new Map(s.all('HOP_DONG').map((c) => [c.contract_id, c]));
    const scope = s.all('HOP_DONG_XE').filter((v) => v.plate_no === plateNo);
    const prices = s.all('PRICE_HISTORY');
    const contractOf = (t) => { const p = per.get(t.ticket_id); if (p) return contracts.get(p.contract_id);
      const v = scope.find((x) => (!x.effective_from || x.effective_from <= t.weigh1_date) && (!x.effective_to || x.effective_to >= t.weigh1_date)); return v ? contracts.get(v.contract_id) : null; };
    const ownerName = (c, t) => { if (c) { const u = units.get(c.customer_unit_code); return c.customer_print_name || (u && (u.doc_display_name || u.unit_name)) || c.customer_unit_code; } return (t.customer || '').trim() || '(chưa thuộc hợp đồng)'; };
    const tickets = s.find('PHIEU_CAN', (t) => !t.is_deleted && t.plate_no === plateNo && t.weigh1_date >= dateFrom && t.weigh1_date <= dateTo);
    const fuel = s.find('GIAO_NHAN_DAU', (r) => !r.is_deleted && r.plate_no === plateNo && r.receive_date >= dateFrom && r.receive_date <= dateTo);
    const fuelByDay = new Map(); const depotByDay = new Map();
    for (const r of fuel) {
      fuelByDay.set(r.receive_date, (fuelByDay.get(r.receive_date) || 0) + r.qty_liter);
      const k = (r.fuel_depot || '').trim(); if (k) { if (!depotByDay.has(r.receive_date)) depotByDay.set(r.receive_date, new Set()); depotByDay.get(r.receive_date).add(k); }
    }
    // chốt đồng hồ km (vd đầu năm / cuối năm)
    const { VehicleKmService } = require('../services/VehicleKmService');
    const vk = new VehicleKmService(s);
    const readByDay = new Map(); for (const r of vk.readings(plateNo)) if (r.date >= dateFrom && r.date <= dateTo) readByDay.set(r.date, r);
    const groups = new Map();
    for (const t of tickets) {
      const c = contractOf(t); const owner = ownerName(c, t); const k = `${t.weigh1_date}|${t.route_code}|${owner}`;
      if (!groups.has(k)) groups.set(k, { date: t.weigh1_date, route_code: t.route_code, owner, contractId: c ? c.contract_id : '', trips: 0, kg: 0, tickets: [] });
      const g = groups.get(k); g.trips += 1; g.kg += t.net_kg; g.tickets.push(t.ticket_no);
    }
    for (const d of new Set([...fuelByDay.keys(), ...readByDay.keys()])) if (![...groups.values()].some((g) => g.date === d)) groups.set(`${d}||`, { date: d, route_code: '', owner: '', contractId: '', trips: 0, kg: 0, tickets: [] });
    const list = [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || a.route_code.localeCompare(b.route_code) || a.owner.localeCompare(b.owner));
    const seenDay = new Set(); const rows = []; const monthTot = new Map();
    const tot = { trips: 0, km: 0, ton: 0, fuel: 0, norm: 0 };
    for (const g of list) {
      const r = routes.get(g.route_code);
      const sel = g.route_code ? E.selectPriceVersion(prices, g.route_code, g.contractId, g.date, g.date, cfg, (contracts.get(g.contractId) || {}).price_code || '') : {};
      const norm = sel.price ? Number(sel.price.fuel_norm_l_per_km) || 0 : 0;
      const km = r ? (Number(r.trip_distance_km) || 0) * g.trips : 0;
      // dầu nhận, kho, km khai báo: ghi 1 lần mỗi ngày (dòng đầu của ngày)
      const first = !seenDay.has(g.date); seenDay.add(g.date);
      const f = first && fuelByDay.has(g.date) ? Math.round(fuelByDay.get(g.date) * 100) / 100 : null;
      const rd = first && readByDay.has(g.date) ? readByDay.get(g.date) : null;
      const only = !g.route_code ? (f !== null ? '(chỉ nhận dầu)' : '(chốt đồng hồ km)') : '';
      const row = { date: g.date, route: g.route_code ? `${g.route_code} · ${r ? r.route_name : ''}` : only, distance_km: r ? Number(r.distance_km) || 0 : null,
        trips: g.trips || null, km: km || null, odo: rd ? `${fmtVn(rd.odometer, 0)} (${rd.readAtText})` : '',
        ton: g.kg ? Math.round(g.kg / 10) / 100 : null, fuel: f, depot: first && depotByDay.has(g.date) ? [...depotByDay.get(g.date)].join('; ') : '',
        norm: norm && km ? Math.round(km * norm * 100) / 100 : null, owner: g.owner, ticket_nos: g.tickets.join(', ') };
      rows.push(row);
      const m = g.date.slice(0, 7); if (!monthTot.has(m)) monthTot.set(m, { trips: 0, km: 0, ton: 0, fuel: 0, norm: 0 });
      for (const T of [tot, monthTot.get(m)]) { T.trips += g.trips; T.km += km; T.ton += g.kg / 1000; T.fuel += f || 0; T.norm += row.norm || 0; }
    }
    const r2 = (x) => Math.round(x * 100) / 100;
    // nhiều tháng → dòng cộng từng tháng
    let out = rows;
    if (monthTot.size > 1) {
      out = [];
      for (const [m, T] of monthTot) {
        out.push(...rows.filter((x) => x.date.startsWith(m)));
        out.push({ _b: true, date: '', route: `Cộng tháng ${m.slice(5)}/${m.slice(0, 4)}`, trips: T.trips, km: T.km, ton: r2(T.ton), fuel: r2(T.fuel), norm: r2(T.norm), owner: '', ticket_nos: '' });
      }
    }
    let n = 0; for (const x of out) if (!x._b) x.stt = ++n;
    // đối chiếu km đồng hồ (giữa các lần chốt) với km theo tuyến — tính trên mọi chuyến / dầu của xe, kể cả ngoài kỳ đang xem
    const allT = s.find('PHIEU_CAN', (t) => !t.is_deleted && t.plate_no === plateNo);
    const allF = s.find('GIAO_NHAN_DAU', (r) => !r.is_deleted && r.plate_no === plateNo);
    const inR = (d, a, b) => d >= a && d <= b;
    const odoCheck = vk.segments(plateNo, { dateFrom, dateTo,
      routeKmOf: (a, b) => allT.filter((t) => inR(t.weigh1_date, a, b)).reduce((x, t) => x + (Number((routes.get(t.route_code) || {}).trip_distance_km) || 0), 0),
      tripsOf: (a, b) => allT.filter((t) => inR(t.weigh1_date, a, b)).length,
      fuelOf: (a, b) => allF.filter((r) => inR(r.receive_date, a, b)).reduce((x, r) => x + r.qty_liter, 0) });
    const C2 = (header, key, fmt) => ({ header, key, fmt });
    const odoTable = { title: 'ĐỐI CHIẾU KM ĐỒNG HỒ VỚI KM THEO TUYẾN', columns: [C2('Từ lần chốt', 'fromText', 'text'), C2('Đến lần chốt', 'toText', 'text'), C2('Đồng hồ đầu', 'odoStart', 'int'), C2('Đồng hồ cuối', 'odoEnd', 'int'),
      C2('Km đồng hồ', 'odoKm', 'dec1'), C2('Số chuyến', 'trips', 'int'), C2('Km theo tuyến', 'routeKm', 'int'), C2('Chênh lệch (km)', 'diffKm', 'dec1'), C2('Chênh lệch (%)', 'diffPct', 'dec1'),
      C2('Dầu nhận (lít)', 'fuel', 'dec2'), C2('Lít / 100 km đồng hồ', 'per100', 'dec2'), C2('Ghi chú', 'warn', 'text')],
      rows: odoCheck.segments, totalsRow: odoCheck.total && odoCheck.segments.length > 1 ? { fromText: 'CỘNG', ...odoCheck.total, fromTextOverride: true } : null };
    if (odoTable.totalsRow) { odoTable.totalsRow.fromText = 'CỘNG'; odoTable.totalsRow.toText = `${odoCheck.total.fromText} → ${odoCheck.total.toText}`; }
    const owner = units.get(xe.owner_unit_code);
    const columns = [['STT', 'stt', 'int'], ['Ngày', 'date', 'date'], ['Tuyến', 'route', 'text'], ['Cự ly 1 chiều (km)', 'distance_km', 'int'], ['Số chuyến', 'trips', 'int'],
      ['Số km theo tuyến (đi + về)', 'km', 'int'], ['Chốt đồng hồ km', 'odo', 'text'], ['KL hàng (tấn)', 'ton', 'dec2'], ['Dầu nhận (lít)', 'fuel', 'dec2'], ['Kho nhận dầu', 'depot', 'text'],
      ['Dầu định mức (lít)', 'norm', 'dec2'], ['Chủ hàng', 'owner', 'text'], ['Số phiếu cân', 'ticket_nos', 'text']]
      .map(([header, key, fmt]) => ({ header, key, fmt }));
    return { title: `NHẬT TRÌNH VẬN CHUYỂN XE ${plateNo}`, subtitle: `( ${label ? `${label} · ` : ''}từ ngày ${dmy(dateFrom)} đến ngày ${dmy(dateTo)} · chủ xe: ${owner ? owner.unit_name : xe.owner_unit_code} )`,
      company: s.get('DON_VI', s.unitCode), plateNo, columns, rows: out,
      totalsRow: { route: 'TỔNG CỘNG', trips: tot.trips, km: tot.km, ton: r2(tot.ton), fuel: r2(tot.fuel), norm: r2(tot.norm) },
      odo: odoCheck, extraTables: odoCheck.segments.length ? [odoTable] : [],
      summary: { trips: tot.trips, km: tot.km, ton: r2(tot.ton), fuel: r2(tot.fuel), norm: r2(tot.norm),
        per100: tot.km ? r2(tot.fuel / tot.km * 100) : null, readings: odoCheck.readings.length,
        odoKm: odoCheck.total ? odoCheck.total.odoKm : null, odoRouteKm: odoCheck.total ? odoCheck.total.routeKm : null, odoDiffKm: odoCheck.total ? odoCheck.total.diffKm : null,
        odoDiffPct: odoCheck.total ? odoCheck.total.diffPct : null, per100Odo: odoCheck.total ? odoCheck.total.per100 : null, odoFrom: odoCheck.total ? odoCheck.total.fromText : '', odoTo: odoCheck.total ? odoCheck.total.toText : '',
        days: new Set(tickets.map((t) => t.weigh1_date)).size, fuelLines: fuel.length } };
  },

  /** Trang HTML A4 của báo cáo (xem trước / in / PDF). */
});
