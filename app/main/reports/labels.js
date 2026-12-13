'use strict';
/** Nhãn dùng chung cho xuất Excel / CSV của Bảng kê vận chuyển (BKVC). */
/**
 * Tiêu đề cột số lượng của Excel / CSV. Chỉ kỳ có BẢN CHỤP m³ (kỳ tính từ 1.9.4, `uomLabel` khác "tấn") mới ghi "Khối lượng (Tấn / m³)": ở các kỳ này cột là Σ số lượng
 * tính cước (m³ ở dòng m³). Kỳ CŨ (bản chụp chưa có total_m3) cột vẫn là kg/1000 = tấn → GIỮ NGUYÊN "Khối lượng (Tấn)" (không đổi tiêu đề báo cáo có sẵn),
 * kể cả khi kỳ cũ đó có dòng giá cố định m³. Điều kiện này chính là điều kiện `ReportService.bkvc` dùng để chọn cách tính tổng.
 */
const bkvcFileQtyHeader = (d) => (d && d.uomLabel && d.uomLabel !== 'tấn' ? 'Khối lượng (Tấn / m³)' : 'Khối lượng (Tấn)');
module.exports = { bkvcFileQtyHeader };

/**
 * 1.14.2 — Tổng khối lượng của kỳ có CẢ dòng tấn và dòng m³: KHÔNG cộng tấn với m³ thành một số.
 * Trả { mixed, tonPart (Σ kg dòng tấn / 1000, giữ đủ 3 số lẻ), m3Part (Σ m³ dòng m³, làm tròn 2 số), text ("12,345 tấn + 45,6 m³") }.
 * lines: dòng BKVC kiểu bản chụp (uom, kg, ton) hoặc kiểu engine (uom, kg, ton). Kỳ thuần tấn / thuần m³ → mixed=false.
 */
const { roundDigits } = require('../engine/rounding');
const vnNum = (x, d) => Number(x).toLocaleString('vi-VN', { maximumFractionDigits: d });
function qtySplit(lines = []) {
  const hasM3 = lines.some((l) => l.uom === 'M3'); const hasTon = lines.some((l) => l.uom !== 'M3');
  const tonPart = lines.filter((l) => l.uom !== 'M3').reduce((a, l) => a + (Number(l.kg) || 0), 0) / 1000;
  const m3Sum = lines.filter((l) => l.uom === 'M3').reduce((a, l) => a + (Number(l.ton) || 0), 0);
  const m3Part = m3Sum ? roundDigits(m3Sum, 2) : 0;
  const mixed = hasM3 && hasTon;
  return { mixed, tonPart, m3Part, text: mixed ? `${vnNum(tonPart, 3)} tấn + ${vnNum(m3Part, 2)} m³` : '' };
}
module.exports.qtySplit = qtySplit;
