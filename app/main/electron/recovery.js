'use strict';
const { fromMainFrame } = require('./lifecycle');
/**
 * Khôi phục mật khẩu quản trị BẰNG GIẤY PHÉP HAK (cùng bộ xác minh HAK v4 của cổng cấp phép):
 *   begin → yêu cầu HAK4. mới (nonce + X25519 mới, thay yêu cầu chờ cũ) → confirm (HAKA4) → verifyFile (.haksetup, đúng mã app + máy + yêu cầu chờ + còn hạn)
 *   → ticket MỘT LẦN (10 phút) → router 'auth.resetByLicense' tiêu thụ ticket rồi đặt mật khẩu mới. KHÔNG ghi đè giấy phép đang dùng.
 * Khóa riêng của phiên ở lại tiến trình main; chỉ cửa sổ làm việc (webContents đã đăng ký) gọi được các kênh này.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const { LicenseManager } = require('../licensing/manager');
const { parseCompany } = require('../licensing/company');
const { MAX_FILE_BYTES, LicenseError } = require('../licensing/protocol');

const TICKET_MS = 10 * 60 * 1000;

function createRecovery({ ipcMain, dialog, clipboard, getWindow, tasks, issuerKey, machine, now = () => Date.now(), log = () => {}, parseConfig = parseCompany, checkCompany = () => null }) {
  const mgr = new LicenseManager({ parseConfig, issuerKey, store: { load: () => null, save() { throw new Error('khôi phục mật khẩu không được ghi giấy phép'); } }, machine, now });
  let request = null; let ticket = null;
  let committing = false;
  const fromApp = (e) => fromMainFrame(e, getWindow());
  const fail = (err) => ({ ok: false, message: err.message });

  const handlers = {
    'recovery:begin': (e) => { if (!fromApp(e)) return fail(new Error('Không hợp lệ.')); ticket = null; request = mgr.begin(); return { ok: true, ...request }; },
    'recovery:copy': (e) => { if (!fromApp(e) || !request) return { ok: false }; try { clipboard.writeText(request.request); return { ok: true }; } catch { return { ok: false }; } },
    'recovery:confirm': (e, text) => { if (!fromApp(e)) return fail(new Error('Không hợp lệ.')); try { mgr.confirmResponse(String(text || '').slice(0, 512)); return { ok: true }; } catch (err) { return fail(err); } },
    'recovery:verifyFile': async (e) => {
      if (!fromApp(e)) return fail(new Error('Không hợp lệ.'));
      const pick = await dialog.showOpenDialog(getWindow(), { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'Cài đặt HAK (*.haksetup)', extensions: ['haksetup'] }] });
      if (!fromApp(e) || pick.canceled || !pick.filePaths[0]) return { ok: false };
      try {
        const size = fs.statSync(pick.filePaths[0]).size;
        if (size <= 0 || size > MAX_FILE_BYTES) return { ok: false, message: 'File .haksetup có độ dài không hợp lệ.' };
        // đối chiếu mã số thuế trong giấy phép với công ty của dữ liệu trên máy: khác công ty thì không cho khôi phục (giữ yêu cầu chờ để nạp lại file đúng)
        const opened = mgr.verifyFile(fs.readFileSync(pick.filePaths[0]), { accept: (company) => { const why = checkCompany(company); if (why) throw new LicenseError(why, 'LICENSE_COMPANY_MISMATCH'); } });
        ticket = { value: crypto.randomBytes(24).toString('hex'), expires: now() + TICKET_MS, company: opened.config };
        request = null;
        return { ok: true, ticket: ticket.value };
      } catch (err) { log('recovery-verify', err.message); return fail(err); }
    }
  };
  for (const [ch, fn] of Object.entries(handlers)) {
    ipcMain.handle(ch, (event, ...args) => {
      if (committing) return { ok: false, message: 'Đang đặt lại mật khẩu.' };
      if (tasks?.draining) return { ok: false, message: 'Đang đóng phiên làm việc.' };
      const run = () => fn(event, ...args);
      return tasks ? tasks.track(ch, run) : run();
    });
  }

  const valid = (value) => !!(ticket && typeof value === 'string' && /^[0-9a-f]{48}$/.test(value) && crypto.timingSafeEqual(Buffer.from(value, 'hex'), Buffer.from(ticket.value, 'hex')) && now() < ticket.expires);
  const deny = () => { const { AppError } = require('../../shared/errors'); throw new AppError('FORBIDDEN', 'Chưa xác minh giấy phép HAK hoặc phiên khôi phục đã hết hạn. Hãy bấm "Quên mật khẩu quản trị" để tạo yêu cầu mới.'); };

  return {
    async withTicket(value, run) {
      if (committing || !valid(value)) deny();
      committing = true;
      try {
        return await run({ company: ticket.company }, () => { ticket = null; });
      } finally {
        committing = false;
      }
    }
  };
}

module.exports = { createRecovery };
