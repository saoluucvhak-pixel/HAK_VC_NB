'use strict';
/**
 * AppContext — "bộ não" của 1 bản cài đang chạy: file cấu hình máy (đường dẫn thư mục dữ liệu),
 * kho dữ liệu JsonStore và toàn bộ service. Electron main và dev-server đều dùng lớp này (không phụ thuộc Electron).
 *
 * MỘT BẢN CÀI CHO MỌI NHÀ MÁY (chốt 25/09/2026): lúc khởi tạo người dùng chọn đơn vị của máy này
 * (HAK / HAKQN / ĐH / CNHAK …); danh mục đi kèm bản cài (resources/catalog) dùng chung cho mọi đơn vị.
 */
const { hasPendingRestore, pendingRestoreKind } = require('../repo/RestoreJournal');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createStorage, newStore, storageKinds } = require('../repo/createStore');
const { AppError } = require('../../shared/errors');
const { mismatchReason, normalizeMst, validMst, OWNED, licenseValues } = require('../licensing/company');
const { sha256, writeAtomic } = require('../repo/Journal');
const { AuthService, ownerAccountAsync } = require('../services/AuthService');
const { ImportService } = require('../import/ImportService');
const { ImportTemplates } = require('../import/templates');
const { PeriodService } = require('../services/PeriodService');
const { TicketService } = require('../services/TicketService');
const { CatalogService } = require('../services/CatalogService');
const { MasterDataService } = require('../services/MasterDataService');
const { RecordService } = require('../services/RecordService');
const { QueryService } = require('../services/QueryService');
const { SyncReminderService } = require('../services/SyncReminderService');
const { BackupService } = require('../services/BackupService');
const { ArchiveService } = require('../services/ArchiveService');
const { ExchangeService } = require('../services/ExchangeService');
const { ReconcileService } = require('../services/ReconcileService');
const { SubcontractService } = require('../services/SubcontractService');
const { VehicleKmService } = require('../services/VehicleKmService');
const { ReportService } = require('../reports/ReportService');
const { configRegistryMethods } = require('./ConfigRegistry');
const { companyBindingMethods } = require('./CompanyBinding');
const { storageLifecycleMethods } = require('./StorageLifecycle');
const { canonicalCompareKey, canonicalPath, defaultDataFolder, pathsOverlap, syncFolderKind } = require('./pathUtils');

const CATALOG_FILE = path.join(__dirname, '../../resources/catalog/catalog.json');
const CATALOG_TABLES = ['DON_VI', 'XE', 'TUYEN_VC', 'HOP_DONG', 'HOP_DONG_XE', 'PRICE_HISTORY', 'CONFIG', 'USERS'];
const APP_VERSION = require('../../package.json').version;

class AppContext {
  /**
   * @param configFile  file cấu hình máy (Electron: <userData>/dgvc-config.json)
   * @param pdfRenderer hàm in PDF (Electron: printToPDF; kiểm thử: Chromium)
   */
  constructor({ configFile, pdfRenderer = null, catalogFile = CATALOG_FILE, documentsDir = '', defaultStorage = '', licenseCompany = null, log = null } = {}) {
    // log: hàm ghi nhật ký (main.js truyền vào) — chỉ để đo thời gian từng bước khởi tạo; không bao giờ ghi mật khẩu/mã.
    this.log = typeof log === 'function' ? log : null;
    // licenseCompany: () => thông tin công ty đã kiểm tra của giấy phép HAK đang dùng (hoặc null = không đối chiếu: chạy dev / test dịch vụ)
    this.licenseCompany = licenseCompany;
    this.configFile = configFile; this.pdfRenderer = pdfRenderer; this.catalogFile = catalogFile;
    this.defaultFolder = documentsDir ? path.join(documentsDir, 'DGVC_DATA') : defaultDataFolder();
    this.store = null; this.svc = null;
    // Kho mặc định của bản cài MỚI: SQLite (nếu máy hỗ trợ). Có thể đặt 'json' qua tùy chọn / DGVC_DEFAULT_STORAGE (chỉ dùng cho kiểm thử).
    const want = defaultStorage || process.env.DGVC_DEFAULT_STORAGE || 'sqlite';
    this.defaultStorage = want === 'sqlite' && !storageKinds().includes('sqlite') ? 'json' : want;
    this.storageNotice = null;
  }

