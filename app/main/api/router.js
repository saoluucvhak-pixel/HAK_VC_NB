'use strict';
/**
 * Bộ định tuyến API — MỘT cửa cho giao diện: window.dgvc.api(action, payload) → ipcMain 'api' → Router.handle().
 * Trả phong bì chuẩn { ok, data, error:{code,message,details}, warnings, meta:{requestId, durationMs, dataVersion} }.
 * Quyền theo shared/api_spec.json (roles của từng action); action mới bổ sung ở bảng ROUTES bên dưới.
 * Router không biết Electron: hộp thoại file / mở thư mục do `host` cung cấp (Electron main hoặc dev-server).
 */
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const Profiles = require('../import/TicketProfiles');
const SPEC = require('../../shared/api_spec.json');
const { AppError } = require('../../shared/errors');
const { assertSafeOpenPath } = require('../app/openPathPolicy');

const PUBLIC = '(chưa đăng nhập)';
const specRoles = Object.fromEntries(SPEC.actions.map((a) => [a.action, a.roles]));
const A = ['ADMIN']; const AK = ['ADMIN', 'KE_TOAN']; const AKX = ['ADMIN', 'KE_TOAN', 'XEM'];
// Các lệnh SỬA có đặc tả rowVersion BẮT BUỘC: gọi thiếu thì từ chối (trước đây bỏ qua khóa lạc quan và ghi đè bản mới nhất).
// Xóa mềm (softDelete) có rowVersion tùy chọn: gửi thì kiểm. Dịch vụ nội bộ (test, công cụ) không đổi — chỉ chặn ở biên API.
const ROWVERSION_REQUIRED = new Set([...SPEC.actions.filter((a) => a.input.some((i) => i[0] === 'rowVersion' && i[2])).map((a) => a.action), 'contracts.setActive']);
const needStore = (ctx) => { if (!ctx.store) throw new AppError('NOT_INITIALIZED', 'Bản cài chưa khởi tạo'); return ctx.svc; };
const rid = (p) => p.clientRequestId || `srv-${crypto.randomBytes(6).toString('hex')}`;

