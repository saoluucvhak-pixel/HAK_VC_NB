'use strict';
const { fromMainFrame } = require('./lifecycle');
/**
 * Cổng cấp phép HAK v4 của Electron main: kiểm giấy phép đã lưu trước khi mở dữ liệu / cửa sổ làm việc; thiếu hoặc sai thì mở màn kích hoạt.
 * Khóa riêng X25519 của phiên chỉ nằm trong tiến trình main; giao diện chỉ nhận mã yêu cầu và kết quả đúng/sai.
 */
const path = require('node:path');
const fs = require('node:fs');
const { LicenseManager } = require('../licensing/manager');
const { LicenseStore } = require('../licensing/store');
const { loadOfficialIssuerKey } = require('../licensing/issuerKey');
const { parseCompany } = require('../licensing/company');
const { currentMachine } = require('../licensing/machineId');
const { MAX_FILE_BYTES } = require('../licensing/protocol');
const { DISPLAY_NAME } = require('../licensing/product');

/**
 * Chính sách KIỂM THỬ (khóa thử + lưu không mã hóa + đổi thư mục lưu). Chỉ có hiệu lực khi:
 *  - bản CHƯA đóng gói có biến DGVC_LICENSE_TEST_KEY (chạy test tự động), hoặc
 *  - bản đóng gói dành riêng cho nghiệm thu Windows có file main/licensing/qa-policy.json (do CI sinh, bị .gitignore, KHÔNG có trong bản phát hành).
 * Bản phát hành bỏ qua mọi biến môi trường kiểm thử và luôn dùng khóa HAK chính thức + DPAPI.
 */
function qaPolicy(app) {
  try {
    const file = path.join(__dirname, '../licensing/qa-policy.json');
    if (fs.existsSync(file)) { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (typeof j.publicKey === 'string') return { publicKey: j.publicKey }; }
  } catch { /* file hỏng = coi như không có QA */ }
  if (!app.isPackaged && process.env.DGVC_LICENSE_TEST_KEY) return { publicKey: process.env.DGVC_LICENSE_TEST_KEY };
  return null;
}

/** Bộ bảo vệ dữ liệu: Windows = DPAPI (safeStorage, theo tài khoản Windows). Hệ khác chỉ được dùng khi chạy thử (chưa đóng gói). */
function makeProtector(app, safeStorage) {
  if (qaPolicy(app)) return { protect: (b) => Buffer.from(b), unprotect: (b) => Buffer.from(b) };
  if (safeStorage.isEncryptionAvailable()) return { protect: (b) => safeStorage.encryptString(b.toString('utf8')), unprotect: (b) => Buffer.from(safeStorage.decryptString(b), 'utf8') };
  if (process.platform === 'win32' || app.isPackaged) throw new Error('Hệ điều hành không cung cấp vùng lưu trữ được bảo vệ cho giấy phép.');
  return { protect: (b) => Buffer.from(b), unprotect: (b) => Buffer.from(b) };
}

/** Thư mục lưu giấy phép. Bản đóng gói luôn dùng %LOCALAPPDATA%\HAK\DGVC để Setup và app dùng chung; chỉ chính sách kiểm thử mới đổi hướng được. */
function licenseDir(app) {
  if (qaPolicy(app) && process.env.DGVC_LICENSE_DIR) return process.env.DGVC_LICENSE_DIR;
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'HAK', 'DGVC');
  return path.join(app.getPath('userData'), 'license');
}

/** Khóa người cấp: luôn là khóa HAK chính thức, trừ khi đang ở chính sách kiểm thử (xem qaPolicy). */
function issuerKey(app) {
  const qa = qaPolicy(app);
  return qa ? qa.publicKey : loadOfficialIssuerKey();
}