  _hasData(folder, kind) { return !!folder && (hasPendingRestore(folder) || fs.existsSync(path.join(folder, kind === 'sqlite' ? 'dgvc.sqlite' : 'manifest.json'))); }

  catalog() { return JSON.parse(fs.readFileSync(this.catalogFile, 'utf8')); }

  _license() { try { return this.licenseCompany ? this.licenseCompany() : null; } catch { return null; } }

  /** Giá trị cột DON_VI lấy từ giấy phép (chỉ trường giấy phép có giá trị). */
  licenseValues(lic) { return licenseValues(lic); }

  status() {
    const cfg = this.readConfig();
    const folder = cfg.dataFolder || '';
    const kind = this.storageKind();
    const exists = this._hasData(folder, kind);
    const folderReachable = !!folder && fs.existsSync(folder);
    const offlineVolume = !!folder && (!folderReachable || !exists);
    const manifest = exists ? this._readManifest(folder, kind) : null;
    const auth = this.store && this.svc.auth;
    const loginMode = auth?.settings().mode || null;
    return { initialized: exists && (!!manifest || hasPendingRestore(folder)), configured: !!folder, folderReachable, offlineVolume, dataFolder: folder, defaultDataFolder: this.suggestFolder(), installId: manifest && manifest.installId,
      installCode: manifest && manifest.installCode, unitCode: manifest && manifest.unitCode, schemaVersion: manifest && manifest.schemaVersion,
      loginMode, usersNeedPassword: auth?.usersNeedPassword() || [],
      firstAdminOpen: loginMode === 'LEGACY' && auth.firstAdminOpen(), singleUserName: auth?.singleUserName() || '',
      units: exists ? [] : this.installableUnits(), appVersion: APP_VERSION, opened: !!this.store,
      licenseCompany: (() => { const l = this._license(); return l ? { name: l.TenCty, taxCode: l.MST, address: l.DiaChi, phone: l.SDT } : null; })() };
  }

