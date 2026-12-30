'use strict';
/**
 * ReportService — dữ liệu báo cáo lấy từ KẾT QUẢ KỲ ĐÃ LƯU (không tính lại) + xuất file.
 *   bkvc(periodId)    Bảng xác nhận khối lượng vận chuyển dăm (mẫu sheet BKVC)
 *   bkct(periodId)    Bảng kê chi tiết phiếu cân (15 cột, yêu cầu §20)
 *   pricing(periodId) Bảng tính đơn giá vận chuyển (17 cột như QR_DGVC (2))
 *   export({report, format: XLSX|CSV|PDF|HTML, params, targetPath})
 */
const fs = require('node:fs');
const { bkvcFileQtyHeader, qtySplit } = require('./labels');
const { roundDigits } = require('../engine/rounding');
const path = require('node:path');
const E = require('../engine');
const { AppError } = require('../../shared/errors');
const xlsx = require('./xlsxExport');
const { toCsv } = require('./csvExport');
const html = require('./htmlTemplates');

const dmy = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
const fmtVn = (x, d = 0) => { if (x === '' || x === null || x === undefined) return ''; const neg = x < 0; const [i, f] = Math.abs(Number(x)).toFixed(d).split('.');
  return (neg ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? `,${f}` : ''); };
/** Địa chỉ in trên bảng tính đơn giá: bỏ ", Việt Nam" ở cuối. */
const noCountry = (a) => String(a || '').replace(/[\s,.;–-]*(Việt Nam|Viet Nam|VN)\.?\s*$/i, '').trim();
/** Số lít bằng chữ: "Năm nghìn ba trăm ba mươi bốn phẩy sáu mươi chín lít". */
function litersInWords(q) {
  if (q < 0) return `Âm ${litersInWords(-q).replace(/^./, (c) => c.toLowerCase())}`;
  const [ip, fp] = (Math.round(q * 100) / 100).toFixed(2).split('.');
  const w = E.numberToVietnameseWords(Number(ip), { thousand: 'nghìn', suffix: '' }).replace(/[\s,./]+$/, '').replace(/ y$/, '').trim();
  const f = Number(fp) ? ` phẩy ${E.numberToVietnameseWords(Number(fp.replace(/0$/, '')), { suffix: '' }).replace(/[\s,./]+$/, '').replace(/ y$/, '').trim().toLowerCase()}` : '';
  return `${w}${f} lít`;
}
const inRange = (d, from, to) => (!from || d >= from) && (!to || d <= to);
const { vnToday: today } = require('../util/vnDate'); // "hôm nay" theo giờ Việt Nam

const PRICING_COLUMNS = [
  ['STT', 'stt', 'int'], ['Mã tuyến', 'route_code', 'text'], ['Tuyến', 'route_name', 'text'], ['Cự ly tuyến', 'trip_distance_km', 'int'],
  ['Ngày bắt đầu', 'start_date', 'date'], ['Ngày kết thúc', 'end_date', 'date'], ['Đơn giá theo hợp đồng (chưa bao gồm nhiên liệu)', 'contract_price', 'money'],
  ['Số chuyến', 'trip_count', 'int'], ['Tổng KL (Tấn)', 'total_ton', 'dec2'], ['Dầu Diezel thực nhận', 'actual_fuel_liter', 'dec2'],
  ['Định mức dầu Diezel', 'fuel_norm_l_per_km', 'dec1'], ['Nhiên liệu dầu Diezel tiêu hao theo định mức (lít)', 'standard_fuel_liter', 'dec2'],
  ['CL Tiêu hao Diezel', 'fuel_diff_liter', 'dec2'], ['Đơn giá dầu', 'fuel_price', 'dec2'], ['Ngày nhập dầu', 'fuel_import_date', 'date'],
  ['Đơn giá CL Diezel', 'fuel_adjust_price', 'dec2'], ['Đơn giá vận chuyển', 'transport_price', 'money'],
].map(([header, key, fmt]) => ({ header, key, fmt }));

const BKCT_COLUMNS = [
  ['STT', 'stt', 'int'], ['Số phiếu', 'ticket_no', 'text'], ['Ngày cân 1', 'weigh1_date', 'date'], ['Giờ cân 1', 'weigh1_time', 'text'],
  ['Ngày cân 2', 'weigh2_date', 'date'], ['Giờ cân 2', 'weigh2_time', 'text'], ['Biển số', 'plate_no', 'text'], ['Cân lần 1', 'weight1_kg', 'int'],
  ['Cân lần 2', 'weight2_kg', 'int'], ['KL hàng (KG)', 'net_kg', 'int'], ['Nguồn gốc', 'origin', 'text'],
  ['LDĐ', 'ldd', 'text'], ['Kiểu cân', 'weigh_type', 'text'], ['Mã tuyến', 'route_code', 'text'], ['Đơn vị VC', 'transport_unit_name', 'text'],
].map(([header, key, fmt]) => ({ header, key, fmt }));

class ReportService {
  constructor(store, { pdfRenderer } = {}) { this.store = store; this.pdfRenderer = pdfRenderer; }

  _period(periodId) {
    const p = this.store.get('KY_TINH', periodId);
    if (!p) throw new AppError('NOT_FOUND', `Không có kỳ ${periodId}`);
    if (!p.calc_version) throw new AppError('NOT_FOUND', `Kỳ ${p.period_code} chưa được tính`);
    return p;
  }

  /** Phần đầu / chân dùng chung cho mọi báo cáo của kỳ: 2 bên, người ký, nơi / ngày lập, dòng "Vận chuyển từ ngày … đến ngày …". */
  _meta(p) {
    const s = this.store; const contract = s.get('HOP_DONG', p.contract_id);
    const cfg = E.buildConfig(s.all('CONFIG'));
    const signers = E.resolveSigners(contract, s.all('DON_VI'), cfg);
    const rd = p.report_date || today();
    return { contract, cfg, signers,
      periodText: `( Vận chuyển từ ngày ${dmy(p.date_from)} đến ngày ${dmy(p.date_to)} )`,
      placeDate: `${contract.sign_place || ''}, ngày ${rd.slice(8, 10)} tháng ${rd.slice(5, 7)} năm ${rd.slice(0, 4)}` };
  }