/** action → [roles | null (lấy từ api_spec), handler(ctx, payload, session, host)] */
const ROUTES = {
  // khởi tạo, đăng nhập
  'setup.status': [[PUBLIC], (ctx) => ctx.status()],
  'setup.units': [[PUBLIC], (ctx) => ({ items: ctx.installableUnits() })],
  'setup.init': [[PUBLIC], (ctx, p) => { if (ctx.store) throw new AppError('FORBIDDEN', 'Bản cài đã khởi tạo'); if (ctx.status().offlineVolume) throw new AppError('VOLUME_OFFLINE', 'Thư mục dữ liệu đã cấu hình không còn truy cập được — cắm lại ổ đĩa hoặc tìm lại thư mục thay vì tạo kho trắng mới'); return ctx.init({ loginMode: 'SINGLE', ...p, user: { username: 'setup' } }); }],
  'auth.openLocal': [[PUBLIC], (ctx) => needStore(ctx).auth.openLocal()],
  'auth.setLoginMode': [null, (ctx, p, s) => ctx.svc.auth.setLoginMode({ ...p, token: s.token })],
  'auth.login': [[PUBLIC], (ctx, p) => needStore(ctx).auth.login(p)],
  'auth.setFirstPassword': [[PUBLIC], (ctx, p) => needStore(ctx).auth.setFirstPassword(p)],
  // phục hồi mật khẩu quản trị bằng giấy phép HAK: ticket một lần do tiến trình main cấp sau khi xác minh HAKA4 + .haksetup (host không có = không hỗ trợ)
  'auth.resetByLicense': [[PUBLIC], (ctx, p, s, host) => host.withRecoveryTicket(p.ticket, ({ company }, onCommit) => {
    const why = ctx.store && company ? ctx.companyMismatch(company) : null;
    if (why) throw new AppError('FORBIDDEN', why);
    return needStore(ctx).auth.resetByLicense(p, onCommit);
  })],
  'auth.changePassword': [null, (ctx, p, s) => ctx.svc.auth.changePassword({ ...p, token: s.token })],
  'auth.logout': [null, (ctx, p, s) => ctx.svc.auth.logout({ token: s.token })],
  'auth.me': [null, (ctx, p, s) => ({ user: s.user })],
  'meta.bootstrap': [null, (ctx, p, s) => ({ ...ctx.svc.query.bootstrap(s), licenseLock: (() => { const l = ctx.licenseOwned(); return l ? { unitCode: l.unitCode, keys: l.keys } : null; })(), loginMode: ctx.svc.auth.settings().mode, storage: ctx.storageKind(), storageNotice: ctx.storageNotice })],
  'system.health': [null, (ctx) => ctx.svc.query.health()],
  // hộp thoại (Electron) — dev-server trả đường dẫn truyền sẵn trong payload
  'dialog.openFile': [AKX, (ctx, p, s, host) => host.openFile(p)],
  'dialog.openFolder': [[PUBLIC], (ctx, p, s, host) => host.openFolder(p)],
  'dialog.saveFile': [AKX, (ctx, p, s, host) => host.saveFile(p)],
  'system.openPath': [AKX, (ctx, p, s, host) => host.openPath({ ...p, path: assertSafeOpenPath(p && p.path) })],
  // danh mục
  'units.list': [null, (ctx, p) => ctx.svc.master.listUnits(p)],
  'units.save': [null, (ctx, p, s) => ctx.svc.master.saveUnit({ ...p, user: s.user })],
  'units.setActive': [null, (ctx, p, s) => ctx.svc.master.setUnitActive({ ...p, user: s.user })],
  'vehicles.list': [null, (ctx, p) => ctx.svc.master.listVehicles(p)],
  'vehicles.save': [null, (ctx, p, s) => ctx.svc.master.saveVehicle({ ...p, user: s.user })],
  'vehicles.previewImport': [null, (ctx, p) => ctx.svc.master.previewImportVehicles(p)],
  'vehicles.import': [null, (ctx, p, s) => ctx.svc.master.importVehicles({ ...p, user: s.user })],
  'vehicles.setActive': [null, (ctx, p, s) => ctx.svc.master.setVehicleActive({ ...p, user: s.user })],
  'vehicles.usage': [null, (ctx, p) => ctx.svc.master.vehicleUsage(p)],
  'vehicleKm.list': [null, (ctx, p) => ctx.svc.vehicleKm.list(p)],
  'vehicleKm.save': [null, (ctx, p, s) => ctx.svc.vehicleKm.save({ ...p, user: s.user })],
  'vehicles.rename': [null, (ctx, p, s) => ctx.svc.master.renameVehicle({ ...p, user: s.user })],
  'vehicles.delete': [null, (ctx, p, s) => ctx.svc.master.deleteVehicle({ ...p, user: s.user })],
  'vehicles.resolvePlate': [null, (ctx, p) => ({ results: (p.codes || []).map((c) => { const { plateKey } = require('../import/mapping'); const v = ctx.store.find('XE', (x) => x.plate_key === plateKey(c))[0]; return { input: c, plateNo: v ? v.plate_no : null, ownerUnitCode: v ? v.owner_unit_code : null }; }) })],
  'routes.list': [null, (ctx, p) => ctx.svc.catalog.listRoutes(p)],
  'routes.priceLines': [null, (ctx, p) => ctx.svc.catalog.routePriceLines(p)],
  'contracts.routeSources': [null, (ctx, p) => ctx.svc.catalog.contractRouteSources(p)],
  'contracts.routePrices': [null, (ctx, p) => ctx.svc.catalog.contractRoutePrices(p)],
  'contracts.priceChoices': [null, (ctx, p) => ctx.svc.catalog.contractPriceChoices(p)],
  'contracts.addPrice': [null, (ctx, p, s) => ctx.svc.catalog.addContractPrice({ ...p, user: s.user })],
  'contracts.removePrice': [null, (ctx, p, s) => ctx.svc.catalog.removeContractPrice({ ...p, user: s.user })],
  'contracts.fuelStats': [null, (ctx, p) => ctx.svc.catalog.contractFuelStats(p)],
  'routes.nextCode': [null, (ctx) => ctx.svc.catalog.nextRouteCode()],
  'routes.save': [null, (ctx, p, s) => ctx.svc.catalog.saveRoute({ ...p, user: s.user })],
  'routes.setActive': [null, (ctx, p, s) => ctx.svc.catalog.setRouteActive({ ...p, user: s.user })],
  'prices.list': [null, (ctx, p) => ctx.svc.catalog.listPrices(p)],
  'prices.catalog': [null, (ctx, p) => ctx.svc.catalog.priceCatalog(p)],
  // Hình thức giá: đọc cho mọi vai trò; ghi ADMIN/KẾ TOÁN (đặc tả). Công thức chỉ mô tả — không ảnh hưởng cách tính giá
  'forms.list': [null, async (ctx, p) => { if (!ctx.svc.catalog.formsSeeded()) await ctx.svc.catalog.ensureDefaultForms(); return ctx.svc.catalog.listForms(p); }],
  'forms.get': [null, async (ctx, p) => { if (!ctx.svc.catalog.formsSeeded()) await ctx.svc.catalog.ensureDefaultForms(); return ctx.svc.catalog.getForm(p); }],
  'forms.save': [null, (ctx, p, s) => ctx.svc.catalog.saveForm({ ...p, user: s.user })],
  'forms.remove': [null, (ctx, p, s) => ctx.svc.catalog.removeForm({ ...p, user: s.user })],
  'pricecodes.list': [null, (ctx, p) => ctx.svc.catalog.listPriceCodes({ ...p, ensureDefaults: true })],
  'pricecodes.get': [null, (ctx, p) => ctx.svc.catalog.getPriceCode(p)],
  'pricecodes.save': [null, (ctx, p, s) => ctx.svc.catalog.savePriceCode({ ...p, user: s.user })],
  'pricecodes.setActive': [null, (ctx, p, s) => ctx.svc.catalog.setPriceCodeActive({ ...p, user: s.user })],
  'pricecodes.addLine': [null, (ctx, p, s) => ctx.svc.catalog.addCodeLine({ ...p, user: s.user })],
  'prices.preview': [null, (ctx, p) => ctx.svc.catalog.previewPrice(p)],
  'prices.createVersion': [null, (ctx, p, s) => ctx.svc.catalog.createPriceVersion({ ...p, user: s.user })],
  'prices.updateDraft': [null, (ctx, p, s) => ctx.svc.catalog.updatePriceDraft({ ...p, user: s.user })],
  'prices.activate': [null, (ctx, p, s) => ctx.svc.catalog.activatePrice({ ...p, user: s.user })],
  'prices.remove': [null, (ctx, p, s) => ctx.svc.catalog.removePriceLine({ ...p, user: s.user })],
  'contracts.list': [null, (ctx) => ctx.svc.master.listContracts()],
  'contracts.save': [null, (ctx, p, s) => ctx.svc.master.saveContract({ ...p, user: s.user })],
  'archive.years': [A, (ctx) => ctx.svc.archive.years()],
  'archive.preview': [A, (ctx, p) => ctx.svc.archive.preview(p)],
  'archive.archive': [A, (ctx, p, s) => ctx.svc.archive.archive({ ...p, user: s.user })],
  'archive.mount': [AKX, (ctx, p) => ctx.svc.archive.mount(p)],
  'archive.unmount': [AKX, (ctx, p) => ctx.svc.archive.unmount(p)],
  'archive.reopen': [A, (ctx, p, s) => ctx.svc.archive.reopen({ ...p, user: s.user })],
  'archive.restoreFile': [A, (ctx, p) => ctx.svc.archive.restoreFile(p)],
  'contracts.usage': [AKX, (ctx, p) => ctx.svc.master.contractUsage(p)],
  'contracts.delete': [AK, (ctx, p, s) => ctx.svc.master.deleteContract({ ...p, user: s.user })],
  'contracts.setActive': [AK, (ctx, p, s) => ctx.svc.master.setContractActive({ ...p, user: s.user })],
  'contracts.vehicles': [AKX, (ctx, p) => ({ items: ctx.store.find('HOP_DONG_XE', (v) => v.contract_id === p.contractId) })],
  'contracts.setVehicles': [null, (ctx, p, s) => ctx.svc.master.setContractVehicles({ ...p, user: s.user })],
  'contracts.suggestVehicles': [null, (ctx, p) => ctx.svc.master.suggestVehicles(p)],
  'contracts.resolveSigners': [null, (ctx, p) => ctx.svc.master.resolveSigners(p)],
  // nhắc sửa danh mục ở các nhà máy còn lại
  'sync.list': [AKX, (ctx, p) => ctx.svc.sync.list(p)],
  'sync.markDone': [AK, (ctx, p, s) => ctx.svc.sync.markDone({ ...p, user: s.user })],
  // phiếu cân, dầu
  'tickets.list': [null, (ctx, p) => ctx.svc.query.tickets(p)],
  'tickets.get': [null, (ctx, p) => ctx.svc.tickets.get(p)],
  'tickets.update': [null, (ctx, p, s) => ctx.svc.tickets.update({ ...p, user: s.user })],
  'tickets.previewBulkDescriptive': [null, (ctx, p) => ctx.svc.tickets.previewBulkDescriptive(p)],
  'tickets.bulkUpdateDescriptive': [null, (ctx, p, s) => ctx.svc.tickets.bulkUpdateDescriptive({ ...p, clientRequestId: rid(p), user: s.user })],
  'tickets.softDelete': [null, (ctx, p, s) => ctx.svc.records.softDeleteTicket({ ...p, user: s.user })],
  'tickets.softDeleteMany': [null, (ctx, p, s) => ctx.svc.records.softDeleteTickets({ ...p, user: s.user })],
  'tickets.restore': [null, (ctx, p, s) => ctx.svc.records.restoreTicket({ ...p, user: s.user })],
  'tickets.ackFlags': [null, (ctx, p, s) => ctx.svc.records.ackTicketFlags({ ...p, user: s.user })],
  'fuel.list': [null, (ctx, p) => ctx.svc.query.fuel(p)],
  'fuel.saveRows': [null, (ctx, p, s) => ctx.svc.records.saveFuelRows({ ...p, clientRequestId: rid(p), user: s.user })],
  'fuel.update': [null, (ctx, p, s) => ctx.svc.records.updateFuel({ ...p, user: s.user })],
  'fuel.softDeleteMany': [null, (ctx, p, s) => ctx.svc.records.softDeleteFuelMany({ ...p, user: s.user })],
  'fuel.softDelete': [null, (ctx, p, s) => ctx.svc.records.softDeleteFuel({ ...p, user: s.user })],
  'fuel.ackFlags': [null, (ctx, p, s) => ctx.svc.records.ackFuelFlags({ ...p, user: s.user })],
  'import.profiles.list': [null, (ctx) => ({ ...Profiles.list(ctx.store), fields: Profiles.FIELDS })],
  'import.profiles.inspect': [null, async (ctx, p) => {
    const result = await ctx.svc.import.inspectProfile(p);
    return p.config ? { trial: result } : result;
  }],
  'import.profiles.save': [null, (ctx, p, s) => Profiles.save(ctx.store, p, s.user.username)],
  'import.profiles.default': [null, (ctx, p, s) => Profiles.selectDefault(ctx.store, p, s.user.username)],
  'import.profiles.delete': [null, (ctx, p, s) => Profiles.remove(ctx.store, p, s.user.username)],
  'import.preview': [null, (ctx, p, s) => ctx.svc.import.preview({ ...p, user: s.user.username })],
  'import.previewRows': [null, (ctx, p) => ctx.svc.import.previewRows(p)],
  'import.confirm': [null, (ctx, p, s) => ctx.svc.import.confirm({ ...p, clientRequestId: rid(p), user: s.user.username })],
  'import.cancel': [null, (ctx, p, s) => ctx.svc.import.cancel({ ...p, user: s.user.username })],
  'import.list': [null, (ctx) => ctx.svc.query.imports()],
  'import.template': [null, (ctx, p) => {
    const name = p.importType === 'GIAO_NHAN_DAU' ? `Mau_Import_GiaoNhanDau_${p.contractId || 'DoiTac'}.xlsx` : `Mau_Import_PhieuCan_${ctx.store.unitCode}.xlsx`;
    return ctx.svc.templates.build({ ...p, targetPath: p.targetPath || path.join(ctx.store.root, 'exports', name) });
  }],
  // kỳ tính
  'periods.list': [null, (ctx, p) => ctx.svc.query.periods(p)],
  'periods.preview': [null, (ctx, p) => ctx.svc.periods.preview(p)],
  'periods.calculate': [null, (ctx, p, s) => ctx.svc.periods.calculate({ ...p, clientRequestId: rid(p), user: s.user })],
  'periods.get': [null, (ctx, p) => ctx.svc.periods.get(p)],
  'periods.confirm': [null, (ctx, p, s) => ctx.svc.periods.confirm({ ...p, user: s.user })],
  'periods.lock': [null, (ctx, p, s) => ctx.svc.periods.lock({ ...p, user: s.user })],
  'periods.unlock': [AK, (ctx, p, s) => ctx.svc.periods.unlock({ ...p, user: s.user })], // service kiểm ADMIN / can_unlock
  'periods.reopen': [AK, (ctx, p, s) => ctx.svc.periods.reopen({ ...p, user: s.user })],
  'periods.cancel': [null, (ctx, p, s) => ctx.svc.periods.cancel({ ...p, user: s.user })],
  'calc.trace': [null, (ctx, p) => ctx.svc.query.trace(p)],
  'calc.tickets': [null, (ctx, p) => ctx.svc.query.calcTickets(p)],
  'calc.fuel': [null, (ctx, p) => ctx.svc.query.calcFuel(p)],
  'validation.run': [null, (ctx, p) => ctx.svc.query.validation(p)],
  // báo cáo
  'reports.bkvc': [null, (ctx, p) => ctx.svc.reports.bkvc(p)],
  'reports.bkct': [null, (ctx, p) => ctx.svc.reports.bkct(p)],
  'reports.pricing': [null, (ctx, p) => ctx.svc.reports.pricing(p)],
  'reports.invoice': [AKX, (ctx, p) => ctx.svc.reports.invoice(p)],
  'reports.html': [AKX, (ctx, p) => ({ html: ctx.svc.reports.html(p) })],
  'reports.export': [null, async (ctx, p, s) => {
    const r = await ctx.svc.reports.export({ ...p, targetPath: p.targetPath || path.join(ctx.store.root, 'exports', `${p.report}_${(p.params && (p.params.periodId || [p.params.dateFrom, p.params.dateTo].filter(Boolean).join('_'))) || ''}.${String(p.format).toLowerCase()}`) });
    await ctx.store.transaction((tx) => tx.audit('EXPORT', 'REPORT', p.report, null, { format: p.format, file: path.basename(r.path), params: p.params }), { user: s.user.username });
    return { path: r.path, sizeBytes: r.sizeBytes, warnings: r.warnings || [] };
  }],
  'reports.misa': [null, (ctx, p) => ctx.svc.reports.misa(p)],
  'reports.contractBasis': [null, (ctx, p) => ctx.svc.reports.contractBasis(p)],
  'reports.reconciliationStatement': [null, (ctx, p) => ctx.svc.reports.reconciliationStatement(p)],
  'reports.fleetTimeline': [null, (ctx, p) => ctx.svc.reports.fleetTimeline(p)],
  'reports.tickets': [null, (ctx, p) => ctx.svc.reports.ticketList(p)],
  'reports.fuel': [null, (ctx, p) => ctx.svc.reports.fuelList(p)],
  'reports.volume': [null, (ctx, p) => ctx.svc.reports.volumeSummary(p)],
  'reports.vehicleLog': [null, (ctx, p) => ctx.svc.reports.vehicleLog(p)],
  'reports.print': [null, (ctx, p, s, host) => host.print({ html: ctx.svc.reports.html(p), landscape: !['BKVC', 'PRICING_SHEET', 'FUEL_HANDOVER', 'RECONCILIATION_STATEMENT'].includes(p.report) })],
  // tổng quan, lịch sử, cấu hình
  'dashboard.summary': [null, (ctx, p) => ctx.svc.query.dashboard({ ...p, reminders: ctx.svc.sync.list(), backup: ctx.svc.backup.list() })],
  'audit.list': [null, (ctx, p) => ctx.svc.query.audit(p)],
  'config.list': [null, (ctx) => ctx.svc.query.configList()],
  'config.save': [null, (ctx, p, s) => ctx.svc.query.configSave({ ...p, user: s.user })],
  // dữ liệu, sao lưu
  'data.backupNow': [null, (ctx, p, s) => ctx.svc.backup.backup({ kind: 'manual', note: p.note || '', user: s.user })],
  'data.listBackups': [null, (ctx) => ctx.svc.backup.list()],
  'data.restore': [null, async (ctx, p, s) => {
    let r;
    // rà soát 1.8.2: khôi phục lỗi SAU khi đã đóng kho → BackupService đã mở lại kho (bản cũ) cho chính nó; gắn kho đó cho cả app, nếu không mọi thao tác sau báo "Kho dữ liệu chưa mở"
    const { file, reason, allowOtherInstall } = p || {};
    try { r = await ctx.svc.backup.restore({ file, reason, allowOtherInstall: !!allowOtherInstall, user: s.user }); } catch (e) { const b = ctx.svc.backup.store; if (b && b !== ctx.store) ctx.replaceStore(b); throw e; }
    ctx.replaceStore(r.store); return { restoredFrom: r.restoredFrom, safetyBackup: r.safetyBackup, dataVersion: r.dataVersion, subcontractFiles: r.subcontractFiles, archiveFiles: r.archiveFiles }; }],
  'data.inspectBackup': [null, (ctx, p) => ctx.svc.backup.inspect(p)],
  'data.exportJson': [null, (ctx, p, s) => (p.file ? ctx.exportJsonShare({ file: p.file, user: s.user }) : ctx.exportJsonSnapshot({ dest: p.dest, user: s.user }))],
  'data.changeFolder': [null, (ctx, p, s) => ctx.changeFolder({ ...p, user: s.user })],
  'storage.info': [null, (ctx) => ctx.storageInfo()],
  'storage.stats': [null, (ctx) => ctx.storageStats()],
  'storage.migrate': [null, async (ctx, p, s) => { const r = await ctx.migrateStorage({ dryRun: !!p.dryRun, user: s.user }); return { verified: r.verified, dryRun: r.dryRun, safetyBackup: r.safetyBackup, rows: r.report.verification.rows, closedPeriods: r.report.verification.closedPeriods, sourceUnchanged: r.report.sourceUnchanged, ...ctx.storageInfo() }; }],
  'storage.revert': [null, async (ctx, p, s) => { await ctx.revertStorage({ user: s.user }); return ctx.storageInfo(); }],
  'storage.exportJson': [null, (ctx, p) => ctx.exportStorageToJson({ dest: p.dest })],
  // thuê vận chuyển (subcontract)
  'subcontract.preview': [null, (ctx, p) => ctx.svc.subcontract.previewBatch(p)],
  'subcontract.importBatch': [null, (ctx, p, s) => ctx.svc.subcontract.importBatch({ ...p, user: s.user })],
  'subcontract.list': [null, (ctx, p) => ctx.svc.subcontract.list(p)],
  'subcontract.get': [null, (ctx, p) => ctx.svc.subcontract.getBatch(p)],
  'subcontract.delete': [AK, (ctx, p, s) => ctx.svc.subcontract.deleteBatch({ ...p, user: s.user })],
  'subcontract.report': [null, (ctx, p) => ctx.svc.subcontract.report(p)],
  'subcontract.reportDetail': [null, (ctx, p) => ctx.svc.subcontract.reportDetail(p)],
  'subcontract.updateTerms': [AK, (ctx, p, s) => ctx.svc.subcontract.updateTerms({ ...p, user: s.user })],
  'subcontract.reportExport': [null, async (ctx, p, s) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const r = await ctx.svc.subcontract.exportReport({ params: p.params || {}, targetPath: p.targetPath || path.join(ctx.store.root, 'exports', `BaoCaoThueVanChuyen_${stamp}.xlsx`) });
    await ctx.store.transaction((tx) => tx.audit('EXPORT', 'REPORT', 'RENT_REPORT', null, { format: 'XLSX', file: path.basename(r.path), params: p.params || {} }), { user: s.user.username });
    return r;
  }],
  // trao đổi
  'exchange.exportPackage': [null, (ctx, p, s) => ctx.svc.exchange.exportPackage({ ...p, user: s.user })],
  'exchange.previewPackage': [null, (ctx, p, s) => ctx.svc.exchange.previewPackage({ ...p, user: s.user })],
  'exchange.importPackage': [null, (ctx, p, s) => ctx.svc.exchange.importPackage({ ...p, user: s.user })],
  'exchange.list': [null, (ctx) => ctx.svc.exchange.list()],
  // đối chiếu dữ liệu (chỉ đọc)
  'reconcile.audit': [null, (ctx, p) => ctx.svc.reconcile.audit(p)],
  'reconcile.compare': [null, (ctx, p) => ctx.svc.reconcile.compare(p)],
  'reconcile.transitLoss': [null, (ctx, p) => ctx.svc.reconcile.transitLoss(p)],
  'reconcile.export': [null, async (ctx, p, s) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const r = await ctx.svc.reconcile.export({ ...p, targetPath: p.targetPath || path.join(ctx.store.root, 'exports', `DoiChieu_${p.kind}_${stamp}.xlsx`) });
    await ctx.store.transaction((tx) => tx.audit('EXPORT', 'REPORT', `RECONCILE_${p.kind}`, null, { format: 'XLSX', file: path.basename(r.path), params: p.params }), { user: s.user.username });
    return r;
  }],
};