  /**
   * Khởi tạo bản cài:
   *   mode NEW    : tạo thư mục dữ liệu mới cho `unitCode`, nạp danh mục đi kèm (chỉ hợp đồng mà đơn vị là 1 bên)
   *   mode ATTACH : dùng thư mục dữ liệu có sẵn (cài lại máy, chuyển máy, khôi phục từ ổ khác)
   * Tùy chọn: catalogPackagePath (gói DANH_MUC mới nhất nhận từ nhà máy khác), mirrorFolder (USB / Google Drive).
   */
  async init({ mode = 'NEW', dataFolder, unitCode, catalogPackagePath = '', mirrorFolder = '', loginMode, account, user = { username: 'setup' }, fault = null } = {}) {
    if (!dataFolder) throw new AppError('VALIDATION_FAILED', 'Chọn thư mục dữ liệu');
    if (this.store) throw new AppError('VALIDATION_FAILED', 'Bản cài đã khởi tạo');
    // Đo thời gian từng bước (chẩn đoán máy Windows chậm): tên bước + ms, không kèm dữ liệu nhạy cảm.
    const t0 = Date.now(); let tLast = t0; const steps = [];
    const lap = (name) => { const n = Date.now(); steps.push(`${name}=${n - tLast}ms`); tLast = n; };
    const flush = (outcome) => { try { this.timings = { outcome, totalMs: Date.now() - t0, steps: steps.slice() }; if (this.log) this.log(`setup.init ${mode} ${outcome} total=${Date.now() - t0}ms ${steps.join(' ')}`); } catch { /* chỉ chẩn đoán */ } };
    // Kiểm cấu hình trước khi tạo thư mục hoặc ghi dữ liệu.
    const cfg0 = this.readConfig();
    const lic0 = this._license();
    const cleanFolder = canonicalPath(dataFolder);
    const hasJson = fs.existsSync(path.join(cleanFolder, 'manifest.json')); const hasSqlite = fs.existsSync(path.join(cleanFolder, 'dgvc.sqlite'));
    const hasData = hasJson || hasSqlite;
    if (mode === 'ATTACH') {
      if (!hasData) throw new AppError('NOT_FOUND', `Thư mục ${dataFolder} không có dữ liệu DGVC`);
      // thư mục đã chuyển sang SQLite (có dgvc.sqlite + STORAGE_MIGRATED.json) → dùng SQLite; còn lại giữ JSON (an toàn: JSON là nguồn chính cho tới khi có dấu chuyển)
      const storage = hasSqlite && (!hasJson || fs.existsSync(path.join(cleanFolder, 'STORAGE_MIGRATED.json'))) ? 'sqlite' : 'json';
      const verified = this._verifyAttachIdentity(cleanFolder, storage);
      this._assertNoFolderConflict(cleanFolder, { ignoreMst: lic0 ? lic0.mstKey : '' }, cfg0);
      const before = this.readConfig();
      const configExisted = fs.existsSync(this.configFile);
      const matchedCompany = lic0 ? this._companyMap(before)[lic0.mstKey] : null;
      if (matchedCompany?.databaseId && matchedCompany.databaseId !== verified.databaseId) {
        throw new AppError('INTEGRITY_ERROR', `Thư mục ${dataFolder} có cơ sở dữ liệu (${verified.databaseId}) khác với sổ công ty đã ghim (${matchedCompany.databaseId}).`);
      }
      const { licenseBinding: _oldBinding, ...restBefore } = before;
      this.writeConfig({ ...restBefore, dataFolder, storage });
      try {
        await fault?.('attach_after_write_config');
        this.open();
        await fault?.('attach_after_open');
        await this.migrated;
        await this.bindCompany({ user });
        await fault?.('attach_after_bind');
      } catch (error) {
        const bg = this.migrated;
        this.close();
        try { await bg?.catch(() => {}); } catch { /* tác vụ nền đã kết thúc */ }
        if (configExisted) this.writeConfig(before);
        else { fs.rmSync(this.configFile, { force: true }); fs.rmSync(`${this.configFile}.lkg`, { force: true }); }
        throw error;
      }
      return { mode, ...this.status() };
    }
    if (loginMode !== undefined && !['SINGLE', 'ACCOUNT'].includes(loginMode)) {
      throw new AppError('VALIDATION_FAILED', 'Chọn cách sử dụng phần mềm');
    }
    const owner = loginMode === 'ACCOUNT' ? await ownerAccountAsync(account || {}, unitCode) : null;
    lap('bam-mat-khau');
    if (this.store) throw new AppError('VALIDATION_FAILED', 'Bản cài đã khởi tạo'); // hai lệnh khởi tạo chạy chồng: chỉ một lệnh được qua
    if (hasData) throw new AppError('VALIDATION_FAILED', `Thư mục ${dataFolder} đã có dữ liệu — chọn "Dùng dữ liệu có sẵn" hoặc chọn thư mục khác`);
    this._assertNoFolderConflict(cleanFolder, { ignoreMst: lic0 ? lic0.mstKey : '' }, cfg0);
    const cat = this.catalog().tables;
    const unit = cat.DON_VI.find((u) => u.unit_code === unitCode && u.is_active);
    if (!unit) throw new AppError('VALIDATION_FAILED', `Chọn đơn vị của bản cài (${this.installableUnits().map((u) => u.unitCode).join(' / ')})`);
    const lic = this._license();
    if (lic) {
      const reason = mismatchReason(lic, { name: unit.unit_name, taxCode: unit.tax_code });
      if (reason) throw new AppError('LICENSE_COMPANY_MISMATCH', reason);
      if (!normalizeMst(unit.tax_code)) throw new AppError('VALIDATION_FAILED', `Đơn vị ${unitCode} chưa có mã số thuế trong danh mục nên không đối chiếu được với giấy phép — chọn đơn vị khác`);
    }
    if (fs.existsSync(dataFolder) && fs.readdirSync(dataFolder).length) throw new AppError('VALIDATION_FAILED', `Thư mục ${dataFolder} không trống — chọn thư mục trống`);
    // SQLite (WAL) không chịu được thư mục đồng bộ / ổ mạng → bản cài mới đặt ở đó dùng JSON và được nhắc chuyển thư mục
    const kindNew = syncFolderKind(dataFolder) ? 'json' : this.defaultStorage;
    const beforeCfg = cfg0;
    const configExisted = fs.existsSync(this.configFile);
    const folderExisted = fs.existsSync(dataFolder);
    let store = null;
    try {
      createStorage(dataFolder, { installCode: unitCode, unitCode, installId: `INS-${crypto.randomBytes(5).toString('hex').toUpperCase()}`, appVersion: APP_VERSION }, kindNew);
      lap('tao-kho');
      await fault?.('after_create');
      store = newStore(dataFolder, {}, kindNew).open();
      lap('mo-kho-tam');
      const mine = new Set(cat.HOP_DONG.filter((c) => c.carrier_unit_code === unitCode || c.customer_unit_code === unitCode).map((c) => c.contract_id));
      await store.transaction((tx) => {
        for (const t of CATALOG_TABLES) {
          if (t === 'USERS' && loginMode) continue;
          for (const r of cat[t]) {
            if ((t === 'HOP_DONG' || t === 'HOP_DONG_XE') && !mine.has(r.contract_id)) continue;
            if (t === 'PRICE_HISTORY' && r.contract_id && !mine.has(r.contract_id)) continue;
            const row = { ...r };
            if (t === 'DON_VI' && lic && r.unit_code === unitCode) Object.assign(row, licenseValues(lic));   // cài mới: thông tin công ty đúng như giấy phép
            if (t === 'CONFIG' && r.config_key === 'BACKUP_MIRROR_FOLDER') row.config_value = mirrorFolder || '';
            if (t === 'CONFIG' && r.config_key === 'BACKUP_MIRROR_ENABLED') row.config_value = mirrorFolder ? 'TRUE' : 'FALSE';
            if (t === 'CONFIG' && r.config_key === 'DATA_FOLDER_DEFAULT') row.config_value = dataFolder;
            if (t === 'USERS') Object.assign(row, { password_hash: '', password_salt: '', password_algo: '', must_change_password: true, failed_attempts: 0, locked_until: '', last_login_at: '' });
            tx.insert(t, row);
          }
        }
        if (owner) tx.insert('USERS', owner);
        if (loginMode) tx.setManifest('loginSettings', { mode: loginMode, username: owner?.username || '' });
        tx.audit('SETUP_INIT', 'DATA', unitCode, null, { unitCode, dataFolder, contracts: [...mine], catalog: path.basename(this.catalogFile) });
      }, { user: user.username });
      lap('seed-danh-muc');
      await fault?.('after_seed');
      store.close();
      store = null;
      this.writeConfig({ ...this.readConfig(), dataFolder, storage: kindNew });
      lap('ghi-cau-hinh');
      await fault?.('after_write_config');
      this.open();
      lap('open');
      await fault?.('after_open');
      await this.migrated;
      lap('migrated');
      await this.bindCompany({ user });
      lap('bind-company');
      await fault?.('after_bind');
      flush('OK');
    } catch (error) {
      flush(`LOI:${(error && error.code) || 'khong-ro'}`);
      const bg = this.migrated;
      try { if (store) store.close(); } catch { /* đã đóng */ }
      try { this.close(); } catch { /* chưa mở */ }
      try { await bg?.catch(() => {}); } catch { /* tác vụ nền đã kết thúc */ }   // chờ compaction/backfill nền xong rồi mới xóa thư mục, tránh ghi dở vào thư mục đã dọn
      try {
        if (configExisted) { const raw = Buffer.from(JSON.stringify(beforeCfg, null, 1)); writeAtomic(this.configFile, raw); if (fs.existsSync(`${this.configFile}.lkg`)) writeAtomic(`${this.configFile}.lkg`, raw); }
        else { fs.rmSync(this.configFile, { force: true }); fs.rmSync(`${this.configFile}.lkg`, { force: true }); }
      } catch { /* giữ trạng thái tốt nhất */ }
      try {
        if (folderExisted) {
          for (const entry of fs.readdirSync(dataFolder)) fs.rmSync(path.join(dataFolder, entry), { recursive: true, force: true });
        } else {
          fs.rmSync(dataFolder, { recursive: true, force: true });
        }
      } catch { /* bỏ dở sạch nhất có thể */ }
      throw error;
    }
    let catalogImport = null;
    if (catalogPackagePath) {
      const pv = this.svc.exchange.previewPackage({ filePath: catalogPackagePath, user });
      if (pv.header.packageType !== 'DANH_MUC') throw new AppError('VALIDATION_FAILED', 'Gói khởi tạo phải là gói Danh mục');
      catalogImport = await this.svc.exchange.importPackage({ previewId: pv.previewId, decisions: Object.fromEntries(pv.conflicts.map((c) => [`${c.table}:${c.id}`, 'TAKE'])), user });
    }
    return { mode, ...this.status(), catalogImport };
  }

