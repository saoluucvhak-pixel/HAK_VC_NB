'use strict';
const { fromMainFrame } = require('./lifecycle');
/**
 * Màn "Chọn công ty" lúc mở app: liệt kê các công ty có dữ liệu trên máy (kèm thư mục đã lưu khi cấp phép) để người dùng chọn công ty làm việc.
 * Trả { action:'open', mst } | { action:'new' } | null (đóng cửa sổ).
 */
const path = require('node:path');

function pickCompany({ BrowserWindow, ipcMain, items, relink, remove, title = 'Chọn công ty làm việc', note = '' }) {
  return new Promise((resolve) => {
    const win = new BrowserWindow({ width: 720, height: 560, resizable: false, minimizable: false, maximizable: false, autoHideMenuBar: true, title, backgroundColor: '#F5F7FA',
      icon: path.join(__dirname, `../../build/icon.${process.platform === 'win32' ? 'ico' : 'png'}`),
      webPreferences: { preload: path.join(__dirname, 'company-picker-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
    win.removeMenu();
    let result = null;
    let relinking = false;
    const own = (e) => fromMainFrame(e, win);
    ipcMain.handle('companyPicker:list', (e) => (own(e) ? { items, note } : null));
    ipcMain.handle('companyPicker:choose', (e, choice) => {
      if (!own(e) || !choice || relinking) return false;
      if (choice.action === 'new') result = { action: 'new' };
      else if (choice.action === 'open' && items.some((i) => i.mst === choice.mst)) result = { action: 'open', mst: choice.mst };
      else return false;
      setImmediate(() => win.close());
      return true;
    });
    // "Tìm lại thư mục": main chọn thư mục + kiểm; trả dòng đã cập nhật
    ipcMain.handle('companyPicker:relink', async (e, mst) => {
      if (!own(e) || !relink || !items.some((i) => i.mst === mst)) return { ok: false, message: 'Không hợp lệ.' };
      if (relinking) return { ok: false, message: 'Đang tìm thư mục dữ liệu.' };
      relinking = true;
      try {
        const assertCaller = () => { if (!own(e)) throw new Error('Cửa sổ chọn công ty đã đóng.'); };
        const row = await relink(mst, assertCaller);
        if (!row) return { ok: false };
        const item = items.find((i) => i.mst === mst);
        Object.assign(item, row);
        return { ok: true, item };
      } catch (err) { return { ok: false, message: err.message }; }
      finally { relinking = false; }
    });
    ipcMain.handle('companyPicker:remove', async (e, mst) => {
      if (!own(e) || !remove || !items.some((i) => i.mst === mst)) return { ok: false, message: 'Không hợp lệ.' };
      if (relinking) return { ok: false, message: 'Đang xử lý thao tác thư mục.' };
      relinking = true;
      try {
        const assertCaller = () => { if (!own(e)) throw new Error('Cửa sổ chọn công ty đã đóng.'); };
        await remove(mst, assertCaller);
        const idx = items.findIndex((i) => i.mst === mst);
        if (idx >= 0) items.splice(idx, 1);
        return { ok: true, mst };
      } catch (err) { return { ok: false, message: err.message }; }
      finally { relinking = false; }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.once('ready-to-show', () => win.show());
    win.on('closed', () => {
      ipcMain.removeHandler('companyPicker:list');
      ipcMain.removeHandler('companyPicker:choose');
      ipcMain.removeHandler('companyPicker:relink');
      ipcMain.removeHandler('companyPicker:remove');
      resolve(result);
    });
    win.loadFile(path.join(__dirname, '../../renderer/company-picker/index.html'));
  });
}

module.exports = { pickCompany };
