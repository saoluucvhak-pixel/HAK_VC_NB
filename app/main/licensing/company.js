'use strict';
/**
 * Thông tin công ty trong giấy phép HAK (tải trọng cấu hình của file .haksetup, do HTML quản trị CapPhep nhập):
 *   { TenCty, MST, DiaChi, SDT }  — TenCty và MST bắt buộc. Đây là nguồn mặc định của thông tin công ty trong app;
 *   đổi thông tin công ty = cấp lại mã HAKA4 + file .haksetup ở CapPhep.
 * Mã số thuế đối chiếu theo chuỗi chữ số (bỏ dấu cách, gạch ngang): 0401447476-001 → 0401447476001.
 */
const { LicenseError } = require('./protocol');

const FIELDS = ['TenCty', 'MST', 'DiaChi', 'SDT', 'NhaMay'];
const MAX = { TenCty: 200, MST: 40, DiaChi: 300, SDT: 40, NhaMay: 80 };
/**
 * Trường GIẤY PHÉP SỞ HỮU của hồ sơ công ty trong app (DON_VI): giá trị lấy theo giấy phép ở mỗi lần mở app, không sửa tay được;
 * muốn đổi phải cấp lại giấy phép (mã HAKA4 + file .haksetup) ở HAK. Các trường còn lại sửa tay, lưu tay như thường.
 *  - Tên ghi trên chứng từ = tên công ty (công ty này không ghi chứng từ bằng tên công ty khác).
 *  - Loại do mã số thuế quyết định: 10 số → Công ty, 13 số (…-001) → Chi nhánh.
 */
const OWNED = [
  { col: 'unit_name', key: 'unitName', label: 'Tên công ty', value: (l) => l.TenCty },
  { col: 'doc_display_name', key: 'docDisplayName', label: 'Tên ghi trên chứng từ', value: (l) => l.TenCty },
  { col: 'tax_code', key: 'taxCode', label: 'Mã số thuế', value: (l) => l.MST },
  { col: 'unit_type', key: 'unitType', label: 'Loại', value: (l) => (l.mstKey.length === 13 ? 'CHI_NHANH' : 'CONG_TY') },
  { col: 'address', key: 'address', label: 'Địa chỉ', value: (l) => l.DiaChi },
  { col: 'phone', key: 'phone', label: 'Số điện thoại', value: (l) => l.SDT },
  { col: 'factory_name', key: 'factoryName', label: 'Nhà máy', value: (l) => l.NhaMay }
];

const TYPE_TEXT = { CONG_TY: 'Công ty', CHI_NHANH: 'Chi nhánh' };
/** Một thay đổi {label, before, after} → "Địa chỉ: A → B" (trống hiện là "(trống)"; loại hiện bằng chữ). */
const formatChange = (c) => { const v = (x) => (c.field === 'unit_type' ? TYPE_TEXT[x] || x : x) || '(trống)'; return `${c.label}: ${v(c.before)} → ${v(c.after)}`; };

/** Giá trị cột DON_VI lấy từ giấy phép đã kiểm tra (chỉ trường có giá trị). */
const licenseValues = (lic) => Object.fromEntries(OWNED.map((o) => [o.col, o.value(lic)]).filter(([, v]) => v));

const normalizeMst = (value) => String(value == null ? '' : value).replace(/\D+/g, '');

/** MST hợp lệ: 10 chữ số (doanh nghiệp) hoặc 13 chữ số (chi nhánh / đơn vị phụ thuộc, dạng 0401447476-001). */
const validMst = (digits) => /^(\d{10}|\d{13})$/.test(digits);

/** Chuẩn hóa + kiểm tra tải trọng cấu hình; ném LicenseError (thông báo cho người dùng) nếu thiếu / sai. */
function parseCompany(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new LicenseError('Giấy phép thiếu thông tin công ty. Nhờ HAK cấp lại bằng CapPhep có nhập thông tin công ty.', 'LICENSE_NO_COMPANY');
  const out = {};
  for (const f of FIELDS) {
    const v = config[f] == null ? '' : config[f];
    if (typeof v !== 'string' || v.length > MAX[f]) throw new LicenseError(`Thông tin công ty trong giấy phép không hợp lệ (${f}).`, 'LICENSE_NO_COMPANY');
    out[f] = v.replace(/\s+/g, ' ').trim();
  }
  if (!out.TenCty) throw new LicenseError('Giấy phép thiếu tên công ty. Nhờ HAK cấp lại bằng CapPhep có nhập thông tin công ty.', 'LICENSE_NO_COMPANY');
  const digits = normalizeMst(out.MST);
  if (!validMst(digits)) throw new LicenseError('Giấy phép thiếu mã số thuế hợp lệ (10 hoặc 13 chữ số). Nhờ HAK cấp lại bằng CapPhep có nhập mã số thuế.', 'LICENSE_NO_COMPANY');
  return { ...out, mstKey: digits };
}

/** Lý do không khớp (câu hoàn chỉnh cho người dùng) hoặc null khi khớp. `data` = { name, taxCode } của công ty trong dữ liệu trên máy. */
function mismatchReason(license, data) {
  const dataKey = normalizeMst(data && data.taxCode);
  if (!dataKey || dataKey === license.mstKey) return null;
  return `Giấy phép cấp cho "${license.TenCty}" (MST ${license.MST}) nhưng dữ liệu trên máy thuộc "${(data && data.name) || 'công ty khác'}" (MST ${data.taxCode}). Mã số thuế không giống nhau nên cần giấy phép đúng công ty của dữ liệu này.`;
}

module.exports = { OWNED, formatChange, licenseValues, FIELDS, normalizeMst, validMst, parseCompany, mismatchReason };
