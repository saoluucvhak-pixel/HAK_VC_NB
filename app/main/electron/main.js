'use strict';
/**
 * Electron main — vỏ cửa sổ Windows của DGVC. MỘT bộ cài cho mọi nhà máy: lần đầu mở chọn đơn vị + thư mục dữ liệu (AppContext.init).
 * Toàn bộ nghiệp vụ nằm ở main/app + main/services (không phụ thuộc Electron); file này chỉ nối IPC, hộp thoại, in / PDF.
 */
const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, screen, safeStorage, clipboard, session } = require('electron');
const { AppContext } = require('../app/AppContext');
const { AppError } = require('../../shared/errors');
const { offerConfigRecovery } = require('./configRecovery');
const { assertSafeOpenPath } = require('../app/openPathPolicy');
const { Router } = require('../api/router');
const { electronPdfRenderer } = require('../reports/pdf');
const { createGate } = require('./licenseGate');
const { createExpiredRecoveryQa } = require('./expiredRecoveryQa');
const { RecoveryQa, recoveryQaKey } = require('./recoveryQa');
const { createRecovery } = require('./recovery');
const { createLicenseUpdate } = require('./licenseUpdate');
const { PRODUCT, DISPLAY_NAME } = require('../licensing/product');
const { LicenseError } = require('../licensing/protocol');
const { formatChange, normalizeMst } = require('../licensing/company');
const { pickCompany } = require('./companyPicker');
const updater = require('../update/updater');
const { fromMainFrame, TaskDrain } = require('./lifecycle');
const { InstallAdmin, verifyWindowsSid } = require('./installAdmin');
const { expiryNotice } = require('../licensing/expiryNotice');
const { withHtmlWindow } = require('./htmlWindow');
const { lockWebContents, lockSessionPermissions, lockAllWebContents } = require('./windowSecurity');
const { launchWindowsUpdate } = require('./selfUpdate');

app.commandLine.appendSwitch('lang', 'vi');
// chạy thử / kiểm thử tự động: tách thư mục cấu hình máy
if (process.env.DGVC_USER_DATA) app.setPath('userData', process.env.DGVC_USER_DATA);
const documentsDir = () => process.env.DGVC_DOCUMENTS || app.getPath('documents');
// Setup và app cùng khóa ghi giấy phép và registry theo bản cài.
const CHOOSE_COMPANY = process.argv.includes('--choose-company'); // menu Tệp → Đổi công ty… khởi động lại app với cờ này
const ENROLL_INSTALL = process.argv.includes('--enroll-install');
// Setup truyền --mode=new (cài mới: công ty theo giấy phép) hoặc --mode=update (cập nhật: đối chiếu mã số thuế với dữ liệu hiện có); thiếu = update (chặt hơn)
const ENROLL_MODE = ((process.argv.find((a) => a.startsWith('--mode=')) || '--mode=update').slice(7) === 'new') ? 'new' : 'update';
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(ENROLL_INSTALL ? 1 : 0); }

let win = null; let ctx = null; let router = null; let gate = null;
let installAdmin = null;
let startupNotices = []; // thông báo hiện sau khi mở cửa sổ (cập nhật thông tin công ty theo giấy phép…)
let startingUp = true; // đang qua cổng cấp phép: đóng màn kích hoạt chưa được coi là thoát app
const logFile = () => path.join(app.getPath('userData'), 'dgvc-main.log');
const LOG_MAX = 2 * 1024 * 1024; // nhật ký quá 2 MB thì đổi tên thành .1 (giữ 1 bản cũ) để không phình mãi
const log = (...a) => {
  try {
    const f = logFile();
    try { if (fs.statSync(f).size > LOG_MAX) fs.renameSync(f, `${f}.1`); } catch { /* chưa có file */ }
    fs.appendFileSync(f, `${new Date().toISOString()} ${a.map((x) => (x && x.stack) || String(x)).join(' ')}\n`);
  } catch { /* bỏ qua */ }
};
// lỗi không bắt được: ghi nhật ký VÀ báo người dùng (tối đa 1 hộp thoại / 30 giây để không dồn dập)
let lastErrorBox = 0;
const reportFatal = (kind, e) => {
  log(kind, e);
  const now = Date.now();
  if (!app.isReady() || now - lastErrorBox < 30000) return;
  lastErrorBox = now;
  dialog.showErrorBox('Lỗi không mong muốn', `${(e && e.message) || String(e)}\n\nChi tiết đã ghi vào nhật ký. Nếu lỗi lặp lại: menu Trợ giúp → Mở thư mục nhật ký, gửi file dgvc-main.log cho ADMIN.`);
};
// cửa sổ giao diện hỏng / treo → cho người dùng tải lại hoặc thoát (trước đây chỉ trắng màn hình)
let recovering = false;
async function offerRecover(why) {
  if (!win || win.isDestroyed() || recovering) return;
  recovering = true;
  const r = await dialog.showMessageBox(win, { type: 'error', buttons: ['Tải lại', 'Thoát'], defaultId: 0, cancelId: 1, title: 'Giao diện gặp sự cố', message: why,
    detail: 'Dữ liệu đã lưu không bị ảnh hưởng. Chọn Tải lại để mở lại giao diện (có thể phải đăng nhập lại).' });
  recovering = false;
  if (win && !win.isDestroyed()) { if (r.response === 0) win.webContents.reload(); else app.quit(); }
}

