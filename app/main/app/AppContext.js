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
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createStorage, newStore, storageKinds } = require('../repo/createStore');
const { sha256, writeAtomic } = require('../repo/Journal');
const { SCHEMA, decodeRows, relOf } = require('../repo/JsonStore');
const { STORAGE_USER_VERSION } = require('../repo/SqliteStore');
// Loại kho của bản cài lấy từ cấu hình máy (dgvc-config.json: storage). Mặc định 'json'; chỉ trình di chuyển (migrateStorage) mới đặt 'sqlite'. Không đọc biến môi trường.
const { AppError } = require('../../shared/errors');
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
const { mismatchReason, normalizeMst, validMst, OWNED, licenseValues } = require('../licensing/company');

const CATALOG_FILE = path.join(__dirname, '../../resources/catalog/catalog.json');
const CATALOG_TABLES = ['DON_VI', 'XE', 'TUYEN_VC', 'HOP_DONG', 'HOP_DONG_XE', 'PRICE_HISTORY', 'CONFIG', 'USERS'];
const APP_VERSION = require('../../package.json').version;
const COMPANY_REGISTRY_VERSION = 1;
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isRegistryMst = (value) => typeof value === 'string' && /^\d{10}(?:-?\d{3})?$/.test(value);

function assertSafePathInput(p) {
  const s = String(p == null ? '' : p).trim();
  if (!s || s.includes('\0')) throw new AppError('VALIDATION_FAILED', 'Đường dẫn thư mục dữ liệu không hợp lệ.');
  if (/^\\\\[.?]\\/.test(s)) throw new AppError('VALIDATION_FAILED', 'Không hỗ trợ đường dẫn thiết bị Windows cho thư mục dữ liệu.');
  return s;
}

function canonicalPath(p) {
  const raw = assertSafePathInput(p);
  const resolved = path.resolve(raw);
  const missing = [];
  let probe = resolved;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    missing.unshift(path.basename(probe));
    probe = parent;
  }
  let realBase = probe;
  if (fs.existsSync(probe)) {
    try { realBase = fs.realpathSync.native ? fs.realpathSync.native(probe) : fs.realpathSync(probe); } catch { realBase = probe; }
  }
  return missing.length ? path.join(realBase, ...missing) : realBase;
}

function canonicalCompareKey(p) {
  const norm = canonicalPath(p);
  return process.platform === 'win32' ? norm.toLowerCase() : norm;
}

function pathsOverlap(a, b) {
  const ka = canonicalCompareKey(a);
  const kb = canonicalCompareKey(b);
  const withSep = (x) => (x.endsWith(path.sep) ? x : x + path.sep);
  return ka === kb || ka.startsWith(withSep(kb)) || kb.startsWith(withSep(ka));
}

function validateRegistry(config) {
  if (!isObject(config)) throw new AppError('VALIDATION_FAILED', 'Cấu hình DGVC phải là một đối tượng JSON.');
  const { companyRegistryVersion, companies } = config;
  if (companyRegistryVersion !== undefined && companyRegistryVersion !== COMPANY_REGISTRY_VERSION) {
    throw new AppError('VALIDATION_FAILED', 'Phiên bản sổ công ty không được hỗ trợ. Dùng phiên bản DGVC tương thích.');
  }
  if (companies === undefined) return;
  if (!isObject(companies)) throw new AppError('VALIDATION_FAILED', 'Danh sách công ty trong cấu hình không hợp lệ.');
  const seenPaths = [];
  for (const [mst, company] of Object.entries(companies)) {
    if (!/^\d{10}(?:\d{3})?$/.test(mst) || !isObject(company) || company.mst !== mst ||
        typeof company.name !== 'string' || typeof company.dataFolder !== 'string' || !company.dataFolder.trim() ||
        !['', 'json', 'sqlite', undefined].includes(company.storage) ||
        !['ACTIVE', 'REMOVED', undefined].includes(company.status) ||
        (company.removedAt !== undefined && typeof company.removedAt !== 'string') ||
        (company.databaseId !== undefined && (typeof company.databaseId !== 'string' || !company.databaseId.trim())) ||
        (company.canonicalPath !== undefined && typeof company.canonicalPath !== 'string')) {
      throw new AppError('VALIDATION_FAILED', 'Có hồ sơ công ty không hợp lệ trong cấu hình DGVC.');
    }
    for (const prev of seenPaths) {
      if (pathsOverlap(company.dataFolder, prev.dataFolder)) {
        throw new AppError('VALIDATION_FAILED', `Thư mục dữ liệu của công ty ${mst} trùng hoặc lồng với công ty ${prev.mst}.`);
      }
    }
    seenPaths.push({ mst, dataFolder: company.dataFolder });
  }
}