  bkvc({ periodId }) {
    const p = this._period(periodId); const s = this.store;
    const { contract, cfg, signers, periodText, placeDate } = this._meta(p);
    const lines = s.find('BKVC_LINE', (l) => l.period_id === periodId && l.is_current).sort((a, b) => a.seq - b.seq);
    const totals = lines.reduce((t, l) => ({ trips: t.trips + l.trip_count, kg: t.kg + l.kg, amount: t.amount + l.amount, vat: t.vat + l.vat, total: t.total + l.amount_incl_vat }),
      { trips: 0, kg: 0, amount: 0, vat: 0, total: 0 });
    // kỳ MỚI (bản chụp có total_m3) có dòng m³: tổng = Σ số lượng tính cước từng dòng (khớp cột Khối lượng); kỳ cũ giữ đúng như trước (kg / 1000)
    const m3Snap = s.find('TRANSPORT_CALCULATION', (c) => c.period_id === periodId && c.is_current).some((c) => c.total_m3 !== '' && c.total_m3 !== undefined && c.total_m3 !== null);
    totals.ton = m3Snap && lines.some((l) => l.uom === 'M3') ? lines.reduce((a, l) => a + l.ton, 0) : totals.kg / 1000;
    const split = qtySplit(lines);
    if (m3Snap && split.mixed) Object.assign(totals, { ton: null, mixed: true, tonPart: split.tonPart, m3Part: split.m3Part, qtyText: split.text }); // 1.14.2: không cộng tấn với m³
    const uomLabel = !m3Snap ? 'tấn' : lines.length && lines.every((l) => l.uom === 'M3') ? 'm³' : lines.some((l) => l.uom === 'M3') ? 'tấn / m³' : 'tấn';
    const vatPct = lines.length ? Math.round(lines[0].vat_rate * 1000) / 10 : cfg.vatRate * 100;
    return {
      header: {
        title: contract.report_title || 'BẢNG XÁC NHẬN KHỐI LƯỢNG VẬN CHUYỂN DĂM',
        carrier: signers.carrier, customer: signers.customer,
        contractNo: contract.contract_no || '', periodCode: p.period_code, status: p.status, origin: p.origin, reportDate: p.report_date || '',
        canInvoice: p.origin === 'LOCAL' && contract.carrier_unit_code === s.unitCode,
        periodText, placeDate,
        serviceDesc: contract.service_desc || '', vatPct,
      },
      lines, totals, uomLabel, invoiceLines: this.invoice({ periodId }).rows,
      amountInWords: lines.length ? E.numberToVietnameseWords(totals.total, { thousand: cfg.amountWordsThousand, suffix: cfg.amountWordsSuffix }) : '',
      signers,
    };
  }

  /**
   * Diễn giải cước để VIẾT HÓA ĐƠN: 1 dòng / xe của BKVC (cùng số tấn, đơn giá, thành tiền, VAT đã làm tròn).
   * Mẫu câu: HOP_DONG.service_desc (sửa được theo từng hợp đồng) → CONFIG INVOICE_DESC_TEMPLATE.
   * Chỗ trống: {BKS} biển số (92H-00057) · {BKS_LIEN} biển số viết liền (92H00057, như hóa đơn MISA) · {TUYEN} tên tuyến · {MA_TUYEN} · {DIEM_DI} {DIEM_DEN} (danh mục tuyến) · {TU_NGAY} {DEN_NGAY} (dd/MM/yyyy).
   */
  invoice({ periodId }) {
    const p = this._period(periodId); const s = this.store;
    const { contract, cfg, signers, periodText, placeDate } = this._meta(p);
    const template = (contract.service_desc || '').trim() || cfg.invoiceDescTemplate;
    const lines = s.find('BKVC_LINE', (l) => l.period_id === periodId && l.is_current).sort((a, b) => a.seq - b.seq);
    const rows = lines.map((l) => ({ seq: l.seq, plate_no: l.plate_no, route_code: l.route_code,
      description: fillTemplate(template, { BKS: l.plate_no, BKS_LIEN: l.plate_no.replace(/[-.\s]/g, ''), MA_TUYEN: l.route_code, TU_NGAY: dmy(p.date_from), DEN_NGAY: dmy(p.date_to), ...routePlaces(s.get('TUYEN_VC', l.route_code), l.route_code) }),
      uom: l.uom === 'M3' ? 'm³' : 'Tấn', qty: l.ton, unit_price: l.unit_price, amount: l.amount, vat_rate_pct: Math.round(l.vat_rate * 1000) / 10, vat: l.vat, total: l.amount_incl_vat }));
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    return { title: 'DIỄN GIẢI CƯỚC VẬN CHUYỂN ĐỂ VIẾT HÓA ĐƠN', subtitle: periodText, contractCode: contract.contract_code, status: p.status, template,
      templateSource: (contract.service_desc || '').trim() ? 'HOP_DONG' : 'CONFIG', buyer: signers.customer, seller: signers.carrier, placeDate,
      company: s.get('DON_VI', contract.carrier_unit_code), columns: INVOICE_COLUMNS, rows,
      totalsRow: { description: 'TỔNG CỘNG', qty: invoiceQty(lines), amount: sum('amount'), vat: sum('vat'), total: sum('total') } };
  }

