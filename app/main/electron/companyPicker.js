'use strict';
/**
 * Màn "Chọn công ty" lúc mở app: liệt kê các công ty có dữ liệu trên máy (kèm thư mục đã lưu khi cấp phép) để người dùng chọn công ty làm việc.
 * Trả { action:'open', mst } | { action:'new' } | null (đóng cửa sổ).
 */
const path = require('node:path');

function pickCompany({ BrowserWindow, ipcMain, items, title = 'Chọn công ty làm việc', note = '' }) {
  return new Promise((resolve) => {
    const win = new BrowserWindow({ width: 720, height: 560, resizable: false, minimizable: false, maximizable: false, autoHideMenuBar: true, title, backgroundColor: '#F5F7FA',
      icon: path.join(__dirname, `../../build/icon.${process.platform === 'win32' ? 'ico' : 'png'}`),
      webPreferences: { preload: path.join(__dirname, 'company-picker-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
    win.removeMenu();
    let result = null;
    const own = (e) => e.sender === win.webContents;
    ipcMain.handle('companyPicker:list', (e) => (own(e) ? { items, note } : null));
    ipcMain.handle('companyPicker:choose', (e, choice) => {
      if (!own(e) || !choice) return false;
      if (choice.action === 'new') result = { action: 'new' };
      else if (choice.action === 'open' && items.some((i) => i.mst === choice.mst)) result = { action: 'open', mst: choice.mst };
      else return false;
      setImmediate(() => win.close());
      return true;
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.once('ready-to-show', () => win.show());
    win.on('closed', () => { ipcMain.removeHandler('companyPicker:list'); ipcMain.removeHandler('companyPicker:choose'); resolve(result); });
    win.loadFile(path.join(__dirname, '../../renderer/company-picker/index.html'));
  });
}

module.exports = { pickCompany };