  open({ takeoverStaleLock = false } = {}) {
    const cfg = this.readConfig();
    const { dataFolder } = cfg;
    if (!dataFolder) throw new AppError('NOT_INITIALIZED', 'Bản cài chưa khởi tạo');
    const cleanFolder = canonicalPath(dataFolder);
    const pre = this.preflightFolder(dataFolder, { requireWrite: true, checkData: true });
    if (!pre.ok) throw new AppError(pre.code, pre.message, { folder: dataFolder, reason: pre.reason || pre.code });
    const kind = this.storageKind();
    const map = this._companyMap(cfg);
    const matched = (cfg.licenseBinding?.mst && map[cfg.licenseBinding.mst])
      || Object.values(map).find((c) => c.dataFolder && canonicalCompareKey(c.dataFolder) === canonicalCompareKey(cleanFolder));
    const expectedMst = cfg.licenseBinding?.mst || matched?.mst || '';
    const expectedUnit = cfg.licenseBinding?.unitCode || matched?.unitCode || '';
    const expectedDbId = cfg.licenseBinding?.databaseId || matched?.databaseId || '';
    const store = newStore(dataFolder, {}, kind).open({ takeoverStaleLock });
    try {
      if (expectedUnit && store.unitCode !== expectedUnit) {
        throw new AppError('LICENSE_COMPANY_MISMATCH', `Kho dữ liệu tại ${cleanFolder} thuộc đơn vị ${store.unitCode}, không phải ${expectedUnit} đã đăng ký.`);
      }
      if (expectedDbId && store.databaseId !== expectedDbId) {
        throw new AppError('INTEGRITY_ERROR', `Kho dữ liệu tại ${cleanFolder} có databaseId ${store.databaseId} không khớp bản đã ghim (${expectedDbId}).`);
      }
      if (expectedMst) {
        const owner = store.get('DON_VI', store.unitCode);
        const ownerMst = normalizeMst(owner?.tax_code);
        if (ownerMst && ownerMst !== expectedMst) {
          throw new AppError('LICENSE_COMPANY_MISMATCH', `Kho dữ liệu tại ${cleanFolder} thuộc MST ${owner.tax_code}, không khớp hồ sơ MST ${expectedMst}.`);
        }
      }
      if (cfg.licenseBinding?.mst && !cfg.licenseBinding.databaseId) {
        const syncedCompanies = matched ? {
          ...map,
          [matched.mst]: { ...matched, canonicalPath: cleanFolder, databaseId: store.databaseId, storage: kind },
        } : cfg.companies;
        this.writeConfig({
          ...cfg,
          ...(syncedCompanies ? { companies: syncedCompanies } : {}),
          licenseBinding: { ...cfg.licenseBinding, canonicalPath: cleanFolder, databaseId: store.databaseId },
        });
      }
    } catch (error) {
      store.close();
      throw error;
    }
    this._attach(store);
    this.migrated = (async () => {
      // bản 1.2.5: dữ liệu định dạng cũ → sao lưu an toàn rồi chuyển sang định dạng gọn, chia tháng (số liệu giữ nguyên)
      if (store.needsCompaction) {
        try { await this.svc.backup.backup({ kind: 'safety', note: 'truoc-doi-dinh-dang-1.2.5', user: { username: 'system' } }); this.compacted = await store.compact(); }
        catch (e) { this.compactError = e.message; }
      }
      // chuyển dữ liệu giá cũ vào PT-TD: kho ĐÃ CÓ kỳ tính → sao lưu an toàn TRƯỚC khi chuyển lần đầu (kỳ đã chốt không đổi số, nhưng luôn có đường lui)
      try { const pend = this.svc.catalog.legacyMigrationPending(); if ((pend.prices || pend.contracts) && store.all('KY_TINH').length) await this.svc.backup.backup({ kind: 'safety', note: 'truoc-chuyen-pt-td', user: { username: 'system' } }); } catch { /* không có sao lưu vẫn chuyển được, nhưng không chặn mở kho */ }
      try { this.codeMethodBackfill = await this.svc.catalog.backfillCodeMethods({ user: { username: 'system' } }); } catch { /* không chặn mở kho */ } // 1.7.0: suy hình thức cho mã đơn giá cũ
      return this.migrateConfig();
    })().catch(() => null);
    return this.store;
  }