  /**
   * File nhập hóa đơn cho phần mềm hóa đơn điện tử MISA meInvoice — mẫu "Hóa đơn GTGT 1 thuế suất (mẫu ngoại tệ)" (resources/templates).
   * 1 kỳ = 1 hóa đơn; mỗi xe 1 dòng hàng (diễn giải, Tấn, số lượng, đơn giá, thành tiền). Chỉ bên vận chuyển (bên bán) xuất.
   * Tiền thuế GTGT ghi ở dòng đầu của hóa đơn = làm tròn(tổng tiền hàng × thuế suất) — đúng cách MISA tính;
   * nếu khác tổng VAT của BKVC (VAT_ROUND_BASIS = LINE) → cảnh báo W_INVOICE_VAT_DIFF.
   */
  misa({ periodId, periodIds, invoiceDate = '' }) {
    const ids = periodIds && periodIds.length ? periodIds : [periodId];
    const invoices = []; const warnings = [];
    ids.forEach((id, i) => {
      const p = this._period(id); const s = this.store;
      const c = s.get('HOP_DONG', p.contract_id);
      if (p.origin !== 'LOCAL' || c.carrier_unit_code !== s.unitCode) throw new AppError('FORBIDDEN', `Kỳ ${p.period_code}: chỉ bên vận chuyển (${c.carrier_unit_code}) lập hóa đơn`);
      if (p.status === 'NHAP') warnings.push({ code: 'W_INVOICE_DRAFT_PERIOD', level: 'WARNING', message: `Kỳ ${p.period_code} còn nháp — nên xác nhận kỳ trước khi lập hóa đơn` });
      const inv = this.invoice({ periodId: id }); const bk = this.bkvc({ periodId: id }); const cfg = E.buildConfig(s.all('CONFIG'));
      const buyer = s.get('DON_VI', c.customer_unit_code);
      const amount = inv.rows.reduce((a, r) => a + r.amount, 0);
      const vatPct = inv.rows.length ? inv.rows[0].vat_rate_pct : cfg.vatRate * 100;
      const vat = E.calculateInvoiceVat(amount, vatPct / 100, cfg);
      if (vat !== bk.totals.vat) warnings.push({ code: 'W_INVOICE_VAT_DIFF', level: 'WARNING', message: `Kỳ ${p.period_code}: VAT hóa đơn ${vat} (tính trên tổng tiền hàng như MISA) ≠ VAT bảng xác nhận ${bk.totals.vat} (cộng từng dòng) — lệch ${vat - bk.totals.vat} đ` });
      const d = invoiceDate || p.report_date || today();
      invoices.push({ no: String(i + 1), periodCode: p.period_code, date: `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`,
        buyer: { name: buyer.unit_name.toUpperCase(), address: buyer.address || '', taxCode: buyer.tax_code || '', email: buyer.email || '' },
        payment: cfg.invoicePaymentMethod || 'Chuyển khoản', currency: 'VND', rate: 1, vatPct, vat,
        lines: inv.rows.map((r) => ({ description: r.description, uom: r.uom, qty: r.qty, unitPrice: r.unit_price, amount: r.amount })),
        totals: { amount, vat, total: amount + vat }, bkvc: { vat: bk.totals.vat, total: bk.totals.total } });
    });
    return { title: 'FILE NHẬP HÓA ĐƠN MISA', invoices, warnings };
  }

  bkct({ periodId, plateNo = '', q = '' }) {
    const p = this._period(periodId); const s = this.store;
    let rows = s.find('TRANSPORT_DETAIL', (d) => d.period_id === periodId && d.is_current).map((d) => s.get('PHIEU_CAN', d.ticket_id));
    if (plateNo) rows = rows.filter((t) => t.plate_no === plateNo);
    if (q) rows = rows.filter((t) => t.ticket_no.includes(q) || t.plate_no.includes(q.toUpperCase()));
    rows.sort((a, b) => (a.weigh1_date + a.weigh1_time).localeCompare(b.weigh1_date + b.weigh1_time) || a.ticket_no.localeCompare(b.ticket_no, 'vi', { numeric: true }));
    rows = rows.map((t, i) => ({ stt: i + 1, ...t }));
    const { contract, signers, periodText, placeDate } = this._meta(p);
    return { title: 'BẢNG KÊ CHI TIẾT KHỐI LƯỢNG VẬN CHUYỂN DĂM', subtitle: periodText, contractCode: contract.contract_code, status: p.status,
      company: s.get('DON_VI', contract.carrier_unit_code), columns: BKCT_COLUMNS, rows, signers, placeDate,
      totals: { trips: rows.length, kg: rows.reduce((a, t) => a + t.net_kg, 0) } };
  }

  pricing({ periodId }) {
    const p = this._period(periodId); const s = this.store;
    const rows = s.find('TRANSPORT_CALCULATION', (c) => c.period_id === periodId && c.is_current).sort((a, b) => a.route_code.localeCompare(b.route_code)).map((c, i) => ({ stt: i + 1, ...c }));
    const { contract, signers, placeDate } = this._meta(p);
    return { title: 'BẢNG TÍNH ĐƠN GIÁ VẬN CHUYỂN', subtitle: `Hợp đồng ${contract.contract_code} · kỳ ${dmy(p.date_from)} – ${dmy(p.date_to)}`,
      contractCode: contract.contract_code, status: p.status,
      company: s.get('DON_VI', contract.carrier_unit_code), columns: PRICING_COLUMNS, rows, signers, placeDate };
  }

