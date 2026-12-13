'use strict';
/**
 * 1.14.2 — đọc / ghi file KHÔNG tin cậy an toàn (file đối tác, gói trao đổi, bản sao lưu):
 *  - kiểm dung lượng TRƯỚC khi nạp vào RAM;
 *  - giải nén gzip có trần (chặn "gzip bomb"), vượt trần → INTEGRITY_ERROR;
 *  - ghi file kiểu tạm-rồi-đổi-tên với tên tạm duy nhất, thử lại khi Windows báo EPERM/EBUSY (phần mềm diệt virus đang giữ file).
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { AppError } = require('../../shared/errors');

const MB = 1024 * 1024;
const LIMITS = { JSON: 64 * MB, EXCEL: 100 * MB, INFLATED: 128 * MB };
const EXCEL_EXT = new Set(['.xlsx', '.xlsm', '.xls']);

/** Trần dung lượng theo đuôi file: Excel 100 MB, còn lại (.dgvc / .json) 64 MB. */
const limitFor = (filePath) => (EXCEL_EXT.has(path.extname(filePath).toLowerCase()) ? LIMITS.EXCEL : LIMITS.JSON);

/** Ném INTEGRITY_ERROR nếu file vượt trần (đo bằng stat, chưa đọc nội dung). */
function assertSize(filePath, max = limitFor(filePath)) {
  const size = fs.statSync(filePath).size;
  if (size > max) throw new AppError('INTEGRITY_ERROR', `File ${path.basename(filePath)} quá lớn (${Math.ceil(size / MB)} MB > ${Math.round(max / MB)} MB) — không nạp`, { size, max });
  return size;
}
/** Đọc file sau khi kiểm dung lượng. */
function readCapped(filePath, max = limitFor(filePath)) { assertSize(filePath, max); return fs.readFileSync(filePath); }

/** Giải nén gzip có trần; vượt trần → INTEGRITY_ERROR; lỗi khác (không phải gzip) ném nguyên để nơi gọi thử đọc dạng chữ. */
function gunzipCapped(buf, max = LIMITS.INFLATED, name = 'file') {
  try { return zlib.gunzipSync(buf, { maxOutputLength: max }); } catch (e) {
    if (e && (e.code === 'ERR_BUFFER_TOO_LARGE' || e.code === 'ERR_OUT_OF_RANGE' || /maxOutputLength|buffer.*large/i.test(e.message || ''))) {
      throw new AppError('INTEGRITY_ERROR', `${name} giải nén vượt ${Math.round(max / MB)} MB — nghi file độc hại, không nạp`);
    }
    throw e;
  }
}
/** JSON gzip hoặc JSON thường, có trần. Trả object; lỗi cú pháp → onBadJson(e). */
function parseMaybeGzipJson(buf, { name = 'file', onBadJson } = {}) {
  let text;
  try { text = gunzipCapped(buf, LIMITS.INFLATED, name); } catch (e) { if (e instanceof AppError) throw e; text = buf; }
  try { return JSON.parse(text.toString('utf8')); } catch (e) { if (onBadJson) return onBadJson(e); throw e; }
}

const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch { /* bỏ qua */ } };
/** Ghi file nguyên tử: tên tạm duy nhất `.tmp-<pid>-<rand>`, đổi tên (thử lại EPERM/EBUSY/EACCES), lỗi thì xóa file tạm. */
function atomicWriteFileSync(file, data, { encoding, retries = 5 } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  try {
    fs.writeFileSync(tmp, data, encoding ? { encoding } : undefined);
    for (let i = 0; ; i++) {
      try { fs.renameSync(tmp, file); return file; } catch (e) {
        if (i >= retries || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
        sleepSync(50 * (i + 1));
      }
    }
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* bỏ qua */ }
    throw e;
  }
}

module.exports = { MB, LIMITS, limitFor, assertSize, readCapped, gunzipCapped, parseMaybeGzipJson, atomicWriteFileSync };
