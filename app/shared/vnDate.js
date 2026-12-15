/**
 * Ngày theo giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+07:00, không có giờ mùa hè).
 * Dùng chung cho main (require) và giao diện (<script>, gắn vào window.HAKVN).
 * Không dùng toISOString().slice(0, 10) để lấy "hôm nay": cách đó ra ngày UTC, từ 0h đến 7h sáng giờ Việt Nam bị lùi về hôm trước.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HAKVN = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TIME_ZONE = 'Asia/Ho_Chi_Minh';
  const OFFSET_MS = 7 * 3600 * 1000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  /** Mốc thời gian dịch sang giờ Việt Nam: đọc bằng getUTC* ra đúng ngày giờ Việt Nam, không phụ thuộc múi giờ máy. */
  const shifted = (d) => {
    const t = d === undefined || d === null ? Date.now() : (d instanceof Date ? d.getTime() : Number(d));
    if (!Number.isFinite(t)) throw new TypeError('Ngày giờ không hợp lệ');
    return new Date(t + OFFSET_MS);
  };
  /** "yyyy-mm-dd" theo giờ Việt Nam của mốc `d` (mặc định: bây giờ). */
  const vnDate = (d) => shifted(d).toISOString().slice(0, 10);
  /** "Hôm nay" theo giờ Việt Nam. */
  const vnToday = () => vnDate(new Date());
  /** "yyyymmdd" theo giờ Việt Nam (mã lô, tên tệp). */
  const vnCompact = (d) => vnDate(d).replace(/-/g, '');
  /** "yyyymmdd-hhmmss" theo giờ Việt Nam (tên tệp sao lưu). */
  const vnStamp = (d) => {
    const x = shifted(d);
    return `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1)}${pad(x.getUTCDate())}-${pad(x.getUTCHours())}${pad(x.getUTCMinutes())}${pad(x.getUTCSeconds())}`;
  };
  /** Mốc 0h ngày `d` theo giờ Việt Nam, dạng ISO (UTC) — để so với thời điểm ghi kiểu ISO. */
  const vnDayStartIso = (d) => new Date(Date.parse(`${vnDate(d)}T00:00:00Z`) - OFFSET_MS).toISOString();
  return { TIME_ZONE, vnDate, vnToday, vnCompact, vnStamp, vnDayStartIso };
}));