  /**
   * BẢNG TÍNH ĐƠN GIÁ VẬN CHUYỂN (mẫu in chuyên nghiệp, A4 dọc): mỗi tuyến 20 chỉ tiêu đánh số (1)…(20), có công thức theo số thứ tự,
   * thay số và kết quả — lấy đúng số đã lưu của lần tính hiện hành (TRANSPORT_CALCULATION), không tính lại.
   */
  pricingSheet({ periodId }) {
    const p = this._period(periodId); const s = this.store;
    const { contract, cfg, signers, periodText, placeDate } = this._meta(p);
    const n = (x, d = 0) => fmtVn(x, d);
    const roundText = (digits) => ({ '-3': 'làm tròn đến hàng nghìn', '-2': 'làm tròn đến hàng trăm', '-1': 'làm tròn đến hàng chục', 0: 'làm tròn đến đồng' }[String(digits)] || `làm tròn ${digits} chữ số`);
    const calcs = s.find('TRANSPORT_CALCULATION', (c) => c.period_id === periodId && c.is_current).sort((a, b) => a.route_code.localeCompare(b.route_code));
    const bk = this.bkvc({ periodId });
    const routes = calcs.map((c) => {
      const route = s.get('TUYEN_VC', c.route_code) || {}; const price = s.get('PRICE_HISTORY', c.price_id) || {};
      const m3 = c.uom === 'M3'; const load = m3 ? c.avg_volume_m3 : c.avg_load_ton; const lu = m3 ? 'm³' : 'tấn';
      // kỳ tính theo m³ (bản chụp có total_m3): nhãn đơn vị tổng / đơn giá của kỳ là m³; kỳ cũ (không total_m3) in như trước
      const m3p = c.total_m3 !== '' && c.total_m3 !== undefined && c.total_m3 !== null; const pu = m3p ? 'm³' : 'tấn';
      const qtyRow = (no, expr) => (m3p ? row(no, 'Tổng thể tích vận chuyển', 'Σ m³ từng chuyến', `${n(c.trip_count)} chuyến (thể tích thùng xe; xe chưa khai: thể tích TB)`, n(c.total_m3, 2), 'm³')
        : row(no, 'Tổng khối lượng vận chuyển', 'Σ KL hàng (kg) / 1.000', expr, n(c.total_ton, 2), 'tấn'));
      const row = (no, label, how, expr, value, unit, o = {}) => ({ no, label, how, expr, value, unit, ...o });
      if (c.price_method === 'CO_DINH') {
        // ĐƠN GIÁ CỐ ĐỊNH: không có phần dầu — 4 chỉ tiêu
        const fixedSections = [
          { title: 'A. ĐƠN GIÁ THEO HỢP ĐỒNG — ĐƠN GIÁ CỐ ĐỊNH (không điều chỉnh theo giá dầu)', rows: [
            row(1, 'Đơn giá vận chuyển cố định (chưa VAT)', 'Bảng giá', `${c.price_id}${price.effective_from ? ` · từ ${dmy(price.effective_from)}` : ''}`, n(c.contract_price), `đ/${pu}`, { strong: true }),
          ] },
          { title: 'B. KHỐI LƯỢNG THỰC HIỆN TRONG KỲ', rows: [
            row(2, 'Số chuyến vận chuyển', 'Phiếu cân trong kỳ', `${dmy(c.start_date)} – ${dmy(c.end_date)}`, n(c.trip_count), 'chuyến'),
            qtyRow(3, `${n(c.total_kg)} kg`),
          ] },
          { title: 'C. ĐƠN GIÁ VẬN CHUYỂN CỦA KỲ', rows: [
            row(4, 'ĐƠN GIÁ VẬN CHUYỂN (chưa VAT)', '= (1)', 'tuyến giá cố định — không nhận dầu, không tính chênh lệch dầu', n(c.transport_price), `đ/${pu}`, { strong: true, final: true }),
          ] },
        ];
        return { routeCode: c.route_code, routeName: c.route_name, fromPlace: route.from_place || '', toPlace: route.to_place || '', priceId: c.price_id,
          priceFrom: price.effective_from || '', uom: c.uom, priceMethod: 'CO_DINH', sections: fixedSections, transportPrice: c.transport_price, unitLabel: `đ/${pu}`,
          words: E.numberToVietnameseWords(c.transport_price, { thousand: cfg.amountWordsThousand, suffix: `đồng/${pu}` }) };
      }
      const sections = [
        { title: 'A. ĐƠN GIÁ THEO HỢP ĐỒNG (chưa bao gồm nhiên liệu)', rows: [
          row(1, 'Đơn giá cước vận chuyển (đã gồm dầu định mức, chưa VAT)', 'Bảng giá', '', n(c.new_price), `đ/${lu}`),
          row(2, m3 ? 'Thể tích trung bình / chuyến' : 'Khối lượng trung bình / chuyến', 'Bảng giá', '', n(load, m3 ? 2 : 0), lu),
          row(3, 'Đơn giá 1 chuyến', '(1) × (2)', `${n(c.new_price)} × ${n(load, m3 ? 2 : 0)}`, n(c.trip_price), 'đ/chuyến'),
          row(4, 'Cự ly chuyến (đi và về)', 'Danh mục tuyến', '', n(c.trip_distance_km), 'km'),
          row(5, 'Định mức tiêu hao dầu diesel', 'Bảng giá', `${n(c.fuel_norm_l_per_km * 100)} lít/100 km`, n(c.fuel_norm_l_per_km, 1), 'lít/km'),
          row(6, 'Dầu tiêu hao theo định mức / chuyến', '(4) × (5)', `${n(c.trip_distance_km)} × ${n(c.fuel_norm_l_per_km, 1)}`, n(c.fuel_per_trip, 2), 'lít'),
          row(7, 'Đơn giá dầu cơ sở (chưa VAT)', 'Bảng giá', '', n(c.fuel_price_catalog), 'đ/lít'),
          row(8, 'Tiền dầu / chuyến', '(6) × (7)', `${n(c.fuel_per_trip, 2)} × ${n(c.fuel_price_catalog)}`, n(c.fuel_cost_per_trip), 'đ'),
          row(9, 'Tỷ lệ tiền dầu trong cước', '(8) / (3)', `${n(c.fuel_cost_per_trip)} / ${n(c.trip_price)}`, n(c.fuel_cost_ratio * 100, 2), '%'),
          row(10, 'Đơn giá vận chuyển chưa gồm dầu', '[(3) − (8)] / (2)', `(${n(c.trip_price)} − ${n(c.fuel_cost_per_trip)}) / ${n(load, m3 ? 2 : 0)}`, n(c.price_no_diesel, 2), `đ/${lu}`),
          row(11, 'ĐƠN GIÁ HỢP ĐỒNG (chưa gồm nhiên liệu)', `(10) ${roundText(cfg.roundContractDigits)}`, '', n(c.contract_price), `đ/${lu}`, { strong: true }),
        ] },
        { title: 'B. KHỐI LƯỢNG VÀ NHIÊN LIỆU THỰC HIỆN TRONG KỲ', rows: [
          row(12, 'Số chuyến vận chuyển', 'Phiếu cân trong kỳ', `${dmy(c.start_date)} – ${dmy(c.end_date)}`, n(c.trip_count), 'chuyến'),
          qtyRow(13, `${n(c.total_kg)} kg`),
          row(14, 'Dầu tiêu hao theo định mức', '(4) × (12) × (5)', `${n(c.trip_distance_km)} × ${n(c.trip_count)} × ${n(c.fuel_norm_l_per_km, 1)}`, n(c.standard_fuel_liter, 2), 'lít'),
          row(15, 'Dầu diesel thực nhận', 'Biên bản giao nhận dầu', c.fuel_line_count ? `${c.fuel_line_count} lần nhận, ${dmy(c.fuel_start_date)} – ${dmy(c.fuel_end_date)}` : 'không nhận dầu', n(c.actual_fuel_liter, 2), 'lít'),
          row(16, 'Chênh lệch dầu (định mức − thực nhận)', '(14) − (15)', `${n(c.standard_fuel_liter, 2)} − ${n(c.actual_fuel_liter, 2)}`, n(c.fuel_diff_liter, 2), 'lít'),
          row(17, 'Đơn giá dầu thực tế bình quân (chưa VAT)', !c.fuel_line_count ? 'Nhập khi tính kỳ' : cfg.fuelPriceMethod === 'WEIGHTED' ? 'Bình quân gia quyền theo lít' : 'Trung bình cộng các lần nhận', !c.fuel_line_count ? 'kỳ không nhận dầu' : '', n(c.fuel_price, 2), 'đ/lít'),
          row(18, 'Đơn giá chênh lệch dầu diesel', '(16) × (17) / (13)', `${n(c.fuel_diff_liter, 2)} × ${n(c.fuel_price, 2)} / ${n(m3p ? c.total_m3 : c.total_ton, 2)}`, n(c.fuel_adjust_price, 2), `đ/${pu}`),
        ] },
        { title: 'C. ĐƠN GIÁ VẬN CHUYỂN CỦA KỲ', rows: [
          row(19, 'Đơn giá vận chuyển trước làm tròn', '(11) + (18)', `${n(c.contract_price)} + ${n(c.fuel_adjust_price, 2)}`, n(c.transport_price_raw, 2), `đ/${pu}`),
          row(20, 'ĐƠN GIÁ VẬN CHUYỂN (chưa VAT)', c.transport_price_raw < 0 ? '(19) < 0 → 0' : `(19) ${roundText(cfg.roundFinalDigits)}`, '', n(c.transport_price), `đ/${pu}`, { strong: true, final: true }),
        ] },
      ];
      return { routeCode: c.route_code, routeName: c.route_name, fromPlace: route.from_place || '', toPlace: route.to_place || '', priceId: c.price_id,
        priceFrom: price.effective_from || '', uom: c.uom, sections, transportPrice: c.transport_price, unitLabel: `đ/${pu}`,
        words: E.numberToVietnameseWords(c.transport_price, { thousand: cfg.amountWordsThousand, suffix: `đồng/${pu}` }) };
    });
    const ex = s.find('KY_TINH', (x) => x.period_id === periodId)[0];
    let excluded = [];
    try { const run = ex.current_run_id && s.get('CALC_RUN', ex.current_run_id); const sum = JSON.parse((run && run.summary_json) || '{}');
      excluded = (sum.excludeReceiptIds || []).map((id) => s.get('GIAO_NHAN_DAU', id)).filter(Boolean); } catch { excluded = []; }
    return { title: 'BẢNG TÍNH ĐƠN GIÁ VẬN CHUYỂN DĂM GỖ', periodText, periodCode: p.period_code, status: p.status, calcVersion: p.calc_version,
      calculatedAt: p.calculated_at || '', contractNo: contract.contract_no || contract.contract_code, contractCode: contract.contract_code,
      carrier: { ...signers.carrier, address: noCountry(signers.carrier.address) }, customer: { ...signers.customer, address: noCountry(signers.customer.address) }, signers, placeDate, routes,
      bkvc: { ton: bk.totals.ton, qtyText: bk.totals.qtyText || '', uomLabel: bk.uomLabel, amount: bk.totals.amount, vat: bk.totals.vat, total: bk.totals.total, vatPct: bk.header.vatPct, words: bk.amountInWords },
      notes: (() => {
        const fixedRoutes = new Set(calcs.filter((c) => c.price_method === 'CO_DINH').map((c) => c.route_code));
        const fx = excluded.filter((r) => fixedRoutes.has(r.route_code)); const other = excluded.filter((r) => !fixedRoutes.has(r.route_code));
        const out = other.map((r) => `Đã bỏ khỏi kỳ dòng dầu ${r.receipt_id} (${dmy(r.receive_date)}, xe ${r.plate_no || r.fuel_vehicle_code}, ${fmtVn(r.qty_liter, 2)} lít) — nhập trùng.`);
        for (const rc of fixedRoutes) { const g = fx.filter((r) => r.route_code === rc); if (g.length) out.push(`Tuyến ${rc} tính theo đơn giá cố định, không nhận dầu: đã bỏ khỏi kỳ ${g.length} dòng dầu (${fmtVn(g.reduce((a, r) => a + r.qty_liter, 0), 2)} lít) ghi mã tuyến này.`); }
        return out;
      })() };
  }

