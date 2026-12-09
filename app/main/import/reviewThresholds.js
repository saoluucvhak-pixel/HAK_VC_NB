'use strict';
/**
 * Ngưỡng CẢNH BÁO khi nhập (không chặn, không cắt): giá trị hợp lệ nhưng bất thường → người dùng kiểm lại trước khi xác nhận.
 * Chủ sản phẩm chỉnh qua bảng CONFIG (màn Tham số) mà không phải sửa mã; thiếu / không phải số / ≤ 0 → dùng mặc định 100000.
 * Đọc MỖI LẦN dùng (không giữ ở mức module) nên đổi tham số có hiệu lực ngay cho lần xem trước tiếp theo.
 * Giới hạn kỹ thuật (chặn cứng, 1e9) KHÔNG đổi ở đây — xem ImportService.
 */
const DEFAULT_REVIEW_ABOVE = 100000;
const TECH_MAX = 1e9;
const OPTIONAL_CONFIG = {
  IMPORT_REVIEW_KG_ABOVE: { description: 'Cảnh báo khi nhập: khối lượng một phiếu cân vượt mức này (kg)' },
  IMPORT_REVIEW_FUEL_QTY_ABOVE: { description: 'Cảnh báo khi nhập: số lượng dầu một dòng vượt mức này (lít)' },
  IMPORT_REVIEW_FUEL_PRICE_ABOVE: { description: 'Cảnh báo khi nhập: đơn giá dầu vượt mức này (đ/lít)' },
};
function reviewThreshold(store, key) {
  try {
    const row = store.get('CONFIG', key);
    const v = Number(row && row.config_value);
    return row && String(row.config_value).trim() !== '' && Number.isFinite(v) && v > 0 && v <= TECH_MAX ? v : DEFAULT_REVIEW_ABOVE;
  } catch { return DEFAULT_REVIEW_ABOVE; }
}
module.exports = { DEFAULT_REVIEW_ABOVE, OPTIONAL_CONFIG, reviewThreshold };