function createGate({ app, BrowserWindow, ipcMain, dialog, safeStorage, clipboard, clockAnchor = null, log = () => {} }) {
  const protector = makeProtector(app, safeStorage);
  const rootDir = licenseDir(app);
  const store = new LicenseStore(rootDir, protector, { clockAnchor });
  const manager = new LicenseManager({ issuerKey: issuerKey(app), store, clockStore: store, machine: currentMachine, parseConfig: parseCompany });
  // Kho giấy phép theo công ty (mỗi mã số thuế một ô) để đổi công ty lúc mở app không phải xin cấp phép lại khi giấy phép còn hạn
  const archiveStore = (mst) => new LicenseStore(path.join(rootDir, 'licenses', String(mst).replace(/\D/g, '')), protector, { clockDir: rootDir });
  const archiveManager = (mst) => new LicenseManager({ issuerKey: issuerKey(app), store: archiveStore(mst), clockStore: store, machine: currentMachine, parseConfig: parseCompany });
  let locked = false;

  /** Mở màn kích hoạt, trả true khi đã nạp file hợp lệ (cửa sổ tự đóng), false khi người dùng đóng. */
  function activate(reason, accept, beforeImport, expiredRecovery, code) {
    return new Promise((resolve) => {
      const info = manager.begin();
      const win = new BrowserWindow({ width: 600, height: 560, resizable: false, minimizable: false, maximizable: false, autoHideMenuBar: true, title: `Kích hoạt ${DISPLAY_NAME}`, backgroundColor: '#F5F7FA',
        icon: path.join(__dirname, `../../build/icon.${process.platform === 'win32' ? 'ico' : 'png'}`),
        webPreferences: { preload: path.join(__dirname, 'activation-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
      win.removeMenu();
      let done = false;
      let importing = false;
      let recovering = false;
      const own = (e) => fromMainFrame(e, win);
      const handlers = {
        'license:begin': (e) => { if (!own(e)) return null; return { ...info, name: DISPLAY_NAME, reason, code: code || '', expiredRecovery: !!expiredRecovery?.available() }; },
        'license:copy': (e) => { if (!own(e)) return { ok: false }; try { clipboard.writeText(info.request); return { ok: true }; } catch { return { ok: false }; } },
        'license:confirm': (e, text) => {
          if (!own(e) || importing || done) return { ok: false, message: 'Không hợp lệ.' };
          try { manager.confirmResponse(text); return { ok: true }; } catch (err) { return { ok: false, message: err.message, code: err.code || '' }; }
        },
        'license:expiredRecovery': async (event, action, payload) => {
          const assertCaller = () => {
            if (!own(event) || importing || done || !expiredRecovery) throw new Error('Không có phiên khôi phục hợp lệ.');
          };
          if (recovering) return { ok: false, message: 'Đang xử lý yêu cầu khôi phục.' };
          recovering = true;
          try {
            assertCaller();
            return { ok: true, ...await expiredRecovery.run(action, payload || {}, assertCaller) };
          } catch (error) { return { ok: false, message: error.message }; }
          finally { recovering = false; }
        },
        'license:import': async (e) => {
          if (!own(e) || importing || recovering || done) return { ok: false, message: 'Không thể nạp file lúc này.' };
          importing = true;
          try {
            const pick = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'Cài đặt HAK (*.haksetup)', extensions: ['haksetup'] }] });
            if (!own(e) || pick.canceled || !pick.filePaths[0]) return { ok: false };
            const size = fs.statSync(pick.filePaths[0]).size;
            if (size <= 0 || size > MAX_FILE_BYTES) return { ok: false, message: 'File .haksetup có độ dài không hợp lệ.' };
            const bytes = fs.readFileSync(pick.filePaths[0]);
            const authorized = beforeImport ? await beforeImport(manager.previewFile(bytes)) : null;
            if (!own(e)) return { ok: false };
            manager.importFile(bytes, { accept: (company, opened) => { accept?.(company, opened); authorized?.(); } });
            try { const c = manager.company(); const rec = manager.store.load(); if (c && rec) archiveStore(c.mstKey).save(rec.session, rec.authorization); } catch (e) { log('license-archive', e.message); }
            done = true;
            setTimeout(() => { if (!win.isDestroyed()) win.close(); }, 600);
            return { ok: true };
          } catch (err) { log('license-import', err.message); return { ok: false, message: err.message, code: err.code || '' }; }
          finally { importing = false; }
        }
      };
      const closeNow = (e) => { if (own(e)) win.close(); };
      for (const [ch, fn] of Object.entries(handlers)) ipcMain.handle(ch, fn);
      ipcMain.on('license:close', closeNow);
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', (e) => e.preventDefault());
      win.once('ready-to-show', () => win.show());
      win.on('closed', () => {
        for (const ch of Object.keys(handlers)) ipcMain.removeHandler(ch);
        ipcMain.removeListener('license:close', closeNow);
        manager.pending = null; manager.approved = false;
        resolve(done);
      });
      win.loadFile(path.join(__dirname, '../../renderer/activation/index.html'));
    });
  }

  return {
    manager,
    /** Mỗi lần chạy: kiểm lại giấy phép; không đạt thì bắt kích hoạt. true = được mở app. */
    async ensure(beforeImport, expiredRecovery) {
      const r = manager.check();
      if (r.ok) return true;
      log('license-check', r.code, r.message);
      return activate(r.code === 'LICENSE_MISSING' ? null : r.message, null, beforeImport, r.code === 'LICENSE_EXPIRED' ? expiredRecovery : undefined, r.code);
    },
    /** Chế độ do Setup gọi: luôn tạo yêu cầu MỚI (cài lại cần phê duyệt lại), dù máy đã có giấy phép. */
    enrollInstall(accept, beforeImport) { return activate('Cài đặt cần phê duyệt của HAK: gửi mã yêu cầu bên dưới cho HAK rồi nạp phản hồi.', accept, beforeImport); },
    /** Kích hoạt lại với lý do rõ (vd giấy phép không khớp công ty của dữ liệu); `accept(company)` có thể từ chối file trước khi lưu. */
    reactivate(reason, accept, beforeImport, expiredRecovery, code) { return activate(reason, accept, beforeImport, expiredRecovery, code); },
    /** Lưu giấy phép đang dùng (đã hợp lệ) vào kho theo công ty; gọi sau mỗi lần kích hoạt / mở app. */
    archiveCurrent() {
      const c = manager.company(); if (!c) return false;
      const rec = manager.store.load(); if (!rec) return false;
      archiveStore(c.mstKey).save(rec.session, rec.authorization); return true;
    },
    /** Giấy phép đã lưu của công ty `mst` còn dùng được không: { ok, expiresAt, message }. */
    archived(mst) { try { const r = archiveManager(mst).check(); return r.ok ? { ok: true, expiresAt: r.expiresAt } : { ok: false, message: r.message }; } catch (e) { return { ok: false, message: e.message }; } },
    /** Chuyển giấy phép đang dùng sang giấy phép đã lưu của công ty `mst` (cần còn hạn). */
    useArchived(mst) {
      const a = archiveManager(mst); const r = a.check();
      if (!r.ok) return false;
      const rec = a.store.load(); manager.store.save(rec.session, rec.authorization);
      return manager.check().ok && manager.company().mstKey === String(mst).replace(/\D/g, '');
    },
    /** Thông tin công ty (đã kiểm tra) của giấy phép đang dùng, hoặc null. */
    company: () => manager.company(),
    /** Dùng ở mỗi lệnh API: hết hạn / bị đổi máy giữa chừng thì khóa ngay. */
    stillValid: () => manager.stillValid(),
    /** Chặn một lần: báo người dùng rồi thoát. */
    lockOut(why) {
      if (locked) return; locked = true;
      dialog.showErrorBox('Giấy phép không còn hiệu lực', `${why || 'Cần kích hoạt lại.'}\n\nPhần mềm sẽ đóng. Mở lại để kích hoạt; dữ liệu đã lưu không bị ảnh hưởng.`);
      app.quit();
    }
  };
}

module.exports = { createGate, licenseDir };