  /**
   * BIÊN BẢN GIAO NHẬN DẦU DIESEL của kỳ: các dòng dầu đã tính vào kỳ (FUEL_DETAIL hiện hành), mỗi BÊN GIAO 1 biên bản.
   * Bên nhận = bên vận chuyển. Có bảng chi tiết từng lần nhận + tổng hợp theo xe + kết luận làm căn cứ tính chênh lệch dầu.
   */
  fuelHandover({ periodId }, { allowEmpty = false } = {}) {
    const p = this._period(periodId); const s = this.store;
    const { contract, cfg, signers, periodText } = this._meta(p);
    const fd = s.find('FUEL_DETAIL', (f) => f.period_id === periodId && f.is_current);
    if (!fd.length && !allowEmpty) throw new AppError('NOT_FOUND', `Kỳ ${p.period_code} không có dòng dầu nào`);
    const rec = fd.map((f) => {
      const r = s.get('GIAO_NHAN_DAU', f.receipt_id);
      if (!r) throw new AppError('INTEGRITY_ERROR', `Kỳ ${p.period_code} thiếu phiếu giao nhận dầu ${f.receipt_id}`);
      return { f, r };
    }).sort((a, b) => (a.r.receive_date + a.r.plate_no).localeCompare(b.r.receive_date + b.r.plate_no));
    const rd = p.report_date || today();
    const sideOf = (code) => {
      if (code === contract.customer_unit_code) return signers.customer;
      if (code === contract.carrier_unit_code) return signers.carrier;
      const u = s.get('DON_VI', code) || { unit_code: code, unit_name: code };
      return { unitCode: code, unitName: (u.doc_display_name || u.unit_name).toUpperCase(), address: u.address || '', taxCode: u.tax_code || '',
        signer: { title: u.legal_rep_title || 'Đại diện', name: u.legal_rep_name || '' }, accountant: u.accountant_name || null };
    };
    const givers = [...new Set(rec.map((x) => x.r.giver_unit_code || contract.customer_unit_code))];
    const docs = givers.map((g, gi) => {
      const mine = rec.filter((x) => (x.r.giver_unit_code || contract.customer_unit_code) === g);
      const posPrices = mine.filter((x) => x.f.qty_liter > 0).map((x) => x.f.fuel_price_excl_vat);
      const posAvg = posPrices.length ? posPrices.reduce((a, b) => a + b, 0) / posPrices.length : 0;
      const rows = mine.map((x, i) => {
        const qty = x.f.qty_liter; const offset = qty < 0;
        // dòng bù trừ không ghi giá → thành tiền theo đơn giá bình quân các dòng dương
        const price = offset && !(x.f.fuel_price_excl_vat > 0) ? Math.round(posAvg) : x.f.fuel_price_excl_vat;
        const when = x.r.receive_date < p.date_from ? 'Nhận trước kỳ' : x.r.receive_date > p.date_to ? 'Nhận sau kỳ' : '';
        return { seq: i + 1, receiptId: x.r.receipt_id, date: x.r.receive_date, plateNo: x.r.plate_no || x.r.fuel_vehicle_code, routeCode: x.r.route_code,
          uom: 'Lít', qty, price, amount: E.roundProduct(Number(qty) || 0, Number(price) || 0, { digits: cfg.roundMoneyDigits, mode: cfg.roundMoneyMode }), offset, // nhân chính xác rồi làm tròn (như BKVC, PR #108)
          note: [offset ? (x.f.fuel_price_excl_vat > 0 ? 'Bù trừ' : 'Bù trừ (giá BQ)') : '', when, x.r.fuel_depot ? `Kho: ${x.r.fuel_depot}` : ''].filter(Boolean).join(' · ') };
      });
      const byPlate = [...rows.reduce((m, r) => { const o = m.get(r.plateNo) || { plateNo: r.plateNo, times: 0, qty: 0, amount: 0 }; o.times++; o.qty += r.qty; o.amount += r.amount; m.set(r.plateNo, o); return m; }, new Map()).values()]
        .sort((a, b) => a.plateNo.localeCompare(b.plateNo)).map((o, i) => ({ seq: i + 1, ...o, qty: Math.round(o.qty * 100) / 100 }));
      const qty = Math.round(rows.reduce((a, r) => a + r.qty, 0) * 100) / 100; const amount = rows.reduce((a, r) => a + r.amount, 0);
      const pr = rows.filter((r) => !r.offset); const avg = pr.length ? pr.reduce((a, r) => a + r.price, 0) / pr.length : 0;
      return { no: `${p.period_code}/BBGN-DẦU${givers.length > 1 ? `-${gi + 1}` : ''}`, giver: sideOf(g), receiver: signers.carrier, rows, byPlate,
        totals: { times: rows.length, qty, amount, avgPrice: avg, vehicles: byPlate.length },
        qtyWords: litersInWords(qty), from: rows[0].date, to: rows[rows.length - 1].date };
    });
    return { title: 'BIÊN BẢN GIAO NHẬN DẦU DIESEL', periodText, periodCode: p.period_code, status: p.status,
      contractNo: contract.contract_no || contract.contract_code, contractCode: contract.contract_code, contractFrom: contract.effective_from || '',
      carrier: signers.carrier, customer: signers.customer, signPlace: contract.sign_place || '',
      dateText: `ngày ${rd.slice(8, 10)} tháng ${rd.slice(5, 7)} năm ${rd.slice(0, 4)}`, dateFrom: p.date_from, dateTo: p.date_to, docs,
      fuelPriceMethod: cfg.fuelPriceMethod };
  }

