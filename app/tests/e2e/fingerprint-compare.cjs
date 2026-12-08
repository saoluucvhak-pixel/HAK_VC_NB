'use strict';
// So sánh dấu vân tay dữ liệu trước/sau nâng cấp. AUDIT_LOG chỉ được tăng (ứng dụng ghi nhật ký khi mở/đồng bộ giấy phép); mọi bảng khác phải y hệt.
function compareFingerprints(pre, post, { appendOnly = ['AUDIT_LOG'], licenseSynced = [] } = {}) {
  const errors = [];
  const a = pre && pre.perTable; const b = post && post.perTable;
  if (!a || typeof a !== 'object' || !Object.keys(a).length) return ['dấu vân tay trước nâng cấp rỗng/không có perTable'];
  if (!b || typeof b !== 'object') return ['dấu vân tay sau nâng cấp không có perTable'];
  for (const t of Object.keys(a)) {
    if (!(t in b)) { errors.push(`mất bảng ${t}`); continue; }
    if (appendOnly.includes(t)) { if ((b[t].rows || 0) < (a[t].rows || 0)) errors.push(`${t} bị giảm số dòng`); continue; }
    if (licenseSynced.includes(t)) { // ứng dụng được phép đồng bộ trường do giấy phép sở hữu (LICENSE_COMPANY_SYNC): số dòng giữ nguyên, nếu nội dung đổi thì AUDIT_LOG phải tăng
      if (a[t].rows !== b[t].rows) errors.push(`bảng ${t} đổi số dòng (${a[t].rows}→${b[t].rows})`);
      else if (a[t].sha256 !== b[t].sha256 && !((b.AUDIT_LOG?.rows || 0) > (a.AUDIT_LOG?.rows || 0))) errors.push(`bảng ${t} đổi nội dung nhưng AUDIT_LOG không ghi nhận`);
      continue;
    }
    if (a[t].rows !== b[t].rows || a[t].sha256 !== b[t].sha256) errors.push(`bảng ${t} thay đổi (rows ${a[t].rows}→${b[t].rows})`);
  }
  return errors;
}

/** Băm TỪNG dòng AUDIT_LOG theo thứ tự (canonical) — để chứng minh phần đầu nhật ký không bị ghi đè / cắt / chèn lại, chỉ có dòng mới nối đuôi. */
function auditRowHashes(rows) {
  const crypto = require('node:crypto');
  const { canonical } = require('../../main/repo/JsonStore');
  return rows.map((r) => crypto.createHash('sha256').update(canonical(r)).digest('hex'));
}
/** Phần đầu (số dòng trước nâng cấp) của nhật ký sau nâng cấp phải TRÙNG KHỚP từng dòng, đúng thứ tự; không chỉ so số dòng. */
function compareAuditPrefix(preHashes, postHashes) {
  if (!Array.isArray(preHashes) || !preHashes.length) return ['không có băm từng dòng AUDIT_LOG trước nâng cấp'];
  if (!Array.isArray(postHashes)) return ['không có băm từng dòng AUDIT_LOG sau nâng cấp'];
  if (postHashes.length < preHashes.length) return [`AUDIT_LOG bị cắt: ${preHashes.length} → ${postHashes.length} dòng`];
  for (let i = 0; i < preHashes.length; i += 1) if (preHashes[i] !== postHashes[i]) return [`AUDIT_LOG dòng ${i + 1} bị đổi / chèn / đảo thứ tự so với trước nâng cấp`];
  return [];
}
module.exports = { compareFingerprints, auditRowHashes, compareAuditPrefix };
