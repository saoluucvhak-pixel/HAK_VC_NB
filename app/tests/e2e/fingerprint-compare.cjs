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
module.exports = { compareFingerprints };