  /**
   * CĂN CỨ TÍNH ĐƠN GIÁ KÝ HỢP ĐỒNG (Tầng A — cách tính như file Excel cũ), cho mọi tuyến đang dùng tại ngày `asOf`.
   * contractId trống = bảng giá chung; có hợp đồng = giá riêng của hợp đồng (nếu có) thay cho giá chung của tuyến đó.
   */
  contractBasis({ contractId = '', asOf = '', routeCode = '' } = {}) {
    const s = this.store; const cfg = E.buildConfig(s.all('CONFIG'));
    const d = asOf || today();
    const contract = contractId ? s.get('HOP_DONG', contractId) : null;
    if (contractId && !contract) throw new AppError('NOT_FOUND', `Không có hợp đồng ${contractId}`);
    // giá chung cũ đã mang mã mặc định PT-TD/PT-CD từ 1.9.0 → vẫn là "giá chung" (không gắn hợp đồng)
    const pick = (rc, cid) => s.find('PRICE_HISTORY', (x) => x.route_code === rc && (!x.price_code || (cid === '' && (x.price_code === 'PT-TD' || x.price_code === 'PT-CD'))) && (x.contract_id || '') === cid && x.status !== 'DRAFT'
      && x.effective_from <= d && (!x.effective_to || x.effective_to >= d)).sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1))[0];
    const code = contract && contract.price_code ? contract.price_code : '';
    const pickCode = (rc) => (code ? s.find('PRICE_HISTORY', (x) => x.route_code === rc && x.price_code === code && x.status !== 'DRAFT' && x.effective_from <= d && (!x.effective_to || x.effective_to >= d)).sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1))[0] : null);
    const rows = [];
    for (const r of s.all('TUYEN_VC').filter((x) => x.is_active && (!routeCode || x.route_code === routeCode)).sort((a, b) => a.route_code.localeCompare(b.route_code, 'vi', { numeric: true }))) {
      // mã mặc định PT-TD/PT-CD chỉ là tên cho giá chung cũ → giá riêng hợp đồng đứng trước (khớp engine selectPriceVersion); mã tự tạo thì giá của mã đứng trước
      const defCode = code === 'PT-TD' || code === 'PT-CD';
      const own = contractId ? (defCode ? (pick(r.route_code, contractId) || pickCode(r.route_code)) : (pickCode(r.route_code) || pick(r.route_code, contractId))) : null; const pr = own || pick(r.route_code, '');
      if (!pr) continue;
      const a = E.computeContractPrice(r, pr, cfg);
      rows.push({ stt: rows.length + 1, routeCode: r.route_code, routeName: r.route_name, distanceKm: r.distance_km, tripDistanceKm: a.tripDistanceKm, uom: a.uom === 'M3' ? 'M3' : 'Tấn',
        basePrice: pr.base_price_excl_vat === '' ? null : pr.base_price_excl_vat, newPrice: a.newPrice, avgLoadTon: a.avgLoadTon, avgVolumeM3: a.uom === 'M3' ? a.avgVolumeM3 : null,
        tripPrice: a.tripPrice, fuelNormLPerKm: a.fuelNormLPerKm, fuelPerTrip: a.fuelPerTrip, fuelPriceCatalog: a.fuelPriceCatalog, fuelCostPerTrip: a.fuelCostPerTrip,
        fuelCostRatio: a.fuelCostRatio, priceNoDiesel: a.priceNoDiesel, contractPrice: a.contractPrice,
        priceId: pr.price_id, effectiveFrom: pr.effective_from, source: own ? 'Giá riêng hợp đồng' : 'Giá chung', unitVc: r.catalog_unit_code || '',
        priceMethod: a.priceMethod, fixed: a.priceMethod === 'CO_DINH', basisM3: !!a.basisM3, lineUom: a.uom, manualContractPrice: !!a.isManualContractPrice });
    }
    const signers = contract ? E.resolveSigners(contract, s.all('DON_VI'), cfg) : null;
    const company = s.get('DON_VI', contract ? contract.carrier_unit_code : s.unitCode) || {};
    return { title: 'CĂN CỨ TÍNH ĐƠN GIÁ VẬN CHUYỂN KÝ HỢP ĐỒNG', asOf: d, contract: contract ? { id: contract.contract_id, code: contract.contract_code, no: contract.contract_no || contract.contract_code } : null,
      carrier: signers ? { ...signers.carrier, address: noCountry(signers.carrier.address) } : { unitName: (company.doc_display_name || company.unit_name || '').toUpperCase(), address: noCountry(company.address), taxCode: company.tax_code || '' },
      customer: signers ? signers.customer : null, signers,
      placeDate: `${(contract && contract.sign_place) || ''}, ngày ${d.slice(8, 10)} tháng ${d.slice(5, 7)} năm ${d.slice(0, 4)}`,
      rounding: { contractDigits: cfg.roundContractDigits, mode: cfg.roundPriceMode, int64: cfg.pqInt64Cast }, rows };
  }

  /**
   * BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ VÀ CƯỚC VẬN CHUYỂN: A4 dọc, tổng hợp cước phát sinh, nhiên liệu cấp cấn trừ,
   * Net Pay (số tiền thực thanh toán ròng), bảng kê chi tiết theo xe và khung chữ ký 2 bên.
   */
  reconciliationStatement({ periodId }) {
    const p = this._period(periodId);
    const s = this.store;
    const { contract, cfg, signers, periodText, placeDate } = this._meta(p);
    const bk = this.bkvc({ periodId });

    const { docs } = this.fuelHandover({ periodId }, { allowEmpty: true });
    const totalFuelQty = docs.reduce((sum, doc) => sum + doc.totals.qty, 0);
    const totalFuelAmount = docs.reduce((sum, doc) => sum + doc.totals.amount, 0);
    const fuelAvgPrice = totalFuelQty > 0 ? Math.round(totalFuelAmount / totalFuelQty) : 0;
    const totalFreight = bk.totals.total;
    const netPayable = totalFreight - totalFuelAmount;
    // Một tổng duy nhất cần cùng ĐVT. Với kỳ có cả tấn và m³, dùng khối lượng thực của phiếu cân.
    const useVolume = bk.uomLabel === 'm³';
    const plateMap = new Map();
    const plateOf = (plateNo) => {
      if (!plateMap.has(plateNo)) {
        plateMap.set(plateNo, { plateNo, trips: 0, ton: 0, kg: 0, m3: 0, uom: useVolume ? 'M3' : 'TAN',
          freightAmount: 0, fuelQty: 0, fuelAmount: 0, netPayable: 0 });
      }
      return plateMap.get(plateNo);
    };
    for (const line of bk.lines) {
      const row = plateOf(line.plate_no);
      row.trips += line.trip_count;
      if (useVolume) row.m3 += line.ton; else row.kg += line.kg; // 1.14.2: cộng kg từng xe rồi mới chia 1000 (không cộng dồn số lẻ)
      row.freightAmount += line.amount_incl_vat;
      row.netPayable += line.amount_incl_vat;
    }
    for (const doc of docs) {
      for (const fuel of doc.byPlate) {
        const row = plateOf(fuel.plateNo);
        row.fuelQty += fuel.qty;
        row.fuelAmount += fuel.amount;
        row.netPayable -= fuel.amount;
      }
    }

    for (const row of plateMap.values()) { row.ton = useVolume ? (row.m3 ? roundDigits(row.m3, 2) : 0) : row.kg / 1000; delete row.kg; delete row.m3; }
    const byPlate = [...plateMap.values()].sort((a, b) => a.plateNo.localeCompare(b.plateNo));
    const rd = p.report_date || today();

    return {
      title: 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ VÀ CƯỚC VẬN CHUYỂN',
      periodCode: p.period_code,
      periodText,
      status: p.status,
      contractNo: contract.contract_no || contract.contract_code,
      contractDate: contract.effective_from || '',
      carrier: { ...signers.carrier, address: noCountry(signers.carrier.address) },
      customer: { ...signers.customer, address: noCountry(signers.customer.address) },
      signers,
      placeDate,
      dateText: `ngày ${rd.slice(8, 10)} tháng ${rd.slice(5, 7)} năm ${rd.slice(0, 4)}`,
      signPlace: contract.sign_place || '',
      freight: {
        trips: bk.totals.trips,
        kg: bk.totals.kg,
        ton: useVolume ? bk.totals.ton : bk.totals.kg / 1000,
        uomLabel: useVolume ? 'm³' : 'tấn',
        amount: bk.totals.amount,
        vatPct: bk.header.vatPct,
        vat: bk.totals.vat,
        total: bk.totals.total
      },
      fuel: {
        hasFuel: docs.length > 0,
        qty: Math.round(totalFuelQty * 100) / 100,
        avgPrice: fuelAvgPrice,
        amount: totalFuelAmount
      },
      netPayable,
      netPayableWords: E.numberToVietnameseWords(netPayable, { thousand: cfg.amountWordsThousand, suffix: cfg.amountWordsSuffix }),
      byPlate
    };
  }

  /**
   * ĐỒ THỊ TRỰC QUAN HÓA LỊCH TRÌNH & THỜI GIAN CHẾT CỦA ĐỘI XE:
   * Phân tích trục thời gian 24h, thời gian cân, thời gian quay vòng (turnaround), phát hiện ùn tắc trạm cân (> 45 phút) và xếp hạng năng suất xe.
   */
  html({ report, params }) {
    if (report === 'PRICING_SHEET') return html.pricingSheet(this.pricingSheet(params));
    if (report === 'CONTRACT_BASIS') return html.contractBasis(this.contractBasis(params));
    if (report === 'FUEL_HANDOVER') return html.fuelHandover(this.fuelHandover(params));
    if (report === 'RECONCILIATION_STATEMENT') return html.reconciliationStatement(this.reconciliationStatement(params));
    const b = { BKVC: () => this.bkvc(params), BKCT: () => this.bkct(params), PRICING: () => this.pricing(params), INVOICE: () => this.invoice(params),
      TICKETS: () => this.ticketList(params), FUEL_LIST: () => this.fuelList(params), VOLUME: () => this.volumeSummary(params), VEHICLE_LOG: () => this.vehicleLog(params) }[report];
    if (!b) throw new AppError('VALIDATION_FAILED', `Báo cáo không hỗ trợ: ${report}`);
    return report === 'BKVC' ? html.bkvc(b()) : html.table(b(), { landscape: true });
  }

  async export({ report, format, params, targetPath }) {
    const builders = { BKVC: () => this.bkvc(params), BKCT: () => this.bkct(params), PRICING: () => this.pricing(params), INVOICE: () => this.invoice(params), MISA: () => this.misa(params),
      PRICING_SHEET: () => this.pricingSheet(params), FUEL_HANDOVER: () => this.fuelHandover(params), CONTRACT_BASIS: () => this.contractBasis(params),
      RECONCILIATION_STATEMENT: () => this.reconciliationStatement(params),
      TICKETS: () => this.ticketList(params), FUEL_LIST: () => this.fuelList(params), VOLUME: () => this.volumeSummary(params), VEHICLE_LOG: () => this.vehicleLog(params) };
    if (!builders[report]) throw new AppError('VALIDATION_FAILED', `Báo cáo không hỗ trợ: ${report}`);
    const data = builders[report]();
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    if (report === 'MISA') {
      if (format !== 'XLSX') throw new AppError('VALIDATION_FAILED', 'File nhập hóa đơn MISA chỉ xuất Excel');
      await xlsx.writeMisa(data, targetPath);
      return { path: targetPath, sizeBytes: fs.statSync(targetPath).size, data, warnings: data.warnings };
    }
    if (['PRICING_SHEET', 'FUEL_HANDOVER', 'CONTRACT_BASIS', 'RECONCILIATION_STATEMENT'].includes(report)) {
      const W = { PRICING_SHEET: [xlsx.writePricingSheet, html.pricingSheet], FUEL_HANDOVER: [xlsx.writeFuelHandover, html.fuelHandover], CONTRACT_BASIS: [xlsx.writeContractBasis, html.contractBasis], RECONCILIATION_STATEMENT: [xlsx.writeReconciliationStatement, html.reconciliationStatement] }[report];
      if (format === 'XLSX') await W[0](data, targetPath);
      else if (format === 'HTML' || format === 'PDF') {
        const page = W[1](data);
        if (format === 'HTML') fs.writeFileSync(targetPath, page);
        else { if (!this.pdfRenderer) throw new AppError('INTERNAL', 'Chưa có bộ in PDF'); fs.writeFileSync(targetPath, await this.pdfRenderer(page, { landscape: report === 'CONTRACT_BASIS' })); }
      } else throw new AppError('VALIDATION_FAILED', 'Mẫu này xuất Excel hoặc PDF');
      return { path: targetPath, sizeBytes: fs.statSync(targetPath).size, data };
    }
    if (format === 'XLSX') {
      if (report === 'BKVC') await xlsx.writeBkvc(data, targetPath);
      else await xlsx.writeTable(data, targetPath, { landscape: true });
    } else if (format === 'CSV') {
      const cols = report === 'BKVC' ? BKVC_CSV.map((c) => (c.key === 'ton' ? { ...c, header: bkvcFileQtyHeader(data) } : c)) : data.columns;
      const rows = report === 'BKVC' ? data.lines.map((l) => ({ ...l })) : data.rows;
      fs.writeFileSync(targetPath, toCsv(cols, rows));
    } else if (format === 'HTML' || format === 'PDF') {
      const page = report === 'BKVC' ? html.bkvc(data) : html.table(data, { landscape: true });
      if (format === 'HTML') fs.writeFileSync(targetPath, page);
      else {
        if (!this.pdfRenderer) throw new AppError('INTERNAL', 'Chưa có bộ in PDF');
        fs.writeFileSync(targetPath, await this.pdfRenderer(page, { landscape: report !== 'BKVC' }));
      }
    } else throw new AppError('VALIDATION_FAILED', `Định dạng không hỗ trợ: ${format}`);
    return { path: targetPath, sizeBytes: fs.statSync(targetPath).size, data };
  }
}

