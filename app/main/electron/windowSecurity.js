'use strict';
/**
 * Bảo mật cửa sổ Electron — gom một chỗ để main.js, bộ in PDF và cửa sổ in dùng chung (không đổi hành vi cũ, chỉ thêm khóa quyền).
 *  - lockWebContents: chặn mở cửa sổ mới, chặn điều hướng, chặn <webview>.
 *  - lockSessionPermissions: từ chối MỌI yêu cầu quyền (camera, micro, vị trí, thông báo…) — app offline không cần quyền nào.
 */
function lockWebContents(wc) {
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('will-attach-webview', (e) => e.preventDefault());
}

function lockSessionPermissions(session) {
  session.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
}

/** Khóa mọi webContents được tạo về sau (kể cả cửa sổ cổng cấp phép, cửa sổ ẩn) khỏi <webview>; gọi một lần sau app.whenReady. */
function lockAllWebContents(app) {
  app.on('web-contents-created', (_e, wc) => { wc.on('will-attach-webview', (ev) => ev.preventDefault()); });
}

module.exports = { lockWebContents, lockSessionPermissions, lockAllWebContents };
