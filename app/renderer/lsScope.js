'use strict';
/* localStorage THEO CÔNG TY: renderer dùng chung một origin (file://) cho mọi công ty trên máy, nên mọi khóa có nội dung
   nghiệp vụ / tên đăng nhập / bộ lọc đã lưu được gắn định danh bản cài (installId) — công ty B không thấy dữ liệu của công ty A.
   Chưa biết công ty (chưa có installId) → không đọc / không ghi. Giao diện (theme, skin, nav) là tùy chọn máy, không nhạy cảm → dùng chung. */
(function (root) {
  const LEGACY = [/^dgvc\.lastUser$/, /^dgvc\.sf\.last\./, /^hak\.sf\.presets/, /^hak\.rf\.presets/];
  const MARK = 'dgvc.lsScope.v1';

  function install(D, win) {
    const raw = () => { try { return win.localStorage; } catch { return null; } };
    D.lsScope = '';
    D.setLsScope = (installId) => {
      const id = String(installId || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64);
      if (!id || id === D.lsScope) return;
      D.lsScope = id;
      const ls = raw(); if (!ls) return;
      try { // khóa cũ dùng chung (trước 1.13.0): chuyển một lần cho công ty đầu tiên mở sau nâng cấp, rồi xóa khóa chung
        if (ls.getItem(MARK)) return;
        const legacy = [];
        for (let i = 0; i < ls.length; i += 1) { const k = ls.key(i); if (k && LEGACY.some((re) => re.test(k))) legacy.push(k); }
        legacy.forEach((k) => { const v = ls.getItem(k); if (v !== null) ls.setItem(`${k}@${id}`, v); ls.removeItem(k); });
        ls.setItem(MARK, id);
      } catch { /* localStorage bị chặn / đầy: bỏ qua, ứng dụng vẫn chạy */ }
    };
    const key = (k) => (D.lsScope ? `${k}@${D.lsScope}` : null);
    D.ls = {
      get(k) { const sk = key(k), ls = raw(); if (!sk || !ls) return null; try { return ls.getItem(sk); } catch { return null; } },
      set(k, v) { const sk = key(k), ls = raw(); if (!sk || !ls) return false; try { ls.setItem(sk, v); return true; } catch { return false; } },
      remove(k) { const sk = key(k), ls = raw(); if (!sk || !ls) return; try { ls.removeItem(sk); } catch { /* bỏ qua */ } }
    };
    D.scopedStorage = () => ({ getItem: (k) => D.ls.get(k), setItem: (k, v) => { if (!D.ls.set(k, v)) throw new Error('storage'); }, removeItem: (k) => D.ls.remove(k) });
    return D;
  }
  root.DGVCLsScope = { install };
  if (typeof module !== 'undefined' && module.exports) module.exports = { install };
})(typeof window !== 'undefined' ? window : globalThis);