/** Tổng cột Số lượng của diễn giải hóa đơn (1.14.2): thuần tấn = Σ kg / 1000; thuần m³ = Σ m³ làm tròn 2 số; vừa tấn vừa m³ = chữ "x tấn + y m³" (không cộng 2 đơn vị). */
function invoiceQty(lines) {
  if (!lines.some((l) => l.uom === 'M3')) return lines.reduce((a, l) => a + l.kg, 0) / 1000;
  const split = qtySplit(lines);
  if (split.mixed) return split.text;
  const m3 = lines.reduce((a, l) => a + l.ton, 0);
  return m3 ? roundDigits(m3, 2) : 0;
}
const INVOICE_COLUMNS = [['STT', 'seq', 'int'], ['Tên hàng hóa, dịch vụ (diễn giải)', 'description', 'text'], ['ĐVT', 'uom', 'text'], ['Số lượng', 'qty', 'dec2'],
  ['Đơn giá', 'unit_price', 'money'], ['Thành tiền', 'amount', 'money'], ['Thuế suất (%)', 'vat_rate_pct', 'dec1'], ['Tiền thuế GTGT', 'vat', 'money'], ['Tổng cộng', 'total', 'money']]
  .map(([header, key, fmt]) => ({ header, key, fmt }));
const fillTemplate = (t, v) => t.replace(/\{(BKS_LIEN|BKS|TUYEN|MA_TUYEN|TU_NGAY|DEN_NGAY|DIEM_DI|DIEM_DEN)\}/g, (_, k) => v[k] ?? '');
/** Điểm đi / điểm đến của tuyến: cột from_place / to_place (sửa được trong danh mục tuyến); trống → tách tên tuyến "A - B". */
function routePlaces(route, code) {
  const name = route?.route_name || code; const [a, ...b] = name.split(/\s+-\s+/);
  return { TUYEN: name, DIEM_DI: (route?.from_place || '').trim() || a, DIEM_DEN: (route?.to_place || '').trim() || (b.length ? b.join(' - ') : a) };
}

const BKVC_CSV = [['STT', 'seq', 'int'], ['Biển số xe', 'plate_no', 'text'], ['Số chuyến', 'trip_count', 'int'], ['Khối lượng (KG)', 'kg', 'int'], ['Khối lượng (Tấn)', 'ton', 'dec2'],
  ['Đơn giá', 'unit_price', 'money'], ['Thành tiền', 'amount', 'money'], ['VAT', 'vat', 'money'], ['Thành tiền sau VAT', 'amount_incl_vat', 'money'], ['Ghi chú', 'note', 'text']]
  .map(([header, key, fmt]) => ({ header, key, fmt }));

Object.assign(ReportService.prototype, require('./ReportLists')({ AppError, BKCT_COLUMNS, E, dmy, fmtVn, inRange }));

module.exports = { ReportService, PRICING_COLUMNS, BKCT_COLUMNS, INVOICE_COLUMNS, fillTemplate, dmy };