function host() {
  return {
    openFile: async ({ title, filters } = {}) => { const r = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters: filters || [] }); return r.canceled ? { canceled: true } : { path: r.filePaths[0] }; },
    openFolder: async ({ title } = {}) => { const r = await dialog.showOpenDialog(win, { title, properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? { canceled: true } : { path: r.filePaths[0] }; },
    saveFile: async ({ title, defaultPath, filters } = {}) => { const r = await dialog.showSaveDialog(win, { title, defaultPath: defaultPath ? path.join(app.getPath('documents'), defaultPath) : undefined, filters: filters || [] }); return r.canceled ? { canceled: true } : { path: r.filePath }; },
    openPath: async ({ path: p }) => {
      const safePath = assertSafeOpenPath(p);
      return { ok: !(await shell.openPath(safePath)) };
    },
    print: async ({ html, landscape }) => {
      // HTML lớn: ghi tệp tạm + loadFile (data: URL bị giới hạn ~2 MB); cửa sổ ẩn + tệp tạm luôn được dọn
      return withHtmlWindow(BrowserWindow, html, (w) => new Promise((res) => w.webContents.print({ landscape, printBackground: true }, (ok, reason) => res({ ok, reason }))));
    },
  };
}

function createWindow() {
  // Kích thước tính theo ĐƠN VỊ ĐỘC LẬP THIẾT BỊ (DIP): màn 1366×768 để tỉ lệ 125 % / 150 % chỉ còn 1093 / 910 DIP rộng — minWidth cũ 1280 buộc cửa sổ rộng hơn màn hình.
  const wa = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({ width: Math.min(1440, wa.width), height: Math.min(900, wa.height), minWidth: Math.min(900, wa.width), minHeight: Math.min(520, wa.height), title: 'Đơn giá vận chuyển dăm', backgroundColor: '#F1EFE9', show: false,
    icon: path.join(__dirname, `../../build/icon.${process.platform === 'win32' ? 'ico' : 'png'}`),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
  win.once('ready-to-show', () => win.show());
  lockWebContents(win.webContents);
  win.webContents.on('render-process-gone', (_e, d) => { log('render-process-gone', JSON.stringify(d)); if (d.reason !== 'clean-exit') offerRecover(`Cửa sổ giao diện bị dừng đột ngột (${d.reason}).`); });
  win.webContents.on('did-fail-load', (_e, code, desc, _url, isMain) => { if (isMain && code !== -3) { log('did-fail-load', code, desc); offerRecover(`Không nạp được giao diện (${desc}).`); } }); // -3 = bị hủy do điều hướng, bỏ qua
  win.on('unresponsive', () => { log('unresponsive'); offerRecover('Giao diện không phản hồi.'); });
  win.loadFile(path.join(__dirname, '../../renderer/index.html'));
}

/** Thông báo cho người dùng khi thông tin công ty trong dữ liệu đổi theo giấy phép (nhận mã số thuế lần đầu / cùng MST đổi tên, địa chỉ, SĐT…). */
function companyNotice(b) {
  const lines = b.changes.map(formatChange);
  const intro = b.adoptedTaxCode
    ? 'Dữ liệu của công ty này trước đó chưa có mã số thuế; phần mềm đã ghi mã số thuế theo giấy phép HAK.'
    : 'Thông tin công ty trong giấy phép HAK khác dữ liệu trên máy; phần mềm đã cập nhật theo giấy phép.';
  return { type: 'info', title: 'Thông tin công ty đã cập nhật theo giấy phép', message: 'Đã cập nhật thông tin công ty theo giấy phép HAK.', detail: `${intro}\n\n${lines.join('\n')}\n\nMuốn đổi các thông tin này: nhờ HAK sửa ở CapPhep và cấp lại giấy phép.` };
}

/** Setup gọi: xin kích hoạt. Cập nhật → giấy phép phải cùng mã số thuế với dữ liệu hiện có; Cài mới → công ty theo giấy phép (dữ liệu của công ty khác được tách khỏi bản cài, không xóa). */
async function enrollForSetup() {
  const probe = new AppContext({ configFile: path.join(app.getPath('userData'), 'dgvc-config.json') });
  const cfg = probe.readConfig();
  const binding = cfg.licenseBinding;
  const assertSetupContext = () => assertInstallProfile(probe, cfg);
  const accept = ENROLL_MODE === 'update' && binding && binding.mst
    ? (company) => { if (company.mstKey !== binding.mst) throw new LicenseError(`Cập nhật phải dùng giấy phép của công ty đang có dữ liệu trên máy: "${binding.name}" (MST ${binding.mst}). Giấy phép này cấp cho "${company.TenCty}" (MST ${company.MST}). Nếu muốn dùng cho công ty mới, chọn "Cài mới".`, 'LICENSE_COMPANY_MISMATCH'); }
    : ENROLL_MODE === 'new' && binding && binding.mst
      // Cài mới cho công ty KHÁC với dữ liệu hiện có: HỎI XÁC NHẬN trước (chưa lưu giấy phép) — dữ liệu cũ chỉ được tách, không xóa
      ? (company) => {
        if (company.mstKey === binding.mst) return;
        const r = dialog.showMessageBoxSync({ type: 'warning', buttons: ['Tiếp tục cài mới', 'Hủy'], defaultId: 1, cancelId: 1, title: 'Cài mới cho công ty khác',
          message: `Dữ liệu hiện tại thuộc "${binding.name}" (MST ${binding.mst}). Cài mới cho "${company.TenCty}" (MST ${company.MST}) sẽ tách dữ liệu cũ khỏi phần mềm. Tiếp tục?`,
          detail: `Dữ liệu cũ KHÔNG bị xóa: vẫn nằm trong thư mục ${binding.dataFolder || '(thư mục dữ liệu cũ)'}. Muốn dùng lại sau này, cài bản cập nhật bằng giấy phép của "${binding.name}" rồi chọn "Dùng thư mục dữ liệu có sẵn".` });
        if (r !== 0) throw new LicenseError(`Đã hủy cài mới: giữ nguyên dữ liệu của "${binding.name}" (MST ${binding.mst}). Chọn "Cập nhật" nếu giấy phép này thuộc công ty đó, hoặc nạp giấy phép của công ty đang có dữ liệu.`, 'LICENSE_CANCELLED');
      }
      : undefined;
  const authorize = ENROLL_MODE === 'new' && installAdmin && (cfg.dataFolder || binding?.mst)
    ? (company) => authorizeCompanyChange(company, binding?.mst, assertSetupContext)
    : undefined;
  if (!(await gate.enrollInstall(accept, authorize))) return false;
  assertSetupContext();
  const lic = gate.company();
  if (ENROLL_MODE === 'new' && binding && binding.mst && lic && binding.mst !== lic.mstKey) {
    // cài mới cho công ty khác: gỡ liên kết dữ liệu cũ (thư mục dữ liệu giữ nguyên trên đĩa) để lần mở đầu tạo dữ liệu theo giấy phép mới
    fs.copyFileSync(probe.configFile, `${probe.configFile}.${new Date().toISOString().replace(/[:.]/g, '-')}.bak`, fs.constants.COPYFILE_EXCL);
    probe.detachData();
    log('install-new-detached', binding.mst, '→', lic.mstKey, binding.dataFolder);
  }
  return true;
}

const dateVi = (sec) => new Date(sec * 1000).toLocaleDateString('vi-VN');

/**
 * Chọn công ty làm việc lúc mở app (khi máy có ≥ 2 công ty có dữ liệu, hoặc người dùng chọn "Đổi công ty…").
 * Mỗi công ty nhớ thư mục dữ liệu đã lưu khi cấp phép; giấy phép của công ty được lưu riêng nên còn hạn thì mở ngay, hết hạn / chưa có thì xin nạp.
 * Trả false khi người dùng thoát; true khi đã đặt xong công ty (hoặc đã tách dữ liệu để tạo mới theo giấy phép vừa nạp).
 */
async function chooseCompany(force, expiredRecovery) {
  let list = ctx.companies();
  if (!force && list.length < 2) return true;
  for (;;) {
    list = ctx.companies();
    const cur = gate.company(); const exp = (gate.manager.check() || {}).expiresAt;
    const items = list.map((c) => { const same = !!cur && cur.mstKey === c.mst; const a = same ? { ok: true, expiresAt: exp } : gate.archived(c.mst);
      return { mst: c.mst, name: c.name, dataFolder: c.dataFolder, exists: c.exists, current: same, license: a.ok ? 'ok' : 'need', expires: a.ok ? dateVi(a.expiresAt) : '' }; });
    const relink = async (mst, assertCaller) => {
      const consume = await installStepUp('company.relink');
      const r = await dialog.showOpenDialog({ title: 'Chọn thư mục dữ liệu DGVC của công ty', properties: ['openDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null;
      assertCaller();
      consume('company.relink');
      const c = ctx.relinkCompany(mst, r.filePaths[0]);
      const a = gate.archived(mst); const same = !!gate.company() && gate.company().mstKey === mst;
      return { dataFolder: c.dataFolder, exists: c.exists, license: same || a.ok ? 'ok' : 'need', expires: a.ok ? dateVi(a.expiresAt) : (same ? dateVi(exp) : '') };
    };
    const remove = async (mst, assertCaller) => {
      const consume = await installStepUp('company.remove');
      assertCaller();
      consume('company.remove');
      log('install-admin', 'company.remove', mst);
      return ctx.removeCompany(mst);
    };
    const pick = await pickCompany({ BrowserWindow, ipcMain, items, relink, remove });
    if (!pick) return false;
    if (pick.action === 'new') {
      if (!(await gate.reactivate('Nạp giấy phép của công ty muốn thêm. Dữ liệu của công ty khác trên máy được giữ nguyên.', null,
        async () => {
          const consume = await installStepUp('company.add');
          return () => consume('company.add');
        }))) continue;
      const c = gate.company(); gate.archiveCurrent();
      const have = ctx.companies().find((x) => x.mst === c.mstKey && x.exists);
      if (have) { ctx.selectCompany(have.mst); startupNotices.push({ type: 'info', title: 'Công ty đã có dữ liệu', message: `"${have.name}" đã có dữ liệu trên máy nên phần mềm mở dữ liệu đó.`, detail: `Thư mục: ${have.dataFolder}` }); }
      else ctx.detachData();   // chưa có dữ liệu → màn khởi tạo theo đúng giấy phép vừa nạp (công ty cố định, chọn thư mục lưu)
      log('install-admin', 'company.add');
      return true;
    }
    const target = list.find((c) => c.mst === pick.mst);
    if (!cur || cur.mstKey !== target.mst) {
      if (!gate.useArchived(target.mst)) {
        const accept = (company) => { if (company.mstKey !== target.mst) throw new LicenseError(`Giấy phép này cấp cho "${company.TenCty}" (MST ${company.MST}), không phải "${target.name}" (MST ${target.mst}).`, 'LICENSE_COMPANY_MISMATCH'); };
        if (!(await gate.reactivate(`Giấy phép của "${target.name}" (MST ${target.mst}) đã hết hạn hoặc chưa có trên máy này. Nạp giấy phép mới để mở dữ liệu của công ty.`, accept, undefined, expiredRecovery))) continue;
        gate.archiveCurrent();
      }
    }
    ctx.selectCompany(target.mst);
    return true;
  }
}

const tasks = new TaskDrain();
let closing = false;
let allowQuit = false;

function assertInstallContext() {
  if (tasks.draining || router?.restoring || !ctx || !gate.stillValid()) throw new Error('Phiên làm việc đang đóng hoặc giấy phép đã hết hiệu lực.');
}

function installStepUp(purpose) {
  if (!installAdmin) return assertInstallContext;
  return installAdmin.stepUp(purpose, assertInstallContext);
}

function assertInstallProfile(probe, original) {
  const current = probe.readConfig();
  if (tasks.draining || current.dataFolder !== original.dataFolder || current.licenseBinding?.mst !== original.licenseBinding?.mst) {
    throw new Error('Hồ sơ bản cài đã thay đổi. Hãy thử lại.');
  }
}

async function authorizeCompanyChange(company, owner, assertContext) {
  assertContext();
  if (!installAdmin || company.mstKey === owner) return assertContext;
  const consume = await installAdmin.stepUp('company.change', assertContext);
  return () => consume('company.change');
}

function registerInstallAdminIpc() {
  if (!installAdmin) return;
  function isFreshInstall() {
    const config = ctx.readConfig();
    return !ctx.store && !config.dataFolder && !config.licenseBinding && !ctx.companies().length;
  }
  ipcMain.handle('installAdmin:setup', (event, enroll) => tasks.track('installAdmin:setup', async () => {
    try {
      const assertSetup = () => {
        assertInstallContext();
        if (!fromMainFrame(event, win) || !isFreshInstall()) throw new Error('Đăng ký từ Cài đặt → Đăng nhập khi đã có hồ sơ công ty.');
      };
      assertInstallContext();
      if (!fromMainFrame(event, win)) throw new Error('Cửa sổ khởi tạo đã thay đổi.');
      if (!isFreshInstall() && enroll !== true) return { ok: true, eligible: false };
      assertSetup();
      if (enroll === true) {
        await installAdmin.enroll(assertSetup);
        log('install-admin', 'enrolled during first setup');
      }
      return { ok: true, eligible: true, ...installAdmin.status() };
    } catch (error) { return { ok: false, message: error.message }; }
  }));
  for (const [action, run] of Object.entries({
    status: async () => installAdmin.status(),
    enroll: async (assertSession, auth, token, password) => {
      const approved = await auth.verifyInstallBootstrap(token, password);
      await installAdmin.enroll(() => {
        assertSession();
        if (approved && auth.recoveryTarget(approved.name).version !== approved.version) {
          throw new Error('Mật khẩu quản trị hồ sơ đã thay đổi. Xác thực lại trước khi đăng ký.');
        }
      });
      log('install-admin', 'enrolled');
      return { enrolled: true };
    },
  })) {
    ipcMain.handle(`installAdmin:${action}`, (event, token, password) => tasks.track(`installAdmin:${action}`, async () => {
      try {
        const auth = ctx?.svc?.auth;
        const assertSession = () => {
          assertInstallContext();
          if (!fromMainFrame(event, win) || !auth || auth !== ctx.svc?.auth || auth.check(token).user.role !== 'ADMIN') {
            throw new Error('Cần đăng nhập bằng tài khoản quản trị hồ sơ.');
          }
        };
        assertSession();
        return { ok: true, ...await run(assertSession, auth, token, password) };
      } catch (error) { return { ok: false, message: error.message }; }
    }));
  }
}

async function closeForTransition(afterClose) {
  if (closing) return;
  closing = true;
  try {
    await tasks.drain();
    if (ctx?.store) await ctx.store.queue;
    if (ctx) ctx.close();
    allowQuit = true;
    if (afterClose) await afterClose();
    app.quit();
  } catch (error) {
    log('close-transition', error);
    closing = tasks.draining;
    dialog.showErrorBox('Không thể đóng dữ liệu an toàn', error.message);
    if (allowQuit) app.quit();
  }
}

let updating = false;
let switchingCompany = false;

/** Cập nhật phiên bản từ GitHub Releases: hỏi → tải (kiểm SHA-256) → đóng app → chạy bộ cài im lặng (giữ dữ liệu + giấy phép) → bộ cài mở lại app. */
async function updateFlow({ silent }) {
  if (updating || closing || tasks.draining) return;
  if (!app.isPackaged && !process.env.DGVC_UPDATE_TEST) { if (!silent) dialog.showMessageBox(win, { type: 'info', title: 'Cập nhật', message: 'Chỉ bản đã cài mới tự cập nhật.' }); return; }
  updating = true;
  try {
    const r = await tasks.track('app.update.check', () => updater.checkForUpdate({ currentVersion: app.getVersion() }));
    if (closing || tasks.draining) return;
    if (!r.available) { if (!silent) dialog.showMessageBox(win, { type: 'info', title: 'Cập nhật', message: `Đang dùng bản mới nhất (${app.getVersion()}).` }); return; }
    const ask = await dialog.showMessageBox(win, { type: 'question', buttons: ['Tải và cài đặt', 'Để sau'], defaultId: 0, cancelId: 1, title: 'Có bản cập nhật',
      message: `Có phiên bản ${r.latest} (đang dùng ${r.current}).`, detail: `${r.release.notes ? `${r.release.notes.slice(0, 600)}\n\n` : ''}Dữ liệu và giấy phép được giữ nguyên. Bộ cài ${(r.release.setup.size / 1048576).toFixed(0)} MB, chưa ký số; phần mềm kiểm SHA-256 trước khi cài.` });
    if (ask.response !== 0 || closing || tasks.draining) return;
    const file = await tasks.track('app.update.download', () => updater.downloadUpdate(r.release, path.join(app.getPath('temp'), 'dgvc-update'), { onProgress: (d, n) => { if (win && !win.isDestroyed()) win.setProgressBar(d / n); } }));
    if (win && !win.isDestroyed()) win.setProgressBar(-1);
    if (closing || tasks.draining) return;
    const go = await dialog.showMessageBox(win, { type: 'info', buttons: ['Đóng phần mềm và cài', 'Để sau'], defaultId: 0, cancelId: 1, title: 'Sẵn sàng cập nhật', message: `Đã tải xong phiên bản ${r.latest} và kiểm SHA-256 đạt.`, detail: 'Phần mềm sẽ đóng, cài bản mới rồi tự mở lại.' });
    if (go.response !== 0 || closing || tasks.draining) return;
    await closeForTransition(() => {
      if (process.platform === 'win32') {
        // PowerShell tuyệt đối chờ app thoát (Wait-Process, tối đa 45 giây) rồi cài im lặng; /MODE=update giữ dữ liệu; /RELAUNCH mở lại. Đường dẫn đi qua biến môi trường, không nội suy chuỗi lệnh.
        launchWindowsUpdate(file);
      } else shell.showItemInFolder(file);
    });
  } catch (e) {
    if (win && !win.isDestroyed()) win.setProgressBar(-1);
    log('update', e);
    if (!silent && !closing && !tasks.draining) dialog.showMessageBox(win, { type: 'warning', title: 'Cập nhật', message: 'Không cập nhật được.', detail: `${e.message}\n\nKiểm tra kết nối Internet hoặc tải bộ cài mới từ trang phát hành.` });
  } finally {
    updating = false;
  }
}

app.whenReady().then(async () => {
  lockSessionPermissions(session.defaultSession); // app offline: từ chối mọi yêu cầu quyền của trang
  lockAllWebContents(app);
  const qaRoot = path.join(app.getPath('userData'), 'recovery-qa');
  let qaKey;
  let expiredRecovery;
  // CỔNG CẤP PHÉP HAK v4: chạy TRƯỚC khi mở dữ liệu / tạo cửa sổ làm việc; mọi lối mở app đều đi qua main.js.
  try {
    const bootProbe = new AppContext({ configFile: path.join(app.getPath('userData'), 'dgvc-config.json') });
    if (!ENROLL_INSTALL) { const rec = offerConfigRecovery(bootProbe, { dialog, log }); if (rec === 'declined' || rec === 'unavailable') { app.exit(1); return; } }
    const clockAnchor = {
      get: () => {
        const ms = bootProbe.readMachineState();
        return Number.isSafeInteger(ms.licenseClockMaxSec) && ms.licenseClockMaxSec > 0 ? ms.licenseClockMaxSec : null;
      },
      set: (maxSec) => bootProbe.writeMachineState({ licenseClockMaxSec: maxSec }),
      reset: (maxSec) => bootProbe.resetLicenseClockAnchor(maxSec),
    };
    gate = createGate({ app, BrowserWindow, ipcMain, dialog, safeStorage, clipboard, clockAnchor, log });
    if (process.platform === 'win32') {
      installAdmin = new InstallAdmin({ file: path.join(app.getPath('userData'), 'install-admin.bin'), protector: safeStorage,
        verifySid: (purpose) => verifyWindowsSid(purpose, app.isPackaged) });
    }
    if (ENROLL_INSTALL) { app.exit(await enrollForSetup() ? 0 : 1); return; }
    qaKey = recoveryQaKey();
    let authorize;
    if (installAdmin || qaKey) {
      const probe = new AppContext({ configFile: path.join(app.getPath('userData'), 'dgvc-config.json') });
      if (qaKey) expiredRecovery = createExpiredRecoveryQa({ probe, manager: gate.manager, protector: safeStorage, publicKey: qaKey, root: qaRoot });
      const original = probe.readConfig();
      if (installAdmin && original.licenseBinding?.mst) {
        authorize = (company) => authorizeCompanyChange(company, original.licenseBinding.mst, () => assertInstallProfile(probe, original));
      }
    }
    if (!(await gate.ensure(authorize, expiredRecovery))) { app.exit(1); return; }
    try { gate.archiveCurrent(); } catch (e) { log('license-archive', e); }
  } catch (e) {
    log('license-gate', e);
    dialog.showErrorBox('Không kiểm tra được giấy phép', `${(e && e.message) || String(e)}\n\nPhần mềm không mở khi chưa xác minh được giấy phép.`);
    app.exit(1); return;
  }
  registerInstallAdminIpc();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Tệp', submenu: [{ role: 'reload', label: 'Tải lại' }, { label: 'Đổi công ty…', click: async () => {
        if (switchingCompany || closing || tasks.draining) return;
        switchingCompany = true;
        try {
          if (win && !win.isDestroyed()) {
            try {
              const ok = await win.webContents.executeJavaScript('window.DGVC && window.DGVC.canLeave ? window.DGVC.canLeave() : true');
              if (!ok) return;
            } catch { /* cửa sổ chưa tải xong giao diện chính */ }
          }
          await closeForTransition(() => app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== '--choose-company'), '--choose-company'] }));
        } finally {
          switchingCompany = false;
        }
      } }, { type: 'separator' }, { label: 'Xuất danh sách công ty…', click: async () => {
        const r = await dialog.showSaveDialog(win, { title: 'Lưu danh sách công ty (không gồm giấy phép)', defaultPath: path.join(app.getPath('documents'), 'DGVC-danh-sach-cong-ty.json'), filters: [{ name: 'Danh sách công ty DGVC', extensions: ['json'] }] });
        if (r.canceled || !r.filePath) return;
        try { fs.writeFileSync(r.filePath, JSON.stringify(ctx.exportCompanies(), null, 1)); dialog.showMessageBox(win, { type: 'info', title: 'Danh sách công ty', message: 'Đã lưu danh sách công ty.', detail: 'File chỉ có tên, mã số thuế và thư mục dữ liệu. Giấy phép gắn với từng máy nên không đi kèm: máy mới cần HAK cấp giấy phép riêng. Sao lưu cả thư mục dữ liệu của từng công ty.' }); } catch (e) { log('export-companies', e); dialog.showErrorBox('Không lưu được', e.message); }
      } },
      { label: 'Nhập danh sách công ty…', click: () => tasks.track('company.import', async () => {
        try {
          const consume = await installStepUp('company.import');
          const r = await dialog.showOpenDialog(win, { title: 'Chọn file danh sách công ty DGVC', properties: ['openFile'], filters: [{ name: 'Danh sách công ty DGVC', extensions: ['json'] }] });
          if (r.canceled || !r.filePaths[0]) return;
          if (fs.statSync(r.filePaths[0]).size > 1048576) throw new Error('File quá lớn.');
          consume('company.import');
          const res = ctx.importCompanies(JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')));
          log('install-admin', 'company.import', res.added.length);
          dialog.showMessageBox(win, { type: 'info', title: 'Danh sách công ty', message: `Đã thêm ${res.added.length} công ty (${res.kept.length} công ty đã có, giữ nguyên).`, detail: 'Mở Tệp → Đổi công ty… rồi bấm "Tìm lại thư mục…" cho công ty chưa thấy dữ liệu trên máy này, và nạp giấy phép của máy này.' });
        } catch (e) { log('import-companies', e); dialog.showErrorBox('Không nhập được', e.message); }
      }) },
      { type: 'separator' }, { role: 'quit', label: 'Thoát' }] },
    { label: 'Xem', submenu: [{ role: 'zoomIn', label: 'Phóng to' }, { role: 'zoomOut', label: 'Thu nhỏ' }, { role: 'resetZoom', label: 'Cỡ chuẩn' }, { role: 'togglefullscreen', label: 'Toàn màn hình' },
      ...(process.env.DGVC_DEVTOOLS ? [{ role: 'toggleDevTools' }] : [])] },
    { label: 'Trợ giúp', submenu: [{ label: 'Thông tin giấy phép', click: () => {
      const r = gate.manager.check();
      dialog.showMessageBox(win, { type: r.ok ? 'info' : 'warning', title: 'Giấy phép HAK', message: DISPLAY_NAME, detail: `Mã ứng dụng: ${PRODUCT}\nMã máy: ${gate.manager.machine()}\n${r.ok ? `Công ty: ${r.config.TenCty} · MST ${r.config.MST}\n` : ''}${r.ok ? `Hạn dùng đến: ${new Date(r.expiresAt * 1000).toLocaleString('vi-VN')}` : r.message}` });
    } }, { label: 'Kiểm tra bản cập nhật…', click: () => updateFlow({ silent: false }) }, { label: 'Mở thư mục nhật ký', click: () => shell.showItemInFolder(logFile()) }] },
  ]));
  ctx = new AppContext({ log, configFile: path.join(app.getPath('userData'), 'dgvc-config.json'), pdfRenderer: electronPdfRenderer(BrowserWindow), documentsDir: documentsDir(), licenseCompany: () => gate.company() });
  try { if (!(await chooseCompany(CHOOSE_COMPANY, expiredRecovery))) { app.exit(0); return; } } catch (e) { log('choose-company', e); dialog.showErrorBox('Không chọn được công ty', e.message); app.exit(1); return; }
  let st = ctx.status();
  if (st.initialized || st.offlineVolume) {
    for (;;) {
      try { ctx.open(); break; } catch (e) {
        log('open', e);
        if (e.code === 'DATA_LOCKED') {
          const r = dialog.showMessageBoxSync({ type: 'warning', buttons: ['Chiếm quyền mở', 'Thoát'], defaultId: 1, title: 'Dữ liệu đang mở', message: `${e.message}\n\nNếu chắc chắn không có máy / cửa sổ nào khác đang mở dữ liệu này (vd lần trước bị tắt đột ngột), chọn "Chiếm quyền mở".` });
          if (r === 0) { ctx.open({ takeoverStaleLock: true }); break; }
          app.quit(); return;
        }
        const r = dialog.showMessageBoxSync({ type: 'error', buttons: ['Thử mở lại', 'Chọn công ty / Tìm lại thư mục', 'Thoát'], defaultId: 0, cancelId: 2, title: 'Không mở được dữ liệu', message: `${e.message}\n\nPhần mềm không tạo kho trắng mới để bảo vệ dữ liệu hiện có.` });
        if (r === 0) { st = ctx.status(); continue; }
        if (r === 1) {
          if (!(await chooseCompany(true, expiredRecovery))) { app.exit(0); return; }
          st = ctx.status();
          if (!st.initialized && !st.offlineVolume) break;
          continue;
        }
        app.exit(1); return;
      }
    }
  }
  // ĐỐI CHIẾU CÔNG TY: mã số thuế trong giấy phép phải khớp công ty của dữ liệu trên máy; không khớp → đề nghị cấp phép (nêu rõ lý do), chỉ nhận file đúng công ty
  if (ctx.store) {
    for (;;) {
      try {
        const b = await ctx.bindCompany();
        if (b.synced) { log('license-company-sync', JSON.stringify(b.changes)); startupNotices.push(companyNotice(b)); }
        break;
      } catch (e) {
        if (e.code !== 'LICENSE_COMPANY_MISMATCH') { log('license-bind', e); dialog.showErrorBox('Không đối chiếu được công ty', `${e.message}\n\nPhần mềm không mở khi chưa đối chiếu được giấy phép với dữ liệu.`); app.exit(1); return; }
        log('license-company-mismatch', e.message);
        // Giấy phép của công ty khác dữ liệu đang mở: cho chọn Mở dữ liệu có sẵn của công ty đó (nếu có) / Tạo dữ liệu mới theo giấy phép / Hủy
        let choice = null;
        const accept = (company) => {
          const why = ctx.companyMismatch(company); if (!why) return;
          const reg = ctx.companies().find((c) => c.mst === company.mstKey && c.exists);
          const buttons = reg ? ['Mở dữ liệu có sẵn của công ty này', 'Tạo dữ liệu mới', 'Hủy'] : ['Tạo dữ liệu mới cho công ty này', 'Hủy'];
          const r = dialog.showMessageBoxSync({ type: 'question', buttons, defaultId: 0, cancelId: buttons.length - 1, title: 'Giấy phép của công ty khác',
            message: `Giấy phép cấp cho "${company.TenCty}" (MST ${company.MST}) khác với dữ liệu đang mở.`,
            detail: `${why}\n\n${reg ? `Máy đã có dữ liệu của công ty này tại ${reg.dataFolder}.\n` : ''}Chọn "Tạo dữ liệu mới" để lập dữ liệu mới đúng theo giấy phép (bạn chọn thư mục lưu ở bước sau). Dữ liệu đang có không bị xóa.` });
          if (r === buttons.length - 1) throw new LicenseError(why, 'LICENSE_COMPANY_MISMATCH');
          choice = reg && r === 0 ? 'existing' : 'new';
        };
        const source = ctx.store;
        const owner = ctx.dataCompany();
        const assertStartupContext = () => {
          if (tasks.draining || ctx.store !== source || ctx.dataCompany()?.taxCode !== owner?.taxCode) {
            throw new Error('Hồ sơ dữ liệu đã thay đổi. Hãy thử lại.');
          }
        };
        const authorize = installAdmin ? (company) => authorizeCompanyChange(company, normalizeMst(owner?.taxCode), assertStartupContext) : undefined;
        if (!(await gate.reactivate(e.message, accept, authorize, undefined, e.code))) { app.exit(1); return; }
        gate.archiveCurrent();
        const lic = gate.company();
        if (choice === 'existing') { ctx.selectCompany(lic.mstKey); ctx.open(); continue; }
        if (choice === 'new') { ctx.detachData(); break; }   // màn khởi tạo: công ty cố định theo giấy phép, người dùng chọn thư mục lưu
      }
    }
  }
  startingUp = false;
  // bản cài cũ (kho JSON) tự nâng cấp sang SQLite một lần, có sao lưu + đối chiếu; lỗi thì vẫn dùng JSON
  try { if (ctx.store) { const u = await tasks.track('storage.autoUpgrade', () => ctx.autoUpgradeStorage()); if (u.state !== 'skip') log('storage-upgrade', JSON.stringify(u)); } } catch (e) { log('storage-upgrade', e); }
  const recovery = createRecovery({ ipcMain, dialog, clipboard, tasks, getWindow: () => win, issuerKey: gate.manager.issuerKey, machine: gate.manager.machine, log, checkCompany: (company) => ctx.companyMismatch(company) });
  const qaRecovery = new RecoveryQa({ root: qaRoot, protector: safeStorage, publicKey: qaKey,
    context: () => ({ license: gate.company(), machine: gate.manager.machine(), store: ctx.store, auth: ctx.svc?.auth }) });
  for (const [action, run] of Object.entries({
    status: () => ({ enabled: !!qaKey }),
    begin: (caller, payload) => qaRecovery.begin(payload.username, payload.renew === true),
    reset: (caller, payload) => qaRecovery.reset(payload, caller),
  })) {
    ipcMain.handle(`recoveryQa:${action}`, (event, payload) => tasks.track(`recoveryQa:${action}`, async () => {
      try {
        const caller = () => {
          assertInstallContext();
          if (!fromMainFrame(event, win)) throw new Error('Cửa sổ khôi phục đã thay đổi.');
        };
        caller();
        return { ok: true, ...await run(caller, payload || {}) };
      } catch (error) { return { ok: false, message: error.message }; }
    }));
  }
  // Sửa thông tin pháp lý = cập nhật từ giấy phép (HAKA4 + file .haksetup mới, cùng mã số thuế): xong thì lấy lại thông tin pháp lý theo giấy phép
  const requireInstallAdmin = (purpose) => (installAdmin && installAdmin.status().enrolled ? installStepUp(purpose) : () => {});
  createLicenseUpdate({ ipcMain, dialog, clipboard, tasks, getWindow: () => win, manager: gate.manager, checkCompany: (company) => ctx.companyMismatch(company), log,
    assertAdmin: (token) => {
      if (!ctx.store || !ctx.svc?.auth) throw new AppError('NOT_INITIALIZED', 'Bản cài chưa khởi tạo.');
      const session = ctx.svc.auth.check(token);
      if (session.user.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'Cần quyền ADMIN để cập nhật giấy phép.');
      return session;
    },
    requireInstallAdmin,
    onArchived: () => { try { gate.archiveCurrent(); } catch { /* bỏ qua nếu chưa active */ } },
    afterImport: async () => { const b = await ctx.bindCompany(); return { synced: !!b.synced, changes: (b.changes || []).map(formatChange), unit: ctx.dataCompany() }; } });
  router = new Router(ctx, { host: { ...host(), trackBackground: (action, run) => tasks.track(action, run), withRecoveryTicket: recovery.withTicket, requireInstallAdmin }, log });
  ipcMain.handle('api', (event, action, payload, token) => {
    if (!fromMainFrame(event, win) || tasks.draining) {
      return { ok: false, data: null, error: { code: 'FORBIDDEN', message: tasks.draining
        ? 'Đang đóng phiên làm việc. Vui lòng chờ tác vụ hoàn tất.' : 'Yêu cầu không đến từ cửa sổ làm việc.' } };
    }
    if (!gate.stillValid()) { setImmediate(() => gate.lockOut('Giấy phép đã hết hạn hoặc không còn khớp với máy này.')); return { ok: false, data: null, error: { code: 'LICENSE_REQUIRED', message: 'Giấy phép không còn hiệu lực.' } }; }
    return tasks.track(action, () => router.handle(action, payload, token));
  });
  ipcMain.on('client-log', (event, msg) => { if (fromMainFrame(event, win) && typeof msg === 'string') log('renderer', msg.slice(0, 2000)); }); // lỗi JavaScript của giao diện
  createWindow();
  setTimeout(() => { for (const n of startupNotices.splice(0)) { if (win && !win.isDestroyed()) dialog.showMessageBox(win, n).catch(() => {}); } }, 1800);
  let showingExpiryNotice = false;
  function checkExpiry() {
    if (!win || win.isDestroyed() || tasks.draining) return;
    try {
      const license = gate.manager.check();
      if (!license.ok) {
        gate.lockOut(license.message);
        return;
      }
      if (showingExpiryNotice) return;
      const mst = license.config.mstKey;
      const config = ctx.readConfig();
      const notices = config.licenseExpiryNotices || {};
      const notice = expiryNotice(license, Date.now(), notices[mst]);
      if (!notice) return;
      ctx.writeConfig({ ...config, licenseExpiryNotices: { ...notices, [mst]: notice } });
      showingExpiryNotice = true;
      const until = new Date(notice.expiresAt * 1000).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      dialog.showMessageBox(win, { type: 'warning', title: 'Giấy phép sắp hết hạn',
        message: `Giấy phép HAK còn ${notice.days} ngày, hết hạn lúc ${until} (giờ Việt Nam).`,
        detail: 'Liên hệ HAK để gia hạn giấy phép trước khi hết hạn.' })
        .catch((error) => log('license-expiry-notice', error))
        .finally(() => { showingExpiryNotice = false; });
    } catch (error) { log('license-expiry-notice', error); }
  }
  setTimeout(checkExpiry, 2500);
  setInterval(checkExpiry, 60000).unref();
  // tự kiểm bản mới tối đa 1 lần / 24 giờ (im lặng khi không có mạng / không có bản mới)
  setTimeout(() => { try {
    const f = path.join(app.getPath('userData'), 'update-check.json'); let last = 0; try { last = JSON.parse(fs.readFileSync(f, 'utf8')).at || 0; } catch { /* chưa kiểm */ }
    if (!process.env.DGVC_NO_UPDATE_CHECK && Date.now() - last > 86400000) { fs.writeFileSync(f, JSON.stringify({ at: Date.now() })); updateFlow({ silent: true }); }
  } catch (e) { log('update-check', e); } }, 8000);
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
});

app.on('before-quit', (event) => {
  if (allowQuit || !ctx) return;
  event.preventDefault();
  void closeForTransition();
});
app.on('window-all-closed', () => { if (!startingUp) app.quit(); });
process.on('uncaughtException', (e) => reportFatal('uncaught', e));
process.on('unhandledRejection', (e) => reportFatal('unhandledRejection', e));