  _attach(store) {
    const sessions = this.svc ? this.svc.auth.sessions : null;
    this.store = store;
    const importService = new ImportService(store);
    const backup = new BackupService(store, { reopen: (root) => newStore(root, {}, store.storageKind).open() });
    const machineState = {
      get: () => this.readMachineState(),
      set: (patch) => this.writeMachineState(patch),
    };
    this.svc = {
      auth: new AuthService(store, { machineState }), import: importService, templates: new ImportTemplates(store), periods: new PeriodService(store), tickets: new TicketService(store),
      catalog: new CatalogService(store), master: new MasterDataService(store, { licenseOwned: () => this.licenseOwned() }), records: new RecordService(store, { importService }),
      query: new QueryService(store), sync: new SyncReminderService(store), backup,
      exchange: new ExchangeService(store, { backup }), reports: new ReportService(store, { pdfRenderer: this.pdfRenderer }),
    };
    this.svc.subcontract = new SubcontractService(store, { exchange: this.svc.exchange, importService });
    this.svc.reconcile = new ReconcileService(store, { importService, exchange: this.svc.exchange, subcontract: this.svc.subcontract });
    this.svc.vehicleKm = new VehicleKmService(store);
    this.svc.archive = new ArchiveService(store, { backup });
    if (sessions) this.svc.auth.sessions = sessions; // giữ phiên đăng nhập khi mở lại kho (sau khôi phục)
    this.orphanBatches = importService.cancelOrphans().catch(() => ({ cancelled: [] })); // lô xem trước bỏ dở từ lần chạy trước → CANCELLED
  }

  /** Sau khôi phục sao lưu: store mới → dựng lại service. */
  replaceStore(store) { this._attach(store); }

  close() { if (this.store) { this.store.close(); this.store = null; } }

}

// Gộp các nhóm phương thức đã tách (cùng prototype → chữ ký, `this` và thứ tự gọi không đổi).
Object.assign(AppContext.prototype, configRegistryMethods, companyBindingMethods, storageLifecycleMethods);

module.exports = { AppContext, defaultDataFolder, syncFolderKind, canonicalPath, canonicalCompareKey, pathsOverlap, CATALOG_FILE };
