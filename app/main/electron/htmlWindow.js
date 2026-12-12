'use strict';
/**
 * Nạp HTML lớn vào cửa sổ ẩn bằng TỆP TẠM (loadFile) thay vì data:text/html — URL data: bị giới hạn ~2 MB nên báo cáo lớn in/xuất PDF bị cắt hoặc lỗi.
 * Luôn destroy() cửa sổ và xóa tệp tạm (try/finally), kể cả khi nạp lỗi. BrowserWindow được truyền vào để test bằng stub (không cần Electron).
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { lockWebContents } = require('./windowSecurity');

async function withHtmlWindow(BrowserWindow, html, fn, { tmpRoot = os.tmpdir() } = {}) {
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'dgvc-html-'));
  const file = path.join(dir, 'bao-cao.html');
  let win = null;
  try {
    fs.writeFileSync(file, String(html), 'utf8');
    win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, contextIsolation: true, nodeIntegration: false } });
    lockWebContents(win.webContents);
    await win.loadFile(file);
    return await fn(win);
  } finally {
    try { if (win && !(win.isDestroyed && win.isDestroyed())) win.destroy(); } catch { /* đã hủy */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* bỏ qua */ }
  }
}

module.exports = { withHtmlWindow };
