'use strict';
const { fromMainFrame } = require('./lifecycle');
/**
 * "Sửa thông tin pháp lý" = ĐỀ NGHỊ CẬP NHẬT TỪ GIẤY PHÉP: thông tin pháp lý (tên, MST, địa chỉ, SĐT, nhà máy) chỉ đổi khi HAK sửa ở CapPhep và cấp lại
 * mã HAKA4 + file .haksetup. Luồng: begin (yêu cầu HAK4. mới) → confirm (HAKA4) → importFile (.haksetup: đúng yêu cầu chờ, đúng máy, còn hạn,
 * CÙNG mã số thuế với dữ liệu) → lưu giấy phép mới → app lấy thông tin pháp lý theo giấy phép mới. Cũng dùng để gia hạn giấy phép trước khi hết hạn.
 * Khóa riêng của phiên ở lại tiến trình main; chỉ cửa sổ làm việc gọi được các kênh này.
 */
const fs = require('node:fs');
const { MAX_FILE_BYTES, LicenseError } = require('../licensing/protocol');

function createLicenseUpdate({ ipcMain, dialog, clipboard, getWindow, tasks, manager, checkCompany, afterImport, log = () => {} }) {
  let request = null;
  const fromApp = (e) => fromMainFrame(e, getWindow());
  const fail = (err) => ({ ok: false, message: err.message });
  const handlers = {
    'licenseUpdate:begin': (e) => { if (!fromApp(e)) return fail(new Error('Không hợp lệ.')); request = manager.begin(); return { ok: true, ...request }; },
    'licenseUpdate:copy': (e) => { if (!fromApp(e) || !request) return { ok: false }; try { clipboard.writeText(request.request); return { ok: true }; } catch { return { ok: false }; } },
    'licenseUpdate:confirm': (e, text) => { if (!fromApp(e)) return fail(new Error('Không hợp lệ.')); try { manager.confirmResponse(String(text || '').slice(0, 512)); return { ok: true }; } catch (err) { return fail(err); } },
    'licenseUpdate:importFile': async (e) => {
      if (!fromApp(e)) return fail(new Error('Không hợp lệ.'));
      const pick = await dialog.showOpenDialog(getWindow(), { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'Cài đặt HAK (*.haksetup)', extensions: ['haksetup'] }] });
      if (!fromApp(e) || pick.canceled || !pick.filePaths[0]) return { ok: false };
      try {
        const size = fs.statSync(pick.filePaths[0]).size;
        if (size <= 0 || size > MAX_FILE_BYTES) return { ok: false, message: 'File .haksetup có độ dài không hợp lệ.' };
        const opened = manager.importFile(fs.readFileSync(pick.filePaths[0]), { accept: (company) => { const why = checkCompany(company); if (why) throw new LicenseError(why, 'LICENSE_COMPANY_MISMATCH'); } });
        request = null;
        const result = await afterImport(opened.config);
        return { ok: true, expiresAt: opened.expiresAt, ...result };
      } catch (err) { log('license-update', err.message); return fail(err); }
    }
  };
  for (const [ch, fn] of Object.entries(handlers)) {
    ipcMain.handle(ch, (event, ...args) => {
      if (tasks?.draining) return { ok: false, message: 'Đang đóng phiên làm việc.' };
      const run = () => fn(event, ...args);
      return tasks ? tasks.track(ch, run) : run();
    });
  }
}

module.exports = { createLicenseUpdate };
