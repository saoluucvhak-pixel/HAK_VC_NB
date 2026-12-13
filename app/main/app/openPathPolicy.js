'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { AppError } = require('../../shared/errors');

const ALLOWED_EXTENSIONS = new Set([
  '.xlsx', '.xls', '.csv', '.pdf', '.zip', '.dgvc', '.json', '.txt', '.log', '.md'
]);

/**
 * Phòng thủ bảo mật cho host.openPath:
 * Chỉ cho phép mở thư mục hoặc tệp có định dạng tài liệu nằm trong danh sách cho phép.
 * Ngăn chặn tuyệt đối việc thực thi các tệp thực thi (.exe, .bat, .cmd, .ps1, v.v.) hoặc tệp nguy hiểm.
 */
function assertSafeOpenPath(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath.trim() || targetPath.includes('\0')) {
    throw new AppError('VALIDATION_FAILED', 'Đường dẫn tệp không hợp lệ');
  }

  // 1.14.2: chặn đường dẫn mạng UNC (\\máy\chia-sẻ hoặc //máy/chia-sẻ) — mở qua mạng có thể chạy file từ máy khác
  if (/^\\\\/.test(targetPath) || /^\/\//.test(targetPath)) {
    throw new AppError('FORBIDDEN', 'Không cho phép mở tệp qua đường dẫn mạng');
  }

  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new AppError('NOT_FOUND', 'Tệp hoặc thư mục không tồn tại: ' + targetPath);
  }

  // Xét trên đường dẫn THẬT (đã theo symlink / junction): liên kết tên .pdf trỏ tới .exe vẫn bị chặn
  let real;
  // realpathSync bản JS (không dùng .native): giữ nguyên ký tự ổ mạng đã ánh xạ (Z:\...), chỉ theo symlink / junction
  try { real = fs.realpathSync(resolved); } catch {
    throw new AppError('NOT_FOUND', 'Tệp hoặc thư mục không tồn tại: ' + targetPath);
  }
  if (/^\\\\/.test(real) || /^\/\//.test(real)) {
    throw new AppError('FORBIDDEN', 'Không cho phép mở tệp qua đường dẫn mạng');
  }

  const stat = fs.statSync(real);
  if (stat.isDirectory()) {
    return real;
  }

  for (const p of [resolved, real]) {
    const ext = path.extname(p).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new AppError('FORBIDDEN', 'Không cho phép mở loại tệp này vì lý do bảo mật: ' + ext);
    }
  }

  return real;
}

module.exports = {
  assertSafeOpenPath,
  ALLOWED_EXTENSIONS
};
