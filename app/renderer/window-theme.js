'use strict';
// Áp theme Sáng/Tối + bảng màu cho cửa sổ phụ theo lựa chọn đã lưu của app chính (mặc định: theo hệ điều hành + luxe).
(() => {
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const apply = () => {
    const t = get('dgvc.theme'); const s = get('dgvc.skin');
    document.documentElement.dataset.theme = t === 'light' || t === 'dark' ? t : (mq && mq.matches ? 'dark' : 'light');
    document.documentElement.dataset.skin = ['luxe', 'classic', 'neutral', 'champagne'].includes(s) ? s : 'luxe';
  };
  apply(); if (mq && mq.addEventListener) mq.addEventListener('change', apply);
})();
