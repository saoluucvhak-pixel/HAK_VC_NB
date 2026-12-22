'use strict';
/**
 * 1.14.2 — trần cho file zip KHÔNG tin cậy (bản sao lưu, file lưu trữ năm): dung lượng file, số entry,
 * tổng giải nén theo khai báo, và tổng số byte THỰC đọc ra của từng entry (không tin kích thước khai trong header).
 */
const fs = require('node:fs');
const { AppError } = require('../../shared/errors');

const MB = 1024 * 1024;
const ZIP_LIMITS = { BYTES: 512 * MB, ENTRIES: 5000, INFLATED: 1024 * MB };

/**
 * Bọc readFile / getData của một AdmZip đã mở để đếm byte thực đọc ra, mỗi entry tính một lần (đọc lại cùng entry không cộng dồn).
 * Tổng vượt `max` → ném lỗi `code` ngay lúc đọc, chưa ghi gì ra đĩa.
 */
function countActualBytes(zip, { max = ZIP_LIMITS.INFLATED, code = 'VALIDATION_FAILED', what = 'File nén' } = {}) {
  const seen = new Map(); let total = 0;
  const add = (name, buf) => {
    if (!buf) return buf;
    const prev = seen.get(name) || 0;
    if (buf.length > prev) { total += buf.length - prev; seen.set(name, buf.length); }
    if (total > max) throw new AppError(code, `${what} giải nén thực tế vượt ${Math.round(max / MB)} MB — nghi file độc hại, không mở`);
    return buf;
  };
  const readFile = zip.readFile.bind(zip);
  zip.readFile = (entry, ...rest) => add(typeof entry === 'string' ? entry : entry && entry.entryName, readFile(entry, ...rest));
  const getEntries = zip.getEntries.bind(zip);
  zip.getEntries = (...a) => getEntries(...a).map((e) => {
    if (e.__dgvcCounted) return e;
    const getData = e.getData.bind(e);
    e.getData = (...b) => add(e.entryName, getData(...b));
    Object.defineProperty(e, '__dgvcCounted', { value: true });
    return e;
  });
  return { get total() { return total; } };
}

function assertZipSize(size, { code = 'VALIDATION_FAILED', what = 'File nén', action = 'mở' } = {}) {
  if (size > ZIP_LIMITS.BYTES) throw new AppError(code, `${what} quá lớn (${Math.ceil(size / MB)} MB > ${ZIP_LIMITS.BYTES / MB} MB) — không ${action}`);
}

/** Kiểm dung lượng file, số entry và tổng khai báo — gọi TRƯỚC mọi thao tác giải nén. */
function assertZipFile(file, zip, options = {}) {
  if (file) assertZipSize(fs.statSync(file).size, options);
  if (!zip) return;
  const { code = 'VALIDATION_FAILED', what = 'File nén', action = 'mở' } = options;
  const entries = zip.getEntries();
  if (entries.length > ZIP_LIMITS.ENTRIES) throw new AppError(code, `${what} có ${entries.length} mục > ${ZIP_LIMITS.ENTRIES.toLocaleString('vi-VN')} — không ${action}`);
  let total = 0; for (const e of entries) total += Number(e.header.size) || 0;
  if (total > ZIP_LIMITS.INFLATED) throw new AppError(code, `${what} giải nén vượt ${ZIP_LIMITS.INFLATED / MB / 1024} GB (${Math.ceil(total / MB)} MB) — không ${action}`);
}

module.exports = { ZIP_LIMITS, countActualBytes, assertZipFile, assertZipSize };
