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

function createLicenseUpdate({ ipcMain, dialog, clipboard, getWindow, tasks, manager, checkCompany, afterImport, onArchived = () => {}, assertAdmin, requireInstallAdmin, log = () => {} }) {
  let request = null;
  let busy = false;
  const fromApp = (e) => fromMainFrame(e, getWindow());
  const fail = (err) => ({ ok: false, message: err.message, code: err.code });
  const guard = (e, token) => {
    if (!fromApp(e)) throw new Error('Không hợp lệ.');
    if (assertAdmin) assertAdmin(token);
  };
  const handlers = {
    'licenseUpdate:begin': (e, token) => {
      guard(e, token);
      request = manager.begin();
      return { ok: true, ...request };
    },
    'licenseUpdate:copy': (e, token) => {
      guard(e, token);
      if (!request) return { ok: false };
      try { clipboard.writeText(request.request); return { ok: true }; } catch { return { ok: false }; }
    },
    'licenseUpdate:confirm': (e, token, text) => {
      guard(e, token);
      manager.confirmResponse(String(text || '').slice(0, 512));
      return { ok: true };
    },
    'licenseUpdate:importFile': async (e, token) => {
      guard(e, token);
      if (busy) return { ok: false, message: 'Đang nhập giấy phép khác.' };
      busy = true;
      let prevRec = null;
      let replaced = false;
      try {
        const consume = requireInstallAdmin ? await requireInstallAdmin('license.renew') : null;
        guard(e, token);
        const pick = await dialog.showOpenDialog(getWindow(), { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'Cài đặt HAK (*.haksetup)', extensions: ['haksetup'] }] });
        if (!fromApp(e) || pick.canceled || !pick.filePaths[0]) return { ok: false };
        if (consume) consume('license.renew');
        const size = fs.statSync(pick.filePaths[0]).size;
        if (size <= 0 || size > MAX_FILE_BYTES) return { ok: false, message: 'File .haksetup có độ dài không hợp lệ.' };
        try { prevRec = manager.store.load(); } catch { prevRec = null; }
        const opened = manager.importFile(fs.readFileSync(pick.filePaths[0]), { accept: (company) => { const why = checkCompany(company); if (why) throw new LicenseError(why, 'LICENSE_COMPANY_MISMATCH'); } });
        replaced = true;
        request = null;
        const result = await afterImport(opened.config);
        onArchived(opened.config);
        return { ok: true, expiresAt: opened.expiresAt, ...result };
      } catch (err) {
        if (replaced && prevRec) {
          try {
            manager.store.save(prevRec.session, prevRec.authorization);
            manager.check();
            onArchived(manager.company());
          } catch { /* giữ nguyên hiện trạng tốt nhất */ }
        }
        log('license-update', err.message);
        return fail(err);
      } finally { busy = false; }
    },
  };
  for (const [ch, fn] of Object.entries(handlers)) {
    ipcMain.handle(ch, (event, ...args) => {
      if (tasks?.draining) return { ok: false, message: 'Đang đóng phiên làm việc.' };
      const run = async () => {
        try { return await fn(event, ...args); }
        catch (err) { return fail(err); }
      };
      return tasks ? tasks.track(ch, run) : run();
    });
  }
}

module.exports = { createLicenseUpdate };
