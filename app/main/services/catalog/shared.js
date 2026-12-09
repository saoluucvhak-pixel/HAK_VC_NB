'use strict';
/** Hằng/hàm dùng chung của CatalogService (tách từ CatalogService.js; không đổi hành vi). */
const E = require('../../engine');
const { AppError, businessError } = require('../../../shared/errors');
const PRICE_METHOD_LABEL = { CO_DINH: 'Đơn giá cố định', THEO_DAU: 'Đơn giá điều chỉnh dầu', HON_HOP: 'Hỗn hợp (cần tách mã)' };
const MIXED_WARNING = 'Mã có cả dòng cố định và điều chỉnh dầu (tạo ở bản cũ) — tách thành 2 mã';
const lineMethod = (p) => (p.price_method === 'CO_DINH' ? 'CO_DINH' : 'THEO_DAU'); // dòng giá cũ cột rỗng = theo giá dầu
const { remindTx } = require('../SyncReminderService');

const ROUTE_FIELDS = ['route_code', 'route_name', 'distance_km', 'trip_distance_km', 'from_place', 'to_place', 'uom', 'catalog_unit_code', 'note', 'catalog_date'];
const localToday = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const ROUTE_CALC_FIELDS = ['distance_km', 'trip_distance_km', 'uom'];
const PRICE_FIELDS = ['route_code', 'contract_id', 'effective_from', 'base_price_excl_vat', 'base_price_source', 'price_per_km', 'new_price', 'fuel_price_excl_vat', 'fuel_norm_l_per_km',
  'avg_load_ton', 'avg_volume_m3', 'source_note', 'price_method', 'fixed_price', 'price_code', 'contract_price', 'calc_basis'];
const isBasis = (v) => v === 'TAN' || v === 'M3';
/** ĐVT mặc định của dòng MỚI = ĐVT của tuyến (TAN | M3); dòng cũ (cột trống) giữ cách tính cũ. */
/** Dòng THEO GIÁ DẦU tính theo m³: KL_TB để trống → ghi 0 (cột bắt buộc của bảng giá, không dùng khi tính). */
const zeroLoad = (p) => { if (p.price_method !== 'CO_DINH' && p.calc_basis === 'M3' && !(Number(p.avg_load_ton) > 0)) p.avg_load_ton = 0; return p; };
const defaultBasis = (route) => (route && route.uom === 'M3' ? 'M3' : 'TAN');
const snake = (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toSnake = (o = {}) => Object.fromEntries(Object.entries(o).map(([k, v]) => [snake(k), v]));
const canUnlock = (u) => u && (u.role === 'ADMIN' || u.canUnlock);
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const numOrEmpty = (v) => (v === '' || v === null || v === undefined ? '' : Number(v));
/** Tiền dạng chuỗi (gõ tay / API): "150.000" = 150000 (dấu ngăn cách nghìn kiểu Việt — Number("150.000") sẽ ra 150, sai 1.000 lần); "150,5" = 150,5; số thật giữ nguyên. */
const moneyOrEmpty = (v) => {
  if (typeof v !== 'string') return numOrEmpty(v);
  const s = v.trim().replace(/\s/g, ''); if (!s) return '';
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  if (/^\d+([.,]\d+)?$/.test(s)) return Number(s.replace(',', '.'));
  return NaN;
};
const MONEY_FIELDS = ['base_price_excl_vat', 'price_per_km', 'new_price', 'fuel_price_excl_vat', 'fixed_price', 'contract_price'];

// Hình thức giá (danh mục HINH_THUC_GIA): mô tả theo mã hình thức; công thức chỉ để hiển thị, KHÔNG tham gia tính giá
const FORM_METHODS = ['CO_DINH', 'THEO_DAU'];
const FORM_SEED_DATE = '2000-01-01';
const FORM_DEFAULTS = {
  CO_DINH: { name: 'Đơn giá cố định', formula: 'Đơn giá vận chuyển = đơn giá cố định (đ/tấn hoặc đ/m³) ghi ở từng tuyến; không tính chênh lệch dầu, không làm tròn lại.' },
  THEO_DAU: { name: 'Đơn giá điều chỉnh theo giá dầu', formula: 'Đơn giá ký hợp đồng = làm tròn[(đơn giá mới × khối lượng TB − giá dầu × định mức × cự ly chuyến) ÷ khối lượng TB]; đơn giá vận chuyển của kỳ = đơn giá ký hợp đồng + chênh lệch dầu (định mức − thực tế) × giá dầu ÷ tổng tấn, làm tròn theo cấu hình.' },
};
const isVoidForm = (f) => f.status === 'CLOSED' && !!f.effective_to && f.effective_to < f.catalog_date; // dòng đã gỡ (xem removeForm)
const formIdOf = (method, date) => `HT-${method === 'CO_DINH' ? 'CD' : 'TD'}-${String(date).replace(/-/g, '')}`;
const numOrNull = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

/** Dòng giá đã GỠ (không xóa cứng để gói trao đổi mang được trạng thái): đóng với hiệu lực kết thúc trước ngày bắt đầu → không khớp ngày nào. */
const isVoidLine = (x) => x.status === 'CLOSED' && !!x.effective_to && x.effective_to < x.effective_from;

module.exports = { E, AppError, businessError, PRICE_METHOD_LABEL, MIXED_WARNING, lineMethod, remindTx, ROUTE_FIELDS, localToday, ROUTE_CALC_FIELDS, PRICE_FIELDS, isBasis, zeroLoad, defaultBasis, snake, toSnake, canUnlock, addDays, isDate, numOrEmpty, moneyOrEmpty, MONEY_FIELDS, FORM_METHODS, FORM_SEED_DATE, FORM_DEFAULTS, isVoidForm, formIdOf, numOrNull, isVoidLine };