const INSTALL_ADMIN_PURPOSES = {
  'data.changeFolder': 'data.changeFolder',
  'data.restore': 'data.restore',
  'archive.archive': 'archive.manage',
  'archive.reopen': 'archive.manage',
  'archive.restoreFile': 'archive.manage',
  'storage.migrate': 'storage.migrate',
  'storage.revert': 'storage.migrate',
  'periods.lock': 'period.lock',
  'periods.unlock': 'period.lock',
  'periods.reopen': 'period.lock',
  'auth.setLoginMode': 'auth.manage',
  'auth.resetByLicense': 'auth.manage',
};

class Router {
  constructor(ctx, { host = {}, log = () => {} } = {}) { this.ctx = ctx; this.host = { ...DEFAULT_HOST, ...host }; this.log = log; this.activeRequests = 0; this.restoring = false; }

  rolesOf(action) { const r = ROUTES[action]; return r ? (r[0] || specRoles[action] || A) : null; }

  async handle(action, payload = {}, token = '') {
    const t0 = Date.now(); const requestId = crypto.randomBytes(6).toString('hex');
    const meta = () => ({ requestId, durationMs: Date.now() - t0, dataVersion: this.ctx.store ? this.ctx.store.dataVersion : null,
      archiveMounted: this.ctx.store ? this.ctx.store.mountedYears() : [] });
    let admitted = false;
    const restore = action === 'data.restore';
    try {
      const route = ROUTES[action]; if (!route) throw new AppError('NOT_FOUND', `Không có chức năng ${action}`);
      const roles = this.rolesOf(action);
      if (ROWVERSION_REQUIRED.has(action) && !Number.isInteger(payload && payload.rowVersion)) {
        throw new AppError('VALIDATION_FAILED', 'Thiếu rowVersion (phiên bản bản ghi đang sửa) — tải lại dữ liệu rồi thao tác lại', { field: 'rowVersion', action });
      }
      let session = null;
      if (!roles.includes(PUBLIC)) {
        needStore(this.ctx);
        session = { ...this.ctx.svc.auth.check(token), token };
        if (!roles.includes(session.user.role)) throw new AppError('FORBIDDEN', `Vai trò ${session.user.role} không dùng được chức năng này`);
      }
      let consumeInstallAdmin = null;
      const installPurpose = INSTALL_ADMIN_PURPOSES[action];
      if (installPurpose && typeof this.host.requireInstallAdmin === 'function') {
        consumeInstallAdmin = await this.host.requireInstallAdmin(installPurpose);
      }
      if (this.restoring || (restore && this.activeRequests)) {
        throw new AppError('DATA_LOCKED', 'Kho đang có tác vụ. Vui lòng thử lại sau.');
      }
      if (restore) this.restoring = true;
      this.activeRequests += 1;
      admitted = true;
      // bản 1.2.5: tra cứu / báo cáo theo khoảng ngày (hoặc kỳ) chạm năm đã lưu trữ → tự mở năm đó ở chế độ chỉ xem
      if (session && this.ctx.svc.archive && payload && (payload.dateFrom || payload.dateTo || payload.periodId || (payload.params && (payload.params.dateFrom || payload.params.dateTo || payload.params.periodId)))) {
        await this.ctx.svc.archive.ensureFor(payload.params && typeof payload.params === 'object' ? { ...payload, ...payload.params } : payload);
      }
      if (typeof consumeInstallAdmin === 'function') consumeInstallAdmin(installPurpose);
      const data = await route[1](this.ctx, payload || {}, session, this.host);
      const warnings = (data && Array.isArray(data.warnings)) ? data.warnings : [];
      if (this.ctx.store && session && action !== 'auth.logout') {
        const backup = this.ctx.svc.backup;
        const run = () => backup.autoDaily();
        (this.host.trackBackground ? this.host.trackBackground('backup.autoDaily', run) : run()).catch((e) => this.log('backup', e));
      }
      return { ok: true, data: data === undefined ? null : data, error: null, warnings, meta: meta() };
    } catch (e) {
      const code = e.code && typeof e.code === 'string' && !/^E[A-Z]+$/.test(e.code) ? e.code : 'INTERNAL';
      if (code === 'INTERNAL') this.log('error', action, `requestId=${requestId}`, e);
      return { ok: false, data: null, error: { code, message: code === 'INTERNAL' ? `Lỗi hệ thống (mã ${requestId}): ${e.message}` : e.message, details: e.details || null }, warnings: [], meta: meta() };
    } finally {
      if (admitted) {
        this.activeRequests -= 1;
        if (restore) this.restoring = false;
      }
    }
  }
}

const DEFAULT_HOST = {
  withRecoveryTicket: () => { throw new AppError('FORBIDDEN', 'Khôi phục bằng giấy phép chỉ có trong bản cài Windows'); },
  openFile: (p) => { if (p && p.path && fs.existsSync(p.path)) return { path: p.path }; return { canceled: true }; },
  openFolder: (p) => (p && p.path ? { path: p.path } : { canceled: true }),
  saveFile: (p) => (p && p.path ? { path: p.path } : { canceled: true }),
  openPath: () => ({ ok: false, message: 'Chỉ mở được trong bản cài Windows' }),
  print: () => ({ ok: false, message: 'In trực tiếp chỉ có trong bản cài — dùng Xuất PDF' }),
};

module.exports = { Router, ROUTES, PUBLIC };
