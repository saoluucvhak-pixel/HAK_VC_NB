'use strict';
/** Cấu hình máy + sổ công ty + trạng thái máy (LKG) của AppContext (tách từ AppContext.js; hành vi và chữ ký phương thức không đổi). Gắn vào AppContext.prototype. */
const fs = require('node:fs');
const path = require('node:path');
const { AppError } = require('../../shared/errors');
const { sha256, writeAtomic } = require('../repo/Journal');
const { canonicalPath, validateRegistry, isObject, isRegistryMst, COMPANY_REGISTRY_VERSION } = require('./pathUtils');

const configRegistryMethods = {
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
  },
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
  },
  /** Đọc và kiểm chứng bản cấu hình Last-Known-Good (.lkg) để phục hồi tường minh khi dgvc-config.json hỏng. Null nếu không có; hỏng → AppError (không bao giờ dùng bản hỏng). */
  inspectLkgConfig() {
    const lkg = `${this.configFile}.lkg`;
    if (!fs.existsSync(lkg)) return null;
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(lkg, 'utf8')); } catch { throw new AppError('VALIDATION_FAILED', 'Bản cấu hình dự phòng (.lkg) cũng bị hỏng — không dùng được.'); }
    try { validateRegistry(cfg); } catch (e) { throw new AppError('VALIDATION_FAILED', `Bản cấu hình dự phòng (.lkg) không hợp lệ: ${e.message}`); }
    return cfg;
  },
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
  },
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
  },
  machineStateFilePath() {
    return this.machineStateFile || (this.configFile ? path.join(path.dirname(this.configFile), 'machine-state.json') : '');
  },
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
  },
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
  },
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
  },
  /** Sổ công ty trên máy này: mỗi công ty (theo mã số thuế) một thư mục dữ liệu; được ghi khi cấp phép / mở dữ liệu. Bản cài cũ: dựng từ licenseBinding. */
  /** Khi đổi loại kho (JSON↔SQLite) của công ty đang mở, ghi cùng lúc vào sổ công ty để `selectCompany` không mở lại kho cũ đã đóng băng. */
  _withRegistryStorage(cfg) {
    const mst = cfg.licenseBinding && cfg.licenseBinding.mst;
    const map = this._companyMap(cfg);
    if (!mst || !map[mst] || !cfg.storage) return cfg;
    return { ...cfg, companies: { ...map, [mst]: { ...map[mst], storage: cfg.storage } } };
  },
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
  },
  /** Danh sách công ty có dữ liệu trên máy (mới mở gần nhất trước); mặc định ẩn hồ sơ đã gỡ (tombstone). */
  companies({ includeRemoved = false } = {}) {
    return Object.values(this._companyMap())
      .filter((c) => includeRemoved || c.status !== 'REMOVED')
      .map((c) => ({ ...c, removed: c.status === 'REMOVED', exists: this._hasData(c.dataFolder, c.storage === 'sqlite' || c.storage === 'json' ? c.storage : (fs.existsSync(path.join(c.dataFolder || '', 'dgvc.sqlite')) ? 'sqlite' : 'json')) }))
      .sort((a, b) => String(b.lastOpenedAt).localeCompare(String(a.lastOpenedAt)));
  },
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
  },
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
  },
};

module.exports = { configRegistryMethods };
