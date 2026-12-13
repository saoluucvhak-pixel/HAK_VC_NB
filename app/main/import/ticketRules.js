'use strict';
/**
 * Luật cảnh báo SỐ LIỆU của một phiếu cân — NGUỒN CHUNG cho nhập Excel (ImportService) và sửa phiếu (TicketService.update, 1.14.2).
 * Chỉ các cảnh báo suy ra từ giá trị của chính phiếu (KL hàng, cân 1/2, ngày cân). Cảnh báo phụ thuộc lô nhập
 * (nghi trùng, về muộn, đơn vị VC khác chủ xe theo tên trong file) giữ nguyên khi sửa phiếu.
 */
const { issue } = require('../engine/issues');
const { reviewThreshold } = require('./reviewThresholds');

const KG_TECH_MAX = 1e9;           // kg / phiếu — giới hạn kỹ thuật (chặn cứng)
const KG_IMPLAUSIBLE_BELOW = 1000; // kg — dưới mức này nghi đọc sai dấu ngăn cách số
/** Mã cảnh báo do bộ luật này quyết định (tính lại khi sửa cột cốt lõi). */
const VALUE_FLAGS = ['W_KG_MISMATCH', 'W_KG_UNUSUAL_HIGH', 'W_KG_IMPLAUSIBLE', 'W_OVERNIGHT'];

const netValid = (rec) => typeof rec.net_kg === 'number' && rec.net_kg > 0 && rec.net_kg <= KG_TECH_MAX;
/** KL hàng lệch |cân 2 − cân 1| quá dung sai (chỉ khi KL hàng hợp lệ). */
function kgMismatch(rec, kgTol = 0) {
  if (!netValid(rec) || typeof rec.weight1_kg !== 'number' || typeof rec.weight2_kg !== 'number') return [];
  const diff = Math.abs(rec.weight2_kg - rec.weight1_kg);
  return Math.abs(rec.net_kg - diff) > kgTol ? [issue('W_KG_MISMATCH', { ticketNo: rec.ticket_no, netKg: rec.net_kg, diffKg: diff })] : [];
}
/** KL hàng lớn / nhỏ bất thường. */
function kgRange(rec, reviewKg, rowNo = '') {
  const out = [];
  if (typeof rec.net_kg === 'number' && rec.net_kg > reviewKg && rec.net_kg <= KG_TECH_MAX) out.push(issue('W_KG_UNUSUAL_HIGH', { rowNo, value: rec.net_kg, max: reviewKg }));
  if (typeof rec.net_kg === 'number' && rec.net_kg > 0 && rec.net_kg < KG_IMPLAUSIBLE_BELOW) out.push(issue('W_KG_IMPLAUSIBLE', { rowNo, value: rec.net_kg, min: KG_IMPLAUSIBLE_BELOW }));
  return out;
}
/** Phiếu qua đêm (ngày cân 2 ≠ ngày cân 1). */
const overnight = (rec) => (rec.weigh1_date && rec.weigh2_date && rec.weigh1_date !== rec.weigh2_date ? [issue('W_OVERNIGHT', { count: 1 })] : []);

/** Tham số hiện hành từ kho (CONFIG). */
function ruleConfig(store) {
  const row = store.get('CONFIG', 'KG_CHECK_TOLERANCE');
  return { kgTol: Number((row && row.config_value) || 0), reviewKg: reviewThreshold(store, 'IMPORT_REVIEW_KG_ABOVE') };
}
/** Tính lại validation_flags của phiếu sau khi sửa: giữ các mã ngoài VALUE_FLAGS, thay các mã VALUE_FLAGS bằng kết quả luật. */
function recomputeTicketFlags(rec, oldFlags, cfg) {
  const fresh = [...kgMismatch(rec, cfg.kgTol), ...kgRange(rec, cfg.reviewKg), ...overnight(rec)].map((i) => i.code);
  const kept = String(oldFlags || '').split(';').filter(Boolean).filter((c) => !VALUE_FLAGS.includes(c));
  return [...kept, ...fresh].filter((c, i, a) => a.indexOf(c) === i).join(';');
}
const sameFlags = (a, b) => [...new Set(String(a || '').split(';').filter(Boolean))].sort().join(';') === [...new Set(String(b || '').split(';').filter(Boolean))].sort().join(';');

module.exports = { KG_TECH_MAX, KG_IMPLAUSIBLE_BELOW, VALUE_FLAGS, kgMismatch, kgRange, overnight, ruleConfig, recomputeTicketFlags, sameFlags };