/** Thư mục dữ liệu có nằm trong vùng đồng bộ / ổ mạng không? SQLite (WAL) cần `-shm` và không chịu được trình đồng bộ giữa chừng → không chuyển, chỉ cảnh báo. */
function syncFolderKind(p) {
  const candidates = [String(p || '')];
  try { if (p) candidates.push(canonicalPath(p)); } catch { /* đường dẫn chưa hợp lệ hoặc chưa truy cập được */ }
  for (const s of candidates) {
    if (/^\\\\/.test(s) || /^\/\//.test(s)) return 'NETWORK';
    const m = /(onedrive|google ?drive|dropbox|icloud|my drive|box sync)/i.exec(s);
    if (m) return m[1].toUpperCase().replace(/\s+/g, '');
  }
  return '';
}

function defaultDataFolder() {
  const docs = process.platform === 'win32' ? path.join(os.homedir(), 'Documents') : path.join(os.homedir(), 'Documents');
  return path.join(docs, 'DGVC_DATA');
}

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

  readConfig() {
    let text;
    try { text = fs.readFileSync(this.configFile, 'utf8'); }
    catch (error) {
      if (error.code === 'ENOENT') return {};
      throw new AppError('STORAGE_ERROR', 'Không đọc được cấu hình DGVC. Kiểm tra thư mục cài đặt và quyền đọc.');
    }
    let config;
    try { config = JSON.parse(text); }
    catch { throw new AppError('VALIDATION_FAILED', 'Cấu hình DGVC bị hỏng. Giữ nguyên tệp để khôi phục trước khi tiếp tục.'); }
    validateRegistry(config);
    return config;
  }

  /** Ghi nguyên tử sau khi flush tệp tạm. Lưu kèm bản Last-Known-Good (.lkg) khi hồ sơ hợp lệ. */
  writeConfig(c) {
    this.readConfig();
    validateRegistry(c);
    const next = { ...c, companyRegistryVersion: COMPANY_REGISTRY_VERSION };
    const raw = Buffer.from(JSON.stringify(next, null, 1));
    writeAtomic(this.configFile, raw);
    if (next.dataFolder || Object.keys(next.companies || {}).length) {
      try { writeAtomic(`${this.configFile}.lkg`, raw); } catch { /* lkg là bản dự phòng bổ sung */ }
    }
  }

  /** Đọc và kiểm chứng bản cấu hình Last-Known-Good (.lkg) để phục hồi tường minh khi dgvc-config.json hỏng. Null nếu không có; hỏng → AppError (không bao giờ dùng bản hỏng). */
  inspectLkgConfig() {
    const lkg = `${this.configFile}.lkg`;
    if (!fs.existsSync(lkg)) return null;
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(lkg, 'utf8')); } catch { throw new AppError('VALIDATION_FAILED', 'Bản cấu hình dự phòng (.lkg) cũng bị hỏng — không dùng được.'); }
    try { validateRegistry(cfg); } catch (e) { throw new AppError('VALIDATION_FAILED', `Bản cấu hình dự phòng (.lkg) không hợp lệ: ${e.message}`); }
    return cfg;
  }

  /** Tóm tắt bản .lkg để người dùng xem TRƯỚC khi khôi phục: công ty (tên, MST, thư mục, còn dữ liệu không), công ty đang mở, thời điểm ghi. */
  describeLkgConfig() {
    const cfg = this.inspectLkgConfig();
    if (!cfg) return null;
    const map = this._companyMap(cfg);
    let savedAt = ''; try { savedAt = fs.statSync(`${this.configFile}.lkg`).mtime.toISOString(); } catch { /* không đọc được thời gian */ }
    const kindOf = (c) => (c.storage === 'sqlite' || c.storage === 'json' ? c.storage : (fs.existsSync(path.join(c.dataFolder || '', 'dgvc.sqlite')) ? 'sqlite' : 'json'));
    return {
      savedAt, activeMst: (cfg.licenseBinding && cfg.licenseBinding.mst) || '', dataFolder: cfg.dataFolder || '',
      companies: Object.values(map).filter((c) => c.status !== 'REMOVED').map((c) => ({ mst: c.mst, name: c.name, dataFolder: c.dataFolder, exists: this._hasData(c.dataFolder, kindOf(c)) })),
    };
  }

  /** Khôi phục cấu hình từ .lkg. Tệp hỏng được GIỮ lại (dgvc-config.json.corrupt-<thời gian>) để điều tra; chỉ ghi khi .lkg hợp lệ. Trả { config, backup }. */
  restoreConfigFromLkg() {
    const cfg = this.inspectLkgConfig();
    if (!cfg) throw new AppError('NOT_FOUND', 'Không có bản cấu hình dự phòng (.lkg) hợp lệ.');
    let backup = '';
    if (fs.existsSync(this.configFile)) {
      backup = `${this.configFile}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      fs.copyFileSync(this.configFile, backup);
    }
    writeAtomic(this.configFile, Buffer.from(JSON.stringify(cfg, null, 1)));
    this.readConfig(); // phải đọc lại được sau khi ghi, nếu không coi như thất bại
    return { config: cfg, backup };
  }

  machineStateFilePath() {
    return this.machineStateFile || (this.configFile ? path.join(path.dirname(this.configFile), 'machine-state.json') : '');
  }

  readMachineState() {
    const f = this.machineStateFilePath();
    if (!f) return {};
    let text;
    try { text = fs.readFileSync(f, 'utf8'); }
    catch (error) {
      if (error.code === 'ENOENT') return {};
      throw new AppError('INTEGRITY_ERROR', 'Không đọc được tệp trạng thái bảo mật machine-state.json.');
    }
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { throw new AppError('INTEGRITY_ERROR', 'Tệp trạng thái bảo mật machine-state.json bị hỏng.'); }
    if (!isObject(parsed)) throw new AppError('INTEGRITY_ERROR', 'Cấu trúc tệp trạng thái bảo mật không hợp lệ.');
    return parsed;
  }

  writeMachineState(patch) {
    const f = this.machineStateFilePath();
    if (!f) return;
    try {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      const current = this.readMachineState();
      const updated = { ...current, ...patch };
      writeAtomic(f, Buffer.from(JSON.stringify(updated, null, 1)));
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('STORAGE_ERROR', `Không ghi được trạng thái bảo mật máy: ${error.message}`);
    }
  }

  /**
   * Đặt lại neo mốc thời gian giấy phép — CHỈ gọi từ luồng kích hoạt đã xác minh giấy phép HAK mới (KCS-F1).
   * Nếu machine-state.json hỏng: giữ nguyên bản hỏng làm bằng chứng (đổi tên .corrupt-<thời gian>) rồi ghi tệp mới; không xóa dữ liệu khác.
   */
  resetLicenseClockAnchor(maxSec) {
    const f = this.machineStateFilePath();
    if (!f) return;
    try { this.readMachineState(); } catch (error) {
      if (!(error instanceof AppError)) throw error;
      try { fs.renameSync(f, `${f}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`); } catch (e) {
        throw new AppError('LICENSE_CLOCK_INVALID', `Không cách ly được tệp trạng thái máy bị hỏng (${e.code || 'lỗi tệp'}). Đóng ứng dụng khác/antivirus đang giữ tệp rồi thử lại; dữ liệu không bị ảnh hưởng.`);
      }
    }
    this.writeMachineState({ licenseClockMaxSec: maxSec });
  }

  /** Kiểm tra tiền điều kiện thư mục / ổ đĩa (read-only/offline/locked) mà không tạo kho trắng. */
  preflightFolder(folder, { requireWrite = true, checkData = false } = {}) {
    if (!folder) return { ok: false, code: 'NOT_INITIALIZED', message: 'Chưa cấu hình thư mục dữ liệu.' };
    const cleanFolder = canonicalPath(folder);
    if (!fs.existsSync(cleanFolder)) {
      return { ok: false, code: 'VOLUME_OFFLINE', folder: cleanFolder, message: `Không truy cập được thư mục dữ liệu ${folder} (ổ đĩa chưa gắn hoặc đã rút). Không tạo kho trắng mới.` };
    }
    let st;
    try { st = fs.statSync(cleanFolder); } catch (e) {
      return { ok: false, code: 'VOLUME_OFFLINE', folder: cleanFolder, message: `Không đọc được thư mục dữ liệu ${folder}: ${e.message}` };
    }
    if (!st.isDirectory()) {
      return { ok: false, code: 'VALIDATION_FAILED', folder: cleanFolder, message: `${folder} không phải là thư mục.` };
    }
    if (requireWrite) {
      const probe = path.join(cleanFolder, `.dgvc-probe-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
      try {
        fs.writeFileSync(probe, 'ok', { flag: 'wx' });
      } catch (e) {
        if (['EROFS', 'EACCES', 'EPERM'].includes(e.code)) {
          return { ok: false, code: 'STORAGE_ERROR', reason: 'READ_ONLY', folder: cleanFolder, message: `Thư mục dữ liệu ${folder} chỉ đọc hoặc không có quyền ghi (${e.code}).` };
        }
        return { ok: false, code: 'STORAGE_ERROR', folder: cleanFolder, message: `Không thể ghi vào thư mục dữ liệu ${folder}: ${e.message}` };
      } finally {
        try { if (fs.existsSync(probe)) fs.rmSync(probe, { force: true }); } catch { /* bỏ qua */ }
      }
    }
    const hasJson = fs.existsSync(path.join(cleanFolder, 'manifest.json'));
    const hasSqlite = fs.existsSync(path.join(cleanFolder, 'dgvc.sqlite'));
    const pendingRestore = hasPendingRestore(cleanFolder);
    const kind = hasSqlite && (!hasJson || fs.existsSync(path.join(cleanFolder, 'STORAGE_MIGRATED.json'))) ? 'sqlite' : hasJson ? 'json' : '';
    const locked = fs.existsSync(path.join(cleanFolder, '.lock'));
    if (checkData && !hasJson && !hasSqlite && !pendingRestore) {
      return { ok: false, code: 'NOT_FOUND', folder: cleanFolder, locked, hasData: false, message: `Thư mục ${folder} không chứa dữ liệu DGVC.` };
    }
    return { ok: true, folder: cleanFolder, kind, hasData: hasJson || hasSqlite || pendingRestore, pendingRestore, locked };
  }
  /** Thông tin kho cho màn hình Cài đặt: loại kho, vùng đồng bộ, dấu chuyển, khả năng chuyển / quay lại. */
  storageInfo() {
    const kind = this.storageKind(); const folder = this.readConfig().dataFolder || '';
    let sqliteOk = true; try { require('node:sqlite'); } catch { sqliteOk = false; }
    let marker = null; try { marker = JSON.parse(fs.readFileSync(path.join(folder, 'STORAGE_MIGRATED.json'), 'utf8')); } catch { /* chưa chuyển */ }
    const sync = syncFolderKind(folder);
    const canRevert = kind === 'sqlite' && !!marker && !!this.store && this.store.dataVersion <= marker.sourceDataVersion + 1;
    return { storage: kind, dataFolder: folder, sqliteAvailable: sqliteOk, syncFolder: sync, migratedAt: marker ? marker.migratedAt : null, sourceDataVersion: marker ? marker.sourceDataVersion : null,
      canMigrate: kind === 'json' && sqliteOk && !sync, canRevert, blockedReason: kind !== 'json' ? '' : !sqliteOk ? 'Môi trường không hỗ trợ SQLite' : sync ? `Thư mục dữ liệu nằm trong vùng đồng bộ / ổ mạng (${sync}) — chuyển sang ổ cục bộ cố định (vd D:\\DGVC_DATA) trước` : '' };
  }
  /** Loại kho đang dùng của bản cài này. */
  storageKind() {
    const cfg = this.readConfig();
    if (cfg.storage === 'sqlite' || cfg.storage === 'json') return cfg.storage;
    const f = cfg.dataFolder || '';
    const pendingKind = pendingRestoreKind(f);
    if (pendingKind) return pendingKind;
    if (f && fs.existsSync(path.join(f, 'manifest.json'))) return 'json'; // bản cài cũ chưa nâng cấp
    if (f && fs.existsSync(path.join(f, 'dgvc.sqlite'))) return 'sqlite';
    return this.defaultStorage; // bản cài mới
  }
  /** Đọc manifest của thư mục dữ liệu theo loại kho (không mở kho, không khóa). */
  _readManifest(folder, kind) {
    try {
      if (kind === 'sqlite') {
        const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(path.join(folder, 'dgvc.sqlite'), { readOnly: true });
        try { return JSON.parse(db.prepare('SELECT "value" FROM "_meta" WHERE "key"=?').get('manifest').value); } finally { db.close(); }
      }
      return JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
    } catch { return null; }
  }
  /** Xác minh kho gắn vào trước khi Store có thể sửa schema hoặc chạy migration. */
  _verifyAttachIdentity(folder, kind, { license = this._license(), knownMst = false, unitCode = '', expectedDatabaseId = '' } = {}) {
    const safeFolder = canonicalPath(folder);
    const invalid = (message) => new AppError('INTEGRITY_ERROR', message);
    const verifyManifest = (manifest) => {
      if (manifest?.app !== 'DGVC' || manifest.schemaVersion !== SCHEMA.schemaVersion || !manifest.unitCode) {
        throw invalid('Không xác minh được dữ liệu DGVC và phiên bản lược đồ của thư mục đã chọn.');
      }
      if (unitCode && manifest.unitCode !== unitCode) {
        throw new AppError('VALIDATION_FAILED', `Thư mục này là dữ liệu của đơn vị ${manifest.unitCode}, không phải ${unitCode}.`);
      }
      const dbId = manifest.databaseId || `legacy:${manifest.installId}`;
      if (expectedDatabaseId && dbId !== expectedDatabaseId) {
        throw invalid(`Thư mục này thuộc một cơ sở dữ liệu khác (databaseId không khớp: ${dbId} ≠ ${expectedDatabaseId}).`);
      }
      return { ...manifest, databaseId: dbId };
    };
    let row; let manifest;
    try {
      if (kind === 'sqlite') {
        const { DatabaseSync } = require('node:sqlite');
        const db = new DatabaseSync(path.join(safeFolder, 'dgvc.sqlite'), { readOnly: true });
        try {
          if (db.prepare('PRAGMA user_version').get().user_version > STORAGE_USER_VERSION) {
            throw invalid('Kho SQLite dùng phiên bản mới hơn phiên bản DGVC đang chạy.');
          }
          manifest = verifyManifest(JSON.parse(db.prepare('SELECT "value" FROM "_meta" WHERE "key"=?').get('manifest')?.value ?? 'null'));
          if (license) row = db.prepare('SELECT unit_name, tax_code FROM DON_VI WHERE unit_code=?').get(manifest.unitCode);
        } finally { db.close(); }
      } else {
        manifest = verifyManifest(this._readManifest(safeFolder, kind));
        if (license) {
          const rel = relOf('DON_VI', null);
          const file = fs.readFileSync(path.join(safeFolder, rel));
          if (sha256(file) !== manifest.files?.[rel]?.sha256) throw invalid('Danh mục chủ dữ liệu không khớp với manifest.');
          const table = JSON.parse(file.toString('utf8'));
          if (table.table !== 'DON_VI') throw invalid('Danh mục chủ dữ liệu không hợp lệ.');
          row = decodeRows(table).find((unit) => unit.unit_code === manifest.unitCode);
        }
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw invalid('Không đọc được thông tin định danh của kho dữ liệu đã chọn.');
    }
    if (!license) return manifest;
    if (!row || (knownMst && !validMst(normalizeMst(row.tax_code)))) throw invalid('Không xác minh được đơn vị sở hữu của kho dữ liệu.');
    const reason = mismatchReason(license, { name: row.unit_name, taxCode: row.tax_code });
    if (reason) throw new AppError('LICENSE_COMPANY_MISMATCH', reason);
    return manifest;
  }

  _assertNoFolderConflict(folder, { ignoreMst = '' } = {}, cfg = this.readConfig()) {
    const clean = canonicalPath(folder);
    for (const [mst, entry] of Object.entries(this._companyMap(cfg))) {
      if (ignoreMst && mst === ignoreMst) continue;
      if (pathsOverlap(clean, entry.dataFolder)) {
        throw new AppError('VALIDATION_FAILED', `Thư mục ${clean} trùng hoặc chồng lấn với dữ liệu của "${entry.name}" (MST ${mst}) tại ${entry.dataFolder}.`);
      }
    }
    return clean;
  }

  verifyExpiredRecoveryProfile(mst) {
    const config = this.readConfig();
    if (!config.dataFolder || config.licenseBinding?.mst !== mst) {
      throw new AppError('FORBIDDEN', 'Giấy phép hết hạn không khớp hồ sơ đang dùng.');
    }
    const kind = this.storageKind();
    const manifest = this._verifyAttachIdentity(config.dataFolder, kind, {
      license: { mstKey: mst, MST: mst, TenCty: config.licenseBinding.name },
      knownMst: true,
      unitCode: config.licenseBinding.unitCode,
      expectedDatabaseId: config.licenseBinding.databaseId || this._companyMap(config)[mst]?.databaseId || '',
    });
    return { folder: config.dataFolder, canonicalFolder: canonicalPath(config.dataFolder), kind, installId: manifest.installId, databaseId: manifest.databaseId };
  }

  _hasData(folder, kind) { return !!folder && (hasPendingRestore(folder) || fs.existsSync(path.join(folder, kind === 'sqlite' ? 'dgvc.sqlite' : 'manifest.json'))); }
  catalog() { return JSON.parse(fs.readFileSync(this.catalogFile, 'utf8')); }

  /** Đơn vị chọn được khi khởi tạo (mọi đơn vị trong danh mục đi kèm, kèm hợp đồng mà đơn vị là 1 bên). */
  installableUnits() {
    const cat = this.catalog().tables; const lic = this._license();
    return cat.DON_VI.filter((u) => u.is_active).sort((a, b) => a.sign_priority - b.sign_priority).map((u) => ({
      unitCode: u.unit_code, unitName: u.unit_name, factoryName: u.factory_name || '', address: u.address || '', taxCode: u.tax_code || '',
      matchesLicense: !lic || normalizeMst(u.tax_code) === lic.mstKey,
      contracts: cat.HOP_DONG.filter((c) => c.carrier_unit_code === u.unit_code || c.customer_unit_code === u.unit_code)
        .map((c) => ({ contractCode: c.contract_code, role: c.carrier_unit_code === u.unit_code ? 'CARRIER' : 'CUSTOMER', other: c.carrier_unit_code === u.unit_code ? c.customer_unit_code : c.carrier_unit_code })) }));
  }

  _license() { try { return this.licenseCompany ? this.licenseCompany() : null; } catch { return null; } }

  /** Công ty của dữ liệu đang mở: đơn vị của bản cài trong DON_VI. */
  dataCompany() {
    const u = this.store && this.store.get('DON_VI', this.store.unitCode);
    return u ? { unitCode: u.unit_code, name: u.unit_name, taxCode: u.tax_code || '' } : null;
  }

  /** Giá trị cột DON_VI lấy từ giấy phép (chỉ trường giấy phép có giá trị). */
  licenseValues(lic) { return licenseValues(lic); }

  /** Trường hồ sơ công ty đang bị KHÓA theo giấy phép (không sửa tay): { unitCode, columns, keys, values } hoặc null khi không có giấy phép. */
  licenseOwned() {
    const lic = this._license(); if (!lic || !this.store) return null;
    const values = this.licenseValues(lic); const own = OWNED.filter((o) => values[o.col] !== undefined);
    return { unitCode: this.store.unitCode, columns: own.map((o) => o.col), keys: own.map((o) => o.key), values };
  }

  /** Lý do giấy phép `lic` (công ty đã kiểm tra) không khớp dữ liệu trên máy (so mã số thuế), hoặc null. */
  companyMismatch(lic = this._license()) {
    const d = lic && this.dataCompany();
    return d ? mismatchReason(lic, d) : null;
  }

  /**
   * Đối chiếu giấy phép ↔ dữ liệu trên máy (mỗi lần mở và sau khi cấp phép): khác mã số thuế → ném LICENSE_COMPANY_MISMATCH kèm lý do rõ.
   * Khớp (hoặc dữ liệu chưa có mã số thuế) → thông tin công ty (tên, địa chỉ, điện thoại, MST) lấy theo giấy phép khi giấy phép mới / đổi;
   * ghi nhật ký LICENSE_COMPANY_SYNC. Giữ dấu vết đối chiếu trong file cấu hình máy để Setup (chế độ Cập nhật) đối chiếu không cần mở dữ liệu.
   */
  async bindCompany({ user = { username: 'system' } } = {}) {
    const lic = this._license(); if (!lic || !this.store) return { state: 'skip' };
    const reason = this.companyMismatch(lic);
    if (reason) { const d = this.dataCompany(); throw new AppError('LICENSE_COMPANY_MISMATCH', reason, { license: { name: lic.TenCty, taxCode: lic.MST }, data: { name: d.name, taxCode: d.taxCode } }); }
    const unit = this.store.get('DON_VI', this.store.unitCode);
    const hash = crypto.createHash('sha256').update(JSON.stringify([lic.TenCty, lic.MST, lic.DiaChi, lic.SDT, lic.NhaMay])).digest('hex');
    const cfg = this.readConfig();
    // trường giấy phép sở hữu: LUÔN theo giấy phép (sửa tay hay gói dữ liệu ghi đè đều bị đưa về giá trị trong giấy phép)
    const want = this.licenseValues(lic);
    const patch = Object.fromEntries(Object.entries(want).filter(([k, v]) => (unit[k] || '') !== v));
    let synced = false; const adoptedTaxCode = !unit.tax_code && !!patch.tax_code;
    // các thay đổi theo giấy phép (để báo người dùng): [{field, label, before, after}]
    const label = Object.fromEntries(OWNED.map((o) => [o.col, o.label]));
    const changes = Object.entries(patch).map(([field, after]) => ({ field, label: label[field] || field, before: unit[field] || '', after }));
    if (Object.keys(patch).length) {
      await this.store.transaction((tx) => { const { before } = tx.update('DON_VI', unit.unit_code, patch); tx.audit('LICENSE_COMPANY_SYNC', 'DON_VI', unit.unit_code, Object.fromEntries(Object.keys(patch).map((k) => [k, before[k]])), patch, { reason: 'Thông tin công ty theo giấy phép HAK (CapPhep)' }); }, { user: user.username });
      synced = true;
    }
    const cfg2 = this.readConfig();
    const rawFolder = cfg.dataFolder || cfg2.dataFolder;
    const folder = canonicalPath(rawFolder);
    const dbId = this.store.databaseId;
    const prevMap = this._companyMap(cfg2);
    const prevEntry = prevMap[lic.mstKey] || {};
    this.writeConfig({
      ...cfg2,
      dataFolder: rawFolder,
      licenseBinding: {
        mst: lic.mstKey, name: lic.TenCty, unitCode: unit.unit_code, hash,
        dataFolder: rawFolder, canonicalPath: folder, databaseId: dbId,
      },
      companies: {
        ...prevMap,
        [lic.mstKey]: {
          ...prevEntry,
          status: 'ACTIVE',
          mst: lic.mstKey, name: lic.TenCty, unitCode: unit.unit_code,
          dataFolder: rawFolder, canonicalPath: folder, databaseId: dbId,
          storage: cfg2.storage || this.storageKind(), lastOpenedAt: new Date().toISOString(),
        },
      },
    });
    return { state: 'ok', synced, adoptedTaxCode, changes };
  }

  /** Sổ công ty trên máy này: mỗi công ty (theo mã số thuế) một thư mục dữ liệu; được ghi khi cấp phép / mở dữ liệu. Bản cài cũ: dựng từ licenseBinding. */
  /** Khi đổi loại kho (JSON↔SQLite) của công ty đang mở, ghi cùng lúc vào sổ công ty để `selectCompany` không mở lại kho cũ đã đóng băng. */
  _withRegistryStorage(cfg) {
    const mst = cfg.licenseBinding && cfg.licenseBinding.mst;
    const map = this._companyMap(cfg);
    if (!mst || !map[mst] || !cfg.storage) return cfg;
    return { ...cfg, companies: { ...map, [mst]: { ...map[mst], storage: cfg.storage } } };
  }

  _companyMap(cfg = this.readConfig()) {
    const map = { ...(cfg.companies || {}) };
    const b = cfg.licenseBinding;
    if (b && b.mst && !map[b.mst] && (b.dataFolder || cfg.dataFolder)) {
      map[b.mst] = {
        mst: b.mst, name: b.name, unitCode: b.unitCode,
        dataFolder: b.dataFolder || cfg.dataFolder,
        ...(b.canonicalPath ? { canonicalPath: b.canonicalPath } : {}),
        ...(b.databaseId ? { databaseId: b.databaseId } : {}),
        storage: cfg.storage || '', lastOpenedAt: '',
      };
    }
    return map;
  }
  /** Danh sách công ty có dữ liệu trên máy (mới mở gần nhất trước); mặc định ẩn hồ sơ đã gỡ (tombstone). */
  companies({ includeRemoved = false } = {}) {
    return Object.values(this._companyMap())
      .filter((c) => includeRemoved || c.status !== 'REMOVED')
      .map((c) => ({ ...c, removed: c.status === 'REMOVED', exists: this._hasData(c.dataFolder, c.storage === 'sqlite' || c.storage === 'json' ? c.storage : (fs.existsSync(path.join(c.dataFolder || '', 'dgvc.sqlite')) ? 'sqlite' : 'json')) }))
      .sort((a, b) => String(b.lastOpenedAt).localeCompare(String(a.lastOpenedAt)));
  }
  /** Gỡ hồ sơ công ty khỏi sổ chọn nhanh (tombstone): giữ nguyên thư mục dữ liệu, USERS, backups và giấy phép lưu trữ. */
  removeCompany(mst) {
    const cfg = this.readConfig();
    const map = this._companyMap(cfg);
    const c = map[mst];
    if (!c) throw new AppError('NOT_FOUND', 'Công ty này chưa có trong danh sách');
    const isActive = (cfg.licenseBinding?.mst === mst)
      || (cfg.dataFolder && canonicalCompareKey(cfg.dataFolder) === canonicalCompareKey(c.dataFolder));
    if (isActive && this.store) this.close();
    const nextCompanies = {
      ...map,
      [mst]: { ...c, status: 'REMOVED', removedAt: new Date().toISOString() },
    };
    if (isActive) {
      const { dataFolder, storage, licenseBinding, previousDataFolder, ...rest } = cfg;
      this.writeConfig({ ...rest, companies: nextCompanies });
    } else {
      this.writeConfig({ ...cfg, companies: nextCompanies });
    }
    return { removed: true, mst, preservedFolder: c.dataFolder, databaseId: c.databaseId || '' };
  }
  /** Xuất sổ công ty để chuyển máy (chỉ tên / MST / thư mục / loại kho / databaseId — KHÔNG có giấy phép: giấy phép gắn với từng máy, máy mới phải xin cấp lại). */
  exportCompanies() {
    return {
      format: 'dgvc-companies-v1',
      exportedAt: new Date().toISOString(),
      companies: Object.values(this._companyMap()).map((c) => ({
        mst: c.mst, name: c.name, unitCode: c.unitCode, dataFolder: c.dataFolder,
        ...(c.databaseId ? { databaseId: c.databaseId } : {}),
        storage: c.storage || '',
      })),
    };
  }
  /** Nhập sổ công ty (gộp): công ty đã có trên máy giữ nguyên; công ty mới được thêm (thư mục có thể chưa tồn tại — dùng "Tìm lại thư mục"). */
  importCompanies(doc) {
    if (!doc || doc.format !== 'dgvc-companies-v1' || !Array.isArray(doc.companies)) throw new AppError('VALIDATION_FAILED', 'Không phải file danh sách công ty của DGVC.');
    const cfg = this.readConfig(); const map = this._companyMap(cfg); const added = []; const kept = [];
    for (const c of doc.companies.slice(0, 200)) {
      if (!isObject(c) || !isRegistryMst(c.mst) || typeof c.name !== 'string' || typeof c.dataFolder !== 'string' || !c.dataFolder.trim()) {
        throw new AppError('VALIDATION_FAILED', 'Dòng công ty trong file nhập không hợp lệ. Kiểm tra mã số thuế và thư mục dữ liệu.');
      }
      const mst = c.mst.replace('-', '');
      if (map[mst]) { kept.push(mst); continue; }
      map[mst] = {
        mst, name: c.name.slice(0, 200), unitCode: String(c.unitCode || '').slice(0, 40),
        dataFolder: c.dataFolder,
        ...(typeof c.databaseId === 'string' && c.databaseId.trim() ? { databaseId: c.databaseId.trim().slice(0, 80) } : {}),
        storage: c.storage === 'sqlite' || c.storage === 'json' ? c.storage : '', lastOpenedAt: '',
      };
      added.push(mst);
    }
    this.writeConfig({ ...cfg, companies: map });
    return { added, kept };
  }
  /** Trỏ lại thư mục dữ liệu của một công ty (sau khi chuyển máy / đổi ổ). Thư mục phải có dữ liệu DGVC đúng đơn vị đã ghi. */
  relinkCompany(mst, folder, { allowDifferentDatabase = false } = {}) {
    const cfg = this.readConfig(); const map = this._companyMap(cfg); const c = map[mst];
    if (!c) throw new AppError('NOT_FOUND', 'Công ty này chưa có trong danh sách');
    const cleanFolder = canonicalPath(folder);
    const hasJson = fs.existsSync(path.join(cleanFolder, 'manifest.json'));
    const hasSqlite = fs.existsSync(path.join(cleanFolder, 'dgvc.sqlite'));
    const kind = hasSqlite && (!hasJson || fs.existsSync(path.join(cleanFolder, 'STORAGE_MIGRATED.json'))) ? 'sqlite' : hasJson ? 'json' : null;
    if (!kind) throw new AppError('NOT_FOUND', `Thư mục ${folder} không có dữ liệu DGVC`);
    const manifest = this._verifyAttachIdentity(cleanFolder, kind, {
      license: { mstKey: c.mst, MST: c.mst, TenCty: c.name },
      knownMst: true,
      unitCode: c.unitCode,
      expectedDatabaseId: allowDifferentDatabase ? '' : (c.databaseId || ''),
    });
    this._assertNoFolderConflict(cleanFolder, { ignoreMst: mst }, cfg);
    const nextBinding = cfg.licenseBinding?.mst === mst
      ? { ...cfg.licenseBinding, dataFolder: folder, canonicalPath: cleanFolder, databaseId: manifest.databaseId }
      : cfg.licenseBinding;
    const nextDataFolder = cfg.licenseBinding?.mst === mst ? folder : cfg.dataFolder;
    this.writeConfig({
      ...cfg,
      ...(nextDataFolder !== undefined ? { dataFolder: nextDataFolder } : {}),
      ...(nextBinding ? { licenseBinding: nextBinding } : {}),
      companies: {
        ...map,
        [mst]: { ...c, status: 'ACTIVE', dataFolder: folder, canonicalPath: cleanFolder, databaseId: manifest.databaseId, storage: kind },
      },
    });
    return this.companies().find((x) => x.mst === mst);
  }
  /** Chọn công ty để mở: đặt thư mục dữ liệu đang dùng theo sổ công ty (chưa mở dữ liệu). */
  selectCompany(mst) {
    const c = this.companies().find((x) => x.mst === mst);
    if (!c) throw new AppError('NOT_FOUND', 'Công ty này chưa có dữ liệu trên máy');
    if (!c.exists) throw new AppError('NOT_FOUND', `Không thấy dữ liệu của "${c.name}" tại ${c.dataFolder}. Cắm lại ổ đĩa / chép thư mục về, hoặc tạo dữ liệu mới.`);
    if (this.store) this.close();
    const cfg = this.readConfig(); const { storage, ...rest } = cfg;
    const canon = canonicalPath(c.dataFolder);
    this.writeConfig({
      ...rest,
      ...(c.storage ? { storage: c.storage } : {}),
      dataFolder: c.dataFolder,
      companies: this._companyMap(cfg),
      licenseBinding: {
        mst: c.mst, name: c.name, unitCode: c.unitCode, hash: '',
        dataFolder: c.dataFolder, canonicalPath: canon,
        ...(c.databaseId ? { databaseId: c.databaseId } : {}),
      },
    });
    return c;
  }
  /** Tách dữ liệu đang dùng khỏi bản cài (KHÔNG xóa thư mục dữ liệu; vẫn còn trong sổ công ty) để lần mở sau tạo dữ liệu mới. */
  detachData() {
    if (this.store) this.close();
    const cfg = this.readConfig(); const { dataFolder, storage, licenseBinding, previousDataFolder, ...rest } = cfg;
    this.writeConfig({ ...rest, companies: this._companyMap(cfg) });
  }
  /** Thư mục dữ liệu gợi ý cho công ty trong giấy phép: Documents\DGVC_DATA nếu còn trống, ngược lại DGVC_DATA_<MST> (tránh đè dữ liệu công ty khác). */
  suggestFolder(lic = this._license()) {
    const entries = Object.values(this._companyMap());
    const busy = (f) => {
      const cf = canonicalPath(f);
      if (entries.some((c) => pathsOverlap(cf, c.dataFolder))) return true;
      return fs.existsSync(cf) && fs.readdirSync(cf).length > 0;
    };
    if (!busy(this.defaultFolder)) return this.defaultFolder;
    const base = `${this.defaultFolder}_${lic ? lic.mstKey : 'MOI'}`;
    if (!busy(base)) return base;
    for (let i = 2; i < 100; i++) if (!busy(`${base}_${i}`)) return `${base}_${i}`;
    return base;
  }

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

  /** Cập nhật phiên bản: thêm các tham số CONFIG mới của bản cài (vd VAT_RATE_OPTIONS) vào dữ liệu cũ — không đổi giá trị đang có. */
  async migrateConfig() {
    let cat; try { cat = this.catalog().tables.CONFIG || []; } catch { return []; }
    const miss = cat.filter((r) => !this.store.get('CONFIG', r.config_key));
    if (!miss.length) return [];
    await this.store.transaction((tx) => { for (const r of miss) { tx.insert('CONFIG', { ...r }); tx.audit('CONFIG_ADD', 'CONFIG', r.config_key, null, { value: r.config_value }, { reason: `cập nhật lên bản ${APP_VERSION}` }); } }, { user: 'system' });
    return miss.map((r) => r.config_key);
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

  /** Đổi thư mục dữ liệu (vd sang ổ D:): sao lưu an toàn → chép → mở ở chỗ mới. */
  async changeFolder({ newFolder, user }) {
    if (!newFolder) throw new AppError('VALIDATION_FAILED', 'Chọn thư mục mới');
    const cleanNew = canonicalPath(newFolder);
    if (fs.existsSync(cleanNew) && fs.readdirSync(cleanNew).length) throw new AppError('VALIDATION_FAILED', 'Thư mục mới phải trống');
    const old = this.store.root;
    // rà soát 1.8.2: thư mục mới nằm TRONG thư mục cũ (hoặc ngược lại) → chép đệ quy vào chính nó
    if (pathsOverlap(old, cleanNew)) throw new AppError('VALIDATION_FAILED', 'Thư mục mới không được nằm trong thư mục dữ liệu hiện tại (hoặc chứa nó) — chọn một thư mục riêng, vd D:\\DGVC_DATA');
    const cfgBefore = this.readConfig();
    const curMst = cfgBefore.licenseBinding?.mst || '';
    this._assertNoFolderConflict(cleanNew, { ignoreMst: curMst }, cfgBefore);
    await this.svc.backup.backup({ kind: 'safety', note: 'truoc-doi-thu-muc', user });
    const existed = fs.existsSync(cleanNew);
    await this.store.transaction((tx) => tx.audit('CHANGE_FOLDER', 'DATA', 'dataFolder', { dataFolder: old }, { dataFolder: cleanNew }), { user: user.username });
    const dbId = this.store.databaseId;
    if (typeof this.store.checkpoint === 'function') this.store.checkpoint();
    this.close();
    try {
      fs.mkdirSync(cleanNew, { recursive: true });
      for (const e of fs.readdirSync(old)) if (e !== '.lock' && !/\.sqlite-(wal|shm)$/.test(e)) fs.cpSync(path.join(old, e), path.join(cleanNew, e), { recursive: true }); // SQLite: đã đóng + checkpoint nên chép tệp .sqlite là nhất quán
    } catch (e) {
      // chép lỗi (đầy ổ, rút USB, quyền…) → bỏ bản chép dở, giữ cấu hình, MỞ LẠI kho cũ rồi báo lỗi
      try { if (existed) { for (const x of fs.readdirSync(cleanNew)) fs.rmSync(path.join(cleanNew, x), { recursive: true, force: true }); } else fs.rmSync(cleanNew, { recursive: true, force: true }); } catch { /* cố hết sức */ }
      try { this.open(); } catch (e2) { throw new AppError('STORAGE_ERROR', `Không chép được sang ${cleanNew} (${e.message}) và không mở lại được thư mục cũ ${old}: ${e2.message} — khởi động lại phần mềm`); }
      try { await this.store.transaction((tx) => tx.audit('CHANGE_FOLDER_FAILED', 'DATA', 'dataFolder', null, { dataFolder: cleanNew, error: e.message }), { user: user.username }); } catch { /* chỉ nhật ký */ }
      throw new AppError('STORAGE_ERROR', `Không chép được dữ liệu sang ${cleanNew}: ${e.message} — vẫn dùng thư mục cũ ${old}`);
    }
    const cfg0 = this.readConfig();
    const nextCompanies = { ...this._companyMap(cfg0) };
    const oldKey = canonicalCompareKey(old);
    for (const [mst, entry] of Object.entries(nextCompanies)) {
      if (canonicalCompareKey(entry.dataFolder) === oldKey || (curMst && mst === curMst)) {
        nextCompanies[mst] = { ...entry, dataFolder: newFolder, canonicalPath: cleanNew, databaseId: entry.databaseId || dbId };
      }
    }
    const nextBinding = cfg0.licenseBinding
      ? { ...cfg0.licenseBinding, dataFolder: newFolder, canonicalPath: cleanNew, databaseId: cfg0.licenseBinding.databaseId || dbId }
      : undefined;
    try {
      this.writeConfig({
        ...cfg0,
        ...(Object.keys(nextCompanies).length ? { companies: nextCompanies } : {}),
        ...(nextBinding ? { licenseBinding: nextBinding } : {}),
        dataFolder: newFolder,
        previousDataFolder: old,
      });
    } catch (e) {
      try { if (existed) { for (const x of fs.readdirSync(cleanNew)) fs.rmSync(path.join(cleanNew, x), { recursive: true, force: true }); } else fs.rmSync(cleanNew, { recursive: true, force: true }); } catch { /* cố hết sức */ }
      try { this.open(); } catch { /* báo lỗi gốc */ }
      throw new AppError('STORAGE_ERROR', `Không lưu được cấu hình thư mục mới ${newFolder}: ${e.message} — vẫn dùng thư mục cũ ${old}`);
    }
    try { this.open(); } catch (e) { // mở ở chỗ mới lỗi (khóa .lock, tệp hỏng…) → dọn thư mục mới tạo, trả cấu hình về thư mục cũ và mở lại
      try { if (existed) { for (const x of fs.readdirSync(cleanNew)) fs.rmSync(path.join(cleanNew, x), { recursive: true, force: true }); } else fs.rmSync(cleanNew, { recursive: true, force: true }); } catch { /* cố hết sức */ }
      this.writeConfig(cfg0); try { this.open(); } catch { /* ném lỗi gốc bên dưới */ }
      throw new AppError('STORAGE_ERROR', `Đã chép sang ${newFolder} nhưng không mở được kho ở đó: ${e.message} — vẫn dùng thư mục cũ ${old}`);
    }
    return { dataFolder: newFolder, previousDataFolder: old, note: 'Thư mục cũ vẫn giữ nguyên — xóa tay khi đã kiểm tra xong' };
  }

  /**
   * Trạng thái nâng cấp kho (JSON→SQLite) THEO TỪNG CÔNG TY — không dùng cờ toàn cục: công ty A thất bại không được làm công ty B bị bỏ qua,
   * và trạng thái của A không được dùng cho B. Công ty có sổ (theo MST) → ghi trong `companies[mst].storageUpgrade`; bản cài cũ chưa có MST →
   * ghi `storageUpgrade` kèm `folder` và chỉ áp dụng khi đúng thư mục dữ liệu đang mở. Cờ toàn cục cũ (không `folder`) của công ty có MST bị bỏ qua.
   * Gọi không tham số → đọc; có `record` → ghi. Trả về bản ghi hiện hành hoặc null.
   */
  _storageUpgradeRecord(record) {
    const cfg = this.readConfig();
    const mst = cfg.licenseBinding && cfg.licenseBinding.mst;
    const map = this._companyMap(cfg);
    if (mst && map[mst]) {
      if (record === undefined) return map[mst].storageUpgrade || null;
      const { storageUpgrade: _legacy, ...rest } = cfg;
      this.writeConfig({ ...rest, companies: { ...map, [mst]: { ...map[mst], storageUpgrade: record } } });
      return record;
    }
    const folder = cfg.dataFolder || '';
    if (record === undefined) { const t = cfg.storageUpgrade; return t && t.folder && t.folder === folder ? t : null; }
    this.writeConfig({ ...cfg, storageUpgrade: { ...record, folder } });
    return record;
  }

  /**
   * Nâng cấp TỰ ĐỘNG bản cài cũ (kho JSON) sang SQLite — gọi một lần lúc khởi động. An toàn: sao lưu trước, đối chiếu từng bảng và từng kỳ đã chốt,
   * kho JSON cũ được giữ nguyên làm dự phòng; lỗi bất kỳ → vẫn dùng JSON. Không làm khi thư mục dữ liệu nằm trong vùng đồng bộ / ổ mạng.
   * Đã thất bại ở đúng bản app này thì không thử lại (tránh vòng lặp) — vẫn chuyển tay được ở Cài đặt.
   */
  async autoUpgradeStorage() {
    if (!this.store || this.storageKind() !== 'json') return { state: 'skip' };
    const info = this.storageInfo();
    if (!info.sqliteAvailable) return { state: 'skip', reason: 'no-sqlite' };
    if (info.syncFolder) { this.storageNotice = { level: 'warn', message: `Dữ liệu đang ở thư mục đồng bộ / ổ mạng (${info.syncFolder}) nên chưa dùng được kho SQLite. Chuyển thư mục dữ liệu sang ổ cục bộ (vd D:\\DGVC_DATA) trong Cài đặt để app tự nâng cấp.` }; return { state: 'blocked' }; }
    const tried = this._storageUpgradeRecord();
    if (tried && tried.state === 'failed' && tried.version === APP_VERSION) return { state: 'skip', reason: 'failed-before' };
    try {
      await this.migrateStorage({ user: { username: 'system' } });
      this._storageUpgradeRecord({ state: 'done', at: new Date().toISOString(), version: APP_VERSION });
      this.storageNotice = { level: 'ok', message: 'Dữ liệu đã được nâng cấp sang kho SQLite (đã sao lưu và đối chiếu; kho JSON cũ được giữ làm dự phòng).' };
      return { state: 'done' };
    } catch (e) {
      this._storageUpgradeRecord({ state: 'failed', at: new Date().toISOString(), version: APP_VERSION, message: e.message });
      this.storageNotice = { level: 'warn', message: `Chưa nâng cấp được sang SQLite (${e.message}). Vẫn dùng kho JSON — dữ liệu an toàn.` };
      if (!this.store) { try { this.open(); } catch { /* báo ở nơi gọi */ } }
      return { state: 'failed', error: e.message };
    }
  }

  /**
   * SAO LƯU PHỤ (JSON) để GỬI MÁY KHÁC: một file .zip duy nhất gồm manifest.json + tables/ + snapshot-info.json (đọc được trên mọi bản, không phụ thuộc kho SQLite).
   * Máy nhận dùng "Khôi phục từ file…" chọn đúng file này.
   */
  async exportJsonShare({ file, user = { username: 'system' } }) {
    if (!file) throw new AppError('VALIDATION_FAILED', 'Chọn nơi lưu file');
    const AdmZip = require('adm-zip'); const tmp = path.join(os.tmpdir(), `dgvc-share-${process.pid}-${Date.now()}`);
    try {
      if (this.storageKind() === 'sqlite') await this.exportStorageToJson({ dest: tmp }); else await this.svc.backup.exportJsonFolder({ dest: tmp, user });
      const m = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
      if (!fs.existsSync(path.join(tmp, 'snapshot-info.json'))) fs.writeFileSync(path.join(tmp, 'snapshot-info.json'), JSON.stringify({ app: 'DGVC', source: 'sqlite', exportedAt: new Date().toISOString(), exportedBy: user.username, dataVersion: m.dataVersion, schemaVersion: m.schemaVersion, installId: m.installId, unitCode: m.unitCode, appVersion: APP_VERSION }, null, 1));
      const zip = new AdmZip(); zip.addLocalFolder(tmp);
      require('../services/BackupService').addSidecar(zip, tmp, true); // sidecar.json: máy nhận khôi phục đúng dữ liệu Thuê vận chuyển (thiếu → bị coi là bản cũ và bỏ qua)
      zip.addFile('backup-info.json', Buffer.from(JSON.stringify({ app: 'DGVC', kind: 'json-share', note: 'sao lưu phụ JSON gửi máy khác', createdAt: new Date().toISOString(), createdBy: user.username, installId: m.installId, unitCode: m.unitCode, dataVersion: m.dataVersion }, null, 1)));
      const out = file.toLowerCase().endsWith('.zip') ? file : `${file}.zip`; fs.mkdirSync(path.dirname(out), { recursive: true });
      const buf = zip.toBuffer(); fs.writeFileSync(`${out}.part`, buf); fs.renameSync(`${out}.part`, out);
      return { ok: true, file: out, sizeBytes: buf.length, unitCode: m.unitCode, dataVersion: m.dataVersion };
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }

  /**
   * Chuyển bản cài sang kho SQLite (giai đoạn 2: CHƯA có nút trên giao diện — gọi từ công cụ dòng lệnh / thí điểm có kiểm soát).
   * Đóng kho JSON → di chuyển + kiểm chứng (kho JSON nguồn nguyên vẹn) → điểm chốt = ghi cấu hình `storage:'sqlite'` (nguyên tử) → mở từ SQLite + audit.
   * Lỗi ở bất kỳ bước nào → mở lại kho JSON như cũ, ném lỗi. dryRun: chỉ kiểm chứng, không đổi gì.
   */
  async migrateStorage({ user = { username: 'system' }, dryRun = false } = {}) {
    if (this.storageKind() === 'sqlite') throw new AppError('VALIDATION_FAILED', 'Bản cài đã dùng kho SQLite');
    const cfgBefore = this.readConfig();
    const { dataFolder } = cfgBefore; if (!dataFolder) throw new AppError('NOT_INITIALIZED', 'Bản cài chưa khởi tạo');
    const blocked = this.storageInfo().blockedReason; if (blocked) throw new AppError('BUSINESS_RULE', blocked, { code: 'E_STORAGE_BLOCKED' });
    const { migrateJsonToSqlite } = require('../repo/migrate/migrate');
    const sessions = this.svc ? this.svc.auth.sessions : null;
    this.close();
    let res;
    try { res = await migrateJsonToSqlite({ root: dataFolder, dryRun, user: user.username }); }
    catch (e) { this.open(); throw e; }
    if (dryRun) { this.open(); return res; }
    try {
      this.writeConfig(this._withRegistryStorage({ ...cfgBefore, storage: 'sqlite', sqliteMigratedAt: res.report.startedAt, jsonSourceManifestSha256: res.report.source.manifestSha256 })); // ĐIỂM CHỐT
      this.open();
    } catch (e) {
      try { this.close(); } catch { /* chưa mở */ }
      try { this.writeConfig(cfgBefore); } catch { /* giữ được bản ghi trước */ }
      try { this.open(); } catch { /* ném lỗi gốc */ }
      throw e;
    }
    if (sessions) this.svc.auth.sessions = sessions;
    await this.store.transaction((tx) => tx.audit('MIGRATE_STORAGE', 'DATA', 'storage', { storage: 'json', dataVersion: res.report.source.dataVersion }, { storage: 'sqlite', rows: res.report.verification.rows, fingerprint: res.report.verification.fingerprint }, { reason: 'chuyển kho JSON → SQLite' }), { user: user.username });
    return res;
  }

  /**
   * Đường lui về JSON. Chưa có giao dịch mới trên SQLite (dataVersion = mốc lúc chuyển) → chỉ đổi cấu hình về `json` (kho JSON đóng băng trùng khớp, kiểm SHA-256 manifest).
   * Đã có giao dịch mới → kho JSON cũ KHÔNG có chúng: phải xuất ngược (exportStorageToJson) rồi dùng "Dùng dữ liệu có sẵn" trỏ vào thư mục xuất.
   */
  async revertStorage({ user = { username: 'system' } } = {}) {
    if (this.storageKind() !== 'sqlite') throw new AppError('VALIDATION_FAILED', 'Bản cài đang dùng kho JSON');
    const cfg = this.readConfig(); const root = this.store.root;
    const marker = JSON.parse(fs.readFileSync(path.join(root, 'STORAGE_MIGRATED.json'), 'utf8'));
    // dataVersion sau chuyển = mốc nguồn + 1 (giao dịch audit MIGRATE_STORAGE); lớn hơn nghĩa là đã có giao dịch mới
    if (this.store.dataVersion > marker.sourceDataVersion + 1) throw new AppError('BUSINESS_RULE', 'Đã có giao dịch mới trên SQLite mà kho JSON cũ không có — hãy xuất ngược SQLite → JSON (exportStorageToJson) rồi trỏ vào thư mục xuất', { code: 'E_NEW_TRANSACTIONS' });
    const mp = path.join(root, 'manifest.json'); const sha = crypto.createHash('sha256').update(fs.readFileSync(mp)).digest('hex');
    if (sha !== marker.sourceManifestSha256) throw new AppError('INTEGRITY_ERROR', 'Kho JSON cũ đã bị thay đổi sau khi chuyển — không dùng làm đường lui');
    this.close();
    this.writeConfig(this._withRegistryStorage({ ...cfg, storage: 'json' }));
    this.open();
    await this.store.transaction((tx) => tx.audit('REVERT_STORAGE', 'DATA', 'storage', { storage: 'sqlite' }, { storage: 'json' }, { reason: 'quay lại kho JSON' }), { user: user.username });
    return { storage: 'json', dataVersion: this.store.dataVersion };
  }

  /** Sao lưu JSON ra thư mục trống (kho JSON: bản chụp manifest.json + tables/; kho SQLite: xuất ngược có kiểm chứng). */
  async exportJsonSnapshot({ dest, user = { username: 'system' } }) {
    if (this.storageKind() === 'sqlite') return this.exportStorageToJson({ dest });
    return this.svc.backup.exportJsonFolder({ dest, user });
  }

  /**
   * Xuất ngược SQLite → thư mục JSON mới (bản chụp nhất quán + kiểm chứng). Không đổi cấu hình và KHÔNG đóng kho đang dùng:
   * chụp ảnh DB (VACUUM INTO) sang thư mục tạm rồi xuất từ ảnh đó — người dùng vẫn thao tác bình thường trong lúc xuất.
   */
  async exportStorageToJson({ dest }) {
    if (this.storageKind() !== 'sqlite') throw new AppError('VALIDATION_FAILED', 'Bản cài đang dùng kho JSON');
    const { exportSqliteToJson } = require('../repo/migrate/migrate');
    await this.store.queue; // chờ giao dịch đang ghi xong
    const tmpRoot = path.join(os.tmpdir(), `dgvc-snap-${process.pid}-${Date.now()}`); fs.mkdirSync(tmpRoot, { recursive: true });
    try {
      this.store.snapshotDbTo(path.join(tmpRoot, 'dgvc.sqlite')); const out = await exportSqliteToJson({ root: tmpRoot, dest });
      // dữ liệu Thuê vận chuyển + năm lưu trữ nằm ngoài kho (cạnh dgvc.sqlite): mang theo, nếu không thư mục JSON xuất ra rồi khôi phục sẽ mất các đợt nạp (luôn tạo thư mục, kể cả rỗng)
      const { listSidecar, SIDE_DIRS } = require('../services/BackupService');
      for (const dir of SIDE_DIRS) fs.mkdirSync(path.join(dest, dir), { recursive: true });
      for (const name of listSidecar(this.store.root)) { const to = path.join(dest, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(this.store.root, name), to); }
      return out;
    } finally { fs.rmSync(tmpRoot, { recursive: true, force: true }); }
  }

  close() { if (this.store) { this.store.close(); this.store = null; } }
}

module.exports = { AppContext, defaultDataFolder, syncFolderKind, canonicalPath, canonicalCompareKey, pathsOverlap, CATALOG_FILE };
