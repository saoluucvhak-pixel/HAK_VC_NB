'use strict';
/** CSV UTF-8 có BOM (Excel mở đúng tiếng Việt), phân cách dấu phẩy, số dạng máy (dấu chấm thập phân), ngày dd/MM/yyyy. */
const dmy = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
function cell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // CSV Formula Injection: chuỗi mở đầu = + - @ TAB CR bị Excel hiểu là công thức → thêm dấu ' phía trước. Giá trị kiểu number giữ nguyên (số âm thật như -123).
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(columns, rows) {
  const lines = [columns.map((c) => cell(c.header)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => cell(c.fmt === 'date' ? dmy(r[c.key]) : r[c.key])).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}
module.exports = { toCsv };
